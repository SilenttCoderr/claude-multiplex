import express from 'express';
import net from 'net';
import { logMessage } from './logger.js';

// Track active connections/sockets to force-close them on shutdown
const activeConnections = new Set();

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

  // POST /v1/messages (Completions request stub)
  app.post('/v1/messages', (req, res) => {
    res.json({
      id: `msg_mock_${Date.now()}`,
      type: 'message',
      role: 'assistant',
      model: req.body.model || 'mock-model',
      content: [
        {
          type: 'text',
          text: 'Claude Code Multiplexer Proxy Active.'
        }
      ],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: {
        input_tokens: 10,
        output_tokens: 10
      }
    });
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
