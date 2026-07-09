# Requirements: Claude Code Multiplexer (claude-multiplex)

**Defined:** 2026-07-08
**Core Value:** Power Claude Code's terminal interface and agentic loop using any local or cloud LLM provider seamlessly, with dynamic model selection inside the session.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Configuration & Keys (CONF)

- [x] **CONF-01**: User can interactively configure and persist API keys for providers in `~/.claude-multiplex/config.json`.
- [x] **CONF-02**: User can select a provider and model as default in config.
- [x] **CONF-03**: User can bypass the CLI menu if a default provider/model is set in config.
- [x] **CONF-04**: User can run `claude-multiplex --select` to force the selection menu even if a default is set.

### Proxy Server & Ports (PRXY)

- [x] **PRXY-01**: Tool runs a local HTTP proxy server inside the process.
- [x] **PRXY-02**: Tool automatically finds an open port (starting at 4040) to bind the proxy server.
- [x] **PRXY-03**: Proxy server handles clean connection closing on client disconnect.

### Request & SSE Stream Translation (TRAN)

- [x] **TRAN-01**: Proxy translates Anthropic request format `/v1/messages` (specifically prepending `system` prompts to the `messages` array) to OpenAI `/v1/chat/completions` payload.
- [x] **TRAN-02**: Proxy processes streaming responses (SSE) and translates OpenAI chat chunks to Anthropic messages chunks (e.g., `content_block_delta`, `message_delta`, `message_stop`) in real-time.
- [x] **TRAN-03**: Proxy buffers TCP fragments by line (`\n`) to prevent JSON parsing errors on split chunks.

### Tool Call Adapter (TOOL)

- [x] **TOOL-01**: Proxy maps tool definitions request schema (Anthropic tool array `input_schema` mapped to OpenAI function parameters schema).
- [x] **TOOL-02**: Proxy parses OpenAI function call deltas inside SSE stream to emit corresponding Anthropic `content_block_delta` frames containing `input_json_delta` fields.

### Model Discovery & Prefix Routing (ROUT)

- [x] **ROUT-01**: Proxy exposes a unified `/v1/models` endpoint aggregating models from all active providers.
- [x] **ROUT-02**: All aggregated models return with a provider prefix (`provider:model_name`) to enable unique identification in flat selectors.
- [x] **ROUT-03**: Proxy intercepts incoming completions and routes request payload to matching provider base URL if prefix matches a configured active provider.
- [x] **ROUT-04**: Proxy strips provider prefix from model parameters before forwarding payload to target provider backend to avoid routing/model schema errors.

### Fallback Mapping & Process Lifecycle (PROC)

- [x] **PROC-01**: Proxy detects standard Anthropic models (`claude-3-5-sonnet...`) and maps them to equivalent default model IDs for active providers if they don't natively support Anthropic models.
- [x] **PROC-02**: CLI wrapper spawns the `claude` CLI subprocess directly, configuring environment variables (like `ANTHROPIC_BASE_URL` pointing to our proxy port, and `ANTHROPIC_API_KEY` set to a dummy value so the Claude CLI doesn't block on absent keys).
- [x] **PROC-03**: Proxy intercepts system signals (like SIGINT/Ctrl+C) to terminate child processes gracefully and stop socket listeners.
- [x] **PROC-04**: Tool outputs execution logs for local troubleshooting, detailing routed requests, translated bodies, and dynamic configurations.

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
| CONF-01 | Phase 1 | Complete |
| CONF-02 | Phase 1 | Complete |
| CONF-03 | Phase 1 | Complete |
| CONF-04 | Phase 1 | Complete |
| PRXY-01 | Phase 2 | Complete |
| PRXY-02 | Phase 2 | Complete |
| PRXY-03 | Phase 2 | Complete |
| TRAN-01 | Phase 3 | Complete |
| TRAN-02 | Phase 4 | Complete |
| TRAN-03 | Phase 4 | Complete |
| TOOL-01 | Phase 5 | Complete |
| TOOL-02 | Phase 5 | Complete |
| ROUT-01 | Phase 6 | Complete |
| ROUT-02 | Phase 6 | Complete |
| ROUT-03 | Phase 6 | Complete |
| ROUT-04 | Phase 6 | Complete |
| PROC-01 | Phase 7 | Complete |
| PROC-02 | Phase 7 | Complete |
| PROC-03 | Phase 7 | Complete |
| PROC-04 | Phase 7 | Complete |

**Coverage:**
- v1 requirements: 20 total
- Mapped to phases: 20
- Unmapped: 0 🌟

---
*Requirements defined: 2026-07-08*
*Last updated: 2026-07-09 after Phase 7*
