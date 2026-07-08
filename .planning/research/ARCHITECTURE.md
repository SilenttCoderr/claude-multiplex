# Architecture Research

**Domain:** CLI utilities & API proxies
**Researched:** 2026-07-08
**Confidence:** HIGH

## System Architecture

```mermaid
graph TD
    User([User]) -->|Run claude-multiplex| CLI[CLI Entrypoint]
    CLI -->|Load keys/config| Conf[Config Manager]
    CLI -->|Launch TUI| TUI[TUI Selector]
    TUI -->|Select model/provider| CLI
    CLI -->|Start proxy| Proxy[Local Proxy Server]
    CLI -->|Spawn CLI| ClaudeCode[Claude Code Process]
    
    ClaudeCode -->|1. GET /v1/models| Proxy
    Proxy -->|Fetch available models| Providers[Active Providers: OpenRouter, Ollama, etc.]
    Proxy -->|Aggregate & Prefix list| ClaudeCode
    
    ClaudeCode -->|2. POST /v1/messages| Proxy
    Proxy -->|Parse prefix & Map slots| Router[Routing Engine]
    Router -->|Translate Anthropic request| Translator[Format Translation Layer]
    Translator -->|Call selected API| Providers
    Providers -->|SSE Stream Response| Translator
    Translator -->|Translate SSE to Anthropic| Proxy
    Proxy -->|Forward SSE Stream| ClaudeCode
```

## Major Components

### 1. CLI Entrypoint & Config Manager
*   **CLI Entrypoint**: Parses command-line arguments (e.g. `claude-multiplex [--select] [--port <number>]`).
*   **Config Manager**: Manages `~/.claude-multiplex/config.json`. Handles reading and saving API keys and the default provider/model configuration.

### 2. TUI Selector (Prompt Interface)
*   **UI Engine**: Powered by `@clack/prompts`.
*   **Provider Picker**: Displays list of model providers.
*   **Model Picker**: Searches and fetches models dynamically from the selected provider and prompts the user to select one. Allows setting it as default.

### 3. Local Proxy Server (HTTP & SSE)
*   **Server**: Built on Node's native `http` module.
*   **Routes**:
    *   `GET /v1/models`: Aggregates models from all providers with configured keys, prefixes their IDs, and formats the output into Anthropic's model response structure.
    *   `POST /v1/messages`: The core translation proxy. Resolves the target provider from the `model` ID, applies tool and content translations, streams chunks back using Server-Sent Events (SSE).

### 4. Format Translation Layer
*   **Request Translator**: Maps Anthropic payload fields to OpenAI completion structure (including prepending `system` prompts to the `messages` array and converting tool schemas).
*   **Response/Stream Translator**: Listens to the outgoing provider's stream chunks (OpenAI format) and maps them to Anthropic's stream format on the fly. Special attention is paid to `tool_use` chunk translation.

### 5. Child Process Spawner
*   **Spawner**: Uses Node's `child_process.spawn`.
*   **Environment**: Launches `claude` (or `npx @anthropic-ai/claude-code`) with:
    ```bash
    ANTHROPIC_BASE_URL=http://localhost:4040/v1
    ANTHROPIC_API_KEY=""
    ANTHROPIC_AUTH_TOKEN=[provider_api_key]
    ```
*   **Lifecycle**: Hooks into the child process `exit` event to cleanly tear down the proxy server.

---
*Architecture research for: Claude Code Multiplexer*
*Researched: 2026-07-08*
