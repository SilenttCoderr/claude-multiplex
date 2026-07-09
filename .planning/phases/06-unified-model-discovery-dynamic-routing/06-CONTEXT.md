# Phase 6: Unified Model Discovery & Dynamic Routing - Context

**Gathered:** 2026-07-09
**Status:** Ready for planning

<domain>
## Phase Boundary

Expose a unified `/v1/models` endpoint in the proxy server that aggregates and returns a flat list of prefixed model IDs across all configured active providers, and dynamically intercept and route requests in `/v1/messages` based on provider prefixes (e.g. `provider:model_name`), stripping the prefix before forwarding.

</domain>

<decisions>
## Implementation Decisions

### 1. Unified Models Endpoint Aggregation
- Export `fetchModels` and `PROVIDER_PRESETS` from `src/tui.js` so they can be reused in `src/proxy.js`.
- In `GET /v1/models`:
  - Load current configuration (`loadConfig`).
  - Scan all providers configured under `config.providers` (i.e. those with keys or configured URLs).
  - For each configured provider, fetch available models dynamically using `fetchModels` with a **2000ms timeout**.
  - If dynamic fetch succeeds, save them in the local config `modelCache` (using `saveConfig`).
  - If dynamic fetch fails (timeout or offline), fall back to `modelCache[provider].models` or the hardcoded `PROVIDER_PRESETS[provider]` array.
  - Convert model arrays to OpenAI structure, prefixing model IDs with `${provider}:` (e.g. `ollama:qwen2.5-coder:7b`, `openrouter:deepseek/deepseek-r1`).
  - Return a consolidated flat list under `{ data: [...] }`.

### 2. Prefix-Based Dynamic Routing
- In `POST /v1/messages` request handler:
  - Extract `model` from `req.body.model`.
  - Check if the model ID matches prefix format: `^([^:]+):(.+)$`.
  - If a prefix is found (e.g., `openrouter` in `openrouter:meta-llama/llama-3.3-70b-instruct`):
    - Verify if the extracted provider is configured in `config.providers`.
    - If configured:
      - Set active `provider` to the prefix.
      - Set active `modelId` to the remaining string (e.g., `meta-llama/llama-3.3-70b-instruct`).
      - Update `req.body.model` to `modelId` (removing prefix).
  - If no prefix is matched or the provider is not configured:
    - Default to `config.defaultProvider` and retain the original model ID.

### agent's Discretion
- Background refresh strategy for `modelCache` to keep response times under 50ms.
- Exact timeout duration for each model provider fetch operation (defaults to 2000ms).

</decisions>

<canonical_refs>
## Canonical References

- [OpenAI Models API Reference](https://platform.openai.com/docs/api-reference/models)
- [Claude Code CLI Model Selection specifications](https://docs.anthropic.com/en/docs/agents-and-tools/claude-code)

</canonical_refs>

<specifics>
## Specific Ideas

- If the user has not configured any provider yet, return the default popular fallback presets in `/v1/models` to prevent the CLI from displaying an empty list.

</specifics>

<deferred>
## Deferred Ideas

- None. Prefix routing is the final routing capability required.

</deferred>

---

*Phase: 06-unified-model-discovery-dynamic-routing*
*Context gathered: 2026-07-09*
