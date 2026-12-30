# Desktop adapters

The [agent console](AGENT.md) uses Playwright Core with Chrome, Chromium or Edge. If needed run `npx playwright-core install chromium` from the checkout. Browser execution does not need the native capture binding. Windows automatic Window and Desktop sessions require .NET Framework with Windows Forms, WPF UI Automation assemblies and a regular interactive desktop. Window mode captures the client area. Desktop mode uses the entire primary display. Other platforms retain the supervised display adapters below.

The offline demo needs Node.js 22 or newer. Native operation needs a graphical session and the optional node-screenshots package installed on that platform. Install dependencies on each computer. Do not copy node_modules across systems.

Use `node index.js doctor` to load the capture binding and run the platform helper self-test. It does not enumerate windows, read pixels, send actions or contact a provider. No issues means these preliminary checks passed. You still need a visible, unlocked, authorized desktop.

## Windows

Use a regular desktop account with .NET Framework 4.x and its C# compiler. No SDK or PowerShell execution policy change is required. The first native operation per process builds the included C# files in a fresh temporary directory. Local policy must permit compiling and running the helper. If an application blocks synthetic events, do not elevate DeskPilot to work around it.

The helper checks the foreground window and, for pointer input, the target window again after consent. It refuses to send events with modifiers or mouse buttons held. Unicode text uses SendInput, not the clipboard.

## macOS

Install Xcode Command Line Tools for clang. The first live operation per process compiles native/macos.m in a fresh temporary directory. Use System Settings to review Screen Recording and Accessibility permission for the app that launches DeskPilot. Restart the launching app after a permission change if required. The helper uses Core Graphics and converts primary display pixels to points. Try a low-risk click in an empty test window to check display scaling.

## Linux X11

Use a local X11 desktop with a window manager, /usr/bin/python3, Tk, XRandR and xdotool. On Ubuntu 24.04:

```sh
sudo apt-get install python3-tk xdotool x11-xserver-utils libxcb1 libxrandr2 libdbus-1-3 libpipewire-0.3-0t64 libegl1 libgbm1 libwayland-client0
```

Other Debian versions may name the PipeWire runtime libpipewire-0.3-0. Native Wayland and XWayland sessions are unsupported. X11 text delivery varies by keyboard layout, input method and target application. Do not rely on it for sensitive text. The adapter checks active-window identity and modifier state. It uses xdotool for input and passes text via stdin.

## Manual acceptance

1. Close private content. Open a scratch editor and use a disposable document.
2. Start in observe. Deny a capture and verify no image is returned. Approve one frame and check geometry. Start a preview and use Stop sharing.
3. Restart in control. Request a click inside the scratch editor. Review the location and approve locally. Type a short sample, verify the visible text and try Backspace.
4. Deny a second input and verify the text does not change. Confirm a changed target leads to cancellation or withhold approval.
5. Stop the service and discard the scratch document.

These tests must use a desktop you control. The automated Linux test creates an isolated Xvfb display for its own fixture. The hosted Windows test exercises image capture and input against its own temporary WinForms text box. The macOS test builds the helper and runs its self-check. CI alone cannot establish OS-level capture and input permissions on an individual machine.
