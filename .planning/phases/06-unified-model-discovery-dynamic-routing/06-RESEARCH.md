# Phase 6: Unified Model Discovery & Dynamic Routing - Research

**Gathered:** 2026-07-09
**Status:** Complete

<summary>
This research details the implementation of a unified models endpoint and dynamic prefix-based routing. It outlines how the proxy server aggregates models from active providers, handles slow or offline endpoints via parallel fetches with short timeouts, and dynamically strips prefixes to route requests.
</summary>

<standard_stack>
## Recommended Stack

- **Node.js (v20+)**: Built-in array methods and `Promise.allSettled()` to query multiple providers in parallel.
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: parallel Model Aggregation with Timeouts
When the client calls `/v1/models`, the proxy queries all active providers in parallel. To prevent slow cloud connections from blocking the client, we run fetches with a strict timeout and fall back to local configuration caches.
```javascript
export async function getUnifiedModels(config) {
  const providers = Object.keys(config.providers);
  const promises = providers.map(async (provider) => {
    const providerConfig = config.providers[provider];
    if (provider === 'custom' && !providerConfig.baseUrl) return [];
    
    try {
      // Dynamic fetch with short timeout
      const models = await fetchModels(provider, providerConfig.apiKey, providerConfig.baseUrl);
      // Cache them
      config.modelCache = config.modelCache || {};
      config.modelCache[provider] = { timestamp: Date.now(), models };
      return { provider, models };
    } catch (e) {
      // Read cache fallback
      const cached = config.modelCache?.[provider]?.models || PROVIDER_PRESETS[provider] || [];
      return { provider, models: cached };
    }
  });

  const results = await Promise.allSettled(promises);
  const data = [];
  
  for (const res of results) {
    if (res.status === 'fulfilled' && res.value) {
      const { provider, models } = res.value;
      for (const m of models) {
        data.push({
          id: `${provider}:${m.value}`,
          object: 'model',
          created: 1712000000,
          owned_by: provider
        });
      }
    }
  }
  return data;
}
```

### Pattern 2: Prefix Routing Parameter Interception
In the request handler, we extract the model prefix and rewrite the routing parameters dynamically.
```javascript
const incomingModel = req.body.model;
let provider = config.defaultProvider;
let modelId = incomingModel;

const prefixMatch = incomingModel.match(/^([^:]+):(.+)$/);
if (prefixMatch) {
  const potentialProvider = prefixMatch[1];
  if (config.providers[potentialProvider]) {
    provider = potentialProvider;
    modelId = prefixMatch[2];
  }
}
```
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

- Avoid sequential fetches: Do not query model APIs sequentially. Always use `Promise.allSettled` or `Promise.all` to query active endpoints concurrently.
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Claude Code Startup Timeouts
- **What goes wrong**: Claude Code has a short timeout on startup checks. If our `/v1/models` GET handler takes more than 5000ms to resolve, Claude Code will fail to start.
- **How to avoid**: Limit dynamic provider fetch timeouts to `2000ms` or less.

### Pitfall 2: Custom Endpoint without Base URL
- **What goes wrong**: If a user selects custom provider prefix but has no base URL configured, the proxy will crash on string slicing.
- **How to avoid**: Check config fields explicitly before attempting fetch or routing.
</common_pitfalls>

<sources>
## Sources

- [OpenAI Models API specification](https://platform.openai.com/docs/api-reference/models)
</sources>

---
*Phase: 06-unified-model-discovery-dynamic-routing*
*Research completed: 2026-07-09*
