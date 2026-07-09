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
  if (system) {
    openaiMessages.push({
      role: 'system',
      content: system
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

  // Map Tools Schema
  if (tools && Array.isArray(tools)) {
    openaiBody.tools = tools.map(tool => ({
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
  const MAX_LINE_LENGTH = 64 * 1024; // 64KB limit

  return {
    processChunk(chunk) {
      // Safely decode chunks to prevent multi-byte UTF-8 character corruption on boundaries
      buffer += decoder.write(chunk);

      // Check for buffer overflow if no newline is encountered
      if (buffer.length > MAX_LINE_LENGTH && !buffer.includes('\n')) {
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
      // Flush remaining decoded characters
      buffer += decoder.end();
      if (buffer.trim()) {
        onLine(buffer.trim());
      }
    }
  };
}

/**
 * Stateful class to generate and emit compliant Anthropic SSE streaming event frames.
 */
export class AnthropicStreamTranslator {
  /**
   * @param {object} res - Express response instance
   * @param {string} modelId - Original requested model ID
   */
  constructor(res, modelId) {
    this.res = res;
    this.modelId = modelId;
    this.hasSentStart = false;
    this.messageId = `msg_proxy_${Date.now()}`;
  }

  /**
   * Helper to write an EventSource frame to the client connection.
   * @param {string} event - Event name
   * @param {object} data - Data payload
   */
  writeFrame(event, data) {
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
            input_tokens: 0,
            output_tokens: 0
          }
        }
      });

      // Emit content_block_start
      this.writeFrame('content_block_start', {
        type: 'content_block_start',
        index: 0,
        content_block: {
          type: 'text',
          text: ''
        }
      });

      this.hasSentStart = true;
    }

    // Emit content_block_delta
    this.writeFrame('content_block_delta', {
      type: 'content_block_delta',
      index: 0,
      delta: {
        type: 'text_delta',
        text: tokenText
      }
    });
  }

  /**
   * Terminates the stream by writing final event stop frames.
   * @param {string} finishReason - OpenAI choice finish_reason
   * @param {object} usage - OpenAI usage metrics if present
   */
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

