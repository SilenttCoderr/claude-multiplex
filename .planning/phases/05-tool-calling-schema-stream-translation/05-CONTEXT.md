# Phase 5: Tool Calling Schema & Stream translation - Context

**Gathered:** 2026-07-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Translate Anthropic request tool definitions and `tool_choice` forcing variables to OpenAI function calling payloads, split history messages containing tool invocations and user tool results into standard OpenAI message blocks, and translate streamed OpenAI function argument delta chunks into sequential Anthropic tool use streaming event frames in real-time.

</domain>

<decisions>
## Implementation Decisions

### 1. Request Tool Definitions & Choice Mapping
- Wrap `tools` list: Convert Anthropic `{ name, description, input_schema }` to OpenAI `{ type: "function", function: { name, description, parameters: input_schema } }`.
- Map `tool_choice`:
  - `{ type: "auto" }` ➔ `"auto"`
  - `{ type: "any" }` ➔ `"required"`
  - `{ type: "tool", name: "tool_name" }` ➔ `{ type: "function", function: { name: "tool_name" } }`

### 2. Message History Tool Calls & Results Translation
- **Assistant Message Tool Calls:**
  - If an assistant message contains `tool_use` blocks in its `content` array:
    - Convert them to OpenAI `tool_calls` array elements.
    - Convert `input` (object) to `arguments` string via `JSON.stringify(input)`.
    - Preserve any text block in `content` string.
- **User Message Tool Results:**
  - If a user message contains `tool_result` blocks in its `content` array:
    - For each `tool_result` block, push a separate message object to OpenAI messages:
      ```json
      {
        "role": "tool",
        "tool_call_id": tool_use_id,
        "content": content
      }
      ```
    - Note: If there are also regular text content blocks in the same user message, keep them as a separate `"role": "user"` message.

### 3. Stateful Streaming Tool Use Event Parser
In `AnthropicStreamTranslator`, track active streaming tool call indices to translate chunk deltas:
- Track active tool call status: `activeToolCall = { index, id, name, contentBlockIndex }`.
- When an OpenAI chunk delta contains `tool_calls` entry:
  - If `activeToolCall` is null, or `activeToolCall.index !== toolCall.index`:
    - If there was a previous active tool call, terminate it first by emitting `content_block_stop`.
    - Emit `content_block_start` type `tool_use` (incrementing content block index, e.g. `1` if text was index `0`):
      ```json
      event: content_block_start
      data: {"type": "content_block_start", "index": blockIndex, "content_block": {"type": "tool_use", "id": toolCall.id, "name": toolCall.function.name, "input": {}}}
      ```
    - Set `activeToolCall = { index: toolCall.index, id: toolCall.id, name: toolCall.function.name, contentBlockIndex: blockIndex }`.
  - Emit `content_block_delta` type `input_json_delta`:
    ```json
    event: content_block_delta
    data: {"type": "content_block_delta", "index": activeToolCall.contentBlockIndex, "delta": {"type": "input_json_delta", "partial_json": toolCall.function.arguments}}
    ```
- When terminating the stream:
  - If `activeToolCall` is set, emit `content_block_stop` for `activeToolCall.contentBlockIndex` first before emitting the final message-level stop frames.

### agent's Discretion
- Variable naming inside `src/translator.js`.
- Log output patterns tracking active tool calls in `proxy.log`.

</decisions>

<canonical_refs>
## Canonical References

- [Anthropic Tool Use Guide](https://docs.anthropic.com/en/docs/build-with-claude/tool-use)
- [OpenAI Function Calling Guide](https://platform.openai.com/docs/guides/function-calling)

</canonical_refs>

<specifics>
## Specific Ideas

- If tool call arguments contain escaped markdown text (e.g. commands), ensure they stringify and parse correctly.
- In some local model engines, tool names can contain spaces or special characters. Strip or replace them if the provider requires clean names.

</specifics>

<deferred>
## Deferred Ideas

- None. Tool translation is the final core translation module required for Claude Code's agentic loop.

</deferred>

---

*Phase: 05-tool-calling-schema-stream-translation*
*Context gathered: 2026-07-08*
