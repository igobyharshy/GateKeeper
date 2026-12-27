package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.count.CountBook
import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.count.CountLimits
import com.igobyharshy.gatekeeper.count.CountReader
import com.igobyharshy.gatekeeper.count.Sighting
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.engine.ViewInfo
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.model.TimeRange
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

private fun v(text: String?, top: Float, id: String? = null, desc: String? = null) =
    ViewInfo(id, text, desc, top, top + 0.03f, 0.05f, false, "TextView")

private class ScreenOf(override val pkg: String, private val v: List<ViewInfo>) : com.igobyharshy.gatekeeper.engine.Screen {
    override val className: String? = null
    override val eventTexts: List<String> = emptyList()
    override val windowChange = false
    override fun url(): String? = null
    override fun title(): String? = null
    override fun containsText(phrase: String) = false
    override fun hasViewId(fullId: String) = false
    override fun isTabSelected(label: String) = false
    override fun entityHeader(): String? = null
    override fun views() = v
}

/** Reels and posts (17 Dec 2026): what counts on a screen, the day's book, and the limits. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class CountingTest {
    private val reddit = "com.reddit.frontpage"
    private val x = "com.twitter.android"
    private val ig = "com.instagram.android"

    private fun book() = CountBook("2026-12-17", 42L)

    // Reading screens ---------------------------------------------------------------------------

    @Test fun reddit_posts_are_counted_by_their_own_ids() {
        val screen = listOf(
            v("r/example", 0.15f), v("A first post title here", 0.18f, "feed_post_title_t3_1abcd2"),
            v(null, 0.3f, "feed_post_score_action_bar_t3_1abcd2"),
            v("Another post title", 0.55f, "feed_post_title_t3_9zz88y"),
            v(null, 0.95f, "bottom_nav_button_label"),
        )
        val s = CountReader.read(InApp.App.REDDIT, InApp.Moment("home"), screen)!!
        assertEquals(CountKind.POSTS, s.kind)
        assertTrue(s.exact)
        assertEquals(listOf("t3_1abcd2", "t3_9zz88y"), s.items)
    }

    @Test fun reddit_video_feed_counts_reels_and_messages_count_nothing() {
        val video = CountReader.read(InApp.App.REDDIT, InApp.Moment("other"), listOf(v(null, 0f, "full_bleed_video_feed"), v("t", 0.8f, "feed_post_title_t3_aaa111")))!!
        assertEquals(CountKind.REELS, video.kind)
        assertNull(CountReader.read(InApp.App.REDDIT, InApp.Moment("messages"), listOf(v("t", 0.5f, "feed_post_title_t3_aaa111"))))
    }

    @Test fun reddit_2026_post_units_are_counted_by_their_titles() {
        // Reddit 2026.50: the title is tagged, but without the post's id.
        val screen = listOf(
            v("A first post title here", 0.18f, "post_title"), v(null, 0.3f, "post_metadata_bottom"),
            v("Another post title", 0.55f, "post_unit_title_thumbnail_title"),
        )
        val s = CountReader.read(InApp.App.REDDIT, InApp.Moment("home"), screen)!!
        assertEquals(CountKind.POSTS, s.kind)
        assertEquals(2, s.items.size)
        // An opened post is the same post the feed counted (by its title), so it counts once.
        val opened = CountReader.read(InApp.App.REDDIT, InApp.Moment("post", "r/x", "A first post title here"), emptyList())!!
        assertEquals(listOf(s.items.first()), opened.items)
    }

    @Test fun reddit_2026_feed_counts_described_posts_with_their_communities_but_not_ads() {
        val screen = listOf(
            v(null, 0.06f, "home_screen_surface"), v(null, 0.06f, "feed_lazy_column"),
            v(null, 0.06f, desc = "From TwentiesIndia, Posted 7 hours ago, How do people break up after years, 240 upvotes, 465 comments"),
            v(null, 0.32f, desc = "From some_brand, Promoted post, Buy our thing now, "),
            v(null, 0.76f, desc = "From IndianGaming, Posted 5 hours ago, What happened to gaming, 16 upvotes, 4 comments"),
        )
        // The ad is across the middle of the screen: home, with nobody named.
        val m = InApp.read(InApp.App.REDDIT, ScreenOf(reddit, screen))!!
        assertEquals(InApp.Moment("home"), m)
        assertEquals(InApp.Moment("home", "r/TwentiesIndia", "How do people break up after years"), InApp.read(InApp.App.REDDIT, ScreenOf(reddit, screen.take(3))))
        val s = CountReader.read(InApp.App.REDDIT, m, screen)!!
        assertEquals(CountKind.POSTS, s.kind)
        assertEquals(2, s.items.size)
        assertEquals("r/IndianGaming", s.about[s.items[1]]?.who)
        assertEquals("What happened to gaming", s.about[s.items[1]]?.title)
    }

    @Test fun reddit_full_screen_viewer_counts_a_picture_as_a_post_and_names_its_community() {
        val screen = listOf(
            v(null, 0f, "fbp_screen"), v(null, 0f, "content_video_view", desc = "Image, overlays visible"),
            v(null, 0.07f, desc = "r slash KollyGossips"), v(null, 0.82f, desc = "Post title, A thing happened to a friend"),
        )
        val m = InApp.read(InApp.App.REDDIT, ScreenOf(reddit, screen))!!
        assertEquals(InApp.Moment("post", "r/KollyGossips", "A thing happened to a friend"), m)
        assertEquals(CountKind.POSTS, CountReader.read(InApp.App.REDDIT, m, screen)!!.kind)
    }

    @Test fun reddit_pages_that_show_nothing_are_named_by_what_was_tapped() {
        com.igobyharshy.gatekeeper.engine.RedditNav.home()
        val community = listOf(v(null, 0.92f, "bottom_nav"), v("Home", 0.96f, "bottom_nav_button_label"))
        assertEquals("other", InApp.read(InApp.App.REDDIT, ScreenOf(reddit, community))!!.section)
        com.igobyharshy.gatekeeper.engine.RedditNav.tap(InApp.redditTap("r/GTA")!!)
        assertEquals(InApp.Moment("community", "r/GTA"), InApp.read(InApp.App.REDDIT, ScreenOf(reddit, community)))
        com.igobyharshy.gatekeeper.engine.RedditNav.tap(InApp.redditTap("From GTA, Posted 2 hours ago, Trailer 3 is out, 5 upvotes, 1 comment")!!)
        assertEquals(InApp.Moment("post", "r/GTA", "Trailer 3 is out"), InApp.read(InApp.App.REDDIT, ScreenOf(reddit, listOf(v(null, 0f, "box_content")))))
        // From search results.
        assertEquals("r/GTA6PCRecomp", InApp.redditTap("WHEN SHOULD I INSTALL GTA 6, Posted in r/GTA6PCRecomp 4 days ago, 5 upvotes")!!.community)
        com.igobyharshy.gatekeeper.engine.RedditNav.home()
    }

    @Test fun reddit_without_ids_falls_back_to_names_and_titles() {
        val s = CountReader.read(InApp.App.REDDIT, InApp.Moment("community"), listOf(v("r/example", 0.2f), v("A title long enough to read", 0.24f)))!!
        assertFalse(s.exact)
        assertEquals(1, s.items.size)
        // A feed with nothing readable: an empty sighting (counts toward "not counting in this version").
        assertTrue(CountReader.read(InApp.App.REDDIT, InApp.Moment("home"), listOf(v(null, 0.1f, "feed_lazy_column")))!!.items.isEmpty())
    }

    @Test fun x_posts_are_a_handle_and_the_text_under_it() {
        val screen = listOf(
            v("Someone", 0.10f), v("@someone", 0.10f), v("2h", 0.10f), v("The first post says something here", 0.13f), v("12", 0.2f),
            v("Other", 0.40f), v("@other", 0.40f), v("5m", 0.40f), v("Second post with its own words", 0.43f),
        )
        val s = CountReader.read(InApp.App.X, InApp.Moment("home"), screen)!!
        assertEquals(listOf("@someone|the first post says something here", "@other|second post with its own words"), s.items)
        assertNull(CountReader.read(InApp.App.X, InApp.Moment("messages"), screen))
        // The last post's words are still below the edge: it waits; a photo post between two others counts by its time.
        val cut = CountReader.read(InApp.App.X, InApp.Moment("home"), listOf(v("@a", 0.2f), v("3h", 0.2f), v("@b", 0.6f), v("1h", 0.6f), v("@c", 0.97f)))!!
        assertEquals(listOf("@a|3h", "@b|1h"), cut.items)
    }

    @Test fun instagram_reels_and_feed() {
        val reel = CountReader.read(InApp.App.INSTAGRAM, InApp.Moment("reels", "someone", "A caption"), emptyList())!!
        assertEquals(CountKind.REELS, reel.kind)
        assertEquals(listOf("someone|a caption"), reel.items)
        // Still loading: nothing to count yet.
        assertTrue(CountReader.read(InApp.App.INSTAGRAM, InApp.Moment("reels"), emptyList())!!.items.isEmpty())
        val feed = CountReader.read(InApp.App.INSTAGRAM, InApp.Moment("home"), listOf(
            v("someone", 0.1f, "row_feed_photo_profile_name"), v("someone A caption", 0.7f, "row_feed_comment_textview_layout"),
            v("other", 0.85f, "row_feed_photo_profile_name"),
        ))!!
        assertEquals(listOf("someone|someone a caption", "other|"), feed.items)
        assertNull(CountReader.read(InApp.App.INSTAGRAM, InApp.Moment("messages"), emptyList()))
    }

    /** Build 54: Facebook's and Threads' feeds count their posts, one by one, by author and text. */
    @Test fun facebook_and_threads_posts() {
        val fb = listOf(
            v(null, 0.2f, desc = "More options for Sam Lee’s post"), v("Finally finished the garden fence today", 0.25f),
            v(null, 0.7f, desc = "More options for Ana’s post"),
        )
        val s = CountReader.read(InApp.App.FACEBOOK, InApp.Moment("home"), fb)!!
        assertEquals(CountKind.POSTS, s.kind)
        assertEquals(listOf("sam lee|finally finished the garden fence today", "ana|"), s.items)
        assertNull(CountReader.read(InApp.App.FACEBOOK, InApp.Moment("notifications"), fb))
        // Facebook's Reels still count as Reels.
        assertEquals(CountKind.REELS, CountReader.read(InApp.App.FACEBOOK, InApp.Moment("reels", "Sam", "A reel"), emptyList())!!.kind)

        val th = listOf(v("zuck", 0.2f), v("2h", 0.2f), v("Threads now has 400 million people on it", 0.23f), v("someone.else", 0.6f), v("5m", 0.6f))
        val t = CountReader.read(InApp.App.THREADS, InApp.Moment("home"), th)!!
        assertEquals(listOf("zuck|threads now has 400 million people on it", "someone.else|"), t.items)
        assertTrue(CountReader.counts(InApp.App.THREADS))
    }

    /** Build 54: the Home feed (with the bottom bar's Profile tab) can hold the Reels pill only where Reels are. */
    @Test fun instagram_home_is_not_a_reels_pager() {
        val home = listOf(v(null, 0.06f, "main_feed_action_bar"), v("sqintvizion", 0.28f, "row_feed_photo_profile_name"), v("Reels", 0.92f, "clips_tab"), v("Profile", 0.92f, "profile_tab"))
        assertFalse(CountReader.swipeReels("com.instagram.android", home))
    }

    /** Build 54, Instagram on a Pixel 9a: captions have no id, so each post is told apart by its header. */
    @Test fun instagram_posts_by_their_header() {
        val feed = CountReader.read(InApp.App.INSTAGRAM, InApp.Moment("home"), listOf(
            v(null, 0.2f, "row_feed_profile_header", desc = "evolving.ai posted a carousel December 6"), v("evolving.ai\u00a0\u00a0", 0.2f, "row_feed_photo_profile_name"),
            v(null, 0.7f, "row_feed_profile_header", desc = "evolving.ai posted a video December 18"), v("evolving.ai\u00a0\u00a0", 0.7f, "row_feed_photo_profile_name"),
        ))!!
        assertEquals(2, feed.items.size)
        assertEquals("evolving.ai", feed.about[feed.items[0]]!!.who)
    }

    @Test fun youtube_counts_shorts_only() {
        assertEquals(CountKind.REELS, CountReader.read(InApp.App.YOUTUBE, InApp.Moment("shorts", "@chan", "Title"), emptyList())!!.kind)
        assertNull(CountReader.read(InApp.App.YOUTUBE, InApp.Moment("home"), emptyList()))
        assertNull(CountReader.read(InApp.App.PINTEREST, InApp.Moment("home"), emptyList()))
    }

    // The book ------------------------------------------------------------------------------------

    private var clock = 1_000_000L

    /** A look at the screen that stays long enough to count (Build 53: [CountBook.DWELL_MS]). */
    private fun CountBook.see(pkg: String, s: Sighting): Int {
        clock += 60_000
        return observe(pkg, s, clock).size + observe(pkg, s, clock + CountBook.DWELL_MS).size
    }

    private fun posts(vararg items: String, exact: Boolean = true) = Sighting(CountKind.POSTS, items.toList(), exact, "home")

    @Test fun each_post_counts_once_even_when_scrolled_back_to() {
        val b = book()
        assertEquals(2, b.see(reddit, posts("t3_a", "t3_b")))
        assertEquals(1, b.see(reddit, posts("t3_b", "t3_c")))
        assertEquals(0, b.see(reddit, posts("t3_a")))
        assertEquals(3, b.count(reddit, CountKind.POSTS))
        assertEquals(0, b.count(reddit, CountKind.REELS))
    }

    @Test fun a_post_seen_before_its_text_is_one_post() {
        val b = book()
        b.see(x, posts("@a|", exact = false))
        b.see(x, posts("@a|hello there", exact = false))
        b.see(x, posts("@a|hello there", "@b|", exact = false))
        assertEquals(2, b.count(x, CountKind.POSTS))
    }

    @Test fun apps_and_kinds_are_counted_apart_and_together() {
        val b = book()
        b.see(ig, Sighting(CountKind.REELS, listOf("a|1", "b|2"), false, "reels"))
        b.see(reddit, Sighting(CountKind.REELS, listOf("t3_v"), true, "video"))
        assertEquals(3, b.count(listOf(ig, reddit), CountKind.REELS))
        assertEquals(2, b.count(listOf(ig, ig), CountKind.REELS))
    }

    @Test fun a_new_day_starts_from_zero() {
        val b = book()
        b.see(reddit, posts("t3_a"))
        b.rollTo("2026-12-18", 7L)
        assertEquals(0, b.count(reddit, CountKind.POSTS))
        assertEquals(1, b.see(reddit, posts("t3_a")))
    }

    @Test fun feeds_that_never_read_anything_are_not_counted_and_say_so() {
        val b = book()
        repeat(CountBook.MISSES_BEFORE_UNAVAILABLE) { b.see(reddit, posts()) }
        assertTrue(b.unavailable(reddit))
        b.see(reddit, posts("t3_a"))
        assertFalse(b.unavailable(reddit))
    }

    @Test fun the_book_is_kept_without_any_text_and_read_back() {
        val b = book()
        b.see(x, posts("@a|secret words", exact = false))
        val json = b.toJson()
        assertFalse(json.contains("secret"))
        assertFalse(json.contains("@a"))
        val back = CountBook.fromJson(json, "2026-12-17", 1L)
        assertEquals(1, back.count(x, CountKind.POSTS))
        assertEquals(0, back.see(x, posts("@a|secret words", exact = false)))
        // Yesterday's book is not today's.
        assertEquals(0, CountBook.fromJson(json, "2026-12-18", 1L).count(x, CountKind.POSTS))
    }

    @Test fun a_post_counts_only_once_it_has_stayed_on_screen() {
        val b = book()
        // Scrolled past fast: a and b leave the screen before 1.5 s.
        assertEquals(0, b.observe(reddit, posts("t3_a", "t3_b"), 0).size)
        assertEquals(0, b.observe(reddit, posts("t3_b", "t3_c"), 600).size)
        assertEquals(0, b.observe(reddit, posts("t3_c", "t3_d"), 1_200).size)
        // Stopped there: nothing changes on screen, so the counter is asked again.
        assertEquals(2_100L, b.nextSettle())
        assertEquals(1, b.settle(2_100).size) // t3_c, on screen since 600 ms
        assertEquals(1, b.settle(2_700).size) // t3_d
        assertEquals(2, b.count(reddit, CountKind.POSTS))
        assertNull(b.nextSettle())
        // Leaving the app drops what hadn't stayed.
        b.observe(reddit, posts("t3_e"), 3_000)
        b.leave()
        assertEquals(0, b.settle(9_000).size)
    }

    @Test fun what_counted_says_whose_it_was() {
        val b = book()
        val s = Sighting(CountKind.REELS, listOf("a|1"), false, "reels", mapOf("a|1" to com.igobyharshy.gatekeeper.count.About("Ana", "One")))
        b.observe(ig, s, 0)
        val got = b.observe(ig, s, 1_500)
        assertEquals(listOf(com.igobyharshy.gatekeeper.count.Counted(CountKind.REELS, "reels", "Ana", "One")), got)
    }

    // Limits and the counter's words --------------------------------------------------------------

    private val reelsSection = Item.Sections(listOf(SectionRule("ig_reels")))

    @Test fun the_lowest_limit_of_the_profiles_covering_the_app_applies() {
        val a = Profile(name = "A", items = listOf(reelsSection), conditions = listOf(Condition.Scrolled(reels = 30)))
        val b = Profile(name = "B", items = listOf(Item.Apps(listOf(ig))), conditions = listOf(Condition.Scrolled(reels = 20, counter = false)))
        val other = Profile(name = "C", items = listOf(Item.Apps(listOf(reddit))), conditions = listOf(Condition.Scrolled(reels = 5)))
        val l = CountLimits.limitFor(listOf(a, b, other), ig, CountKind.REELS, 1, 600, 0L)!!
        assertEquals(20, l.count); assertFalse(l.counter)
        assertNull(CountLimits.limitFor(listOf(a, b), ig, CountKind.POSTS, 1, 600, 0L))
        assertNull(CountLimits.limitFor(listOf(a), reddit, CountKind.REELS, 1, 600, 0L))
    }

    // Reels and posts together (stored as "scrolls"), across the profile's apps.
    @Test fun reels_and_posts_together_count_reels_and_posts_across_the_profiles_apps() {
        val amazon = "com.amazon.mShop.android.shopping"
        assertEquals(12, com.igobyharshy.gatekeeper.focus.Focus.scrolls(reddit, reels = 2, posts = 10, swipes = 4))
        assertEquals(9, com.igobyharshy.gatekeeper.focus.Focus.scrolls(reddit, reels = 0, posts = 3, swipes = 9))
        assertEquals(7, com.igobyharshy.gatekeeper.focus.Focus.scrolls(ig, reels = 5, posts = 2, swipes = 40))
        // Build 54: swipes in other apps don't count; only Reels and posts do.
        assertEquals(0, com.igobyharshy.gatekeeper.focus.Focus.scrolls(amazon, reels = 0, posts = 0, swipes = 20))
        // While counted together, the separate Reels and posts limits are kept but don't apply.
        val both = Profile(name = "B", items = listOf(Item.Apps(listOf(ig))), conditions = listOf(Condition.Scrolled(reels = 5, posts = 10, scrolls = 40)))
        assertNull(CountLimits.limitFor(listOf(both), ig, CountKind.REELS, 3, 600, 0L))
        assertNull(CountLimits.limitFor(listOf(both), ig, CountKind.POSTS, 3, 600, 0L))
        assertEquals(40, CountLimits.limitFor(listOf(both), ig, CountKind.SCROLLS, 3, 600, 0L)?.count)
        val p = Profile(name = "Scroll", items = listOf(Item.Apps(listOf(reddit, amazon))), conditions = listOf(Condition.Scrolled(scrolls = 30)))
        val l = CountLimits.scrollLimitFor(listOf(p), amazon, 3, 600, 0L)!!
        assertEquals(30, l.count)
        assertEquals(setOf(reddit, amazon), l.apps)
        assertNull(CountLimits.scrollLimitFor(listOf(p), x, 3, 600, 0L))
        assertEquals(setOf(reddit, amazon), CountLimits.scrollApps(listOf(p)))
        // A profile with only a Reels limit counts no swipes.
        assertTrue(CountLimits.scrollApps(listOf(Profile(name = "R", items = listOf(Item.Apps(listOf(ig))), conditions = listOf(Condition.Scrolled(reels = 5))))).isEmpty())
    }

    @Test fun limits_outside_their_days_or_hours_or_paused_dont_apply() {
        val evenings = Profile(name = "E", items = listOf(reelsSection), conditions = listOf(Condition.Time(listOf(TimeRange(18 * 60, 23 * 60))), Condition.Scrolled(reels = 10)))
        assertNull(CountLimits.limitFor(listOf(evenings), ig, CountKind.REELS, 1, 600, 0L))
        assertEquals(10, CountLimits.limitFor(listOf(evenings), ig, CountKind.REELS, 1, 19 * 60, 0L)!!.count)
        val weekdays = Profile(name = "W", items = listOf(reelsSection), conditions = listOf(Condition.Scrolled(reels = 10, days = (1..5).toSet())))
        assertNull(CountLimits.limitFor(listOf(weekdays), ig, CountKind.REELS, 6, 600, 0L))
        val paused = weekdays.copy(pausedUntil = Long.MAX_VALUE)
        assertNull(CountLimits.limitFor(listOf(paused), ig, CountKind.REELS, 1, 600, 0L))
    }

    @Test fun the_counter_says_count_limit_and_kind_and_never_a_wrong_number() {
        assertEquals("12/30 Reels", CountLimits.text(CountKind.REELS, InApp.App.INSTAGRAM, 12, 30, false))
        assertEquals("4 Shorts", CountLimits.text(CountKind.REELS, InApp.App.YOUTUBE, 4, null, false))
        assertEquals("–/50 posts", CountLimits.text(CountKind.POSTS, InApp.App.X, 12, 50, true))
        assertEquals("community · 7 posts", CountLimits.text(CountKind.POSTS, InApp.App.REDDIT, 7, null, false, "community"))
        assertEquals("12 of 30 Reels today", CountLimits.spoken(CountKind.REELS, InApp.App.INSTAGRAM, 12, 30, false))
    }

    /** Build 52, from the real screens (Facebook 591, Reddit 2026.50, X 12.54): the Reels pill pops up in each app's Reels, not in its feed. */
    @Test fun reels_pagers_are_seen_in_each_app() {
        fun tab(desc: String, selected: Boolean) = ViewInfo(null, null, desc, 0.06f, 0.1f, 0.2f, selected, "ActionBar\$Tab")
        val fbFeed = listOf(tab("Home, tab 1 of 6", true), tab("Reels, tab 2 of 6", false), ViewInfo(null, null, "Reel", 0.5f, 0.55f, 0.1f, false, "Button"))
        val fbReels = listOf(tab("Home, tab 1 of 6", false), tab("Reels, tab 2 of 6, 3 new", true), ViewInfo(null, null, "Mute sound", 0.8f, 0.85f, 0.8f, false, "Button"))
        assertFalse(CountReader.swipeReels("com.facebook.katana", fbFeed))
        assertTrue(CountReader.swipeReels("com.facebook.katana", fbReels))
        fun label(d: String) = ViewInfo(null, null, d, 0.9f, 0.95f, 0.1f, false, "Button")
        val fbViewer = listOf(label("Back"), label("Video"), label("Add a comment"), label("View Sam's reels"), label("Mute sound"))
        assertTrue(CountReader.swipeReels("com.facebook.katana", fbViewer))
        assertFalse(CountReader.swipeReels("com.facebook.katana", fbFeed + label("Add a comment")))

        val redditFeed = listOf(v(null, 0.1f, id = "feed_lazy_column"), v("A title", 0.3f, id = "post_unit"))
        val redditVideo = listOf(v(null, 0f, id = "fbp_screen"), v(null, 0f, id = "fbp_vertical_pager"), v(null, 0.1f, id = "fbp_video"))
        assertFalse(CountReader.swipeReels("com.reddit.frontpage", redditFeed))
        assertTrue(CountReader.swipeReels("com.reddit.frontpage", redditVideo))

        assertFalse(CountReader.swipeReels("com.twitter.android", listOf(v("hello there", 0.3f, id = "timeline_post"))))
        assertTrue(CountReader.swipeReels("com.twitter.android", listOf(v(null, 0f, id = "ImmersiveVideo"))))

        assertTrue(CountReader.swipeReels("com.zhiliaoapp.musically", emptyList()))
        assertFalse(CountReader.swipeReels("com.whatsapp", fbReels))
    }

    @Test fun a_swiped_reel_counts_one() {
        val b = CountBook("2026-12-26", 1L)
        b.reel("com.facebook.katana"); b.reel("com.facebook.katana")
        assertEquals(2, b.count("com.facebook.katana", CountKind.REELS))
    }
}
