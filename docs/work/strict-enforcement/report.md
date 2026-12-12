# Strict Mode enforcement (P0): report

Branch `strict-enforcement`. Line references point at Build 39 (`126e4eb`) unless marked "now".

## Your claims, checked against the code

| # | Claim | Verdict |
|---|---|---|
| 0 | With Strict on and locked (on the phone), a profile can be turned off, adult content turned off, other things changed, and you can sign out | **True** when the lock is the phone's own. Reproduced: 17 of 26 web checks failed (`web-lock-before.txt`), including sign-out and device removal. |
| 1.1 | `useStrict()` returns only the computers'/browsers' state and every gate uses it | **True.** `web/src/strict.tsx:33-44` reads only `settings.strict`. The gates in ProfileEditor, Profiles, BlockingPhone, Distractions, Categories(+Phone), Settings(+Phone), ProfileTransfer and activity/Where all used it. |
| 1.1 | The database accepts the write while only the phone is locked | **True** (read-only check): `strict_locked_for` reads only `settings.strict`. |
| 1.2 | `usePauseLocked()` already combines both, but only for the pause | **True** (`web/src/blocking/prefs.ts:30`). |
| 1.3 | Hide distractions turned off elsewhere reaches a locked phone | **True** (`ProfileSync.kt:137`, `it.id != HIDE_ID`). |
| 1.3 | `mergeItems` returns the incoming item for types it doesn't list | **Not quite:** all 7 item types were listed; `else -> a` was unreachable. The real item gaps were inside the types: keyword places (`targets`) and section redirects came from the account (`ProfileSync.kt:142-148`), so they could loosen. |
| 1.3 | Fields beyond rules and conditions unaudited | **True, and worse than "unaudited":** allow-only switched off, and apps added to an allow-only list, reached the phone. Conditions went the other way: they were frozen while locked (`ProfileSync.kt:135`), so a *tightening* (a lower allowance, wider hours, more days, a removed condition) never arrived. |
| 1.3 | `adult` protected | **True.** |
| 1.3 | Tracking settings applied even while locked | **True** (`ProfileSync.kt:96-101`). Kept as is; see D5. |
| 1.4 | A locked computer set refuses edits from the phone's UI too | **True** (the guards key on the account). Kept; see D1. |
| 1.5 | `STRICT_LOCKS` is the spec | Used as such. |
| extra | The desktop Blocking list's profile switches weren't disabled at all, even under the computers' lock (the database refused, a toast said so) | Found and fixed (`web/src/pages/Profiles.tsx:78`). |
| extra | The profile editor showed the "Take a breath" 10-second pause, then let you in, while the phone was locked | Same root cause; fixed by A. |
| note | Your test list calls "hours or days **widened**" a loosening | In Gatekeeper, hours and days are when a profile *blocks*, so **narrowing** them loosens and widening tightens. The tests assert that (narrowed: held; widened: taken). The web editor already treats it that way (a day that's on can't be switched off while locked). |

## Root cause

Two separate holes:

1. **Web:** one hook, `useStrict()` (`web/src/strict.tsx:33`), answered "is it locked?" for the computers only. Inside the phone app the same web app writes straight to Supabase, the database doesn't know the phone is locked, so nothing stopped it.
2. **Phone sync:** `keepWhileLocked` (`ProfileSync.kt:131-150`) protected rules and active state, but not Hide distractions, keyword places, section redirects, allow-only or the allow-list. It also froze conditions, which blocked tightening.

## What changed

- **Tests** (`18656fe`): `app/src/test/.../StrictSyncTest.kt` (37 cases), `tools/screens/strict_lock.py` (28 checks) and `web/test/strictLock.test.ts` (13). The before output is in this folder.
- **A** (`502e6fe`, polish in the last web commit): `useLock()` in `web/src/strict.tsx` (now), with pure logic in `web/src/strictLock.ts`. In the phone app, Strict Mode counts as locked when the phone's own lock is on (bridge `info()`, re-read every 15 s, on focus/visibility and the moment the phone's Strict state changes) or when the computers' lock is on. Elsewhere only the computers' lock counts.
  - Every protected control uses it.
  - Disabled controls carry "Strict Mode is on. Unlock it to change this." (`title` + `aria-description`).
  - The banner covers the phone's lock, and its Unlock opens the phone's Strict Mode screen.
  - Nothing is hidden: the device Remove button now stays (disabled) and the New category button stays (disabled, solid).
- **B** (in `502e6fe`): `OtherLockNote`, one line under the banner slot in the profile editor and Hide distractions: "Your phone is locked. It keeps blocking until you unlock it there." (It names the phone when you have several, and counts them when more than one is locked.) The edit is allowed.
- **C** (`aee308c`): `cloud/LockedMerge.kt`, pure Kotlin, replaces `keepWhileLocked`.
  - Per field, the stricter of the phone's and the account's version: rules union, keyword places, section redirects; conditions by kind, where none is the strictest. That covers allowance, opens, hours, days and Wi-Fi.
  - Allow-only list: intersection. Mode switches wait.
  - Hide distractions is held like any profile.
  - A profile that was already off on the phone takes the account's version as it is.
  - After any way out of the lock (unlock, partner, timer), the accessibility service syncs within 15 s; it no longer waits for the next 10-minute sync. The page refreshes its lock state at once.
- **D** (`8db40e6`): `db-options.md`. Nothing applied to the database.

## Decisions for you (D)

**D1 · Account-wide or per-device lock for computers and browsers.**

- *Today, account-wide:* while the computers are locked, every device, your phone included, is refused. Simple, and enforced by the database. It costs your rule 2, because a free phone can't edit while a PC is locked.
- *Per-device:* each computer and browser would need its own lock in the database, plus a way to know which device writes (the same header problem as D2). That means more moving parts, and the extension and the Windows app would need to identify themselves.

Recommendation: keep account-wide for computers and browsers. They share one Strict Mode by design, and the stricter behaviour fails safe. Unchanged in this branch.

**D2 · Should the database know a phone is locked?** See `db-options.md`. My recommendation is option 2 (a per-device lock table plus a device header from the phone app). It holds the line against tapping around the app, though not against a determined script. I would not take option 1 (any locked phone locks the account): it breaks rule 2, and a lost phone locks you out.

**D3 · Native protections** (read from `engine/SettingsGuard.kt`, `service/GatekeeperAccessibilityService.kt:396`, `admin/GatekeeperDeviceAdmin.kt`, `ui/screens/Strict.kt:610-650`). All of them work only while Gatekeeper's accessibility service is running and Strict Mode is locked.

| Protection | Enforced? | How / when |
|---|---|---|
| Turning Gatekeeper's accessibility service off in Settings | Yes, by default | The guard closes the Accessibility screens that list Gatekeeper ("Settings protection: bypass screens", the default). It matches English screen titles and the app's name, so other languages and OEM layouts are not verified. Gatekeeper's own service detail page is caught only if its title or header is the app's name. **Check on your phone.** |
| Uninstall | Yes, by default (`preventUninstall`) | Device admin (asked for right after Strict turns on), and the package installer screen naming Gatekeeper is closed. Without admin granted, only the installer-screen guard works. |
| Force stop / disable | Yes, by default (`blockOwnAppInfo`) | Gatekeeper's App info page is closed. |
| Device admin switched off | Yes | The admin screens are closed. `onDisableRequested` warns while locked (Android still allows it if reached). |
| Notification shade / quick settings | Off by default (opt-in switch) | Closed with Back while locked. |
| Recents | Off by default (opt-in) | Sent Home. |
| Split screen, power menu | Off by default (opt-in) | As named. |
| Safe-mode reboot, ADB, accessibility shortcut | Not covered | Android doesn't let an app stop these. |

Nothing was plainly broken, so nothing native was changed besides the sync trigger.

**D4 · Quick Strict** (there is no `docs/work/blocking-r3/`, so this is in general terms). For it to be enforceable, it must:

1. Live in the device's own lock: phone Strict state, or `settings.strict` for computers. Then `useLock()`, `LockedMerge` and the database guards see it with no new paths.
2. Report its end time with the lock: `meta.strict.unlockedUntil` or a `lockedUntil`, so other devices' notes are right.
3. Not be a separate flag that only the UI reads. That is exactly this bug.

**D5 · Tracking settings on a locked phone.** `STRICT_LOCKS` doesn't list tracking, and turning tracking off doesn't unblock anything. So I left it as is: the account's tracking settings still apply while locked. If you want "trustworthy usage" protected too, hold `calls`, `media` and `inApps` on while locked (a three-line change in `ProfileSync.run`).

**D6 · Mode switches on a locked phone.** Switching a profile between Blocking and Allow-only waits for the unlock in both directions: each direction unblocks some apps.

## What to check on your phone (Build after this branch)

Strict Mode on and locked on the phone; computers not locked.

| # | Do | Expect |
|---|---|---|
| 1 | In the phone app: turn off a profile, delete a rule, turn off adult content, turn off a Hide distractions switch, edit a category, remove a device, sign out | Each control is dimmed with a lock and won't act. Profile editor, Hide and Categories show "Strict Mode is on" with Unlock, which opens the phone's Strict Mode screen. Devices says "Strict Mode is on, so devices can't be removed now." Account says "Strict Mode is on. Unlock it to sign out." Adding (new profile, new rule, switching something *on*) still works. |
| 2 | On the PC (Strict off), turn off a profile and adult content | Allowed. The PC's profile page shows "Your phone is locked. It keeps blocking until you unlock it there." The phone still blocks both after 10 minutes. Unlock the phone: within about 15 s (the app syncs on unlock) the phone drops them. |
| 3 | Same with a Hide distractions switch, and with a rule removed | Same as 2. |
| 4 | On the PC, add a new profile, or a rule to an existing one | The phone takes it at the next sync (open the app to sync now), while still locked. |
| 5 | Strict on the computers instead (phone unlocked); edit from the phone app | Refused: controls are disabled in the phone app as well, with the banner's Unlock leading to the computers' unlock. |
| 6 | Android Settings › Accessibility › Gatekeeper, and uninstalling, while locked | The screen closes back. Uninstall is refused (device admin) or the installer closes. Report any screen that stays open, with its title (non-English titles aren't covered). |
