# DeskPilot Local

[简体中文](README.zh-CN.md) · [Release](https://github.com/shuai520505/deskpilot-local/releases/latest) · [MCP & SDK](docs/INTEGRATION.md) · [Models](docs/MODELS.md) · [Safety](SECURITY.md)

DeskPilot lets people and AI agents inspect a desktop, propose actions and check the results. Use a bilingual browser console, a command line, an MCP client, or the JavaScript SDK. Start with a simulated desktop that never touches your real applications.

![DeskPilot showing a verified task in the simulated desktop](docs/console-en.png)

## Try it in two minutes

Install Node.js 22 or later. From a terminal, run the following commands.

```sh
git clone https://github.com/shuai520505/deskpilot-local.git
cd deskpilot-local
npm ci
npm start
```

Open the **complete private link** printed in your terminal. Click **Type Hello, DeskPilot**. The assistant focuses the teal field, enters text and verifies the result. Press Esc to interrupt a task in the console. Ctrl+C in the terminal stops the server.

The offline lesson understands a small set of English and Chinese commands. It works without a model or API key. For general tasks, use an MCP host with vision or [configure a vision endpoint](docs/MODELS.md).

Prefer a packaged install? Download `deskpilot-local-1.0.0.tgz` from [GitHub Releases](https://github.com/shuai520505/deskpilot-local/releases/tag/v1.0.0). From the download directory run `npm install --global ./deskpilot-local-1.0.0.tgz`, then `deskpilot ui demo`. Release packages are distributed through GitHub.

## Pick a mode

| Mode    | Screen access                 | Mouse and keyboard                      |
| ------- | ----------------------------- | --------------------------------------- |
| demo    | Simulated 480 × 240 field     | Simulated input                         |
| observe | Primary display with approval | Disabled                                |
| control | Primary display with approval | Each operation needs local confirmation |

Use `node index.js doctor` to check dependencies without capturing the screen. Read [platform setup](docs/PLATFORMS.md) for Windows, macOS or Linux X11. Native Wayland control and multiple displays are outside v1. Use an ordinary account and an unlocked desktop.

```sh
node index.js ui observe
node index.js ui control
```

The console listens on 127.0.0.1 and locks its mode at launch. Run one command at a time. Do not expose its port or share its URL. Close private windows before granting access. A model may misread a screen or follow misleading instructions. Check each proposed action and verify the result.

## Connect an LLM

For an MCP client that supports local stdio servers, add the following entry with your own absolute path.

```json
{
  "mcpServers": {
    "deskpilot": {
      "command": "node",
      "args": ["D:/projects/deskpilot-local/index.js", "serve", "demo"]
    }
  }
}
```

Restart the client and ask it to take a screenshot, click the teal field, type Hello, press Backspace and report the result. You should see `Hell`. The client supplies the model. The server exposes **screenshot**, **watch**, **click**, **move**, **scroll**, **press** and **type_text** in demo and control modes. Observe exposes only the first two.

The built-in planner accepts Chat Completions, Responses and Anthropic Messages request formats. It sends a fresh image for each decision, validates one operation and observes the result before continuing. The model needs vision support and must return JSON. Endpoint behavior and billing depend on your provider.

## Live preview and voice

- Watch a ten-second preview or enable **Live task preview** for up to 60 seconds. Local previews use full PNGs, changed rectangles and no-change notices. The selected rate is an upper bound.
- Only the step observations go to the configured model. Capture pauses while a live input waits for approval. Stopping the share cancels the task.
- Select Voice to dictate a command. Optional hands-free control recognizes final utterances for up to a minute. Say **stop** while listening. Speech recognition and spoken replies depend on browser support and may use external services.
- [Console guide](docs/CONSOLE.md) · [Frame protocol](docs/FRAMES.md) · [Permission model](SECURITY.md)

## Command line and SDK

```sh
node index.js task demo "Type Hello"
node index.js run demo screenshot
node index.js frames demo '{"frames":4,"fps":2}'
node index.js serve demo
```

Each CLI invocation creates a fresh session. Screenshot creates `frame.png` and refuses to overwrite a file. Frames emits NDJSON with image data. Serve waits for an MCP client on stdin. For a global install, substitute `deskpilot` for `node index.js`.

```js
import { desktop } from 'deskpilot-local'

const run = desktop('demo')
await run('click', { x: 240, y: 120 })
await run('type_text', { text: 'Hello' })
console.log((await run('screenshot')).value)
```

Read the [typed SDK and tool reference](docs/INTEGRATION.md). Run [an MCP client](examples/mcp.js) with `npm run example:mcp` or [a frame decoder](examples/stream.js) with `npm run example:stream` from a source checkout.

## Development

```sh
npm run check
npm run typecheck
npm test
npm run test:package
```

The [test workflow](https://github.com/shuai520505/deskpilot-local/actions/workflows/test.yml) includes a virtual X11 application, a Windows text box, macOS helper self-tests and a clean browser with simulated speech. Provider tests use fixtures. See [contributing](CONTRIBUTING.md) and [release notes](CHANGELOG.md).

Released under [MIT](LICENSE). DeskPilot is an independent project with no affiliation with an AI provider.
