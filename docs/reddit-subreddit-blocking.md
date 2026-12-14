# Subreddit blocking on the phone

A "Subreddit" rule (`field: 'reddit'`, value `r/name`) blocks that subreddit everywhere:

- **PC and phone browsers:** by the address (`reddit.com/r/name/…`, `old.`, `m.`, `new.`). This is the same rule the PC uses. In Firefox, which hides the full address, the page title ("… : r/name") is used instead.
- **Reddit apps on the phone:** by **the screen you're on**, never by text that merely appears somewhere. The detector lives in `app/…/engine/RedditScreen.kt`.

The block itself is the same pause/lock screen a blocked YouTube channel shows, and it says which profile and subreddit matched.

## What the detector reads (official app, `com.reddit.frontpage`)

The rules are checked in this order. The first one that fits decides:

| Screen | How it's recognised | Blocks? |
| --- | --- | --- |
| Post (detail, or the comments sheet over a video) | view id `comment_lazy_column`, `add_comment_button`, `modern_add_comment_button`, `reply_text_view` or `fbp_comment_sort_bar`, or the text "Join the conversation". The community comes from the nameplate (`creditBar_primary_nameplate`, `nameplate_text`), else the nearest `r/name` above `post_title`, else an `r/name` in the top bar. | Yes, when its community is blocked. If no community is found (a user's own post, a video sheet), no. |
| Search (Reddit's or a community's own) | ids starting `search_suggestion`, `search_result` or `typeahead`, or the text "Searching in" | Never |
| Community page (opened from anywhere, search included) | the header's description "r/name has N members." | Yes |
| Typing a search | an EditText in the top fifth of the screen | Never |
| Feed (Home, Popular, a tab) | `feed_lazy_column`, `post_unit`, `home_tab_bar` or `bottom_nav` | Never |
| Anything else | | Never |

These ids and texts come from samples the app sent from a real phone (Dec 2026).

**The home feed is never blocked.** Reddit draws its feed as one Compose list. Accessibility can only see the cards, not move or hide them reliably: scrolling one away jumps under your thumb, and an overlay over a single card drifts while the list scrolls. So a feed post from a blocked subreddit shows in the feed. Opening it, or the subreddit, blocks.

## Other Reddit apps (Infinity, Sync, RedReader, …)

Their views aren't known, so there is one narrow rule. It blocks only when an `r/name` sits in the top tenth of the screen (the toolbar title) **and** it is the only community named on the screen. A feed names several communities, so it never blocks. A search box in view never blocks.

## How it can break

- **Reddit renames its views or rewords the header.** The screen then reads as "Anything else" and **nothing blocks**. It never fails by blocking the wrong screen. Fix it by updating the ids above.
- **The header is translated.** "has N members" is English. With Reddit in another language, community pages don't block, though posts still do by their nameplate.
- **A post shows no community on screen** (some video sheets). It doesn't block.
- **User profiles (`u/name`)** block only on the web. In the app there's no reliable screen marker for them yet.

## Checking what it thinks

- **Live:** connect the phone and run `adb logcat -s GkReddit`. Each change of screen prints one line, for example `com.reddit.frontpage COMMUNITY r/gardening (community header)` or `… FEED - (feed)`.
- **Afterwards:** the phone's report (`devices.meta.inApps["com.reddit.frontpage"].detector`) keeps the last 20 lines, next to `samples`. `samples` holds the ids and texts per screen to tune the rules with.

Tests: `app/src/test/…/RedditScreenTest.kt` and the Reddit cases in `RuleEngineTest.kt`.
