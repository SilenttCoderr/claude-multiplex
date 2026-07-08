/**
 * Translates an Anthropic /v1/messages request body into an OpenAI-compatible /v1/chat/completions request body.
 * Sanitizes parameters to prevent 400 Bad Request errors on standard OpenAI endpoints.
 * @param {object} anthropicBody - Incoming Anthropic request payload
 * @returns {object} Translated OpenAI request payload
 */
export function translateRequest(anthropicBody) {
  const {
    model,
    messages = [],
    system,
    max_tokens,
    stop_sequences,
    temperature,
    top_p
  } = anthropicBody;

  const openaiMessages = [];

  // 1. Prepend System Prompt as role: system at index 0
  if (system) {
    openaiMessages.push({
      role: 'system',
      content: system
    });
  }

  // 2. Map Messages & Content Blocks (Dual Mapping)
  for (const msg of messages) {
    let content = '';
    
    if (typeof msg.content === 'string') {
      content = msg.content;
    } else if (Array.isArray(msg.content)) {
      // Map only text blocks for now (tool calls are deferred to Phase 5)
      const textBlocks = msg.content.filter(block => block.type === 'text');
      
      if (textBlocks.length === 1) {
        content = textBlocks[0].text;
      } else if (textBlocks.length > 1) {
        content = textBlocks.map(block => ({
          type: 'text',
          text: block.text
        }));
      }
    }

    openaiMessages.push({
      role: msg.role,
      content
    });
  }

  // 3. Build & Sanitize Parameters
  const openaiBody = {
    model: model,
    messages: openaiMessages,
    stream: false // Sync mode for Phase 3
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

  // Map finish_reason to stop_reason
  let stopReason = 'end_turn';
  if (choice.finish_reason === 'length') {
    stopReason = 'max_tokens';
  } else if (choice.finish_reason === 'stop') {
    stopReason = 'end_turn';
  }

  return {
    id: openaiBody.id || `msg_proxy_${Date.now()}`,
    type: 'message',
    role: 'assistant',
    model: requestedModel,
    content: [
      {
        type: 'text',
        text: contentText
      }
    ],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: openaiBody.usage?.prompt_tokens || 0,
      output_tokens: openaiBody.usage?.completion_tokens || 0
    }
  };
}
