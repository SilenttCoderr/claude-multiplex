# Handoff — claude-multiplex debugging session

Written 2026-07-11 for a fresh Cowork session to pick up where this one left off. Read this first before touching the project.

## What this project is

`claude-multiplex` — a Node.js CLI (`bin/claude-multiplex.js`) that runs a local Express proxy so Claude Code can talk to alternative LLM providers (NVIDIA NIM, Google Gemini, OpenRouter, Ollama, etc.) by translating between the Anthropic `/v1/messages` API and OpenAI-compatible `/v1/chat/completions` APIs. Core files: `src/proxy.js` (server + routing), `src/translator.js` (request/response/streaming translation), `src/config.js`, `src/logger.js`, `src/tui.js` (setup wizard).

Project status per `.planning/STATE.md`: all 8 GSD phases marked complete (100%) as of 2026-07-09.

## What happened this session

1. **Code review** of the whole `src/` tree. Found 3 bugs (all in `translator.js`) and 3 risks (2 in `proxy.js`, 1 accepted). Logged to `bug.md` / `risk.md` (both new files in project root — not yet committed).
2. **Fixed all 3 bugs and the 2 actionable risks**:
   - `AnthropicStreamTranslator` didn't close a `tool_use` block before resuming text — fixed with `activeBlockType` tracking.
   - `createLineStreamProcessor` kept re-firing `onLimitExceeded` after tripping the 64KB line limit — fixed with a `stopped` flag.
   - Streaming responses hardcoded `input_tokens: 0` — fixed by adding `estimateTokenCount()` and wiring it through.
   - Proxy server bound to all network interfaces (`0.0.0.0`), no auth — fixed by binding explicitly to `127.0.0.1` (both `findOpenPort` and the real listener).
   - (Plaintext API keys in config — left as accepted risk; already mitigated by 0600 file permissions.)
3. **Verified fixes** two ways:
   - Local/mocked runtime tests (in my sandbox scratch dir, since the sandbox has no internet access at all — confirmed via failed `curl` to arbitrary domains).
   - **Real end-to-end tests run by the user on their own Windows machine** (I can't reach the internet or type into their terminal — computer-use is blocked from typing into Terminal/IDE-tier apps by design, so this was manual: I wrote the script, user ran it, pasted output back).
4. **Found + fixed a 4th bug** during the real-API test round: `proxy.js`'s outbound `fetch()` to the provider had **no timeout**, so a hung/unresponsive upstream hung the whole request forever (this is literally what the user hit against NVIDIA). Added a 30s `AbortController` timeout that returns a clean `504` instead. (Caught and fixed a variable-scoping slip of my own in the process — see `bug.md` for the full story.)

## Latest real-API test results (user's machine, both real keys)

Ran via `_exhaustive_test.mjs` (still sitting in project root, untracked — safe to delete, or reuse for regression testing later. Reads keys from `TEST_NVIDIA_KEY`/`TEST_GOOGLE_KEY` env vars, never writes them anywhere persistent, self-deletes its temp config on exit).

- **Gemini: 5/5 passed**, including forced tool-calling with streaming — this directly exercises the exact bug fixed in #2 above, confirmed working against a real streamed response.
- **Error paths: all correct** — bad API key → 403 relayed, bad model name → 404 relayed, no-default-provider → 400, unknown route → 404, loopback-only binding confirmed.
- **Timeout fix confirmed**: NVIDIA calls that used to hang forever now return a clean `504` at ~30s.
- **NVIDIA inference calls still fail (504 timeout), but this looks like a provider-side issue, not a code bug**: `/v1/models` (a real live catalog fetch, 124 models) succeeds instantly, proving the key/network path is fine. But actual chat completions to `meta/llama-3.3-70b-instruct` never respond within 30s. Working theory: NVIDIA NIM free-tier cold-start for a 70B model exceeds 30s. **Unconfirmed** — was offering to test a smaller/faster NIM model to verify this theory when the session ended.

## Open items for next session

- [ ] Decide whether to chase the NVIDIA timeout further (try a smaller NIM model to confirm cold-start theory) or accept it as expected free-tier behavior and move on.
- [ ] **Nothing has been committed to git yet.** `git status` shows `src/proxy.js` and `src/translator.js` modified, `bug.md`/`risk.md`/`_exhaustive_test.mjs` untracked. Also `.planning/config.json` shows as modified (unrelated — GSD tool state, not reviewed this session). Review the diff and commit when ready.
- [ ] `_exhaustive_test.mjs` in the project root — decide whether to keep it as a permanent regression test (maybe move into a `test/` dir) or delete it.
- [ ] The two real API keys (NVIDIA + Gemini) the user shared in chat for testing were never written to any persistent file — only briefly to a temp config that self-deletes. If further real-API testing is needed, the user will need to share them again or set up `~/.claude-multiplex/config.json` normally via `npm start`.

## Constraints worth knowing for next session

- This sandbox has **no general internet egress** — confirmed by a failed `curl` to `example.com`. Any test needing real network access to NVIDIA/Gemini/etc. must be run by the user on their own machine.
- Computer-use **cannot type into Command Prompt/Terminal/IDE windows** — this is a hard product-level restriction (click-only tier for terminal apps), not a permissions issue. Don't retry it hoping for a different result; guide the user through copy-paste commands instead.
- The project folder (`C:\Users\ansha\OneDrive\Desktop\claude\claude Plugin`) is OneDrive-synced, and the bash-mounted view of it can lag several seconds to tens of seconds behind actual edits. If `node --check` or similar fails with a truncated-file syntax error right after an edit, it's very likely sync lag, not a real bug — wait and retry, or verify via the Read tool (authoritative) / a local scratch copy instead of trusting bash immediately.
