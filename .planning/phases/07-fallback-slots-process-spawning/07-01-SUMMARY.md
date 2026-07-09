---
phase: fallback-slots-process-spawning
plan: "07-01"
subsystem: cli
tags: [fallback-slots, process-spawning, signals, process-lifecycle]
requires:
  - phase: unified-model-discovery-dynamic-routing
    provides: Aggregated model listing and prefix routing
provides:
  - Slot-to-slot mapping configurations lookup
  - Interactive global/npx process spawning
  - Signal propagation overrides (SIGINT/SIGTERM)
  - Teardown and exit code propagation
affects: []
tech-stack:
  added: []
  patterns:
    - "Slot matching keywords"
    - "Sync path detection"
    - "Signal forwarding listeners"
key-files:
  created: []
  modified:
    - "src/proxy.js"
    - "bin/claude-multiplex.js"
key-decisions:
  - "Filter out setup selection flags (-s/--select) when forwarding CLI arguments to child process"
  - "Inject sk-ant- prefix format dummy API Key to satisfy Claude Code CLI validation checks"
  - "Execute version check spawnSync check on 'claude' CLI binary to optimize launch latency"
patterns-established:
  - "Pattern 1: Fallback slot redirection"
  - "Pattern 2: Process group lifecycle tracking"
requirements-completed:
  - PROC-01
  - PROC-02
  - PROC-03
  - PROC-04
duration: 15min
completed: 2026-07-09
---

# Phase 7: Fallback Slots & Process Spawning Summary

**Interactive global/npx subprocess spawning, signal listeners forwarding, fallback slots keywords mappings, and graceful session shutdown**

## Performance

- **Duration:** 15 min
- **Started:** 2026-07-09T14:45:00Z
- **Completed:** 2026-07-09T15:00:00Z
- **Tasks:** 3
- **Files modified:** 2

## Accomplishments
- Implemented standard fallback slots keyword matching (`haiku`, `sonnet`, `opus`) in `src/proxy.js` completions interceptor, mapping them to `config.fallbackMap` or `config.defaultModel`.
- Built `hasGlobalClaude` path validation check in `bin/claude-multiplex.js` verifying if a global `claude` command is executable, bypassing `npx` update latency.
- Implemented child process spawning using Node's `child_process.spawn` with TTY inherit options, forwarding user flags (excluding multiplexer commands like `-s`).
- Bound parent process signal listeners (`SIGINT`/`SIGTERM`) to cleanly forward commands to the spawned CLI session.
- Implemented termination hooks shutting down proxy server sockets instantly when the child process exits, propagating the child exit code to the parent terminal.

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement fallback slot mapping in proxy** - `494a397` (feat)
2. **Task 2: Implement TTY process spawning and environment injection** - `1deaf22` (feat)

**Plan metadata:** `fecbe2e` (docs: complete plan)

## Files Created/Modified
- `src/proxy.js` - Added fallback slots parser inside messages endpoint.
- `bin/claude-multiplex.js` - Integrated TTY subprocess launcher, environment overrides, signal handlers, and setup bypass confirmation hook.

## Decisions Made
- Maintain child exit code: If the Claude session ends with a non-zero exit code, our proxy process terminates with the exact same exit code.
- Enforce dummy key prefix: The fallback environment configures `sk-ant-dummy-multiplex-123` if the API key is missing, fulfilling the Claude CLI's regex check constraints.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - slot mapping translations, authentication headers, default fallbacks, and dummy key formats validated successfully in tests.

## User Setup Required

None - no external service configuration required.

## Self-Check: PASSED
