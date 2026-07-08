# Phase 3: Basic Request/Response Translation - Research

**Gathered:** 2026-07-08
**Status:** Complete

<summary>
This research outlines the structure mapping between Anthropic's Messages API format and OpenAI's Chat Completions format. It includes examples of translating system prompts, dual content block normalization, and synchronous response payload conversions.
</summary>

<standard_stack>
## Recommended Stack

### API Structures
- **Anthropic Messages**:
  - Request: `POST /v1/messages`
  - Required fields: `model`, `messages`, `max_tokens`
  - Optional fields: `system`, `stop_sequences`, `temperature`, `top_p`
- **OpenAI Chat Completions**:
  - Request: `POST /v1/chat/completions`
  - Required fields: `model`, `messages`
  - Optional fields: `max_tokens` (or `max_completion_tokens`), `stop`, `temperature`, `top_p`
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: Request Message Array & System Prompt Translation
Converting the separate system prompt to OpenAI's first message block.
```javascript
export function translateMessages(messages, systemPrompt) {
  const result = [];
  
  if (systemPrompt) {
    result.push({ role: 'system', content: systemPrompt });
  }

  for (const msg of messages) {
    let content = '';
    if (typeof msg.content === 'string') {
      content = msg.content;
    } else if (Array.isArray(msg.content)) {
      // Map Anthropic content blocks to OpenAI compatible format
      content = msg.content
        .filter(block => block.type === 'text')
        .map(block => ({ type: 'text', text: block.text }));
      
      // If result is empty array or contains single element, simplify as string
      if (content.length === 1) {
        content = content[0].text;
      }
    }
    
    result.push({ role: msg.role, content });
  }
  
  return result;
}
```

### Pattern 2: Response Translation
Synchronously mapping OpenAI's completion back to Anthropic's format.
```javascript
export function translateResponse(openaiBody, requestedModel) {
  const choice = openaiBody.choices?.[0] || {};
  const message = choice.message || {};
  
  // Finish reason mapping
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
        text: message.content || ''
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
```
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

- Outbound HTTPS clients: Use native Node `fetch` instead of introducing Axios. Fetch is stable in Node 20+ and supports streaming natively.
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Unrecognized Parameter Failures
- **What goes wrong**: OpenAI endpoints will fail with a `400 Bad Request` validation error if passed unexpected parameters like Anthropic's `metadata` or `anthropic-version`.
- **How to avoid**: Ensure all request bodies are carefully sanitized by extracting only the recognized keys (`model`, `messages`, `max_tokens`, `stop`, `temperature`, `top_p`) before sending the outbound request.

### Pitfall 2: Port / Authentication Lookup Failures
- **What goes wrong**: In the middleware POST handler, if the proxy is unable to read the active provider credentials, it could throw an unhandled exception and crash the server.
- **How to avoid**: Standardize a safe configuration lookup helper that returns defaults or graceful error objects if config files are unreadable.
</common_pitfalls>

<sources>
## Sources

### Primary (HIGH confidence)
- [Anthropic Messages API Reference](https://docs.anthropic.com/en/api/messages)
- [OpenAI Chat Completions API Reference](https://platform.openai.com/docs/api-reference/chat)
</sources>

---
*Phase: 03-basic-request-response-translation*
*Research completed: 2026-07-08*
