# Requirements: Claude Code Multiplexer (claude-multiplex)

**Defined:** 2026-07-08
**Core Value:** Power Claude Code's terminal interface and agentic loop using any local or cloud LLM provider seamlessly, with dynamic model selection inside the session.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Configuration & Keys (CONF)

- [ ] **CONF-01**: User can interactively configure and persist API keys for providers in `~/.claude-multiplex/config.json`.
- [ ] **CONF-02**: User can select a provider and model as default in config.
- [ ] **CONF-03**: User can bypass the CLI menu if a default provider/model is set in config.
- [ ] **CONF-04**: User can run `claude-multiplex --select` to force the selection menu even if a default is set.

### Proxy Server & Ports (PRXY)

- [ ] **PRXY-01**: Tool runs a local HTTP proxy server inside the process.
- [ ] **PRXY-02**: Tool automatically finds an open port (starting at 4040) to bind the proxy server.
- [ ] **PRXY-03**: Proxy server handles clean connection closing on client disconnect.

### Request & SSE Stream Translation (TRAN)

- [ ] **TRAN-01**: Proxy translates Anthropic request format `/v1/messages` (specifically prepending `system` prompts to the `messages` array) to OpenAI `/v1/chat/completions` payload.
- [ ] **TRAN-02**: Proxy processes streaming responses (SSE) and translates OpenAI chat chunks to Anthropic messages chunks (e.g., `content_block_delta`, `message_delta`, `message_stop`) in real-time.
- [ ] **TRAN-03**: Proxy buffers TCP fragments by line (`\n`) to prevent JSON parsing errors on split chunks.

### Tool Call Adapter (TOOL)

- [ ] **TOOL-01**: Proxy translates Anthropic tool schemas (`input_schema`) in `/v1/messages` requests to OpenAI function call specifications (`parameters`).
- [ ] **TOOL-02**: Proxy intercepts OpenAI streamed tool calls (arguments JSON chunks) and translates them into Anthropic `tool_use` type streaming events.

### Model Discovery & Prefix Routing (ROUT)

- [ ] **ROUT-01**: Proxy aggregates model listings from configured providers on `GET /v1/models` and formats them into an Anthropic model list response.
- [ ] **ROUT-02**: Proxy prefixes model IDs in the models list (e.g. `openrouter:meta-llama/llama-3-70b`, `ollama:qwen2.5-coder`) to specify the provider.
- [ ] **ROUT-03**: Proxy detects prefixed model IDs on `/v1/messages` requests and routes traffic to the respective provider.
- [ ] **ROUT-04**: Tool allows dynamic model switching inside the session using Claude Code's native `/model` picker command.

### Fallback Mapping & Process Lifecycle (PROC)

- [ ] **PROC-01**: Proxy maps standard Anthropic model requests (e.g., `haiku`, `sonnet`, `opus` aliases or `claude-` prefixed IDs) to equivalent active provider models when no provider prefix is specified.
- [ ] **PROC-02**: Tool launches Claude Code as a child process using `child_process.spawn`.
- [ ] **PROC-03**: Tool automatically sets `ANTHROPIC_BASE_URL` to point to the local proxy port and sets target environment variables.
- [ ] **PROC-04**: Tool intercepts parent SIGINT/SIGTERM signals to shut down both the Claude Code process and the local proxy server cleanly.

## v2 Requirements

### Intent-Based Routing

- **INTN-01**: Tool automatically determines prompt complexity and routes cheap tasks (like counting files, listing directories) to local models (e.g., Ollama) and complex coding to cloud models.

### Auto Installer

- **INST-01**: Tool automatically installs/starts Ollama or LM Studio locally if selected but not running.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Native GUI application | Only command-line terminal UI is planned for maximum developer utility. |
| Managing Claude Code auth token | Relies on Claude Code CLI itself to handle any session or auth tokens except provider keys. |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CONF-01 | Phase 1 | Pending |
| CONF-02 | Phase 1 | Pending |
| CONF-03 | Phase 1 | Pending |
| CONF-04 | Phase 1 | Pending |
| PRXY-01 | Phase 2 | Pending |
| PRXY-02 | Phase 2 | Pending |
| PRXY-03 | Phase 2 | Pending |
| TRAN-01 | Phase 3 | Pending |
| TRAN-02 | Phase 4 | Pending |
| TRAN-03 | Phase 4 | Pending |
| TOOL-01 | Phase 5 | Pending |
| TOOL-02 | Phase 5 | Pending |
| ROUT-01 | Phase 6 | Pending |
| ROUT-02 | Phase 6 | Pending |
| ROUT-03 | Phase 6 | Pending |
| ROUT-04 | Phase 6 | Pending |
| PROC-01 | Phase 7 | Pending |
| PROC-02 | Phase 7 | Pending |
| PROC-03 | Phase 7 | Pending |
| PROC-04 | Phase 7 | Pending |

**Coverage:**
- v1 requirements: 20 total
- Mapped to phases: 20
- Unmapped: 0 🌟

---
*Requirements defined: 2026-07-08*
*Last updated: 2026-07-08 after initial definition*
