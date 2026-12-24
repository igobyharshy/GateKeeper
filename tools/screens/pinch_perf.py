"""Measure the timeline's pinch on a phone: frame times, React work, layout and style recalcs.

Usage: python3 pinch_perf.py [path] [--cpu=4] [--runs=3]
Opens the dashboard in Android app mode (412 px, touch), pinches in, then pinches OUT over 60 moves
(one per frame, like a finger), and reports per gesture: frames, mean and p95 frame time, frames over
16.7 ms and 33 ms, and Chrome's ScriptDuration / LayoutCount / RecalcStyleCount / LayoutDuration deltas.
CPU is throttled (default 4x) to stand in for a mid-range phone. Needs the preview server on :4173.
"""
import json, re, sys, statistics
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE

path = next((a for a in sys.argv[1:] if not a.startswith("--")), "/")
cpu = int(next((a.split("=")[1] for a in sys.argv if a.startswith("--cpu=")), 4))
runs = int(next((a.split("=")[1] for a in sys.argv if a.startswith("--runs=")), 3))

FRAMES = """() => { window.__f = []; let last = performance.now(); const f = (t) => { window.__f.push(t - last); last = t; if (window.__on) requestAnimationFrame(f) }; window.__on = true; requestAnimationFrame(f) }"""


def metrics(s):
    return {m["name"]: m["value"] for m in s.send("Performance.getMetrics")["metrics"]}


def gesture(page, s, d0, d1, moves=60, at=0.55, dy=0):
    box = page.locator(".tl2-lanes").first.bounding_box()
    cx, cy = box["x"] + box["width"] * at, box["y"] + box["height"] / 2
    def ev(t, d):
        pts = [] if t == "touchEnd" else [{"x": cx - d / 2, "y": cy, "id": 1}, {"x": cx + d / 2, "y": cy + dy * d / d0, "id": 2}]
        s.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": pts})
    ev("touchStart", d0)
    page.wait_for_timeout(50)
    m0 = metrics(s)
    page.evaluate(FRAMES)
    for i in range(1, moves + 1):
        ev("touchMove", d0 + (d1 - d0) * i / moves)
        page.evaluate("() => new Promise((r) => requestAnimationFrame(() => r()))")  # one move per frame, like a finger
    page.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))")
    ev("touchEnd", d1)
    page.wait_for_timeout(200)
    page.evaluate("() => { window.__on = false }")
    m1 = metrics(s)
    f = [x for x in page.evaluate("() => window.__f")[1:] if x > 0]
    view = page.evaluate("() => document.querySelector('.zthumb')?.getAttribute('aria-label')")
    return {
        "frames": len(f), "mean_ms": round(statistics.mean(f), 1), "p95_ms": round(sorted(f)[int(len(f) * 0.95) - 1], 1),
        "over16": sum(x > 20 for x in f), "over33": sum(x > 33.4 for x in f),
        "script_ms": round((m1["ScriptDuration"] - m0["ScriptDuration"]) * 1000), "layout_ms": round((m1["LayoutDuration"] - m0["LayoutDuration"]) * 1000),
        "style_ms": round((m1["RecalcStyleDuration"] - m0["RecalcStyleDuration"]) * 1000),
        "layouts": int(m1["LayoutCount"] - m0["LayoutCount"]), "styles": int(m1["RecalcStyleCount"] - m0["RecalcStyleCount"]),
        "nodes": int(m1["Nodes"]), "view": view,
    }


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    out = []
    for r in range(runs):
        st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
        st["settings"] = [dict(FX["settings"], appearance={"theme": "light", "accent": "purple"})]
        st["usage_events"] = FX["events"]
        ctx = b.new_context(viewport={"width": 412, "height": 915}, timezone_id="Asia/Calcutta", device_scale_factor=2, has_touch=True, is_mobile=True)
        ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
        ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("light"), "true", json.dumps("00000000-0000-0000-0000-00000000000f"), "false", "false", "true"))
        page = ctx.new_page()
        page.goto(BASE + path + ("&" if "?" in path else "?") + "embed=android")
        page.wait_for_timeout(2000)
        page.locator(".tl2").first.scroll_into_view_if_needed()
        s = ctx.new_cdp_session(page)
        s.send("Performance.enable")
        s.send("Emulation.setCPUThrottlingRate", {"rate": cpu})
        zin = gesture(page, s, 40, 300, at=0.5)
        zout = gesture(page, s, 300, 30, at=0.5)
        gesture(page, s, 40, 300, at=0.5)
        # Zooming out the way a hand does it: fingers start wide, the second one a little below the lanes.
        wide = gesture(page, s, 300, 30, at=0.5, dy=70)
        out.append((zin, zout, wide))
        for n, g in (("IN", zin), ("OUT", zout), ("OUT, 2nd finger off the lanes", wide)): print(f"run {r + 1}  pinch {n}: {g}")
        ctx.close()
    b.close()
    for name, k in (("IN", 0), ("OUT", 1), ("OUT 2nd finger off the lanes", 2)):
        rows = [x[k] for x in out]
        print(f"median pinch {name}: mean {statistics.median(r['mean_ms'] for r in rows)} ms/frame, p95 {statistics.median(r['p95_ms'] for r in rows)} ms, "
              f"dropped (>20ms) {statistics.median(r["over16"] for r in rows)}/{rows[0]['frames']}, script {statistics.median(r['script_ms'] for r in rows)} ms, "
              f"layout {statistics.median(r['layout_ms'] for r in rows)} ms ({statistics.median(r['layouts'] for r in rows)}x), style {statistics.median(r['style_ms'] for r in rows)} ms, ends at: {rows[0]['view']}")
