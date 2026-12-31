# Desktop safety and reporting

DeskPilot runs locally with the access of the account that launched it. The operating system, provider, browser profile and MCP host are part of the trust boundary. Use a test account or disposable VM for new integrations. Do not run with administrator privileges.

## Before a task

1. Try a disposable target first. Choose observe when no input is required.
2. Close private apps and silence sensitive notifications. Desktop mode and primary-display commands capture your full primary display. A window can be on a different monitor from its keyboard focus.
3. Check the model destination. A provider can see the task, screenshots and action history. A local endpoint may forward them elsewhere. Check its retention and billing settings.
4. Review every request. Webpages, images, documents and model responses may contain misleading instructions. The assistant can make mistakes even when the instructions are benign.
5. Decline requests to enter secrets, use a terminal, approve unexpected dialogs, send messages, delete data or make payments. Take over high-impact steps yourself.

## Controls

- The default UI waits for a connection and a task. CLI operations and MCP still default to demo. The MCP transport uses stdio.
- The agent console can send a test request and replace its provider. It binds each API key to the specific URL selected by the user. The key remains in server memory until disconnection, replacement or shutdown. Changing providers invalidates stale task configurations. Browser extensions, local software and the selected provider may be able to see information you enter. Never use a key from another product without permission.
- Choosing Run grants browser control for the current task. It can submit forms, navigate and change remote data. Use a separate test account. The temporary profile and URL filters are not a network sandbox. The first URL in your task can be opened automatically when no start page is specified. Do not paste untrusted instructions into the task field.
- Window and Desktop sessions on Windows require a native confirmation for the task. Window limits input to one foreground window. Desktop allows cross-window actions and shares full primary-screen images. Both have a visible stop control, F8 interruption, a model-call budget and a five-minute limit. They can perform multiple actions without further prompts. Never rely on prompts to prevent an unwanted action.
- Text mode sends visible text and controls, including some field values. It still captures images for the local preview. Vision mode also transmits images. Desktop always needs vision. Automatic protection of sensitive content is incomplete. Prompt instructions and stale-element checks do not guarantee that an action is appropriate.
- The optional console listens on IPv4 loopback. It checks the expected host, origin and session token for commands. Treat the private link as a credential. Do not forward the port.
- In observe and control modes, a live capture needs local confirmation. A stream has a fixed duration and frame cap. Each control input needs a separate approval. Closing the share indicator or using Stop interrupts pending work. Completed actions are not undone.
- The helper receives its request through stdin. CLI arguments, command history, host logs, browser speech services and model responses can still contain sensitive text. The console keeps session state in memory. A CLI screenshot writes a new file only when explicitly requested.
- Focus and visual checks reduce mistakes. They cannot prevent all races, screen changes, pointer interception or unwanted actions. A successful send is not evidence of application success.
- A browser plan can dispatch up to six actions before the next observation. A local finish condition can stop a run immediately, including when the condition already holds. Page content can misrepresent the outcome. Verify important results independently before repeating an action. Read-only mode blocks model input but still loads the requested page and shares the observation with the selected provider.
- Native helpers are built from local sources on Windows and macOS. Audit the checkout before running it. Use the lockfile when installing from source.

## Reporting

Report reproducible, non-sensitive defects in [GitHub Issues](https://github.com/shuai520505/deskpilot-local/issues). Include the version, platform, access mode and minimal reproduction in demo if possible. For security issues use the repository's private reporting option when available or contact the maintainer privately. Never post tokens, private URLs, production screenshots, logs with personal information or live credentials. The latest stable release is the recommended starting point.
