# Run a model on your computer

[中文说明](#中文说明) · [Provider settings](MODELS.md) · [Older display modes](CONSOLE.md)

Run `npm start` from a checkout with `npm ci` installed, or `deskpilot ui` after installing the release package. Open the complete URL from the terminal. No screen is read and no application receives input on startup. The initial status refers to the local server. Connect a model separately.

## Connect

- Pick a preset or enter a compatible endpoint. Supply a base ending in `/v1` or a full request URL. For an origin by itself DeskPilot adds `/v1` and the path appropriate to Chat Completions, Responses or Anthropic Messages. Other custom paths must be complete. Use the region and model ID assigned by your provider.
- The API key goes from the private local console to the local server and from there to the chosen inference endpoint. The application does not put it in browser storage, a configuration file, screenshots, model instructions or task events. Changing the address clears the key field. A remote service needs HTTPS and an API key. A loopback model can use plain HTTP and no key.
- **Test & connect** checks one structured reply before replacing the current connection. The probe uses test text and, with vision enabled, a generated sample PNG. A successful probe checks the API shape, not the accuracy of the model. Calls can cost money.
- For an existing [Ollama-compatible server](https://docs.ollama.com/api/openai-compatibility) choose its preset and enter your installed model ID. For [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) use the actual server address, often `http://127.0.0.1:8080/v1`. An installed text model can use browser controls without images.
- A key stays available to this Node process until you disconnect, replace the connection or stop the server. Closing a tab alone does not clear the key. **Disconnect & clear** closes the managed browser. A failed probe leaves the previous connection in place. The server never imports credentials from another application.
- To start preconfigured, set the `DESKPILOT_*` variables in [Models](MODELS.md). These take full endpoint paths. A new connection in the console needs its own key. DeskPilot never repurposes an old key for a new service.

## Choose the smallest target that works

| Target  | What the model receives                                                                                  | How it acts                                                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser | Task, history, visible page text, URL without query or fragment, numbered controls, and optionally a PNG | Dedicated Chrome, Chromium or Edge session using Playwright. Fill, click, select, check, press, scroll and go back. Optional pixel click with vision       |
| Window  | Goal, history, text and accessible controls from one Windows app and optionally its client image         | A single native grant binds the app window and process to this task. Changing foreground windows ends control. An image is also captured for local preview |
| Desktop | Goal, history and images of the entire Windows primary display                                           | A separate native grant allows mouse and keyboard input across apps. Requires vision. Switch to a non-sensitive target after approval. Press F8 to stop    |

### Browser

Provide a public HTTP or HTTPS address. If the field is empty the first explicit web URL in the task becomes the start page. Without either, the browser opens a local practice page with a real form. Try **Use example** and **Run task**. Check that one task appears in the list. Select **Continue in the previous browser window** to give the next task access to the same open page and cookies.

The agent uses its own temporary profile. It does not attach to your everyday browser. Opening a new browser task without continuing, switching the model, stopping an active browser run or closing the server closes the managed session. Treat it as temporary. A page may still change remote data. Avoid private accounts and high-impact tasks.

For standard HTML submit buttons, the agent checks browser validation before clicking. If the model tries to submit an incomplete form, it can get one turn to correct the action. Trying the same numbered submit button again immediately after submitting switches to a read-only check. Custom widgets and scripts may not expose these signals.

The browser observes the main document and follows newly opened pages. Some embedded frames, canvas controls, shadow trees and protected pages may not expose usable controls. Screenshots can help with unnumbered targets. Downloads, file pickers and browser dialogs stop automatic handling. URL checks reject file URLs, embedded credentials and common literal local network addresses. They do not sandbox the network, resolve all DNS aliases or filter all page traffic.

### Windows

Use a regular interactive account and .NET Framework 4.x with WPF assemblies. Open the target and keep it visible. Choose Window, refresh the list, select the app, describe the task and click Run. Check the native prompt for the target, goal, provider origin and data scope. Decline if anything is wrong. Click the target if Windows does not focus it automatically.

Desktop mode can see other apps and notifications. Enable screenshots and use it only when necessary. The helper allows time to switch away from the console and then observes the primary display. A visible stop bar remains during control. Keep the pointer and keyboard free. **F8** stops Windows control even when the console is not focused. Input may stop if a window changes while the model is responding, an element is covered, a password field is detected or an app rejects input. These protections cannot identify every private field or harmful action.

Try a blank scratch document first. Ask the model to enter a short word and verify it. Do not grant control over documents containing secrets. Accelerated, elevated and protected windows can produce incomplete captures. The agent does not request elevation.

## Decide when to stop

Write the full instruction in the task. **Finish when** is an optional test run locally against the current observation. The condition is never appended to the model prompt. The same text can still reach the model through your task or the visible contents. Pick a result that uniquely describes the end of the task.

| Condition            | What DeskPilot checks                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Automatic            | A simple edit has visible evidence, such as a newly listed item, an exact change in one editor or a checkbox transition. Quote the complete value in the task. Complex requests may need review. |
| Visible text         | The supplied phrase occurs in the observed text. Use a distinctive confirmation message. A heading or instruction alone can match.                                                               |
| List item            | Exactly one observed browser list or table row has the requested text, with whitespace normalized.                                                                                               |
| Field value          | An editable field has exactly the supplied value. Give its label if several fields are visible. Ambiguous fields do not match.                                                                   |
| Checked or unchecked | One observed checkbox with the supplied label has the requested state.                                                                                                                           |
| Read only            | The model can answer or ask for help. No model input is applied. The chosen browser page still opens and may run scripts.                                                                        |

For example, start with a blank browser address, ask the agent to add “Buy tea” to the practice list and set the list item condition to `Buy tea`. DeskPilot stops as soon as the row appears. Continue in the same window with that condition and DeskPilot can finish with **zero** new model calls. Use a different condition if you want a further action on the item.

A matching condition verifies an observation only. It cannot prove a server saved anything. Hidden, offscreen, cropped or inaccessible content may be absent. A **Needs review** result means DeskPilot could not confirm the change. Inspect the application before running the task again. On the Windows primary display only automatic and read-only modes are available. Screen pixels alone cannot confirm an edit.

## How a task runs

The local preview shows the latest observation. With images disabled only the task, history and text representation of the target go to the model. UI content can include personal information even in text mode. Each model turn can propose a single action, a bounded batch, a wait, a request for help or completion. Every proposed action is schema checked. A browser batch can contain up to six actions on the same form. It can fill distinct fields, select options and set native checkboxes, with one optional click or keypress at the end. Windows can click an identified edit control and type into it in one turn.

The default budget is 12 turns, configurable from 2 to 40. The last turn cannot send input. The console counts actual model calls, applied actions, recoveries and model time. An unchanged preview can reuse the previous image locally. Vision requests still include a complete frame.

At most two nonconsecutive corrections fit inside the same budget. A malformed reply, an early claim with no input, an incomplete form or a target change detected before dispatch can prompt a new observation. If a batch stops, its successful prefix stays in the history and the remaining actions are discarded. A temporary HTTP 429, 502, 503 or 504 may be retried once with a short delay of at most two seconds. A repeated action can trigger local verification. Unknown input outcomes, loss of focus, permission failures and cancellation stop execution. Check the target before restarting.

An agent request to a loopback model can take up to 120 seconds to allow for CPU inference. A connection probe or remote request has a 45-second timeout. **Stop**, Esc in the console, losing the request connection or the five-minute task limit cancels pending work. Previously applied input and data already shared cannot be recalled. Ctrl+C stops the local server.

## 中文说明

1. 安装依赖后运行 `npm start`，或双击源码根目录的 `Start-DeskPilot.cmd`。从终端打开完整私密链接。“本机服务在线”只表示控制台已连接。
2. 选择模型服务，填入服务商提供的地址、模型 ID 和 API Key。自定义兼容接口常用 `https://服务商域名/v1` 和 Chat 协议。也可以填写完整请求地址。请使用允许第三方应用调用的密钥。接入小米时区分[普通 API 和编程套餐](https://mimo.mi.com/docs/zh-CN/tokenplan)。密钥不应写进任务指令。
3. 点“测试并连接”。测试只发送固定指令，开启视觉时附合成图片，可能消耗少量额度。密钥保留在本机服务进程中，换地址要重新输入。断开或结束服务可清除连接，单独关闭网页不会清除服务端密钥。
4. **浏览器**使用独立浏览器配置。可直接写“打开 https://example.org ，读取页面标题并告诉我”。起始网址优先，其次采用任务中的第一个完整网址。都没填时会打开本地练习页。点击“填入示例”，再点“开始执行”。需要继续时勾选“继续上次的浏览器窗口”。
5. **单窗口**适合已有应用。打开空白记事本，选择窗口，要求模型输入一句话再核对。确认系统提示后保持窗口在前台。文字模式依赖应用提供的可访问控件。无法识别时可选择支持图片的模型，再勾选截图。
6. **主屏**适合 Windows 跨窗口操作。确认后模型能看到整张主屏并跨应用点击。请先关闭敏感内容，允许后及时切到目标应用。不要授权涉及密码、转账、删除、发送或发布的任务。网页和文档可能诱导模型执行错误动作。
7. 在任务中写清完整要求。“完成条件”由本机核对，不会另行附加到模型请求。任务文字或画面里的相同内容仍可能发给模型。可选可见文字、输入框精确值、复选框状态，浏览器还支持匹配唯一列表项。只读模式允许模型回答，禁止它发送操作，打开网页时页面本身仍会运行。
8. 试试在练习页添加“买茶”，把完成条件选为列表项，填入“买茶”。出现一条匹配记录就会停止。继续同一个窗口，条件已经满足时无需调用模型。自动模式只核实简单的可见变化。主屏只有截图，执行后的结果需要人工核实。看到“待核实”时先检查实际结果，避免重复操作。
9. 同一网页表单一次可规划最多 6 个动作。控件在操作前被替换时，会保留已执行的部分，丢弃剩余动作，重新观察页面。每个任务最多恢复两次，不会连续重试。焦点丢失、用户停止或无法确认输入是否已发送时会停止。
10. 控制台可按 Esc 或点击停止，Windows 窗口及主屏任务还可按 F8。任务最长 5 分钟，默认 12 轮，最后一轮不能输入。本机回环模型执行任务时单次推理最多等待 120 秒，远端请求和连接测试最多等待 45 秒。停止不会撤销已执行的动作。本机只能核对观察到的界面，远端是否保存成功仍需自行确认。
