# Contributing

Use Node.js 22 or newer and install from the lockfile with `npm ci`. Keep unrelated edits out of the change. New desktop operations should include a strict input schema, model instructions, mode checks, appropriate approval text, tests and integration documentation.

## Local checks

| Command                | Purpose                                                                           |
| ---------------------- | --------------------------------------------------------------------------------- |
| npm run format         | Format supported source and documentation files                                   |
| npm run check          | Check formatting                                                                  |
| npm run typecheck      | Compile the public SDK usage sample and its invalid-input checks                  |
| npm test               | Run the Node tests, simulated task flows, provider fixtures and native self-check |
| npm run test:package   | Pack, install and run the package outside the checkout                            |
| npm run test:agent     | Test the agent console against an authenticated local model fixture in Chromium   |
| npm run test:engine    | Compare single steps, batching and stale element recovery in a real browser       |
| npm run example:mcp    | Connect an independent MCP client to the offline demo                             |
| npm run example:stream | Reconstruct a blinking cursor from incremental frames                             |

For the browser flow, install Playwright in an isolated Python environment and run `python tools/ui_smoke.py --channel chrome` with Chrome installed. Alternatively install Playwright Chromium and omit the channel. The script removes model variables from the child process and injects a speech fixture. No microphone access is needed. To capture demo screenshots, append `--screenshots .local/screens`.

The agent test needs Chrome, Edge or a Playwright browser installed with `npx playwright-core install chromium`. It follows a browser task through a second run, cancellation and disconnect. The fixture is deterministic and does not call any external model. To save screenshots of the console with dummy data, run `node tools/agent-smoke.js --screens`.

The engine test uses a synthetic form and deterministic plans. It checks six, one and two planning calls respectively, with exactly five edits and one submit event each time. Durations exclude browser launch and depend on the machine. These counts do not predict the speed or accuracy of an external model.

## Platform checks

- Follow [platform setup](docs/PLATFORMS.md) for the native helper. A passing build does not grant screen access.
- Linux uses `/usr/bin/python3 tools/x11_smoke.py` with Xvfb, xauth, Openbox and the X11 dependencies. The script starts a temporary virtual display and controls a scratch Tk application inside it.
- The Windows input fixture is restricted to GitHub-hosted Windows runners. It checks the foreground test window before sending pointer or keyboard events. Manual testing should use a disposable desktop.
- For a real model check, open **Actions → Tests → Run workflow** and enable `local_model`. The Windows job downloads about 620 MB of pinned, hash-checked llama.cpp and Qwen3.5-0.8B files under `.local` on the temporary runner. It starts an authenticated loopback endpoint, checks that the model clicked and typed in the Windows fixture, then asks it in Chinese to add one item to the practice page in a separate browser. The test reads the actual text and list contents. No cloud API key is needed. Regular pushes skip this download.
- macOS builds the Objective-C helper and verifies Unicode event construction and Retina coordinate conversion without posting events. Verify permissions manually on hardware.

Do not commit screenshots of real desktops, private console links, environment files or credentials. Follow [SECURITY.md](SECURITY.md) for reporting sensitive problems.
