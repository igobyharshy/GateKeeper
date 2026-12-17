# Counters: research (17 Dec 2026)

Static reads only (string tables, resource names, a few constructors). No code, text, icons or layouts were taken from these apps, and nothing extracted from them is in the repo.

## Reddit 2026.50.0 (the app we read)

- The feed is Jetpack Compose with **test tags exposed as view ids** (the phone's own samples show ids like `home_screen_surface`, `bottom_nav_button_label`).
- Every post's title carries the tag **`feed_post_title_<linkId>`** (classic layout: `feed_classic_post_<linkId>`). `linkId` is the post's own id (`t3_…`): the first constructor parameter of the title element. So a post is identified exactly, wherever it shows (home, Popular, a subreddit), and scrolling back to it never counts it twice.
- Other useful tags: `feed_lazy_column` (the feed list), `full_bleed_video_feed` / `full_bleed_player` (the full-screen video feed: counted as Reels).
- **Counting: exact** (by post id). If a future version drops these tags, we fall back to "community + title" from the screen's words and the count becomes approximate; if neither works, the app says counting isn't available.

## X 12.52.0 (the app we read)

- Resource names are obfuscated (no `tweet`/`timeline` ids survive; 2,267 library ids only). View ids are no use.
- A post shows its author as an `@handle` line and its text below it (what Gatekeeper's X reader already uses).
- **Counting: by what the screen says** (handle + the start of the post's text; handle + time when a post has no text). Reposts of one post count once. Two text-less posts by the same person seconds apart can count as one: noted as a known gap.
- `immersive*` names belong to the full-screen video viewer: counted as Reels.

## Instagram and YouTube (no APK; from Gatekeeper's existing readers)

- Instagram keeps readable ids: Reels (`clips_*`), feed posts (`row_feed_*`, author in a `*profile_name*` view, caption in `*comment_textview*`). Reel = author + caption; feed post = author + caption start.
- YouTube Shorts: `reel_*` ids; a Short = channel handle + title.

## BrainPal 26.0.727 (competitor; ideas only)

- What it offers: a floating "reel counter" bubble (size small/large, hide for 1 h / 1 day), "Allow up to N reels, then lock Reels for a cooldown", a "N more reels left" warning, Instagram/YouTube/Snapchat/Facebook short video.
- Where it falls short: social "Scroll battles" and leaderboards, a paywall that hides your own count after a free day, unlocks by NFC card or holding the phone to your forehead. Pressure and gimmicks, not information.
- What we take: the count while you scroll, "N reels a day" as a limit, a quiet warning before the end.
- What we skip: battles, leaderboards, hiding your own numbers, gimmick unlocks. Counts stay on the phone.
- What we add: posts, not only Reels (Reddit by exact post id, X, the Instagram feed); the limit lives in a profile like every other rule, so it syncs, follows Strict Mode and says why on the block screen; the count shares the floating timer's chip instead of a second bubble.

## Your Hour 4.1.1 (competitor; ideas only)

- Floating timer: "Floating timer enabled for N out of M apps" (a per-app list of toggles), modes app / phone / category usage, countdown to the limit, double tap hides.
- Needs "display over other apps" and a sticky notification. Gatekeeper's timer is an accessibility overlay: no extra permission, no notification.
- What we take: a per-app list with the count of apps the timer shows in. What we add: one switch per app that means the same thing in every mode ("shows in this app"), and a line saying why the timer isn't showing right now.
