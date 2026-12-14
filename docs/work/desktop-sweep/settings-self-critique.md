# Settings (desktop): self-critique

One round (each score at 9 or above after it). Screens: `shots/settings/`, flows: `tools/screens/desktop_settings_flows.py`.

| Part | Before | After | What changed / what's left |
| --- | --- | --- | --- |
| Section list | 7 | 9 | The phone's groups and two-line rows from one hook (`useSettingsGroups`); "Your day"; the lines are blank until loaded, so nothing jumps |
| Your day | 7 | 9 | Day start only, the PC's time field; the name moved to Account (as on the phone) |
| Devices | 6 | 9 | Opens in place (no dialog); name saves as you type; Runs on; Remove asks first in the phone's words; stale sync in the error colour; skeleton rows; "No devices yet"; whole download cards are links. Round 1 fix: browser rows overflowed by 16 px → border-box row |
| Tracking | 6.5 | 9 | On phones / In browsers (Private tabs, new on the PC) / On computers; phone words; remove has Undo; Add a PC app is a row |
| Blocking | 7.5 | 9 | "Before changes" (the pause isn't phone-only) |
| Notifications | 7.5 | 9 | The phone's choices: Off / In the app / Notification, and its lines |
| Appearance | 8.5 | 9 | Theme is a radio group; save errors shown |
| Account | 7 | 9 | Your name (saves itself, "Partners see this name"), Signed in as, Sign out asks first, worded for the Windows app or the browser. Round 1 fix: a "You" heading clashed with the field's label → removed |
| Categories | 6.5 | 9 | No Save: the phone's writer in a shared hook (`useCategoryDraft`); new category exists once named; delete keeps the question and adds Undo; locked = inert |

Left for the backlog: the Devices skeleton shows 3 rows on a first visit (CLS 0.011 at 1280 for 5 devices; later visits remember the count, as on the phone).
