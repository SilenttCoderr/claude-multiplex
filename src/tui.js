import * as clack from '@clack/prompts';
import pc from 'picocolors';
import { loadConfig, saveConfig } from './config.js';

// Default model presets for providers when API is offline or cache is empty
export const PROVIDER_PRESETS = {
  anthropic: [
    { value: 'claude-3-7-sonnet-20250219', label: 'Claude 3.7 Sonnet' },
    { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
    { value: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
    { value: 'claude-3-opus-20240229', label: 'Claude 3 Opus' }
  ],
  openrouter: [
    { value: 'deepseek/deepseek-r1', label: 'DeepSeek R1 (Reasoning)' },
    { value: 'deepseek/deepseek-chat', label: 'DeepSeek V3 (Chat/Coding)' },
    { value: 'google/gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    { value: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { value: 'anthropic/claude-3.7-sonnet', label: 'Claude 3.7 Sonnet (via OpenRouter)' },
    { value: 'meta-llama/llama-3.3-70b-instruct', label: 'Llama 3.3 70B' }
  ],
  nvidia: [
    { value: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B (NIM)' },
    { value: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'Nemotron 70B (NIM)' },
    { value: 'deepseek/deepseek-r1', label: 'DeepSeek R1 (NIM)' }
  ],
  openai: [
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { value: 'o3-mini', label: 'o3-mini (Reasoning)' },
    { value: 'o1-mini', label: 'o1-mini (Reasoning)' }
  ],
  google: [
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' }
  ],
  groq: [
    { value: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)' },
    { value: 'deepseek-r1-distill-llama-70b', label: 'DeepSeek R1 Llama 70B (Groq)' },
    { value: 'mixtral-8x7b-32768', label: 'Mixtral 8x7B (Groq)' }
  ],
  deepinfra: [
    { value: 'meta-llama/Llama-3.3-70B-Instruct', label: 'Llama 3.3 70B (DeepInfra)' },
    { value: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek R1 (DeepInfra)' }
  ],
  xai: [
    { value: 'grok-2-1212', label: 'Grok 2' },
    { value: 'grok-beta', label: 'Grok Beta' }
  ],
  ollama: [
    { value: 'qwen2.5-coder:7b', label: 'Qwen 2.5 Coder 7B' },
    { value: 'qwen2.5-coder:1.5b', label: 'Qwen 2.5 Coder 1.5B' },
    { value: 'llama3.1:8b', label: 'Llama 3.1 8B' },
    { value: 'llama3:8b', label: 'Llama 3 8B' }
  ],
  lmstudio: [
    { value: 'lmstudio-active-model', label: 'Currently Loaded LM Studio Model' }
  ],
  custom: [
    { value: 'custom-model-id', label: 'Custom Model ID (Type manually)' }
  ]
};

// Help helper to fetch with timeout
async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
}

/**
 * Fetch available models from the provider endpoint.
 * @param {string} provider - The provider name
 * @param {string} apiKey - The provider API key (if needed)
 * @returns {Promise<Array<{value: string, label: string}>>} List of models
 */
export async function fetchModels(provider, apiKey, customBaseUrl = null) {
  let url = '';
  const headers = {};

  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  switch (provider) {
    case 'openrouter':
      url = 'https://openrouter.ai/api/v1/models';
      break;
    case 'ollama':
      url = `${customBaseUrl || 'http://localhost:11434'}/api/tags`;
      break;
    case 'lmstudio':
      url = `${customBaseUrl || 'http://localhost:1234'}/v1/models`;
      break;
    case 'nvidia':
      url = 'https://integrate.api.nvidia.com/v1/models';
      break;
    case 'openai':
      url = 'https://api.openai.com/v1/models';
      break;
    case 'xai':
      url = 'https://api.x.ai/v1/models';
      break;
    case 'groq':
      url = 'https://api.groq.com/openai/v1/models';
      break;
    case 'deepinfra':
      url = 'https://api.deepinfra.com/v1/openai/models';
      break;
    case 'anthropic':
      url = 'https://api.anthropic.com/v1/models';
      delete headers['Authorization'];
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
      break;
    default:
      if (customBaseUrl) {
        url = `${customBaseUrl.replace(/\/$/, '')}/models`;
      } else {
        throw new Error(`Unsupported provider for dynamic fetch: ${provider}`);
      }
  }

  const res = await fetchWithTimeout(url, { headers });
  if (!res.ok) {
    throw new Error(`API returned status ${res.status}`);
  }
  const body = await res.json();

  if (provider === 'ollama') {
    // Parse Ollama tags structure
    if (!body.models || !Array.isArray(body.models)) throw new Error('Invalid Ollama response structure');
    return body.models.map(m => ({ value: m.name, label: m.name }));
  } else {
    // Parse OpenAI/OpenRouter models array
    const list = body.data || body;
    if (!Array.isArray(list)) throw new Error('Invalid response structure');
    return list.map(m => ({ value: m.id, label: m.name || m.id }));
  }
}

/**
 * Sub-flow: Configure an individual provider and its active model.
 * @param {object} config - Configuration object
 */
async function configureProvider(config) {
  // 1. Choose Provider
  const provider = await clack.select({
    message: 'Select LLM Provider:',
    options: [
      { value: 'anthropic', label: 'Anthropic (Direct)' },
      { value: 'openrouter', label: 'OpenRouter (Recommended Cloud)' },
      { value: 'groq', label: 'Groq (Fast Cloud)' },
      { value: 'deepinfra', label: 'DeepInfra (Diverse Cloud)' },
      { value: 'ollama', label: 'Ollama (Local)' },
      { value: 'lmstudio', label: 'LM Studio (Local)' },
      { value: 'nvidia', label: 'NVIDIA NIM' },
      { value: 'openai', label: 'OpenAI' },
      { value: 'google', label: 'Google Gemini' },
      { value: 'xai', label: 'xAI' },
      { value: 'custom', label: 'Custom Endpoint' }
    ]
  });

  if (clack.isCancel(provider)) {
    return;
  }

  // 2. Configure Endpoint if Custom
  let customBaseUrl = null;
  if (provider === 'custom') {
    const url = await clack.text({
      message: 'Enter Custom API Base URL:',
      placeholder: 'http://localhost:8000/v1',
      validate: (value) => {
        if (!value.trim()) return 'Base URL cannot be empty';
        if (!value.startsWith('http://') && !value.startsWith('https://')) return 'Must start with http:// or https://';
      }
    });

    if (clack.isCancel(url)) {
      return;
    }
    customBaseUrl = url.trim();
  }

  // 3. Configure API Key
  let apiKey = '';
  const isLocal = ['ollama', 'lmstudio'].includes(provider);
  if (!isLocal) {
    const existingKey = config.providers[provider]?.apiKey;
    const promptMessage = existingKey 
      ? `Enter API Key for ${provider} (leave empty to reuse existing key):`
      : `Enter API Key for ${provider}:`;

    const key = await clack.password({
      message: promptMessage,
      validate: (value) => {
        if (!value && !existingKey) return 'API Key is required';
      }
    });

    if (clack.isCancel(key)) {
      return;
    }

    apiKey = key || existingKey;
  }

  // 4. Fetch models dynamically
  let modelsList = [];
  const s = clack.spinner();
  s.start(`Fetching available models from ${provider}...`);

  try {
    if (provider === 'google' || provider === 'custom') {
      // Direct fallbacks / presets, skip fetch for simplicity or auth complexity
      throw new Error('Skipping fetch for manual/preset provider');
    }
    modelsList = await fetchModels(provider, apiKey, customBaseUrl);
    
    // Save successfully fetched models to cache
    config.modelCache = config.modelCache || {};
    config.modelCache[provider] = {
      timestamp: Date.now(),
      models: modelsList
    };
    
    s.stop(`Successfully fetched ${modelsList.length} models from ${provider}!`);
  } catch (error) {
    // Attempt cache read
    const cache = config.modelCache?.[provider];
    const cacheAgeMs = Date.now() - (cache?.timestamp || 0);
    const hasValidCache = cache && cacheAgeMs < 1000 * 60 * 60 * 24 * 7; // 7 days

    if (hasValidCache) {
      modelsList = cache.models;
      s.stop(pc.yellow(`Failed to contact API. Loaded ${modelsList.length} models from local cache.`));
    } else {
      modelsList = PROVIDER_PRESETS[provider] || [];
      s.stop(pc.yellow(`Could not fetch models. Loaded standard presets for ${provider}.`));
    }
  }

  // 5. Select Model
  let displayedModels = [...modelsList];
  
  if (modelsList.length > 15) {
    const presets = PROVIDER_PRESETS[provider] || [];
    if (presets.length > 0) {
      displayedModels = [
        ...presets,
        { value: '__search__', label: '🔍 Search / Enter custom model ID...' }
      ];
    } else {
      displayedModels = [
        ...modelsList.slice(0, 12),
        { value: '__search__', label: '🔍 Search / Enter custom model ID...' }
      ];
    }
  }

  let selectedModel = await clack.select({
    message: 'Select model to use:',
    options: displayedModels
  });

  if (clack.isCancel(selectedModel)) {
    return;
  }

  if (selectedModel === '__search__') {
    const customId = await clack.text({
      message: 'Enter custom Model ID (e.g., deepseek/deepseek-r1, openai/gpt-4o):',
      validate: (value) => {
        if (!value.trim()) return 'Model ID is required';
      }
    });

    if (clack.isCancel(customId)) {
      return;
    }
    selectedModel = customId.trim();
  }

  // 6. Ask to set as default
  const setAsDefault = await clack.confirm({
    message: `Set ${provider} - ${selectedModel} as your default startup model?`,
    initialValue: true
  });

  if (clack.isCancel(setAsDefault)) {
    return;
  }

  // Update config
  config.providers[provider] = config.providers[provider] || {};
  if (apiKey) config.providers[provider].apiKey = apiKey;
  if (customBaseUrl) config.providers[provider].baseUrl = customBaseUrl;
  
  if (setAsDefault) {
    config.defaultProvider = provider;
    config.defaultModel = selectedModel;
  }

  await saveConfig(config);
  clack.note(pc.green(`Configured ${provider} successfully.`));
  return { provider, model: selectedModel };
}

/**
 * Sub-flow: Setup slot-to-slot fallback model mappings.
 * @param {object} config - Configuration object
 */
async function configureFallbacks(config) {
  const activeProviders = Object.keys(config.providers || {});
  if (activeProviders.length === 0) {
    clack.note(pc.red('You must configure at least one provider first.'));
    return;
  }

  const choices = [];
  for (const provider of activeProviders) {
    const models = config.modelCache?.[provider]?.models || PROVIDER_PRESETS[provider] || [];
    for (const m of models) {
      choices.push({
        value: `${provider}:${m.value}`,
        label: `[${provider}] ${m.label || m.value}`
      });
    }
  }

  if (choices.length === 0) {
    clack.note(pc.red('No models found in provider caches or presets.'));
    return;
  }

  clack.note(pc.cyan('Configure fallback mappings for standard Anthropic models:'));

  const haiku = await clack.select({
    message: 'Select model for Haiku slot (fast/cheap):',
    options: choices
  });
  if (clack.isCancel(haiku)) return;

  const sonnet = await clack.select({
    message: 'Select model for Sonnet slot (standard editing):',
    options: choices
  });
  if (clack.isCancel(sonnet)) return;

  const opus = await clack.select({
    message: 'Select model for Opus slot (heavy reasoning):',
    options: choices
  });
  if (clack.isCancel(opus)) return;

  config.fallbackMap = { haiku, sonnet, opus };
  await saveConfig(config);
  clack.note(pc.green('Successfully saved model fallback mappings.'));
}

/**
 * Sub-flow: Wipe credentials/endpoints for configured providers.
 * @param {object} config - Configuration object
 */
async function wipeProvider(config) {
  const activeProviders = Object.keys(config.providers || {});
  if (activeProviders.length === 0) {
    clack.note(pc.yellow('No providers are currently configured.'));
    return;
  }

  const providerToWipe = await clack.select({
    message: 'Select provider configuration to wipe:',
    options: activeProviders.map(p => ({ value: p, label: p }))
  });

  if (clack.isCancel(providerToWipe)) return;

  const confirmWipe = await clack.confirm({
    message: `Are you sure you want to completely wipe all settings and cache for ${providerToWipe}?`,
    initialValue: false
  });

  if (clack.isCancel(confirmWipe) || !confirmWipe) return;

  // Perform deletion
  delete config.providers[providerToWipe];
  if (config.modelCache?.[providerToWipe]) {
    delete config.modelCache[providerToWipe];
  }

  // Remove corresponding fallback slots if they point to this provider
  if (config.fallbackMap) {
    for (const key of ['haiku', 'sonnet', 'opus']) {
      if (config.fallbackMap[key]?.startsWith(`${providerToWipe}:`)) {
        delete config.fallbackMap[key];
      }
    }
  }

  // Clear default provider/model if they match
  if (config.defaultProvider === providerToWipe) {
    config.defaultProvider = null;
    config.defaultModel = null;
  }

  await saveConfig(config);
  clack.note(pc.green(`Successfully cleared all settings for ${providerToWipe}.`));
  return providerToWipe;
}

/**
 * Runs the interactive terminal UI to configure providers, keys, and models.
 * @returns {Promise<{provider: string, model: string}>} Selected configuration
 */
export async function runSetup() {
  clack.intro(pc.cyan('Claude Code Multiplexer - Setup'));

  const config = await loadConfig();
  let lastConfigured = {
    provider: config.defaultProvider,
    model: config.defaultModel
  };

  while (true) {
    const action = await clack.select({
      message: 'Select action from the setup menu:',
      options: [
        { value: 'provider', label: '⚙️  Configure LLM Provider & Model' },
        { value: 'fallbacks', label: '🔀 Customize Model Fallback Slots (Haiku, Sonnet, Opus)' },
        { value: 'wipe', label: '🗑️  Wipe Configured Provider Credentials' },
        { value: 'launch', label: '🚀 Exit Setup & Launch session' }
      ]
    });

    if (clack.isCancel(action) || action === 'launch') {
      if (!lastConfigured.provider || !lastConfigured.model) {
        clack.note(pc.red('Error: Please configure at least one default provider and model before launching.'));
        continue;
      }
      break;
    }

    if (action === 'provider') {
      const result = await configureProvider(config);
      if (result) {
        lastConfigured = result;
      }
    } else if (action === 'fallbacks') {
      await configureFallbacks(config);
    } else if (action === 'wipe') {
      const wiped = await wipeProvider(config);
      if (wiped && lastConfigured.provider === wiped) {
        lastConfigured = {
          provider: config.defaultProvider,
          model: config.defaultModel
        };
      }
    }
  }

  clack.outro(pc.green('Exiting configuration wizard...'));

  return lastConfigured;
}
