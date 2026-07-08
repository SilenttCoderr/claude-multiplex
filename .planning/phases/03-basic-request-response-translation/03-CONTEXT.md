# Phase 3: Basic Request/Response Translation - Context

**Gathered:** 2026-07-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Translate incoming synchronous (non-streaming) Anthropic `/v1/messages` request payloads to standard OpenAI `/v1/chat/completions` API payloads, make the outbound HTTP fetch to the active provider, and translate the synchronous OpenAI response back into the Anthropic Messages format. Streaming (SSE) translation is deferred to Phase 4.

</domain>

<decisions>
## Implementation Decisions

### Request Translation (Anthropic -> OpenAI)
- **System Prompt:** If the request contains a top-level `"system"` parameter, prepend it to the OpenAI `messages` array as a `{ "role": "system", "content": "..." }` message at index `0`.
- **Content Mapping (Dual Mapping):**
  - If a message `content` is a string, pass it directly.
  - If a message `content` is an array of blocks, map each block: convert `{ type: "text", text: "..." }` to OpenAI text blocks and filter out unsupported types.
- **Authentication & Headers:** Strip all incoming Anthropic-specific headers (e.g., `x-api-key`, `anthropic-version`, `anthropic-beta`) and inject `Authorization: Bearer <API_KEY>` matching the active provider key.
- **Parameter Sanitization:**
  - Map `max_tokens` (required by Anthropic) to `max_tokens`.
  - Map `stop_sequences` to `stop`.
  - Strip `metadata` completely to prevent validation failures on OpenAI endpoints.
  - Set `stream: false` explicitly for this phase.

### Outbound Fetching
- Look up the active default provider configured in `~/.claude-multiplex/config.json`.
- Construct the provider endpoint URL:
  - OpenAI: `https://api.openai.com/v1/chat/completions`
  - OpenRouter: `https://openrouter.ai/api/v1/chat/completions`
  - Ollama: `http://localhost:11434/v1/chat/completions` (or custom url)
  - LM Studio: `http://localhost:1234/v1/chat/completions` (or custom url)
  - NIM: `https://integrate.api.nvidia.com/v1/chat/completions`
- Use the native `fetch` module to issue the outbound POST request.

### Response Translation (OpenAI -> Anthropic)
- Translate the synchronous OpenAI JSON response back to Anthropic's expected output structure.
- Map `choices[0].message.content` to Anthropic's `content` array: `[{ type: "text", text: OpenAIContent }]`.
- Map `usage.prompt_tokens` to `usage.input_tokens` and `usage.completion_tokens` to `usage.output_tokens`.
- Map `choices[0].finish_reason` to Anthropic's `stop_reason` (e.g. `stop` -> `end_turn`, `length` -> `max_tokens`).

### agent's Discretion
- Code structure of request/response translation modules (e.g. `src/translator.js`).
- Logging detailed request/response payloads in `proxy.log` for debugging.
- Handling temperature and top_p values.

</decisions>

<canonical_refs>
## Canonical References

- [Anthropic Messages API Docs](https://docs.anthropic.com/en/api/messages)
- [OpenAI Chat Completions API Docs](https://platform.openai.com/docs/api-reference/chat)

</canonical_refs>

<specifics>
## Specific Ideas

- Check request body size in logging to verify payload transmission.

</specifics>

<deferred>
## Deferred Ideas

- Server-Sent Events (SSE) streaming translation (`stream: true`) ➔ Phase 4
- Tool use translation ➔ Phase 5
- Prefix-based multi-provider routing ➔ Phase 6

</deferred>

---

*Phase: 03-basic-request-response-translation*
*Context gathered: 2026-07-08*
