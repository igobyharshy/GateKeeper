"""Dashboard round 2, step 7 checks on the phone Dashboard (412 px, Android WebView mode, fake Supabase).

Usage: [GK_FX=worst] python3 r2checks.py OUTDIR [--dev=http://localhost:5173]
  targets   every touched control's hit area (probed with elementFromPoint, so ::before areas count): ≥ 44 px
  shift     where the controls sit on Day / Week / Month pages, past and current, and with a device picked:
            nothing may move or change size
  text130   text scaled to 130 % (every element's font size and line height × 1.3, as Android's font scale
            does in the WebView): what wraps or overflows in the header, the control row and the sheets
With --dev, also the dev pages' hero and app detail controls.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE

OUT = [a for a in sys.argv[1:] if not a.startswith("--")][0]
DEV = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--dev=")), None)
W = int(next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--width=")), 412))

HIT = """(sel) => [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' }).map(e => {
  const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2
  const hits = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)) }
  if (!hits(cx, cy)) return { sel, name: e.getAttribute('aria-label') || e.innerText.trim().slice(0, 30), w: 0, h: 0, covered: true }
  let l = cx, rr = cx, t = cy, b = cy
  while (l > 0 && hits(l - 1, cy)) l--; while (rr < innerWidth && hits(rr + 1, cy)) rr++
  while (t > 0 && hits(cx, t - 1)) t--; while (b < innerHeight && hits(cx, b + 1)) b++
  return { sel, name: e.getAttribute('aria-label') || e.innerText.trim().replace(/\\s+/g, ' ').slice(0, 30), w: Math.round(rr - l + 1), h: Math.round(b - t + 1) }
})"""
SCALE = """() => { const all = [...document.querySelectorAll('body *')]; const cs = all.map(e => getComputedStyle(e));
  const v = all.map((e, i) => [parseFloat(cs[i].fontSize), cs[i].lineHeight]);
  all.forEach((e, i) => { e.style.fontSize = (v[i][0] * 1.3) + 'px'; if (v[i][1].endsWith('px')) e.style.lineHeight = (parseFloat(v[i][1]) * 1.3) + 'px' }) }"""
OVER = """(sel) => [...document.querySelectorAll(sel)].flatMap(e => { const out = []; const r = e.getBoundingClientRect(); if (!r.width) return out
  if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis') out.push('overflows: ' + (e.className || e.tagName) + ' "' + e.innerText.trim().slice(0, 40) + '"')
  if (r.right > innerWidth + 0.5) out.push('past the screen edge: ' + (e.className || e.tagName) + ' "' + e.innerText.trim().slice(0, 40) + '"')
  return out })"""

def ctx_page(b, path, dark=False):
    st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(FX["settings"], appearance={"theme": "light", "accent": "purple"})]
    st["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": W, "height": 915}, timezone_id="Asia/Calcutta", has_touch=True)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("light"), "true", "true"))
    p = ctx.new_page(); p.goto(BASE + path + "?embed=android"); p.wait_for_timeout(1800)
    return ctx, p

TARGETS = ".span-btn, .dev-chip, .daynav .ibtn, .tb-actions .now-chip, .colour-by .chip, .zfit, .hero-other, .choice-row, .hv-cell, .hv-more, .hv-switch button, .hv-tile, .hv-devline, .cat-pill, .ad-steps button, .ad-bar, .ad-seg button, .ad-link, .ad-limit-row, .dialog-title .ibtn"
CONTROLS = [".topbar .tb-title", ".tb-actions .now-chip", ".span-btn", ".dev-chip", ".daynav", ".hero"]

def rect(p, sel):
    return p.evaluate("(s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }", sel)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    report = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        # Tap targets on the real pages, with the sheets open in turn.
        small = []
        for path, act in [("/", None), ("/day/2026-11-25", None), ("/week", None), ("/", "dev"), ("/", "span"), ("/", "custom")]:
            ctx, p = ctx_page(b, path)
            if act == "dev": p.locator(".dev-chip").click(); p.wait_for_timeout(500)
            if act in ("span", "custom"): p.locator(".span-btn").click(); p.wait_for_timeout(500)
            if act == "custom": p.get_by_text("Custom range", exact=True).click(); p.wait_for_timeout(500)
            for sel in TARGETS.split(", "):
                for r in p.evaluate(HIT, sel):
                    line = f"{path} {act or ''} {r['sel']} '{r['name']}': {r['w']}×{r['h']}{' (covered)' if r.get('covered') else ''}"
                    report.append("target " + line)
                    if not r.get("covered") and (r["w"] < 44 or r["h"] < 44): small.append(line)
            ctx.close()
        if DEV:
            for kind in ["hero/1", "hero/2", "hero/3", "hero-worst/1", "app/1", "app/2", "app/3"]:
                ctx = b.new_context(viewport={"width": W, "height": 915}, has_touch=True)
                ctx.route(re.compile(r"https://.*supabase\.co/.*"), lambda r: r.fulfill(status=200, content_type="application/json", body="null"))
                p = ctx.new_page(); p.goto(f"{DEV}/dev/{kind}"); p.wait_for_timeout(2200)
                if kind.startswith("app"):
                    # Scroll the sheet through so every part has been on screen once; probe each part on screen.
                    body = p.locator(".ad .dialog-body")
                    for y in range(0, 3000, 400):
                        body.evaluate(f"e => e.scrollTop = {y}"); p.wait_for_timeout(150)
                        for sel in TARGETS.split(", "):
                            for r in p.evaluate(HIT, sel):
                                if r.get("covered"): continue
                                line = f"/dev/{kind} {r['sel']} '{r['name']}': {r['w']}×{r['h']}"
                                if line not in report: report.append("target " + line)
                                if (r["w"] < 44 or r["h"] < 44) and line not in small: small.append(line)
                else:
                    for sel in TARGETS.split(", "):
                        for r in p.evaluate(HIT, sel):
                            if r.get("covered"): continue
                            line = f"/dev/{kind} {r['sel']} '{r['name']}': {r['w']}×{r['h']}"
                            report.append("target " + line)
                            if r["w"] < 44 or r["h"] < 44: small.append(line)
                ctx.close()
        # Layout shift: the same controls, in the same place, on every period.
        shift = {}
        pages = ["/", "/day/2026-11-29", "/day/2026-11-25", "/week", "/week/2026-11-16", "/month", "/month/2026-10", "/range/2026-11-21/2026-11-30"]
        for path in pages:
            ctx, p = ctx_page(b, path)
            shift[path] = {s: rect(p, s) for s in CONTROLS}
            ctx.close()
        ctx, p = ctx_page(b, "/")
        p.locator(".dev-chip").click(); p.wait_for_timeout(400); p.locator(".choice-row").nth(1).click(); p.wait_for_timeout(800)
        shift["/ (a device picked)"] = {s: rect(p, s) for s in CONTROLS}
        ctx.close()
        moved = []
        base = shift["/"]
        for path, rs in shift.items():
            for s in CONTROLS:
                if s in (".topbar .tb-title",):
                    a, c = base[s], rs[s]
                    if a and c and (a[0], a[1], a[3]) != (c[0], c[1], c[3]): moved.append(f"{path} {s} {a} -> {c}")
                    continue
                if s == ".hero": a, c = base[s], rs[s]; ok = a and c and a[:3] == c[:3]
                else: a, c = base[s], rs[s]; ok = a == c
                if not ok: moved.append(f"{path} {s} {a} -> {c}")
        # Text at 130 %.
        over = []
        for path, act in [("/", None), ("/day/2026-11-25", None), ("/week/2026-11-16", None), ("/", "dev"), ("/", "span")]:
            ctx, p = ctx_page(b, path)
            p.evaluate(SCALE); p.wait_for_timeout(300)
            if act == "dev": p.locator(".dev-chip").click(); p.wait_for_timeout(500); p.evaluate(SCALE); p.wait_for_timeout(200)
            if act == "span": p.locator(".span-btn").click(); p.wait_for_timeout(500); p.evaluate(SCALE); p.wait_for_timeout(200)
            for o in p.evaluate(OVER, ".topbar .tb-row, .tb-title, .now-chip, .dash-bar, .span-btn, .dev-chip, .choice-row, .choice-value, .hero-top, .hero-sub"):
                over.append(f"{path} {act or ''}: {o}")
            p.screenshot(path=f"{OUT}/text130_{path.strip('/').replace('/', '-') or 'today'}{'_' + act if act else ''}_{W}.png")
            ctx.close()
        b.close()
    with open(f"{OUT}/checks_{W}.txt", "w") as f:
        f.write("\n".join(report) + "\n\nTARGETS UNDER 44 PX:\n" + ("\n".join(small) or "none") + "\n\nLAYOUT SHIFT (controls that moved):\n" + ("\n".join(moved) or "none")
                + "\n\nPOSITIONS:\n" + "\n".join(f"{k}: {json.dumps(v)}" for k, v in shift.items()) + "\n\nTEXT 130%:\n" + ("\n".join(over) or "nothing overflows or wraps past the edge") + "\n")
    print("targets under 44:", len(small)); print("\n".join(small[:40]))
    print("moved:", len(moved)); print("\n".join(moved[:20]))
    print("text 130%:", len(over)); print("\n".join(over[:20]))
