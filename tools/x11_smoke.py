"""Test the real X11 adapter only on a new private virtual display."""
import json
import os
from pathlib import Path
import struct
import subprocess as sp
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]


def fixture():
    import tkinter as tk
    root = tk.Tk()
    root.title("DeskPilot fixture")
    root.geometry("600x300+80+80")
    box = tk.Entry(root)
    box.place(x=20, y=20, width=540, height=220)
    root.update()
    box.focus_set()
    def save(*_):
        Path("state").write_text(box.get(), encoding="utf-8")
    box.bind("<KeyRelease>", save)
    root.mainloop()


def wait_for(get, seconds=12):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        found = get()
        if found:
            return found
        time.sleep(0.08)
    raise TimeoutError("Timed out waiting for the virtual desktop")


def check():
    # The parent launches this probe via xvfb-run, which allocates the Xauthority
    # file and runs the probe in a temporary working directory.
    if not os.environ.get("DISPLAY", "").startswith(":") or "xvfb-run" not in os.environ.get("XAUTHORITY", ""):
        raise SystemExit("Private Xvfb display required")

    def xdo(*args):
        return sp.run(["xdotool", *args], capture_output=True, text=True, timeout=5).stdout.strip()

    def find(name):
        return xdo("search", "--onlyvisible", "--name", name)

    def cli(*args, allow=True):
        proc = sp.Popen(["node", str(ROOT / "index.js"), *args], text=True,
                        stdout=sp.PIPE, stderr=sp.PIPE)
        try:
            def prompt():
                if proc.poll() is not None:
                    raise AssertionError("Helper exited early: " + proc.stderr.read())
                return find("^DeskPilot .*Allow once")
            window = wait_for(prompt)
            xdo("windowactivate", "--sync", window)
            time.sleep(0.2)
            if allow:
                xdo("key", "Tab")
            xdo("key", "Return")
            out, err = proc.communicate(timeout=15)
            if allow:
                assert proc.returncode == 0, (args, err)
                return [json.loads(row) for row in out.splitlines()]
            assert proc.returncode != 0 and "Denied" in err, (args, err)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()

    wm = sp.Popen(["openbox"], stdout=sp.DEVNULL, stderr=sp.DEVNULL)
    window = None
    try:
        time.sleep(0.7)
        window = sp.Popen([sys.executable, str(Path(__file__).resolve()), "fixture"])
        target = wait_for(lambda: find("^DeskPilot fixture$"))
        xdo("windowactivate", "--sync", target)
        cli("run", "control", "type_text", '{"text":"not allowed"}', allow=False)
        assert not Path("state").exists() or not Path("state").read_text()
        shot = cli("run", "observe", "screenshot")[0]
        assert (shot["width"], shot["height"]) == (1024, 768)
        header = Path("frame.png").read_bytes()[:24]
        assert header[:4] == b"\x89PNG" and struct.unpack(">II", header[16:]) == (1024, 768)
        print("Permission denial and native screenshot passed", flush=True)
        for action, data in [
            ("move", {"x":225, "y":200}),
            ("click", {"x":225, "y":200}),
            ("type_text", {"text":"DeskPilot42"}),
            ("press", {"key":"Backspace"}),
        ]:
            assert cli("run", "control", action, json.dumps(data))[0]["sent"]
        wait_for(lambda: Path("state").exists() and Path("state").read_text() == "DeskPilot4")
        assert cli("run", "control", "type_text", json.dumps({"text":"你好"}))[0]["sent"]
        wait_for(lambda: Path("state").read_text() == "DeskPilot4你好")
        print("Native pointer, keyboard and application state verified", flush=True)
        assert cli("run","control","scroll",'{"x":225,"y":200,"amount":1}')[0]["sent"]
        frames = cli("frames","observe",'{"frames":3,"fps":3}')
        assert len(frames)==3 and frames[0]["kind"]=="full"
        assert frames[1]["seq"]==1 and frames[2]["seq"]==2
        print("Native scrolling and continuous capture passed", flush=True)
    finally:
        for proc in (window, wm):
            if proc:
                proc.terminate()
                proc.wait(timeout=5)


if __name__ == "__main__":
    if sys.argv[1:] == ["fixture"]:
        fixture()
    elif sys.argv[1:] == ["probe"]:
        check()
    else:
        env = {k:v for k,v in os.environ.items() if k not in
               ("WAYLAND_DISPLAY","DISPLAY","XAUTHORITY","XDG_SESSION_TYPE")}
        env.update(XDG_SESSION_TYPE="x11", LANG="C.UTF-8")
        with tempfile.TemporaryDirectory() as work:
            sp.run(["xvfb-run","-a","-s","-screen 0 1024x768x24 -nolisten tcp",
                    sys.executable, str(Path(__file__).resolve()), "probe"],
                   cwd=work, env=env, check=True, timeout=120)
