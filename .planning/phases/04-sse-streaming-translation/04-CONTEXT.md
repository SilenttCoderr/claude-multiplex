# Phase 4: SSE Streaming Translation - Context

**Gathered:** 2026-07-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Translate incoming streaming requests (`stream: true`) from Anthropic `/v1/messages` format to OpenAI `/v1/chat/completions`, proxy the request, process the outbound Server-Sent Events (SSE) stream in real-time, buffer and split packet fragments safely by line, and emit translated Anthropic SSE event frames back to the client.

</domain>

<decisions>
## Implementation Decisions

### Outbound Streaming Setup
- Detect `stream: true` in the incoming request body.
- Pass `stream: true` to the translated OpenAI request body.
- Set headers:
  - Client Response: `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no` (disables reverse-proxy buffering).

### Line Buffering & UTF-8 Protection
- Use Node's built-in `StringDecoder` (from the native `string_decoder` module) to safely decode binary stream chunks into strings. This prevents character corruption when multi-byte UTF-8 characters are split across packet boundaries.
- Maintain a string `let streamBuffer = ""` for the session.
- Enforce a **64KB max line limit**: If the buffer exceeds 64KB without finding a newline `\n` character, abort the connection and return an error to prevent memory growth (OOM) crashes.
- Accumulate strings, split on `\n`, iterate through and parse complete lines (starting with `data: `), and store the remaining slice back in the buffer.

### State-Tracking SSE Event Parser
Keep track of the stream progress state using boolean flags to emit the exact sequence of frames expected by Anthropic's SDK:
1. **First Chunk (Text Token Arrival):**
   - Emit `message_start` frame:
     ```json
     event: message_start
     data: {"type": "message_start", "message": {"id": "msg_proxy_...", "type": "message", "role": "assistant", "model": "model_id", "content": [], "stop_reason": null, "stop_sequence": null, "usage": {"input_tokens": 0, "output_tokens": 0}}}
     ```
   - Emit `content_block_start` frame:
     ```json
     event: content_block_start
     data: {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}}
     ```
2. **Token Delta Chunks:**
   - Emit `content_block_delta` frame:
     ```json
     event: content_block_delta
     data: {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": "token_text"}}
     ```
3. **Termination Frame (OpenAI `data: [DONE]` or stream close):**
   - Emit `content_block_stop` frame:
     ```json
     event: content_block_stop
     data: {"type": "content_block_stop", "index": 0}
     ```
   - Emit `message_delta` frame (mapping `finish_reason` to `stop_reason` and adding usage metrics if returned by the provider):
     ```json
     event: message_delta
     data: {"type": "message_delta", "delta": {"stop_reason": "end_turn", "stop_sequence": null}, "usage": {"output_tokens": 0}}
     ```
   - Emit `message_stop` frame:
     ```json
     event: message_stop
     data: {"type": "message_stop"}
     ```
   - Cleanly end the client response socket.

### agent's Discretion
- Specific helper class or generator function used to parse and yield frames.
- Format of stream logs recorded in `proxy.log`.
- Maximum timeout length for idle streams.

</decisions>

<canonical_refs>
## Canonical References

- [Anthropic SSE Streaming API Reference](https://docs.anthropic.com/en/api/streaming)
- [OpenAI SSE Chat Completions Streaming Reference](https://platform.openai.com/docs/api-reference/chat/streaming)

</canonical_refs>

<specifics>
## Specific Ideas

- Check if OpenAI emits empty content deltas (like role announcements) and skip them to avoid sending empty text deltas.

</specifics>

<deferred>
## Deferred Ideas

- Streaming tool call translation (`tool_use` event frames) ➔ Phase 5
- Prefix-based multi-provider routing ➔ Phase 6

</deferred>

---

*Phase: 04-sse-streaming-translation*
*Context gathered: 2026-07-08*
