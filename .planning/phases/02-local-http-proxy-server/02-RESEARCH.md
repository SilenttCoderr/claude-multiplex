# Phase 2: Local HTTP Proxy Server - Research

**Gathered:** 2026-07-08
**Status:** Complete

<summary>
This research covers the implementation of a local HTTP proxy server using the Express framework. It outlines techniques for dynamic port scanning without external dependencies, active connection tracking to prevent process hangs on exit, session-reset logging, and Express stub endpoints.
</summary>

<standard_stack>
## Recommended Stack

### Core Technologies
- **Node.js (v20+)**: Built-in runtime.
- **`express` (v4.19+)**: Standard HTTP framework for routing and request parsing.

### Native Modules
- **`net`**: Standard Node.js networking library for testing port availability.
- **`fs/promises`**: For file operations (overwriting logs on start).
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: Dynamic Port Scanner (Native `net`)
Checking for an open port can be done by attempting to listen to it with a temporary `net.Server`.
```javascript
import net from 'net';

async function findOpenPort(startPort) {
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
```

### Pattern 2: Socket Tracking & Clean Shutdown
Node HTTP servers will not exit as long as there are open sockets (like keep-alive connections). Tracking and destroying them solves this.
```javascript
const activeConnections = new Set();

server.on('connection', (socket) => {
  activeConnections.add(socket);
  socket.on('close', () => activeConnections.delete(socket));
});

function forceShutdown() {
  for (const socket of activeConnections) {
    socket.destroy();
  }
  server.close(() => {
    process.exit(0);
  });
}
```
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HTTP Router & Body Parser | Manual socket-level text parsing | `express` / `express.json()` | Request parsing, headers matching, and JSON body parsing are complex to write securely and handle boundary cases. |
| Port Finder | Large `portfinder` NPM package | Native `net` listener helper | Native `net` is ~15 lines, requires zero dependencies, and has no supply chain risk. |
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Express SSE Buffering
- **What goes wrong**: By default, Node/Express might buffer socket writes to optimize TCP packet sizes. If this happens, Server-Sent Events (SSE) will be chunked and look laggy.
- **How to avoid**: Ensure the proxy sends standard headers (`Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`) and call `res.flush()` or write directly to the stream.

### Pitfall 2: Double Server Listen
- **What goes wrong**: An async port scanner confirms port 4040 is free, but between the scan completing and Express starting to listen, another process binds to port 4040.
- **How to avoid**: Handle `error` events directly on the Express server instance when calling `app.listen()` and re-run port scanning if it fails on launch.
</common_pitfalls>

<code_examples>
## Code Examples

### Initializing Log File on Startup
```javascript
import fs from 'fs/promises';
import path from 'path';

async function initLogFile(logPath) {
  await fs.mkdir(path.dirname(logPath), { recursive: true });
  // Overwrite the file on every startup to prevent size bloat
  await fs.writeFile(logPath, '');
}
```
</code_examples>

<sources>
## Sources

### Primary (HIGH confidence)
- [Node.js net Module Docs](https://nodejs.org/api/net.html) — Creating net servers to scan ports.
- [ExpressJS official guide](https://expressjs.com) — Standard routing structures and middlewares.
</sources>

---
*Phase: 02-local-http-proxy-server*
*Research completed: 2026-07-08*
