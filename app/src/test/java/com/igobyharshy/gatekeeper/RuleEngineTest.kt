package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.engine.ConditionEvaluator
import com.igobyharshy.gatekeeper.engine.Decision
import com.igobyharshy.gatekeeper.engine.RuleEngine
import com.igobyharshy.gatekeeper.engine.Label
import com.igobyharshy.gatekeeper.engine.ViewInfo
import com.igobyharshy.gatekeeper.engine.Screen
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.engine.containsPhrase
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.model.SiteRule
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.StrictMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** A screen made of plain strings, standing in for what the accessibility service sees. */
private class FakeScreen(
    override val pkg: String,
    private val visible: List<String> = emptyList(),
    private val url: String? = null,
    private val title: String? = null,
    private val ids: Set<String> = emptySet(),
    private val selectedTabs: Set<String> = emptySet(),
    private val labels: List<Label> = emptyList(),
    override val className: String? = null,
    override val eventTexts: List<String> = emptyList(),
    override val windowChange: Boolean = true,
    private val channel: String? = null,
    private val pageTitle: String? = null,
    private val views: List<ViewInfo> = emptyList(),
) : Screen {
    override fun views() = views
    override fun pageChannel() = channel?.lowercase()
    override fun pageTitleLower() = pageTitle?.lowercase()
    override fun url() = url?.lowercase()
    override fun title() = title?.lowercase()
    override fun containsText(phrase: String) = visible.any { containsPhrase(it, phrase) } || eventTexts.any { containsPhrase(it, phrase) }
    override fun hasViewId(fullId: String) = fullId in ids
    override fun isTabSelected(label: String) = selectedTabs.any { it.startsWith(label, ignoreCase = true) }
    override fun entityHeader(): String? = null
    override fun labels() = labels
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RuleEngineTest {

    private val context = RuntimeEnvironment.getApplication()
    private val engine = RuleEngine(
        conditions = ConditionEvaluator(context, UsageTracker(context)),
        guard = SettingsGuard("Gatekeeper"),
        essentials = { setOf("com.google.android.apps.nexuslauncher", "com.igobyharshy.gatekeeper") },
        appLabel = { it.substringAfterLast('.').replaceFirstChar { c -> c.uppercase() } },
    )

    private fun state(vararg profiles: Profile, strict: StrictMode = StrictMode()) = AppState(profiles = profiles.toList(), strict = strict)

    private fun keywords(vararg words: String, targets: KeywordTargets = KeywordTargets()) =
        Profile(id = "k", name = "Keywords", items = listOf(Item.Keywords(words.toList(), targets)))

    @Test fun blocks_an_app_and_goes_home() {
        val p = Profile(id = "g", name = "Games", items = listOf(Item.Apps(listOf("com.mojang.minecraftpe"))))
        val d = engine.decide(FakeScreen("com.mojang.minecraftpe"), state(p))
        assertTrue(d is Decision.Block)
        d as Decision.Block
        assertEquals(Decision.Action.HOME, d.action)
        assertEquals(BlockReason.Kind.APP, d.reason.kind)
    }

    @Test fun other_apps_are_not_blocked() {
        val p = Profile(id = "g", name = "Games", items = listOf(Item.Apps(listOf("com.mojang.minecraftpe"))))
        assertNull(engine.decide(FakeScreen("com.whatsapp", visible = listOf("Chats")), state(p)))
    }

    private val withSettings = KeywordTargets(customApps = setOf("com.android.settings"))

    @Test fun settings_keyword_blocks_the_page_by_title() {
        val d = engine.decide(FakeScreen("com.android.settings", title = "Device admin apps"), state(keywords("admin", targets = withSettings)))
        assertTrue(d is Decision.Block)
        d as Decision.Block
        assertEquals(BlockReason.Kind.KEYWORD, d.reason.kind)
        assertEquals("Settings", d.reason.where)
        assertEquals(Decision.Action.BACK, d.action)
    }

    @Test fun settings_keyword_matches_the_activate_dialog_title() {
        val screen = FakeScreen("com.android.settings", eventTexts = listOf("activate device admin app?"), windowChange = true)
        assertTrue(engine.decide(screen, state(keywords("device admin", targets = withSettings))) is Decision.Block)
    }

    @Test fun settings_keyword_ignores_rows_that_are_not_the_title() {
        val screen = FakeScreen("com.android.settings", title = "Security & privacy", visible = listOf("Device admin apps"))
        assertNull(engine.decide(screen, state(keywords("admin", targets = withSettings))))
    }

    @Test fun settings_only_when_added_to_your_apps() {
        val screen = FakeScreen("com.android.settings", title = "Device admin apps")
        assertNull(engine.decide(screen, state(keywords("admin"))))
        val paused = withSettings.copy(disabledCustomApps = setOf("com.android.settings"))
        assertNull(engine.decide(screen, state(keywords("admin", targets = paused))))
    }

    @Test fun keywords_match_whole_words_only() {
        assertTrue(containsPhrase("Device admin apps", "admin"))
        assertFalse(containsPhrase("Badminton finals", "admin"))
        assertTrue(containsPhrase("MINECRAFT speedrun", "minecraft"))
        assertTrue(containsPhrase("best patch notes today", "patch notes"))
    }

    @Test fun browser_keyword_in_url_or_page() {
        val s = state(keywords("minecraft"))
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "youtube.com/results?search_query=minecraft"), s) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "example.com", visible = listOf("Minecraft tips")), s) is Decision.Block)
        assertNull(engine.decide(FakeScreen("com.android.chrome", url = "example.com", visible = listOf("Recipes")), s))
    }

    @Test fun social_app_keyword_on_screen() {
        val d = engine.decide(FakeScreen("com.google.android.youtube", visible = listOf("Daily Drama · 2M views")), state(keywords("daily drama")))
        assertTrue(d is Decision.Block)
    }

    @Test fun keywords_skip_apps_outside_the_profile() {
        assertNull(engine.decide(FakeScreen("com.example.notes", visible = listOf("minecraft")), state(keywords("minecraft"))))
        val withApp = keywords("minecraft", targets = KeywordTargets(customApps = setOf("com.example.notes")))
        assertTrue(engine.decide(FakeScreen("com.example.notes", visible = listOf("minecraft")), state(withApp)) is Decision.Block)
    }

    @Test fun websites_by_domain_and_path() {
        val p = Profile(id = "w", name = "Sites", items = listOf(Item.Websites(listOf("reddit.com/r/drama", "poki.com"))))
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "https://www.reddit.com/r/drama/top"), state(p)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "games.poki.com/x"), state(p)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("com.android.chrome", url = "reddit.com/r/android"), state(p)))
    }

    @Test fun sections_by_view_id_or_selected_tab() {
        val p = Profile(id = "s", name = "Shorts", items = listOf(Item.Sections(listOf(SectionRule("yt_shorts"), SectionRule("ig_reels")))))
        assertTrue(engine.decide(FakeScreen("com.google.android.youtube", ids = setOf("com.google.android.youtube:id/reel_recycler")), state(p)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("com.instagram.android", selectedTabs = setOf("Reels")), state(p)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("com.google.android.youtube", visible = listOf("Home")), state(p)))
    }

    @Test fun allow_only_blocks_everything_else_but_essentials() {
        val p = Profile(id = "a", name = "Focus", mode = Mode.ALLOW_ONLY, items = listOf(Item.Apps(listOf("com.google.android.gm"))))
        assertTrue(engine.decide(FakeScreen("com.instagram.android"), state(p)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("com.google.android.gm"), state(p)))
        assertNull(engine.decide(FakeScreen("com.google.android.apps.nexuslauncher"), state(p)))
    }

    @Test fun paused_profiles_do_nothing() {
        val p = Profile(id = "g", name = "Games", items = listOf(Item.Apps(listOf("com.mojang.minecraftpe"))), pausedUntil = Long.MAX_VALUE)
        assertNull(engine.decide(FakeScreen("com.mojang.minecraftpe"), state(p)))
    }

    @Test fun strict_mode_closes_accessibility_settings_that_list_gatekeeper() {
        val strict = StrictMode(enabled = true)
        val d = engine.decide(FakeScreen("com.android.settings", title = "Accessibility", visible = listOf("Gatekeeper")), state(strict = strict))
        assertTrue(d is Decision.Block)
        assertEquals(BlockReason.Kind.PROTECTED_SETTING, (d as Decision.Block).reason.kind)
        // Other Settings pages stay usable.
        assertNull(engine.decide(FakeScreen("com.android.settings", title = "Display"), state(strict = strict)))
    }

    @Test fun strict_mode_closes_gatekeepers_app_info_on_newer_android_too() {
        // Newer Settings draw App info without the header view the older check looked for.
        fun appInfo(name: String) = FakeScreen("com.android.settings", labels = listOf(
            Label("app info", null, 0.05f), Label(name, null, 0.2f), Label("open", null, 0.3f), Label("uninstall", null, 0.3f), Label("force stop", null, 0.3f),
        ))
        val strict = StrictMode(enabled = true, settingsProtection = com.igobyharshy.gatekeeper.model.SettingsProtection.OFF)
        val d = engine.decide(appInfo("gatekeeper"), state(strict = strict))
        assertTrue(d is Decision.Block)
        assertEquals(BlockReason.Kind.PROTECTED_SETTING, (d as Decision.Block).reason.kind)
        // Another app's App info stays open, and so does Gatekeeper's with the switch off or Strict Mode off.
        assertNull(engine.decide(appInfo("youtube"), state(strict = strict)))
        assertNull(engine.decide(appInfo("gatekeeper"), state(strict = strict.copy(blockOwnAppInfo = false))))
        assertNull(engine.decide(appInfo("gatekeeper"), state(strict = StrictMode(enabled = false))))
    }

    @Test fun strict_mode_lets_gatekeeper_be_made_device_admin_but_not_unmade() {
        val strict = StrictMode(enabled = true)
        val adminScreen = FakeScreen("com.android.settings", title = "Device admin app", className = "com.android.settings.DeviceAdminAdd", visible = listOf("Gatekeeper"))
        fun engineWith(adminGranted: Boolean) = RuleEngine(
            conditions = ConditionEvaluator(context, UsageTracker(context)),
            guard = SettingsGuard("Gatekeeper") { p -> p != com.igobyharshy.gatekeeper.util.Permission.DEVICE_ADMIN || adminGranted },
            essentials = { setOf("com.igobyharshy.gatekeeper") },
            appLabel = { it },
        )
        // Not an admin yet: the screen that makes Gatekeeper one stays open, even with all of Settings blocked.
        assertNull(engineWith(adminGranted = false).decide(adminScreen, state(strict = strict)))
        assertNull(engineWith(adminGranted = false).decide(adminScreen, state(strict = strict.copy(settingsProtection = com.igobyharshy.gatekeeper.model.SettingsProtection.ALL_SETTINGS))))
        // Already an admin: the same screen could only remove it, so it's closed.
        assertTrue(engineWith(adminGranted = true).decide(adminScreen, state(strict = strict)) is Decision.Block)
    }

    // Synced profiles (Build 26) -----------------------------------------------------------------

    @Test fun synced_site_rules_match_the_address_bar() {
        val p = Profile(id = "s", name = "Sites", items = listOf(Item.Sites(listOf(SiteRule("domain", "equals", "reddit.com"), SiteRule("url", "equals", "https://www.youtube.com/@DJPeachCobbler")))))
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "old.reddit.com/r/x"), state(p)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "m.youtube.com/@DJPeachCobbler"), state(p)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("com.android.chrome", url = "youtube.com/@Someone"), state(p)))
        assertNull(engine.decide(FakeScreen("com.android.chrome", url = "notreddit.com"), state(p)))
    }

    private val channels = Profile(id = "c", name = "Channels", items = listOf(Item.Channels(listOf("mrbeast", "@asmontv"))))

    @Test fun a_blocked_channel_under_a_video_blocks() {
        val watch = FakeScreen("org.schabi.newpipe", labels = listOf(Label("mrbeast", "org.schabi.newpipe:id/detail_uploader_text_view", 0.4f)))
        assertTrue(engine.decide(watch, state(channels)) is Decision.Block)
        val yt = FakeScreen("app.revanced.android.youtube", labels = listOf(Label("@asmontv", null, 0.2f)))
        assertTrue(engine.decide(yt, state(channels)) is Decision.Block)
    }

    @Test fun outside_browsers_a_channel_name_works_like_a_keyword() {
        // Build 35: any app, the name anywhere on screen (a feed too).
        val feed = FakeScreen("com.google.android.youtube", labels = listOf(Label("mrbeast · 2m views · 3 days ago", null, 0.6f)))
        assertTrue(engine.decide(feed, state(channels)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("org.schabi.newpipe", eventTexts = listOf("New from @asmontv")), state(channels)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("com.whatsapp", labels = listOf(Label("watch this mrbeast video", null, 0.5f))), state(channels)) is Decision.Block)
        // Never in Settings, Android's own screens or Gatekeeper.
        assertNull(engine.decide(FakeScreen("com.android.settings", labels = listOf(Label("mrbeast", null, 0.5f))), state(channels)))
        assertNull(engine.decide(FakeScreen("com.android.systemui", labels = listOf(Label("mrbeast", null, 0.5f))), state(channels)))
        assertNull(engine.decide(FakeScreen("com.igobyharshy.gatekeeper", labels = listOf(Label("mrbeast", null, 0.5f))), state(channels)))
    }

    @Test fun in_browsers_a_channel_blocks_only_on_youtube() {
        val l = listOf(Label("mrbeast", null, 0.4f))
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "m.youtube.com/watch?v=1", labels = l), state(channels)) is Decision.Block)
        // Any YouTube page showing the name, the home feed included.
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "m.youtube.com/", labels = listOf(Label("mrbeast · 2m views", null, 0.5f))), state(channels)) is Decision.Block)
        // Searching the name elsewhere isn't the channel.
        assertNull(engine.decide(FakeScreen("org.mozilla.firefox", url = "google.com/search?q=mrbeast", pageTitle = "MrBeast - Google Search", labels = listOf(Label("mrbeast", null, 0.3f))), state(channels)))
        assertNull(engine.decide(FakeScreen("app.vanadium.browser", url = "example.com", eventTexts = listOf("watch @asmontv live")), state(channels)))
    }

    @Test fun channels_in_firefox_where_only_the_site_shows() {
        // Firefox's address box shows just "youtube.com"; the video page names its channel by Subscribe.
        assertTrue(engine.decide(FakeScreen("org.mozilla.firefox", url = "youtube.com", channel = "MrBeast"), state(channels)) is Decision.Block)
        // Or the name in the page title or what just changed.
        assertTrue(engine.decide(FakeScreen("org.mozilla.firefox", url = "youtube.com", pageTitle = "MrBeast does a thing - YouTube"), state(channels)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("org.mozilla.firefox", url = "youtube.com", eventTexts = listOf("@asmontv")), state(channels)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("org.mozilla.firefox", url = "youtube.com", pageTitle = "Cooking - YouTube"), state(channels)))
    }

    @Test fun sites_and_keywords_in_firefox_and_vanadium() {
        val sites = Profile(id = "s", name = "Sites", items = listOf(Item.Sites(listOf(SiteRule("domain", "equals", "youtube.com")))))
        assertTrue(engine.decide(FakeScreen("org.mozilla.firefox", url = "youtube.com"), state(sites)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("app.vanadium.browser", url = "m.youtube.com/watch?v=1"), state(sites)) is Decision.Block)
        // A keyword seen in what just changed on the page (the view that changed), like NopoX.
        assertTrue(engine.decide(FakeScreen("org.mozilla.firefox", url = "example.com", eventTexts = listOf("speedboat sunset - justice")), state(keywords("speedboat"))) is Decision.Block)
    }

    @Test fun community_names_count_like_keywords_in_browsers() {
        val r = Profile(id = "r2", name = "Reddit", items = listOf(Item.Communities(listOf("r/drama"))))
        assertTrue(engine.decide(FakeScreen("app.vanadium.browser", url = "example.com", eventTexts = listOf("see r/drama today")), state(r)) is Decision.Block)
        // Browsers left out of the profile's keyword places don't count.
        val off = Profile(id = "c2", name = "Reddit", items = listOf(Item.Keywords(emptyList(), KeywordTargets(disabledBrowsers = setOf("org.mozilla.firefox"))), Item.Communities(listOf("r/drama"))))
        assertNull(engine.decide(FakeScreen("org.mozilla.firefox", url = "google.com", pageTitle = "r/drama - Google Search"), state(off)))
    }

    @Test fun keywords_in_your_apps_only_where_added() {
        val p = keywords("spoiler", targets = KeywordTargets(customApps = setOf("com.whatsapp")))
        assertTrue(engine.decide(FakeScreen("com.whatsapp", visible = listOf("big spoiler inside")), state(p)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("org.thoughtcrime.securesms", visible = listOf("big spoiler inside")), state(p)))
    }

    private val reddit = Profile(id = "r", name = "Reddit", items = listOf(Item.Communities(listOf("r/drama"))))

    @Test fun a_blocked_community_in_firefox_by_its_title() {
        assertTrue(engine.decide(FakeScreen("org.mozilla.firefox", url = "reddit.com", pageTitle = "Big fight : r/Drama"), state(reddit)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("org.mozilla.firefox", url = "reddit.com", pageTitle = "Cute : r/aww"), state(reddit)))
    }

    private fun view(text: String?, top: Float, id: String? = null, desc: String? = null) = ViewInfo(id, text, desc, top, top + 0.03f, 0.05f, false, "TextView")

    @Test fun a_blocked_subreddit_by_address_or_by_the_reddit_screen_you_are_on() {
        // Mobile web: the address, the same rule as on a PC.
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "reddit.com/r/Drama/comments/1"), state(reddit)) is Decision.Block)
        assertTrue(engine.decide(FakeScreen("com.android.chrome", url = "m.reddit.com/r/drama/"), state(reddit)) is Decision.Block)
        assertNull(engine.decide(FakeScreen("com.android.chrome", url = "reddit.com/r/aww"), state(reddit)))
        // The app: its page, a post from it; never its post in the home feed or a search suggestion.
        val page = listOf(view(null, 0f, "feed_lazy_column"), view(null, 0.18f, desc = "r/Drama has 2.4M members."))
        assertTrue(engine.decide(FakeScreen("com.reddit.frontpage", views = page), state(reddit)) is Decision.Block)
        val post = listOf(view(null, 0f, "comment_lazy_column"), view("r/Drama", 0.1f, "creditBar_primary_nameplate"), view("Big fight", 0.15f, "post_title"))
        assertTrue(engine.decide(FakeScreen("com.reddit.frontpage", views = post), state(reddit)) is Decision.Block)
        val feed = listOf(view(null, 0f, "home_tab_bar"), view(null, 0f, "feed_lazy_column"), view("r/Drama", 0.05f), view("Big fight", 0.08f))
        assertNull(engine.decide(FakeScreen("com.reddit.frontpage", views = feed), state(reddit)))
        val search = listOf(view("dra", 0.05f, "search_field"), view("r/Drama", 0.19f, "search_suggestion_subreddit"))
        assertNull(engine.decide(FakeScreen("com.reddit.frontpage", views = search), state(reddit)))
        val other = listOf(view(null, 0f, "feed_lazy_column"), view(null, 0.18f, desc = "r/aww has 37M members."))
        assertNull(engine.decide(FakeScreen("com.reddit.frontpage", views = other), state(reddit)))
    }

    @Test fun hide_distractions_backs_out_quietly_and_switches_feeds() {
        val hide = Profile(id = "hide-distractions", name = "Hide distractions", items = listOf(Item.Sections(listOf(
            SectionRule("yt_shorts", Redirect.QUIET_BACK), SectionRule("yt_home", Redirect.OPEN_SUBSCRIPTIONS),
        ))))
        val shorts = engine.decide(FakeScreen("com.google.android.youtube", ids = setOf("com.google.android.youtube:id/reel_watch_player")), state(hide))
        assertTrue(shorts is Decision.QuietBack)
        val home = engine.decide(FakeScreen("app.revanced.android.youtube", selectedTabs = setOf("Home")), state(hide))
        assertTrue(home is Decision.RedirectTab)
        assertEquals(listOf("Subscriptions"), (home as Decision.RedirectTab).tabHints)
    }
}
