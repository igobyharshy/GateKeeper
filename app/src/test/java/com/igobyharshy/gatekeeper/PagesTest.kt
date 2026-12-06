package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.cloud.AppSession
import com.igobyharshy.gatekeeper.engine.PageMark
import com.igobyharshy.gatekeeper.engine.Pages
import com.igobyharshy.gatekeeper.engine.WebVisit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PagesTest {
    private val ff = "org.mozilla.firefox"
    private val ch = "com.android.chrome"

    @Test fun addresses_become_sites() {
        assertEquals("youtube.com" to null, Pages.parse("youtube.com"))
        assertEquals("youtube.com" to "https://m.youtube.com/watch?v=dQw4w9WgXcQ", Pages.parse("m.youtube.com/watch?v=dQw4w9WgXcQ"))
        assertEquals("reddit.com" to "https://www.reddit.com/r/Android/", Pages.parse("https://www.reddit.com/r/Android/"))
        assertEquals("en.wikipedia.org" to null, Pages.parse("https://en.wikipedia.org/"))
        assertEquals("twitter.com" to "https://mobile.twitter.com/home", Pages.parse("mobile.twitter.com/home"))
    }

    @Test fun invisible_marks_and_extra_words_are_ignored() {
        assertEquals("youtube.com" to null, Pages.parse("\u2068youtube.com\u2069"))
        assertEquals("youtube.com" to null, Pages.parse("\u200Eyoutube.com "))
        assertEquals("reddit.com", Pages.find("reddit.com, Secure connection")?.let { Pages.parse(it)?.first })
        assertNull(Pages.find("Search or enter address"))
        assertEquals("aaaaaaa.aaa", Pages.shape("youtube.com"))
    }

    @Test fun well_known_sites_from_titles() {
        assertEquals("youtube.com", Pages.siteOfTitle("Lofi beats - YouTube"))
        assertEquals("reddit.com", Pages.siteOfTitle("What is this? : r/whatisthisthing"))
        assertEquals("x.com", Pages.siteOfTitle("Home / X"))
        assertNull(Pages.siteOfTitle("Example Domain"))
    }

    @Test fun titled_pages_without_a_site_still_count() {
        val marks = listOf(PageMark(ff, 0, null, null, "Some article"))
        assertEquals(listOf<String?>(null), Pages.visits(marks, listOf(AppSession(ff, 0, 10_000))).map { it.domain })
    }

    @Test fun a_video_with_the_toolbar_hidden_stays_its_site() {
        // Address read once, then only the title (toolbar hidden while it plays), every second.
        val marks = listOf(PageMark(ff, 0, "youtube.com", null, null)) +
            (1..30).map { PageMark(ff, it * 1000L, if (it % 2 == 0) "youtube.com" else null, null, "Speedboat Sunset - YouTube") }
        val v = Pages.visits(marks, listOf(AppSession(ff, 0, 40_000)))
        assertEquals(1, v.size)
        assertEquals("youtube.com", v[0].domain)
        assertEquals(40_000L, v[0].end - v[0].start)
        assertEquals("Speedboat Sunset - YouTube", v[0].title)
    }

    @Test fun searches_and_internal_pages_are_not_sites() {
        assertNull(Pages.parse("how to cook rice"))
        assertNull(Pages.parse("Search or enter address"))
        assertNull(Pages.parse("about:blank"))
        assertNull(Pages.parse("chrome://newtab"))
        assertNull(Pages.parse("localhost"))
        assertNull(Pages.parse("rice"))
        assertNull(Pages.parse(""))
        assertNull(Pages.parse(null))
    }

    @Test fun pages_count_only_while_the_browser_is_in_front() {
        val marks = listOf(
            PageMark(ff, 0, "youtube.com", null, "Video - YouTube"),
            PageMark(ff, 50_000, "github.com", null, null),
            PageMark(ff, 80_000, null, null, null), // a new tab
        )
        // Firefox in front 10–40 s, then WhatsApp, then Firefox again 45–100 s.
        val v = Pages.visits(marks, listOf(AppSession(ff, 10_000, 40_000), AppSession("com.whatsapp", 40_000, 45_000), AppSession(ff, 45_000, 100_000)))
        assertEquals(
            listOf(
                WebVisit(ff, 10_000, 40_000, "youtube.com", null, "Video - YouTube"),
                WebVisit(ff, 45_000, 50_000, "youtube.com", null, "Video - YouTube"),
                WebVisit(ff, 50_000, 80_000, "github.com", null, null),
            ),
            v,
        )
    }

    @Test fun each_browser_has_its_own_page() {
        val marks = listOf(PageMark(ch, 0, "news.ycombinator.com", null, null), PageMark(ff, 5_000, "youtube.com", null, null))
        val v = Pages.visits(marks, listOf(AppSession(ch, 0, 20_000), AppSession(ff, 20_000, 30_000), AppSession(ch, 30_000, 40_000)))
        assertEquals(listOf("news.ycombinator.com", "youtube.com", "news.ycombinator.com"), v.map { it.domain })
        assertEquals(listOf(20_000L, 10_000L, 10_000L), v.map { it.end - it.start })
    }

    @Test fun flashes_are_dropped() {
        val marks = listOf(PageMark(ff, 0, "a.com", null, null), PageMark(ff, 1_000, "b.com", null, null))
        assertEquals(listOf("b.com"), Pages.visits(marks, listOf(AppSession(ff, 0, 10_000))).map { it.domain })
    }
}
