# Phase 1: CLI entry point & Config Manager - Research

**Gathered:** 2026-07-08
**Status:** Complete

<summary>
This research details how to construct a robust, secure, and visually appealing Node.js CLI utility for configuration and key storage. It focuses on using `@clack/prompts` for the terminal user interface (TUI), native Node.js APIs for secure file handling, and fetching remote models dynamically.
</summary>

<standard_stack>
## Recommended Stack

### Core Technologies
- **Node.js (v20+)**: Built-in ESM support, native `fetch` APIs, and optimized child process spawning.
- **`@clack/prompts` (v0.7.0)**: Modern, clean terminal UI elements (select, text, spinner).
- **`picocolors` (v1.0.0)**: Lightweight, fast terminal text coloring.

### File Storage
- **Native `fs/promises`**: Standard file operations without external library bloat.
- **`os.homedir()`**: Resolves the user's home directory across different OS platforms (Windows, macOS, Linux).
</standard_stack>

<architecture_patterns>
## Architecture Patterns

### Pattern 1: Secure File Operations (POSIX/Windows cross-compatibility)
When writing sensitive API keys, the file should be owner-read/write only. On POSIX, this maps to `0600` mode. In Node, this is passed directly to the `writeFile` options.
```typescript
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

async function writeSecureConfig(configData) {
  const dirPath = path.join(os.homedir(), '.claude-multiplex');
  await fs.mkdir(dirPath, { recursive: true });
  
  const filePath = path.join(dirPath, 'config.json');
  // Pass 0o600 mode for owner read/write only
  await fs.writeFile(filePath, JSON.stringify(configData, null, 2), {
    mode: 0o600,
    encoding: 'utf8'
  });
}
```

### Pattern 2: Dynamic Provider Model Fetching
Querying models from providers involves varying paths and parsing logic:
- **OpenRouter**: `GET https://openrouter.ai/api/v1/models` (requires no auth for listing, but returns standard JSON).
- **Ollama**: `GET http://localhost:11434/api/tags` (local, returns list of local models under `.models`).
- **NVIDIA NIM**: `GET https://integrate.api.nvidia.com/v1/models` (requires Bearer API key).
- **OpenAI**: `GET https://api.openai.com/v1/models` (requires Bearer API key).
</architecture_patterns>

<dont_hand_roll>
## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CLI interactive widgets | Manual readline & ANSI escape sequences | `@clack/prompts` | Handling keyboard navigation, text wrapping, and clean rendering is complex and error-prone. |
| HTTP Requests | `axios` or custom socket connections | Native `fetch` | Node 18+ has robust native `fetch` (powered by undici) which avoids third-party bloat. |
| Terminal styling | Custom ANSI color helper regex | `picocolors` | Very small size, highly optimized, ESM/CJS friendly, and handles disable/color detection automatically. |
</dont_hand_roll>

<common_pitfalls>
## Common Pitfalls

### Pitfall 1: Windows Chmod Ignored
- **What goes wrong**: Setting `mode: 0o600` in Node's file write works on Unix but is silently ignored on Windows, leaving files with standard inherited permissions.
- **How to avoid**: For Windows, rely on standard OS-level user profile protections (as only the current Windows user has access to their `C:\Users\<Name>\` directory by default), but still set `0o600` in the code for POSIX safety.

### Pitfall 2: Async TUI Spinner Collisions
- **What goes wrong**: Launching an async API call while a `@clack/prompts` spinner is active, but printing normal `console.log` statements in the background, will corrupt terminal output.
- **How to avoid**: Ensure all logs are routed through the Clack spinner control (`s.message()`) or stop the spinner before printing outputs.

### Pitfall 3: Network Timeout on Fetch
- **What goes wrong**: App hangs indefinitely when querying models from a local Ollama server that is shut down or a cloud provider while offline.
- **How to avoid**: Always attach an `AbortController` signal to the `fetch` request with a timeout (e.g. 5 seconds) so it falls back to cache instantly.
</common_pitfalls>

<code_examples>
## Code Examples

### Fetch with Timeout Fallback
```javascript
async function fetchModelsWithTimeout(url, headers = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const response = await fetch(url, {
      headers,
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    return await response.json();
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}
```
</code_examples>

<sources>
## Sources

### Primary (HIGH confidence)
- [Node.js File System Docs](https://nodejs.org/api/fs.html) — Verifying permission bits and write options.
- [@clack/prompts NPM page](https://www.npmjs.com/package/@clack/prompts) — Verification of standard widget API.
- [OpenRouter Documentation](https://openrouter.ai/docs) — Listing models endpoint schema.
</sources>

---
*Phase: 01-cli-entry-point-config-manager*
*Research completed: 2026-07-08*
