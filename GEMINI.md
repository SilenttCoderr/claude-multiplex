<!-- GSD:project-start source:PROJECT.md -->
## Project

**Claude Code Multiplexer (claude-multiplex)**

An interactive CLI wrapper and local proxy adapter for Anthropic's Claude Code CLI. It enables developers to use alternative cloud LLM providers (like OpenRouter, NVIDIA NIM, OpenAI, Google Gemini, xAI) and local LLM engines (like Ollama, LM Studio) directly inside Claude Code.

**Core Value:** Power Claude Code's terminal interface and agentic loop using any local or cloud LLM provider seamlessly, with dynamic model selection inside the session.

### Constraints

- **Language**: Node.js (JavaScript/TypeScript) to align with Claude Code's ecosystem and simplify CLI deployment.
- **Protocol**: HTTP/SSE (Server-Sent Events) streaming translation must maintain low latency to keep the chat interface responsive.
- **Compatibility**: Tool-calling schemas (Anthropic tools vs OpenAI functions) must translate perfectly to preserve Claude Code's ability to execute shell commands and modify code.
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## Recommended Stack
### Core Technologies
| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js | v20+ | Core runtime environment | Standard runtime for developer tools and CLIs, matches Claude Code's ecosystem. |
| Built-in `http` module | Native | Lightweight HTTP Proxy Server | Native module has zero overhead, maximum control over streaming (SSE), and avoids external dependency bloat. |
| `@clack/prompts` | ^0.7.0 | Beautiful terminal UI prompts | Standard tool for modern CLIs (used by Vite, etc.) to build clean, responsive, and aesthetically pleasing TUIs. |
### Supporting Libraries
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `picocolors` | ^1.0.0 | Terminal text coloring | Standard lightweight terminal text formatter; used for styling CLI logs and banners. |
| `undici` / Native `fetch` | Native | Making outgoing HTTP requests | Node's native fetch (powered by undici) handles connection pooling and streaming requests perfectly without requiring Axios. |
### Development Tools
| Tool | Purpose | Notes |
|------|---------|-------|
| TypeScript | Type safety and autocompletion | Recommended for compiling to highly structured and maintainable JS. |
| `tsx` | Run TypeScript files directly | Useful for fast development and testing without ahead-of-time compilation. |
## Installation
# Core dependencies
# Dev dependencies
## Alternatives Considered
| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Native `http` module | `express` / `fastify` | Use Express if we need complex middleware, but native `http` is far better for streaming SSE chunk-by-chunk without buffer issues. |
| `@clack/prompts` | `inquirer` / `enquirer` | Use Inquirer if complex custom prompt types are needed, but Clack has much better design defaults. |
| Native `fetch` | `axios` | Use Axios if backward compatibility with old Node versions is needed, but native fetch is standard in Node 20+. |
## What NOT to Use
| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `http-proxy` library | Overkill and hard to modify headers/payloads on the fly | Native `http` server request interception. |
| `chalk` (older versions) | ESM/CommonJS issues and larger size | `picocolors` (smaller, ESM friendly). |
## Stack Variants
- Use Ollama (local) as the target provider.
- Because it has zero external API latency and keeps all code private.
- Use OpenRouter or NVIDIA NIM.
- Because they give access to state-of-the-art models (like DeepSeek-R1, Claude 3.7 Sonnet) with robust APIs.
## Version Compatibility
| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `@clack/prompts@0.7.0` | `node@>=16.0.0` | Compatible with all recent LTS releases. |
| Native `fetch` | `node@>=18.0.0` | Node 18+ has stable fetch. |
## Sources
- [Anthropic Messages API Docs](https://docs.anthropic.com/en/api/messages) — Verifying request and response formats.
- [OpenAI Chat Completions API Docs](https://platform.openai.com/docs/api-reference/chat) — Verifying standard target format.
- [Node.js Http Docs](https://nodejs.org/api/http.html) — SSE implementation details.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.agent/skills/`, `.agents/skills/`, `.cursor/skills/`, or `.github/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
