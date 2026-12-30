# Integrate DeskPilot

The [agent console](AGENT.md) is available to SDK users with `startConsole({mode:'agent'})`. The SDK default stays demo. Pass `headless:true` for managed browser tests on a machine with a supported headless browser. This does not grant any Windows desktop access. An MCP session cannot grant itself the console's automatic input permissions.

## MCP stdio

Launch one server process per trusted client. The command is `node`, the first argument is the absolute path to `index.js`, and the next arguments select the stdio server and its access mode. Use this snippet in a host that supports stdio MCP servers.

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

On macOS or Linux, use an absolute POSIX path such as `/Users/alex/deskpilot-local/index.js`. For a globally installed release, use the `deskpilot` executable with `["serve","demo"]` if the client supports npm launcher scripts. On Windows, pointing Node directly to index.js avoids shell-specific launchers.

Reload the host and check its tools list. The host supplies the model and manages its own permissions. No DeskPilot provider configuration is needed. A client must pass image blocks to a vision model to understand screenshots.

Try this task in a new demo session.

> Take a screenshot. Click the center of the teal field, type Hello, press Backspace, then inspect the result and report the field value.

Expect four squares and `value` equal to `Hell`. Demo state belongs to this server process. For a complete working client, use [examples/mcp.js](../examples/mcp.js) or run `npm run example:mcp` in the checkout.

## Tool reference

All coordinates are integer physical pixels on the primary display, starting at the top left. Text blocks contain JSON and image blocks contain base64 PNGs. Validate `isError` before consuming a result. Each live operation needs local approval. Do not try to automate these prompts.

| Name       | Arguments                                     | Effect                                                                                      |
| ---------- | --------------------------------------------- | ------------------------------------------------------------------------------------------- |
| screenshot | `{}`                                          | Dimensions and PNG                                                                          |
| watch      | `{"frames":3,"fps":2}`                        | One to six observations, 1–10 fps. See [Frame protocol](FRAMES.md)                          |
| click      | `{"x":240,"y":120,"button":"left","count":1}` | Optional button left or right, optional count 1 or 2                                        |
| move       | `{"x":90,"y":110}`                            | Move pointer                                                                                |
| scroll     | `{"x":90,"y":110,"amount":3}`                 | Positive down, negative up. One to ten ticks                                                |
| type_text  | `{"text":"你好"}`                             | A single line of 1–500 UTF-16 units. No controls, format characters or malformed surrogates |
| press      | `{"key":"Tab"}`                               | One key from the list below                                                                 |

Keys are Enter, Tab, Escape, Backspace, Space, Delete, Home, End, PageUp, PageDown, Left, Right, Up and Down. The observe server exposes only screenshot and watch. There are no tools for arbitrary command execution, clipboard access, reading files, changing endpoints or changing privileges.

The demo has a single editable field with focus, a cursor, and a 500-unit capacity. It renders up to 32 squares. Click or Tab focuses, Escape removes focus, and editing keys move the cursor or update text. Move and scroll update reported state. The demo has no menu or scrollable document.

## Node.js SDK

Install the release tarball as a dependency or use the package's self-reference inside this checkout. The entry point is ESM. Importing the module does not start a server or open a display.

```js
import { desktop, taskEvents, FrameDecoder } from 'deskpilot-local'

const run = desktop('demo')
const abort = new AbortController()
for await (const event of taskEvents(run, null, { task: 'Type Hello' }, abort.signal)) {
  if (event.type === 'done') console.log(event.message)
}

const decoder = new FrameDecoder()
for await (const frame of run.frames({ frames: 6, fps: 4 }, abort.signal)) {
  const image = decoder.push(frame)
  console.log(frame.kind, image.width, image.height)
}
console.log('PNG size', decoder.png().length)
```

| Export                                     | Contract                                                                                                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| desktop(mode)                              | Creates a session. `await run(action, args, signal)` executes one tool other than watch. Use `run.frames(options, signal)` for [incremental frames](FRAMES.md).                                   |
| FrameDecoder                               | Apply trusted local frames in order with `push`. Its returned RGBA image is mutable. Use `png()` for a durable copy and `seq` for the last index.                                                 |
| providerFromEnv(env)                       | Builds a vision provider from [model settings](MODELS.md), or returns null for the offline demo.                                                                                                  |
| taskEvents(run, provider, options, signal) | Async iterator with task, limit and frame events. Options include task and an optional limit. Each frame event includes a full screenshot.                                                        |
| run.live(provider, options, emit, signal)  | A task plus local preview. Options include task, limit and fps. Await this method. The callback receives sample events with incremental frames, analysis events with metadata, and task progress. |
| startConsole(options)                      | Launches the optional loopback console. Pass mode, version, provider, port or signal. Use the returned private url and close() method.                                                            |
| diagnose()                                 | Loads dependencies and self-tests the helper without capturing or entering data.                                                                                                                  |

Pass an AbortSignal to support cancellation. Await an operation before starting another on the same session. Consume or close frame iterators. In live mode a local stop or expired authorization also cancels the provider request and any pending input.

To integrate a different model, supply a trusted provider with `name`, `origin` and an async `plan(context, signal)` method. Set origin to the destination displayed to the operator. The context includes task, step, limit, history and shot. `shot.data` is a base64 PNG. Return one validated decision as described in [Models](MODELS.md). Respect cancellation and set bounded network timeouts. Provider code executes as part of your application, so never load it from a model response.

## Versioning

The CLI command names, MCP tool names, documented inputs, frame format and ESM entry points comprise the v1 interface. Applications should tolerate additional output fields. Browser routes are internal, authenticated and tied to a single local session.
