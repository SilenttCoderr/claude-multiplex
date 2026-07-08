# Phase 2: Local HTTP Proxy Server - Context

**Gathered:** 2026-07-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Initialize a local HTTP proxy server using the Express framework. The server must bind to a dynamically discovered free port, support socket tracking for instant termination, handle session-only logging, and implement the stub endpoints (`/v1/models`, `/v1/messages`, and `/v1/messages/count_tokens`). Request/response translation and routing logic are deferred to subsequent phases.

</domain>

<decisions>
## Implementation Decisions

### Proxy Server Stack
- Use the **Express** framework to set up the server and handle requests.
- Body parser middleware (`express.json()`) must be loaded for POST endpoints.
- Buffer-introducing middlewares (like compression or caching) must **not** be used to ensure low-latency Server-Sent Events (SSE) streaming in future phases.

### Port Selection & Scanning
- Dynamic port detection: The server will try to bind to port `4040` by default.
- If port `4040` is in use (throws `EADDRINUSE`), the tool will automatically scan upward (e.g. `4041`, `4042`, etc.) until it finds an open port.
- The resolved port will be passed back to the launcher to set `ANTHROPIC_BASE_URL`.

### Shutdown Behavior & Connection Tracking
- Socket tracking: Maintain a active `Set` of open sockets/connections.
- Listen to `connection` events on the HTTP server and add sockets to the `Set`; delete them on `close`.
- On process termination (e.g., SIGINT, SIGTERM, or parent process exit), loop through the `Set` and call `socket.destroy()` on all active sockets, then close the server. This prevents the CLI from hanging in the background.

### Request Logging (Session-Only)
- Logs will be written to `~/.claude-multiplex/proxy.log` for troubleshooting.
- To prevent storage bloat, the log file must be **overwritten/cleared** at the start of every session (e.g., using `fs.writeFile` with empty string or opening in write mode on start).

### Route Structures (Stubs)
Implement the following routes:
1. `GET /v1/models` - Returns a mock/empty models list.
2. `POST /v1/messages` - Intercepts chat prompts.
3. `POST /v1/messages/count_tokens` - Mock token counter returning a simple length-based estimation: `{ input_tokens: Math.ceil(text.length / 4) }` to satisfy the client without throwing errors.

### agent's Discretion
- Code structure for socket tracking (e.g., using `server.on('connection')`).
- File overwrite helper implementation.
- Specific console success/error log messaging formatting.

</decisions>

<canonical_refs>
## Canonical References

No external specs — requirements are fully captured in decisions above.

</canonical_refs>

<specifics>
## Specific Ideas

- Log each intercepted route name and method to `proxy.log` with an ISO timestamp.

</specifics>

<deferred>
## Deferred Ideas

- Request/response format translation (e.g., mapping to OpenAI endpoints) ➔ Phase 3 & 4
- Tool use translation ➔ Phase 5
- Prefix-based multi-provider routing ➔ Phase 6

</deferred>

---

*Phase: 02-local-http-proxy-server*
*Context gathered: 2026-07-08*
