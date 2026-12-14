# Settings (desktop): shape

- **Section list** (left, 272): the phone's groups as labels, each section a two-line row (`pnav-row`: icon, name, what's set), the phone's lines from one hook (`useSettingsSummary`, used by the phone's Settings home too). "General" becomes **Your day**; Categories still opens its page.
- **Your day**: day start (PC time field). **Account**: Your name (saves on leaving the field) + help line, Signed in as, Sign out → a question first.
- **Devices**: rows as now; clicking one opens it **in place** under the row (name field that saves as you type, Runs on, detail, Remove device). Remove asks first (phone words). Stale sync in the error colour. Skeleton rows while loading; "No devices yet".
- **Tracking**: On phones · In browsers (Private tabs) · On computers (Visible / Running inline, remove with Undo, Add a PC app).
- **Blocking**: "Before changes". **Notifications**: the phone's words in the same Segs.
- Each section shows the phone's `SaveError` banner (Try again) when a save fails.
- **Categories editor**: no Save. The phone's writer moves into a shared hook (`useCategoryDraft`): changes save 400 ms after the last one; a new category is created once named; delete keeps the PC's question and adds the phone's Undo.
