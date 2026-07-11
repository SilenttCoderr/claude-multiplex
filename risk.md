# Risk Log — claude-multiplex

Security/operational risks found during review. Log format: date, severity, description, status.

## Open

### 2026-07-09 — LOW (accepted) — API keys stored in plaintext at rest
`src/config.js` stores provider API keys unencrypted in `~/.claude-multiplex/config.json`. Mitigated by explicit `0o600` permissions (owner read/write only) set on write, which is reasonable practice for a local CLI tool. Flagging as accepted risk, not a required fix — encrypting at rest would need a key-management story that's probably overkill for this tool's threat model.

## Resolved

### 2026-07-09 — HIGH — Proxy server binds to all network interfaces, no auth
`src/proxy.js` `startProxy()` called `app.listen(port)` with no host argument, so Express bound to `0.0.0.0`/`::` (all interfaces), not just localhost. The proxy holds/forwards provider API keys and forwards any request it receives using those stored credentials with no authentication on the endpoints — anyone on the same LAN/Wi-Fi, or another user on a shared machine, could have reached the port and used the victim's API keys.
**Fixed:** both `findOpenPort()`'s probe and the real server's `app.listen()` now bind explicitly to `'127.0.0.1'`. Confirmed by reading the updated `proxy.js` and syntax/logic-checking it standalone.

### 2026-07-09 — MEDIUM — No auth + 100MB body limit = local DoS surface
This risk compounded on the network-exposure issue above. With the server now bound to loopback only, the attack surface is reduced to other local users on the same machine — a much narrower threat model. Left the 100MB body limit as-is since it's intentional (supports large codebase context payloads) and not worth trading functionality for a residual same-machine-only risk; re-open if this tool's threat model changes (e.g. if it's ever run in a shared/multi-tenant environment).
