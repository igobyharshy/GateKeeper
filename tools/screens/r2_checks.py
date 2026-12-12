"""Dashboard round 2: measured checks on the phone Dashboard and the variation pages.

Usage: python3 r2_checks.py   (needs `vite preview --port 4173` and a preview build on BASE_DEV, default :4174)
  targets  every touched control: a 44 px circle round its centre must land on it (or its own hit area) all the way round
  shift    the controls' boxes while stepping days, weeks and months, with the Today chip and a device picked: none may move
  names    the accessible name of every new or changed control
"""
import json, os, re, sys
sys_argv = sys.argv
sys.argv = [sys.argv[0], "/tmp/r2-checks"]
from playwright.sync_api import sync_playwright
from shoot import handle, INIT, SESSION, NOW_MS
sys.argv = sys_argv

HERE = os.path.dirname(__file__)
FIX = {"normal": json.load(open(os.path.join(HERE, "fixture.json"))), "worst": json.load(open(os.path.join(HERE, "fixture_worst.json")))}
BASE = os.environ.get("BASE", "http://localhost:4173")
BASE_DEV = os.environ.get("BASE_DEV", "http://localhost:4174")
fails = 0

HIT = """([sel, size]) => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => {
  e.scrollIntoView({ block: 'center', behavior: 'instant' })
  const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, h = size / 2 - 0.5
  // A 44 px circle round the centre must land on it (Chrome's hit test follows rounded corners, so a square's corners would miss any round button).
  const ok = [0, 45, 90, 135, 180, 225, 270, 315].every((a) => { const t = document.elementFromPoint(cx + h * Math.cos(a * Math.PI / 180), cy + h * Math.sin(a * Math.PI / 180)); return t && (t === e || e.contains(t)) })
  return { sel, name: (e.getAttribute('aria-label') || e.innerText || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), ok }
})"""


def page_for(b, url, fx="normal", width=360, dark=False):
    F = FIX[fx]
    st = {k: F[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(F["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = F["events"]
    st["usage_rows"] = F["usage_rows"]
    ctx = b.new_context(viewport={"width": width, "height": 915}, timezone_id="Asia/Calcutta", has_touch=True)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true", "true"))
    p = ctx.new_page()
    p.goto(url + ("&" if "?" in url else "?") + "embed=android")
    p.wait_for_timeout(1800)
    return ctx, p


def targets(p, sels, where):
    global fails
    for sel in sels:
        for r in p.evaluate(HIT, [sel, 44]):
            if not r["ok"]: fails += 1
            print(f"  {'ok ' if r['ok'] else 'LOW'} {where:12} {sel:34} {r['w']:>3}x{r['h']:<3} {r['name']}")


def scroll(p, sel):
    p.locator(sel).first.scroll_into_view_if_needed()
    p.wait_for_timeout(300)


def run():
    global fails
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        print("TARGETS (a 44 px circle round the centre)")
        for w in (360, 412):
            ctx, p = page_for(b, BASE + "/day/2026-11-26", "worst", w)
            targets(p, [".now-chip", ".span-btn", ".dev-btn", ".daynav .ibtn", ".colour-by .chip"], f"header {w}")
            scroll(p, ".tl2"); targets(p, [".zfit"], f"zoom {w}")
            p.locator(".dev-btn").click(); p.wait_for_timeout(500); targets(p, [".pick-row"], f"devices {w}")
            p.keyboard.press("Escape"); p.wait_for_timeout(400)
            p.locator(".span-btn").click(); p.wait_for_timeout(500); targets(p, [".pick-row"], f"period {w}")
            p.locator(".pick-row").nth(3).click(); p.wait_for_timeout(500); targets(p, [".dialog-title .ibtn", ".dialog .chip", ".dialog .btn"], f"range {w}")
            ctx.close()
            ctx, p = page_for(b, BASE + "/week", "normal", w)
            targets(p, [".hero-swap", ".hero-other"], f"hero {w}")
            ctx.close()
            for n in (1, 2, 3):
                ctx, p = page_for(b, f"{BASE_DEV}/dev/hero/{n}/w/week", "worst", w)
                targets(p, [".hero-swap", ".hero-other", ".vh-cell", ".vh-dev", ".vh-more", ".vh-devline", ".vh .seg > button"], f"hero{n} {w}")
                ctx.close()
                ctx, p = page_for(b, f"{BASE_DEV}/dev/app/{n}", "normal", w)
                scroll(p, ".where"); p.get_by_text("Instagram", exact=True).first.click(); p.wait_for_timeout(900)
                targets(p, [".ad-pill", ".ad .seg > button", ".ad-bars.seven .ad-bar", ".ad-bars-pick .btn", ".ad-limit-row", ".dialog-title .ibtn"], f"app{n} {w}")
                ctx.close()

        print("\nSHIFT (boxes of the controls; nothing may move)")
        ctx, p = page_for(b, BASE + "/", "worst", 360)
        keep = [".dash-slot", ".dev-btn", ".daynav", ".tb-title"]
        BOX = "(s) => s.map(q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })"
        seen = {}
        def snap(label):
            boxes = p.evaluate(BOX, keep)
            for q, bx in zip(keep, boxes):
                seen.setdefault(q, []).append((label, bx))
        def nav(path):
            p.evaluate("(u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }", path); p.wait_for_timeout(900)
        snap("today")
        for path, label in [("/day/2026-11-26", "past day"), ("/day/2026-11-29", "empty day"), ("/week", "week"), ("/week/2026-11-16", "past week"), ("/month", "month"), ("/month/2026-10", "past month"), ("/range/2026-11-01/2026-11-10", "range"), ("/", "today again")]:
            nav(path); snap(label)
        p.locator(".dev-btn").click(); p.wait_for_timeout(500); p.locator(".pick-row").nth(9).click(); p.wait_for_timeout(700); snap("long device picked")
        p.locator(".dev-btn").click(); p.wait_for_timeout(500); p.locator(".pick-row").nth(0).click(); p.wait_for_timeout(700); snap("all devices")
        for q, l in seen.items():
            if q == ".dash-slot":
                # Right-anchored: the chip or the dates end at the same place, on the same line.
                ok = len({(bx[0] + bx[2], bx[1], bx[3]) for _, bx in l if bx}) == 1
            elif q == ".tb-title":
                tops = {bx[1] for _, bx in l if bx}; lefts = {bx[0] for _, bx in l if bx}
                ok = len(tops) == 1 and len(lefts) == 1
            else:
                ok = len({tuple(bx) for _, bx in l if bx}) == 1
            if not ok: fails += 1
            print(f"  {'ok  ' if ok else 'MOVE'} {q:12} " + "; ".join(f"{lab}: {bx}" for lab, bx in l))
        ctx.close()

        print("\nBACK (closes the sheet, stays on the page)")
        def back_test(url, open_acts, label, fx="worst"):
            global fails
            ctx, p = page_for(b, url, fx, 360)
            before = p.url
            for a in open_acts: a(p); p.wait_for_timeout(600)
            had = p.locator(".dialog").count()
            p.go_back(); p.wait_for_timeout(700)
            ok = had == 1 and p.locator(".dialog").count() == 0 and p.url == before
            if not ok: fails += 1
            print(f"  {'ok  ' if ok else 'FAIL'} {label}: sheet open {had}, after Back {p.locator('.dialog').count()}, address kept {p.url == before}")
            ctx.close()
        back_test(BASE + "/day/2026-11-26", [lambda p: p.locator(".dev-btn").click()], "devices sheet")
        back_test(BASE + "/day/2026-11-26", [lambda p: p.locator(".span-btn").click()], "period sheet")
        back_test(BASE + "/day/2026-11-26", [lambda p: p.locator(".span-btn").click(), lambda p: p.locator(".pick-row").nth(3).click(), lambda p: (p.go_back(), p.wait_for_timeout(600))], "period sheet, custom range, Back twice")
        back_test(BASE_DEV + "/dev/hero/3/w", [lambda p: p.locator(".vh-devline").click()], "hero 3 device sheet")
        for n in (1, 2, 3):
            back_test(f"{BASE_DEV}/dev/app/{n}", [lambda p: scroll(p, ".where"), lambda p: p.get_by_text("Instagram", exact=True).first.click()], f"app detail {n}", "normal")

        print("\nNAMES")
        ctx, p = page_for(b, BASE + "/day/2026-11-26", "worst", 360)
        print(p.locator(".dash-bar").aria_snapshot())
        print(p.locator(".tb-actions, .dash-slot").first.aria_snapshot())
        scroll(p, ".tl2"); print(p.locator(".tl2-zoom").first.aria_snapshot())
        p.locator(".dev-btn").click(); p.wait_for_timeout(500); print(p.locator(".dialog").aria_snapshot()[:900])
        ctx.close()
        for n in (1, 2, 3):
            ctx, p = page_for(b, f"{BASE_DEV}/dev/hero/{n}/w/week", "worst", 360)
            print(f"-- hero {n}"); print(p.locator(".hero").aria_snapshot())
            ctx.close()
        ctx, p = page_for(b, f"{BASE_DEV}/dev/app/1", "normal", 360)
        scroll(p, ".where"); p.get_by_text("Instagram", exact=True).first.click(); p.wait_for_timeout(900)
        print("-- app 1"); print(p.locator(".dialog").aria_snapshot()[:2500])
        ctx.close()
        b.close()
    print(f"\n{fails} failing")


if __name__ == "__main__":
    run()
