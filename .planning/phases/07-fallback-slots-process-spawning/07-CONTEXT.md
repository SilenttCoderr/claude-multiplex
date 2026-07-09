# Phase 7: Fallback Slots & Process Spawning - Context

**Gathered:** 2026-07-09
**Status:** Ready for planning

<domain>
## Phase Boundary

Implement dynamic fallback slot mappings for standard Anthropic models to configurable/default provider equivalents, check the host environment for global `claude` CLI installation to skip `npx` startup latency, spawn the subprocess with proxy environment variables, and manage child process lifecycle and signal forwarding.

</domain>

<decisions>
## Implementation Decisions

### 1. Fallback Slot Mapping (Option B)
- Support an optional `fallbackMap` field in `config.json`:
  ```json
  {
    "fallbackMap": {
      "haiku": "ollama:qwen2.5-coder:1.5b",
      "sonnet": "ollama:qwen2.5-coder:7b",
      "opus": "openrouter:deepseek/deepseek-r1"
    }
  }
  ```
- In `POST /v1/messages`, if the active provider is NOT `anthropic`:
  - Inspect `req.body.model`. If it starts with `claude-`:
    - Determine slot keyword: `haiku`, `sonnet`, or `opus` based on string match.
    - If a matching mapping is found in `config.fallbackMap[slot]`, replace `req.body.model` with that mapped value (e.g. `ollama:qwen2.5-coder:1.5b`).
    - If no mapping is configured, default to `config.defaultModel` (which might contain a prefix).
  - This replacement runs *before* the prefix routing logic, so the mapped model string is cleanly routed by the prefix parser.

### 2. Path Search & Spawning (Option B)
- Write a helper function in `bin/claude-multiplex.js` to check if `claude` is installed globally:
  ```javascript
  import { spawnSync } from 'child_process';
  
  function hasGlobalClaude() {
    try {
      const res = spawnSync('claude', ['--version'], { stdio: 'ignore', shell: true });
      return res.status === 0;
    } catch (e) {
      return false;
    }
  }
  ```
- If `hasGlobalClaude()` returns true, spawn the global binary: `claude` with standard arguments.
- Otherwise, spawn using `npx @anthropic-ai/claude-code`.
- Spawn options must use `stdio: 'inherit'`, `shell: true`, and forward `process.argv.slice(2)`.

### 3. Environment Variables Injection
- Inject `ANTHROPIC_BASE_URL` pointing to the dynamically allocated local proxy port.
- Inject `ANTHROPIC_API_KEY`:
  - Use `process.env.ANTHROPIC_API_KEY` or `config.providers.anthropic?.apiKey` if present.
  - If both are missing, inject dummy key `sk-ant-dummy-multiplex-123` to prevent Claude Code CLI from blocking or crashing on startup.

### 4. Lifecycle Shutdown and Clean Exit
- Wait for child process exit.
- Once exited, terminate the proxy server listener and exit the parent Node process with the child's exit code.
- Bind parent exit handlers to forward signals (`SIGINT`, `SIGTERM`) to the child process (if alive).

</decisions>

<canonical_refs>
## Canonical References

- Node.js `child_process` Spawn documentation.
- Claude Code CLI environment variables specifications.

</canonical_refs>

<specifics>
## Specific Ideas

- Check if the proxy port is already in use before starting; if it is, increment and search for the next free port dynamically using a port scanner helper.

</specifics>

<deferred>
## Deferred Ideas

- None.

</deferred>

---

*Phase: 07-fallback-slots-process-spawning*
*Context gathered: 2026-07-09*
