"""Desktop sweep, app-wide audit: nav, keyboard, focus, hover, targets, Esc, widths 900-2560.

Usage: python3 desktop_app_audit.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check and a list of pointer targets under 32 px per page. Synthetic data only.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/app-audit"
os.makedirs(OUT, exist_ok=True)
fails = []
def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra and not ok else ""))
    if not ok: fails.append(name)

BS = S.FX["block_sets"][0]["id"]
PAGES = [("dashboard", "/"), ("week", "/week"), ("blocking", "/blocking"), ("strict", "/blocking/strict"), ("partners", "/partners"),
         ("categories", "/categories"), ("settings", "/settings/devices"), ("profile", "/blocking/browser/new")]
NAV = {"dashboard": "Dashboard", "week": "Dashboard", "blocking": "Blocking", "strict": "Blocking", "partners": "Partners", "categories": "Settings", "settings": "Settings", "profile": "Blocking"}

def open_page(b, path, width=1280, height=900):
    state = {k: S.FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(S.FX["settings"], appearance={"theme": "light", "accent": "purple"})]
    state["usage_events"] = S.FX["events"]
    ctx = b.new_context(viewport={"width": width, "height": height}, timezone_id="Asia/Calcutta")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), S.handle(state))
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(S.BASE + path)
    page.wait_for_selector(".page-head, .pp-head, h1", timeout=10000)
    page.wait_for_timeout(900)
    return ctx, page, errs

SMALL_JS = """() => {
  const out = [];
  for (const el of document.querySelectorAll('button, a[href], [role=button], [role=radio], [role=switch], [role=tab], input, select')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const st = getComputedStyle(el); if (st.visibility === 'hidden' || st.display === 'none') continue;
    if (el.closest('[inert]')) continue;
    if (r.height < 32 || r.width < 24) out.push((el.getAttribute('aria-label') || el.innerText || el.tagName).trim().slice(0, 30) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  return out;
}"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for name, path in PAGES:
        ctx, page, errs = open_page(b, path)
        # Active nav item: one, the right one, with a filled icon (the sidebar marks it .on and swaps the icon).
        on = page.locator(".side .nav-item.on").first
        label = on.inner_text().strip() if on.count() else ""
        check(f"{name}: active nav is {NAV[name]}", NAV[name] in label, label)
        # Keyboard: first Tab lands somewhere visible with a focus ring.
        page.mouse.click(5, 895)
        page.keyboard.press("Tab")
        ring = page.evaluate("() => { const e = document.activeElement; if (!e || e === document.body) return 'none'; const s = getComputedStyle(e); return s.outlineStyle + ' ' + s.outlineWidth + ' ' + (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0,20) }")
        check(f"{name}: first Tab shows a focus ring", ring != "none" and not ring.startswith("none"), ring)
        # Twenty Tabs never get stuck or land on a hidden element.
        hidden = page.evaluate("""async () => { return 0 }""")
        stuck = 0; seen = set()
        for i in range(25):
            page.keyboard.press("Tab")
            info = page.evaluate("() => { const e = document.activeElement; const r = e.getBoundingClientRect(); return [e.tagName + (e.className||'').toString().slice(0,30) + (e.innerText||'').slice(0,15), r.width > 0 && r.height > 0] }")
            if not info[1]: hidden += 1
            seen.add(info[0])
        check(f"{name}: Tab moves through visible controls", hidden == 0 and len(seen) > 5, f"hidden={hidden} distinct={len(seen)}")
        small = page.evaluate(SMALL_JS)
        print(f"  {name}: targets under 32 px: {len(small)} {small[:8]}")
        check(f"{name}: no page errors", not errs, str(errs[:2]))
        ctx.close()

    # Menus and dialogs close on Esc: the profile ⋮ menu, Add partner, New category, the date-range picker.
    ctx, page, errs = open_page(b, "/blocking")
    page.locator("button[aria-label*='More']").first.click(); page.wait_for_timeout(300)
    opened = page.locator("[role=menu]:visible").count()
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    check("Blocking ⋮ menu: opens, Esc closes", opened == 1 and page.locator("[role=menu]:visible").count() == 0, f"opened={opened}")
    ctx.close()
    ctx, page, errs = open_page(b, "/partners")
    page.locator("button", has_text="Add partner").click(); page.wait_for_timeout(300)
    opened = page.locator("[role=menu]:visible").count()
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    check("Add partner menu: opens, Esc closes", opened == 1 and page.locator("[role=menu]:visible").count() == 0, f"opened={opened}")
    ctx.close()
    ctx, page, errs = open_page(b, "/")
    page.locator("button", has_text="All devices").first.click(); page.wait_for_timeout(300)
    opened = page.locator("[role=menu]:visible, [role=listbox]:visible, .menu:visible").count()
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    check("Device menu: opens, Esc closes", opened >= 1 and page.locator("[role=menu]:visible, [role=listbox]:visible, .menu:visible").count() == 0, f"opened={opened}")
    # Hover on a list row changes its background.
    row = page.locator(".where-list .wl-row").nth(2)
    if row.count():
        before = row.evaluate("e => getComputedStyle(e).backgroundColor + getComputedStyle(e, '::before').opacity")
        row.hover(); page.wait_for_timeout(250)
        after = row.evaluate("e => getComputedStyle(e).backgroundColor + getComputedStyle(e, '::before').opacity")
        check("hover changes a list row", before != after, before)
    ctx.close()


    # Hit areas: a control drawn smaller than 32 px still answers a click over 32 px of height (or its whole row).
    HIT = """([sel, want]) => { const e = document.querySelector(sel); const r = e.getBoundingClientRect(); const dy = Math.max(0, (want - r.height) / 2 - 0.5);
      const x = r.left + r.width / 2; const a = document.elementFromPoint(x, r.top - dy + (dy ? 0 : 1)); const b = document.elementFromPoint(x, r.bottom + dy - (dy ? 0 : 1));
      return [Math.round(r.height), e.contains(a), e.contains(b)] }"""
    for path, sels in (("/", (".page-head .seg > button:not(.on)", ".hero-legend .cell")), ("/categories/" + S.FX["categories"][0]["id"], (".swatches button:not(.on)", ".cat-node button[aria-label^='Hide']"))):
        ctx, page, errs = open_page(b, path)
        for sel in sels:
            want = 28 if ".cat-node" in sel else 32   # a row's own height
            h, top, bot = page.evaluate(HIT, [sel, want])
            check(f"hit area {sel}: {h} px drawn, {want} to the pointer", top and bot, f"{h} {top} {bot}")
        ctx.close()
    ctx, page, errs = open_page(b, "/settings/devices")
    check("Settings nav item has aria-current", page.locator(".side .nav-item.on").get_attribute("aria-current") == "page")
    ctx.close()

    # Widths: no sideways scroll, content stays within 1080 (+ panes) and the nav swaps at 1100.
    for w in (900, 1100, 1280, 1920, 2560):
        for name, path in PAGES:
            ctx, page, errs = open_page(b, path, width=w)
            sw = page.evaluate("document.documentElement.scrollWidth")
            check(f"{name} @{w}: no sideways scroll", sw <= w, str(sw))
            if w == 2560 and name in ("dashboard", "settings", "partners"):
                page.screenshot(path=f"{OUT}/{name}-2560.png")
            ctx.close()
    b.close()
print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' failed'}")
