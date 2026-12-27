package com.igobyharshy.gatekeeper.engine

import java.io.File

/**
 * What you do inside Instagram, YouTube, Reddit, X and Pinterest (Build 36): which part of the app
 * (Reels, Shorts, Home, Explore, a post, Messages…), whose reel / video / post, and its caption or
 * title. Read from the screen like a browser's page, one moment at a time; each moment lasts until
 * the next, so every reel, Short or post gets its own time.
 *
 * Never read: what's in messages and chats (only that you were in Messages).
 * The apps change their screens often, so every reader works from words and positions first and
 * view ids only as hints; the phone reports a sample of each part's views (devices.meta.inApps)
 * so the readers can be tuned from what the apps really show.
 */
object InApp {
    /** OTHER (Build 37): any app, by the title of the screen it shows; CHAT: messaging apps, never read. */
    enum class App(val label: String) { INSTAGRAM("Instagram"), YOUTUBE("YouTube"), REDDIT("Reddit"), X("X"), PINTEREST("Pinterest"), NEWPIPE("NewPipe"), FACEBOOK("Facebook"), THREADS("Threads"), CHAT("Chat"), OTHER("App") }

    private val YOUTUBE_PKGS = setOf("com.google.android.youtube", "app.revanced.android.youtube", "app.rvx.android.youtube", "com.vanced.android.youtube")
    private val NEWPIPE_PKGS = setOf("org.schabi.newpipe", "org.schabi.newpipe.debug", "org.polymorphicshade.tubular", "org.polymorphicshade.newpipe")

    /** Messaging: only "in a chat" is noted, never who or what (other people's words and names). */
    private val CHAT_PKGS = setOf(
        "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.telegram.messenger.web", "org.thunderdog.challegram",
        "org.thoughtcrime.securesms", "im.molly.app", "com.google.android.apps.messaging", "com.android.messaging", "com.samsung.android.messaging",
        "com.facebook.orca", "com.discord", "com.snapchat.android", "com.Slack", "com.microsoft.teams", "im.vector.app", "chat.simplex.app",
        "com.beeper.android", "jp.naver.line.android", "com.viber.voip", "com.kakao.talk", "com.tencent.mm",
    )

    /** Not apps you use: the phone's own bars and launchers, keyboards, and Gatekeeper itself. */
    private fun ignored(pkg: String) = pkg == "android" || pkg.startsWith("com.android.systemui") || pkg.startsWith("com.igobyharshy.gatekeeper") ||
        "launcher" in pkg || "inputmethod" in pkg || "keyboard" in pkg || pkg == "com.touchtype.swiftkey" || pkg.endsWith(".nexuslauncher")

    fun appOf(pkg: String): App? = when {
        pkg == "com.instagram.android" || pkg == "com.instagram.lite" -> App.INSTAGRAM
        pkg in YOUTUBE_PKGS -> App.YOUTUBE
        pkg in NEWPIPE_PKGS -> App.NEWPIPE
        pkg == "com.reddit.frontpage" -> App.REDDIT
        pkg == "com.twitter.android" -> App.X
        pkg == "com.pinterest" -> App.PINTEREST
        pkg == "com.facebook.katana" || pkg == "com.facebook.lite" -> App.FACEBOOK
        pkg == "com.instagram.barcelona" -> App.THREADS
        pkg in CHAT_PKGS -> App.CHAT
        ignored(pkg) -> null
        else -> App.OTHER
    }

    /** One moment inside an app. [section]: reels, shorts, home, explore, search, post, video, stories, profile, community, messages, notifications, other. */
    data class Moment(val section: String, val who: String? = null, val item: String? = null)

    /** Sections whose contents are never written down. */
    private val PRIVATE = setOf("messages")

    fun read(app: App, s: Screen): Moment? {
        val v = s.views()
        if (v.isEmpty()) return null
        val m0 = when (app) {
            App.INSTAGRAM -> instagram(v)
            App.YOUTUBE -> youtube(v, s)
            App.NEWPIPE -> newpipe(v)
            App.REDDIT -> reddit(v)
            App.X -> x(v)
            App.PINTEREST -> pinterest(v)
            App.FACEBOOK -> facebook(v)
            App.THREADS -> threads(v)
            App.CHAT -> Moment("messages")
            App.OTHER -> Moment("screen", null, screenTitle(v, s))
        }
        // Somewhere a reader doesn't know: the screen's own title instead of nothing.
        // Not in Instagram, Reddit and X: their unknown screens are sign-in and set-up pages
        // whose titles ("What's your name?", "Save your login info?") are junk in the list (Build 52).
        val m = if (m0.section == "other" && app != App.INSTAGRAM && app != App.REDDIT && app != App.X) screenTitle(v, s)?.let { Moment("screen", null, it) } ?: m0 else m0
        return if (m.section in PRIVATE) Moment(m.section) else m.copy(who = m.who?.let(::clip), item = m.item?.let(::clip))
    }

    // Helpers -------------------------------------------------------------------------------------

    private fun clip(t: String) = t.replace('\n', ' ').replace('\t', ' ').replace(Regex("\\s+"), " ").trim().take(160)

    private fun ids(v: List<ViewInfo>) = v.mapNotNullTo(HashSet()) { it.id?.lowercase() }
    private fun Set<String>.anyHas(vararg parts: String) = any { id -> parts.any { it in id } }

    /** The bottom bar's selected tab (its text or description), lower-cased. */
    private fun selectedTab(v: List<ViewInfo>): String? =
        v.filter { it.selected && it.top > 0.8f }.firstNotNullOfOrNull { it.words?.lowercase() }
            ?: v.filter { it.selected }.firstNotNullOfOrNull { it.words?.lowercase()?.takeIf { w -> w.length < 30 } }

    private val COUNT = Regex("^[\\d.,]+\\s*[kmb]?$|^\\d+[smhdw]$|^\\d+ (sec|min|hour|day|week)s?( ago)?$|^(like|likes|comment|comments|share|shares|reply|replies|repost|reposts|views?|follow|following|subscribe|subscribed|join|joined|more|less|send|save|remix|original audio|sponsored|ad|see translation|·)$", RegexOption.IGNORE_CASE)
    private fun isChrome(t: String) = COUNT.containsMatchIn(t.trim()) || t.length < 3

    /** The longest text between [from] and [to] (screen fractions) that isn't a count or a button. */
    private fun longest(v: List<ViewInfo>, from: Float, to: Float, min: Int = 12, skip: Set<String> = emptySet()): String? =
        v.filter { it.top >= from && it.top <= to }
            .mapNotNull { it.text ?: it.desc }
            .filter { it.length >= min && !isChrome(it) && it.lowercase() !in skip }
            .maxByOrNull { it.length }

    private val REEL_BY = Regex("^Reel by ([A-Za-z0-9._]{1,30})\\.", RegexOption.IGNORE_CASE)
    /** A caption cut by the app ("… more" to open it): its words without the button. */
    private fun uncut(t: String) = t.trim().removeSuffix("more").trimEnd().removeSuffix("…").removeSuffix("...").trimEnd()

    private val USERNAME = Regex("^[A-Za-z0-9._]{2,30}$")
    private val HANDLE = Regex("^@[A-Za-z0-9._]{1,40}$")

    /** The view whose id mentions one of [parts], nearest to [y]. */
    private fun byId(v: List<ViewInfo>, y: Float, vararg parts: String): ViewInfo? =
        v.filter { i -> i.words != null && parts.any { p -> i.id?.lowercase()?.contains(p) == true } }.minByOrNull { kotlin.math.abs(it.top - y) }

    // Any app ---------------------------------------------------------------------------------------

    private val NOT_A_TITLE = Regex("^(\\d{1,2}:\\d{2}( ?[ap]m)?|[\\d%.,\\s]+|back|navigate up|more options|menu|search|close|ok|cancel|done|next|skip)$", RegexOption.IGNORE_CASE)
    private fun titleLike(t: String) = t.length in 2..60 && !NOT_A_TITLE.matches(t.trim()) && '\n' !in t.trim()

    /**
     * The title of the screen an app shows (Settings › "Network & internet", a UPI app's "Scan & pay",
     * NewPipe's "Trending"): its toolbar's title, else the first heading-like text at the top, else
     * the window's own title. Null when the app draws everything itself (most games).
     */
    fun screenTitle(v: List<ViewInfo>, s: Screen): String? {
        val top = v.filter { it.top < 0.22f }
        top.filter { i -> i.text != null && i.id?.lowercase()?.let { "title" in it || "toolbar" in it || "action_bar" in it || "header" in it } == true }
            .sortedBy { it.top }.firstNotNullOfOrNull { it.text?.trim()?.takeIf(::titleLike) }?.let { return it }
        top.filter { i -> i.top > 0.02f && i.cls?.let { "Button" in it || "EditText" in it || "Image" in it } != true }
            .sortedBy { it.top }.firstNotNullOfOrNull { (it.text ?: it.desc)?.trim()?.takeIf { t -> titleLike(t) && t.any(Char::isLetter) } }?.let { return it }
        return s.title()?.trim()?.takeIf(::titleLike)
    }

    // NewPipe (and its forks): a YouTube client ----------------------------------------------------

    private val SUBS_COUNT = Regex("^[\\d.,]+\\s*[KMB]?\\s+subscribers?$", RegexOption.IGNORE_CASE)

    private fun newpipe(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        fun text(vararg idParts: String) = v.firstOrNull { i -> i.words != null && idParts.any { p -> i.id?.lowercase() == p.lowercase() } }?.words
        return when {
            // Full-screen or main player, then the video page.
            "titletextview" in ids && "channeltextview" in ids -> Moment("video", text("channelTextView"), text("titleTextView"))
            // NewPipe 0.29 puts the channel in detail_sub_channel_text_view and "19K subscribers" in the
            // uploader view; older ones the other way round: whichever isn't a count is the channel.
            "detail_video_title_view" in ids -> Moment("video",
                v.filter { it.id == "detail_sub_channel_text_view" || it.id == "detail_uploader_text_view" }.mapNotNull { it.words?.trim() }
                    .firstOrNull { !SUBS_COUNT.containsMatchIn(it) },
                text("detail_video_title_view"))
            ids.anyHas("channel_title_view", "channel_header") -> Moment("channel", text("channel_title_view", "sub_channel_title_view"))
            ids.anyHas("toolbar_search_edit_text") -> Moment("search", null, text("toolbar_search_edit_text"))
            else -> Moment("other")
        }
    }

    // Instagram -----------------------------------------------------------------------------------

    private fun instagram(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            // Only a chat or the inbox itself: every Instagram screen has an inbox button and a "send to"
            // (direct_share) button, which made Reels and profiles read as Messages (Build 52).
            ids.anyHas("direct_thread", "direct_text_message", "direct_inbox", "inbox_refreshable", "row_inbox", "thread_title") ||
                tab?.startsWith("message") == true -> "messages"
            ids.anyHas("reel_viewer") -> "stories"
            ids.anyHas("clips_viewer", "clips_video", "clips_author", "clips_media") -> "reels"
            // A profile's own Reels tab is selected on a profile: still the profile, not the Reels feed (Build 52).
            instagramProfile(ids) -> "profile"
            tab == "reels" -> "reels"
            ids.anyHas("explore_grid", "action_bar_search_edit_text", "search_row") || tab?.startsWith("search") == true -> "explore"
            tab == "profile" -> "profile"
            ids.anyHas("row_feed", "main_feed_action_bar") || tab == "home" -> "home"
            else -> "other"
        }
        return when (section) {
            "reels" -> {
                // "Reel by name. Double tap to play or pause." names the reel on screen (Instagram 460).
                val who = v.firstNotNullOfOrNull { i -> i.desc?.let { REEL_BY.find(it)?.groupValues?.get(1) } }
                    ?: byId(v, 0.8f, "author_username", "username", "profile_name", "author")?.text?.trim()
                    ?: v.filter { it.top > 0.55f }.mapNotNull { it.text?.trim() }.firstOrNull { USERNAME.matches(it) && !isChrome(it) }
                val skip = setOfNotNull(who?.lowercase())
                val cap = (byId(v, 0.85f, "caption", "comment_textview", "description")?.words
                    ?: v.filter { it.top >= 0.55f && it.top <= 0.98f && it.id == null && it.text != null && !it.text.startsWith("Follow") }
                        .mapNotNull { it.text }.filter { it.length >= 12 && !isChrome(it) && it.lowercase() !in skip && " · " !in it }.maxByOrNull { it.length })
                    ?.let(::uncut)
                Moment(section, who, cap)
            }
            "stories" -> {
                val who = byId(v, 0.05f, "reel_viewer_title", "username", "profile_name")?.words
                    ?: v.filter { it.top < 0.15f }.mapNotNull { it.text }.firstOrNull { USERNAME.matches(it) }
                Moment(section, who)
            }
            "home" -> {
                // The post nearest the middle of the screen: its author above, its caption below. The
                // post's own name line first: "username" is also the stories tray's "Your story".
                val names = v.filter { i -> i.words != null && i.top < 0.6f && i.id?.lowercase()?.let { "row_feed_photo_profile_name" in it } == true }
                    .ifEmpty { v.filter { i -> i.words != null && i.top < 0.6f && i.id?.lowercase()?.let { ("profile_name" in it || "username" in it) && "tray" !in it } == true } }
                val author = names.maxByOrNull { it.top }
                val cap = author?.let { a -> v.filter { it.top > a.top && it.top < a.top + 0.6f && it.id?.lowercase()?.let { id -> "comment_textview" in id || "caption" in id } == true }.minByOrNull { it.top }?.words }
                Moment(section, author?.words, cap)
            }
            "profile" -> Moment(section, byId(v, 0.05f, "action_bar_title", "action_bar_large_title", "username")?.words
                ?: v.filter { it.top < 0.12f }.mapNotNull { it.text }.firstOrNull { USERNAME.matches(it) })
            else -> Moment(section)
        }
    }

    /**
     * A profile page (its header, or its own Posts / Reels tabs). Not the bottom bar's Profile tab
     * ("profile_tab", on every screen) nor a feed post's header ("row_feed_profile_header"): those
     * made Instagram's whole Home feed read as a profile, so its posts were never counted (Build 54,
     * from Instagram's own screens on Android 16 and 17).
     */
    fun instagramProfile(ids: Collection<String>): Boolean = ids.any { id ->
        ("profile_header" in id && !id.startsWith("row_feed")) || ("profile_tab" in id && id != "profile_tab")
    }

    // YouTube -------------------------------------------------------------------------------------

    private fun youtube(v: List<ViewInfo>, s: Screen): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            ids.anyHas("reel_watch", "reel_recycler", "reel_player", "reel_channel") -> "shorts"
            ids.anyHas("search_edit_text", "search_query", "results") -> "search"
            ids.anyHas("watch_player", "player_view", "watch_while", "video_title", "slim_metadata") -> "video"
            tab == "shorts" -> "shorts"
            tab?.startsWith("subscriptions") == true -> "subscriptions"
            tab == "you" || tab == "library" -> "library"
            tab == "home" -> "home"
            else -> "other"
        }
        return when (section) {
            "shorts" -> {
                // YouTube 21.35: "Go to channel @name" (or "Subscribe to @name.") names the Short's channel,
                // and its title is the line just under it. Never the longest text: that was "Remix this Short…".
                val ch = v.filter { it.top > 0.4f }.firstNotNullOfOrNull { i -> i.desc?.trim()?.let { YT_CHANNEL.find(it) }?.let { m -> i to m.groupValues[1] } }
                    ?: v.filter { it.top > 0.5f }.firstNotNullOfOrNull { i -> (i.text ?: i.desc)?.trim()?.takeIf { HANDLE.matches(it) }?.let { i to it } }
                val who = ch?.second ?: byId(v, 0.85f, "channel", "owner")?.words
                val title = byId(v, 0.85f, "reel_main_title", "multi_format")?.words?.takeIf { !HANDLE.matches(it) }
                    ?: ch?.first?.let { c ->
                        v.filter { it.top > c.top + 0.01f && it.top < c.top + 0.09f && it.cls != "SeekBar" }.sortedBy { it.top }
                            .mapNotNull { it.desc?.trim() ?: it.text?.trim() }
                            .firstOrNull { t -> t.length >= 3 && !YT_CHANNEL.containsMatchIn(t) && !HANDLE.matches(t) && !t.startsWith("Join this channel") && !t.startsWith("See more videos") && !isChrome(t) }
                    }
                Moment(section, who, title?.replace("\u202A", "")?.replace("\u202C", "")?.replace("\u200B", "")?.trim())
            }
            "video" -> {
                // The channel: its Subscribe button, else (already subscribed) "Name 3.62M subscribers"
                // or the bell's "…notification setting for Name" (YouTube 21.35).
                val who = s.subscribeChannel() ?: v.firstNotNullOfOrNull { i ->
                    i.desc?.trim()?.let { d -> YT_SUBS.find(d)?.groupValues?.get(1) ?: YT_BELL.find(d)?.groupValues?.get(1) }?.trim()
                }
                // The title when the page shows it; YouTube 21.35 doesn't, and then the player's own
                // title fills it in (MediaMerge). Never the longest text on the page: that was a button.
                val title = byId(v, 0.35f, "video_title", "title")?.words?.takeIf { !isChrome(it) }
                Moment(section, who, title)
            }
            "search" -> Moment(section, null, v.firstOrNull { it.id?.lowercase()?.let { id -> "search_edit_text" in id || "search_query" in id } == true }?.text)
            else -> Moment(section)
        }
    }

    private val YT_CHANNEL = Regex("^(?:Go to channel|Subscribe to|Unsubscribe from) (@[A-Za-z0-9._-]{1,40})\\.?$", RegexOption.IGNORE_CASE)
    private val YT_SUBS = Regex("^(.+?) [\\d.,]+\\s*[KMB]? subscribers?$", RegexOption.IGNORE_CASE)
    private val YT_BELL = Regex("notification setting for (.+?)\\.?$", RegexOption.IGNORE_CASE)

    // Reddit --------------------------------------------------------------------------------------

    private val COMMUNITY = Regex("^(r|u)/[A-Za-z0-9_-]{2,30}$")

    /**
     * Reddit 2026.50 describes each post in its feed as "From GTA, Posted 5 hours ago, <title>, 16
     * upvotes, 4 comments" (an ad: "From name, Promoted post, …"); its media viewer has "r slash GTA"
     * in the header and "Post title, <title>" under it. Its community and post pages show Gatekeeper
     * nothing of the page (only the bottom bar or an empty box), so what they are comes from the
     * post or community you tapped to open them ([RedditNav]); with nothing tapped, nobody is named.
     */
    data class RedditPost(val community: String, val title: String?, val ad: Boolean, val top: Float)

    private val REDDIT_UNIT = Regex("^From ([A-Za-z0-9_]{2,30}), (Promoted post|Posted [^,]+), (.*?)(?:, [\\d.,]+\\s*[KM]? (?:upvotes?|votes?)\\b.*)?$", RegexOption.IGNORE_CASE)
    private val REDDIT_SEARCHED = Regex("^(.*?), Posted in (r/[A-Za-z0-9_]{2,30}) ", RegexOption.IGNORE_CASE)
    private val R_SLASH = Regex("^r slash ([A-Za-z0-9_]{2,30})$", RegexOption.IGNORE_CASE)

    /** The posts a Reddit feed describes, top to bottom. */
    fun redditPosts(v: List<ViewInfo>): List<RedditPost> = v.mapNotNull { i ->
        val m = i.desc?.trim()?.let { REDDIT_UNIT.find(it) } ?: return@mapNotNull null
        RedditPost(communityName(m.groupValues[1]), m.groupValues[3].trim().ifEmpty { null }?.let(::clip), m.groupValues[2].startsWith("Promoted", true), i.top)
    }.sortedBy { it.top }

    /** "GTA" is r/GTA; a user's own profile posts come as "u_name", which is u/name. */
    private fun communityName(n: String) = if (n.startsWith("u_")) "u/" + n.removePrefix("u_") else "r/$n"

    /** What a tap in Reddit opened (a post in a feed or in search results, or a community): from the tapped view's words. */
    fun redditTap(words: String): RedditNav.Tap? {
        val w = words.trim()
        REDDIT_UNIT.find(w)?.let { m -> if (!m.groupValues[2].startsWith("Promoted", true)) return RedditNav.Tap(communityName(m.groupValues[1]), m.groupValues[3].trim().ifEmpty { null }) }
        REDDIT_SEARCHED.find(w)?.let { m -> return RedditNav.Tap(m.groupValues[2], m.groupValues[1].trim().ifEmpty { null }) }
        Regex("^/?(r/[A-Za-z0-9_]{2,30})\\b").find(w)?.let { return RedditNav.Tap(it.groupValues[1], null) }
        R_SLASH.find(w)?.let { return RedditNav.Tap("r/" + it.groupValues[1], null) }
        return null
    }

    private fun reddit(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        // The media viewer (a post opened full screen, swiped one after another).
        if ("fbp_screen" in ids || "fbp_vertical_pager" in ids) {
            val sub = v.filter { it.top < 0.15f }.firstNotNullOfOrNull { i -> i.desc?.trim()?.let { R_SLASH.find(it) }?.let { "r/" + it.groupValues[1] } }
            val title = v.firstNotNullOfOrNull { i -> i.desc?.trim()?.takeIf { it.startsWith("Post title, ") }?.removePrefix("Post title, ") }
            return Moment("post", sub ?: RedditNav.post()?.community, title ?: RedditNav.post()?.title)
        }
        if ("search_bar" in ids || "search_bar_field" in ids) return Moment("search", null, v.firstOrNull { it.id == "search_bar_field" }?.text)
        if (tab?.startsWith("chat") == true) return Moment("messages")
        if (tab?.startsWith("inbox") == true) return Moment("notifications")
        // The home feed: the post across the middle of the screen (an ad names no community).
        if ("home_screen_surface" in ids) {
            RedditNav.home()
            val p = redditPosts(v).lastOrNull { it.top <= 0.5f } ?: redditPosts(v).firstOrNull()
            return if (p == null || p.ad) Moment("home") else Moment("home", p.community, p.title)
        }
        // A post's page or its comments.
        val oldPost = v.any { (it.text ?: it.desc)?.lowercase()?.let { t -> t.startsWith("join the conversation") || t.startsWith("add a comment") || t == "sort by" } == true }
        if ("box_content" in ids || "comment_lazy_column" in ids || oldPost) {
            val names = v.filter { (it.text ?: it.desc)?.let { t -> COMMUNITY.matches(t.trim()) } == true }
            val who = names.filter { it.id in REDDIT_NAMEPLATE }.firstOrNull() ?: names.minByOrNull { it.top }
            val title = v.firstOrNull { it.id == "post_title" && it.words != null }?.words
            val tapped = RedditNav.post()
            return Moment("post", who?.words?.trim() ?: tapped?.community, title ?: tapped?.title)
        }
        // A community's page: its header when it shows one ("r/GTA has 1.2M members"), else the community tapped.
        val header = v.firstNotNullOfOrNull { i -> i.words?.trim()?.let { REDDIT_HEADER.find(it) }?.let { "r/" + it.groupValues[1] } }
        if (header != null) return Moment("community", header)
        if ("bottom_nav" in ids && "feed_lazy_column" !in ids) {
            val c = RedditNav.community()
            if (c != null) return Moment("community", c)
        }
        // Other Reddit versions: names on screen.
        val names = v.filter { (it.text ?: it.desc)?.let { t -> COMMUNITY.matches(t.trim()) } == true }
        val topName = names.filter { it.top < 0.16f }.minByOrNull { it.top }
        val section = when {
            topName != null -> "community"
            tab?.startsWith("communities") == true -> "explore"
            tab == "home" -> "home"
            else -> "other"
        }
        if (section == "explore") return Moment(section)
        if (section == "other" && names.isEmpty()) return Moment(section)
        val c = names.filter { it.top < 0.6f && it.top > 0.12f }.maxByOrNull { it.top } ?: topName
        return Moment(section, c?.words?.trim() ?: topName?.words?.trim(), c?.let { longest(v, it.top, it.top + 0.25f, min = 10, skip = setOf(it.words!!.lowercase())) })
    }

    private val REDDIT_NAMEPLATE = setOf("creditBar_primary_nameplate", "nameplate_text", "post_subreddit_name", "subreddit_name")
    private val REDDIT_HEADER = Regex("^r/([A-Za-z0-9_]{2,30}) has [\\d.,]+\\s*[KMB]?\\s+members?", RegexOption.IGNORE_CASE)

    // X -------------------------------------------------------------------------------------------

    private fun x(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            ids.anyHas("dm_", "conversation", "inbox") || tab?.startsWith("messages") == true || tab?.startsWith("chat") == true -> "messages"
            ids.anyHas("immersive") -> "video"
            v.any { it.top < 0.1f && (it.text ?: it.desc) == "Post" } -> "post"
            tab?.startsWith("search") == true || tab?.startsWith("explore") == true -> "explore"
            tab?.startsWith("notifications") == true -> "notifications"
            tab?.startsWith("grok") == true -> "grok"
            tab?.startsWith("communities") == true -> "communities"
            tab?.startsWith("home") == true -> "home"
            // X 12.54 marks no tab as selected; its home timeline is "scaffold_home_tabbed".
            "scaffold_home_tabbed" in ids -> "home"
            else -> "other"
        }
        if (section in setOf("messages", "grok", "notifications")) return Moment(section)
        // The post nearest the middle (or the open post at the top): its @handle, then its text.
        val handles = v.filter { (it.text ?: "").let { t -> HANDLE.matches(t.trim()) } }
        val h = if (section == "post") handles.minByOrNull { it.top } else handles.filter { it.top < 0.62f }.maxByOrNull { it.top } ?: handles.minByOrNull { it.top }
        val text = h?.let { a ->
            v.filter { it.top >= a.top - 0.02f && it.top <= a.top + 0.3f && it.id?.lowercase()?.contains("content_text") == true }.minByOrNull { it.top }?.words
                ?: longest(v, a.top - 0.02f, a.top + 0.3f, min = 8, skip = setOf(a.text!!.lowercase()))
        }
        return Moment(section, h?.text?.trim(), text)
    }

    // Facebook ------------------------------------------------------------------------------------

    private val FB_TAB = Regex("^([A-Za-z ]+), tab \\d+ of \\d+", RegexOption.IGNORE_CASE)
    private val FB_REELS_OF = Regex("^View (.+?)'s reels$", RegexOption.IGNORE_CASE)

    /**
     * Facebook 591 hides its view ids, so its parts come from its tabs ("Reels, tab 2 of 6",
     * selected) and its reels from their words: "View Name's reels" under the reel in front, and its
     * caption ("…, more"). The next reel peeking in at the bottom names no one.
     */
    private fun facebook(v: List<ViewInfo>): Moment {
        val tab = v.filter { it.selected }.firstNotNullOfOrNull { i -> i.words?.trim()?.let { FB_TAB.find(it) }?.groupValues?.get(1)?.lowercase() }
        val viewer = v.any { it.words?.trim()?.let(FB_REELS_OF::matches) == true } && v.none { it.words?.trim()?.let { w -> FB_TAB.containsMatchIn(w) } == true }
        // The tab bar slides away while you scroll the feed: posts on screen with no tab bar are still Home.
        val tabBar = v.any { it.words?.trim()?.let { w -> FB_TAB.containsMatchIn(w) } == true }
        val section = when {
            tab == "reels" || tab == "video" || viewer -> "reels"
            tab == "home" -> "home"
            !tabBar && facebookPosts(v).isNotEmpty() -> "home"
            tab == "friends" -> "friends"
            tab == "groups" -> "groups"
            tab == "notifications" -> "notifications"
            tab == "profile" || tab == "menu" -> "profile"
            tab == "marketplace" -> "marketplace"
            else -> "other"
        }
        if (section != "reels") return Moment(section)
        val creator = v.filter { it.top in 0.4f..0.95f }.firstNotNullOfOrNull { i -> i.desc?.trim()?.let { FB_REELS_OF.find(it) }?.groupValues?.get(1) }
        val caption = creator?.let {
            v.filter { it.top in 0.8f..0.95f && it.cls == "Button" }.mapNotNull { it.desc?.trim() }.firstOrNull { d -> d.endsWith(", more") }?.removeSuffix(", more")
        }
        return Moment(section, creator, caption)
    }

    /** One post in a Facebook feed: whose it is, the start of its text when it shows, and where it is. */
    data class FacebookPost(val who: String, val text: String?, val top: Float)

    /** Every feed post has a "More options for Name's post" button in its header (Facebook 591, Android 17). */
    private val FB_POST_OF = Regex("^More options for (.+?)['’]s post$", RegexOption.IGNORE_CASE)
    private val FB_NOT_TEXT = Regex("^(rate this translation|see translation|hide post|photo|video|reel|like|comment|share|send|follow|subscribe|join|see all|more|sponsored|suggested for you|write a comment.*|.*profile picture|go to .*|meta verified.*|recommended post.*|.*•.*)$", RegexOption.IGNORE_CASE)

    /**
     * The posts on a Facebook feed screen (Build 54), top to bottom: the author from the post's
     * options button, and its text from the first line of words under the header, cut ("… more") or not.
     */
    fun facebookPosts(v: List<ViewInfo>): List<FacebookPost> {
        val heads = v.mapNotNull { i -> i.desc?.trim()?.let { FB_POST_OF.find(it) }?.let { i to it.groupValues[1].trim() } }
            .sortedBy { it.first.top }.distinctBy { it.second to (it.first.top * 50).toInt() }
        return heads.mapIndexed { n, (h, who) ->
            val next = heads.getOrNull(n + 1)?.first?.top ?: 2f
            val text = v.filter { it.top > h.top + 0.01f && it.top < minOf(next, h.top + 0.45f) }.sortedBy { it.top }
                .mapNotNull { (it.text ?: it.desc)?.trim() }
                .firstOrNull { t -> t.length >= 12 && ' ' in t && !FB_NOT_TEXT.matches(t) && !isChrome(t) && !t.startsWith(who, true) && !FB_POST_OF.matches(t) }
            FacebookPost(who, text?.let { uncut(it) }?.let(::clip), h.top)
        }
    }

    // Threads -------------------------------------------------------------------------------------

    /** One post in a Threads feed: the author's username, its text when it shows, and where it is. */
    data class ThreadsPost(val who: String, val text: String?, val top: Float)

    private val TH_TIME = Regex("^(\\d{1,2}[smhdw]|now|just now|\\d{1,2}/\\d{1,2}/\\d{2,4}|\\d+ (sec|min|minute|hour|day|week)s? ago)$", RegexOption.IGNORE_CASE)
    private val TH_POSTED = Regex("^([A-Za-z0-9._]{2,30}) posted$")
    private val TH_NOT_TEXT = Regex("^(like|reply|repost|quote|share|follow|following|more|translate|see translation|liked by .*|.*replies|.*likes?|.*reposts?|(like|reply|repost|share|quote) [\\d.,]+[kmb]?)$", RegexOption.IGNORE_CASE)

    /**
     * Threads (com.instagram.barcelona, Build 54): each post's header is the author's username with
     * the time next to it ("2h"), then the post's words under it. Written from Threads' layout without
     * a sample of its screens yet; the phone now reports one (devices.meta.inApps) to tune it.
     */
    fun threadsPosts(v: List<ViewInfo>): List<ThreadsPost> {
        // Threads on a Pixel 9a (Build 54): each post's header says "name posted" (feed_post_header), its words are feed_post_text.
        val posted = v.mapNotNull { i -> i.desc?.trim()?.let { TH_POSTED.find(it) }?.let { ThreadsPost(it.groupValues[1], null, i.top) } }
        if (posted.isNotEmpty()) {
            val heads = posted.sortedBy { it.top }.distinctBy { it.who.lowercase() to (it.top * 50).toInt() }
            val bodies = v.filter { i -> i.words != null && i.id?.lowercase()?.contains("feed_post_text") == true }
            return heads.mapIndexed { n, h ->
                val next = heads.getOrNull(n + 1)?.top ?: 2f
                h.copy(text = bodies.filter { it.top > h.top && it.top < minOf(next, h.top + 0.4f) }.minByOrNull { it.top }?.words?.let { uncut(it) }?.let(::clip))
            }
        }
        val times = v.filter { it.words?.trim()?.let(TH_TIME::matches) == true }
        val heads = v.filter { i ->
            val t = i.text?.trim() ?: return@filter false
            USERNAME.matches(t) && t.any(Char::isLetter) && !TH_TIME.matches(t) && times.any { kotlin.math.abs(it.top - i.top) < 0.02f && it !== i }
        }.sortedBy { it.top }.distinctBy { it.text!!.trim().lowercase() to (it.top * 50).toInt() }
        return heads.mapIndexed { n, h ->
            val next = heads.getOrNull(n + 1)?.top ?: 2f
            val who = h.text!!.trim()
            val text = v.filter { it.top > h.top + 0.005f && it.top < minOf(next, h.top + 0.4f) }.sortedBy { it.top }
                .mapNotNull { it.text?.trim() }
                .firstOrNull { t -> t.length >= 8 && !t.equals(who, true) && !TH_TIME.matches(t) && !TH_NOT_TEXT.matches(t) && !isChrome(t) }
            ThreadsPost(who, text?.let { uncut(it) }?.let(::clip), h.top)
        }
    }

    private fun threads(v: List<ViewInfo>): Moment {
        val tab = selectedTab(v)
        val section = when {
            tab?.startsWith("message") == true || tab?.startsWith("inbox") == true -> "messages"
            tab?.startsWith("search") == true -> "search"
            tab?.startsWith("activity") == true || tab?.startsWith("notification") == true -> "notifications"
            tab?.startsWith("profile") == true -> "profile"
            tab?.startsWith("home") == true || tab?.startsWith("feed") == true -> "home"
            threadsPosts(v).isNotEmpty() -> "home"
            else -> "other"
        }
        if (section != "home") return Moment(section)
        val p = threadsPosts(v).lastOrNull { it.top <= 0.5f } ?: threadsPosts(v).firstOrNull()
        return Moment(section, p?.who, p?.text)
    }

    // Pinterest -----------------------------------------------------------------------------------

    private fun pinterest(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            ids.anyHas("conversation", "inbox_") || tab?.startsWith("inbox") == true || tab?.startsWith("messages") == true -> "messages"
            ids.anyHas("closeup", "pin_title", "pin_creator") -> "pin"
            ids.anyHas("search_bar", "search_query") || tab?.startsWith("search") == true -> "search"
            tab?.startsWith("saved") == true || tab?.startsWith("profile") == true -> "profile"
            tab?.startsWith("home") == true -> "home"
            else -> "other"
        }
        return if (section == "pin") Moment(section,
            byId(v, 0.6f, "creator", "user_name", "pinner")?.words,
            byId(v, 0.5f, "pin_title", "title")?.words ?: longest(v, 0.4f, 0.9f, min = 8))
        else Moment(section)
    }
}

/** A moment noted in an app at [t] (ms). A browser's page also has its [domain] and [url] (Build 37). */
data class AppMark(val pkg: String, val t: Long, val section: String, val who: String?, val item: String?, val domain: String? = null, val url: String? = null)

/** A stretch of one app session spent on one moment. */
data class AppPiece(val pkg: String, val start: Long, val end: Long, val mark: AppMark?)

/**
 * The moments noted inside apps (file `inapp.tsv`, 8 days), and the phone's report of them
 * (devices.meta.inApps): counts per part, the last few moments, and a sample of each part's views.
 */
class InAppLog private constructor(private val file: File) {
    private var marks: MutableList<AppMark>? = null
    private val last = HashMap<String, AppMark>()

    private fun load(): MutableList<AppMark> = marks ?: run {
        val cutoff = System.currentTimeMillis() - KEEP_MS
        val l = runCatching { file.readLines() }.getOrDefault(emptyList()).mapNotNull(::decode).filter { it.t >= cutoff }.toMutableList()
        l.forEach { last[it.pkg] = it }
        marks = l
        l
    }

    /**
     * What [pkg] shows now. A read that finds the same part but no one (a reel still loading)
     * keeps the moment going; a caption that grows ("… more" opened) is the same moment.
     */
    @Synchronized fun note(pkg: String, t: Long, m: InApp.Moment) {
        val l = load()
        val prev = last[pkg]
        if (prev != null && prev.section == m.section) {
            if (m.who == null && m.item == null) return
            val sameWho = m.who == null || prev.who == null || prev.who.equals(m.who, ignoreCase = true)
            val sameItem = m.item == null || prev.item == null || prev.item.take(40) == m.item.take(40) || m.item.startsWith(prev.item.removeSuffix("…").take(30))
            if (sameWho && sameItem) {
                if ((prev.who == null && m.who != null) || (prev.item == null && m.item != null) || (m.item != null && (prev.item?.length ?: 0) < m.item.length && sameItem)) {
                    val i = l.indexOfLast { it === prev }
                    val next = prev.copy(who = prev.who ?: m.who, item = if ((m.item?.length ?: 0) > (prev.item?.length ?: 0)) m.item else prev.item)
                    if (i >= 0) l[i] = next
                    last[pkg] = next
                    save(l)
                }
                return
            }
        }
        val mark = AppMark(pkg, t, m.section, m.who, m.item)
        l += mark
        last[pkg] = mark
        if (l.size % 300 == 0) l.removeAll { it.t < t - KEEP_MS }
        save(l)
    }

    @Synchronized fun marks(): List<AppMark> = load().toList()

    // Report ---------------------------------------------------------------------------------------

    private class Sample(val at: Long, val ids: List<String>, val texts: List<String>)
    private val samples = HashMap<String, Sample>()

    /** Keeps what a part of an app looks like (view ids, a few texts) once every few minutes. */
    @Synchronized fun sample(pkg: String, section: String, v: List<ViewInfo>, now: Long) {
        val k = "$pkg|$section"
        if (now - (samples[k]?.at ?: 0) < 3 * 60_000) return
        val ids = v.mapNotNull { it.id }.distinct().take(40)
        val texts = if (section == "messages") emptyList() else v.filter { it.words != null }.take(18).map { i ->
            "${"%.2f".format(i.top)} ${i.id ?: "-"}${if (i.selected) " [sel]" else ""}: ${(i.words ?: "").replace('\n', ' ').take(70)}"
        }
        samples[k] = Sample(now, ids, texts)
    }

    @Synchronized fun report(now: Long): Map<String, Map<String, Any?>> {
        val day = load().filter { it.t > now - 86_400_000 }
        // The apps with their own reader in full; any other app only as a count of its screens.
        val others = day.filter { InApp.appOf(it.pkg).let { a -> a == InApp.App.OTHER || a == InApp.App.CHAT } }
        val pkgs = (day.map { it.pkg } + samples.keys.map { it.substringBefore('|') }).toSet() - others.map { it.pkg }.toSet()
        return pkgs.associateWith<String, Map<String, Any?>> { pkg ->
            val mine = day.filter { it.pkg == pkg }
            mapOf(
                "moments24h" to mine.size,
                "withWho" to mine.count { it.who != null },
                "withItem" to mine.count { it.item != null },
                "sections" to mine.groupingBy { it.section }.eachCount(),
                "recent" to mine.takeLast(8).map { m -> "${java.time.Instant.ofEpochMilli(m.t)} ${m.section} | ${m.who ?: "-"} | ${m.item?.take(60) ?: ""}" },
                "samples" to samples.filterKeys { it.startsWith("$pkg|") }.mapKeys { it.key.substringAfter('|') }
                    .mapValues { (_, s) -> mapOf("at" to s.at, "ids" to s.ids, "texts" to s.texts) },
                // Which Reddit screen subreddit blocking thought each was (no names of what you read).
                "detector" to if (pkg in com.igobyharshy.gatekeeper.catalog.Catalog.redditApps) RedditScreen.trail().filter { " $pkg " in " $it" } else null,
            )
        } + mapOf("otherApps" to others.groupBy { it.pkg }.mapValues { (_, l) -> mapOf("moments24h" to l.size, "withTitle" to l.count { it.item != null }, "last" to l.last().item) })
    }

    private fun save(l: List<AppMark>) {
        runCatching {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(l.joinToString("\n", transform = ::encode))
            tmp.renameTo(file)
        }
    }

    private fun clean(s: String?) = s?.replace('\t', ' ')?.replace('\n', ' ')?.take(200).orEmpty()
    private fun encode(m: AppMark) = listOf(m.pkg, m.t.toString(), m.section, clean(m.who), clean(m.item)).joinToString("\t")
    private fun decode(line: String): AppMark? {
        val p = line.split('\t')
        if (p.size < 5) return null
        return AppMark(p[0], p[1].toLongOrNull() ?: return null, p[2], p[3].ifEmpty { null }, p[4].ifEmpty { null })
    }

    companion object {
        private const val KEEP_MS = 8L * 24 * 3_600_000

        @Volatile private var instance: InAppLog? = null
        fun get(context: android.content.Context): InAppLog = instance ?: synchronized(this) {
            instance ?: InAppLog(File(context.filesDir, "inapp.tsv")).also { instance = it }
        }

        /**
         * One app session cut where the moments change: each piece carries the moment shown then.
         * A moment from before the session counts only if it was noted just before it began
         * (the screen that opened the app). Pieces under a second join the one before.
         */
        fun pieces(pkg: String, start: Long, end: Long, marks: List<AppMark>, carryMs: Long = 3_000): List<AppPiece> {
            val mine = marks.filter { it.pkg == pkg && it.t < end }.sortedBy { it.t }
            if (mine.isEmpty()) return listOf(AppPiece(pkg, start, end, null))
            // A browser shows the same tab when it's opened again ([carryMs] hours), an app a new screen.
            var cur: AppMark? = mine.lastOrNull { it.t <= start }?.takeIf { start - it.t < carryMs }
            var at = start
            val out = ArrayList<AppPiece>()
            for (m in mine) {
                if (m.t <= start) continue
                if (m.t - at >= 1_000) { out += AppPiece(pkg, at, m.t, cur); at = m.t }
                else if (out.isEmpty()) { /* the opening moment replaces nothing */ }
                cur = m
            }
            if (end > at) out += AppPiece(pkg, at, end, cur)
            // Neighbours with the same moment are one piece.
            val joined = ArrayList<AppPiece>()
            for (p in out) {
                val l = joined.lastOrNull()
                if (l != null && l.end == p.start && same(l.mark, p.mark)) joined[joined.size - 1] = l.copy(end = p.end) else joined += p
            }
            return joined
        }

        private fun same(a: AppMark?, b: AppMark?) = a?.section == b?.section && a?.who == b?.who && a?.item == b?.item && a?.domain == b?.domain && a?.url == b?.url
    }
}

/**
 * What was tapped last in Reddit (Build 53): Reddit 2026.50's community and post pages show
 * Gatekeeper nothing, so the post or community tapped to open them names them. A community stays
 * until home or another community is opened; a post until the next post is tapped or home shows.
 * Taps only: nothing is guessed from what was on screen before.
 */
object RedditNav {
    data class Tap(val community: String, val title: String?)

    private var post: Tap? = null
    private var community: String? = null

    @Synchronized fun tap(t: Tap) {
        if (t.title == null) { community = t.community; post = null } else post = t
    }

    /** The home feed is in front: nothing opened from before is open now. */
    @Synchronized fun home() { post = null; community = null }

    @Synchronized fun post(): Tap? = post ?: community?.let { Tap(it, null) }
    @Synchronized fun community(): String? = community
}
