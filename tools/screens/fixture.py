"""Synthetic Gatekeeper account for screenshot audits (no real data). Writes fixture.json."""
import json, random, uuid, datetime as dt

random.seed(7)
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
NOW = dt.datetime(2026, 11, 30, 21, 30, tzinfo=IST)
UID = "00000000-0000-4000-8000-000000000001"
PC, VIV, CHR, FF, PHONE = (str(uuid.UUID(int=i)) for i in (11, 12, 13, 14, 15))

def iso(t): return t.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")

devices = [
    dict(id=PC, user_id=UID, kind="windows", name="Home PC", platform="Windows 11", app_version="8.0.0", last_seen_at=iso(NOW), created_at="2026-11-01T00:00:00Z", parent_id=None, browser=None, browser_name=None, link_manual=False, meta={}),
    dict(id=VIV, user_id=UID, kind="chrome", name="Chrome on Windows", platform="Windows", app_version="8.12", last_seen_at=iso(NOW), created_at="2026-11-02T00:00:00Z", parent_id=PC, browser="vivaldi.exe", browser_name="Vivaldi", link_manual=False, meta={}),
    dict(id=CHR, user_id=UID, kind="chrome", name="Chrome on Windows", platform="Windows", app_version="8.12", last_seen_at=iso(NOW - dt.timedelta(hours=3)), created_at="2026-11-03T00:00:00Z", parent_id=PC, browser="chrome.exe", browser_name="Google Chrome", link_manual=False, meta={}),
    dict(id=FF, user_id=UID, kind="firefox", name="Firefox on Windows", platform="Windows", app_version="8.12", last_seen_at=iso(NOW - dt.timedelta(days=9)), created_at="2026-11-04T00:00:00Z", parent_id=None, browser=None, browser_name=None, link_manual=False, meta={}),
    dict(id=PHONE, user_id=UID, kind="android", name="Pixel 9a", platform="Android 16", app_version="Build 8", last_seen_at=iso(NOW - dt.timedelta(minutes=4)), created_at="2026-11-01T00:00:00Z", parent_id=None, browser=None, browser_name=None, link_manual=False,
         meta={"apps": [{"pkg": p, "label": l} for p, l in [("com.instagram.android", "Instagram"), ("com.google.android.youtube", "YouTube"), ("com.whatsapp", "WhatsApp"), ("org.telegram.messenger", "Telegram"), ("com.spotify.music", "Spotify"), ("com.android.chrome", "Chrome")]],
               "strict": {"on": True, "locked": False, "method": "cooldown"}, "blocks": {"p1": 41, "p2": 7}, "profilesAt": int(NOW.timestamp() * 1000)}),
]

PC_APPS = [("Code.exe", "Visual Studio Code", ["gatekeeper — Profiles.kt", "gatekeeper — stats.ts", "ontrack — shell.tsx"], 120),
           ("Figma.exe", "Figma", ["Gatekeeper — Phone", "OnTrack — Components"], 60),
           ("explorer.exe", "File Explorer", ["Downloads", "Projects"], 10),
           ("Spotify.exe", "Spotify", ["Spotify Premium"], 25),
           ("Discord.exe", "Discord", ["#general - Friends", "#design-crit"], 30),
           ("WindowsTerminal.exe", "Terminal", ["pwsh", "npm run dev"], 20),
           ("steam.exe", "Steam", ["Steam"], 15),
           ("eldenring.exe", "ELDEN RING", ["ELDEN RING"], 40)]
SITES = [("youtube.com", ["Corridor Crew reacts to VFX - YouTube", "Asmongold watches… - YouTube", "lofi hip hop radio - YouTube", "Were Child Stars EVER Really Happy? - YouTube", "But what is a neural network? - YouTube", "YouTube", "(1) YouTube", "Subscriptions - YouTube", "gta 6 trailer - YouTube", "Directors React to Bad & Great CGi #2 - YouTube"], 70),
         ("github.com", ["igobyharshy/GateKeeper: Gatekeeper", "Pull requests · GitHub"], 30),
         ("reddit.com", ["Reddit - The heart of the internet", "androiddev", "Compose 1.9 finally fixes lazy list jank : r/androiddev", "What's your design crit process? : r/UXDesign", "Finally beat Malenia after 80 tries : r/Eldenring", "r/popular"], 35),
         ("pinterest.com", ["Anime aesthetic wallpapers", "UI cards inspiration"], 20),
         ("x.com", ["Home / X", "(2) Home / X", "Material Design on X: \"M3 Expressive is here https://t.co/abc\" / X", "Figma on X: \"Config 2026 keynote recap\" / X", "Material Design (@materialdesign) / X"], 18),
         ("mail.google.com", ["Inbox (12) - Gmail"], 12),
         ("claude.ai", ["Claude"], 40),
         ("m3.material.io", ["Components – Material Design 3"], 15),
         ("dribbble.com", ["Dashboard UI on Dribbble"], 12)]
PHONE_APPS = [("com.instagram.android", "Instagram", 50), ("com.google.android.youtube", "YouTube", 45), ("com.whatsapp", "WhatsApp", 30),
              ("org.telegram.messenger", "Telegram", 15), ("com.spotify.music", "Spotify", 10), ("com.android.chrome", "Chrome", 12),
              ("com.google.android.apps.maps", "Maps", 6), ("com.reddit.frontpage", "Reddit", 20)]

# What the extension saves for a YouTube video: every name the channel goes by, one per line.
YT_CHANNELS = {"Corridor Crew reacts to VFX - YouTube": "Corridor Crew\n@CorridorCrew", "Asmongold watches… - YouTube": "Asmongold TV\n@AsmonTV\nUCQeRaTukNYft1_6AZPACnog",
               "lofi hip hop radio - YouTube": "Lofi Girl\n@LofiGirl", "Were Child Stars EVER Really Happy? - YouTube": "HealthyGamerGG\n@HealthyGamerGG",
               "But what is a neural network? - YouTube": "3Blue1Brown\n@3blue1brown"}
URLS = {"Corridor Crew reacts to VFX - YouTube": "https://www.youtube.com/watch?v=aaaaaaaaaa1", "Asmongold watches… - YouTube": "https://www.youtube.com/watch?v=aaaaaaaaaa2",
        "lofi hip hop radio - YouTube": "https://www.youtube.com/watch?v=jfKfPfyJRdk", "Were Child Stars EVER Really Happy? - YouTube": "https://www.youtube.com/watch?v=qNJAI2PQt5I",
        "But what is a neural network? - YouTube": "https://www.youtube.com/watch?v=aircAruvnKk", "YouTube": "https://www.youtube.com/", "(1) YouTube": "https://www.youtube.com/",
        "Subscriptions - YouTube": "https://www.youtube.com/feed/subscriptions", "gta 6 trailer - YouTube": "https://www.youtube.com/results?search_query=gta+6+trailer",
        "Directors React to Bad & Great CGi #2 - YouTube": "https://www.youtube.com/watch?v=P8yL0zkQ18E",
        "Reddit - The heart of the internet": "https://www.reddit.com/", "androiddev": "https://www.reddit.com/r/androiddev/",
        "Compose 1.9 finally fixes lazy list jank : r/androiddev": "https://www.reddit.com/r/androiddev/comments/1a1/compose/",
        "What's your design crit process? : r/UXDesign": "https://www.reddit.com/r/UXDesign/comments/1a2/crit/",
        "Finally beat Malenia after 80 tries : r/Eldenring": "https://www.reddit.com/", "r/popular": "https://www.reddit.com/r/popular/",
        "Home / X": "https://x.com/home", "(2) Home / X": "https://x.com/home",
        "Material Design on X: \"M3 Expressive is here https://t.co/abc\" / X": "https://x.com/materialdesign/status/1001",
        "Figma on X: \"Config 2026 keynote recap\" / X": "https://x.com/figma/status/1002", "Material Design (@materialdesign) / X": "https://x.com/materialdesign"}
events = []
def add(dev, source, start, secs, app=None, app_name=None, title=None, domain=None, url=None, yt_channel=None, seen=None):
    events.append(dict(id=str(uuid.uuid4()), user_id=UID, device_id=dev, source=source, app=app, app_name=app_name, title=title, domain=domain, url=url, started_at=iso(start), duration_s=int(secs),
                       yt_channel=yt_channel or (YT_CHANNELS.get(title) if source == "web" else None), seen=seen))

# Inside a phone app (Build 36) and its reels and posts counted (Build 53): pieces by part, whose, and one
# zero-length row per reel or post that stayed on screen. A separate random stream, so the rest stays as it was.
rin = random.Random(53)
INSIDE = {
    "com.instagram.android": [("reels", "reel", ["@cookingwithmo", "@studio.ghibli.fans", "@formula1", "@natgeo", "@kurzgesagt"], 6), ("home", "post", ["@natgeo", "@nasa", "@sam.hikes"], 3), ("messages", None, [], 1)],
    "com.reddit.frontpage": [("home", "post", ["r/GTA6", "r/androiddev", "r/UXDesign", "r/Eldenring", "r/interestingasfuck"], 5), ("community", "post", ["r/GTA6", "r/androiddev"], 3), ("post", None, ["r/GTA6", "r/UXDesign"], 2)],
    "com.google.android.youtube": [("shorts", "reel", ["MrBeast\n@MrBeast", "Kurzgesagt\n@kurzgesagt", "Mark Rober\n@MarkRober"], 4), ("home", "post", ["Corridor Crew\n@CorridorCrew", "3Blue1Brown\n@3blue1brown"], 2), ("video", None, ["Corridor Crew\n@CorridorCrew", "3Blue1Brown\n@3blue1brown"], 3)],
}
def add_inside(dev, start, secs, pkg, name):
    t, left = start, secs
    while left > 5:
        part, kind, whos, _ = rin.choices(INSIDE[pkg], weights=[x[3] for x in INSIDE[pkg]])[0]
        piece = min(left, rin.randint(30, 240))
        who = rin.choice(whos) if whos else None
        add(dev, "app", t, piece, app=pkg, app_name=name, url=f"app:{part}", title=None, yt_channel=who)
        if kind:
            # Reels go by every 8 to 20 s, posts every 5 to 15 s; each is counted at the moment it had been seen.
            at = t + dt.timedelta(seconds=rin.uniform(1.5, 6))
            while at < t + dt.timedelta(seconds=piece):
                add(dev, "app", at, 0, app=pkg, app_name=name, url=f"app:{part}", yt_channel=rin.choice(whos), seen=kind)
                at += dt.timedelta(seconds=rin.uniform(8, 20) if kind == "reel" else rin.uniform(5, 15))
        t += dt.timedelta(seconds=piece)
        left -= piece

for d in range(30, -1, -1):
    day = (NOW - dt.timedelta(days=d)).replace(hour=0, minute=0, second=0, microsecond=0)
    scale = random.uniform(0.6, 1.4) * (0.7 if day.weekday() >= 5 else 1.0)
    end_of_day = NOW if d == 0 else day + dt.timedelta(hours=24)
    # PC: 10:00-13:00, 14:30-19:00, 21:00-24:00
    for (h0, h1) in [(10, 13), (14.5, 19), (21, 23.9)]:
        t = day + dt.timedelta(hours=h0)
        stop = min(day + dt.timedelta(hours=h1), end_of_day)
        while t < stop:
            if random.random() < 0.55:
                app, name, titles, w = random.choices(PC_APPS, weights=[a[3] for a in PC_APPS])[0]
                secs = random.randint(60, 1500) * scale
                add(PC, "window", t, secs, app=app, app_name=name, title=random.choice(titles))
            else:
                dom, titles, w = random.choices(SITES, weights=[s[2] for s in SITES])[0]
                secs = random.randint(30, 900) * scale
                dev = VIV if random.random() < 0.85 else CHR
                add(dev, "web", t, secs, app="vivaldi.exe" if dev == VIV else "chrome.exe", app_name="Vivaldi" if dev == VIV else "Google Chrome", title=(tt := random.choice(titles)), domain=dom, url=URLS.get(tt, f"https://{dom}/"))
            t += dt.timedelta(seconds=secs + random.randint(20, 240))
    # Phone: bursts across the day
    for h in [7.5, 9, 13.2, 16, 19.5, 22.5, 23.4]:
        t = day + dt.timedelta(hours=h + random.uniform(-0.3, 0.3))
        if t >= end_of_day: continue
        for _ in range(random.randint(1, 4)):
            pkg, name, w = random.choices(PHONE_APPS, weights=[a[2] for a in PHONE_APPS])[0]
            secs = random.randint(40, 1100) * scale
            if pkg in INSIDE: add_inside(PHONE, t, secs, pkg, name)
            else: add(PHONE, "app", t, secs, app=pkg, app_name=name)
            t += dt.timedelta(seconds=secs + random.randint(5, 60))
    if d in (12, 11, 3):
        add(FF, "web", day + dt.timedelta(hours=18), 600, app="firefox.exe", app_name="Firefox", title="MDN Web Docs", domain="developer.mozilla.org", url="https://developer.mozilla.org/")

# usage_rows: what the server returns (events grouped per local day and item).
rows = {}
for e in events:
    t = dt.datetime.fromisoformat(e["started_at"].replace("Z", "+00:00")).astimezone(IST)
    k = (t.date().isoformat(), e["device_id"], e["source"], e["app"], e["app_name"], e["domain"], e["title"], e["url"])
    r = rows.setdefault(k, dict(day=k[0], device_id=k[1], source=k[2], app=k[3], app_name=k[4], domain=k[5], title=k[6], url=k[7], seconds=0, first_at=e["started_at"], last_at=e["started_at"], yt_channel=e.get("yt_channel"), yt_category=None))
    r["seconds"] += e["duration_s"]
    r["last_at"] = max(r["last_at"], e["started_at"])

def rule(field, value, op="contains", **kw): return dict(field=field, op=op, value=value, **kw)
cats = []
def cat(name, rating, color, rules, parent=None):
    c = dict(id=str(uuid.uuid4()), user_id=UID, parent_id=parent, name=name, rating=rating, color=color, rules=rules, position=len(cats), kind=None)
    cats.append(c); return c["id"]
cat("Social media", 2, "#e8710a", [rule("domain", "reddit.com"), rule("domain", "x.com"), rule("app", "com.instagram.android", "equals"), rule("app", "com.reddit.frontpage", "equals")])
v = cat("Video", 3, "#d50000", [rule("domain", "youtube.com"), rule("app", "com.google.android.youtube", "equals")])
cat("VFX breakdowns", 7, "#7c4dff", [rule("title", "Corridor")], parent=v)
cat("Games", 2, "#1e8e3e", [rule("app", "eldenring.exe", "equals"), rule("app", "steam.exe", "equals")])
cat("Messaging", 5, "#0b57d0", [rule("app", "Discord.exe", "equals"), rule("app", "com.whatsapp", "equals"), rule("app", "org.telegram.messenger", "equals")])
cat("Email & calendar", 6, "#455a64", [rule("domain", "mail.google.com")])
cat("Development", 8, "#1a73e8", [rule("app", "Code.exe", "equals"), rule("app", "WindowsTerminal.exe", "equals"), rule("domain", "github.com"), rule("domain", "claude.ai")])
cat("Design", 8, "#c2185b", [rule("app", "Figma.exe", "equals"), rule("domain", "m3.material.io"), rule("domain", "dribbble.com"), rule("domain", "pinterest.com", **{"and": [rule("page", "UI")]})])
cat("Music", 6, "#6a9f5b", [rule("app", "Spotify.exe", "equals"), rule("app", "com.spotify.music", "equals")])

settings = dict(user_id=UID, display_name="Home PC", timezone="Asia/Calcutta", day_start_minute=240,
                goals={"screenMinutes": 360, "distractingMinutes": 60}, protection={"method": "none"},
                strict={"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "typingWords": 30, "unlockMinutes": 15, "hasPin": False,
                        "schedule": {"on": True, "days": [True] * 5 + [False, False], "from": 600, "to": 1140}},
                appearance={"theme": "light", "accent": "purple"}, uncategorized_rating=5,
                distractions={"youtube": {"on": True, "feed": True, "homeToSubs": True, "shorts": True, "sidebar": True, "comments": True, "autoplay": True, "endscreen": True},
                              "instagram": {"on": True, "reels": True, "explore": True},
                              "reddit": {"on": True, "joinedOnly": True, "popular": True, "news": True, "explore": True, "votes": True},
                              "twitter": {"on": True, "following": True, "grok": True, "premium": True, "counts": True, "ads": True, "trends": True},
                              "adult": {"on": True, "safeSearch": True, "redditNsfw": True}})

def cfg(**kw):
    base = dict(days=[True] * 7, **{"from": 0, "to": 0}, allowanceMinutes=0, resetMinute=0, activeOnly=True, block=[], allow=[])
    base.update(kw); return base
block_sets = [
    dict(id=str(uuid.uuid4()), user_id=UID, name="YouTube rabbit holes", enabled=True, position=0, config=cfg(allowanceMinutes=30, block=[rule("ytChannel", "@AsmonTV", "equals", label="Asmongold TV"), rule("domain", "youtube.com", **{"and": [rule("page", "shorts")]})]
        + [rule("ytChannel", h, "equals", label=n) for n, h in [("Dr. K Out of Context", "@DrKOutOfContext"), ("Michael Reeves", "@MichaelReeves"), ("MrBeast", "@MrBeast"), ("The Critical Drinker", "@TheCriticalDrinker"),
            ("The Deshbhakt", "@TheDeshbhakt"), ("JK", "@JK"), ("Boxing Game", "@BoxingGame"), ("Raj Shamani", "@RajShamani"), ("Louis Rossmann", "@rossmanngroup"), ("LegalEagle", "@LegalEagle"),
            ("Man Carrying Thing", "@ManCarryingThing"), ("MegaLag", "@MegaLag"), ("penguinz0", "@penguinz0"), ("Coffeezilla", "@Coffeezilla"), ("DJ Peach Cobbler", "@DJPeachCobbler")]]
        + [rule("url", "youtube.com/@DJPeachCobbler", "prefix"), rule("ytCategory", "Movies", "equals"), rule("ytCategory", "Trailers", "equals"), rule("domain", "reddit.com", "equals"), rule("title", "reaction"), rule("page", "drama")],
        allow=[rule("ytChannel", "@3blue1brown", "equals", label="3Blue1Brown")])),
    dict(id=str(uuid.uuid4()), user_id=UID, name="Anime on Pinterest", enabled=False, position=1, config=cfg(days=[True] * 5 + [False, False], **{"from": 540, "to": 1080}, block=[rule("domain", "pinterest.com", **{"and": [rule("page", "anime")]})])),
]
now_ms = int(NOW.timestamp() * 1000)
def pp(i, name, items, conds, paused=None):
    data = dict(id=f"p{i}", name=name, mode="BLOCK", icon="folder", items=items, conditions=conds, pausedUntil=paused, createdAt=now_ms - 9 * 86400000, updatedAt=now_ms - i * 3600000)
    return dict(device_id=PHONE, id=f"p{i}", user_id=UID, data=data, position=i - 1, updated_ms=data["updatedAt"], updated_by="phone", deleted=False)
T = dict(browsersOn=True, disabledBrowsers=[], socialOn=True, disabledSocial=[], customApps=[], disabledCustomApps=[])
phone_profiles = [
    pp(1, "Short videos", [{"type": "sections", "sections": [{"sectionId": "ig_reels", "redirect": "BLOCK_SCREEN"}, {"sectionId": "yt_shorts", "redirect": "BLOCK_SCREEN"}]}], [{"type": "time", "ranges": [{"startMinute": 540, "endMinute": 1080}], "days": [1, 2, 3, 4, 5]}]),
    pp(2, "Games", [{"type": "apps", "packages": ["com.supercell.clashroyale", "com.chess"]}, {"type": "keywords", "words": ["speedrun", "gameplay"], "targets": T}], [{"type": "usage_limit", "minutes": 45, "perHour": False, "days": [1, 2, 3, 4, 5, 6, 7], "warnMinutesBefore": 5}]),
    pp(3, "Creators I avoid", [{"type": "keywords", "words": ["Daily Drama", "Prank Kings", "Rage Reacts"], "targets": T}], [], paused=4_000_000_000_000_000),
]

json.dump(dict(uid=UID, now=NOW.isoformat(), devices=devices, events=events, usage_rows=list(rows.values()), categories=cats, settings=settings,
               block_sets=block_sets, phone_profiles=phone_profiles), open(__import__("os").path.join(__import__("os").path.dirname(__file__), "fixture.json"), "w"))
print(len(events), "events,", len(rows), "rows")
