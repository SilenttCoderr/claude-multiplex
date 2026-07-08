# Phase 4: SSE Streaming Translation - Research

**Gathered:** 2026-07-08
**Status:** Complete

<summary>
This research covers the implementation of a Server-Sent Events (SSE) streaming translation layer. It details safe binary chunk decoding using Node's StringDecoder, line buffering to prevent JSON parsing errors, and stateful event generation to match Anthropic's strict stream schema.
</summary>

<standard_stack>
## Recommended Stack

### Core Technologies
- **Node.js (v20+)**: Built-in runtime.
- **`string_decoder`**: Standard module to prevent UTF-8 boundary split corruptions.
- **`fetch`**: Built-in HTTP client for consuming remote streams.
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: Safe Buffer Decoding and Line Splitting
Using `StringDecoder` to assemble TCP fragments and split cleanly by line `\n`.
```javascript
import { StringDecoder } from 'string_decoder';

export function createLineStreamProcessor(onLine, onLimitExceeded) {
  const decoder = new StringDecoder('utf8');
  let buffer = '';
  const MAX_LINE_LENGTH = 64 * 1024; // 64KB limit

  return {
    processChunk(chunk) {
      buffer += decoder.write(chunk);
      
      if (buffer.length > MAX_LINE_LENGTH && !buffer.includes('\n')) {
        onLimitExceeded();
        return;
      }

      const lines = buffer.split('\n');
      buffer = lines.pop(); // Hold last incomplete slice
      
      for (const line of lines) {
        onLine(line.trim());
      }
    },
    flush() {
      // Decode any remaining bytes
      buffer += decoder.end();
      if (buffer.trim()) {
        onLine(buffer.trim());
      }
    }
  };
}
```

### Pattern 2: Stateful Anthropic SSE Frame Generator
Generating structured SSE event frames sequentially.
```javascript
export class AnthropicStreamTranslator {
  constructor(res, modelId) {
    this.res = res;
    this.modelId = modelId;
    this.hasSentStart = false;
    this.messageId = `msg_proxy_${Date.now()}`;
  }

  writeFrame(event, data) {
    this.res.write(`event: ${event}\n`);
    this.res.write(`data: ${JSON.stringify(data)}\n\n`);
  }

  pushToken(tokenText) {
    if (!this.hasSentStart) {
      // Emit message_start
      this.writeFrame('message_start', {
        type: 'message_start',
        message: {
          id: this.messageId,
          type: 'message',
          role: 'assistant',
          model: this.modelId,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 0, output_tokens: 0 }
        }
      });
      // Emit content_block_start
      this.writeFrame('content_block_start', {
        type: 'content_block_start',
        index: 0,
        content_block: { type: 'text', text: '' }
      });
      this.hasSentStart = true;
    }

    // Emit content_block_delta
    this.writeFrame('content_block_delta', {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text: tokenText }
    });
  }

  terminate(finishReason, usage = {}) {
    let stopReason = 'end_turn';
    if (finishReason === 'length') {
      stopReason = 'max_tokens';
    }

    if (this.hasSentStart) {
      // Emit content_block_stop
      this.writeFrame('content_block_stop', {
        type: 'content_block_stop',
        index: 0
      });
      // Emit message_delta
      this.writeFrame('message_delta', {
        type: 'message_delta',
        delta: { stop_reason: stopReason, stop_sequence: null },
        usage: { output_tokens: usage.completion_tokens || 0 }
      });
    }

    // Emit message_stop
    this.writeFrame('message_stop', { type: 'message_stop' });
    this.res.end();
  }
}
```
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

- Raw Buffer decoding: Do not convert raw binary packets directly to strings using `chunk.toString()`. Always use `StringDecoder` to prevent UTF-8 replace character corruption.
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Reverse Proxy Buffering
- **What goes wrong**: Nginx or other local development firewalls buffer standard HTTP writes. This causes all tokens to build up and dump at once, making streaming look extremely laggy.
- **How to avoid**: Force disable buffering by setting header `X-Accel-Buffering: no` in the Express response.

### Pitfall 2: Memory Bloat
- **What goes wrong**: An infinite stream or a stream missing a newline character will grow the buffer until OOM.
- **How to avoid**: Enforce the `64KB` maximum limit and drop connection if exceeded.
</common_pitfalls>

<sources>
## Sources

### Primary (HIGH confidence)
- [Anthropic SSE Specifications](https://docs.anthropic.com/en/api/streaming)
- [NodeJS string_decoder Module Documentation](https://nodejs.org/api/string_decoder.html)
</sources>

---
*Phase: 04-sse-streaming-translation*
*Research completed: 2026-07-08*
