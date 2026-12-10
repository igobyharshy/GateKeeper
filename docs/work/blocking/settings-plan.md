# Settings → Blocking (shape, round 3)

Owner's ask: move the 10-second pause off the Blocking page into Settings; hide "Hide distractions"
on phones by default, with a setting that shows it again. Mode: Operate (settings).

- **Job:** someone tuning how blocking behaves, not blocking something right now. The Blocking page
  stays about what's blocked (Strict, profiles, adult content); how it behaves lives in Settings.
- **Where:** a new **Blocking** section in Settings, next to Tracking. "Tracking" keeps its name
  (it's what it is); the phone list's group "Your time" becomes **"Tracking and blocking"** so the
  new row belongs: Your day, Categories, Tracking, Blocking. Desktop gets the same section in its nav,
  a "Phones" card like Tracking's, since both settings act on phones.
- **Rows** (auto-save, switches):
  - *Before changes* → **10-second pause**, on by default. Same lines as before. Turning it off
    waits for the pause; while Strict Mode is locked it is greyed with "Strict Mode is locked, so this
    stays as it is". Behaviour unchanged.
  - *On phones* → **Hide distractions on phones**: off by default. Off: "Not on the Blocking page.
    What you chose still works." On: "Shown on the Blocking page".
- **Blocking page on phones:** no pause section; no Hide distractions section unless switched on.
  Computers keep their Hide distractions section. Hiding is display only: every switch keeps working
  (the phone app does part of YouTube, Instagram and Twitter; browsers do all of it). Links to
  `/blocking/hide/<site>` still open.
- **Stored** in `settings.protection` next to `pause` (`distractionsOnPhones`, off unless true). It
  syncs, so every phone agrees; no migration (jsonb). Not in `settings.distractions`, whose Strict
  guard would refuse turning it off while locked.
- **Assumption (marked):** the owner's "maybe rename Tracking" is answered by a new section plus the
  group rename, not by renaming Tracking itself.
