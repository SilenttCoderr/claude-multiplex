# Phase 8: End-to-End Integration & TUI Refinement - Research

**Gathered:** 2026-07-09
**Status:** Complete

<summary>
This research details additions to the setup TUI to configure fallback slots (Haiku, Sonnet, Opus) and manage configured provider accounts. It outlines how to aggregate models across all configured providers into a single selection prompt and how to prune keys and URLs securely.
</summary>

<standard_stack>
## Recommended Stack

- **Clack Prompts (@clack/prompts)**: Native components (`select`, `confirm`, `password`) to display menus and accept custom entries.
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: Fallback Mapping Selector
To let users customize their fallbacks, we compile a list of all models from all configured providers.
```javascript
async function promptFallbackSlots(config) {
  // Compile list of configured provider models
  const choices = [];
  const activeProviders = Object.keys(config.providers);
  
  for (const provider of activeProviders) {
    const cachedModels = config.modelCache?.[provider]?.models || PROVIDER_PRESETS[provider] || [];
    for (const m of cachedModels) {
      choices.push({
        value: `${provider}:${m.value}`,
        label: `[${provider}] ${m.label || m.value}`
      });
    }
  }

  if (choices.length === 0) return;

  const haikuModel = await clack.select({
    message: 'Select model for Haiku slot (cheap/fast):',
    options: choices
  });
  
  const sonnetModel = await clack.select({
    message: 'Select model for Sonnet slot (standard editing):',
    options: choices
  });

  const opusModel = await clack.select({
    message: 'Select model for Opus slot (heavy reasoning):',
    options: choices
  });

  config.fallbackMap = {
    haiku: haikuModel,
    sonnet: sonnetModel,
    opus: opusModel
  };
}
```

### Pattern 2: Provider Deletion control
Adding a menu option to wipe credentials.
```javascript
async function handleClearProvider(config) {
  const activeProviders = Object.keys(config.providers);
  if (activeProviders.length === 0) {
    clack.note('No providers configured yet.');
    return;
  }
  
  const toClear = await clack.select({
    message: 'Select provider configuration to clear:',
    options: activeProviders.map(p => ({ value: p, label: p }))
  });

  if (clack.isCancel(toClear)) return;

  delete config.providers[toClear];
  if (config.modelCache?.[toClear]) delete config.modelCache[toClear];
  if (config.defaultProvider === toClear) {
    config.defaultProvider = null;
    config.defaultModel = null;
  }
  await saveConfig(config);
  clack.note(`Wiped configuration for ${toClear}.`);
}
```
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

- Always use the `clack.select` widget to list models rather than standard node stdout print-and-read statements.
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: No Configured Providers on Fallbacks Load
- **What goes wrong**: If a user runs setup for the first time and hasn't saved any provider configuration yet, trying to compile fallback slot selections will yield an empty choices list, causing the Clack select widget to throw a crash error.
- **How to avoid**: Only offer fallback slots configuration if at least one active provider is configured.
</common_pitfalls>

<sources>
## Sources

- [Clack Prompts Documentation](https://github.com/natemoo-re/clack)
</sources>

---
*Phase: 08-end-to-end-integration-tui-refinement*
*Research completed: 2026-07-09*
