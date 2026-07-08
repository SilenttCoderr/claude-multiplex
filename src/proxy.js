import express from 'express';
import net from 'net';
import { loadConfig } from './config.js';
import { logMessage } from './logger.js';
import { translateRequest, translateResponse } from './translator.js';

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
    case 'google': return 'https://generativelanguage.googleapis.com/v1beta/openai/v1/chat/completions';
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

    server.listen(startPort, () => {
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
 * @returns {Promise<{server: object, port: number}>} The running server instance and resolved port
 */
export async function startProxy(defaultPort = 4040) {
  const port = await findOpenPort(defaultPort);
  const app = express();

  // Load JSON body parsing
  app.use(express.json());

  // Intercept request logs
  app.use((req, res, next) => {
    logMessage(`Intercepted request: ${req.method} ${req.url}`);
    next();
  });

  // GET /v1/models (Model discovery stub)
  app.get('/v1/models', (req, res) => {
    res.json({ data: [] });
  });

  // POST /v1/messages (Proxy request forwarder with translation)
  app.post('/v1/messages', async (req, res) => {
    try {
      const config = await loadConfig();
      const provider = config.defaultProvider;

      if (!provider) {
        logMessage('Error: No default provider configured.');
        return res.status(400).json({
          error: {
            message: 'No default provider configured. Please run setup first.'
          }
        });
      }

      const providerConfig = config.providers[provider] || {};
      const isDirectAnthropic = (provider === 'anthropic');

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

      logMessage(`Forwarding to ${provider} API completions URL: ${targetUrl}`);
      
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(targetBody)
      });

      if (!response.ok) {
        const errorText = await response.text();
        logMessage(`Provider API returned error status ${response.status}: ${errorText}`);
        return res.status(response.status).json({
          error: {
            message: `External LLM provider returned error: ${errorText}`,
            status: response.status
          }
        });
      }

      const body = await response.json();
      const finalBody = isDirectAnthropic ? body : translateResponse(body, req.body.model);
      
      res.json(finalBody);
    } catch (err) {
      logMessage(`Proxy connection error: ${err.message}`);
      res.status(502).json({
        error: {
          message: `Proxy failed to connect to the backend provider: ${err.message}`
        }
      });
    }
  });

  // POST /v1/messages/count_tokens (Token counter stub)
  app.post('/v1/messages/count_tokens', (req, res) => {
    const bodyStr = JSON.stringify(req.body || {});
    const count = Math.ceil(bodyStr.length / 4); // Simple character length-based token estimation
    res.json({ input_tokens: count });
  });

  // Fallback 404 for unknown endpoints
  app.use((req, res) => {
    logMessage(`404 Not Found: ${req.method} ${req.url}`);
    res.status(404).json({ error: 'Endpoint not supported by proxy' });
  });

  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      logMessage(`Proxy server successfully started listening on port ${port}`);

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
