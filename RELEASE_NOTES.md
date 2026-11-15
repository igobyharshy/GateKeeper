## Gatekeeper 0.3.0 · build 3

Blocking rebuilt the way NopoX does it.

- **No more "Gatekeeper isn't responding".** Screen checks run on a background thread and ask Android for specific text or views. They no longer walk the whole screen on the main thread.
- **The block screen with its countdown shows every time.** It's now an accessibility overlay drawn on top of everything, so Android can't hold it back the way it could hold back an activity. Back doesn't close it; Close unlocks after the countdown.
- **Title-based keywords in Settings.** A keyword such as "admin" now closes Settings pages whose title contains it, like "Device admin apps" or "Activate device admin app?". You can turn this off in Keywords › Settings pages.
- **Keywords match whole words.** "admin" no longer matches "badminton". Keywords are checked in the address bar, the page title and visible text in browsers, social apps and your own apps.
- **The Apps picker stays smooth with hundreds of apps.** Icons load in the background and the list is lazy.
- **"Warn me 5 min before" now sends a notification** before a usage limit blocks.
- Unit tests for the rule engine (apps, keywords, Settings titles, websites, sections, allow-only, Strict Mode) run on every build.
