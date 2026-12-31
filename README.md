# DeskPilot Local

[简体中文](README.zh-CN.md) · [Release](https://github.com/shuai520505/deskpilot-local/releases/latest) · [MCP & SDK](docs/INTEGRATION.md) · [Models](docs/MODELS.md) · [Safety](SECURITY.md)

Give a model a goal and let it operate a browser or a Windows application. Connect an API key in the local console, choose a target and watch the model click, type, read the updated interface and decide what to do next. Text models can use numbered controls. Vision models can also see screenshots and click pixels.

![Connect a model and choose a browser or a Windows window](docs/agent-en.png)

## Try it in two minutes

Install Node.js 22 or later. From a terminal, run the following commands.

```sh
git clone https://github.com/shuai520505/deskpilot-local.git
cd deskpilot-local
npm ci
npm start
```

On Windows you can also double-click **Start-DeskPilot.cmd** in a source checkout. Open the **complete private link** printed in the terminal. Keep that terminal open.

1. **Connect a model.** Pick a provider or an OpenAI-compatible API. Check the base URL and model ID, enter your API key, then choose **Test & connect**. The probe makes one potentially billable call. For a local model, supply its loopback endpoint and model ID. A key is optional on loopback.
2. **Choose a target.** Browser opens a separate Chrome, Edge or Chromium session. Set a public URL, put an explicit URL in the task, or leave both blank to open the local practice page. Windows users can select one open app or choose Desktop for cross-window tasks. Desktop sends the entire primary display to a vision model. Review the native prompt once for that task.
3. **Pick a finish condition.** Choose **Use example** to fill in the browser task and its matching list item, `Buy tea`. Click **Run task**. The local checker stops when it sees the item. Editing the sample task clears its preset check. Choose **Read only** to block model input while asking a question.
4. **Check the result.** Automatic checks cover simple text entry, adding a list item and checkbox changes. **Needs review** means the available evidence was insufficient. Desktop images need manual review. Select **Continue in the previous browser window** to work in the same session.

Actions can have immediate effects. Use a non-sensitive test target first. **Stop** or **Esc** in the console interrupts a task. **F8** also stops the Windows window session. Ctrl+C in the terminal shuts down the server. Read [setup and boundaries](docs/AGENT.md) before sharing app data with a model.

For a packaged install download `deskpilot-local-1.2.0.tgz` from [GitHub Releases](https://github.com/shuai520505/deskpilot-local/releases/tag/v1.2.0). From the download directory run `npm install --global ./deskpilot-local-1.2.0.tgz`, then `deskpilot ui`.

## Other modes

Use `node index.js ui demo` for a simulated lesson without an API key. The following modes are available to the CLI and MCP server. The automatic browser and Windows sessions are separate and require explicit task submission from the agent console.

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

The built-in planner accepts Chat Completions, Responses and Anthropic Messages. Models must return JSON. In the agent console, screenshots are opt-in. The older display-based task commands require a vision model. Endpoint behavior and billing depend on your provider.

## Live preview and voice in the three display modes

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
npm run test:agent
npm run test:package
```

The [test workflow](https://github.com/shuai520505/deskpilot-local/actions/workflows/test.yml) includes a virtual X11 application, a Windows text box, macOS helper self-tests and a clean browser with simulated speech. Provider tests use fixtures. See [contributing](CONTRIBUTING.md) and [release notes](CHANGELOG.md).

Released under [MIT](LICENSE). DeskPilot is an independent project with no affiliation with an AI provider.
