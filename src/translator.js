import { StringDecoder } from 'string_decoder';

export function translateRequest(anthropicBody) {
  const {
    model,
    messages = [],
    system,
    max_tokens,
    stop_sequences,
    temperature,
    top_p,
    stream,
    tools,
    tool_choice
  } = anthropicBody;

  const openaiMessages = [];

  // 1. Prepend System Prompt as role: system at index 0
  // Claude Code sends system as an array of content blocks (with cache_control);
  // strict OpenAI-compatible providers require a plain string.
  if (system) {
    const systemText = Array.isArray(system)
      ? system
          .filter(block => block.type === 'text')
          .map(block => block.text)
          .join('\n\n')
      : system;
    openaiMessages.push({
      role: 'system',
      content: systemText
    });
  }

  // 2. Map Messages & Content Blocks (Dual Mapping with Tool Support)
  for (const msg of messages) {
    if (typeof msg.content === 'string') {
      openaiMessages.push({
        role: msg.role,
        content: msg.content
      });
    } else if (Array.isArray(msg.content)) {
      // Check for user tool results
      if (msg.role === 'user' && msg.content.some(block => block.type === 'tool_result')) {
        // Push any regular text content blocks first
        const textBlocks = msg.content.filter(block => block.type === 'text');
        if (textBlocks.length > 0) {
          const userText = textBlocks.map(block => block.text).join('\n');
          openaiMessages.push({
            role: 'user',
            content: userText
          });
        }

        // Push each tool result as a separate OpenAI tool message
        const resultBlocks = msg.content.filter(block => block.type === 'tool_result');
        for (const block of resultBlocks) {
          let contentStr = '';
          if (typeof block.content === 'string') {
            contentStr = block.content;
          } else if (Array.isArray(block.content)) {
            contentStr = block.content
              .filter(sub => sub.type === 'text')
              .map(sub => sub.text)
              .join('\n');
          }
          openaiMessages.push({
            role: 'tool',
            tool_call_id: block.tool_use_id,
            content: contentStr
          });
        }
      } 
      // Check for assistant tool uses
      else if (msg.role === 'assistant' && msg.content.some(block => block.type === 'tool_use')) {
        const textBlocks = msg.content.filter(block => block.type === 'text');
        const toolUseBlocks = msg.content.filter(block => block.type === 'tool_use');

        const toolCalls = toolUseBlocks.map(block => ({
          id: block.id,
          type: 'function',
          function: {
            name: block.name,
            arguments: JSON.stringify(block.input || {})
          }
        }));

        const assistantMsg = {
          role: 'assistant',
          content: textBlocks.map(block => block.text).join('\n') || null
        };
        if (toolCalls.length > 0) {
          assistantMsg.tool_calls = toolCalls;
        }
        openaiMessages.push(assistantMsg);
      } 
      // Regular content blocks mapping (text only)
      else {
        const textBlocks = msg.content.filter(block => block.type === 'text');
        let content = '';
        if (textBlocks.length === 1) {
          content = textBlocks[0].text;
        } else if (textBlocks.length > 1) {
          content = textBlocks.map(block => ({
            type: 'text',
            text: block.text
          }));
        }
        openaiMessages.push({
          role: msg.role,
          content
        });
      }
    } else {
      // Fallback for empty or unknown content
      openaiMessages.push({
        role: msg.role,
        content: ''
      });
    }
  }

  // 3. Build & Sanitize Parameters
  const openaiBody = {
    model: model,
    messages: openaiMessages,
    stream: stream || false
  };

  if (max_tokens !== undefined) {
    openaiBody.max_tokens = max_tokens;
  }

  if (stop_sequences !== undefined && Array.isArray(stop_sequences)) {
    openaiBody.stop = stop_sequences;
  }

  if (temperature !== undefined) {
    openaiBody.temperature = temperature;
  }

  if (top_p !== undefined) {
    openaiBody.top_p = top_p;
  }

  // Map Tools Schema (Limit to maximum 128 items to satisfy provider bounds like Groq/DeepInfra)
  if (tools && Array.isArray(tools)) {
    if (tools.length > 128) {
      console.error(`Warning: request contained ${tools.length} tools; truncated to 128 to satisfy provider limits. Calls to dropped tools will fail.`);
    }
    const limitedTools = tools.slice(0, 128);
    openaiBody.tools = limitedTools.map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema
      }
    }));
  }

  // Map Tool Choice Option
  if (tool_choice) {
    if (tool_choice.type === 'auto') {
      openaiBody.tool_choice = 'auto';
    } else if (tool_choice.type === 'any') {
      openaiBody.tool_choice = 'required';
    } else if (tool_choice.type === 'tool') {
      openaiBody.tool_choice = {
        type: 'function',
        function: {
          name: tool_choice.name
        }
      };
    }
  }

  return openaiBody;
}

/**
 * Translates an OpenAI /v1/chat/completions response body back to an Anthropic /v1/messages response.
 * @param {object} openaiBody - Incoming OpenAI completions response payload
 * @param {string} requestedModel - The original model ID requested by the client
 * @returns {object} Translated Anthropic messages response payload
 */
export function translateResponse(openaiBody, requestedModel) {
  const choice = openaiBody.choices?.[0] || {};
  const message = choice.message || {};
  const contentText = message.content || '';

  const content = [];
  if (contentText) {
    content.push({
      type: 'text',
      text: contentText
    });
  }

  // Map tool calls if returned
  if (message.tool_calls && Array.isArray(message.tool_calls)) {
    for (const tc of message.tool_calls) {
      let inputObj = {};
      try {
        inputObj = JSON.parse(tc.function.arguments || '{}');
      } catch (e) {
        inputObj = { raw_arguments: tc.function.arguments };
      }
      content.push({
        type: 'tool_use',
        id: tc.id,
        name: tc.function.name,
        input: inputObj
      });
    }
  }

  // Map finish_reason to stop_reason
  let stopReason = 'end_turn';
  if (choice.finish_reason === 'length') {
    stopReason = 'max_tokens';
  } else if (choice.finish_reason === 'tool_calls') {
    stopReason = 'tool_use';
  } else if (choice.finish_reason === 'stop') {
    stopReason = 'end_turn';
  }

  return {
    id: openaiBody.id || `msg_proxy_${Date.now()}`,
    type: 'message',
    role: 'assistant',
    model: requestedModel,
    content: content.length > 0 ? content : [{ type: 'text', text: '' }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: openaiBody.usage?.prompt_tokens || 0,
      output_tokens: openaiBody.usage?.completion_tokens || 0
    }
  };
}

/**
 * Creates a stateful line-by-line stream processor using StringDecoder.
 * Enforces a 64KB line length limit to prevent OOM memory bloat crashes.
 * @param {function} onLine - Callback triggered on complete line
 * @param {function} onLimitExceeded - Callback triggered when line length limit is exceeded
 * @returns {object} The stream processor object
 */
export function createLineStreamProcessor(onLine, onLimitExceeded) {
  const decoder = new StringDecoder('utf8');
  let buffer = '';
  let stopped = false; // trips once, prevents repeated onLimitExceeded/onLine calls after a fatal error
  const MAX_LINE_LENGTH = 64 * 1024; // 64KB limit

  return {
    processChunk(chunk) {
      if (stopped) return;

      // Safely decode chunks to prevent multi-byte UTF-8 character corruption on boundaries
      buffer += decoder.write(chunk);

      // Check for buffer overflow if no newline is encountered
      if (buffer.length > MAX_LINE_LENGTH && !buffer.includes('\n')) {
        stopped = true;
        buffer = '';
        onLimitExceeded(new Error('Buffer limit exceeded: line exceeds 64KB without newline.'));
        return;
      }

      const lines = buffer.split('\n');
      buffer = lines.pop(); // Retain the last incomplete fragment

      for (const line of lines) {
        onLine(line.trim());
      }
    },
    flush() {
      if (stopped) return;
      // Flush remaining decoded characters
      buffer += decoder.end();
      if (buffer.trim()) {
        onLine(buffer.trim());
      }
    },
    isStopped() {
      return stopped;
    }
  };
}

/**
 * Rough token count estimate (chars / 4) for a request body, used both by the
 * /v1/messages/count_tokens stub and as a placeholder input_tokens value for
 * streaming responses (see AnthropicStreamTranslator), since the real prompt
 * token count usually isn't known until the provider's stream has finished.
 * @param {object} body - Any JSON-serializable request/response body
 * @returns {number} Estimated token count
 */
export function estimateTokenCount(body) {
  const bodyStr = JSON.stringify(body || {});
  return Math.ceil(bodyStr.length / 4);
}

/**
 * Stateful class to generate and emit compliant Anthropic SSE streaming event frames.
 */
export class AnthropicStreamTranslator {
  /**
   * @param {object} res - Express response instance
   * @param {string} modelId - Original requested model ID
   * @param {number} [estimatedInputTokens=0] - Estimated prompt token count (real value usually isn't
   *   known yet when message_start must be sent, so callers pass a best-effort estimate).
   */
  constructor(res, modelId, estimatedInputTokens = 0) {
    this.res = res;
    this.modelId = modelId;
    this.estimatedInputTokens = estimatedInputTokens;
    this.hasSentStart = false;
    this.messageId = `msg_proxy_${Date.now()}`;
    this.contentBlockIndex = -1;
    this.activeToolCall = null;
    this.activeBlockType = null; // null | 'text' | 'tool_use' — tracks what kind of block contentBlockIndex currently points to
  }

  /**
   * Helper to write an EventSource frame to the client connection.
   * @param {string} event - Event name
   * @param {object} data - Data payload
   */
  writeFrame(event, data) {
    if (this.res.writableEnded) return;
    this.res.write(`event: ${event}\n`);
    this.res.write(`data: ${JSON.stringify(data)}\n\n`);
  }

  /**
   * Pushes a parsed text token chunk to the stream.
   * Emits message_start and content_block_start frames if this is the first token.
   * @param {string} tokenText - The token string chunk
   */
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
          usage: {
            input_tokens: this.estimatedInputTokens,
            output_tokens: 0
          }
        }
      });
      this.hasSentStart = true;
    }

    // If a different kind of block (e.g. a tool_use block) is currently open, close it
    // before starting/continuing a text block — blocks can't change type mid-stream.
    if (this.activeBlockType !== 'text') {
      if (this.contentBlockIndex !== -1) {
        this.writeFrame('content_block_stop', {
          type: 'content_block_stop',
          index: this.contentBlockIndex
        });
      }

      this.contentBlockIndex = this.contentBlockIndex === -1 ? 0 : this.contentBlockIndex + 1;
      this.activeToolCall = null;
      this.activeBlockType = 'text';

      // Emit content_block_start
      this.writeFrame('content_block_start', {
        type: 'content_block_start',
        index: this.contentBlockIndex,
        content_block: {
          type: 'text',
          text: ''
        }
      });
    }

    // Emit content_block_delta
    this.writeFrame('content_block_delta', {
      type: 'content_block_delta',
      index: this.contentBlockIndex,
      delta: {
        type: 'text_delta',
        text: tokenText
      }
    });
  }

  /**
   * Pushes a parsed streaming tool call delta chunk to the stream.
   * Emits message_start and content_block_start type tool_use frames.
   * @param {object} toolCall - The tool call chunk object containing index, id, name, and arguments
   */
  pushToolCall(toolCall) {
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
          usage: {
            input_tokens: this.estimatedInputTokens,
            output_tokens: 0
          }
        }
      });
      this.hasSentStart = true;
    }

    const isNewToolBlock = this.activeBlockType !== 'tool_use' || !this.activeToolCall || this.activeToolCall.index !== toolCall.index;

    if (isNewToolBlock) {
      // Whatever block was active (text or a different tool call) needs to be closed first —
      // blocks can't change type or identity mid-stream.
      if (this.contentBlockIndex !== -1) {
        this.writeFrame('content_block_stop', {
          type: 'content_block_stop',
          index: this.contentBlockIndex
        });
      }

      this.contentBlockIndex = this.contentBlockIndex === -1 ? 0 : this.contentBlockIndex + 1;
      const blockIndex = this.contentBlockIndex;

      // Start new tool_use block
      this.writeFrame('content_block_start', {
        type: 'content_block_start',
        index: blockIndex,
        content_block: {
          type: 'tool_use',
          id: toolCall.id || `toolu_${Date.now()}`,
          name: toolCall.function?.name || '',
          input: {}
        }
      });

      this.activeToolCall = {
        index: toolCall.index,
        id: toolCall.id,
        name: toolCall.function?.name || '',
        blockIndex: blockIndex
      };
      this.activeBlockType = 'tool_use';
    }

    const args = toolCall.function?.arguments;
    if (args) {
      this.writeFrame('content_block_delta', {
        type: 'content_block_delta',
        index: this.activeToolCall.blockIndex,
        delta: {
          type: 'input_json_delta',
          partial_json: args
        }
      });
    }
  }

  /**
   * Terminates the stream by writing final event stop frames.
   * @param {string} finishReason - OpenAI choice finish_reason
   * @param {object} usage - OpenAI usage metrics if present
   */
  terminate(finishReason, usage = {}) {
    if (this.res.writableEnded) return;

    let stopReason = 'end_turn';
    if (finishReason === 'length') {
      stopReason = 'max_tokens';
    } else if (finishReason === 'tool_calls') {
      stopReason = 'tool_use';
    }

    if (!this.hasSentStart) {
      // Upstream finished without emitting any content (e.g. safety-filtered/empty completion).
      // Emit a minimal valid sequence so message_stop is never sent on its own.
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
          usage: {
            input_tokens: this.estimatedInputTokens,
            output_tokens: 0
          }
        }
      });
      this.hasSentStart = true;

      this.contentBlockIndex = 0;
      this.activeBlockType = 'text';
      this.writeFrame('content_block_start', {
        type: 'content_block_start',
        index: this.contentBlockIndex,
        content_block: {
          type: 'text',
          text: ''
        }
      });
    }

    if (this.hasSentStart && this.contentBlockIndex !== -1) {
      // Emit content_block_stop for whatever content block index was active
      this.writeFrame('content_block_stop', {
        type: 'content_block_stop',
        index: this.contentBlockIndex
      });

      // Emit message_delta
      this.writeFrame('message_delta', {
        type: 'message_delta',
        delta: {
          stop_reason: stopReason,
          stop_sequence: null
        },
        usage: {
          output_tokens: usage.completion_tokens || 0
        }
      });
    }

    // Emit message_stop
    this.writeFrame('message_stop', {
      type: 'message_stop'
    });

    this.res.end();
  }
}

