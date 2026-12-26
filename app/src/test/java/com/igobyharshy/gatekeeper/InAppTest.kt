package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.engine.AppMark
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.engine.InAppLog
import com.igobyharshy.gatekeeper.engine.Screen
import com.igobyharshy.gatekeeper.engine.ViewInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private class ViewsScreen(override val pkg: String, private val v: List<ViewInfo>, private val sub: String? = null) : Screen {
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
    override fun subscribeChannel() = sub
}

private fun t(text: String?, top: Float, id: String? = null, desc: String? = null, selected: Boolean = false) =
    ViewInfo(id, text, desc, top, top + 0.03f, 0.05f, selected, "TextView")

class InAppTest {
    @Test fun instagram_reel_has_its_account_and_caption() {
        val v = listOf(
            t(null, 0f, "clips_viewer_view_pager"),
            t("chef.anna", 0.82f, "clips_author_username"),
            t("Follow", 0.82f),
            t("The easiest pasta you'll ever make, ready in 10 minutes", 0.87f, "clips_caption_component"),
            t("12.4K", 0.6f),
            t(null, 0.95f, desc = "Reels", selected = true),
        )
        val m = InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", v))!!
        assertEquals("reels", m.section)
        assertEquals("chef.anna", m.who)
        assertEquals("The easiest pasta you'll ever make, ready in 10 minutes", m.item)
    }

    @Test fun the_inbox_and_send_buttons_are_not_messages() {
        val v = listOf(t(null, 0.04f, "action_bar_inbox_button"), t(null, 0.7f, "direct_share_button"), t(null, 0.1f, "clips_viewer_view_pager"))
        assertEquals("reels", InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", v))!!.section)
        val profile = listOf(t(null, 0.04f, "action_bar_inbox_button"), t(null, 0.2f, "profile_header_container"))
        assertEquals("profile", InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", profile))!!.section)
    }

    @Test fun instagram_sign_in_pages_are_not_listed() {
        val v = listOf(t("What's your name?", 0.12f, null), t("Next", 0.5f, null))
        assertEquals("other", InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", v))!!.section)
    }

    @Test fun messages_are_never_read() {
        val v = listOf(t(null, 0.1f, "direct_thread_toolbar"), t("hey, see you at 8?", 0.5f, "direct_text_message_text_view"))
        val m = InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", v))!!
        assertEquals(InApp.Moment("messages"), m)
    }

    @Test fun a_youtube_short_has_its_handle_and_title() {
        val v = listOf(
            t(null, 0f, "reel_recycler"),
            t("@mkbhd", 0.8f),
            t("Subscribe", 0.8f),
            t("This phone folds three times", 0.86f),
            t("1.2M", 0.5f),
        )
        val m = InApp.read(InApp.App.YOUTUBE, ViewsScreen("com.google.android.youtube", v))!!
        assertEquals(InApp.Moment("shorts", "@mkbhd", "This phone folds three times"), m)
    }

    @Test fun a_youtube_video_has_its_channel() {
        val v = listOf(t(null, 0f, "watch_player"), t("How rockets land themselves", 0.33f, "title"), t("2.1M views", 0.37f))
        val m = InApp.read(InApp.App.YOUTUBE, ViewsScreen("com.google.android.youtube", v, sub = "Real Engineering"))!!
        assertEquals(InApp.Moment("video", "Real Engineering", "How rockets land themselves"), m)
    }

    @Test fun reddit_and_x_read_the_post_in_the_middle() {
        val r = listOf(
            t("Home", 0.95f, selected = true),
            t("r/Android", 0.3f),
            t("Pixel 11 leak shows a flat camera bar", 0.34f),
            t("r/aww", 0.7f),
            t("Cat discovers snow", 0.74f),
        )
        assertEquals(InApp.Moment("home", "r/Android", "Pixel 11 leak shows a flat camera bar"), InApp.read(InApp.App.REDDIT, ViewsScreen("com.reddit.frontpage", r)))
        val x = listOf(
            t(null, 0.95f, desc = "Home", selected = true),
            t("@nasa", 0.4f),
            t("Artemis III crew named for the first lunar landing since 1972", 0.44f, "tweet_content_text"),
        )
        assertEquals(InApp.Moment("home", "@nasa", "Artemis III crew named for the first lunar landing since 1972"), InApp.read(InApp.App.X, ViewsScreen("com.twitter.android", x)))
    }

    @Test fun any_app_by_its_screen_title_and_chats_never() {
        val settings = listOf(t("Network & internet", 0.08f, "collapsing_toolbar_title"), t("Wi-Fi", 0.3f), t("Mobile network", 0.4f))
        assertEquals(InApp.Moment("screen", null, "Network & internet"), InApp.read(InApp.App.OTHER, ViewsScreen("com.android.settings", settings)))
        val compose = listOf(t("12:41", 0.01f), t("Scan & pay", 0.07f), t("Pay anyone", 0.3f))
        assertEquals("Scan & pay", InApp.read(InApp.App.OTHER, ViewsScreen("com.phonepe.app", compose))?.item)
        assertEquals(InApp.App.CHAT, InApp.appOf("com.whatsapp"))
        assertEquals(InApp.Moment("messages"), InApp.read(InApp.App.CHAT, ViewsScreen("com.whatsapp", listOf(t("Mom", 0.06f, "conversation_contact_name")))))
        assertNull(InApp.appOf("com.android.systemui"))
        assertNull(InApp.appOf("com.igobyharshy.gatekeeper"))
    }

    @Test fun newpipe_video_has_its_channel_and_title() {
        val v = listOf(t("How rockets land themselves", 0.4f, "detail_video_title_view"), t("Real Engineering", 0.5f, "detail_uploader_text_view"))
        assertEquals(InApp.Moment("video", "Real Engineering", "How rockets land themselves"), InApp.read(InApp.App.NEWPIPE, ViewsScreen("org.schabi.newpipe", v)))
        val trending = listOf(t("Trending", 0.07f, "toolbar_title"))
        assertEquals(InApp.Moment("screen", null, "Trending"), InApp.read(InApp.App.NEWPIPE, ViewsScreen("org.schabi.newpipe", trending)))
    }

    @Test fun a_browser_keeps_its_tab_when_opened_again() {
        val ff = "org.mozilla.firefox"
        val marks = listOf(AppMark(ff, 1_000_000, "page", null, "A video - YouTube", "youtube.com", null))
        // An hour later, the same tab: the page carries on (browsers), not for apps.
        assertEquals("youtube.com", InAppLog.pieces(ff, 4_600_000, 4_700_000, marks, carryMs = 6 * 3_600_000L).single().mark?.domain)
        assertNull(InAppLog.pieces(ff, 4_600_000, 4_700_000, marks).single().mark)
    }

    @Test fun a_session_is_cut_where_the_reel_changes() {
        val ig = "com.instagram.android"
        val marks = listOf(
            AppMark(ig, 999_000, "home", null, null),
            AppMark(ig, 1_010_000, "reels", "a", "one"),
            AppMark(ig, 1_025_000, "reels", "b", "two"),
            AppMark(ig, 1_025_400, "reels", "c", "three"),
        )
        val p = InAppLog.pieces(ig, 1_000_000, 1_060_000, marks)
        assertEquals(listOf(1_000_000L, 1_010_000L, 1_025_000L), p.map { it.start })
        assertEquals("home", p[0].mark?.section)
        assertEquals("a", p[1].mark?.who)
        // A reel shown for under a second (b) gives way to the next (c).
        assertEquals("c", p[2].mark?.who)
        assertEquals(1_060_000L, p.last().end)
        assertNull(InAppLog.pieces(ig, 0, 5_000, emptyList()).single().mark)
    }
}
