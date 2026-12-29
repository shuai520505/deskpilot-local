"""DeskPilot's local X11 consent window and bounded input adapter."""
import base64
import ctypes as c
import importlib.util
import json
import os
import re
import signal
import subprocess
import sys
import time

KEYS = {
    "Enter": "Return", "Tab": "Tab", "Escape": "Escape", "Space": "space",
    "Backspace": "BackSpace", "Delete": "Delete", "Left": "Left", "Right": "Right",
    "Up": "Up", "Down": "Down", "Home": "Home", "End": "End",
    "PageUp": "Prior", "PageDown": "Next",
}
XDO = "/usr/bin/xdotool"
XRANDR = "/usr/bin/xrandr"


def reply(**values):
    print(json.dumps(values), flush=True)


def terminal_error(message):
    reply(error=message)
    raise SystemExit(1)


def run(*args, data=None):
    # In particular, arbitrary text never becomes a command or an option.
    with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL) as proc:
        try:
            output = proc.communicate(data, timeout=7)[0]
        except BaseException:
            proc.kill()
            proc.wait()
            raise
        if proc.returncode:
            raise RuntimeError("X11 tool failed")
        return output.decode("utf-8").strip()


def primary():
    rows = run(XRANDR, "--listactivemonitors").splitlines()[1:]
    selected = rows if len(rows) == 1 else [row for row in rows if "*" in row]
    if len(selected) != 1:
        terminal_error("Select a primary monitor before using DeskPilot")
    match = re.search(r"(\d+)(?:/\d+)?x(\d+)(?:/\d+)?([+-]\d+)([+-]\d+)", selected[0])
    if not match:
        terminal_error("Could not determine primary display geometry")
    return tuple(map(int, match.groups()))


def check_keys():
    x = c.CDLL("libX11.so.6")
    x.XOpenDisplay.restype = c.c_void_p
    x.XKeysymToKeycode.restype = c.c_ubyte
    display = c.c_void_p(x.XOpenDisplay(None))
    if not display:
        terminal_error("X11 display is unavailable")
    try:
        bitmap = (c.c_ubyte * 32)()
        x.XQueryKeymap(display, bitmap)
        for keysym in (0xffe1, 0xffe2, 0xffe3, 0xffe4, 0xffe9, 0xffea, 0xffeb, 0xffec, 0xfe03):
            code = x.XKeysymToKeycode(display, keysym)
            if code and bitmap[code // 8] & (1 << (code % 8)):
                terminal_error("Release modifier keys")
    finally:
        x.XCloseDisplay(display)


def authorize(message):
    import tkinter as tk
    root = tk.Tk()
    root.title("DeskPilot | Allow once?")
    root.resizable(False, False)
    root.attributes("-topmost", True)
    tk.Label(root, text="DeskPilot", font=("Sans", 14, "bold")).pack(pady=(18, 4))
    tk.Label(root, text=message, padx=24, pady=12, wraplength=460,
             justify="left").pack()
    buttons = tk.Frame(root)
    buttons.pack(pady=(6, 18))
    granted = False

    def approve(*_):
        nonlocal granted
        granted = True
        root.destroy()

    deny = tk.Button(buttons, text="Deny", width=12, command=root.destroy)
    deny.pack(side="left", padx=8)
    tk.Button(buttons, text="Allow once", width=12, command=approve).pack(side="left", padx=8)
    root.bind("<Escape>", lambda _: root.destroy())
    root.bind("<Return>", lambda _: root.focus_get().invoke() if isinstance(root.focus_get(), tk.Button) else root.destroy())
    root.update_idletasks()
    px = max(0, (root.winfo_screenwidth() - root.winfo_width()) // 2)
    py = max(0, (root.winfo_screenheight() - root.winfo_height()) // 2)
    root.geometry(f"+{px}+{py}")
    deny.focus_set()
    root.after(60000, root.destroy)
    root.mainloop()
    if not granted:
        terminal_error("Denied")


def share(req):
    seconds, frames = req["seconds"], req["frames"]
    if not (1 <= seconds <= 60 and 1 <= frames <= 1200):
        terminal_error("Invalid sharing limit")
    authorize(f"Share your entire primary screen with {req['destination']}?\n"
              f"Limit: {frames} frame(s), {seconds} seconds. Close private windows first.")
    if frames == 1:
        reply(sharing=True)
        time.sleep(seconds)
        return
    import tkinter as tk
    bar = tk.Tk()
    bar.title("DeskPilot | Sharing")
    bar.overrideredirect(True)
    bar.attributes("-topmost", True)
    _, _, x, y = primary()
    bar.geometry(f"+{x+10}+{y+10}")
    tk.Button(bar, text="DeskPilot  |  Stop sharing", bg="#9b2e17", fg="white",
              command=bar.destroy, padx=20, pady=10).pack()
    bar.update()
    bar.after(1000 * seconds, bar.destroy)
    reply(sharing=True)
    bar.mainloop()


def send(req):
    action = req["action"]
    geometry = primary()
    width, height, ox, oy = geometry
    focus = run(XDO, "getactivewindow")
    pointer = action in ("move", "click", "scroll")
    if pointer:
        x, y = req["x"], req["y"]
        if not (0 <= x < width and 0 <= y < height):
            terminal_error("Outside screen")
        prompt = f"Move to ({x}, {y})?"
        if action == "click":
            button = {"left": "1", "right": "3"}[req["button"]]
            count = req["count"]
            if count not in (1, 2):
                terminal_error("Invalid click count")
            prompt = f"{req['button']} click x{count} at ({x}, {y})?"
        elif action == "scroll":
            amount = req["amount"]
            if not 1 <= abs(amount) <= 10:
                terminal_error("Invalid wheel amount")
            prompt = f"Scroll {'down' if amount > 0 else 'up'} by {abs(amount)} at ({x}, {y})?"
    elif action == "press":
        key = KEYS[req["key"]]
        prompt = f"Press {key} in the focused window?"
    elif action == "type_text":
        text = req["text"]
        if not 1 <= len(text) <= 500:
            terminal_error("Invalid text length")
        prompt = "Insert this text in the focused window?\n\n" + text
    else:
        terminal_error("Unsupported operation")
    authorize(prompt)
    time.sleep(0.25)
    if run(XDO, "getactivewindow") != focus or primary() != geometry:
        terminal_error("Window changed. Focus the target and retry.")
    check_keys()
    if pointer:
        run(XDO, "mousemove", str(ox+x), str(oy+y))
        if action == "click":
            run(XDO, "click", "--repeat", str(count), "--delay", "90", button)
        elif action == "scroll":
            run(XDO, "click", "--repeat", str(abs(amount)), "--delay", "30",
                "5" if amount > 0 else "4")
    elif action == "press":
        run(XDO, "key", key)
    else:
        run(XDO, "type", "--delay", "2", "--file", "-", data=text.encode("utf-8"))
    reply(sent=True, width=width, height=height)


def main():
    tk = importlib.util.find_spec("tkinter") is not None
    tools = all(os.access(p, os.X_OK) for p in (XDO, XRANDR))
    x11 = bool(os.getenv("DISPLAY")) and not (os.getenv("WAYLAND_DISPLAY") or
          os.getenv("XDG_SESSION_TYPE", "").lower() == "wayland")
    if sys.argv[1:] == ["--check"]:
        reply(platform="linux", tkinter=tk, tools=tools, x11=x11)
        return
    if not x11:
        terminal_error("A local X11 session is required. Wayland is unsupported.")
    if not tk or not tools:
        terminal_error("Install python3-tk, xdotool and x11-xserver-utils")
    req = json.loads(base64.b64decode(sys.stdin.readline(), validate=False))
    if req["action"] == "capture":
        share(req)
    else:
        send(req)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
    try:
        main()
    except Exception:
        terminal_error("X11 operation failed. Check permissions and display dependencies.")
