# DeskPilot Local

[中文说明](#中文说明) · MIT · Node.js 22+

Control a Windows, macOS or Linux X11 desktop from an MCP client or the command line. Try the in-memory demo on Windows, Linux or macOS. Bring your own model and MCP host or use the built-in task loop. The offline demo runs without a network or API key.

**v0.5.** Check [platform requirements](docs/PLATFORMS.md) with `node index.js doctor`. Open the [bilingual console](docs/CONSOLE.md) with `npm start` for live preview, voice input and task controls. Run `node index.js task demo "Type Hello"` or [connect a vision model](docs/MODELS.md). Use `node index.js frames demo` or MCP `watch` for bounded streams of PNG keyframes and patches. See the [frame protocol](docs/FRAMES.md) and [roadmap](docs/ROADMAP.md). This independent project has no affiliation with OpenAI.

## Quick start

```sh
git clone https://github.com/shuai520505/deskpilot-local.git
cd deskpilot-local
npm ci
npm test
npm start
```

Open the full private URL printed in your terminal. For a one-shot CLI screenshot use `node index.js run demo screenshot` and open `frame.png`. Each CLI call starts fresh and refuses to overwrite a file. For a different filename use `node index.js run demo screenshot '{}' sample.png`.

## Connect an MCP client

Add this entry to a host that supports local stdio servers. Replace the path with your absolute path to index.js and restart the host. Use a vision-capable model and an image-aware host for screen interpretation.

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

Try this prompt in the client.

> Take a screenshot, click the center of the teal field, type Hello, press Backspace, then take another screenshot. Report the value in the tool response.

Expect `Hell` and four dots. The demo has one field and keeps state for one server process. Tab toggles focus, Escape removes focus and Backspace deletes a character. Other keys have no effect in the demo. The field holds 500 UTF-16 units and shows up to 32 dots.

| Mode           | Access                                                      |
| -------------- | ----------------------------------------------------------- |
| demo (default) | Simulated 480 × 240 field                                   |
| observe        | Primary screen capture only                                 |
| control        | Primary screen capture and input to the interactive desktop |

Change the final argument in the host configuration to select a mode. Restart after changes. Live modes require an unlocked graphical session and the platform-specific dependencies. Each call starts a helper process with a 60-second timeout. The local approval dialog defaults to No. Keep the target window focused and release modifier keys. If your MCP host steals focus, deny the request. Stop the server from the host or use Ctrl+C in a terminal.

| MCP tool / CLI action | JSON input          | Result                                                                  |
| --------------------- | ------------------- | ----------------------------------------------------------------------- |
| screenshot            | `{}`                | Dimensions and PNG, saved to disk only by the CLI                       |
| click                 | `{"x":240,"y":120}` | Left click in primary screen physical pixels from top left              |
| type_text             | `{"text":"你好"}`   | Single line Unicode text, 1–500 UTF-16 units                            |
| press                 | `{"key":"Tab"}`     | Enter, Tab, Escape, Backspace or an arrow named Left, Right, Up or Down |

## Privacy and limitations

Use a disposable desktop for first tests. A screenshot can expose all visible data to the host and its model provider. Typed text can appear in local process arguments or host logs. Close private apps and never enter credentials. Screen content can contain malicious instructions. Treat it as untrusted. Review every action, especially Enter and clicks. Focus checks cannot prevent all races or changes underneath the pointer. Input can affect other monitors via the focused window. A sent event does not prove an application accepted it. Inspect a fresh screenshot before retrying. Do not run elevated.

## 中文说明

这是供人和模型共用的本地桌面工具。安装 Node.js 22 或更高版本，按上方 Quick start 下载并运行。命令行可直接截图，连续操作请用上方 MCP 配置，把路径改为本机的 index.js 绝对路径。模型由客户端提供。

执行 `npm start` 后打开终端中的完整私密链接，体验[中英文控制台、语音和停止功能](docs/CONSOLE.md)。运行 `node index.js task demo "输入 你好"` 体验离线任务，也可[配置视觉模型](docs/MODELS.md)。连接 MCP 后，可在 demo 模式向模型发送下面这句话。

> 请截图，点击青绿色边框的输入框中心，输入“你好世界”，按一次 Backspace，再截图并报告工具返回的 value。

预期看到三个圆点，返回值为“你好世”。确认接入成功后，把配置最后一个参数改为 observe（只读截图）或 control（截图和输入），重启客户端。真实桌面支持 Windows、macOS 和 Linux X11 的主屏，每次操作都需要本机确认。也可在 PowerShell 7 中运行 `node index.js run observe screenshot '{}' desktop.png`。

建议在测试账号中试用。截图可能发送给模型服务商，输入内容可能出现在进程参数和日志中。请关闭敏感窗口，不要输入密码。屏幕上的指令可能误导模型，确认前请核对窗口与坐标。窗口焦点变化时可能操作错误对象。拒绝弹窗可取消当次操作，停止 MCP 服务可结束会话。使用 `node index.js frames demo` 或 MCP 的 watch 工具体验连续采集和增量传输。真实屏幕每次最多共享 60 秒，可随时点击停止共享。
