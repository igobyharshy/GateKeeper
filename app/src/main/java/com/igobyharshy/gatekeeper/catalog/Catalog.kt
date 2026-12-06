package com.igobyharshy.gatekeeper.catalog

/**
 * Built-in knowledge about other apps. View IDs change when apps update, so every hint here is
 * best-effort and should eventually move to a downloadable rule file (see README › Roadmap).
 */
data class KnownApp(val pkg: String, val name: String, val urlBarIds: List<String> = emptyList())

object Catalog {

    /**
     * Browsers, with where each one's address bar is. One list for blocking and for counting
     * sites (Build 33). Firefox and its forks draw their toolbar with Compose and tag the address
     * box ADDRESSBAR_URL_BOX instead of giving it a view id (NopoX and StayFree read it the same
     * way); NodeScreen also finds it by walking the browser's own views when a lookup misses.
     */
    val browsers = listOf(
        KnownApp("com.android.chrome", "Chrome", listOf("com.android.chrome:id/url_bar")),
        KnownApp("org.mozilla.firefox", "Firefox", firefox("org.mozilla.firefox")),
        KnownApp("app.vanadium.browser", "Vanadium", listOf("app.vanadium.browser:id/url_bar")),
        KnownApp("com.brave.browser", "Brave", listOf("com.brave.browser:id/url_bar")),
        KnownApp("com.microsoft.emmx", "Edge", listOf("com.microsoft.emmx:id/url_bar")),
        KnownApp("com.sec.android.app.sbrowser", "Samsung Internet", listOf("com.sec.android.app.sbrowser:id/location_bar_edit_text")),
        KnownApp("com.duckduckgo.mobile.android", "DuckDuckGo", listOf("com.duckduckgo.mobile.android:id/omnibarTextInput")),
        KnownApp("com.vivaldi.browser", "Vivaldi", listOf("com.vivaldi.browser:id/url_bar")),
        KnownApp("com.opera.browser", "Opera", listOf("com.opera.browser:id/url_field")),
        KnownApp("com.opera.gx", "Opera GX", listOf("com.opera.gx:id/addressbarEdit")),
        KnownApp("com.opera.mini.native", "Opera Mini", listOf("com.opera.mini.native:id/url_field")),
        KnownApp("org.mozilla.firefox_beta", "Firefox Beta", firefox("org.mozilla.firefox_beta")),
        KnownApp("org.mozilla.fenix", "Firefox Nightly", firefox("org.mozilla.fenix")),
        KnownApp("org.mozilla.focus", "Firefox Focus", listOf("org.mozilla.focus:id/display_url", "ADDRESSBAR_URL_BOX")),
        KnownApp("org.torproject.torbrowser", "Tor Browser", firefox("org.torproject.torbrowser")),
        KnownApp("io.github.forkmaintainers.iceraven", "Iceraven", firefox("io.github.forkmaintainers.iceraven")),
        KnownApp("us.spotco.fennec_dos", "Mull", firefox("us.spotco.fennec_dos")),
        KnownApp("org.ironfoxoss.ironfox", "IronFox", firefox("org.ironfoxoss.ironfox")),
        KnownApp("com.chrome.beta", "Chrome Beta", listOf("com.chrome.beta:id/url_bar")),
        KnownApp("com.chrome.dev", "Chrome Dev", listOf("com.chrome.dev:id/url_bar")),
        KnownApp("com.kiwibrowser.browser", "Kiwi", listOf("com.kiwibrowser.browser:id/url_bar")),
        KnownApp("org.cromite.cromite", "Cromite", listOf("org.cromite.cromite:id/url_bar")),
        KnownApp("com.ecosia.android", "Ecosia", listOf("com.ecosia.android:id/url_bar")),
        KnownApp("com.sec.android.app.sbrowser.beta", "Samsung Internet Beta", listOf("com.sec.android.app.sbrowser.beta:id/location_bar_edit_text")),
    )

    private fun firefox(pkg: String) = listOf("$pkg:id/mozac_browser_toolbar_url_view", "ADDRESSBAR_URL_BOX")

    val social = listOf(
        KnownApp("com.instagram.android", "Instagram"),
        KnownApp("com.google.android.youtube", "YouTube"),
        KnownApp("com.twitter.android", "X"),
        KnownApp("com.reddit.frontpage", "Reddit"),
        KnownApp("com.facebook.katana", "Facebook"),
        KnownApp("com.zhiliaoapp.musically", "TikTok"),
        KnownApp("com.snapchat.android", "Snapchat"),
        KnownApp("com.instagram.barcelona", "Threads"),
        KnownApp("com.pinterest", "Pinterest"),
        KnownApp("com.linkedin.android", "LinkedIn"),
        KnownApp("org.telegram.messenger", "Telegram"),
    )

    /** Avatar colours for known apps that aren't installed (letter avatars). */
    private val brands = mapOf(
        "com.android.chrome" to 0xFF1A73E8, "org.mozilla.firefox" to 0xFFE66000, "com.microsoft.emmx" to 0xFF0C59A4,
        "com.sec.android.app.sbrowser" to 0xFF7550D8, "com.brave.browser" to 0xFFFB542B, "com.opera.browser" to 0xFFD10019,
        "com.duckduckgo.mobile.android" to 0xFFDE5833, "com.vivaldi.browser" to 0xFFEF3939,
        "com.instagram.android" to 0xFFC13584, "com.google.android.youtube" to 0xFFE53935, "com.twitter.android" to 0xFF1F1F1F,
        "com.reddit.frontpage" to 0xFFFF4500, "com.facebook.katana" to 0xFF1877F2, "com.zhiliaoapp.musically" to 0xFF1F1F1F,
        "com.snapchat.android" to 0xFFE6C800, "com.instagram.barcelona" to 0xFF1F1F1F, "com.pinterest" to 0xFFE60023,
        "com.linkedin.android" to 0xFF0A66C2, "org.telegram.messenger" to 0xFF2AABEE, "com.whatsapp" to 0xFF1EA952,
    )

    fun brandColor(pkg: String): Long? = brands[pkg]

    /** Address bar ids tried in any browser, including ones the user added. */
    /** Address bar ids most browsers built on Chromium or Firefox use, for browsers not listed above. */
    val genericUrlBarIds = listOf("url_bar", "url_field", "address_bar", "addressBar", "addressbarEdit", "location_bar_edit_text", "mozac_browser_toolbar_url_view")

    /** Where page titles live: Settings collapsing toolbars, dialogs and common app bars. */
    fun titleIds(pkg: String) = listOf(
        "$pkg:id/collapsing_appbar_extended_title",
        "$pkg:id/collapsing_toolbar",
        "$pkg:id/action_bar_title",
        "$pkg:id/toolbar_title",
        "android:id/alertTitle",
        "$pkg:id/alertTitle",
    )

    private val browserPkgs = browsers.map { it.pkg }.toSet()

    fun isKnownBrowser(pkg: String) = pkg in browserPkgs

    fun urlBarIds(pkg: String): List<String> =
        (browsers.firstOrNull { it.pkg == pkg }?.urlBarIds.orEmpty() + genericUrlBarIds.map { "$pkg:id/$it" }).distinct()

    /** A section of another app that can be blocked on its own (Reels, Shorts, Status…). */
    data class SectionDef(
        val id: String,
        val pkg: String,
        val appName: String,
        val name: String,
        /** Matches if any visible view id contains one of these. */
        val viewIdHints: List<String> = emptyList(),
        /** Matches if a *selected* tab/button has one of these descriptions. */
        val selectedTabHints: List<String> = emptyList(),
        val isHomeFeed: Boolean = false,
        /** The same app under other packages (ReVanced and other YouTube builds). */
        val otherPkgs: List<String> = emptyList(),
    ) {
        fun covers(p: String) = p == pkg || p in otherPkgs
        /** View ids are named after the app's own package, also in a rebuilt app. */
        fun idPkgs(p: String) = listOf(p, pkg).distinct()
    }

    /** YouTube rebuilt under another package name: the same screens. */
    val youtubeBuilds = listOf("app.revanced.android.youtube", "app.rvx.android.youtube", "com.vanced.android.youtube")

    /**
     * Apps that play YouTube: the official app, rebuilt ones, and other clients (NewPipe, Tubular,
     * LibreTube, Grayjay, SkyTube). A blocked channel is looked for in these and in browsers.
     */
    val videoApps = setOf(
        "com.google.android.youtube", "org.schabi.newpipe", "org.schabi.newpipe.debug", "org.polymorphicshade.tubular",
        "org.polymorphicshade.newpipe", "com.github.libretube", "com.futo.platformplayer", "free.rm.skytube.oss", "free.rm.skytube.extra",
    ) + youtubeBuilds

    /** Reddit apps: the official one and third-party readers. A blocked community is looked for in these and in browsers. */
    val redditApps = setOf(
        "com.reddit.frontpage", "ml.docilealligator.infinityforreddit", "com.rubenmayayo.reddit", "org.quantumbadger.redreader",
        "com.laurencedawson.reddit_sync", "com.laurencedawson.reddit_sync.pro", "com.laurencedawson.reddit_sync.dev", "free.reddit.news",
        "reddit.news", "com.onelouder.baconreader", "me.edgan.redditslide", "me.ccrama.redditslide", "org.cygnusx1.continuum",
    )

    val sections = listOf(
        SectionDef("ig_reels", "com.instagram.android", "Instagram", "Reels", viewIdHints = listOf("clips_viewer", "clips_tab"), selectedTabHints = listOf("Reels")),
        SectionDef("ig_explore", "com.instagram.android", "Instagram", "Explore", viewIdHints = listOf("explore_grid"), selectedTabHints = listOf("Search and explore")),
        SectionDef("ig_search", "com.instagram.android", "Instagram", "Search", viewIdHints = listOf("action_bar_search_edit_text")),
        SectionDef("ig_stories", "com.instagram.android", "Instagram", "Stories", viewIdHints = listOf("reel_viewer")),
        SectionDef("ig_home", "com.instagram.android", "Instagram", "Home feed", viewIdHints = listOf("row_feed"), selectedTabHints = listOf("Home"), isHomeFeed = true),
        SectionDef("yt_shorts", "com.google.android.youtube", "YouTube", "Shorts", viewIdHints = listOf("reel_watch_player", "reel_recycler"), selectedTabHints = listOf("Shorts"), otherPkgs = youtubeBuilds),
        SectionDef("yt_search", "com.google.android.youtube", "YouTube", "Search", viewIdHints = listOf("search_edit_text"), otherPkgs = youtubeBuilds),
        SectionDef("yt_home", "com.google.android.youtube", "YouTube", "Home feed", selectedTabHints = listOf("Home"), isHomeFeed = true, otherPkgs = youtubeBuilds),
        SectionDef("yt_comments", "com.google.android.youtube", "YouTube", "Comments", viewIdHints = listOf("comments_entry_point", "engagement_panel"), otherPkgs = youtubeBuilds),
        SectionDef("wa_status", "com.whatsapp", "WhatsApp", "Status", selectedTabHints = listOf("Updates", "Status")),
        SectionDef("sc_spotlight", "com.snapchat.android", "Snapchat", "Spotlight", selectedTabHints = listOf("Spotlight")),
        SectionDef("sc_stories", "com.snapchat.android", "Snapchat", "Stories", selectedTabHints = listOf("Stories")),
        SectionDef("tg_search", "org.telegram.messenger", "Telegram", "Search", selectedTabHints = listOf("Search")),
        SectionDef("fb_reels", "com.facebook.katana", "Facebook", "Reels", selectedTabHints = listOf("Reels", "Video")),
        // Hide distractions only (not offered in profiles): Twitter's "For you" timeline.
        SectionDef("tw_foryou", "com.twitter.android", "Twitter", "For you", selectedTabHints = listOf("For you"), isHomeFeed = true),
    )

    fun section(id: String) = sections.firstOrNull { it.id == id }

    /** Descriptions of the tab Gatekeeper taps when a home feed redirects instead of blocking. */
    val messagesTabHints = listOf("Messages", "Messenger", "Direct", "Inbox")
    val profileTabHints = listOf("Profile", "You")
    val subscriptionsTabHints = listOf("Subscriptions")
    val followingTabHints = listOf("Following")
}
