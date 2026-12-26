"""Strict Mode per computer: the list on a phone, a computer's page, and the PC pane with one tab per device.

Usage: python3 strict_pcs.py OUTDIR
Needs the preview server on :4173 and fixture.json (see README.md). The old account-wide Strict Mode is off here,
as after the change; Home PC is on (locked at certain hours) and Firefox, a browser on its own, is off.
"""
import os, sys, uuid
from playwright.sync_api import sync_playwright
import shoot as S
from shoot import shoot, FX

PC, FF = str(uuid.UUID(int=11)), str(uuid.UUID(int=14))
SCHED = {"on": True, "days": [True] * 5 + [False, False], "from": 600, "to": 1140}
BASE = {
    "settings": [dict(FX["settings"], strict={"enabled": False})],
    "strict_computers": [
        {"device_id": PC, "strict": {"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15, "schedule": SCHED}},
        {"device_id": FF, "strict": {"enabled": False}},
    ],
}
LOCKED = dict(BASE, strict_computers=[{"device_id": PC, "strict": {"enabled": True, "method": "cooldown", "cooldownMinutes": 15}}, {"device_id": FF, "strict": {"enabled": False}}])
LEGACY = dict(BASE, settings=[dict(FX["settings"], strict={"enabled": True, "method": "cooldown", "cooldownMinutes": 15})])

if __name__ == "__main__":
    out = sys.argv[1]
    S.OUT = out
    os.makedirs(out, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        class P: new_context = b.new_context
        shots = [
            ("strict", "/blocking/strict", 1440, dict(fx_override=BASE, desktop_id=PC, height=900, suffix="_desktop")),
            ("strict", f"/blocking/strict?d={FF}", 1440, dict(fx_override=BASE, desktop_id=PC, height=900, suffix="_desktop_ff")),
            ("strict", "/blocking/strict", 1440, dict(fx_override=LOCKED, desktop_id=PC, height=900, suffix="_desktop_locked")),
            ("strict", "/blocking/strict", 1440, dict(fx_override=LEGACY, height=900, suffix="_browser_legacy")),
            ("blocking", "/blocking", 1440, dict(fx_override=LOCKED, desktop_id=PC, height=900, suffix="_desktop_locked")),
            ("strict", "/blocking/strict", 400, dict(fx_override=BASE, embed=True)),
            ("strict", f"/blocking/strict?d={PC}", 400, dict(fx_override=BASE, embed=True, suffix="_pc")),
            ("blocking", "/blocking", 400, dict(fx_override=BASE, embed=True)),
            ("strict", "/blocking/strict", 1440, dict(fx_override=BASE, desktop_id=PC, height=900, dark=True, suffix="_desktop")),
        ]
        for name, path, w, kw in shots:
            print(shoot(P, name, path, w, **kw))
        b.close()
