# Counters and the floating timer: shape brief (17 Dec 2026)

Owner's answers (one round): the timer showed **nothing, in any app**; a Reel or post counts **when it reaches the screen** (once, even when scrolled past fast); a profile with a count limit **shows the floating counter by default**, switchable per profile.

## Why the timer showed nothing

It only showed in "Apps with a limit" by default, and that choice sat under "Look and behaviour". With no app limit set, it never appeared, and nothing said why. Also fixed: its fullscreen check could hide it for good if the phone reported the status bar oddly (now both bars must be hidden); its window had no hardware acceleration; an error in its checks could stop it silently (now caught and shown as a reason).

## 1. Floating timer page (Settings → This phone → Floating timer), Operate mode

- **Top:** the switch row; its second line answers "is it working?": `Shows in Instagram`, `Not in Chrome: hidden in this app`, `Not in YouTube: fullscreen video`.
- **Show it now** right under the preview: the timer appears over Gatekeeper for 10 seconds, where it will sit (drag it there). Proves the overlay works without leaving the page.
- **In which apps** (its own section, above "Shows"): Every app / Only apps you choose / Apps with a daily limit. Below it, one row: `Apps · Shows in 41 of 44` that opens a sheet of the phone's apps with a switch each. A switch always means "the timer shows in this app", whatever the choice above (Every app: switch off = left out; Only apps you choose: switch on = chosen).
- The chip's own menu keeps "Hide in this app" (same list).
- "Hidden in these apps" list removed: the sheet shows the same thing, one place only.
- Default for everyone who never chose: **Every app**.

## 2. Counting Reels and posts

- **What counts:** each Reel/Short (Instagram Reels, YouTube Shorts, Reddit's video feed, X's video viewer) and each feed post (Instagram feed, Reddit home and subreddits, X timelines) the first time it reaches the screen today. Back-scrolling never counts twice. Midnight resets.
- **Profile (When → On phones):** `Reels and Shorts a day` and `Posts a day` steppers (0 = no limit), then `Floating counter` switch (on by default; shown once a count is set). After the limit the profile blocks what it blocks (its Reels section, its apps…), exactly like a daily time allowance. Block screen: `Reels limit reached` / `Posts limit reached` with the profile's name. Strict Mode: lowering a limit is fine; raising it, setting it to none, or hiding the counter is loosening and waits like every other loosening.
- **Floating counter:** shares the timer's chip (one thing on screen, one position, one hide): `12/30` alone, or `0:08:42 · 12/30` when the timer is on too. Only in the part of the app that counts (Reels shows the Reels count, a feed the posts count). No animation, no colour change, no celebration.
- **Settings → This phone → Reels and posts:** today's counts per app, the floating counter for apps without a limit (`With a limit` default / `Always` / `Never`), and `Show what Gatekeeper sees`: the chip adds the part of the app it thinks you're in (`community · 12 posts`) so the owner can compare with the screen. Counts and the screen names stay on the phone; no post text is stored (posts are kept as short hashes for the day).
- **Honest when it can't:** an app where Gatekeeper sees a feed but no posts for a while is listed as `Not counting in this version of Reddit`; its chip shows `–`, never a wrong number.

## States

Off; on and showing; on and hidden (why); preview; counting with a limit (n/limit); counting without a limit (n); limit reached (blocked by the profile); not counting in this app version; Strict Mode locked (steppers only tighten).

## Out of scope

Dashboard charts of counts, partners seeing counts, syncing counts. Counts on PCs.
