# Bring a vision model

For the default console see [browser and Windows automation](AGENT.md). Use the API key form to connect a text model or enable image input for a vision model. The following instructions describe the environment configuration and the separate screenshot-based task loop.

MCP clients provide their own planning and vision. They do not need the settings below. Use these settings for the built-in task loop. A plan has no shell, file or network tools. It can propose the desktop operations listed in the README and can ask, wait or finish.

## Offline lesson

```sh
node index.js task demo "Type Hello"
node index.js task demo "输入 你好"
```

The deterministic lesson understands a handful of demo commands. It reads the simulated field directly and never contacts a model. A task requires a new observation to verify completion. Try a budget of 2 to see the loop stop before it types.

## Vision endpoint

Set these environment variables in the terminal that launches DeskPilot. The URL must include the full API path. Plain HTTP is restricted to localhost, 127.0.0.1 and [::1]. Redirects are rejected.

| Variable           | Value                                              |
| ------------------ | -------------------------------------------------- |
| DESKPILOT_ENDPOINT | Complete inference URL                             |
| DESKPILOT_MODEL    | Installed or hosted vision model identifier        |
| DESKPILOT_FORMAT   | chat (default), responses or anthropic             |
| DESKPILOT_API_KEY  | Optional credential for the selected endpoint only |

PowerShell example for a local [Ollama-compatible chat endpoint](https://docs.ollama.com/api/openai-compatibility).

```powershell
$env:DESKPILOT_ENDPOINT = 'http://127.0.0.1:11434/v1/chat/completions'
$env:DESKPILOT_MODEL = 'your-installed-vision-model'
node index.js task demo "Click the teal field and type Hi" 6
```

Bash example for a local server.

```sh
export DESKPILOT_ENDPOINT=http://127.0.0.1:11434/v1/chat/completions
export DESKPILOT_MODEL=your-installed-vision-model
node index.js task demo 'Click the teal field and type Hi' 6
```

For [OpenAI vision](https://platform.openai.com/docs/guides/images-vision), use chat with `https://api.openai.com/v1/chat/completions` or responses with `https://api.openai.com/v1/responses`. For [Anthropic Messages](https://platform.claude.com/docs/en/build-with-claude/vision), use anthropic with `https://api.anthropic.com/v1/messages`. Inject credentials through a trusted secret manager. There is no automatic .env loading or reuse of credentials from other products. Confirm your endpoint and costs before starting. Test a model in demo first.

The model must accept PNG image inputs and return a single JSON object as plain text. Each call receives the goal, current image, dimensions, step index, action history and access mode. Demo calls also include the simulated field value. Actions are schema checked before execution. Example responses include `{"action":"click","x":240,"y":120}`, `{"action":"wait","ms":400}`, `{"action":"ask","message":"Choose a file."}` and `{"action":"done","message":"The field reads Hi."}`.

A task runs for at most five minutes. The budget counts model calls, including the final observation. It defaults to eight and is capped at 24. One model request has a 45-second timeout. There are no silent retries or automatic fallback providers. The task stops on malformed output, rejected access, identical actions on unchanged images or a request for human help. Verify model-reported completion yourself. A task can expose screen contents and incur inference charges even if it does not finish.

## CLI output

The task command emits one JSON event per line. `observing`, `proposal` and `applied` describe progress. A terminal `done` exits 0. A terminal `ask` or `limit` exits 2. Operational failures exit 1. Ctrl+C aborts pending work. No screenshots or typed text are included in progress lines, but a model's final message may quote private content.
