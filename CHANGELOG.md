# Changelog

## 1.1.0

- Open a model connection form from `npm start`. Test an API key, use an OpenAI-compatible, Responses or Anthropic endpoint, and clear the connection without editing a file. The original offline lesson remains available with `node index.js ui demo`.
- Run tasks in a fresh Chrome, Edge or Chromium profile. A text model can read controls, fill multiple fields, click, press keys and check changes. Continue in the same window when requested. Vision support is optional.
- Control one selected Windows window or the full primary display with one explicit, time-limited permission per task. Display a stop bar and support F8 interruption. Primary-display automation requires image input.
- Show action history, model timings and frame previews. Reject stale targets and invalid batches before sending input. Reserve a verification call and guard against repeated form entry.
- Check required fields on standard web forms before clicking submit. Catch attempts to replay the same submission or click a Windows editor that already contains the text just entered.
- Add a Windows source launcher and browser, model, cancellation and Windows fixture tests. Upgrade a checkout with `npm ci` before starting. MCP, SDK and previous display modes keep their existing defaults.

## 1.0.0

- Run a task and a live preview from a single bounded observation grant. Intermediate frames stay local. Each model decision uses a new screenshot.
- Pause observation while an input awaits confirmation. Highlight proposed coordinates and stop when the sampled target changes materially during planning.
- Cancel pending tasks from the console, local sharing bar or voice session. Ignore late results from custom providers.
- Ship the ESM API, TypeScript declarations, PNG patch decoder, MCP example, dependency diagnostics and installable GitHub package.
- Verify a clean package installation, a Windows text box, an isolated X11 desktop and browser workflows with synthetic speech results. macOS checks include compilation, Unicode event creation and point conversion.
- Publish English and Chinese setup guides, a frame protocol and permission guidance.

### Upgrading from 0.x

Run `npm ci` again after updating the checkout. A previous CLI or MCP configuration pointing at index.js still works. Access defaults to demo. Restart the MCP client to refresh its tool list. Live capture needs the optional platform binding. Windows uses a compiled .NET Framework helper, replacing the earlier PowerShell script. Recheck local requirements with `node index.js doctor`.

## 0.5.0

Added Windows, macOS and Linux X11 helpers with per-action consent. Expanded the pointer tools, wheel and editing keys.

## 0.4.0

Added a bilingual local browser console with a simulated desktop, voice commands, progress and interruption.

## 0.3.0

Added the bounded vision task loop, offline lesson, and configurable Chat Completions, Responses and Anthropic Messages adapters.

## 0.2.0

Added time-limited streams, full frames, incremental PNG patches and MCP watch.

## 0.1.0

Initial simulated field, CLI, Windows helper and stdio MCP server.
