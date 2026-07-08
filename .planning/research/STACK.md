# Stack Research

**Domain:** CLI utilities & API proxies
**Researched:** 2026-07-08
**Confidence:** HIGH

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

```bash
# Core dependencies
npm install @clack/prompts picocolors

# Dev dependencies
npm install -D typescript @types/node tsx
```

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

**If offline development is preferred:**
- Use Ollama (local) as the target provider.
- Because it has zero external API latency and keeps all code private.

**If cloud development is preferred:**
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

---
*Stack research for: Claude Code Multiplexer*
*Researched: 2026-07-08*
