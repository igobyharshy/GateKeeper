package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.focus.FlowSessions
import com.igobyharshy.gatekeeper.focus.Focus
import com.igobyharshy.gatekeeper.focus.FocusSettings
import com.igobyharshy.gatekeeper.focus.SwipeCounter
import com.igobyharshy.gatekeeper.timer.Flow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

/** While you scroll (Build 47): limits, quick blocks, the check, scroll counting and the timer's colour. */
class FocusTest {
    private val reddit = "com.reddit.frontpage"
    private val x = "com.twitter.android"
    private val ig = "com.instagram.android"
    private val tiktok = "com.zhiliaoapp.musically"
    private val linkedin = "com.linkedin.android"

    @Test fun whatEachAppCounts() {
        assertEquals(CountKind.POSTS, Focus.kindFor(reddit))
        assertEquals(CountKind.POSTS, Focus.kindFor(x))
        assertEquals(CountKind.REELS, Focus.kindFor(ig))
        assertEquals(CountKind.REELS, Focus.kindFor(tiktok))
        assertEquals(CountKind.SCROLLS, Focus.kindFor(linkedin))
        assertEquals("posts", Focus.word(CountKind.POSTS, reddit))
        assertEquals("post", Focus.word(CountKind.POSTS, reddit, 1))
        assertEquals("Shorts", Focus.word(CountKind.REELS, "com.google.android.youtube"))
        assertEquals("videos", Focus.word(CountKind.REELS, tiktok))
    }

    @Test fun usedCountsTheRightThing() {
        // Reddit: posts and its video feed together.
        assertEquals(15, Focus.used(reddit, reels = 3, posts = 12, scrolls = 5))
        // Posts it can't read (a new Reddit): the swipes still count.
        assertEquals(40, Focus.used(reddit, reels = 3, posts = 12, scrolls = 40))
        assertEquals(7, Focus.used(ig, reels = 7, posts = 30, scrolls = 0))
        // No reader: scrolls, also for TikTok (each scroll is a video).
        assertEquals(40, Focus.used(tiktok, reels = 0, posts = 0, scrolls = 40))
        assertEquals(9, Focus.used(linkedin, reels = 0, posts = 0, scrolls = 9))
    }

    @Test fun limitBlocksTheOneAfterTheLast() {
        val s = FocusSettings(limits = mapOf(reddit to 20))
        assertNull(Focus.stop(s, reddit, used = 20, inReels = false, now = 0))
        val stop = Focus.stop(s, reddit, used = 21, inReels = false, now = 0) as Focus.Stop.Limit
        assertEquals(20, stop.limit)
        assertEquals(CountKind.POSTS, stop.kind)
        assertNull(Focus.stop(s, x, used = 500, inReels = false, now = 0))
    }

    @Test fun reelsLimitClosesOnlyTheReels() {
        val s = FocusSettings(limits = mapOf(ig to 10, tiktok to 10))
        assertNull(Focus.stop(s, ig, used = 11, inReels = false, now = 0))
        assertTrue(Focus.stop(s, ig, used = 11, inReels = true, now = 0) is Focus.Stop.Limit)
        assertFalse(Focus.closesApp(ig))
        // TikTok is nothing but videos: the whole app.
        assertTrue(Focus.stop(s, tiktok, used = 11, inReels = false, now = 0) is Focus.Stop.Limit)
        assertTrue(Focus.closesApp(tiktok))
    }

    @Test fun quickBlockUntilItEnds() {
        val s = FocusSettings(blocks = mapOf(x to 1_000L))
        assertEquals(Focus.Stop.Quick(1_000L), Focus.stop(s, x, used = 0, inReels = false, now = 999))
        assertNull(Focus.stop(s, x, used = 0, inReels = false, now = 1_000))
        assertTrue(s.live(2_000).blocks.isEmpty())
    }

    @Test fun strictModeKeepsOnlyTighter() {
        val prev = FocusSettings(checkOn = true, checkMinutes = 30, limits = mapOf(reddit to 20, x to 30), blocks = mapOf(ig to 5_000L))
        val looser = FocusSettings(checkOn = false, checkMinutes = 60, limits = mapOf(reddit to 50), blocks = emptyMap())
        val kept = Focus.tightenOnly(prev, looser)
        assertTrue(kept.checkOn)
        assertEquals(30, kept.checkMinutes)
        assertEquals(mapOf(reddit to 20, x to 30), kept.limits)
        assertEquals(mapOf(ig to 5_000L), kept.blocks)
        val tighter = FocusSettings(checkOn = true, checkMinutes = 15, limits = mapOf(reddit to 10, x to 30, linkedin to 5), blocks = mapOf(ig to 9_000L, x to 3_000L))
        val t = Focus.tightenOnly(prev, tighter)
        assertEquals(15, t.checkMinutes)
        assertEquals(mapOf(reddit to 10, x to 30, linkedin to 5), t.limits)
        assertEquals(mapOf(ig to 9_000L, x to 3_000L), t.blocks)
    }

    @Test fun untilWords() {
        val zone = ZoneId.of("Asia/Kolkata")
        val now = ZonedDateTime.of(2026, 12, 20, 17, 10, 0, 0, zone).toInstant().toEpochMilli()
        assertEquals("until 6:10 PM", Focus.untilWords(now + 60 * 60_000L, now, zone))
        assertEquals("until tomorrow", Focus.untilWords(Focus.tomorrow(now, zone), now, zone))
        assertEquals(ZonedDateTime.of(2026, 12, 21, 0, 0, 0, 0, zone).toInstant().toEpochMilli(), Focus.tomorrow(now, zone))
    }

    @Test fun checkLeavesSomeAppsAlone() {
        val s = FocusSettings()
        assertTrue(Focus.checks(s, reddit, "com.igobyharshy.gatekeeper"))
        assertFalse(Focus.checks(s, "com.google.android.apps.maps", "com.igobyharshy.gatekeeper"))
        assertFalse(Focus.checks(s, "com.igobyharshy.gatekeeper", "com.igobyharshy.gatekeeper"))
        assertFalse(Focus.checks(s.copy(checkSkip = setOf(reddit)), reddit, "com.igobyharshy.gatekeeper"))
        assertFalse(Focus.checks(s.copy(checkOn = false), reddit, "com.igobyharshy.gatekeeper"))
    }

    @Test fun sessionsSurviveShortBreaks() {
        val f = FlowSessions()
        val every = 30 * 60_000L
        val a = f.seen(reddit, 0, every)
        assertEquals(every, a.due)
        // A minute away (a message) and back: the same session.
        assertEquals(0L, f.seen(reddit, 60_000, every).start)
        // Ten minutes away: a new one.
        assertEquals(11 * 60_000L, f.seen(reddit, 11 * 60_000L, every).start)
        assertEquals(41 * 60_000L, f.get(reddit)!!.due)
        f.snooze(reddit, 40 * 60_000L, 5 * 60_000L)
        assertEquals(45 * 60_000L, f.get(reddit)!!.due)
        f.end(reddit)
        assertNull(f.get(reddit))
    }

    @Test fun aSwipeIsOneScroll() {
        val c = SwipeCounter { 2000 }
        // A burst of small deltas: counted once, when it has moved a fifth of the screen.
        assertFalse(c.scrolled(linkedin, 0, 100, -1))
        assertFalse(c.scrolled(linkedin, 50, 100, -1))
        assertTrue(c.scrolled(linkedin, 100, 300, -1))
        assertFalse(c.scrolled(linkedin, 150, 500, -1))
        // After a pause, the next swipe.
        assertTrue(c.scrolled(linkedin, 1_000, 600, -1))
        // Sideways (a carousel): never.
        assertFalse(c.scrolled(linkedin, 3_000, 0, -1, deltaX = 900))
        // A pager that only says which page: a new page is a swipe.
        assertFalse(c.scrolled(tiktok, 5_000, 0, 3))
        assertTrue(c.scrolled(tiktok, 7_000, 0, 4))
    }

    @Test fun flowColour() {
        assertEquals(Flow.GREEN, Flow.of(null))
        assertEquals(Flow.GREEN, Flow.of(0.69f))
        assertEquals(Flow.AMBER, Flow.of(0.7f))
        assertEquals(Flow.AMBER, Flow.of(0.99f))
        assertEquals(Flow.RED, Flow.of(1f))
        assertEquals(1.2f, Flow.furthest(0.2f, null, 1.2f))
        assertNull(Flow.furthest(null, null))
    }
}
