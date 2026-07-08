# Project Research Summary

**Project:** Claude Code Multiplexer
**Domain:** Developer CLI Tools & HTTP proxies
**Researched:** 2026-07-08
**Confidence:** HIGH

## Executive Summary

The Claude Code Multiplexer (`claude-multiplex`) is an interactive CLI wrapper and proxy server designed to route Anthropic's Claude Code CLI traffic to alternative local or cloud LLM providers. By intercepting calls to the Messages API and translating them to OpenAI-compatible formats on the fly, developers can run Claude Code on top of custom providers (like OpenRouter, NVIDIA NIM, OpenAI, Google Gemini, xAI) and local servers (like Ollama, LM Studio).

The main technical complexity lies in translating Server-Sent Events (SSE) streaming chunks and adapting Anthropic's tool-calling format (`input_schema`) to OpenAI's function-calling format (`parameters`) without latency. Furthermore, to make the tool truly plug-and-play, we must intercept Claude Code's model queries and fallback slots to prevent crashes when Anthropic credentials are absent.

## Key Findings

### Recommended Stack

*   **Runtime:** Node.js (v20+) with native ES Modules (ESM).
*   **CLI UX:** `@clack/prompts` for premium terminal user interface aesthetics, and `picocolors` for text formatting.
*   **Networking:** Native Node.js `http` module for building the local proxy server (ensures low-latency streams and zero dependency bloat).
*   **HTTP Client:** Native `fetch` (powered by Node's built-in Undici) for making backend API calls.

### Expected Features

**Must have (table stakes):**
*   Interactive CLI TUI for selecting providers and inputting keys.
*   Configuration storage in `~/.claude-multiplex/config.json`.
*   Local proxy server intercepting `ANTHROPIC_BASE_URL` traffic.
*   Bi-directional translation for standard chats, streaming (SSE), and tool use (Anthropic tools <-> OpenAI functions).
*   Mapping default Anthropic model slots (`haiku`, `sonnet`, `opus`) to avoid crashes.

**Should have (differentiators):**
*   Unified model discovery aggregating models across configured providers on `GET /v1/models`.
*   Prefix-based routing (e.g., `openrouter:anthropic/claude-3.5-sonnet`) to allow dynamic provider/model switching via the native `/model` command.
*   Default model boot (bypass selection menu on startup).

**Defer (v2+):**
*   Automatic installation of local engines (Ollama, LM Studio).
*   Intent-based routing (auto-routing simple tasks to cheap models).

### Architecture Approach

*   **CLI Manager** initiates the process, reads settings, and prompts the user if no default is specified.
*   **Proxy Server** starts on a dynamic port (e.g., 4040+) and intercepts `GET /v1/models` and `POST /v1/messages`.
*   **Translation Layer** runs JSON schemas and SSE text chunk conversions.
*   **Child Process Spawner** runs `npx @anthropic-ai/claude-code` and binds its environment to the local proxy.

### Critical Pitfalls

1.  **Tool-Call Streams:** Translating OpenAI streamed tool calls (sent as JSON chunks) to Anthropic tool-use events requires buffering and rebuilding the payload structure.
2.  **Model Slot Fallbacks:** Claude Code makes background calls targeting Anthropic model IDs. We must route all non-prefixed Anthropic models to the active provider to prevent crashes.
3.  **SSE Buffering:** TCP fragmentation can split or merge SSE messages. We must buffer by line (`\n`) to parse chunks safely.

## Implications for Roadmap

Based on research, the suggested phase structure:

### Phase 1: Core CLI & Configuration
*   **Goal:** Build key storage and TUI selection menu.
*   **Deliverable:** Configuration files and interactive CLI options using `@clack/prompts`.

### Phase 2: Local HTTP Proxy Server
*   **Goal:** Start the proxy server, find ports dynamically, and intercept base routes.
*   **Deliverable:** Dynamic port scanner and Node `http` server.

### Phase 3: Basic Request/Response Format Translation
*   **Goal:** Translate standard chat requests and single-block text responses (no stream, no tools).
*   **Deliverable:** Request mapper translating Anthropic payloads to OpenAI.

### Phase 4: SSE Streaming Translation
*   **Goal:** Translate SSE streams chunk-by-chunk between formats.
*   **Deliverable:** Line-buffered stream reader rewriting events on the fly.

### Phase 5: Tool Use Translation
*   **Goal:** Map Anthropic tool schemas to OpenAI function calling and back.
*   **Deliverable:** Bi-directional tool schema and stream arguments translator.

### Phase 6: Unified Model Discovery & Dynamic Router
*   **Goal:** Implement prefix-based model routing and aggregate model listings.
*   **Deliverable:** Unified `/v1/models` endpoint and dynamic prefix-based routing.

### Phase 7: Model Slot Mappings & Process Lifecycle
*   **Goal:** Map default slots (haiku/sonnet/opus) and spawn Claude Code.
*   **Deliverable:** Spawning engine, process clean-up on exit, and fallback mappings.

---
*Research completed: 2026-07-08*
*Ready for roadmap: yes*
