# DeskPilot Local

[English](README.md) · [下载发行版](https://github.com/shuai520505/deskpilot-local/releases/latest) · [接入文档](docs/INTEGRATION.md) · [权限与安全](SECURITY.md)

一套可以让人和大模型共同操作电脑的开源工具。你可以在本地控制台用文字或语音下达任务，也可以让支持 MCP 的客户端使用截图、点击、滚动和键盘输入。默认运行在模拟桌面中，不接触真实应用。

![DeskPilot 中文控制台和模拟桌面](docs/console-zh.png)

## 第一次运行

安装 Node.js 22 或更高版本，在终端执行以下命令。

```sh
git clone https://github.com/shuai520505/deskpilot-local.git
cd deskpilot-local
npm ci
npm start
```

打开终端中显示的**完整私密链接**。点击“输入 你好，DeskPilot”，观察助手如何聚焦、输入、再次截图并核对。控制台按 Esc 可停止任务，在终端按 Ctrl+C 可退出服务。

也可从 [GitHub Releases](https://github.com/shuai520505/deskpilot-local/releases/tag/v1.0.0) 下载 `deskpilot-local-1.0.0.tgz`。进入下载目录，运行 `npm install --global ./deskpilot-local-1.0.0.tgz` 安装，然后执行 `deskpilot ui demo`。

## 选择权限

| 命令                                  | 用途                                                   |
| ------------------------------------- | ------------------------------------------------------ |
| `node index.js ui demo`               | 在模拟输入框中试用。离线示例支持输入、读取、聚焦和退格 |
| `node index.js ui observe`            | 经本机确认后读取主屏，禁止鼠标和键盘操作               |
| `node index.js ui control`            | 经本机确认后读取主屏，每次真实输入都需要另行批准       |
| `node index.js doctor`                | 检查本地依赖和原生助手，不读取屏幕                     |
| `node index.js task demo "输入 你好"` | 在命令行运行一次离线示例                               |

启动时确定权限，切换模式需重新启动。Windows 需要 .NET Framework 4.x，macOS 需要 Xcode Command Line Tools 和系统权限，Linux 支持 X11，需安装 Tk、xdotool 和 XRandR。详见[平台说明](docs/PLATFORMS.md)。当前版本只处理主屏，不支持 Wayland 原生控制。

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

**直接使用控制台执行开放式任务**需要配置视觉模型。以下为 PowerShell 本地服务示例。先启动支持图片输入的本地模型服务，再把模型名替换为实际名称。

```powershell
$env:DESKPILOT_ENDPOINT = 'http://127.0.0.1:11434/v1/chat/completions'
$env:DESKPILOT_MODEL = '你的视觉模型名称'
node index.js ui demo
```

也支持 Responses 和 Anthropic Messages 格式。密钥通过 `DESKPILOT_API_KEY` 传入。不要把密钥写进仓库或截图。模型需要能按约定返回 JSON。有些服务可能产生费用。详见[模型配置](docs/MODELS.md)。

## 实时使用

- “连续预览”采集 10 秒。单独预览不会请求模型。“任务中连续预览”最多运行 60 秒，模型每个决策步骤只收到一张新截图。中间帧留在本机。实际帧率取决于屏幕尺寸和硬件。
- 首次使用语音需要确认。默认听写后由你提交。勾选自动运行后，可在最多 60 秒内连续说出指令，聆听时说“停止”可中断。浏览器或系统可能使用外部语音服务。
- 确认真实截图前先切换到目标应用。点击或输入时核对窗口、坐标与操作内容。共享条可以终止共享。已经发出的输入和截图无法撤回。
- 请先关闭敏感窗口，拒绝输入密码、转账、删除数据或发送重要消息等请求。网页内容可能误导模型。本机控制台链接含访问令牌，请勿分享，也不要转发端口。

开发者可运行 `npm run example:mcp` 和 `npm run example:stream`。项目提供 [JavaScript SDK 和 TypeScript 类型](docs/INTEGRATION.md)、[帧协议](docs/FRAMES.md)及[测试说明](CONTRIBUTING.md)。

本项目以 [MIT 许可证](LICENSE) 开源，独立开发，与模型提供商无隶属关系。
