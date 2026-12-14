package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.engine.RedditScreen
import com.igobyharshy.gatekeeper.engine.RedditScreen.Kind
import com.igobyharshy.gatekeeper.engine.ViewInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Subreddit blocking reads which Reddit screen is in front. The screens below follow what the
 * Reddit app showed the accessibility service in Dec 2026 (view ids and texts), with made-up names.
 */
class RedditScreenTest {
    private fun v(text: String?, top: Float, id: String? = null, desc: String? = null, cls: String = "TextView") =
        ViewInfo(id, text, desc, top, top + 0.03f, 0.05f, false, cls)

    private val app = RedditScreen.OFFICIAL

    private val homeFeed = listOf(
        v(null, 0f, "home_tab_bar"), v(null, 0f, "feed_lazy_column"), v(null, 0.9f, "bottom_nav"),
        v(null, 0.06f, "main_top_app_bar_search", desc = "Search Reddit"),
        v(null, 0.04f, "post_unit", desc = "From Gardening, Posted 6 hours ago, First tomatoes"),
        v("r/Gardening", 0.05f), v("r/Cooking", 0.45f),
    )

    @Test fun the_home_feed_never_blocks_even_with_a_blocked_subreddits_post_at_the_top() {
        val c = RedditScreen.read(app, homeFeed)
        assertEquals(Kind.FEED, c.kind)
        assertFalse(c.blockable)
    }

    @Test fun a_communitys_page_is_known_by_its_header() {
        val page = listOf(v(null, 0f, "feed_lazy_column"), v(null, 0.07f, "back_button", desc = "Back"),
            v(null, 0.18f, desc = "r/Gardening has 6.1M members."), v(null, 0.4f, "post_unit", desc = "From Gardening, Posted 2 hours ago, Hi"))
        val c = RedditScreen.read(app, page)
        assertEquals(Kind.COMMUNITY, c.kind)
        assertEquals("r/gardening", c.community)
        assertTrue(c.blockable)
    }

    @Test fun a_post_names_its_community_from_the_nameplate_or_above_its_title() {
        val byPlate = listOf(v(null, 0f, "comment_lazy_column"), v("r/Gardening", 0.1f, "creditBar_primary_nameplate"),
            v("First tomatoes", 0.15f, "post_title"), v("Join the conversation", 0.93f))
        assertEquals(RedditScreen.Context(Kind.POST, "r/gardening", "post screen"), RedditScreen.read(app, byPlate))
        val above = listOf(v(null, 0f, "modern_add_comment_button"), v("r/Cooking", 0.2f), v("u/someone", 0.22f), v("Soup", 0.26f, "post_title"))
        assertEquals("r/cooking", RedditScreen.read(app, above).community)
    }

    @Test fun a_post_without_a_community_on_screen_does_not_block() {
        val sheet = listOf(v(null, 0.37f, "sheet_indicator_view", desc = "Dismiss comments"), v(null, 0.4f, "comment_lazy_column"),
            v("u/someone", 0.43f), v("Video title", 0.48f, "post_title"), v("Join the conversation", 0.93f))
        val c = RedditScreen.read(app, sheet)
        assertEquals(Kind.POST, c.kind)
        assertNull(c.community)
        assertFalse(c.blockable)
    }

    @Test fun search_suggestions_that_list_names_never_block() {
        val search = listOf(v("gard", 0.05f, "search_field", cls = "EditText"), v("Searching in", 0.13f), v("r/Gardening", 0.13f),
            v("r/Gardening", 0.19f, "search_suggestion_subreddit"))
        assertEquals(Kind.SEARCH, RedditScreen.read(app, search).kind)
        val typing = listOf(v("garden", 0.05f, cls = "EditText"), v("r/Gardening", 0.2f), v("r/GardeningUK", 0.26f))
        assertEquals(Kind.SEARCH, RedditScreen.read(app, typing).kind)
    }

    @Test fun a_community_opened_from_search_blocks() {
        val opened = listOf(v(null, 0f, "feed_lazy_column"), v(null, 0.18f, desc = "r/Gardening has 912 members."))
        assertEquals("r/gardening", RedditScreen.read(app, opened).community)
    }

    @Test fun views_it_has_never_seen_mean_no_block() {
        val renamed = listOf(v(null, 0f, "new_feed_list"), v("r/Gardening", 0.06f), v("Something", 0.3f))
        val c = RedditScreen.read(app, renamed)
        assertEquals(Kind.UNKNOWN, c.kind)
        assertFalse(c.blockable)
        assertFalse(RedditScreen.read(app, emptyList()).blockable)
    }

    @Test fun other_reddit_apps_block_only_on_a_lone_toolbar_name() {
        val pkg = "ml.docilealligator.infinityforreddit"
        val community = listOf(v("r/Gardening", 0.04f), v("First tomatoes", 0.2f), v("r/Gardening", 0.3f))
        assertEquals("r/gardening", RedditScreen.read(pkg, community).community)
        val feed = listOf(v("r/Gardening", 0.04f), v("First tomatoes", 0.1f), v("r/Cooking", 0.4f))
        assertEquals(Kind.FEED, RedditScreen.read(pkg, feed).kind)
        val lower = listOf(v("r/Gardening", 0.3f))
        assertFalse(RedditScreen.read(pkg, lower).blockable)
    }
}
