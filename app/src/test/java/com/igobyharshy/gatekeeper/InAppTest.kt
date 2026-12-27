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

    /** Build 54, from Instagram's Home feed on Android 16 and 17: the bottom bar's Profile tab and a post's header made it a profile. */
    @Test fun instagram_home_feed_is_home_not_a_profile() {
        val home = listOf(
            t(null, 0.06f, "main_feed_action_bar"), t("Instagram Home Feed", 0.07f, "title_logo"),
            t("Your story", 0.25f, "username"),
            t("sqintvizion posted a video in Hyderabad November 21", 0.28f, "row_feed_profile_header"),
            t("sqintvizion", 0.28f, "row_feed_photo_profile_name"),
            t("Home", 0.92f, "feed_tab", selected = true), t("Reels", 0.92f, "clips_tab"), t("Profile", 0.92f, "profile_tab"),
        )
        assertEquals(InApp.Moment("home", "sqintvizion", null), InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", home)))
        // Android 16 marks no tab as selected: the feed's own ids still say Home.
        val noTab = home.map { if (it.id == "feed_tab") it.copy(selected = false) else it }
        assertEquals("home", InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", noTab))!!.section)
        // A real profile page still is one.
        val profile = listOf(t(null, 0.2f, "profile_header_container"), t(null, 0.5f, "profile_tab_layout"), t("Profile", 0.92f, "profile_tab", selected = true))
        assertEquals("profile", InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", profile))!!.section)
    }

    /** Build 54, from Facebook 591 on Android 17: the tab bar slides away while the feed scrolls; each post has "More options for Name's post". */
    @Test fun facebook_feed_posts_by_author_and_text() {
        val feed = listOf(
            t(null, 0.06f, desc = "More options for Nature's Canvas’s post"), t("Nature's Canvas", 0.06f),
            t("A quiet morning by the lake, nothing else needed", 0.1f), t("Rate this translation", 0.12f),
            t(null, 0.5f, desc = "More options for Broadcast English’s post"), t(null, 0.5f, desc = "Hide post"),
            t(null, 0.51f, desc = "Broadcast English profile picture"), t("Broadcast English Meta Verified account•Subscribe", 0.51f),
            t("AI content•6d•Shared with: Public", 0.53f), t("5 important English sentences that are sp… more", 0.56f),
        )
        val posts = InApp.facebookPosts(feed)
        assertEquals(listOf("Nature's Canvas", "Broadcast English"), posts.map { it.who })
        assertEquals(listOf("A quiet morning by the lake, nothing else needed", "5 important English sentences that are sp"), posts.map { it.text })
        assertEquals("home", InApp.read(InApp.App.FACEBOOK, ViewsScreen("com.facebook.katana", feed))!!.section)
        // Another tab with its bar showing stays that tab.
        val friends = feed + t(null, 0.09f, desc = "Friends, tab 3 of 6", selected = true)
        assertEquals("friends", InApp.read(InApp.App.FACEBOOK, ViewsScreen("com.facebook.katana", friends))!!.section)
    }

    @Test fun threads_feed_posts_by_username_and_text() {
        val feed = listOf(
            t("zuck", 0.15f), t("2h", 0.15f), t("Threads now has 400 million people on it every month", 0.18f), t("Like", 0.3f),
            t("someone.else", 0.45f), t("5m", 0.45f), t("Translate", 0.47f), t("Anyone else up this early", 0.48f),
            t("Home", 0.93f, selected = true),
        )
        assertEquals(InApp.App.THREADS, InApp.appOf("com.instagram.barcelona"))
        val posts = InApp.threadsPosts(feed)
        assertEquals(listOf("zuck", "someone.else"), posts.map { it.who })
        assertEquals(listOf("Threads now has 400 million people on it every month", "Anyone else up this early"), posts.map { it.text })
        // The post nearest the middle is the one in front.
        assertEquals(InApp.Moment("home", "someone.else", "Anyone else up this early"), InApp.read(InApp.App.THREADS, ViewsScreen("com.instagram.barcelona", feed)))
    }

    /** Build 54, from the real screens on a Pixel 9a (Facebook, Threads): what is and isn't a post. */
    @Test fun facebook_and_threads_as_they_really_show() {
        val fb = listOf(
            t("Home, tab 1 of 6", 0.11f, selected = true),
            t(null, 0.3f, desc = "See more options for this post"), t("People you may know", 0.3f),
            t(null, 0.5f, desc = "More options for Broadcast English’s post"), t(null, 0.5f, desc = "Hide post"),
            t("Broadcast English", 0.51f), t("Meta Verified account", 0.52f), t("Recommended post•Dec 11", 0.53f),
            t("5 important English sentences that are sp… more", 0.58f), t("Photo", 0.62f),
        )
        assertEquals(listOf(InApp.FacebookPost("Broadcast English", "5 important English sentences that are sp", 0.5f)), InApp.facebookPosts(fb))
        val th = listOf(
            t(null, 0.2f, "feed_post_header", desc = "stanleywangg posted"), t("stanleywangg · 20h", 0.2f), t("stanleywangg ", 0.2f), t("20h", 0.2f),
            t("Shipping a small thing every day this month", 0.24f, "feed_post_text"), t(null, 0.3f, "feed_post_ufi_like_button", desc = "Like 98"),
            t(null, 0.45f, desc = "salman423152 profile photo"), t("salman423152 ·AI 1d", 0.45f),
        )
        assertEquals(listOf(InApp.ThreadsPost("stanleywangg", "Shipping a small thing every day this month", 0.2f)), InApp.threadsPosts(th))
        // After one swipe the tab bar leaves the screen: still the feed.
        assertEquals("home", InApp.read(InApp.App.THREADS, ViewsScreen("com.instagram.barcelona", th))!!.section)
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

    // From the screens of Harshy's phone, 26 Dec 2026 (Build 53) ------------------------------------

    @Test fun youtube_21_35_short_by_its_go_to_channel_line_and_the_title_under_it() {
        val v = listOf(
            t(null, 0.06f, "reel_recycler"), t(null, 0.06f, "reel_watch_player"),
            t(null, 0.53f, desc = "like this video along with 505 thousand other people"),
            t(null, 0.79f, desc = "Remix this Short along with 3 other remixes"),
            t(null, 0.84f, desc = "Go to channel @TerenceSia"), t(null, 0.84f, desc = "Subscribe to @TerenceSia."),
            t(null, 0.88f, desc = "You need know this"), t(null, 0.85f, desc = "See more videos using this sound"),
        )
        assertEquals(InApp.Moment("shorts", "@TerenceSia", "You need know this"), InApp.read(InApp.App.YOUTUBE, ViewsScreen("com.google.android.youtube", v)))
    }

    @Test fun youtube_21_35_video_page_names_a_subscribed_channel_and_no_junk_title() {
        val v = listOf(
            t(null, 0.06f, "watch_player", desc = "Video player"), t("10,652 views", 0.36f),
            t(null, 0.50f, desc = "HealthyGamerGG 3.62M subscribers"),
            t(null, 0.51f, desc = "Current setting is personalized notifications. Tap to change your notification setting for HealthyGamerGG"),
        )
        assertEquals(InApp.Moment("video", "HealthyGamerGG", null), InApp.read(InApp.App.YOUTUBE, ViewsScreen("com.google.android.youtube", v)))
    }

    @Test fun instagram_460_reel_by_its_reel_by_line() {
        val v = listOf(
            t(null, 0.06f, "clips_viewer_view_pager"), t(null, 0.06f, "clips_media_component", desc = "Reel by em0n33y. Double tap to play or pause."),
            t("em0n33y   ", 0.82f, "clips_author_username", desc = "em0n33y, Verified"), t("Follow", 0.82f, "inline_follow_button", desc = "Follow Emonee LaRussa"),
            t("His reaction when we first met I was ju… more", 0.86f), t("710K", 0.52f, "like_count"),
        )
        assertEquals(InApp.Moment("reels", "em0n33y", "His reaction when we first met I was ju"), InApp.read(InApp.App.INSTAGRAM, ViewsScreen("com.instagram.android", v)))
    }

    @Test fun newpipe_0_29_channel_is_not_the_subscriber_count() {
        val v = listOf(
            t("Why is it So Cold?", 0.31f, "detail_video_title_view"),
            t("Dooglas Antonio", 0.37f, "detail_sub_channel_text_view"), t("19K subscribers", 0.39f, "detail_uploader_text_view"),
        )
        assertEquals(InApp.Moment("video", "Dooglas Antonio", "Why is it So Cold?"), InApp.read(InApp.App.NEWPIPE, ViewsScreen("org.schabi.newpipe", v)))
    }

    @Test fun facebook_591_reel_by_its_creator_and_x_12_54_home() {
        val fb = listOf(
            t(null, 0.06f, desc = "Home, tab 1 of 6"), t(null, 0.06f, desc = "Reels, tab 2 of 6", selected = true),
            ViewInfo(null, null, "View Gokhul Nadh's reels", 0.85f, 0.88f, 0.05f, false, "Button"),
            ViewInfo(null, null, "A long day at the temple, more", 0.90f, 0.92f, 0.05f, false, "Button"),
            ViewInfo(null, null, "View Someone Else's reels", 0.99f, 1f, 0.05f, false, "Button"),
        )
        assertEquals(InApp.Moment("reels", "Gokhul Nadh", "A long day at the temple"), InApp.read(InApp.App.FACEBOOK, ViewsScreen("com.facebook.katana", fb)))
        val x = listOf(t(null, 0f, "scaffold_home_tabbed"), t(null, 0.19f, "timeline_post"), t("@MahiXverse", 0.19f), t("Movie piracy tracking", 0.22f))
        assertEquals(InApp.Moment("home", "@MahiXverse", "Movie piracy tracking"), InApp.read(InApp.App.X, ViewsScreen("com.twitter.android", x)))
    }

    @Test fun a_music_app_in_front_is_the_song_it_plays_and_counts_once() {
        val ytm = "app.revanced.android.apps.youtube.music"
        val front = listOf(com.igobyharshy.gatekeeper.engine.AppPiece(ytm, 0, 600_000, AppMark(ytm, 0, "screen", null, "Video player")))
        val media = listOf(
            com.igobyharshy.gatekeeper.engine.MediaSpan(ytm, 10_000, 300_000, "Without Me", "Eminem", null),
            com.igobyharshy.gatekeeper.engine.MediaSpan(ytm, 300_000, 900_000, "Superman", "Eminem", null),
        )
        val (pieces, left) = com.igobyharshy.gatekeeper.engine.MediaMerge.merge(front, media) { false }
        assertEquals(listOf("Video player", "Without Me", "Superman"), pieces.map { it.mark?.item })
        assertEquals(listOf(0L, 10_000L, 300_000L), pieces.map { it.start })
        assertEquals("Eminem", pieces[1].mark?.who)
        // Background only once the app left the screen.
        assertEquals(listOf(600_000L to 900_000L), left.map { it.start to it.end })
        // YouTube's own page keeps its channel; the player names the title it doesn't show.
        val yt = "com.google.android.youtube"
        val (p2, _) = com.igobyharshy.gatekeeper.engine.MediaMerge.merge(
            listOf(com.igobyharshy.gatekeeper.engine.AppPiece(yt, 0, 60_000, AppMark(yt, 0, "video", "HealthyGamerGG", null))),
            listOf(com.igobyharshy.gatekeeper.engine.MediaSpan(yt, 0, 60_000, "Why we procrastinate", "HealthyGamerGG", null)),
        ) { it == yt }
        assertEquals(AppMark(yt, 0, "video", "HealthyGamerGG", "Why we procrastinate"), p2.single().mark)
    }
}
