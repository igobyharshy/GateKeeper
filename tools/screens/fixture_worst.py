"""The worst case for the phone Dashboard (dashboard round 2), built on fixture.json. Writes fixture_worst.json.

- 10 devices (computers, phones and a browser of its own), generic names, one very long name
- 7 top-level categories, one per rating step (Brain rot … Great)
- a very long app name
- an empty day (29 Nov 2026 tracked nothing) and a day with data from one phone only (28 Nov)
No real data: names are generic ("Computer", "Phone", "Phone 2").
Use: python3 fixture.py && python3 fixture_worst.py; then GK_FIXTURE=fixture_worst.json python3 shoot.py …
"""
import copy, json, os, random, uuid, datetime as dt

HERE = os.path.dirname(__file__)
FX = json.load(open(os.path.join(HERE, "fixture.json")))
random.seed(11)
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
NOW = dt.datetime.fromisoformat(FX["now"])
UID = FX["uid"]
fx = copy.deepcopy(FX)

def iso(t): return t.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")
def at(e): return dt.datetime.fromisoformat(e["started_at"].replace("Z", "+00:00")).astimezone(IST)

# Generic names for the fixture's own machines.
byid = {d["id"]: d for d in fx["devices"]}
PC = fx["devices"][0]["id"]; PHONE = fx["devices"][4]["id"]
byid[PC]["name"] = "Computer"
byid[PHONE]["name"] = "Phone"
fx["settings"]["display_name"] = "Computer"

# Eight more machines: 10 in all (browsers folded into their computer don't count).
EXTRA = [("windows", "Computer 2"), ("android", "Phone 2"), ("android", "Phone 3"), ("windows", "Laptop"),
         ("android", "Tablet"), ("windows", "Computer in the upstairs study next to the window"), ("android", "Phone 4")]
extra_ids = []
for i, (kind, name) in enumerate(EXTRA):
    did = str(uuid.UUID(int=100 + i))
    extra_ids.append((did, kind))
    fx["devices"].append(dict(id=did, user_id=UID, kind=kind, name=name, platform="Android 16" if kind == "android" else "Windows 11",
                              app_version="Build 39" if kind == "android" else "8.0.0", last_seen_at=iso(NOW - dt.timedelta(hours=i)), created_at="2026-11-05T00:00:00Z",
                              parent_id=None, browser=None, browser_name=None, link_manual=False, meta={}))

LONG_APP = ("com.example.extremelylongname", "Extremely Long Application Name For Testing Every Overflow Edition")
PHONE_APPS = [("com.instagram.android", "Instagram"), ("com.whatsapp", "WhatsApp"), ("com.google.android.youtube", "YouTube"), LONG_APP,
              ("com.duolingo", "Duolingo"), ("com.android.chrome", "Chrome")]
PC_APPS = [("Code.exe", "Visual Studio Code"), ("Discord.exe", "Discord"), ("eldenring.exe", "ELDEN RING"), ("Figma.exe", "Figma"), ("Kindle.exe", "Kindle")]

def add(dev, start, secs, app, name):
    fx["events"].append(dict(id=str(uuid.uuid4()), user_id=UID, device_id=dev, source="app" if "." in app and not app.endswith(".exe") else "window",
                             app=app, app_name=name, title=name if app.endswith(".exe") else None, domain=None, url=None, started_at=iso(start), duration_s=int(secs), yt_channel=None))

for d in range(30, -1, -1):
    day = (NOW - dt.timedelta(days=d)).replace(hour=0, minute=0, second=0, microsecond=0)
    end = NOW if d == 0 else day + dt.timedelta(hours=24)
    for j, (did, kind) in enumerate(extra_ids):
        for _ in range(random.randint(1, 3)):
            t = day + dt.timedelta(hours=random.uniform(6, 23))
            if t >= end: continue
            app, name = random.choice(PHONE_APPS if kind == "android" else PC_APPS)
            add(did, t, random.randint(120, 1500) / (1 + j * 0.3), app, name)
    # The long name on the main phone, every day.
    t = day + dt.timedelta(hours=20.2)
    if t < end: add(PHONE, t, 1300, *LONG_APP)

# 29 Nov: nothing tracked. 28 Nov: only the main phone. (Days start at 4 AM, day_start_minute 240.)
def local_day(e):
    t = at(e) - dt.timedelta(minutes=fx["settings"]["day_start_minute"])
    return t.date().isoformat()
fx["events"] = [e for e in fx["events"] if local_day(e) != "2026-11-29" and not (local_day(e) == "2026-11-28" and e["device_id"] != PHONE)]

# Seven top-level categories, one per rating step, all used.
cats = [c for c in fx["categories"] if c["parent_id"] is None]
for c, r in zip(cats, [0, 2, 4, 5, 6, 8, 10]):
    c["rating"] = r
fx["categories"] = [c for c in fx["categories"] if c["parent_id"] is not None or c in cats[:7]]
dev = next(c for c in cats if c["name"] == "Development")
dev["rules"] = dev["rules"] + [dict(field="app", op="equals", value="com.duolingo"), dict(field="app", op="equals", value="Kindle.exe")]

rows = {}
for e in fx["events"]:
    k = (at(e).date().isoformat(), e["device_id"], e["source"], e["app"], e["app_name"], e["domain"], e["title"], e["url"])
    r = rows.setdefault(k, dict(day=k[0], device_id=k[1], source=k[2], app=k[3], app_name=k[4], domain=k[5], title=k[6], url=k[7], seconds=0,
                                first_at=e["started_at"], last_at=e["started_at"], yt_channel=e.get("yt_channel"), yt_category=None))
    r["seconds"] += e["duration_s"]
    r["last_at"] = max(r["last_at"], e["started_at"])
fx["usage_rows"] = list(rows.values())
json.dump(fx, open(os.path.join(HERE, "fixture_worst.json"), "w"))
print(len(fx["devices"]), "devices,", len(fx["events"]), "events,", len([c for c in fx["categories"] if c["parent_id"] is None]), "top-level categories")
