# Desktop safety and reporting

DeskPilot runs locally with the access of the account that launched it. The operating system, provider, browser profile and MCP host are part of the trust boundary. Use a test account or disposable VM for new integrations. Do not run with administrator privileges.

## Before a task

1. Try the offline demo first. Choose observe when no input is required.
2. Close private apps and silence sensitive notifications. The full primary display is captured. A window can be on a different monitor from its keyboard focus.
3. Check the model destination. A provider can see the task, screenshots and action history. A local endpoint may forward them elsewhere. Check its retention and billing settings.
4. Review every request. Webpages, images, documents and model responses may contain misleading instructions. The assistant can make mistakes even when the instructions are benign.
5. Decline requests to enter secrets, use a terminal, approve unexpected dialogs, send messages, delete data or make payments. Take over high-impact steps yourself.

## Controls

- Only the operator selects the mode and provider. The default is an in-memory simulation. The MCP transport uses stdio.
- The optional console listens on IPv4 loopback. It checks the expected host, origin and session token for commands. Treat the private link as a credential. Do not forward the port.
- A live capture needs local confirmation. A stream has a fixed duration and frame cap. Each live input needs a separate approval. Closing the share indicator or using Stop interrupts pending work. Completed actions are not undone.
- The helper receives its request through stdin. CLI arguments, command history, host logs, browser speech services and model responses can still contain sensitive text. The console keeps session state in memory. A CLI screenshot writes a new file only when explicitly requested.
- Focus and visual checks reduce mistakes. They cannot prevent all races, screen changes, pointer interception or unwanted actions. A successful send is not evidence of application success.
- Native helpers are built from local sources on Windows and macOS. Audit the checkout before running it. Use the lockfile when installing from source.

## Reporting

Report reproducible, non-sensitive defects in [GitHub Issues](https://github.com/shuai520505/deskpilot-local/issues). Include the version, platform, access mode and minimal reproduction in demo if possible. For security issues use the repository's private reporting option when available or contact the maintainer privately. Never post tokens, private URLs, production screenshots, logs with personal information or live credentials. The latest stable release is the recommended starting point.
