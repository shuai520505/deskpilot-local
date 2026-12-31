# Release goals

This project builds a supervised, model-independent desktop assistant. Each milestone should have executable acceptance tests and a usable entry point. Version numbers describe delivered interfaces, not parity with a commercial product.

| Version | Acceptance criteria                                                                                                                                                                                                         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | CLI, MCP stdio, interactive Windows permission and a simulated field.                                                                                                                                                       |
| 0.2     | One time-limited consent for continuous observation. Stream lossless keyframes, patches and unchanged notices. Reconstruct and compare pixels. Cancel and release capture on disconnect.                                    |
| 0.3     | A vision model sees the current screen, proposes one validated action at a time, re-observes, then reports completion or stops at a limit. Provide an offline example, a configurable endpoint and a mock integration test. |
| 0.4     | A local console shows frames and progress, supports keyboard, speech input and optional spoken responses. A visible stop control and Escape cancel pending work. No microphone on startup.                                  |
| 0.5     | Native confirmation and input for Windows, macOS and Linux X11. Test on all three CI runners and exercise real applications on a disposable virtual display.                                                                |
| 1.0     | Integrate the assistant, streaming, native tools and voice. Document and test installation, recovery, permissions, upgrade and developer APIs. Publish the verified source on GitHub with release notes.                    |

## 1.1

Use the default local agent console to configure a model and run a task in a dedicated browser or on Windows. A native grant can target one window or the primary desktop. See [automatic execution](AGENT.md) for limits.

## 1.2

Batch browser form edits, count model calls and stop when a local condition matches. Check observable evidence before reporting an edit as complete. Replan after a stale target without replaying an applied prefix. Exercise the same form one action at a time, in one batch and with a control replaced mid-batch using `npm run test:engine`.

## Boundaries

- Start the console idle. CLI and MCP default to the simulation.
- Automatic tasks have explicit target selection, cancellation and time and call limits. The older control mode keeps per-input approval.
- Keep the MCP server on stdio. The optional human interface listens on loopback only.
- A model cannot set its own provider, change access mode, launch a shell tool or extend its step budget.
- Exercise real input in disposable environments. Never report simulated checks as physical desktop tests.
