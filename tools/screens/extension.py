"""Screenshots of the extension popup on a fake YouTube video page (no network, no real account).

Usage: extension.py OUTDIR [phone]   (build first: node extension/build.mjs)
"phone" shoots the popup and block page as Firefox for Android shows them: a 412 px touch screen,
on mobile YouTube (m.youtube.com).
"""
import json, os, sys, time, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EXT = os.path.join(ROOT, "extension", "dist", "chrome")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ext-shots"
os.makedirs(OUT, exist_ok=True)

WATCH = """<!doctype html><html><head><title>I can't believe this happened - YouTube</title>
<meta itemprop="identifier" content="x_iGXvD04KM"><meta itemprop="genre" content="Gaming">
<meta itemprop="channelId" content="UC8ZQ5Ow-VoN_nP9g9lyY4Gw"></head>
<body style="font:14px sans-serif;background:#0f0f0f;color:#fff;padding:24px">
<div style="width:640px;height:360px;background:#222;border-radius:12px"></div>
<h1>I can't believe this happened</h1>
<ytd-watch-metadata><div id="owner"><ytd-channel-name><a href="/@AsmonTV">Asmongold TV</a></ytd-channel-name></div></ytd-watch-metadata>
</body></html>"""

# Mobile YouTube's watch page: the channel is in ytm-slim-owner-renderer, no microdata after the first load.
MWATCH = """<!doctype html><html><head><title>I can't believe this happened - YouTube</title></head>
<body style="font:14px sans-serif;background:#0f0f0f;color:#fff;margin:0">
<div style="width:100%;aspect-ratio:16/9;background:#222"></div>
<h2 style="padding:12px">I can't believe this happened</h2>
<ytm-slim-owner-renderer><a class="slim-owner-icon-and-title" href="/@AsmonTV"><div class="slim-owner-bylines">
<h3 class="slim-owner-channel-name">Asmongold TV</h3><div>3.9M subscribers</div></div></a></ytm-slim-owner-renderer>
</body></html>"""

def rule(field, value, op="equals", **kw): return dict(field=field, op=op, value=value, **kw)
def cfg(**kw):
    c = dict(days=[True] * 7, allowanceMinutes=0, resetMinute=0, activeOnly=True, block=[], allow=[], **{"from": 0, "to": 0})
    c.update(kw); return c

SETS = [
    dict(id="s1", name="YouTube creators", enabled=True, position=0, config=cfg(block=[rule("ytChannel", "@MrBeast", label="MrBeast"), rule("ytCategory", "Shorts")])),
    dict(id="s2", name="Distraction blockers", enabled=True, position=1, config=cfg(allowanceMinutes=30, block=[rule("domain", "reddit.com")])),
    dict(id="s3", name="Gaming at night", enabled=True, position=2, config=cfg(block=[rule("ytChannel", "@AsmonTV", label="Asmongold TV")], **{"from": 1320, "to": 360})),
]

def state(theme="light", locked=False, target="s1"):
    return {
        "session": {"access_token": "x", "refresh_token": "y", "expires_at": 4102444800, "user": {"id": "u", "email": "you@example.com"}},
        "deviceId": "d", "registered": True, "sets": SETS, "setsAt": int(time.time() * 1000), "syncedAt": int(time.time() * 1000),
        "appearance": {"theme": theme, "accent": "purple"},
        "strict": {"enabled": True, "method": "cooldown"} if locked else None,
        "popupTarget": target,
        "today": {"day": time.strftime("%Y-%m-%d"), "sites": {"youtube.com": 3100, "github.com": 1500, "reddit.com": 640}},
    }

# A touch-only screen, so (pointer: coarse) and (hover: none) match like in Firefox for Android.
PHONE_ARGS = ["--blink-settings=primaryPointerType=2,availablePointerTypes=2,primaryHoverType=1,availableHoverTypes=1"]

def run(p, name, phone=False, block=False, **kw):
    user = tempfile.mkdtemp()
    opts = dict(viewport={"width": 412, "height": 915}, is_mobile=True, has_touch=True, device_scale_factor=2) if phone else dict(viewport={"width": 1100, "height": 800})
    if os.environ.get("CHROMIUM"): opts["executable_path"] = os.environ["CHROMIUM"]  # a browser other than Playwright's own
    ctx = p.chromium.launch_persistent_context(user, channel="chromium", headless=True, args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"] + PHONE_ARGS * phone, **opts)
    ctx.route("https://www.youtube.com/**", lambda r: r.fulfill(status=200, content_type="text/html", body=WATCH))
    ctx.route("https://m.youtube.com/**", lambda r: r.fulfill(status=200, content_type="text/html", body=MWATCH))
    ctx.route("https://*.supabase.co/**", lambda r: r.abort())
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    ext_id = sw.url.split("/")[2]
    sw.evaluate("s => chrome.storage.local.set(s)", state(**kw))
    if block:
        pg = ctx.new_page()
        pg.goto(f"chrome-extension://{ext_id}/block.html?s=s2&u=" + "https%3A%2F%2Fwww.reddit.com%2Fr%2Fall&r=Site%20is%20reddit.com")
        pg.wait_for_timeout(800)
        if block == "open": pg.click("#qs-more"); pg.wait_for_timeout(300)
        print("coarse pointer:", pg.evaluate("matchMedia('(pointer: coarse)').matches"))
        pg.screenshot(path=f"{OUT}/{name}.png")
        print(f"{OUT}/{name}.png")
        ctx.close()
        return
    host = "m.youtube.com" if phone else "www.youtube.com"
    yt = ctx.new_page()
    yt.goto(f"https://{host}/watch?v=x_iGXvD04KM&t=42s")
    yt.wait_for_timeout(1200)
    tab_id = sw.evaluate(f"async () => (await chrome.tabs.query({{url: 'https://{host}/*'}}))[0].id")
    width = 412 if phone else 360
    pop = ctx.new_page()
    pop.set_viewport_size({"width": width, "height": 900})
    pop.goto(f"chrome-extension://{ext_id}/popup.html?tab={tab_id}")
    pop.wait_for_timeout(1500)
    h = pop.evaluate("document.documentElement.scrollHeight")
    pop.set_viewport_size({"width": width, "height": h})
    pop.screenshot(path=f"{OUT}/{name}.png")
    print(f"{OUT}/{name}.png")
    ctx.close()

with sync_playwright() as p:
    if len(sys.argv) > 2 and sys.argv[2] == "phone":
        run(p, "phone_popup", phone=True, target="s3")
        run(p, "phone_popup_dark", phone=True, theme="dark", target="s3")
        run(p, "phone_block", phone=True, block=True)
        run(p, "phone_block_lengths", phone=True, block="open")
        sys.exit(0)
    run(p, "popup_light")
    run(p, "popup_dark", theme="dark", target="s3")
    run(p, "popup_locked", locked=True)
    run(p, "popup_none_open", target=None)
