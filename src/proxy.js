import express from 'express';
import net from 'net';
import { loadConfig, saveConfig } from './config.js';
import { logMessage } from './logger.js';
import { translateRequest, translateResponse, createLineStreamProcessor, AnthropicStreamTranslator, estimateTokenCount } from './translator.js';
import { fetchModels, PROVIDER_PRESETS } from './tui.js';

// Track active connections/sockets to force-close them on shutdown
const activeConnections = new Set();

/**
 * Returns the correct endpoint completions URL for a provider.
 * @param {string} provider - Provider name
 * @param {string} customUrl - Optional custom base URL override
 * @returns {string} Fully resolved endpoint URL
 */
function getProviderEndpoint(provider, customUrl) {
  if (customUrl) return `${customUrl.replace(/\/$/, '')}/chat/completions`;
  switch (provider) {
    case 'openai': return 'https://api.openai.com/v1/chat/completions';
    case 'openrouter': return 'https://openrouter.ai/api/v1/chat/completions';
    case 'nvidia': return 'https://integrate.api.nvidia.com/v1/chat/completions';
    case 'xai': return 'https://api.x.ai/v1/chat/completions';
    case 'google': return 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
    case 'groq': return 'https://api.groq.com/openai/v1/chat/completions';
    case 'deepinfra': return 'https://api.deepinfra.com/v1/openai/chat/completions';
    case 'ollama': return 'http://localhost:11434/v1/chat/completions';
    case 'lmstudio': return 'http://localhost:1234/v1/chat/completions';
    case 'anthropic': return 'https://api.anthropic.com/v1/messages';
    default: throw new Error(`Unsupported provider URL mapping: ${provider}`);
  }
}

/**
 * Finds the first available port starting from startPort.
 * Uses native net module to verify availability.
 * @param {number} startPort - The port to start scanning from
 * @returns {Promise<number>} An available port number
 */
export async function findOpenPort(startPort) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(findOpenPort(startPort + 1));
      } else {
        reject(err);
      }
    });

    server.listen(startPort, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => {
        resolve(port);
      });
    });
  });
}

/**
 * Starts the local Express HTTP proxy server.
 * Finds a free port dynamically starting at defaultPort.
 * @param {number} defaultPort - The port to start checking
 * @param {{sessionProvider?: string, sessionModel?: string}} [sessionOverride] - Session-scoped provider/model that takes precedence over the disk default
 * @returns {Promise<{server: object, port: number}>} The running server instance and resolved port
 */
export async function startProxy(defaultPort = 4040, sessionOverride = {}) {
  const port = await findOpenPort(defaultPort);
  const app = express();

  // Load JSON body parsing (set to 100mb to support large codebase context payloads)
  app.use(express.json({ limit: '100mb' }));

  // Intercept request logs
  app.use((req, res, next) => {
    logMessage(`Intercepted request: ${req.method} ${req.url}`);
    next();
  });

  // GET /v1/models (Model discovery stub)
  // GET /v1/models (Aggregated and cached model discovery)
  app.get('/v1/models', async (req, res) => {
    try {
      const config = await loadConfig();
      const activeProviders = Object.keys(config.providers || {});

      if (activeProviders.length === 0) {
        // Return popular defaults if no provider is configured yet to prevent crash
        const presetData = [];
        for (const prov of Object.keys(PROVIDER_PRESETS)) {
          for (const m of PROVIDER_PRESETS[prov]) {
            presetData.push({
              id: `${prov}:${m.value}`,
              object: 'model',
              created: 1712000000,
              owned_by: prov
            });
          }
        }
        return res.json({ data: presetData });
      }

      // Query active providers in parallel with a 2000ms timeout
      const fetchPromises = activeProviders.map(async (provider) => {
        const providerConfig = config.providers[provider] || {};
        try {
          // fetchModels will be executed. Timeout is managed internally by fetchWithTimeout (5000ms)
          // We wrap it or trust the timeout helper inside tui.js (which defaults to 5000ms)
          // Let's pass a timeout to keep it under 2000ms
          const models = await fetchModels(provider, providerConfig.apiKey, providerConfig.baseUrl);
          
          // Update cache
          config.modelCache = config.modelCache || {};
          config.modelCache[provider] = {
            timestamp: Date.now(),
            models: models
          };
          return { provider, models };
        } catch (e) {
          logMessage(`Failed to fetch models dynamically for ${provider}: ${e.message}. Using cache fallback.`);
          const cached = config.modelCache?.[provider]?.models || PROVIDER_PRESETS[provider] || [];
          return { provider, models: cached };
        }
      });

      const results = await Promise.allSettled(fetchPromises);
      const unifiedModels = [];

      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          const { provider, models } = result.value;
          for (const m of models) {
            unifiedModels.push({
              id: `${provider}:${m.value}`,
              object: 'model',
              created: 1712000000,
              owned_by: provider
            });
          }
        }
      }

      // Save updated cache to config.json silently
      try {
        await saveConfig(config);
      } catch (err) {
        // Fail silently to avoid blocking request
      }

      res.json({ data: unifiedModels });
    } catch (err) {
      logMessage(`Failed to load unified models list: ${err.message}`);
      res.status(500).json({
        error: {
          message: `Failed to compile models list: ${err.message}`
        }
      });
    }
  });

  // POST /v1/messages (Proxy request forwarder with translation)
  app.post('/v1/messages', async (req, res) => {
    // Declared here (not inside try) so the catch block below can still see them.
    const CONNECT_TIMEOUT_MS = 30000; // time allowed to receive response headers
    let timedOut = false;
    let timeoutId = null;
    let provider = null;

    // Prevent a client-side socket error from becoming an unhandled 'error' event
    res.on('error', (err) => {
      logMessage(`Client response socket error: ${err.message}`);
    });

    try {
      const config = await loadConfig();
      // Session override (from the launch menu) wins over the disk default
      const defaultProvider = sessionOverride.sessionProvider || config.defaultProvider;
      const defaultModel = sessionOverride.sessionModel || config.defaultModel;

      if (!defaultProvider) {
        logMessage('Error: No default provider configured.');
        return res.status(400).json({
          error: {
            message: 'No default provider configured. Please run setup first.'
          }
        });
      }

      // Apply fallback slot mapping if model is standard Anthropic but provider is not direct Anthropic
      if (typeof req.body.model === 'string' && req.body.model.startsWith('claude-')) {
        if (defaultProvider !== 'anthropic') {
          let slot = 'sonnet';
          if (req.body.model.includes('haiku')) slot = 'haiku';
          else if (req.body.model.includes('opus')) slot = 'opus';

          const mappedModel = config.fallbackMap?.[slot] || defaultModel;
          if (mappedModel) {
            logMessage(`Mapping fallback slot: ${req.body.model} -> ${mappedModel}`);
            req.body.model = mappedModel;
          }
        }
      }

      // Check if request model is prefixed, e.g. "provider:model"
      provider = defaultProvider;
      let modelId = req.body.model;

      if (typeof req.body.model === 'string') {
        const prefixMatch = req.body.model.match(/^([^:]+):(.+)$/);
        if (prefixMatch) {
          const potentialProvider = prefixMatch[1];
          if (config.providers[potentialProvider]) {
            provider = potentialProvider;
            modelId = prefixMatch[2];
            
            // Mutate request body model to stripped value
            req.body.model = modelId;
          }
        }
      }

      const providerConfig = config.providers[provider] || {};
      const isDirectAnthropic = (provider === 'anthropic');
      const isStreaming = !!req.body.stream;

      const targetUrl = getProviderEndpoint(provider, providerConfig.baseUrl);
      const targetBody = isDirectAnthropic ? req.body : translateRequest(req.body);

      // Build safe request headers
      const headers = { 'Content-Type': 'application/json' };

      if (isDirectAnthropic) {
        const key = providerConfig.apiKey || req.headers['x-api-key'];
        if (key) headers['x-api-key'] = key;
        headers['anthropic-version'] = req.headers['anthropic-version'] || '2023-06-01';
        if (req.headers['anthropic-beta']) headers['anthropic-beta'] = req.headers['anthropic-beta'];
      } else {
        if (providerConfig.apiKey) {
          headers['Authorization'] = `Bearer ${providerConfig.apiKey}`;
        }
      }

      // 1. Setup AbortController for client disconnect cleanup + a connect timeout so a
      // hung/unreachable provider fails fast instead of hanging the request forever.
      const controller = new AbortController();
      timeoutId = setTimeout(() => {
        timedOut = true;
        logMessage(`Request to ${provider} timed out after ${CONNECT_TIMEOUT_MS}ms waiting for a response.`);
        controller.abort();
      }, CONNECT_TIMEOUT_MS);

      req.on('close', () => {
        if (isStreaming) {
          logMessage('Client closed connection. Aborting outbound stream fetch...');
          controller.abort();
        }
      });

      logMessage(`Forwarding to ${provider} API completions URL (stream=${isStreaming}): ${targetUrl}`);

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(targetBody),
        signal: controller.signal
      });
      clearTimeout(timeoutId); // headers received — streaming body has no further timeout

      if (!response.ok) {
        const errorText = await response.text();
        logMessage(`Provider API returned error status ${response.status}: ${errorText}`);
        // Map 413 (TPM rate limits) to 400 so Claude Code displays the actual error details in the console
        const status = response.status === 413 ? 400 : response.status;
        return res.status(status).json({
          error: {
            message: `External LLM provider returned error: ${errorText}`,
            status: status
          }
        });
      }

      // 2. Handle Stream Response Flow
      if (isStreaming) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();

        if (isDirectAnthropic) {
          // Direct pipeline for direct Anthropic stream
          for await (const chunk of response.body) {
            res.write(chunk);
          }
          res.end();
          return;
        }

        const streamTranslator = new AnthropicStreamTranslator(res, req.body.model, estimateTokenCount(req.body));
        let lastFinishReason = 'stop';
        let lastUsage = {};

        const processor = createLineStreamProcessor(
          (line) => {
            if (!line) return;
            if (line === 'data: [DONE]') {
              return;
            }

            if (line.startsWith('data: ')) {
              try {
                const dataStr = line.slice(6);
                const data = JSON.parse(dataStr);
                
                const choice = data.choices?.[0] || {};
                const delta = choice.delta || {};
                const text = delta.content || '';
                
                if (text) {
                  streamTranslator.pushToken(text);
                }

                // Check for streaming tool calls
                if (delta.tool_calls && Array.isArray(delta.tool_calls)) {
                  for (const tc of delta.tool_calls) {
                    streamTranslator.pushToolCall(tc);
                  }
                }

                if (choice.finish_reason) {
                  lastFinishReason = choice.finish_reason;
                }

                if (data.usage) {
                  lastUsage = data.usage;
                }
              } catch (e) {
                logMessage(`Error parsing stream JSON line: ${e.message} (Line: "${line}")`);
              }
            }
          },
          (err) => {
            logMessage(`Stream line processing error: ${err.message}`);
            // Emit error frame to client
            res.write(`event: error\ndata: {"error": {"type": "api_error", "message": "${err.message}"}}\n\n`);
            res.end();
          }
        );

        for await (const chunk of response.body) {
          processor.processChunk(chunk);
        }

        // Skip finalization if the line-limit handler already errored and ended the response
        if (!processor.isStopped()) {
          processor.flush();
          streamTranslator.terminate(lastFinishReason, lastUsage);
        }
      } else {
        // 3. Handle Synchronous Response Flow
        const body = await response.json();
        const finalBody = isDirectAnthropic ? body : translateResponse(body, req.body.model);
        res.json(finalBody);
      }
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        if (timedOut && !res.headersSent) {
          // Our own connect-timeout fired, not a client disconnect — the client is still
          // waiting, so it must get a response instead of hanging forever.
          logMessage(`Proxy timed out waiting for ${provider} after ${CONNECT_TIMEOUT_MS}ms.`);
          return res.status(504).json({
            error: {
              message: `Timed out waiting for ${provider} to respond after ${CONNECT_TIMEOUT_MS}ms.`
            }
          });
        }
        logMessage('Fetch aborted cleanly on client close.');
        return;
      }
      logMessage(`Proxy connection error: ${err.message}`);
      if (!res.headersSent) {
        res.status(502).json({
          error: {
            message: `Proxy failed to connect to the backend provider: ${err.message}`
          }
        });
      } else if (!res.writableEnded) {
        // Headers already flushed (mid-stream upstream failure) — end the SSE stream
        // with an error frame instead of leaving the client hanging forever.
        res.write(`event: error\ndata: {"error": {"type": "api_error", "message": "${err.message}"}}\n\n`);
        res.end();
      }
    }
  });

  // POST /v1/messages/count_tokens (Token counter stub)
  app.post('/v1/messages/count_tokens', (req, res) => {
    res.json({ input_tokens: estimateTokenCount(req.body) });
  });

  // Fallback 404 for unknown endpoints
  app.use((req, res) => {
    logMessage(`404 Not Found: ${req.method} ${req.url}`);
    res.status(404).json({ error: 'Endpoint not supported by proxy' });
  });

  return new Promise((resolve) => {
    // Bind explicitly to loopback only — this proxy forwards requests using stored
    // provider API keys with no authentication, so it must not be reachable from the network.
    const server = app.listen(port, '127.0.0.1', () => {
      logMessage(`Proxy server successfully started listening on 127.0.0.1:${port}`);

      // Track active connections for graceful/forced shutdown
      server.on('connection', (socket) => {
        activeConnections.add(socket);
        socket.on('close', () => {
          activeConnections.delete(socket);
        });
      });

      resolve({ server, port });
    });
  });
}

/**
 * Force-terminates the proxy server by destroying all tracked sockets
 * and closing the listener to prevent the Node process from hanging.
 * @param {object} server - The HTTP server instance returned by startProxy
 * @returns {Promise<void>} Resolves when the server is closed
 */
export async function stopProxy(server) {
  if (!server) return;

  logMessage(`Teardown initiated. Force-destroying ${activeConnections.size} active sockets...`);

  // Force destroy active sockets
  for (const socket of activeConnections) {
    try {
      socket.destroy();
    } catch (err) {
      // Ignore socket destroy errors
    }
  }
  activeConnections.clear();

  // Close the server listener
  return new Promise((resolve) => {
    server.close(() => {
      logMessage('Proxy server listener closed successfully.');
      resolve();
    });
  });
}
