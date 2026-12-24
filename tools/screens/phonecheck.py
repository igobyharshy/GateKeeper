"""Phone shell checks (design.md S1 acceptance and visual criteria), measured in the Android-app mode.

Usage: python3 phonecheck.py OUTDIR [check-regex]
Needs the preview server on :4173 (production build). The snackbar-with-action and kit checks use
the dev server on :5173 (`npx vite --port 5173`), which has window.gkToast and /dev/kit.
Prints one line per check (PASS / FAIL with numbers) and writes the captures the design asks for:
today_sheet_412, today_snackbar_412, hide-youtube_scrolled_412, profile_scrolled_360, kit_*.
Touch emulation, device scale 2, insets --sat 32 / --sab 24 (48 where a check says so).
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/phonecheck"
ONLY = sys.argv[2] if len(sys.argv) > 2 else ""
PREVIEW, DEV = "http://localhost:4173", "http://localhost:5173"
os.makedirs(OUT, exist_ok=True)
BS = FX["block_sets"][0]["id"]
TOP = [("today", "/"), ("blocking", "/blocking"), ("partners", "/partners"), ("settings", "/settings")]
SUB = [("profile", f"/blocking/browser/{BS}"), ("hide-youtube", "/blocking/hide/youtube"), ("set-general", "/settings/general"),
       ("categories", "/categories"), ("category", f"/categories/{FX['categories'][0]['id']}"), ("strict-pc", "/blocking/strict?d=pc"),
       ("partner-day", "/partners/s2")]
results = []

def report(name, ok, detail=""):
    results.append((name, ok))
    print(f"{'PASS' if ok else 'FAIL'}  {name}  {detail}")

def context(b, w=412, h=915, dark=False, reduced=False):
    state = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    state["usage_events"] = FX["events"]
    c = b.new_context(viewport={"width": w, "height": h}, timezone_id="Asia/Calcutta", device_scale_factor=2, is_mobile=True, has_touch=True,
                      reduced_motion="reduce" if reduced else "no-preference")
    c.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
    c.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true", json.dumps("00000000-0000-0000-0000-00000000000f"), "false", "false", "true"))
    return c

def open_page(c, path, base=PREVIEW, wait=1800):
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)))
    p.goto(base + path + ("&" if "?" in path else "?") + "embed=android")
    p.wait_for_timeout(wait)
    return p

def want(name):
    return not ONLY or re.search(ONLY, name)

JS_BAR = """() => {
  const bars = [...document.querySelectorAll('.topbar')]
  const t = bars[0]?.querySelector('.tb-title'), row = bars[0]?.querySelector('.tb-row')
  const r = row?.getBoundingClientRect(), tr = t?.getBoundingClientRect(), cs = t && getComputedStyle(t)
  // Where the title's text starts (an editable title starts at its input).
  const first = t?.querySelector('input, button, span') ?? t
  const range = document.createRange(); if (t) range.selectNodeContents(first)
  const tx = t ? (first.tagName === 'INPUT' ? first.getBoundingClientRect().left : range.getBoundingClientRect().left) : null
  const brand = [...document.querySelectorAll('body *')].some((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() === 'Gatekeeper') && e.getBoundingClientRect().height > 0)
  const nav = document.querySelector('.navbar')
  return { bars: bars.length, top: r?.top, h: r?.height, font: cs && `${cs.fontSize}/${cs.lineHeight} ${cs.fontWeight}`, tx, back: !!bars[0]?.querySelector('.tb-lead'),
    brand, nav: !!nav, title: document.title, text: t?.innerText || first?.value }
}"""

def check_bars(b):
    for dark in (False, True):
        for w, h in ((412, 915), (360, 780)):
            if dark and w == 360: continue
            c = context(b, w, h, dark)
            for name, path in TOP + SUB:
                p = open_page(c, path)
                m = p.evaluate(JS_BAR)
                sub = (name, path) in SUB
                ok = m["bars"] == 1 and not m["brand"] and m["top"] == 32 and m["h"] == 64 and m["font"] == "22px/28px 400" \
                    and round(m["tx"]) == (64 if sub else 16) and m["back"] == sub and m["nav"] == (not sub)
                report(f"bar {name} {w}{' dark' if dark else ''}", ok, f"bars={m['bars']} top={m['top']} h={m['h']} font={m['font']} x={m['tx'] and round(m['tx'])} back={m['back']} nav={m['nav']} brand={m['brand']} title='{m['title']}'")
                if p.errs: report(f"errors {name} {w}", False, str(p.errs[:2]))
                p.close()
            c.close()

JS_NAV = """() => {
  const nav = document.querySelector('.navbar'); if (!nav) return null
  const items = [...nav.querySelectorAll('a')]
  const on = nav.querySelector('a.on'), ind = on?.querySelector('.ind'), r = ind?.getBoundingClientRect()
  const cs = (e) => getComputedStyle(e)
  return { h: nav.getBoundingClientRect().height, labels: items.map((a) => a.innerText.trim()), on: on?.innerText.trim(), current: nav.querySelector('[aria-current=page]')?.innerText.trim(),
    ind: r && [r.width, r.height], indBg: ind && cs(ind).backgroundColor, sc: cs(document.documentElement).getPropertyValue('--secondary-container').trim(),
    fonts: [...new Set(items.map((a) => `${cs(a).fontSize}/${cs(a).lineHeight} ${cs(a).fontWeight}`))],
    icons: items.map((a) => [...a.querySelectorAll('svg path')].map((x) => x.getAttribute('d')).join(' ')) }
}"""
FILLED = {"Dashboard": "dashboardFill", "Blocking": "blockFill", "Partners": "groupFill", "Settings": "settingsFill"}

def check_nav(b):
    for dark in (False, True):
        c = context(b, dark=dark)
        icons = {}
        for name, path in TOP:
            p = open_page(c, path)
            m = p.evaluate(JS_NAV)
            icons[name] = m["icons"]
            hex_ = m["sc"].lstrip("#")
            sc = f"rgb({int(hex_[0:2], 16)}, {int(hex_[2:4], 16)}, {int(hex_[4:6], 16)})"
            ok = m["labels"] == ["Dashboard", "Blocking", "Partners", "Settings"] and m["on"] == m["current"] and m["h"] == 80 + 24 \
                and m["ind"] == [64, 32] and m["indBg"] == sc and m["fonts"] == ["12px/16px 500"]
            report(f"nav {name}{' dark' if dark else ''}", ok, f"active={m['on']} h={m['h']} ind={m['ind']} bg={m['indBg']} fonts={m['fonts']}")
            p.close()
        # The active item's icon differs from the same item's icon on the other pages (filled vs outlined).
        order = [n for n, _ in TOP]
        filled = all(icons[n][i] != icons[order[(i + 1) % 4]][i] for i, n in enumerate(order))
        report(f"nav filled icon on the active item{' dark' if dark else ''}", filled)
        c.close()

def check_scrolled(b):
    for name, path, w, h, cap in (("hide-youtube", "/blocking/hide/youtube", 412, 915, "hide-youtube_scrolled_412"), ("profile", f"/blocking/browser/{BS}", 360, 780, "profile_scrolled_360")):
        c = context(b, w, h)
        p = open_page(c, path)
        # A profile is short: add room below it so the page can scroll 600 px, as with a long one.
        p.evaluate("() => { const s = document.createElement('div'); s.style.height = '1400px'; document.querySelector('.content').append(s) }")
        p.evaluate("() => document.querySelector('.main').scrollTo({ top: 600 })")
        p.wait_for_timeout(500)
        m = p.evaluate("""() => { const t = document.querySelector('.topbar'), r = t.getBoundingClientRect()
          return { top: r.top, scroll: document.querySelector('.main').scrollTop, bg: getComputedStyle(t).backgroundColor,
            want: getComputedStyle(document.documentElement).getPropertyValue('--surface-container').trim(), title: t.querySelector('.tb-title').innerText || t.querySelector('input')?.value,
            back: !!t.querySelector('.tb-lead'), sw: !!t.querySelector('.tb-actions .switch') } }""")
        hx = m["want"].lstrip("#")
        want_rgb = f"rgb({int(hx[0:2], 16)}, {int(hx[2:4], 16)}, {int(hx[4:6], 16)})"
        ok = m["top"] == 0 and m["scroll"] >= 600 and m["bg"] == want_rgb and m["back"] and bool(m["title"]) and (m["sw"] or name != "hide-youtube")
        report(f"scrolled bar {name} {w}", ok, json.dumps(m))
        p.screenshot(path=f"{OUT}/{cap}.png")
        c.close()

def check_scrolled_real(b):
    """No injected filler: a short screen (360x420) makes the real profile page overflow; the bar stays and changes colour."""
    c = context(b, 360, 420)
    p = open_page(c, f"/blocking/browser/{BS}")
    room = p.evaluate("() => { const m = document.querySelector('.main'); return m.scrollHeight - m.clientHeight }")
    p.evaluate("() => document.querySelector('.main').scrollTo({ top: 1e6 })")
    p.wait_for_timeout(500)
    m = p.evaluate("""() => { const t = document.querySelector('.topbar'), r = t.getBoundingClientRect()
      return { top: r.top, scroll: document.querySelector('.main').scrollTop, bg: getComputedStyle(t).backgroundColor,
        want: getComputedStyle(document.documentElement).getPropertyValue('--surface-container').trim(), back: !!t.querySelector('.tb-lead'), sw: !!t.querySelector('.tb-actions .switch'),
        title: t.querySelector('.tb-title input')?.value || t.querySelector('.tb-title').innerText } }""")
    hx = m["want"].lstrip("#")
    ok = room >= 200 and m["top"] == 0 and m["scroll"] >= 200 and m["bg"] == f"rgb({int(hx[0:2], 16)}, {int(hx[2:4], 16)}, {int(hx[4:6], 16)})" and m["back"] and m["sw"] and bool(m["title"])
    report("scrolled bar on the real profile page (no filler)", ok, f"room={room} {json.dumps(m)}")
    p.screenshot(path=f"{OUT}/profile_scrolled_real_360.png")
    c.close()

def check_sheet(b):
    c = context(b)
    p = open_page(c, "/")
    row = p.locator(".wl-row").first
    row.scroll_into_view_if_needed()
    row.focus()
    p.keyboard.press("Enter")
    p.wait_for_timeout(600)
    first = p.evaluate("() => { const a = document.activeElement; return { tag: a.tagName, title: a.closest('.dialog-title') != null, inDialog: !!a.closest('[role=dialog]') } }")
    p.screenshot(path=f"{OUT}/today_sheet_412.png")
    escaped = []
    for i in range(40):
        p.keyboard.press("Shift+Tab" if i % 7 == 6 else "Tab")
        if not p.evaluate("() => !!document.activeElement.closest('[role=dialog]')"):
            escaped.append(p.evaluate("() => document.activeElement.outerHTML.slice(0, 80)"))
    inert = p.evaluate("() => document.getElementById('root').hasAttribute('inert')")
    p.keyboard.press("Escape")
    p.wait_for_timeout(500)
    back = p.evaluate("() => ({ cls: document.activeElement.className, open: !!document.querySelector('[role=dialog]'), inert: document.getElementById('root').hasAttribute('inert') })")
    report("sheet focus starts on the title", first["tag"] == "H2" and first["title"], json.dumps(first))
    report("sheet Tab stays inside (40 presses)", not escaped and inert, f"escaped={escaped[:2]} inert={inert}")
    report("sheet close returns focus to the row", "wl-row" in str(back["cls"]) and not back["open"] and not back["inert"], json.dumps(back))
    c.close()

def check_titles(b):
    c = context(b)
    want = {"/": "Today · Gatekeeper", "/blocking": "Blocking · Gatekeeper", "/partners": "Partners · Gatekeeper", "/settings": "Settings · Gatekeeper",
            "/settings/general": "General · Gatekeeper", "/categories": "Categories · Gatekeeper", "/blocking/hide/youtube": "Hide on YouTube · Gatekeeper",
            f"/blocking/browser/{BS}": f"{FX['block_sets'][0]['name']} · Gatekeeper"}
    p = open_page(c, "/")
    for path, title in want.items():
        p.evaluate("(p) => window.gkNavigate(p)", path)
        p.wait_for_timeout(700)
        got = p.evaluate("() => document.title")
        report(f"document.title {path}", got == title, f"'{got}'")
    c.close()

JS_SNACK = """() => { const s = document.querySelector('.snackbar'), n = document.querySelector('.navbar')
  if (!s) return null
  const r = s.getBoundingClientRect(), nr = n?.getBoundingClientRect()
  return { left: r.left, right: innerWidth - r.right, width: r.width, vw: innerWidth, bottom: r.bottom, navTop: nr?.top ?? null, h: r.height,
    action: s.querySelector('.btn')?.innerText ?? null, z: getComputedStyle(s).zIndex, region: s.parentElement.getAttribute('aria-live') } }"""

def check_snackbar(b):
    for sab in (24, 48):
        c = context(b)
        p = open_page(c, "/", base=DEV, wait=3000)
        p.evaluate(f"() => document.documentElement.style.setProperty('--sab', '{sab}px')")
        p.evaluate("() => window.gkToast('Figma is now in Design', { action: { label: 'Undo', run: () => {} } })")
        p.wait_for_timeout(600)
        m = p.evaluate(JS_SNACK)
        ok = m and m["navTop"] is not None and m["navTop"] - m["bottom"] >= 8 and m["left"] == 16 and m["right"] == 16 and m["action"] == "Undo" and m["region"] == "polite"
        report(f"snackbar above the nav, sab {sab}", ok, json.dumps(m))
        if sab == 24: p.screenshot(path=f"{OUT}/today_snackbar_412.png")
        # With a sheet open: over the scrim, inside the screen, above the sheet's bottom edge.
        row = p.locator(".wl-row").first
        row.scroll_into_view_if_needed(); row.tap(); p.wait_for_timeout(600)
        p.evaluate("() => window.gkToast('Added to YouTube rabbit holes', { action: { label: 'Undo', run: () => {} } })")
        p.wait_for_timeout(600)
        m2 = p.evaluate(JS_SNACK)
        scrim_z = p.evaluate("() => getComputedStyle(document.querySelector('.sheet-scrim')).zIndex")
        hit = p.evaluate("""() => { const s = document.querySelector('.snackbar'), r = s.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return s.contains(e) }""")
        ok2 = m2 and int(m2["z"]) > int(scrim_z) and hit and m2["bottom"] <= m2.get("vw", 0) * 10 and m2["bottom"] < 915 - sab
        report(f"snackbar over a sheet's scrim, sab {sab}", ok2, f"{json.dumps(m2)} scrim z={scrim_z} on top={hit}")
        if sab == 24: p.screenshot(path=f"{OUT}/today_sheet_snackbar_412.png")
        c.close()

JS_TARGETS = """(sel) => {
  const px = (v) => (v && v.endsWith('px') ? parseFloat(v) : 0)
  const out = []
  for (const e of document.querySelectorAll(sel)) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue
    if (e.closest('.tb-title') && e.tagName === 'INPUT') continue
    let w = r.width, h = r.height
    const b = getComputedStyle(e, '::before')
    if (b.content !== 'none' && b.position === 'absolute') { h = Math.max(h, h - px(b.top) - px(b.bottom)); w = Math.max(w, w - px(b.left) - px(b.right)) }
    const rowEl = e.closest('.lrow, .rows > .r'); if (rowEl && e.classList.contains('lrow-main')) { const rr = rowEl.getBoundingClientRect(); w = rr.width; h = rr.height }
    out.push([sel, Math.round(w), Math.round(h), (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 24)])
  }
  return out
}"""
TARGETS = [".seg > button", ".chip", ".opt-chip", ".mini-chip", ".switch", ".ibtn", ".navbar a", ".lrow-main", ".rows > .r", ".btn", ".menu-btn", ".now-chip"]

def check_targets(b):
    pages = TOP + SUB + [("notifications", "/settings/notifications"), ("tracking", "/settings/tracking"), ("week", "/week"), ("day", "/day/2026-11-29")]
    for w, h in ((412, 915), (360, 780)):
        c = context(b, w, h)
        small = []
        n = 0
        for name, path in pages:
            p = open_page(c, path)
            for sel in TARGETS:
                for t in p.evaluate(JS_TARGETS, sel):
                    n += 1
                    if t[1] < 44 or t[2] < 44: small.append((name,) + tuple(t))
            p.close()
        report(f"targets >= 44 at {w} ({n} measured)", not small, json.dumps(small[:12]))
        c.close()

def check_kit(b):
    for dark in (False, True):
        for w, h in ((412, 915), (360, 780)):
            if dark and w == 360: continue
            c = context(b, w, h, dark)
            p = open_page(c, "/dev/kit", base=DEV, wait=3000)
            full = p.evaluate("() => document.querySelector('.main').scrollHeight - document.querySelector('.main').clientHeight")
            p.set_viewport_size({"width": w, "height": h + full}); p.wait_for_timeout(400)
            p.screenshot(path=f"{OUT}/kit_{w}{'_dark' if dark else ''}.png")
            p.set_viewport_size({"width": w, "height": h}); p.wait_for_timeout(200)
            if w == 412 and not dark:
                p.get_by_role("button", name="Sheet").click(); p.wait_for_timeout(500)
                p.screenshot(path=f"{OUT}/kit_sheet_412.png")
                p.locator(".dialog .lrow-main").first.click(); p.wait_for_timeout(500)
                view2 = p.evaluate("() => ({ title: document.querySelector('.dialog h2').innerText, back: !!document.querySelector('.dialog-title .ibtn[aria-label=Back]'), dialogs: document.querySelectorAll('[role=dialog]').length })")
                p.screenshot(path=f"{OUT}/kit_sheet_view2_412.png")
                p.go_back(); p.wait_for_timeout(500)
                after1 = p.evaluate("() => ({ open: !!document.querySelector('[role=dialog]'), title: document.querySelector('.dialog h2')?.innerText })")
                p.go_back(); p.wait_for_timeout(500)
                after2 = p.evaluate("() => ({ open: !!document.querySelector('[role=dialog]'), url: location.pathname })")
                report("sheet view: second step replaces the content, Back returns, Back again closes",
                       view2 == {"title": "Category", "back": True, "dialogs": 1} and after1 == {"open": True, "title": "Figma"} and after2 == {"open": False, "url": "/dev/kit"},
                       f"{view2} {after1} {after2}")
                p.get_by_role("button", name="Confirm").click(); p.wait_for_timeout(500)
                p.screenshot(path=f"{OUT}/kit_confirm_412.png")
                p.keyboard.press("Escape"); p.wait_for_timeout(300)
            c.close()

def check_faint(b):
    for dark in (False, True):
        c = context(b, dark=dark)
        bad = []
        for name, path in TOP + SUB:
            p = open_page(c, path)
            bad += [(name, x) for x in p.evaluate(open(os.path.join(os.path.dirname(__file__), "contrast.js")).read(), ".c-faint")]
            p.close()
        report(f"c-faint text >= 4.5:1{' dark' if dark else ''}", not bad, json.dumps(bad[:6]))
        c.close()

def check_contrast(b):
    for dark in (False, True):
        c = context(b, dark=dark)
        bad = []
        for name, path in TOP + SUB + [("week", "/week"), ("month", "/month/2026-11"), ("notifications", "/settings/notifications")]:
            p = open_page(c, path)
            bad += [(name, x) for x in p.evaluate(open(os.path.join(os.path.dirname(__file__), "contrast.js")).read(), "body *")]
            p.close()
        report(f"contrast sweep, all text{' dark' if dark else ''}", not bad, f"{len(bad)} below: " + json.dumps(bad[:10]))
        c.close()

def check_tooltip(b):
    c = context(b)
    p = open_page(c, "/")
    blk = p.locator(".tl2-lane .blk").nth(20)
    blk.scroll_into_view_if_needed()
    bx = blk.bounding_box()
    p.touchscreen.tap(bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] / 2)
    p.wait_for_timeout(900)
    tips = p.evaluate("() => [...document.querySelectorAll('.tooltip, .tl2-tip')].length")
    p.keyboard.press("Escape")
    report("touch on a timeline block leaves no tooltip", tips == 0, f"tooltips={tips}")
    c.close()

def check_motion(b):
    c = context(b, reduced=True)
    p = open_page(c, "/blocking")
    p.locator(".blk-row").first.click()
    p.wait_for_timeout(50)
    m = p.evaluate("() => [...document.querySelectorAll('.content > :not(.topbar)')].slice(0, 3).map((e) => getComputedStyle(e).animationDuration)")
    p.wait_for_timeout(800)
    p.locator(".rows > .r.click").first.click(); p.wait_for_timeout(50)
    s = p.evaluate("() => getComputedStyle(document.querySelector('.dialog')).animationDuration")
    ok = all(float(x.rstrip("s")) < 0.01 for x in m) and float(s.rstrip("s")) < 0.01
    report("reduced motion: no page or sheet animation", ok, f"page={m} sheet={s}")
    c.close()

JS_FONTS = """() => {
  const sizes = {}, weights = {}, small = []
  for (const e of document.querySelectorAll('body *')) {
    const txt = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('')
    if (!txt) continue
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue
    const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') continue
    const k = s.fontSize + '/' + s.lineHeight; sizes[k] = (sizes[k] || 0) + 1; weights[s.fontWeight] = (weights[s.fontWeight] || 0) + 1
    if (parseFloat(s.fontSize) < 11 || !['400', '500'].includes(s.fontWeight)) small.push(`${s.fontSize} ${s.fontWeight} "${txt.slice(0, 20)}" ${typeof e.className === 'string' ? e.className : ''}`)
  }
  return { sizes, weights, small }
}"""

def check_fonts(b):
    c = context(b, 360, 780)
    bad, allw = [], {}
    for name, path in TOP + SUB + [("week", "/week"), ("month", "/month/2026-11"), ("notifications", "/settings/notifications"), ("tracking", "/settings/tracking"), ("appearance", "/settings/appearance")]:
        p = open_page(c, path)
        m = p.evaluate(JS_FONTS)
        bad += [(name, x) for x in m["small"]]
        for k, v in m["weights"].items(): allw[k] = allw.get(k, 0) + v
        p.close()
    report("font census: nothing under 11 px, weights 400/500 only", not bad, f"weights={allw} " + json.dumps(bad[:10]))
    c.close()

JS_CARDS = """() => [...document.querySelectorAll('.content > .card, .content > section.card, .content > .set-card, .content > * > .card, .content > * > .set-card, .content .hero, .content .hide-group, .content .adult-card')]
  .filter((e) => e.getBoundingClientRect().width > 0)
  .map((e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return [e.className.split(' ').slice(0, 3).join('.'), Math.round(r.left), s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft] })"""

def check_cards(b):
    for w, h in ((360, 780), (412, 915)):
        c = context(b, w, h)
        bad = []
        for name, path in TOP + SUB + [("notifications", "/settings/notifications"), ("devices", "/settings/devices")]:
            p = open_page(c, path)
            for k in p.evaluate(JS_CARDS):
                pad_ok = k[2:] == ["16px"] * 4 or k[0].startswith("card.flush")
                if k[1] != 16 or not pad_ok: bad.append((name,) + tuple(k))
            p.close()
        report(f"cards at x=16 with 16 px padding ({w})", not bad, json.dumps(bad[:8]))
        c.close()

def check_hover(b):
    c = context(b)
    p = open_page(c, "/settings")
    hover = p.evaluate("() => matchMedia('(hover: hover)').matches")
    row = p.locator(".rows > .r").nth(2)
    bg0 = row.evaluate("(e) => getComputedStyle(e).backgroundColor")
    bx = row.bounding_box()
    p.touchscreen.tap(bx["x"] + 40, bx["y"] + bx["height"] / 2)
    p.wait_for_timeout(1200)
    p.go_back(); p.wait_for_timeout(900)
    p.mouse.wheel(0, 200); p.wait_for_timeout(300)
    rows = p.evaluate("() => [...document.querySelectorAll('.rows > .r, .state')].map((e) => { const a = getComputedStyle(e, '::after'); return [e.matches('.rows > .r') ? getComputedStyle(e).backgroundColor : null, a.content === 'none' ? 0 : a.opacity] })")
    tinted = [r for r in rows if (r[0] is not None and r[0] != bg0) or float(r[1]) > 0]
    report("no hover tint after tap then scroll (touch)", not hover and not tinted, f"(hover: hover)={hover} tinted={tinted[:3]}")
    c.close()

def check_cls(b):
    for name, path in TOP:
        c = context(b)
        c.add_init_script("""window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true })""")
        p = open_page(c, path, wait=3000)
        v = p.evaluate("() => window.__cls")
        report(f"CLS {name} <= 0.01", v <= 0.01, f"{v:.4f}")
        c.close()

DELAY_JS = """(() => { const f = window.fetch.bind(window); window.fetch = (...a) => new Promise((ok) => setTimeout(ok, %d)).then(() => f(...a)) })()"""
LATE = TOP + SUB + [("notifications", "/settings/notifications"), ("devices", "/settings/devices"), ("tracking", "/settings/tracking"), ("appearance", "/settings/appearance"),
                    ("phone", "/settings/phone"), ("account", "/settings/account"), ("strict", "/blocking/strict"), ("join", "/join/ABC123"), ("week", "/week"), ("month", "/month/2026-11")]

def check_late_cls(b, warm_up=True):
    """Every request answers 1.8 s late: nothing may flash empty and jump (CLS <= 0.01), and no empty state shows before the answer."""
    for w, h in ((412, 915), (360, 780)):
        bad = []
        for name, path in LATE:
            c = context(b, w, h)
            # A first visit remembers how long each list was (localStorage), so the second one, with the slow answers, is the measured one.
            if warm_up:
                warm = c.new_page(); warm.goto(PREVIEW + path + ("&" if "?" in path else "?") + "embed=android"); warm.wait_for_timeout(1800); warm.close()
            c.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true })")
            c.add_init_script(DELAY_JS % 1800)
            p = c.new_page()
            p.goto(PREVIEW + path + ("&" if "?" in path else "?") + "embed=android")
            p.wait_for_timeout(1500)
            early = p.evaluate("() => [...document.querySelectorAll('.empty .t-tm, .empty .t-bm')].map((e) => e.innerText).slice(0, 2)")
            p.wait_for_timeout(3500)
            v = p.evaluate("() => window.__cls")
            if v > 0.01 or early: bad.append((name, round(v, 4), early))
            c.close()
        report(f"delayed fetch{'' if warm_up else ', cold start (empty localStorage)'}: CLS <= 0.01 and no early empty state ({w}, {len(LATE)} pages)", not bad, json.dumps(bad))

def check_cold_cls(b):
    check_late_cls(b, warm_up=False)

JS_EARLY = """() => { const main = document.querySelector('.main')
  const live = [...main.querySelectorAll('.switch, button, [role=radio]')].filter((e) => !e.disabled && e.getAttribute('aria-disabled') !== 'true' && e.getBoundingClientRect().height > 0 && !e.closest('.topbar'))
  return { h: Math.round(main.scrollHeight), text: main.innerText.slice(0, 400), live: live.map((e) => (e.innerText || e.getAttribute('aria-label') || e.className).toString().slice(0, 30)) } }"""

def check_early_states(b):
    """Strict and Hide pages with answers 1.8 s late: nothing tappable and no wrong state early, and the same page height early and late."""
    for w, h in ((412, 915), (360, 780)):
        bad = []
        for name, path, wrong in (("strict", "/blocking/strict", ["Strict Mode is off", "Turn on"]), ("hide-youtube", "/blocking/hide/youtube", ["Nothing hidden yet"]),
                                  ("hide-instagram", "/blocking/hide/instagram", ["Nothing hidden yet"]), ("profile", f"/blocking/browser/{BS}", ["Loading"])):
            c = context(b, w, h)
            warm = c.new_page(); warm.goto(PREVIEW + path + "?embed=android"); warm.wait_for_timeout(1800); warm.close()
            c.add_init_script(DELAY_JS % 1800)
            p = c.new_page(); p.goto(PREVIEW + path + "?embed=android"); p.wait_for_timeout(1200)
            early = p.evaluate(JS_EARLY)
            p.wait_for_timeout(5500)
            late = p.evaluate(JS_EARLY)
            if early["live"] or any(x in early["text"] for x in wrong) or abs(early["h"] - late["h"]) > 40: bad.append((name, early["h"], late["h"], early["live"][:3], early["text"][:60]))
            c.close()
        report(f"early state: Strict, Hide and profile pages show no tappable control or wrong state before the answer, same height ({w})", not bad, json.dumps(bad))

def check_aria_current(b):
    c = context(b)
    routes = [("/", "Dashboard"), ("/day/2026-11-29", "Dashboard"), ("/week", "Dashboard"), ("/month/2026-11", "Dashboard"), ("/range/2026-11-20/2026-11-29", "Dashboard"),
              ("/blocking", "Blocking"), ("/partners", "Partners"), ("/settings", "Settings")]
    bad = []
    for path, want in routes:
        p = open_page(c, path)
        got = p.evaluate("() => [...document.querySelectorAll('.navbar a')].map((a) => [a.innerText.trim(), a.getAttribute('aria-current'), a.classList.contains('on')])")
        cur = [g[0] for g in got if g[1] == "page"]
        if cur != [want] or [g[0] for g in got if g[2]] != [want]: bad.append((path, cur))
        p.close()
    report("aria-current=page on exactly the active tab, every route", not bad, json.dumps(bad))
    c.close()

JS_FAB = """() => {
  const fab = document.querySelector('.fab'); if (!fab) return null
  const main = document.querySelector('.main'); main.scrollTo({ top: 1e6 })
  return new Promise((ok) => setTimeout(() => {
    const f = fab.getBoundingClientRect()
    // Every interactive thing in the page's content: its bottom must clear the FAB's top.
    const items = [...main.querySelectorAll('button, a, [role=link], [role=button], .switch, input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height })
    const last = items.map((e) => e.getBoundingClientRect()).sort((a, b) => b.bottom - a.bottom)[0]
    const rows = [...main.querySelectorAll('.rows > .r, .hide-tile, .share-item, .set-row')].map((e) => e.getBoundingClientRect()).sort((a, b) => b.bottom - a.bottom)[0]
    const overlaps = (r) => r && r.right > f.left && r.left < f.right && r.bottom > f.top && r.top < f.bottom
    const lastEl = items.filter((e) => { const r = e.getBoundingClientRect(); return overlaps(r) && !fab.contains(e) })
    ok({ fabTop: f.top, lastBottom: last && last.bottom, rowBottom: rows && rows.bottom, covered: lastEl.map((e) => (e.innerText || e.className).toString().slice(0, 24)), scroll: main.scrollTop })
  }, 200))
}"""
FABS = [("blocking", "/blocking"), ("partners", "/partners")]

def check_fab(b):
    """At the end of the page, nothing tappable sits under the FAB: 412/360, --sab 24 and 48."""
    for w, h in ((412, 915), (360, 780)):
        for sab in (24, 48):
            for name, path in FABS:
                c = context(b, w, h)
                p = open_page(c, path)
                p.evaluate(f"() => document.documentElement.style.setProperty('--sab', '{sab}px')")
                m = p.evaluate(JS_FAB)
                ok = m is not None and not m["covered"] and (m["rowBottom"] is None or m["rowBottom"] <= m["fabTop"] - 8)
                report(f"FAB clears the last row: {name} {w} sab {sab}", ok, json.dumps(m))
                c.close()

def check_scrim_focus(b):
    c = context(b)
    p = open_page(c, "/")
    row = p.locator(".wl-row").first
    row.scroll_into_view_if_needed(); row.tap(); p.wait_for_timeout(600)
    p.mouse.click(200, 60)  # the scrim above the sheet
    p.wait_for_timeout(500)
    back = p.evaluate("() => ({ cls: document.activeElement.className, open: !!document.querySelector('[role=dialog]') })")
    report("closing a sheet by tapping the scrim returns focus to the row", "wl-row" in str(back["cls"]) and not back["open"], json.dumps(back))
    c.close()
    # A sheet's second view: focus goes to the title, and back to the row that opened it on return; the sheet keeps its height.
    c = context(b)
    p = open_page(c, "/dev/kit", base=DEV, wait=3000)
    p.get_by_role("button", name="Sheet").click(); p.wait_for_timeout(500)
    h1 = p.evaluate("() => document.querySelector('.dialog').getBoundingClientRect().height")
    p.locator(".dialog .lrow-main").first.click(); p.wait_for_timeout(500)
    f2 = p.evaluate("() => document.activeElement.tagName + ':' + document.activeElement.innerText")
    h2 = p.evaluate("() => document.querySelector('.dialog').getBoundingClientRect().height")
    p.locator(".dialog .ibtn[aria-label=Back]").click(); p.wait_for_timeout(500)
    f3 = p.evaluate("() => document.activeElement.innerText.split('\\n')[0]")
    report("sheet view change: focus on the title, then on the opening row; height stays", f2.startswith("H2:Category") and f3 == "Category" and h2 >= h1 - 1, f"{f2!r} {f3!r} h {h1}->{h2}")
    c.close()

def check_tab_history(b):
    c = context(b)
    p = open_page(c, "/")
    for name in ("Blocking", "Partners", "Settings", "Dashboard"):
        p.locator(".navbar a", has_text=name).click(); p.wait_for_timeout(400)
    idx = p.evaluate("() => history.state?.idx ?? 0")
    report("tab switches replace the history entry (Back doesn't walk the tabs)", idx == 0, f"history idx={idx}")
    c.close()

CHECKS = [("bars", check_bars), ("nav", check_nav), ("scrolled", check_scrolled), ("scrolledreal", check_scrolled_real), ("sheet", check_sheet), ("titles", check_titles), ("snackbar", check_snackbar),
          ("targets", check_targets), ("faint", check_faint), ("tooltip", check_tooltip), ("motion", check_motion), ("fonts", check_fonts), ("cards", check_cards),
          ("hover", check_hover), ("cls", check_cls), ("scrimfocus", check_scrim_focus), ("tabhistory", check_tab_history), ("latecls", check_late_cls), ("coldcls", check_cold_cls), ("early", check_early_states), ("ariacurrent", check_aria_current), ("fab", check_fab), ("contrast", check_contrast), ("kit", check_kit)]

if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        for name, fn in CHECKS:
            if want(name): fn(b)
        b.close()
    failed = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed" + (f"; failed: {', '.join(failed)}" if failed else ""))
