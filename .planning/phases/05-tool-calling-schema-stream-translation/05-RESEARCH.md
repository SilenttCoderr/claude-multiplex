# Phase 5: Tool Calling Schema & Stream translation - Research

**Gathered:** 2026-07-09
**Status:** Complete

<summary>
This research details the structural mappings required to bridge Anthropic's Messages tool-use protocol and OpenAI's Chat Completions function-calling protocol. It covers request parameter translation, conversational history conversion of tool calls and tool results, and stateful streaming delta translations.
</summary>

<standard_stack>
## Recommended Stack

- **Node.js (v20+)**: Native JSON methods and array operators to handle key translations.
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: Tool Definitions Mapping
Anthropic tool specs map directly to OpenAI function specs wrapped in the `type: "function"` container.
```javascript
// Anthropic format:
// { name, description, input_schema }
// OpenAI format:
// { type: "function", function: { name, description, parameters } }

export function translateTools(anthropicTools) {
  if (!Array.isArray(anthropicTools)) return undefined;
  return anthropicTools.map(tool => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema
    }
  }));
}
```

### Pattern 2: Conversational History Translation
Anthropic passes history as alternating role messages where tool invocations and results reside inside message content blocks. OpenAI expects separate role messages.

#### Assistant Tool Invocations
If Anthropic message role is `'assistant'` and contains tool use:
- Extract `tool_use` blocks.
- Wrap as OpenAI `tool_calls` array, converting the `input` object to a stringified JSON string: `JSON.stringify(input)`.

#### User Tool Results
If Anthropic message role is `'user'` and contains tool results:
- Map each tool result block into a separate message with `role: "tool"` and `tool_call_id`.
- Ensure any accompanying text content blocks are pushed as a standard `role: "user"` message.

### Pattern 3: Stateful Streaming Tool Deltas
OpenAI streams tool arguments chunk-by-chunk. Anthropic requires a specific sequence of block-level event frames.
- **`content_block_start`**: Signals that a tool call index has started:
  ```json
  event: content_block_start
  data: {"type": "content_block_start", "index": 1, "content_block": {"type": "tool_use", "id": "call_123", "name": "get_weather", "input": {}}}
  ```
- **`content_block_delta`**: Sends JSON argument string chunks:
  ```json
  event: content_block_delta
  data: {"type": "content_block_delta", "index": 1, "delta": {"type": "input_json_delta", "partial_json": "{\""}}
  ```
- **`content_block_stop`**: Emitted when the tool call finishes.

A state tracker in the stream translator stores the `index`, `id`, and `name` of the active streaming tool call. If the incoming chunk shifts to a new index, the previous block is stopped, and a new start block is emitted.
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

- Avoid manually parsing argument strings chunk-by-chunk to build a full JSON object in the streaming path. Just pass the raw arguments delta string directly as `partial_json` in the `input_json_delta` frame to let the client parse it.
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Multi-Tool Concurrent Calls
- **What goes wrong**: OpenAI models can emit multiple tool calls simultaneously in a single response.
- **How to avoid**: Ensure the conversational history parser maps the full array of `tool_calls` (looping through all elements) and doesn't just parse the first one.

### Pitfall 2: Escaped JSON Arguments
- **What goes wrong**: Raw JSON arguments emitted by OpenAI can contain escaped sequences (like `\n` or `\"`). If decoded incorrectly, the JSON parser might fail.
- **How to avoid**: Safely call `JSON.parse` inside a try-catch block when translating synchronous responses.
</common_pitfalls>

<sources>
## Sources

- [Anthropic Tool Use Guide](https://docs.anthropic.com/en/docs/build-with-claude/tool-use)
- [OpenAI Function Calling Reference](https://platform.openai.com/docs/guides/function-calling)
</sources>

---
*Phase: 05-tool-calling-schema-stream-translation*
*Research completed: 2026-07-09*
