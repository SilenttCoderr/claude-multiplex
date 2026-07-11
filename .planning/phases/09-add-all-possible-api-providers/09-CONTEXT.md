# Phase 9: Add all possible API providers - Context

**Gathered:** 2026-07-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Add support for new LLM providers (Groq, DeepInfra, and other OpenAI-compatible endpoints) inside the TUI selection menus, model caches, presets, dynamic model discovery, and proxy URL routing mappings.

</domain>

<decisions>
## Implementation Decisions

### 1. New Provider Presets
Add Groq and DeepInfra to `PROVIDER_PRESETS` in `src/tui.js`:
- **Groq:**
  - `llama-3.3-70b-versatile`
  - `deepseek-r1-distill-llama-70b`
  - `mixtral-8x7b-32768`
- **DeepInfra:**
  - `meta-llama/Llama-3.3-70B-Instruct`
  - `deepseek-ai/DeepSeek-R1`

### 2. Setup TUI Options
Add `groq` and `deepinfra` options to the LLM Provider select prompt inside `configureProvider` in `src/tui.js`.

### 3. Model Fetching Mappings
Update `fetchModels()` in `src/tui.js` to map:
- `groq` ➔ `https://api.groq.com/openai/v1/models`
- `deepinfra` ➔ `https://api.deepinfra.com/v1/openai/models`

### 4. Proxy URL Mappings
Update `getProviderUrl()` in `src/proxy.js` to map:
- `groq` ➔ `https://api.groq.com/openai/v1/chat/completions`
- `deepinfra` ➔ `https://api.deepinfra.com/v1/openai/chat/completions`

</decisions>

<canonical_refs>
## Canonical References

- Groq API documentation for model names and OpenAI compatibility endpoints.
- DeepInfra API documentation for model names.

</canonical_refs>

<specifics>
## Specific Ideas

- None.

</specifics>

<deferred>
## Deferred Ideas

- None.

</deferred>

---

*Phase: 09-add-all-possible-api-providers*
*Context gathered: 2026-07-11*
