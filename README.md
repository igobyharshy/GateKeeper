# Gatekeeper

An Android blocker for apps, keywords, websites and in-app sections (Reels, Shorts, Status…), with profiles, conditions and Strict Mode. Everything runs on the phone. Screen text is matched in memory and never stored or sent anywhere.

> Status: **0.1, first build.** The whole feature set is wired up end to end, but it hasn't been compiled or run on a device yet. Expect a round of fixes on the first build.

## Features

- **Profiles**: folders of rules. Each one has *what it blocks* (items) and *when it blocks* (conditions). They can be paused, duplicated and deleted from the ⋮ menu.
- **Items**
  - **Keywords**: matched against on-screen text, window titles and the browser address bar. Browsers and Social media are on by default; you can switch apps off one by one or add your own.
  - **Apps**
  - **Websites**: domains or paths in supported browsers, or *Block all websites*.
  - **App sections**: Instagram Reels/Explore/Search/Stories/Home feed, YouTube Shorts/Search/Home/Comments, WhatsApp Status, Snapchat Spotlight/Stories, Telegram Search, Facebook Reels. A home feed can open Messages or Profile instead of blocking.
- **Modes**: *Block these* or *Allow only these* (allowlist).
- **Conditions**: Time, Usage limit, Launch count, Wi‑Fi. Combine them and they all have to be true.
- **Block screen**: a full-screen page whose Close button unlocks after a countdown you set (default 10 s), plus an info-only *Why was this blocked?* sheet.
- **Strict Mode**: an app-wide lock.
  - Unlock methods: Cooldown, Timer, PIN, Charger. Unlocking always asks first whether you want *Unlock for 15 min* or *Turn off*, and then runs the method.
  - Settings protection: only the screens that could turn Gatekeeper off (Accessibility, Device admin, Date & time, special app access lists that include Gatekeeper), or all of Settings.
  - It also blocks Gatekeeper's own App info page and prevents uninstall (through device admin).
  - Optional blocks on Recents, the power menu and the notification shade.
- **Mindful edits**: *Edit profile* fills up over 10 s before editing opens.
- **Insights**: blocks today, the last 7 days, top items, and blocks by profile.
- **Make any browser supported** (beta): treat any installed app as a browser.

## Build

You need Android Studio (Narwhal or newer) or JDK 17 plus the Android SDK 36.

```
./gradlew assembleDebug
```

Install `app/build/outputs/apk/debug/app-debug.apk`. On Android 13+, sideloaded apps have to *Allow restricted settings* (App info › ⋮) before Accessibility can be turned on.

## Architecture

```
app/src/main/java/com/igobyharshy/gatekeeper/
├── model/       Serializable state: Profile, Item, Condition, StrictMode, AppSettings, Stats
├── data/        Store: the whole state as one JSON doc in DataStore, exposed as a StateFlow
├── catalog/     Known browsers (with URL-bar view IDs), social apps, app sections and their detection hints
├── engine/
│   ├── ScreenSnapshot      What the screen shows, reduced to texts, view IDs, selected tabs, URL and Settings title
│   ├── RuleEngine          Snapshot + state → Decision (Block / RedirectTab / nothing)
│   ├── ConditionEvaluator  Time, usage (UsageStatsManager), launches (own counts), Wi‑Fi SSID
│   ├── SettingsGuard       Strict Mode's targeted Settings blocking
│   └── UsageTracker        Foreground time per app, cached
├── service/     AccessibilityService: builds snapshots, runs the engine, goes Back/Home, shows the block screen
├── block/       BlockActivity (countdown, Why sheet)
├── strict/      StrictModeManager (request → method → apply, cooldowns, timer expiry, PIN hash)
├── admin/       DeviceAdminReceiver for uninstall protection
├── util/        Installed apps, essentials that are never blocked, permission checks and intents
└── ui/          Compose M3: 4 tabs (Profiles, Strict Mode, Insights, Settings), profile editor, item and condition editors
```

How it decides, on each screen change (throttled to about 3 times a second):

1. If Strict Mode is locked, `SettingsGuard` checks the Settings and installer screens first.
2. Essentials (Gatekeeper, launcher, keyboard, dialer, System UI) are never blocked.
3. For each active profile, items are matched first because that's cheap. Conditions (which may query usage stats) are only checked when something matched.
4. Apps, allow-only and limits go **Home**. Keywords, websites, sections and Settings go **Back**. The block screen is shown for everything except Settings protection, which stays silent.

## Roadmap

- [ ] First device build and fixes
- [ ] Downloadable rule file for section and URL-bar view IDs (apps change them often)
- [ ] Usage limit warning notification (the model has `warnMinutesBefore`)
- [ ] Split-screen and floating-window blocking
- [ ] Per-app usage limits inside a profile
- [ ] Tests for `RuleEngine` and `ConditionEvaluator`
- [ ] Final launcher icon
