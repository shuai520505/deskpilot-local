"""Exercise the demo console in a clean Chromium profile. No microphone or live desktop."""
import argparse
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--channel", help="Use an installed Chromium channel such as chrome")
parser.add_argument("--screenshots", type=Path)
args = parser.parse_args()

env = {key: value for key, value in os.environ.items() if not key.startswith("DESKPILOT_")}
app = subprocess.Popen(
    ["node", "index.js", "ui", "demo"], cwd=ROOT, env=env, stdout=subprocess.PIPE,
    text=True, encoding="utf-8", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
)
try:
    lines = [app.stdout.readline().strip() for _ in range(3)]
    url = lines[-1]
    if not url.startswith("http://127.0.0.1:"):
        raise RuntimeError("No loopback console URL")
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel=args.channel)
        try:
            page = browser.new_page(viewport={"width": 1440, "height": 940}, locale="zh-CN")
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type=="error" else None)
            page.add_init_script("""
              window.SpeechRecognition = class {
                start(){window.fixtureListener=this}
                abort(){window.fixtureListener=null}
              }
              window.say = text => {
                const r=[{transcript:text}]; r.isFinal=true;
                window.fixtureListener.onresult({resultIndex:0,results:[r]})
              }
            """)
            page.goto(url, wait_until="networkidle")
            expect(page.locator("#connection")).to_have_text("本机已连接")
            expect(page.locator("#cover")).to_be_hidden()
            assert "#" not in page.url
            def shot(name):
                if args.screenshots:
                    args.screenshots.mkdir(exist_ok=True, parents=True)
                    page.screenshot(path=str(args.screenshots / (name + ".png")), full_page=True)

            shot("console-zh")
            page.locator("#examples button").first.click()
            expect(page.locator("#result")).to_have_text("已输入并核对文字")
            expect(page.locator("#value")).to_have_text("你好，DeskPilot")
            expect(page.locator("#counter")).to_have_text("3 / 8")
            expect(page.locator("#run")).to_be_enabled()
            page.mouse.move(0, 0)
            shot("console-zh-result")
            page.locator("#realtime").uncheck()
            page.locator("#language").click()
            expect(page.locator("#mode")).to_have_text("Demo")
            page.locator("#reset").click()
            expect(page.locator("#value")).to_have_text("Empty")
            page.locator("#task").fill("Type Hello")
            page.locator("#task").press("Enter")
            expect(page.locator("#value")).to_have_text("Hello")
            expect(page.locator("#result")).to_have_text("Text entered and verified")
            expect(page.locator("#run")).to_be_enabled()
            page.mouse.move(0, 0)
            shot("console-en")
            page.locator("#watch").click()
            expect(page.locator("#capture-state")).to_contain_text("Watching")
            page.keyboard.press("Escape")
            expect(page.locator("#result")).to_have_text("Stopped")
            expect(page.locator("#run")).to_be_enabled()
            page.locator("#dictate").click()
            expect(page.locator("#dialog")).to_be_visible()
            page.locator("#agree").click()
            page.evaluate("say('Type Voice')")
            expect(page.locator("#task")).to_have_value("Type Voice")
            expect(page.locator("#value")).to_have_text("Hello")
            page.locator("#dictate").click()
            page.locator("#auto").check()
            page.locator("#agree").click()
            page.evaluate("say('Type Voice')")
            expect(page.locator("#value")).to_have_text("HelloVoice")
            page.evaluate("say('stop')")
            expect(page.locator("#stop")).to_be_disabled()
            page.locator("#reset").click()
            expect(page.locator("#value")).to_have_text("Empty")
            for width in [320, 375, 412, 768, 820, 900, 1024, 1280, 1920]:
                page.set_viewport_size({"width":width,"height":800})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
                if width in [375,900,1280]:
                    shot("console-"+str(width))
            page.reload(wait_until="networkidle")
            expect(page.locator("#mode")).to_have_text("Demo")
            if errors:
                raise AssertionError(errors)
            print("Browser smoke passed: tasks, stop, voice fixture, language, refresh, nine widths")
        finally:
            browser.close()
finally:
    app.terminate()
    app.wait(timeout=10)
