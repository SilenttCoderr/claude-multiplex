# Phase 8: End-to-End Integration & TUI Refinement - Context

**Gathered:** 2026-07-09
**Status:** Ready for planning

<domain>
## Phase Boundary

Refine the setup TUI to support interactive fallback slots customization prompts, implement provider configuration editing/removal controls, add validations to config storage, and run E2E integration validations on the fully integrated proxy-subprocess loop.

</domain>

<decisions>
## Implementation Decisions

### 1. Fallback Slot Prompts in Setup TUI
- At the end of `runSetup()` in `src/tui.js`, add a confirmation prompt: *"Would you like to customize model fallback slots (Haiku, Sonnet, Opus)?"* (defaults to `false`).
- If confirmed:
  - Compile the list of all available models across the current provider cache andpresets.
  - Prefix each model name with `provider:` to maintain routing compatibility.
  - Prompt the user to select specific models for:
    - **Haiku slot** (cheap/fast checks).
    - **Sonnet slot** (standard editing).
    - **Opus slot** (heavy reasoning).
  - Save selections under `config.fallbackMap` as:
    ```json
    "fallbackMap": {
      "haiku": "ollama:qwen2.5-coder:1.5b",
      "sonnet": "openrouter:google/gemini-2.5-pro",
      "opus": "openrouter:deepseek/deepseek-r1"
    }
    ```

### 2. Configured Providers Clearing/Wiping in Setup TUI
- Add a new entry point/option in `runSetup()` or setup main menu: *"Manage Configured Providers"* or similar selector option.
- Allow developers to choose a configured provider and wipe its API key, baseUrl, or cache records, cleanly saving config changes back to `config.json`.

### 3. E2E Integration Checks
- Verify that standard interactive commands (`claude`, `npx @anthropic-ai/claude-code`) spawn correctly, port conflicts are resolved dynamically, and fallback mappings parse successfully.

</decisions>

<canonical_refs>
## Canonical References

- Clack Prompts API documentation for select, confirm, and text controls.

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

*Phase: 08-end-to-end-integration-tui-refinement*
*Context gathered: 2026-07-09*
