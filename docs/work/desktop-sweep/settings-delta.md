# Settings: phone vs desktop delta

Inventory (14 Dec 2026). Phone: `mobile.py` 412 embed, light and dark, `settings`, every `set-*` page and `categories` (scratchpad `set-before-phone/`). Desktop: `sweep.py` at 1280 and 900 (`set-before-desk/`). Code: `pages/Settings.tsx` (desktop sections), `pages/SettingsPhone.tsx` + `settings/*` (phone screens), `pages/Categories.tsx` vs `pages/CategoriesPhone.tsx` + `settings/categories/*`.

The PC already has the right shape (a section list beside the section; Categories as a tree beside its editor). The gap is the phone's Build 38–43 settings work: grouped sections with what's set in each, words reviewed for a new user, **no Save buttons**, nothing removed without Undo, private tabs, and save errors that say what to do.

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 1 | Sections in three groups (Tracking and blocking · Devices and partners · You), each row says what's set ("Starts at 4:00 AM", "5 devices", "Light · Purple") | One flat list of icons and names; "General" holds the day start and your name | **Port** the groups, names and summary lines (one shared hook) into the PC's section list (the profile editor's two-line nav rows) |
| 2 | **Your day**: day start only | "General": day start + "Your name" | **Port** (name moves to Account). The PC keeps its time field (a PC picker beats a phone sheet) |
| 3 | **Account**: "Your name / Partners see this name", Signed in as, Sign out asks first; locked: "Strict Mode is on. Unlock it to sign out." | Email + Sign out at once; own locked wording | **Port** (name field, words, the question before signing out, in the PC's words: "this computer") |
| 4 | **Devices**: tap one → name (saves as you type), Runs on, detail, Remove device → "Remove Pixel 9a? Its history is deleted…"; stale sync in the error colour; skeleton; "No devices yet" | ✎ opens a dialog with **Save / Cancel**; Remove without asking; stale sync looks fresh | **Port** as rows that open **in place** (no dialog, no Save); Remove asks (destructive, can't be undone) |
| 5 | Add a device: the phone's lines ("…Unzip, then add it on the browser's Extensions page.") | Old line ("Load unpacked with Developer mode on") | **Port** the words; the PC keeps its download cards |
| 6 | **Tracking**: On phones · **In browsers: Private tabs** · On computers; shorter lines | No Private tabs switch at all; "Phones" / "Count in the background" | **Port** (the switch is shared settings; the PC can't change it today) |
| 7 | Background PC apps: "Counts while visible / running"; removing one has **Undo** | Visible / Running mini switch (PC form) with tooltips; remove at once | **Port** Undo and the words; keep the inline Visible / Running (desktop form) |
| 8 | **Blocking**: "Before changes" · 10-second pause | Card titled "Phones" (wrong since the PC got the pause in this sweep) | **Port** |
| 9 | **Notifications**: "Off / In the app / Notification", short lines | "Off / In Gatekeeper / Phone too", long lines | **Port** the words |
| 10 | Appearance: theme as a radio group (aria), 12 colours | Same look, theme buttons aren't a radio group | **Port** the semantics |
| 11 | A failed save: a banner with Try again (`SaveError`) | Silent (General) or raw text in a toast | **Port** |
| 12 | **Categories editor saves as you change it**; a new one exists once it has a name; delete has Undo | **Save** button; "Saved" toast; delete without Undo | **Port** the same writer (one shared hook, phone and PC) |
| 13 | This phone (permissions, block screen, browsers, floating timer) | — | **Does not apply** (phone-only) |
| 14 | Day start as a time sheet; pick sheets | Native time field, selects | **Does not apply** (PC form kept) |
