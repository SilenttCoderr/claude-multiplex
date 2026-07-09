# Claude Code Multiplexer (claude-multiplex)

## What This Is

An interactive CLI wrapper and local proxy adapter for Anthropic's Claude Code CLI. It enables developers to use alternative cloud LLM providers (like OpenRouter, NVIDIA NIM, OpenAI, Google Gemini, xAI) and local LLM engines (like Ollama, LM Studio) directly inside Claude Code.

## Core Value

Power Claude Code's terminal interface and agentic loop using any local or cloud LLM provider seamlessly, with dynamic model selection inside the session.

## Requirements

### Validated

- 🎉 CLI configuration TUI and provider selector — Phase 1
- 🎉 Secure JSON config storage (0600 permissions) — Phase 1
- 🎉 Dynamic model discovery with cache/preset fallback — Phase 1
- 🎉 Default configuration bypass with keypress confirmation — Phase 1
- 🎉 Local HTTP proxy server running Express with dynamic port scan and socket connection teardown — Phase 2
- 🎉 Synchronous request/response format mapping and parameter sanitization — Phase 3
- 🎉 SSE Response streaming translation with line buffering and StringDecoder boundaries — Phase 4
- 🎉 Bidirectional tool calling mapping (definitions, choices, history, sync responses, and streaming arguments deltas) — Phase 5

### Active

- [ ] Unified `/v1/models` endpoint in the proxy returning a prefixed list of models across all active/configured providers (e.g., `openrouter:meta-llama/llama-3-70b`, `ollama:qwen2.5-coder`).
- [ ] Dynamic request routing based on model prefixes, allowing switching providers/models mid-session using Claude Code's native `/model` command.
- [ ] Robust fallback engine mapping Claude Code's fallback slots (`haiku`, `sonnet`, `opus`) to equivalent models on the active provider to prevent crashes when Anthropic keys are absent.

### Out of Scope

- Native GUI application (this is a command-line utility).
- Automatic installation or management of local LLM runtimes like Ollama or LM Studio.
- Managing Claude Code installation itself (assumes `claude` CLI or `npx @anthropic-ai/claude-code` is available).

## Context

- Claude Code is Anthropic's CLI-based agentic developer assistant. It relies on the Anthropic Messages API.
- Setting `ANTHROPIC_BASE_URL` redirects Claude Code's traffic, which enables proxying.
- Other market solutions like `free-claude-code` and `claude-code-router` exist but lack integrated multi-provider key management, local model auto-discovery, fallback slot protection, and native `/model` dynamic switching.

## Constraints

- **Language**: Node.js (JavaScript/TypeScript) to align with Claude Code's ecosystem and simplify CLI deployment.
- **Protocol**: HTTP/SSE (Server-Sent Events) streaming translation must maintain low latency to keep the chat interface responsive.
- **Compatibility**: Tool-calling schemas (Anthropic tools vs OpenAI functions) must translate perfectly to preserve Claude Code's ability to execute shell commands and modify code.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Local Proxy Adapter | Only way to redirect Claude Code's brain to non-Anthropic models | ⌛ Pending |
| Prefix-based routing | Enables switching providers dynamically using the native `/model` command | ⌛ Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? ➔ Move to Out of Scope with reason
2. Requirements validated? ➔ Move to Validated with phase reference
3. New requirements emerged? ➔ Add to Active
4. Decisions to log? ➔ Add to Key Decisions
5. "What This Is" still accurate? ➔ Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check - still the right priority?
3. Audit Out of Scope - reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-07-09 after Phase 5*
