## Gatekeeper Windows app Build 39 (web)

**Gatekeeper stays in your browsers**
- Settings › This computer › Browsers: **Keep Gatekeeper in your browsers**. Windows asks for your OK once, and then Chrome, Edge, Brave and Firefox won't let Gatekeeper be turned off or removed.
- Firefox gets the copy inside the Windows app, updates with the app and runs in private windows. Chrome, Edge and Brave install it from their stores and update from there; their private windows open once you allow Gatekeeper in them.
- Turning it off waits for the short pause and isn't possible while Strict Mode is locked. Removing the Windows app takes it out of the browsers too.

## Gatekeeper Windows app Build 38

**Renaming an app doesn't get it past a block**
- Gatekeeper now knows an app by what's inside its .exe, not only by the file's name. A blocked app renamed or copied somewhere else is still blocked, and its time still counts toward its limit.
- This uses the name Task Manager shows (the app's built-in name and original file name). Games that leave those blank or share an engine's name, such as "Unity", are recognised by the file itself and by their own folder.
- Blocks you already have work this way too; there's nothing to add again.
- Something renamed after a program Gatekeeper never closes (File Explorer, Task Manager, a browser) is no longer left alone.

## Gatekeeper Windows app Build 37 (web)

**Playful fixes**
- Menus opened from a list (a profile's ⋮) open right under their button again and are never cut off by the panel.
- "Their days" on a partner's row sits inside the row instead of under its rounded end.
- No more flicker when you switch between Blocking, Partners, Settings and the other pages: pages appear at once, as in Standard.

## Gatekeeper Windows app Build 36 (web)

**Fits any window, clear of the window buttons**
- The window can't get narrow enough to switch to the phone's layout; it stops shrinking instead.
- Playful: the summary and the timeline never slide over each other, the timeline is slimmer, the rating chips use the card's width in a narrow window, and the top bar leaves room for minimise, maximise and close.
- Playful: the shape behind your total turns slowly all the time.

**Updates**
- Gatekeeper looks for an update every time it starts, and again when you open its window if it hasn't looked for an hour.
- Restart Gatekeeper is in the tray menu.

## Gatekeeper Windows app Build 35 (web)

**A Playful style for the computer**
- Settings › Appearance › Style: Standard or Playful. Playful draws the dashboard and every page on a computer with colour tiles, big numbers and soft shapes. Standard stays as it was, and the phone doesn't change.
- The Windows app's own windows (an app was closed, the 10-second pause, "Keep going?" and the float timer) follow the style too.

## Gatekeeper Build 57 (phone app, web, Windows app Build 34, browser extension Build 32)

**Update available, where you can find it**
- On a computer, "Update available" sits in the navigation panel right above Strict Mode until the update is installed. Click it to update, and it shows the download.
- On the phone, once you put the "Build N is ready" message away, "Update available" waits at the top of the dashboard.
- Putting the message away now keeps it away until a newer build.
- The first build that arrives through the app's own Update button.

**Browser extension Build 32**
- The float timer now shows on Reddit too. Reddit's page styles hid it; now no page can hide it, it sits above everything on the page, and it comes back if a page removes it.

## Gatekeeper Build 56 (phone app, web, Windows app Build 32)

**Updates from inside the app**
- When a newer build is out, Gatekeeper says so ("Build 57 is ready") and Update downloads and installs it: no more APKs or installers to fetch. Settings › This phone or This computer › Version shows your build and checks for a newer one.
- On the phone, Android asks once to allow installs from Gatekeeper; after an update Gatekeeper reopens by itself and says "Updated to Build N". Strict Mode doesn't block the update screen.
- This is the last build to install by hand.

## Gatekeeper Build 55 (phone app, web)

**Float timer**
- Hold the float timer to open its menu (block this app for 1 hour or until tomorrow, hide, Strict Mode). A tap no longer opens it, so a stray tap does nothing. A tap still closes an open menu, a double tap still hides the timer, and dragging still moves it.

## Gatekeeper Build 54 (phone app, web, browser extension Build 30, Windows app Build 31)

**Phone usage reaches the dashboard again**
- The phone uploads its usage every 2 minutes in the background, and when the screen goes off. Uploads that failed since Build 53 (two Reels or posts counted at once) work again, and a failed upload no longer loses newer time.
- The dashboard refreshes when you come back to its tab or window.

**Posts counted in more apps**
- Posts now count in Instagram's Home feed, Facebook's feed and Threads, on the phone and in browsers.

**Reels and posts limits**
- Schedule and limits has Reels a day and Posts a day, with a switch to **Count Reels and posts together** under one number. "Scrolls" is gone everywhere.

**Wording**
- Plainer words across the phone, dashboard, extension and Windows app: no raw server errors, "Time limit reached" on the block screen, and every explanation of counting says the real rule (once a day, after 1.5 seconds on screen).

## Gatekeeper Build 53 (phone app, web, browser extension Build 29, Windows app Build 30)

**Float timer**
- The Flow timer is now the **Float timer**, and its section on the Blocking page is called **Reminders**.
- Posts get their own count in feeds, like Reddit's home and subreddits, not just Reels. Choose what the timer counts on its own page: Reels and posts, only Reels, or nothing.
- With a limit, the second pill shows what's left, like "18 Reels left".

**Float timer on computers**
- Browsers get the phone's float timer: today's time on the site, or what's left of its daily limit, in a corner of the page. Reels and Shorts pop up a second pill while one is on screen, and Reddit, X and Instagram feeds count posts ("37 posts", or "12 posts left" with a limit).
- A Reel or post counts once a day, after 1.5 seconds on screen, so scrolling fast past it doesn't count. Browser counts show on the dashboard with your phone's, under each site, its communities and accounts.
- Click the timer to hide it for a while, never show it on a site, block the site for now or lock Strict Mode. Drag it to another corner.
- The Windows app's timer is the same dark pill, with today's time in each app ticking every second.
- **Settings → Float timer** on a computer sets both: browsers (the same in every browser) and Windows apps (this computer). Click a corner of the preview to move it.

**Limits for Reels and posts**
- A profile's Schedule and limits has **Reels a day** and **Posts a day**, each counted on its own, on phones and in browsers. Profiles that already have "Scrolls a day" keep it.


**Strict Mode for each computer**
- Each computer now has its own Strict Mode, like each phone. Blocking shows one list of devices: this one first, then your other computers, then your phones. A browser goes with the computer it's on.
- A locked computer keeps its blocks: changes made on another device can't loosen it. Quit, sign out and Quick Strict in the Windows app and the extension act on this computer only.

**Reels and posts on the dashboard**
- The dashboard shows Reels and posts seen for any day, week, month or range, by app and by community or account.
- The phone counts a Reel or post after 1.5 seconds on screen, tracks time per song in music apps and per subreddit in Reddit, and keeps counting Reddit posts while you scroll.

**Sign in and password reset**
- Sign in has **Forgot password?**: you get an email with a link and a code you can type in the app. Email links now open the dashboard instead of a broken page.
- Sign in, create account and the Android welcome and setup checklist are redesigned with plainer words and clear error messages.

**Also**
- Turning off Hide distractions now waits for the 10-second pause, like profiles.
- Each YouTube video is named by its own title everywhere, not the one before it.

## Gatekeeper Build 52 (phone app, browser extension Build 28, Windows app Build 28: install all three)

**A new floating timer on the phone**
- Two pills instead of one tag: the timer, and a separate **Reels** counter that pops up only while Reels are on screen and goes when you leave them.
- Reels are counted in Instagram, Facebook, Reddit and X videos, YouTube Shorts and TikTok. The pills stay over full-screen Reels.
- The timer no longer drops back toward 0, and it comes back after a full-screen video.
- No more "0 scrolls" or "not counted" labels where nothing is counted.

**Time that adds up**
- Moving between screens inside an app no longer ends its session, so the timeline and limits count the whole time.
- Video or music playing in the background counts toward the app's limit, and pauses once the limit is passed.
- On the computer, video watching is counted too.

**Fixed**
- Instagram Reels and profiles were listed as Messages. Sign-in pages no longer show in an app's Inside list.

## Gatekeeper Build 51 (phone app, web, browser extension Build 27, Windows app Build 27: install all three)

**A desktop app on the computer**
- The Dashboard fits a whole day in one window, with the list and its details side by side. Graphs have axes and averages, and show their values when you point at them.
- Blocking, Categories, Partners and Settings use side-by-side panes with controls sized for a mouse. Right-click opens a menu, and **Ctrl+K** finds any page, app, site or profile.
- The Windows app has its own title bar. Its block window, pause and timer are small desktop windows, and **Esc** goes back.
- The extension's popup is about half as tall. The block page is a compact dialog that says which profile and rule blocked the page.

**Phone features, now on the computer**
- **Lock for** a set time (Quick Strict) from the sidebar, the Windows tray, the extension's popup or a block screen.
- **Flow timer** in browsers and the Windows app, and the 30-minute check in the Windows app (off until you turn it on in **Settings → This computer**).
- **Opens a day**, **Scrolls a day** and **Only allow this profile's sites** work in browsers. Opens a day works for Windows apps too. Each device counts its own.
- The Windows app waits 10 seconds before Quit and Pause tracking. Quit is off while Strict Mode is locked.
- The sidebar says when this browser has no Gatekeeper extension, or when tracking is paused.

**Block one app or site, on every device**
- **For 1 hour** or **Until tomorrow** in an app's Block menu, the popup and the timer. **Blocked for now** lists them, with **Unblock** (not while Strict Mode is locked).

**One look everywhere**
- The same Material 3 colours, buttons and switches on the phone, the web, the extension and the Windows app.

**Fixed**
- A scroll limit could be cleared, and Opens a day could be raised, while Strict Mode was locked.

## Gatekeeper Build 50 (phone app + web; install the new phone app)

**Scrolls a day, in profiles**
- Scroll limits moved into profiles: add the apps to a profile, then **Schedule and limits → Scrolls a day**. Any number: − and +, or tap it and type.
- It counts the profile's apps together: each post, Reel or Short that reaches the screen, and each full swipe in any other app, counts once. Past the limit the profile blocks those apps until tomorrow, and the block screen says so.
- To stop limiting an app, take it out of the profile, as with any other limit.
- The flow timer shows what's left (**12 left**), turning red at 90%. **Show what's left on the timer** in the same place turns that off.
- The per-app list under **While you scroll** is gone, and the per-app limits set there were removed. While you scroll keeps the flow timer, the check, and any app you blocked from the timer, with **Unblock**.

**Flow timer: Every app except…**
- New choice under **In which apps**: the timer shows everywhere except the apps you leave out. **Never show in this app** on the timer leaves that app out the same way.

## Gatekeeper Build 49 (phone app + web; install the new phone app)

**While you scroll: only the apps you add**
- The list starts empty and only holds apps you add with **Add an app**. Nothing is added because you opened it.
- Swipes are counted only in apps on the list; the timer shows a count only for them (and for a profile's limit with its counter on).
- **Take it off this list** at the bottom of an app's sheet (not while Strict Mode is on).

**Any limit**
- Posts, Reels or scrolls a day can be any number: − and + (hold to run), or tap the number and type it. 5, 10 and 20 are one tap; **No limit** takes it away.

**Reddit**
- Reddit's new post layout (2026.50) stopped telling Gatekeeper each post's id, so posts weren't counted and the limit never closed Reddit. It now reads each post's title instead, and every swipe through the feed counts at least one post, so the limit holds even if Reddit changes again.

**Flow timer colour**
- Slides smoothly from green through amber to red as you go: full red at 30 minutes in an app (the check's length), at the end of a daily allowance, or at 90% of a scroll limit. The app closes at the limit.

## Gatekeeper Build 48 (phone app; install the new phone app)

**Flow timer fix**
- The timer showed with **Show it now** but not in other apps. Two causes, both fixed: on some phones every app looked like fullscreen video to the timer, and the timer's own window appearing made it think Gatekeeper was in front, so it hid itself at once. The second also reset the 30-minute check.
- The keyboard check now ignores a keyboard window that isn't on screen.

## Gatekeeper Build 47 (phone app + web; install the new phone app)

**While you scroll** (top of Blocking on the phone, under Strict Mode)
- **Flow timer**: a small timer in the app you're in. Green while there's room, amber from 70% of the way, red past it. The way is the app's daily limit, the 30-minute check, or its scroll limit, whichever is closest. On by default.
- Tap the timer for one-tap blocks: **Block this app for 1 hour**, **until tomorrow**, **Hide for a while**, **Never show in this app** and **Strict Mode for 1 hour**.
- **Check every 30 min**: after 30 minutes in one app (any app, except calls, maps, the camera and Gatekeeper), a sheet asks if you really want to keep going: **Close**, **5 more min**, **15 more min**, or **Block it until tomorrow**. Choose 15, 30, 45 or 60 minutes.
- **Scroll limits per app**: Reddit and X count posts, Instagram counts Reels, YouTube counts Shorts, and any other app counts full swipes of the screen. Set a limit (for example 20 posts a day) and past it the app closes until tomorrow (for Instagram and YouTube, only Reels and Shorts close). The timer shows the count (14/20) and warns when 5 are left. The block screen says which limit you reached.
- Each app's row shows today's count with a bar in the same colours, and its sheet has **Block now: For 1 hour / Until tomorrow**.
- With Strict Mode on, limits and the check can only get stricter, and blocks can't be undone.

**Moved**
- The floating timer and the counting settings left **Settings → This phone**; they live under **While you scroll** now.
- Profiles no longer offer **Reels a day** / **Posts a day** for new limits (existing ones keep working). Scroll limits are set per app in one place.

## Gatekeeper Build 46 (phone app + web; install the new phone app)

**Floating timer**
- It shows in every app now. Before, it only showed in apps with a daily limit, so with no limits it never appeared.
- **In which apps**: Every app, Only apps you choose, or Apps with a daily limit. **Apps** opens your phone's apps with a switch each.
- **Show it now** puts it on screen for 10 seconds, so you can see it and drag it where you want it.
- Under its switch, the page says where it last showed, or why it didn't (switched off in that app, no daily limit, fullscreen video, typing).

**Reels and posts**
- Gatekeeper counts the Reels, Shorts and posts that reach your screen: Instagram (Reels and the feed), YouTube Shorts, Reddit (home and communities, by each post's own id) and X. Each one counts once a day, even if you scroll past it fast or come back to it.
- In a profile, under **Schedule and limits → On phones**: **Reels a day** and **Posts a day**. After the limit, the profile blocks what it blocks, like a daily allowance. Strict Mode lets you lower a limit, never raise it.
- The count shows on the floating chip while you scroll (12/30 Reels), next to the timer if it's on. Each profile can turn its counter off.
- **Settings → This phone → Reels and posts**: today's counts per app, where the counter shows (with a limit, always, never), and **Check the counting**, which adds the part of the app Gatekeeper thinks you're in. Counts stay on this phone; no post text is kept.

## Gatekeeper Build 45 (phone app, web, browser extension Build 25, Windows app Build 26: install all three)

**When you used it**
- In an app's sheet, tap any row under **Inside** to see each time you used it: the day, start and end, how long, and a small timeline of the day or the week. Works on your computer and your phone.

**Categories**
- Drag a category onto another to put it inside; drag it left to take it out. Parents fold and unfold. Three levels at most, and a category can't go inside its own subcategory. **Move to…** in a category's menu does the same without dragging.
- On the phone, hold a row (or drag its handle) to move it. The separate sort mode is gone.
- **Where would this go?** replaces Test and Where does it go?. It names the category and the exact rule that matched, or says Not sorted.
- **YouTube channel** and **Subreddit** rules search every channel and subreddit you've used, with the time spent and the category each lands in now. You can still type one it hasn't seen.
- New rule **Adult content**: add it to any category. It runs on your device from a list of adult sites and careful title checks. **This isn't adult** fixes a wrong match.

**Phone**
- The pause screen has a close button at the top right instead of Never mind.
- The Dashboard shows a card when a permission Gatekeeper needs is off, says what stops working, and opens the right settings page. It goes away by itself once fixed.
- Blocked subreddits now block in the Reddit app: on the subreddit's page and on posts from it, never in your home feed or search suggestions. In a browser they block by address, as on a computer.
- The youtube.com sheet scrolls again.

## Gatekeeper Build 43 (phone app + web; install the new phone app)

**Lock for 15 min on the pause**
- On the short pause before you change a profile or open Gatekeeper's App info, **Lock for 15 min** now ends the pause at once, like Never mind. Nothing changes, and everything stays locked.

## Gatekeeper Build 42 (phone app + web; install the new phone app)

**Strict Mode**
- **Block Gatekeeper's App info** works again on newer Android: the page closes as soon as it opens while Strict Mode is locked. Other apps' App info stays open.
- Block screens no longer offer **Lock for 15 min** while Strict Mode is already locked. A Quick Strict lock that's running still shows when it ends.

**Hide distractions on the phone**
- Each app is one row, so they all fit on one screen. Tap an app to see what you can hide in it.
- **More in browsers** opens a sheet with that app's browser settings.

## Gatekeeper Build 41 (phone app + web; install the new phone app)

**Strict Mode on your phone now locks everything**
- While this phone's Strict Mode is locked, including Lock for 15 min from a block screen, nothing that loosens blocking can be changed on the phone: profiles stay on, Adult content and Hide distractions stay on, categories, devices and Sign out stay locked. Each locked control says why.
- A change made on another device that would loosen blocking waits until you unlock this phone, then it arrives. Anything that makes blocking stricter arrives right away.
- Your other devices show a short line when a phone is locked: "Your phone is locked. It keeps blocking until you unlock it there."
- Nothing else changes from Build 40.

## Gatekeeper Build 40 (phone app + web; install the new phone app)

**Lock right from a block screen**
- The block screen has **Lock for 15 min**: one tap turns on Strict Mode for that long. The arrow next to it picks another length: 5 min, 15 min, 1 hour or your own, up to 24 hours. It remembers your last choice.
- Nothing ends it early: not a PIN, a wait, your charger or a partner. A longer lock replaces a shorter one; a shorter one never cuts a longer one.
- The same button is on the short pause before you change a profile, in the phone app.
- For now it locks this phone. Locking your computers and browsers from here comes later.

**The short pause**
- **Continue** fills up as the seconds run out, then you tap it. **Never mind** always leaves at once.
- The same pause now comes before Gatekeeper's **App info** (Uninstall, Force stop, Disable), its Accessibility page and the uninstall dialog, so turning Gatekeeper off is never one quick tap. After Continue it stays away until you leave Settings. It follows the 10-second pause setting in Settings › Blocking.
- While Strict Mode is locked these screens stay closed, as before.

**Hide distractions on the phone**
- On Blocking, each app has its own card: what works in the app first (Shorts, Reels, Explore, comments and more), each with its own switch.
- Everything else the browser extension can hide is under **More in browsers**, in the same card.

**Floating timer** (off until you turn it on)
- Settings › This phone › **Floating timer** shows a small timer over apps with a limit: time left, time in the app or time on the phone today.
- Drag it anywhere. Tap it to hide it for a few minutes or in that app. It steps aside for the keyboard and full-screen video.

## Gatekeeper Build 26 (phone app + web + database; install the new phone app)

**Partners** (was Shareables)
- A partner sees your whole dashboard, the same as you do: apps, sites, window titles, videos, the timeline and every breakdown. It comes straight from your account, so it's up to date without your dashboard being open.
- **Invite** makes a link: they see your days, or you see theirs. Nothing is shared until the other person accepts, and either of you can stop at any time.

**One app on every device**
- The phone app is now the same app as on your computer: Dashboard, Blocking and Partners at the bottom, Settings behind the gear.
- Phone-only settings live in Settings › This phone: permissions, block screen and browsers. Your phone's Strict Mode opens from Blocking.

**One set of profiles**
- Profiles belong to your account and block on every device:
  - sites and pages, in any phone browser
  - keywords on screen
  - YouTube channels, in YouTube, ReVanced, NewPipe, Tubular, LibreTube and Grayjay: when you open their video or channel, not when they pass by in a feed
  - Reddit communities and users
  - phone apps (**Add an app** › Phone) and PC apps
- Each profile has **On the phone** settings: Reels, Shorts and other app sections; every website; opens a day; Wi-Fi; allow only its apps.
- Your phone profiles move into your account the first time the new app opens while you're signed in.
- Changes reach the phone within 10 minutes, even with the app closed. They arrive at once when you edit on the phone.
- **Block adult content** works on the phone, in every browser.
- **Hide distractions** on the phone, where Android allows it:
  - YouTube's home feed switches to Subscriptions.
  - Shorts, Reels, Explore and comments close when opened.
  - Twitter's For you switches to Following.
  - Options that work on the phone have a phone icon.
- **Strict Mode is still one per device.** While your phone's is locked, the phone keeps blocking anything removed or turned off elsewhere until you unlock it there.

## Gatekeeper Build 24 (Windows app + web + database; install the new Windows app)

**Windows app: block apps, count the ones you choose in the background**
- **Block apps with profiles.** Add an app to a profile from the dashboard (an app's **Block** button), or with **Add an app** in a profile. Set its days, hours and daily allowance as for sites. When the allowance is used, or right away if the profile has none, the Windows app closes the app like clicking its X. If it's still open 8 seconds later, it ends it. Opening it again closes it again. You get a notice 5 minutes before, and one when it closes.
- Only **App** rules close apps. Browsers, File Explorer and Gatekeeper itself are never closed, and a title or keyword rule never closes a desktop app.
- **Count apps in the background.** Choose apps in Settings › Background apps, or on an app's details in the dashboard. **Visible** counts the app while it's open and not minimized on any monitor; **Running** counts it while it's minimized or in the tray too. It keeps counting without mouse or keyboard (a call, a video) for up to 30 minutes.
- Background apps get their own row under the computer in the timeline. They're counted once in your total. When they overlap with what's in front, the lower-rated one takes those minutes.
- Pausing tracking doesn't pause blocking.

**Dashboard**
- On an app or site: **Block** (add it to a profile, or start a new one) and, for computer apps, **Count in the background**.

## Gatekeeper Build 23 (web only; no reinstall needed)

**Numbers you can trust: no minute counted twice**
- Tonight's 3h 10m at 1:47 AM was real double counting. Chrome and Vivaldi were reinstalled at about midnight and came back as new browsers. The dashboard linked a browser to its computer only when the page first opened, so their sites were added on top of the PC's browser windows. Your real time was about 2h.
- Time is now resolved from the raw events. On each computer and phone only one thing counts at a time: a site beats its browser window, and an app in front beats a browser tab behind it. A browser that isn't linked yet is recognised from its overlap with the PC.
- **Screen time is time you lived, not the sum of devices.** When the phone and the computer are in use at the same time, those minutes count once. The summary shows how much was "at the same time".
- When two things overlap, the minutes go to the **lower-rated** one, so Well spent + Neutral + Wasted always add up to the total. Each app still shows all of its own time.
- The dashboard keeps linking new browsers every 5 minutes while it's open, and older installs of a browser are folded into the current one.

**One dashboard: Day, Week, Month**
- Today and Trends are one page, **Dashboard**, with Day / Week / Month and ‹ › to move.
- **Week** is seven timelines, one per day, coloured by app or by worth. Click a day to open it.
- Click **Well spent / Neutral / Wasted** in the summary to see what's in it. They come from your category ratings.

**Categories**
- Drag categories into any order. The handle appears on hover.

## Gatekeeper Build 22 (web only; no reinstall needed)

**A new dashboard: Today, Trends, Blocking**
- Three places instead of five: **Today**, **Trends** and **Blocking**. Settings sits at the bottom of the sidebar, and Categories and Devices are inside it.
- **Today** covers any day. Use ‹ › or Pick a day to move; Back to today returns. One card shows the total and the stars, plus one bar split into **Well spent / Neutral / Wasted**, with your wasted-time limit next to it. Until anything is rated, the bar splits time by device.
- The **timeline** is now on Today: one lane per computer and phone, showing only the hours you used, with a line for now. Blocks are coloured by app, or by Worth. Point at a block to see the page or window; click it to pick that app below and dim everything else.
- **Where your time went:** apps and sites on the left, the one you pick on the right. On YouTube the right side shows Home, Subscriptions, Search and each channel with its videos. On Reddit it shows the feeds and each community with its posts, and on Twitter the feeds and each account. Other apps show their window and tab titles. Switch to Categories to see time by category.
- **Add to a category** right there: pick a category, or make one, and say whether it's worth it. No rule editor needed.
- **Trends**: Last 7 days (or any 7 days) or a month. Bars split by Worth, a month calendar, your level, and the same "where your time went" for the whole period.
- Ratings read as **Worth it?** with named steps (Brain rot, Bad, Meh, Neutral, Okay, Good, Great) instead of 0–10.
- Apps and sites show their own logos.

**Calmer everywhere**
- Blocking: profiles as one list, adult content as one switch with two chips, Hide distractions as four tiles. Import / Export moved to the ⋮ menu. The floating New profile button is gone.
- Most explanation lines are gone. Hide-distraction switches explain themselves on hover. The Strict Mode banner only appears when it changes what you can do.
- Old links (/reports, day / week / month reports, /settings/categories) open their new places.

## Gatekeeper Build 21 (web + database; no reinstall needed)

**Select rules and move them to another profile**
- In a browser profile's rule list, Ctrl-click (⌘ on a Mac) picks rules one by one, Shift-click picks a run, and the box at the start of each line picks it too. Ctrl+A picks everything shown, Esc lets go.
- With rules picked: **Move to…** another profile or a **New profile…** (with its own days, hours and allowance), **Copy** instead of moving, or **Remove**. Search first, then "Select all", to move e.g. every r/… rule at once.
- While Strict Mode is locked, rules can be copied to another profile but not moved out.

**Strict Mode lives in Blocking, one for computers and one for the phone**
- Blocking › Computer starts with your computers' Strict Mode (on, off or locked, with Unlock / Lock now); its settings open at Blocking › Strict Mode. It's gone from Settings (old links still land there).
- Blocking › Phone shows the phone's own Strict Mode, set on the phone.
- **Unlocking:** pass the wait (or PIN, or typing test) first, then choose: unlock for **15** or **30 minutes**, or **turn Strict Mode off**. "An unlock lasts" is no longer set beforehand.

**Inside YouTube, Reddit and Twitter**
- In Usage reports (tap youtube.com, reddit.com or x.com) and in Categories › Lands here: Home and the other feeds, then each **channel** with its videos, each **community** (and person) with its posts, each **account** with its posts.
- Videos recorded before the extension noted channels get their channel looked up from YouTube, once, in your browser.

## Gatekeeper Build 15 (browser extension + web)

**Hide your past searches on YouTube**
- New switch on Blocking › Computer › YouTube: **Hide your past searches**. Your old searches no longer appear in the search box suggestions; normal suggestions stay.
- Clicking into an empty search box no longer opens a list of your history at all.
- The arrow keys skip the hidden searches too, and going back up returns to what you typed.

## Gatekeeper Build 14 (browser extension + web)

**Hide distractions on YouTube and Instagram**
- New on Blocking › Computer: **Hide distractions**, with a YouTube card and an Instagram card. Each opens a page of switches; changes save at once and reach your browsers within seconds.
- YouTube (25 switches, everything Unhook does): home feed (or open Subscriptions instead), the sidebar or just recommendations, live chat, playlist and fundraisers, end screen videos and cards, autoplay, info cards, video info, buttons, channel and description, comments and their profile photos, merch, Shorts, mixes, unrelated search shelves, Explore, More from YouTube, Subscriptions, the top bar, notifications and the (3) in the tab title.
- Instagram (17 switches, everything IGPlus does): Reels, Explore, Following feed only, no feed, Messages instead of Home, Stories on Home or everywhere, gray or hidden badges, Notes, Also from Meta, likes and follower counts, comments, black and white, square corners, no videos, no images.
- Hidden before the page paints, so nothing flashes. The home feed is replaced by a quiet note.
- **Strict Mode:** while it's locked, switches can be turned on but not off. The database enforces it.

**Popup**
- "Today in Chrome" is gone: the popup is just Block from this page, Dashboard and All blocking.

## Gatekeeper Build 13 (browser extension)

**YouTube categories are hidden reliably**
- Videos in a blocked YouTube category (like Gaming) now disappear from the home page, search and recommendations, not just blocked channels. Build 12 looked categories up with a request some browsers refuse, so most were never found.
- Lookups now use YouTube's own player request: about 7 KB per video instead of the whole 2.4 MB page, six at a time, so a full home feed is checked in a second or two.
- What Gatekeeper learns about a video is remembered, so videos that come round again hide instantly.
- The same fix makes category blocking work on the video you open after clicking through from another one.

## Gatekeeper Build 12 (browser extension + web)

**Blocked channels disappear from YouTube**
- Videos from channels your browser profiles block are hidden everywhere on YouTube: home, search, the recommendations next to a video, channel and playlist grids, and Shorts.
- A video hides exactly when opening it would be blocked right now, so profiles with a schedule or a daily allowance hide their channels only while they block. Exceptions still win. Profiles that block YouTube categories or title words hide those videos too.
- Collabs ("A and B") hide when any of their channels is blocked.
- Shorts tiles don't show their channel, so Gatekeeper reads it from the video when one of your profiles blocks channels (two at a time, at most 60 per page).

**✕ beside every channel name**
- Every video on YouTube has a small ✕ before its channel name, and the video page has one beside the channel. Click it and the channel is added to your profile with the most YouTube channels; its videos vanish at once. **Undo** is in the message that appears.
- Clicks on the ✕ never open the video.
- Channel rules match the @handle with or without the "@".

**Safer saving**
- Saving a browser profile on the dashboard keeps channels that were added meanwhile from YouTube, the extension's button or an import, so an open editor can't wipe them.

## Gatekeeper Build 11 (web + browser extension)

**Import and export browser profiles**
- Blocking › Computer has **Import** and **Export all**; each browser profile has an export button next to Delete.
- Import reads a Gatekeeper export or a **Dawdle Block save file** (Dawdle's Options › Export). Add it as a new profile, or add its rules to a profile you already have; rules already there are skipped.
- From Dawdle, YouTube channels come over by their channel ID with their name, categories by name, and URLs as they were. Days, hours and the daily allowance carry over when it becomes a new profile.
- While Strict Mode is locked you can still import blocks into a profile; allowed rules wait until you unlock.

**Channel rules are harder to dodge**
- A YouTube channel rule with a name (like "UCX6OQ3… (MrBeast)") now also matches by that name, because YouTube doesn't always show a channel's ID or @handle on the page.
- The extension's button recognises a channel as blocked however the rule was added (from the button, the dashboard or an import), and Remove takes out the rule that matched.

## Gatekeeper Build 10 (web + browser extension)

**The extension's button works like Dawdle Block**
- Your browser profiles are the list. Tap one and it opens right there with what this page offers: the YouTube channel, the video's category, the whole site, or only this page, each with **Block** and **Allow**. The profile you opened last stays open next time.
- **New profile** at the bottom makes a profile from this page in one tap.
- Each open profile shows how many things it blocks and allows, with **Edit** to open it on the dashboard.

**Long block lists fit on one screen**
- Profiles and categories now have one bar to add a rule (type, "is/contains", value, **Add** or Enter) and a compact list below it: one short line per rule, newest first, like "YouTube channel is MrBeast @MrBeast".
- Tap a line to edit it or narrow it with "And also…". A search box appears once a list has more than 8 rules.

**See which YouTube channels you watch**
- The extension now saves each video's channel and category with your time.
- Categories › Uncategorized lists the channels under youtube.com with their time, each with its own **Add to…**. **New category…** there starts a category with that channel already in it.
- Category rules can use **YouTube channel** and **YouTube category**. Channel time starts counting from Build 10 of the extension; older time has no channel.

## Gatekeeper Build 9

**Block a YouTube channel in one click**
- On any page, the extension's button now has **Block from this page**: the YouTube channel, the video's category, the whole site, or only this page. Pick which profile it goes into, and it's blocked right away.
- **Allow** adds an exception instead, so that profile never blocks it. **Remove** takes it back out.
- Channels are matched by their @handle, so a channel that renames itself stays blocked. The dashboard shows the channel's name next to it.
- Works while Strict Mode is locked too: you can always add a block, but removing one or adding an exception still needs an unlock.

**Blocking is one flow**
- It's called **Blocking** again, everywhere. Each device shows its own blocking first, and the other device's is one tab away: **Phone | Computer** on the phone, **Computer | Phone** on the web and in the Windows app.
- **New profile** adds to the side you're looking at. It no longer asks "phone or browsers?".
- Each side has its own Strict Mode row: the phone's on Phone, your computers' on Computer.
- Inside the phone app, the dashboard's Blocking card opens the native Blocking tab, and browser profiles open with one back arrow, not two.

## Gatekeeper Build 8

**One Profiles system, on every device**
- Blocking is now **Profiles**: what's blocked on this phone and in your browsers, in one place, with the same cards as the dashboard. Switch any profile on or off right there.
- Edit phone profiles from your PC and browser profiles from your phone. Changes made on the web reach the phone the next time Gatekeeper opens there.
- One **New profile** button asks where it should block: on this phone, or in your browsers.

**A top bar like the dashboard's**
- The Gatekeeper logo sits on every tab, with Settings behind the gear on the right. The tabs are Dashboard, Reports, Profiles and Categories.
- Page titles are the same size as on the web, so moving between tabs no longer jumps.

**Strict Mode for your computers**
- Your PC and browsers have their own Strict Mode now: no turning profiles off, no editing categories, no signing out while it's locked. Unlock with a cooldown, a PIN or a typing test, for 5–60 minutes or for good, and lock only at certain hours.
- The phone shows how it stands (Strict Mode › Your computers), and the dashboard shows the phone's.

**Usage you can trust**
- Browsers count under the computer they run on, and a site only counts while its window is in front, so nothing is counted twice.
- A playing tab still counts when you're idle; a locked screen never does. Full-screen video on Windows doesn't count as away.
- Report bars now mean something: each day's bar is as long as the day, split by how you rated the time, and lists show each item's share of the total.

**Fixes**
- Deleting a category or a browser profile from inside the phone app now works (the confirmation never showed before).
- The dashboard has no gaps or squeezed figures at any window size, on the web and in the Windows app.

## Gatekeeper Build 7

**One set of tabs: Dashboard, Reports, Blocking, Categories, Settings**
- No more second Dashboard or second Settings inside the Dashboard tab. The bottom bar is the only navigation, and the Dashboard no longer gets cut off.
- Insights is gone: block counts now show on the Blocking tab and on each profile, and your screen time lives in Dashboard and Reports.
- Profiles are now the **Blocking** tab, with Strict Mode and your browser block sets in the same place.

**The phone looks like the dashboard**
- Same Ontrack design as the web and the extension: 12 colour themes plus light, dark or system, picked in Settings › Appearance. Changing it here changes it everywhere you're signed in.
- Calmer titles, rounded cards, pill buttons, smaller block screen and welcome badges.

**Clearer to use**
- Remove items, conditions and your own apps with a visible ✕ instead of a hidden long-press.
- The button at the bottom of a profile no longer covers its last rows.
- Strict Mode has its own screen, with how long an unlock lasts. The cooldown screen says what happens when it ends.
- Usage access is now recommended during setup, because it powers your reports.

## Gatekeeper Build 6

**Your phone time is counted like Your Hour does: only what you're actually using**
- Only apps with a home-screen icon count, and only while the screen is on and unlocked.
- Pop-ups over an app (password autofill, photo picker, share sheet, permission dialogs) count toward the app underneath instead of showing up as apps you opened.
- The last week is recounted with these rules the first time you open this build.

**A new look for the Dashboard tab**
- Same design as Ontrack, with 12 colour themes and light / dark mode (Settings › Appearance on the dashboard).
- Usage reports: Daily, Weekly and Monthly with 5 stars, and Your Hour's levels from Addicted to Champion.
- Categories you rate yourself from 0 (pure brain rot) to 10 (great use of time).

## Gatekeeper Build 5

**Gatekeeper is now on all your devices**
- Sign in on the new **Dashboard** tab. It shows today's score and stars, your level and streak, time on your phone, PC and browsers together, every hour of the day, your category tree and the last 7 days.
- This phone's app time syncs to your account whenever you open Gatekeeper. Android keeps about a week of history, so nothing is lost while you're offline.
- The dashboard is the web app, so it gets new features without installing a new APK.
- New companions: the Windows app (tracks apps and windows like ActivityWatch) and the browser extension for Chrome, Edge and Firefox (tracks sites and blocks them with allowances, schedules and "And…" rules like "anime, but only on Pinterest").

**Everything else**
- Profiles, Strict Mode, Insights and Settings work as before, offline, on this phone.

## Gatekeeper Build 4

**Blocking**
- When something is blocked, the block screen comes up first. Gatekeeper then presses Back once in that app and goes to your phone's home screen. The app stays open in Recents, and closing the block screen no longer loops back into it.

**Profiles**
- Opening a profile, from its card or ⋮ › Edit, starts the 10-second countdown in "Edit profile" right away, under "Making changes? Take a moment." There's no cancel. When it fills up, tap Edit profile.
- New profile: the top Save is gone; use "Save and turn on" at the bottom. Mode is a dropdown that defaults to "Block these".
- Add item only offers types the profile doesn't have yet. To add more keywords, open Keywords.

**Keywords**
- "Supported browsers" and "Supported social media" now say "All 8 browsers" or "5 of 8 browsers" instead of "8 on".
- Settings pages: add Settings under "Your apps". Keywords then close Settings pages whose title contains them, for example "admin" closes "Device admin apps". The separate Settings pages row is gone.
- "Add 2" in "Add your apps" returns straight to Keywords.

**Time condition**
- 12-hour times (9:00 AM – 5:00 PM).
- A day timeline from 12 AM to 12 AM shows when it blocks, and how long that adds up to.
- New "All day" switch.

**Strict Mode**
- Cooldown options are 1, 2, 3, 5, 10, 15 and 30 minutes.
- Settings › Block screen is locked while Strict Mode is on.

**Setup**
- The progress reads "5 of 5".
