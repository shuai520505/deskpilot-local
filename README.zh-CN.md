# DeskPilot Local

[English](README.md) · [下载发行版](https://github.com/shuai520505/deskpilot-local/releases/latest) · [接入文档](docs/INTEGRATION.md) · [权限与安全](SECURITY.md)

在本机控制台接入 API Key，选定浏览器或 Windows 窗口，告诉大模型你要完成的任务。模型会读取界面、点击、填写、滚动，再查看新画面决定下一步。文字模型可以根据控件编号操作，视觉模型还可以接收截图并按坐标点击。

![连接模型、选择目标并执行任务](docs/agent-zh.png)

## 第一次运行

安装 Node.js 22 或更高版本，在终端执行以下命令。

```sh
git clone https://github.com/shuai520505/deskpilot-local.git
cd deskpilot-local
npm ci
npm start
```

Windows 用户也可以双击源码目录中的 **Start-DeskPilot.cmd**。打开终端显示的**完整私密链接**，保持终端开启。CMD 跨盘切换目录请用 `cd /d "项目目录"`。

1. **连接模型**。选服务商或自定义兼容接口，核对 API 地址和模型 ID，填入 API Key 后点击“测试并连接”。测试会发起一次可能计费的请求。本机模型可填写回环地址并按需留空密钥。
2. **选择目标**。浏览器模式会打开独立的 Chrome、Edge 或 Chromium。填起始网址，或在指令中写明完整网址。两处都没写网址时会打开本地待办页。Windows 上可选“单窗口”控制已打开的应用，或选“主屏”跨应用操作。主屏模式会向视觉模型发送整张主屏截图，请核对系统提示中的任务和接收方。
3. **设置完成条件**。点“填入示例”会自动填好浏览器任务和要核对的列表项 `买茶`。点“开始执行”，程序看到一条匹配记录就会停止。修改示例指令时会清除预设的完成条件。选择“只读问答”可禁止模型点击和输入。
4. **查看结果**。自动核对支持简单录入、添加列表项和勾选操作。“待核实”表示程序没有足够证据，请查看实际画面。主屏模式仅提供截图，结果需要人工核实。勾选“继续上次的浏览器窗口”就能接着操作。

请先用无敏感信息的窗口测试。控制台按 **Esc** 或点击“停止”可中断，Windows 窗口任务也可以按 **F8**。终端按 Ctrl+C 退出服务。请勿把密钥发给模型或贴进聊天。详见[操作说明和边界](docs/AGENT.md)。

也可从 [GitHub Releases](https://github.com/shuai520505/deskpilot-local/releases/tag/v1.2.0) 下载 `deskpilot-local-1.2.0.tgz`。进入下载目录，运行 `npm install --global ./deskpilot-local-1.2.0.tgz` 安装，然后执行 `deskpilot ui`。

## 其他模式

| 命令                                  | 用途                                                   |
| ------------------------------------- | ------------------------------------------------------ |
| `node index.js ui demo`               | 在模拟输入框中试用。离线示例支持输入、读取、聚焦和退格 |
| `node index.js ui observe`            | 经本机确认后读取主屏，禁止鼠标和键盘操作               |
| `node index.js ui control`            | 经本机确认后读取主屏，每次真实输入都需要另行批准       |
| `node index.js doctor`                | 检查本地依赖和原生助手，不读取屏幕                     |
| `node index.js task demo "输入 你好"` | 在命令行运行一次离线示例                               |

上述独立模式在启动时确定权限。Windows 需要 .NET Framework 4.x，macOS 需要 Xcode Command Line Tools 和系统权限，Linux 桌面使用 X11，需安装 Tk、xdotool 和 XRandR。详见[平台说明](docs/PLATFORMS.md)。主屏逐步确认模式与单窗口自动操作分别授权。

## 让其他模型使用

**已有支持 MCP 的客户端**可以添加以下配置，把路径换成本机 index.js 的绝对路径并重启客户端。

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

试着告诉模型“截图，点击青绿色边框的输入框，输入 Hello，按一次 Backspace，再读取结果”。预期返回 `Hell`。识别屏幕需要客户端能够传递图像，并配合支持视觉的模型。

**用环境变量接入模型**也可以。以下为 PowerShell 本地服务示例。先启动本机模型服务，再把模型名替换为实际名称。

```powershell
$env:DESKPILOT_ENDPOINT = 'http://127.0.0.1:11434/v1/chat/completions'
$env:DESKPILOT_MODEL = '你的视觉模型名称'
node index.js ui
```

也支持 Responses 和 Anthropic Messages 格式。密钥通过 `DESKPILOT_API_KEY` 传入。不要把密钥写进仓库或截图。模型需要能按约定返回 JSON。有些服务可能产生费用。详见[模型配置](docs/MODELS.md)。

## 模拟、只读和逐步确认模式的实时预览

- “连续预览”采集 10 秒。单独预览不会请求模型。“任务中连续预览”最多运行 60 秒，模型每个决策步骤只收到一张新截图。中间帧留在本机。实际帧率取决于屏幕尺寸和硬件。
- 首次使用语音需要确认。默认听写后由你提交。勾选自动运行后，可在最多 60 秒内连续说出指令，聆听时说“停止”可中断。浏览器或系统可能使用外部语音服务。
- 确认真实截图前先切换到目标应用。点击或输入时核对窗口、坐标与操作内容。共享条可以终止共享。已经发出的输入和截图无法撤回。
- 请先关闭敏感窗口，拒绝输入密码、转账、删除数据或发送重要消息等请求。网页内容可能误导模型。本机控制台链接含访问令牌，请勿分享，也不要转发端口。

开发者可运行 `npm run example:mcp` 和 `npm run example:stream`。项目提供 [JavaScript SDK 和 TypeScript 类型](docs/INTEGRATION.md)、[帧协议](docs/FRAMES.md)及[测试说明](CONTRIBUTING.md)。

本项目以 [MIT 许可证](LICENSE) 开源，独立开发，与模型提供商无隶属关系。
