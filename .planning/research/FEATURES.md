# Features Research

**Domain:** CLI utilities & API proxies
**Researched:** 2026-07-08
**Confidence:** HIGH

## Features Overview

### Must Have (Table Stakes)

*   **Interactive TUI Configuration:** Prompts user to select model providers and input keys.
*   **Secure API Key Persistence:** Stores settings in a local JSON config `~/.claude-multiplex/config.json`.
*   **Local HTTP Proxy Server:** Runs in the background, intercepting Claude Code's requests to `ANTHROPIC_BASE_URL`.
*   **Request Format Translation:** Transforms Anthropic Messages format (`/v1/messages`) to OpenAI Chat Completions format (`/v1/chat/completions`) for OpenAI-compatible backends.
*   **Response SSE Streaming Translation:** Rewrites streaming chunks on the fly from OpenAI Server-Sent Events to Anthropic's exact streaming format, ensuring the terminal UI prints text fluidly.
*   **Tool/Function-Calling Adapter:** Maps Anthropic tools (`input_schema`) to OpenAI functions (`parameters`) and translates the resulting OpenAI function call back into Anthropic's `tool_use` chunk. This is critical for Claude Code's agentic loop.
*   **Model Fallback slots:** Intercepts non-prefixed calls to `haiku`, `sonnet`, and `opus` and maps them to appropriate models on the active provider so background tasks don't crash the session.

### Should Have (Differentiating)

*   **Prefix-Based Routing Engine:** Allows model identifiers to carry provider names (e.g. `openrouter:anthropic/claude-3-5-sonnet` or `ollama:qwen2.5-coder`).
*   **Unified Model Discovery:** Implements `GET /v1/models` in the proxy to aggregate all models across configured providers, outputting them with prefixes in Anthropic-compliant schema.
*   **Native Switching via `/model`:** Enables users to run the `/model` command inside a running Claude Code terminal and switch providers dynamically based on the prefixed ID.
*   **Bypass CLI Menu on Startup:** Detects if a default provider/model is set in config and boots instantly, launching the proxy and Claude Code without asking questions unless `--select` flag is passed.

### Defer (v2+)

*   **Automatic local engine installation:** Auto-installing Ollama or LM Studio.
*   **Intent-based routing:** Automatically evaluating prompt complexity to route simple tasks to local models and complex ones to cloud APIs (deferred to keep v1 simple and predictable).

---
*Features research for: Claude Code Multiplexer*
*Researched: 2026-07-08*
