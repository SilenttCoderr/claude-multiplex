# Roadmap: Claude Code Multiplexer (claude-multiplex)

## Overview

We will build the Claude Code Multiplexer from scratch, starting with the interactive TUI configuration, building the local HTTP proxy server, implementing bi-directional payload and streaming translations, adding tool-use compatibility, setting up unified model discovery, and finally handling process lifecycle management to boot Claude Code seamlessly with any provider.

## Phases

- [x] **Phase 1: CLI entry point & Config Manager** - Interactive TUI settings, API key manager, and JSON config persistence. (completed 2026-07-08)
- [x] **Phase 2: Local HTTP Proxy Server** - Lightweight Node HTTP server with dynamic port scanning. (completed 2026-07-08)
- [x] **Phase 3: Basic Request/Response Translation** - Prepending system prompts and mapping simple chat payloads. (completed 2026-07-08)
- [x] **Phase 4: SSE Streaming Translation** - Line-buffered Server-Sent Events parser and stream writer. (completed 2026-07-08)
- [x] **Phase 5: Tool Calling Schema & Stream translation** - Map Anthropic tool schemas to OpenAI functions and convert stream arguments. (completed 2026-07-09)
- [x] **Phase 6: Unified Model Discovery & Dynamic Routing** - Aggregate models on `/v1/models` and route requests by model prefix. (completed 2026-07-09)
- [x] **Phase 7: Fallback Slots & Process Spawning** - Map default slots and launch Claude Code as a child process. (completed 2026-07-09)
- [x] **Phase 8: End-to-End Integration & TUI refinement** - Connect all components and perform manual verification. (completed 2026-07-09)
- [x] **Phase 9: Add all possible API providers** - Add additional API providers like Groq, DeepInfra, OpenCode, and others. (completed 2026-07-11)

## Phase Details

### Phase 1: CLI entry point & Config Manager
**Goal**: Implement key management, TUI selection, and configuration storage.
**Depends on**: Nothing (first phase)
**Requirements**: CONF-01, CONF-02, CONF-03, CONF-04
**Success Criteria** (what must be TRUE):
  1. User can run `claude-multiplex` and configure/save keys in config.json.
  2. User can specify a default provider/model in the config.
  3. User can bypass the CLI menu if a default is set, or force selection with `--select`.
**Plans**: 1 plan

Plans:
- [x] 01-01: Build CLI configuration utility and interactive setup menu.

### Phase 2: Local HTTP Proxy Server
**Goal**: Initialize a local HTTP proxy server that finds an open port dynamically.
**Depends on**: Phase 1
**Requirements**: PRXY-01, PRXY-02, PRXY-03
**Success Criteria** (what must be TRUE):
  1. Proxy server starts up on port 4040 (or next available).
  2. Server cleanly shuts down on process exit.
**Plans**: 1 plan

Plans:
- [x] 02-01: Implement proxy server with dynamic port scanner and clean connection shutdown.

### Phase 3: Basic Request/Response Translation
**Goal**: Build basic payload translation from Anthropic Messages structure to OpenAI Chat Completions.
**Depends on**: Phase 2
**Requirements**: TRAN-01
**Success Criteria** (what must be TRUE):
  1. Non-streaming, non-tool requests sent by Claude Code are successfully converted to OpenAI payloads.
  2. The non-streaming response is converted back to Anthropic message format.
**Plans**: 1 plan

Plans:
- [x] 03-01: Build format translation for standard messages and basic responses.

### Phase 4: SSE Streaming Translation
**Goal**: Translate Server-Sent Events (SSE) streaming chunks from OpenAI to Anthropic.
**Depends on**: Phase 3
**Requirements**: TRAN-02, TRAN-03
**Success Criteria** (what must be TRUE):
  1. Stream chunks are parsed safely using line buffering.
  2. OpenAI completion chunks are converted to Anthropic `content_block_delta` events.
  3. Claude Code terminal prints incoming text smoothly.
**Plans**: 1 plan

Plans:
- [x] 04-01: Implement line-buffered stream translation for Server-Sent Events.

### Phase 5: Tool Calling Schema & Stream translation
**Goal**: Implement tool-use translation (schema mappings and streamed tool calls).
**Depends on**: Phase 4
**Requirements**: TOOL-01, TOOL-02
**Success Criteria** (what must be TRUE):
  1. Anthropic tools are successfully converted to OpenAI functions.
  2. OpenAI function calls are translated back to Anthropic `tool_use` stream events.
  3. Claude Code can successfully call tools through the proxy.
**Plans**: 1 plan

Plans:
- [x] 05-01: Implement tool-use structure translation and stream args mapping.

### Phase 6: Unified Model Discovery & Dynamic Routing
**Goal**: Implement unified model list aggregating and prefix-based routing.
**Depends on**: Phase 5
**Requirements**: ROUT-01, ROUT-02, ROUT-03, ROUT-04
**Success Criteria** (what must be TRUE):
  1. The `GET /v1/models` endpoint aggregates all models from configured providers with prefixes.
  2. Claude Code displays these models in the `/model` selector.
  3. The proxy routes requests dynamically based on the prefix of the selected model.
**Plans**: 1 plan

Plans:
- [x] 06-01: Build aggregate model listing and prefix routing router.

### Phase 7: Fallback Slots & Process Spawning
**Goal**: Implement fallback slots and child process runner.
**Depends on**: Phase 6
**Requirements**: PROC-01, PROC-02, PROC-03, PROC-04
**Success Criteria** (what must be TRUE):
  1. Non-prefixed Anthropic models are mapped to the active provider model, preventing crashes.
  2. Claude Code CLI is successfully spawned as a child process with overridden environment variables.
  3. Pressing Ctrl+C exits both Claude Code and the proxy server cleanly.
**Plans**: 1 plan

Plans:
- [x] 07-01: Implement fallback slot mapping and launch Claude Code as a child process.

### Phase 8: End-to-End Integration & TUI refinement
**Goal**: Connect all modules, refine CLI prompts, and test with multiple providers.
**Depends on**: Phase 7
**Requirements**: All
**Success Criteria** (what must be TRUE):
  1. User can run a complete coding session using local Ollama or cloud OpenRouter through `claude-multiplex` with zero issues.
  2. Terminal UI looks premium and handles error cases gracefully.
**Plans**: 1 plan

Plans:
- [x] 08-01: Perform E2E validation, package packaging, and manual verification with Ollama and OpenRouter.

### Phase 9: Add all possible API providers
**Goal**: Add support for additional LLM providers (Groq, DeepInfra, OpenCode, etc.) in the TUI configuration presets and proxy routing.
**Depends on**: Phase 8
**Requirements**: All
**Success Criteria** (what must be TRUE):
  1. User can choose new providers (Groq, DeepInfra, OpenCode, etc.) in the CLI setup wizard.
  2. Model discovery and prefix routing successfully support the new providers.
**Plans**: 1 plan

Plans:
- [x] 09-01: Add support for Groq, DeepInfra, OpenCode, and other OpenAI-compatible endpoints to TUI presets and proxy routers.

## Progress

Execution Order: Phases execute in numeric order: 1 ➔ 2 ➔ 3 ➔ 4 ➔ 5 ➔ 6 ➔ 7 ➔ 8 ➔ 9

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. CLI entry point & Config Manager | 1/1 | Complete    | 2026-07-08 |
| 2. Local HTTP Proxy Server | 1/1 | Complete    | 2026-07-08 |
| 3. Basic Request/Response Translation | 1/1 | Complete    | 2026-07-08 |
| 4. SSE Streaming Translation | 1/1 | Complete    | 2026-07-08 |
| 5. Tool Calling Schema & Stream translation | 1/1 | Complete    | 2026-07-09 |
| 6. Unified Model Discovery & Dynamic Routing | 1/1 | Complete    | 2026-07-09 |
| 7. Fallback Slots & Process Spawning | 1/1 | Complete    | 2026-07-09 |
| 8. End-to-End Integration & TUI refinement | 1/1 | Complete    | 2026-07-09 |
| 9. Add all possible API providers | 1/1 | Complete    | 2026-07-11 |
