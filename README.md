# Claude Code Multiplexer (`claude-multiplex`)

An interactive CLI wrapper and local proxy adapter for Anthropic's Claude Code CLI. It enables developers to use alternative cloud LLM providers (like Google Gemini, Groq, DeepInfra, OpenRouter, NVIDIA NIM, OpenAI, xAI) and local LLM engines (like Ollama, LM Studio) directly inside Claude Code.

**Core Value:** Power Claude Code's terminal interface and agentic loop using any local or cloud LLM provider seamlessly, with dynamic model selection and fallback mapping inside the session.

---

## 🚀 Key Features

*   **⚡ Zero-Latency SSE Translation:** Translates Server-Sent Events (SSE) stream chunks on-the-fly from OpenAI Chat Completions format to Anthropic Messages format, preserving smooth, character-by-character rendering in the terminal.
*   **🛠️ Tool Calling & Schema Mappings:** Dynamically translates Anthropic tool schemas into OpenAI function calling format, statefully forwarding streamed tool call JSON arguments and rebuilding conversational history with tool usage blocks.
*   **🔄 Slot-to-Slot Fallback Maps:** Maps standard Claude model keywords (`haiku`, `sonnet`, `opus`) to custom cloud/local model equivalents (e.g., mapping `sonnet` to `gemini-2.5-pro` or `llama-3.3-70b-versatile` automatically).
*   **🔀 Dynamic Prefix Routing:** Switch models mid-session using Claude Code's native `/model` picker (e.g. `/model groq:llama-3.3-70b-versatile` or `/model google:gemini-2.5-flash`). The proxy intercepts the prefix, strips it, and routes requests to the correct API provider.
*   **⚙️ Interactive TUI Wizard:** A beautiful, premium console setup menu built with `@clack/prompts` to configure API keys, customize fallback mappings, manage caches, and wipe configured credentials.
*   **📈 Large Context & Rate Limit Defenses:**
    *   Supports context body parsing payloads up to **100MB** to handle Claude Code's extensive codebase context scans.
    *   Enforces a strict **128-tool limit** by slicing excess tools before forwarding to prevent rate limit and schema rejections on providers like Groq and DeepInfra.
    *   Exposes detailed rate limit error messages directly in the terminal (mapping provider `413` errors to `400` status codes).
*   **🏎️ Fast TTY Process Spawner:** Scans the system `PATH` to launch the global `claude` binary directly (saving 1-2s `npx` lag check on boot) and handles signal forwardings (`SIGINT`/`SIGTERM`) and socket teardowns gracefully.

---

## 🛠️ Supported Providers

| Provider | Type | API Endpoint | Recommended Free Tier Model |
|---|---|---|---|
| **Google Gemini** | Cloud | `https://generativelanguage.googleapis.com` | `gemini-2.5-flash` / `gemini-2.5-pro` *(4M TPM free)* |
| **Groq** | Cloud | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| **DeepInfra** | Cloud | `https://api.deepinfra.com/v1/openai` | `meta-llama/Llama-3.3-70B-Instruct` |
| **Ollama** | Local | `http://localhost:11434/v1` | `qwen2.5-coder:7b` *(completely unlimited)* |
| **LM Studio** | Local | `http://localhost:1234/v1` | Any loaded GGUF model |
| **OpenRouter** | Cloud | `https://openrouter.ai/api/v1` | Any free-tier or paid model |
| **NVIDIA NIM** | Cloud | `https://integrate.api.nvidia.com/v1` | `meta/llama-3.3-70b-instruct` |
| **OpenAI** | Cloud | `https://api.openai.com/v1` | `gpt-4o-mini` |
| **xAI (Grok)** | Cloud | `https://api.x.ai/v1` | `grok-2-1212` |

---

## 📦 Installation & Setup

1.  **Clone the Repository:**
    ```bash
    git clone https://github.com/SilenttCoderr/claude-multiplex.git
    cd claude-multiplex
    ```

2.  **Install Dependencies:**
    ```bash
    npm install
    ```

3.  **Link Globally (Recommended):**
    Install the CLI wrapper globally on your system so you can launch it from any directory:
    ```bash
    npm link
    ```

---

## Testing

Run the end-to-end suite with:

```bash
npm test
```

The suite is self-contained: it starts a temporary OpenAI-compatible provider and a disposable Claude CLI stand-in, then launches the real `claude-multiplex` process. No API keys or internet access are required.

It verifies model discovery, fallback mapping, system-prompt and tool-schema translation, streamed Anthropic tool-use responses, upstream errors, and clean proxy shutdown when Claude exits.

---

## 🚀 Usage

### 1. Run Interactive Configuration Setup
To configure your API keys, base URLs, default models, and customize fallback slots, run:
```bash
claude-multiplex -s
```
*Note: Configs are stored securely at `~/.claude-multiplex/config.json` with owner-restricted permissions (`0600`).*

### 2. Launch Claude Code Session
To start the proxy and launch your Claude Code session instantly using your configured defaults, run:
```bash
claude-multiplex
```

### 3. Switch Models Mid-Session
Once you are inside the Claude Code interface, you can dynamically switch LLM backends at any time:
```
❯ /model groq:llama-3.3-70b-versatile
```

---

## 🏗️ Architecture

```mermaid
graph TD
    A[Claude Code CLI] -->|Anthropic Messages API| B[Local HTTP Proxy Server:4040]
    B -->|Translates Payload & Tools Schema| C{Dynamic Router}
    C -->|google| D[Google Gemini API]
    C -->|groq| E[Groq API]
    C -->|ollama| F[Local Ollama instance]
    C -->|openrouter| G[OpenRouter API]
    C -->|custom| H[Custom OpenAI Endpoint]
```

---

## 📜 License

MIT License. Feel free to contribute and make Claude Code even more multiplexed!
