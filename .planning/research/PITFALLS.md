# Pitfalls Research

**Domain:** CLI utilities & API proxies
**Researched:** 2026-07-08
**Confidence:** HIGH

## Critical Pitfalls

### 1. Tool Call Parameter Mapping Mismatch
*   **The Issue:** Anthropic defines tools with `input_schema` (a JSON Schema object). OpenAI defines functions with `parameters` (also a JSON Schema object). When sending tool descriptions, we must convert `input_schema` to `parameters`.
*   **The Critical Bug:** When the model calls a tool:
    *   OpenAI streams tool calls inside `choices[0].delta.tool_calls` as a JSON string chunk (in arguments).
    *   Anthropic streams tool calls in chunks: `content_block_start` (type `tool_use` with ID and name) followed by `content_block_delta` (type `input_json_delta` containing raw JSON string chunks).
    *   If the proxy fails to correctly capture and format the tool call chunks, Claude Code will receive malformed tool requests and crash.
*   **Mitigation:** The stream translator must keep track of active tool stream chunks, collect the arguments, and yield `content_block_delta` events with `input_json_delta` fields on the fly.

### 2. Missing fallback model slots crashes
*   **The Issue:** Claude Code uses multiple environment variables or defaults for different tasks (Haiku, Sonnet, Opus). Even if the user changes the main model, Claude Code might fire background calls for `claude-3-5-haiku-20241022` or `claude-3-5-sonnet-20241022` directly.
*   **The Critical Bug:** If the user doesn't have an Anthropic subscription, these background calls will fail, hanging or crashing the terminal.
*   **Mitigation:** The proxy MUST capture all standard Anthropic model requests (e.g. models starting with `claude-`) and redirect them to the active selected model or provider.

### 3. Port Conflicts for Proxy Server
*   **The Issue:** If port 4040 is hardcoded and already in use by another local server (like another proxy or dev server), the application will crash with `EADDRINUSE`.
*   **Mitigation:** Use a dynamic port finder or attempt to bind to a default port (e.g. 4040) and fallback to random/incrementing ports, passing the resolved port to `ANTHROPIC_BASE_URL`.

### 4. SSE Buffer Chunk Splitting
*   **The Issue:** TCP streams do not guarantee that one network packet contains exactly one complete line or one SSE event. Multiple SSE events can be merged, or a single event line can be split.
*   **The Critical Bug:** Parsing chunks as string directly without line buffering will cause syntax errors in JSON parsing of SSE payloads.
*   **Mitigation:** Implement a line-buffer in the proxy streaming reader that splits incoming bytes by `\n` and processes full lines only.

### 5. Chat History & System Prompt prepending
*   **The Issue:** Anthropic has a top-level `system` parameter in its request payload. OpenAI-compatible endpoints require system prompts to be the first message in the `messages` array with `role: "system"`.
*   **Mitigation:** In the request translator, always verify if `system` is present. If so, create a new `messages` array, prepend the system prompt as the first element, and copy the remaining messages.

---
*Pitfalls research for: Claude Code Multiplexer*
*Researched: 2026-07-08*
