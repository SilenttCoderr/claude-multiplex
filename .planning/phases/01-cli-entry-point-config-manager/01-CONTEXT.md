# Phase 1: CLI entry point & Config Manager - Context

**Gathered:** 2026-07-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the CLI configuration utility and interactive setup menu. Focus on loading/persisting settings, managing API keys, and displaying a terminal-based selection menu. Setting up the proxy server, translating requests, and spawning Claude Code are deferred to later phases.

</domain>

<decisions>
## Implementation Decisions

### TUI Setup Flow
- Guided TUI setup using `@clack/prompts`.
- Flow: Select Provider ➔ Enter API Key (only if not already saved) ➔ Dynamically fetch models from provider's endpoint ➔ Choose Model from searchable picker ➔ Ask user whether to set this model/provider as the default.

### Config Path & Security
- Save keys and settings in `~/.claude-multiplex/config.json` (created automatically if missing).
- Config file permissions must be restricted to owner-only read/write (`chmod 600` on POSIX systems; use standard Node file write options for security).

### Offline & Network Fallback
- If the provider API is offline or unreachable when loading models:
  - First, attempt to fall back to a local cache of previously successfully loaded models.
  - If no cache is found, fall back to a hardcoded list of standard models for that provider.
  - If that fails, log a warning and let the user input the model ID manually.

### Startup & Menu Bypass
- If a default provider and model are set:
  - Display the default configuration to the user.
  - Require a keypress confirmation (e.g., "Press [Enter] to start with default, or any other key to open provider menu").
  - Allow bypassing the default configuration entirely by running `claude-multiplex --select` (forces the TUI menu).

### agent's Discretion
- Visual theme and text of `@clack/prompts` elements.
- Layout of the local model cache inside `config.json`.
- Handling and styling of API request error messages.

</decisions>

<canonical_refs>
## Canonical References

No external specs — requirements are fully captured in decisions above.

</canonical_refs>

<specifics>
## Specific Ideas

- The interactive menu should feel like Wrangler or Vite's init processes — clean, responsive, and aesthetically pleasing.
- Use `picocolors` to print a custom colorful ASCII banner for `claude-multiplex` on startup.

</specifics>

<deferred>
## Deferred Ideas

- Local HTTP proxy server execution ➔ Phase 2
- Dynamic request translation ➔ Phase 3 & 4
- Spawning Claude Code child process ➔ Phase 7

</deferred>

---

*Phase: 01-cli-entry-point-config-manager*
*Context gathered: 2026-07-08*
