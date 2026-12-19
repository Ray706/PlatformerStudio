#!/usr/bin/env python3
"""Browser regression harness (PR29.3).

Serves the workspace, loads the real app in headless Chromium at desktop and
390x844 phone viewports, and fails on:
  * uncaught page errors or console errors,
  * same-origin requests that return 4xx/5xx (missing local assets),
  * failing Overworld regression cases,
  * missing Stomper sheets in the loaded asset store,
  * horizontal page overflow on the phone viewport.

Usage (from the project root):

    uv run --no-project --with playwright python tests/browser/harness.py
    # first time only, to fetch the browser:
    uv run --no-project --with playwright python -m playwright install chromium

Exit code 0 means every check passed; the report is printed to stdout.
No package manager or build step is needed by the published app itself.
"""
import functools
import http.server
import json
import pathlib
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
VIEWPORTS = {
    "desktop": {"width": 1440, "height": 900},
    "phone-390x844": {"width": 390, "height": 844},
}
STOMPER_SHEETS = ["stomper-player", "stomper-enemies", "stomper-terrain", "stomper-world", "stomper-objects"]
# Errors from third-party CDNs (esm.sh, fonts) are environmental, not regressions.
IGNORED_CONSOLE = ("favicon", "Failed to load resource: net::ERR_", "esm.sh")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}"


def check_viewport(browser, base, name, size):
    failures, notes = [], []
    context = browser.new_context(viewport=size)
    page = context.new_page()
    origin = base

    def on_console(message):
        if message.type == "error" and not any(s in message.text for s in IGNORED_CONSOLE):
            failures.append(f"console error: {message.text[:200]}")

    page.on("console", on_console)
    page.on("pageerror", lambda error: failures.append(f"page error: {str(error)[:200]}"))

    def on_response(response):
        if response.url.startswith(origin) and response.status >= 400:
            failures.append(f"HTTP {response.status} for {response.url[len(origin):]}")

    page.on("response", on_response)

    page.goto(base + "/", wait_until="load", timeout=60000)
    page.wait_for_selector("body", timeout=60000)
    page.wait_for_timeout(1500)

    # Asset store: every Stomper sheet must be loaded into the editor state.
    assets = page.evaluate("""async () => {
        const { loadDefaultAssets } = await import('/utils/assets.js');
        await loadDefaultAssets();
        const { state } = await import('/editor/state.js');
        return (state.sprites || []).map(s => ({ id: s.id, tiles: (s.tiles || []).length, hasImage: !!s.img }));
    }""")
    loaded = {sprite["id"]: sprite for sprite in assets}
    for sheet in STOMPER_SHEETS:
        sprite = loaded.get(sheet)
        if not sprite:
            failures.append(f"Stomper sheet not loaded: {sheet}")
        elif sprite["tiles"] == 0:
            failures.append(f"Stomper sheet has no frames: {sheet}")
        elif not sprite["hasImage"]:
            failures.append(f"Stomper sheet image missing: {sheet}")
    notes.append(f"stomper sheets loaded: {sum(1 for s in STOMPER_SHEETS if s in loaded)}/{len(STOMPER_SHEETS)}")

    # Overworld regression suite, the same code the Diagnostics panel runs.
    regression = page.evaluate("""async () => {
        const { runOverworldRegressionSuite } = await import('/utils/overworld-regression.js');
        const r = runOverworldRegressionSuite();
        return { ok: r.ok, passed: r.passed, failed: r.failed,
                 failures: r.results.filter(x => !x.ok).map(x => x.name || JSON.stringify(x).slice(0, 160)) };
    }""")
    notes.append(f"overworld regression: {regression['passed']} passed, {regression['failed']} failed")
    for item in regression["failures"]:
        failures.append(f"overworld regression: {item}")

    if name.startswith("phone"):
        overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if overflow > 1:
            failures.append(f"horizontal overflow on phone viewport: {overflow}px")
        notes.append(f"phone horizontal overflow: {overflow}px")

    context.close()
    return {"viewport": name, "ok": not failures, "failures": failures, "notes": notes}


def main():
    server, base = serve()
    results = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            try:
                for name, size in VIEWPORTS.items():
                    results.append(check_viewport(browser, base, name, size))
            finally:
                browser.close()
    finally:
        server.shutdown()

    ok = all(r["ok"] for r in results)
    print(json.dumps({"ok": ok, "results": results}, indent=2))
    print("PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
