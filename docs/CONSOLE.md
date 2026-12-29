# Local console

Start with `npm start` in the repository. Open the complete private URL printed in the same terminal. The address changes with every launch. Ctrl+C in the terminal shuts down the server. A fixed port is optional, for example `node index.js ui demo 4242`.

| Command                  | What happens                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------- |
| node index.js ui demo    | Interactive pixel-art test screen, sample tasks and an optional configured vision model |
| node index.js ui observe | View or analyze the primary display. No input                                           |
| node index.js ui control | Observe the primary display and propose locally approved actions                        |

The server binds to 127.0.0.1. Keep the link private. It contains an access token after the hash sign. The page stores it only in the current tab's session storage and removes the hash from the address bar. The server checks the host, origin and token. Never expose it with a tunnel, port forward or public reverse proxy. Other processes under your account may have access to the terminal or browser.

## Using the console

1. Choose a sample or enter a goal and press Enter. The offline demo understands Type, Read, Focus and Backspace. The simulated field displays one square per code point up to 32. The exact text is shown beneath the image.
2. Watch the activity list. Use the camera for one frame or Watch for a ten-second stream. A live preview stays in your browser and the local helper process. It does not call your model. Streaming and tasks are mutually exclusive.
3. For model-backed tasks, review the destination in Session before submitting. Set variables as described in [Models](MODELS.md). The provider sees each task observation, including in demo when configured.
4. Press Esc in the console, click Stop or close the tab to interrupt a request. A completed input or already transmitted image cannot be recalled. During a native approval, use the local decline button. Stop the Node process to end the session entirely.

## Voice

Voice is optional and off at startup. Browser availability, installed languages, network and OS permissions vary. The browser or operating system may process speech remotely. DeskPilot does not receive audio files. The recognition language follows the selected interface language.

- Select Voice and read the consent dialog. Default dictation fills the task box for review and ends after one final result or 20 seconds.
- Enable the optional voice command checkbox to run final transcripts while idle for up to 60 seconds. Interim transcripts never start actions. Say **stop** or **停止** while recognition is active. Always keep a manual stop method available.
- Select the speaker to enable spoken results. Speech output is paused while listening to avoid a feedback loop. Choose this only for results that can be shared with your speech service.
- If recognition is unavailable, type the same command. A browser may end recognition early on silence or missing permission.

## 中文快速上手

运行 `npm start`，打开终端输出的完整本机链接。请勿分享带有访问令牌的链接。在模拟桌面中点“输入 你好，DeskPilot”，观察点击、输入和核对结果。相机用于单帧截图，连续预览持续 10 秒。点击右上角的语言按钮可切换中英文。

语音默认只听写，最多 20 秒。勾选自动运行后，浏览器会在最多 60 秒内提交识别出的完整指令。可在聆听期间说“停止”，或随时在控制台按 Esc。浏览器或系统可能将语音和朗读的文字发送给外部服务。真实桌面中的输入仍需单独确认。
