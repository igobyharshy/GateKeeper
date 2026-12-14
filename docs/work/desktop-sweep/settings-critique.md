# Settings (desktop): critique

⚠️ DEGRADED: single-context (no sub-agents). Assessment A inline from the delta, code and shots (1280, 900). Assessment B: `impeccable detect --json` on `pages/Settings.tsx`, `pages/Categories.tsx`: `[]`.

Brief: `settings-delta.md`. Mode: Operate. Ranked.

| # | P | Finding | Why |
| --- | --- | --- | --- |
| 1 | P1 | **Save buttons**: the Categories editor (Save + "Saved" toast) and the device dialog (Save / Cancel) | The owner's rule: no Save buttons; a forgotten Save loses work |
| 2 | P1 | **Private tabs can't be set on a PC** (the phone has it; the PC is where private tabs happen) | A shared setting missing on the device it matters most |
| 3 | P1 | Removing a device (and its history) happens **without asking**; removing a background app or deleting a category has **no Undo** | Irreversible data loss on a mis-click |
| 4 | P2 | The pause card says **"Phones"** although the PC now pauses too | The product contradicts itself |
| 5 | P2 | A **dialog** to rename a device | No pop-ups for core flows on a PC |
| 6 | P2 | **Failed saves** are silent or raw database text | Say what happened and what to do |
| 7 | P2 | Section list says nothing about what's set; "General" is a junk drawer (day start + name) | Names say what things are; the phone fixed this |
| 8 | P2 | Different words from the phone in Notifications, Tracking, Account, downloads | Identical copy |
| 9 | P3 | A device not synced for 9 days looks like any other | The phone flags it |
| 10 | P3 | Devices list loads empty, then fills | Controls never move |
| 11 | P3 | Theme buttons aren't a radio group for screen readers | Accessibility |

Scores (before): section list 7, Your day/General 7, Devices 6, Tracking 6.5, Blocking 7.5, Notifications 7.5, Appearance 8.5, Account 7, Categories 6.5.
