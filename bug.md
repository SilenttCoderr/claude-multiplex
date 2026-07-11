# Bug Log — claude-multiplex

Tracked issues found during code review. Log format: date, file, description, status.

## Open
*(none open)*

## Resolved

### 2026-07-11 — bin/claude-multiplex.js + src/proxy.js — setup selection never wired into proxy session
`runSetup()`'s returned provider/model was only logged; the proxy read `defaultProvider`/`defaultModel` from disk per request, so configuring a provider but declining "set as default" produced a dead session (every `/v1/messages` → 400) on first run, or silently routed to the stale disk default on later runs while the banner claimed the new selection.
**Fixed:** `startProxy` now accepts a session override (`{sessionProvider, sessionModel}`) preferred over disk defaults (including the fallback-slot mapper); `bin` passes the `runSetup` selection only when setup actually ran. Verified: 7/7 smoke checks (override works with null disk default, no-override behavior unchanged, override beats stale default).

### 2026-07-11 — src/translator.js — array-form system prompts passed through untranslated
Real Claude Code sends `system` as an array of text blocks with `cache_control`; `translateRequest` forwarded it raw, which strict OpenAI-compatible providers can reject.
**Fixed:** array `system` is flattened to a single plain string (text blocks joined with blank line, `cache_control` dropped); string form unchanged. Verified with string/array/absent cases.

### 2026-07-11 — test/exhaustive.mjs — harness unrunnable after move into test/ and unsafely pointed at the real user config
Import path `'./src/proxy.js'` no longer resolved (`ERR_MODULE_NOT_FOUND`), and the script read/overwrote the real `~/.claude-multiplex/config.json`.
**Fixed:** dynamic import of `'../src/proxy.js'`; harness now sets `USERPROFILE`/`HOME` to a `mkdtemp` directory before importing modules so all config I/O lands in a temp HOME (removed the now-redundant backup/restore logic). Verified: graceful missing-keys exit, real config mtime untouched.

### 2026-07-11 — src/proxy.js + src/translator.js — `terminate()` ran after the 64KB line-limit handler had already ended the response
When `onLimitExceeded` wrote an SSE error frame and called `res.end()`, the unconditional `processor.flush()` + `streamTranslator.terminate()` after the stream loop caused a write-after-end on the closed response. With no `'error'` listener on `res` and no global `uncaughtException` handler, this could crash the whole proxy process.
**Fixed:** `createLineStreamProcessor` now exposes `isStopped()`; `proxy.js` skips flush/terminate when stopped; `writeFrame`/`terminate` also guard on `res.writableEnded`; a `res.on('error')` logging handler was added in `/v1/messages`. Verified by smoke test (zero writes after end, single `res.end()`).

### 2026-07-11 — src/translator.js — `terminate()` emitted a bare `message_stop` for zero-content streams
When the upstream stream ended with zero content deltas (e.g. a Gemini safety-filtered/empty completion), `terminate()` emitted a bare `message_stop`, violating the Anthropic `message_start` → … → `message_stop` sequence.
**Fixed:** `terminate()` now emits `message_start` (with estimated input tokens) plus an empty text `content_block_start`/`content_block_stop` before `message_delta`/`message_stop` when `hasSentStart` is false. Verified: event order is `message_start`, `content_block_start`, `content_block_stop`, `message_delta`, `message_stop`.

### 2026-07-11 — src/proxy.js — non-abort upstream error mid-stream after headers sent left the client connection hanging forever
The `catch` block in `/v1/messages` only handled the `!res.headersSent` case, so if the upstream dropped mid-stream after headers were already sent, the client response was never ended and the connection hung forever.
**Fixed:** added an else-branch that writes an SSE `event: error` frame (same format as the line-limit handler) and calls `res.end()` when headers were sent and the response has not yet ended.

### 2026-07-11 — src/config.js — `saveConfig` wrote config.json non-atomically; a truncated config crashed the CLI on every startup
`saveConfig` wrote `config.json` non-atomically (and was called on every `/v1/models` request), and `loadConfig` only handled `ENOENT` — so a Ctrl+C-truncated config crashed the CLI on every startup until it was manually deleted.
**Fixed:** atomic write via a same-dir temp file (mode `0o600` preserved) + `fs.rename`, with best-effort temp cleanup on failure; `loadConfig` now backs up a corrupt config to `config.json.bak`, warns on stderr, and returns defaults. Verified by smoke test (7/7: round-trip, no leftover temp files, corrupt-file recovery with `.bak`, ENOENT unchanged).

### 2026-07-09 — src/translator.js — `AnthropicStreamTranslator.pushToken()` doesn't close a prior tool_use block
If a tool call is streamed and then more plain text follows in the same response, `pushToken()` reuses `this.contentBlockIndex` without checking whether that index is currently a `tool_use` block. It emits a `content_block_delta` of type `text_delta` against what the client thinks is a tool_use block — malformed SSE that can break the receiving client's parser.
**Fixed:** `pushToken()` and `pushToolCall()` now track `activeBlockType` ('text' | 'tool_use') and emit `content_block_stop` + a fresh `content_block_start` whenever the block type or tool-call index changes. Verified with a runtime smoke test (text → tool_use → text produces 3 clean start/stop pairs instead of a malformed delta).

### 2026-07-09 — src/translator.js — `createLineStreamProcessor()` doesn't stop after hitting the 64KB line limit
When `onLimitExceeded` fired, the internal `buffer` was never cleared and processing wasn't halted, so every subsequent chunk re-triggered `onLimitExceeded` — including `res.write()`/`res.end()` calls on an already-closed response in `proxy.js`.
**Fixed:** added a `stopped` flag; `processChunk()`/`flush()` short-circuit once tripped. Verified: `onLimitExceeded` now fires exactly once for a 3-chunk sequence that overflows the limit, `onLine` is never called afterward.

### 2026-07-09 — src/translator.js — streaming responses always reported `input_tokens: 0`
`AnthropicStreamTranslator` hardcoded `usage.input_tokens: 0` in `message_start` (non-streaming `translateResponse()` correctly read `usage.prompt_tokens`, but streaming didn't).
**Fixed:** added `estimateTokenCount(body)` (chars/4 estimate, same method the `/v1/messages/count_tokens` stub already used) and pass it into `AnthropicStreamTranslator`'s constructor from `proxy.js`. `message_start.usage.input_tokens` is no longer hardcoded to 0. Note: this is still an estimate, not an exact count — most OpenAI-compatible providers don't report real prompt token usage until after the stream completes, by which point `message_start` has already been sent (a hard protocol constraint, not a bug). Also deduped the `/v1/messages/count_tokens` endpoint to reuse the same helper.

### 2026-07-09 — src/proxy.js — outbound provider request had no timeout, hung the whole request forever
Found during live testing against real NVIDIA NIM + Gemini keys: `fetch(targetUrl, ...)` in the `/v1/messages` handler only aborted on client disconnect, with no cap on how long it would wait for a hung/unreachable/silently-dropping upstream. A request that never got a response from the provider just hung indefinitely — the client (and the whole request) never got any answer at all.
**Fixed:** added a 30s connect timeout (`CONNECT_TIMEOUT_MS`) via `AbortController` + `setTimeout`, cleared once response headers arrive (streaming bodies aren't further time-capped, only the initial connect). The `catch` block now distinguishes a timeout-triggered abort from a client-close-triggered abort and returns a proper `504` with a clear message in the timeout case, instead of leaving the connection hanging. Verified with a local test harness that simulates a provider that accepts the connection but never responds: request now fails clean in ~2s (test used a shortened 2s timeout) instead of hanging, returning `504 {"error":{"message":"Timed out waiting for ... to respond after ...ms."}}`.
Note: while implementing this fix, an initial version referenced the block-scoped `provider` variable (declared inside the `try`) from the `catch` block, which isn't visible there — caught by the same test harness (500 `ReferenceError` instead of the intended 504) and fixed by hoisting `provider`, `timedOut`, and `timeoutId` above the `try`.
