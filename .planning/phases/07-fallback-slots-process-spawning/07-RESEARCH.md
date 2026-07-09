# Phase 7: Fallback Slots & Process Spawning - Research

**Gathered:** 2026-07-09
**Status:** Complete

<summary>
This research details fallback slot mapping logic and child process spawning for interactive CLIs. It focuses on routing standard Anthropic slots (`haiku`, `sonnet`, `opus`) to provider alternatives, detecting local executables on system PATH, and forwarding signals cleanly.
</summary>

<standard_stack>
## Recommended Stack

- **Node.js Built-in Modules**: `child_process` for spawning and `process` for signal handling and exit code management.
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: Slot Mapping Interceptor
In the proxy completions endpoint, before routing by prefix, we map standard models starting with `claude-` to fallback equivalents.
```javascript
function mapFallbackModel(modelName, config) {
  if (typeof modelName !== 'string' || !modelName.startsWith('claude-')) {
    return modelName;
  }
  
  const fallbackMap = config.fallbackMap || {};
  let slot = 'sonnet'; // default fallback slot
  
  if (modelName.includes('haiku')) slot = 'haiku';
  else if (modelName.includes('opus')) slot = 'opus';
  
  return fallbackMap[slot] || config.defaultModel;
}
```

### Pattern 2: Interactive Subprocess runner
Spawning the Claude CLI subprocess with TTY passthrough.
```javascript
const child = spawn(command, args, {
  stdio: 'inherit',
  env: {
    ...process.env,
    ANTHROPIC_BASE_URL: `http://localhost:${proxyPort}`,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || config.providers.anthropic?.apiKey || 'sk-ant-dummy-multiplex-123'
  },
  shell: true
});

child.on('exit', (code) => {
  // Teardown proxy server and exit with child exit code
  stopProxyServer();
  process.exit(code ?? 0);
});
```
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

- Do not attempt to pipe child stdout/stderr manually. Direct piping using `child.stdout.on('data')` breaks TTY capabilities (colors, interactive raw keyboard controls). Always use `stdio: 'inherit'`.
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Missing API Key Check
- **What goes wrong**: Claude Code checks that `ANTHROPIC_API_KEY` is present and matches the pattern `sk-ant-`. If it is absent or malformed, Claude Code CLI exits with an error on boot.
- **How to avoid**: Ensure the injected dummy key starts with `sk-ant-` (e.g. `sk-ant-dummy-multiplex-123`).

### Pitfall 2: Zombie Proxy Process
- **What goes wrong**: If the child process exits or crashes, the parent Node proxy process might keep running on port 4040, preventing subsequent runs from starting.
- **How to avoid**: Always bind to child `'exit'` and `'error'` events to terminate the parent proxy listener.
</common_pitfalls>

<sources>
## Sources

- [Node.js child_process.spawn API documentation](https://nodejs.org/api/child_process.html#child_processspawncommand-args-options)
</sources>

---
*Phase: 07-fallback-slots-process-spawning*
*Research completed: 2026-07-09*
