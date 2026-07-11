# Phase 9: Add all possible API providers - Research

**Gathered:** 2026-07-11
**Status:** Complete

<summary>
This research details the endpoint mappings and model keys required to integrate Groq and DeepInfra into the multiplexer. Both providers expose standard OpenAI-compatible completions and models endpoints.
</summary>

<standard_stack>
## Recommended Stack

- No new libraries needed. Existing native fetch and dynamic routers handle additional OpenAI-compatible providers cleanly.
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: TUI Provider Selection Addition
In `src/tui.js`, add `groq` and `deepinfra` to the provider list:
```javascript
      { value: 'groq', label: 'Groq (Fast Cloud)' },
      { value: 'deepinfra', label: 'DeepInfra (Diverse Cloud)' },
```

### Pattern 2: Model Fetching Endpoint Additions
In `src/tui.js` `fetchModels()`:
```javascript
    case 'groq':
      url = 'https://api.groq.com/openai/v1/models';
      break;
    case 'deepinfra':
      url = 'https://api.deepinfra.com/v1/openai/models';
      break;
```

### Pattern 3: Proxy Router Endpoint Additions
In `src/proxy.js` `getProviderUrl()`:
```javascript
    case 'groq': return 'https://api.groq.com/openai/v1/chat/completions';
    case 'deepinfra': return 'https://api.deepinfra.com/v1/openai/chat/completions';
```
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

- Do not implement custom fetch wrappers; reuse `fetchWithTimeout` in setup and standard proxy streams fetch.
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Header/Auth formats
- **What goes wrong**: Different providers expect different variations of headers.
- **How to avoid**: Ensure Groq and DeepInfra requests receive the standard `Authorization: Bearer <API_KEY>` header, which both fully support.
</common_pitfalls>

<sources>
## Sources

- [Groq API Reference](https://console.groq.com/docs/api-reference)
- [DeepInfra API Reference](https://deepinfra.com/docs)
</sources>

---
*Phase: 09-add-all-possible-api-providers*
*Research completed: 2026-07-11*
