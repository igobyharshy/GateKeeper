package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.block.anchors.Anchor
import com.igobyharshy.gatekeeper.block.anchors.AnchorPlan
import com.igobyharshy.gatekeeper.block.anchors.BREATHE_ID
import com.igobyharshy.gatekeeper.block.anchors.DEFAULT_SHOWN
import com.igobyharshy.gatekeeper.block.anchors.Feeling
import com.igobyharshy.gatekeeper.block.anchors.HELP_MS
import com.igobyharshy.gatekeeper.block.anchors.JournalEntry
import com.igobyharshy.gatekeeper.block.anchors.Kind
import com.igobyharshy.gatekeeper.block.anchors.Limits
import com.igobyharshy.gatekeeper.block.anchors.PickContext
import com.igobyharshy.gatekeeper.block.anchors.anchorJson
import com.igobyharshy.gatekeeper.block.anchors.anchorTitle
import com.igobyharshy.gatekeeper.block.anchors.blockedBy
import com.igobyharshy.gatekeeper.block.anchors.chose
import com.igobyharshy.gatekeeper.block.anchors.helpedStats
import com.igobyharshy.gatekeeper.block.anchors.isSetUp
import com.igobyharshy.gatekeeper.block.anchors.linkInfo
import com.igobyharshy.gatekeeper.block.anchors.normalize
import com.igobyharshy.gatekeeper.block.anchors.pickOrder
import com.igobyharshy.gatekeeper.block.anchors.shownFeelings
import com.igobyharshy.gatekeeper.block.anchors.timeOfDay
import com.igobyharshy.gatekeeper.block.anchors.usable
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.model.SiteRule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneOffset

/** "When you're blocked": the same cases as shared/test/anchors.test.ts, so phone and web agree. */
class AnchorsTest {

    private val utc = ZoneOffset.UTC
    private fun at(h: Int, m: Int = 0, day: Int = 1) = LocalDateTime.of(2026, 3, day, h, m).toInstant(utc).toEpochMilli()
    private fun note(id: String, text: String = "Text of $id", times: List<String>? = null, feelings: List<String>? = null, on: Boolean = true) =
        Anchor(id, Kind.NOTE, on, text = text, times = times, feelings = feelings)
    private fun plan(vararg a: Anchor, ask: Boolean = false) = AnchorPlan(anchors = a.toList(), ask = ask)
    private fun entry(id: String, at: Long, anchor: String? = null, closedAt: Long? = null, acted: String? = null, breathedS: Int? = null) =
        JournalEntry(id, at, "Daily Drama", anchor = anchor, closedAt = closedAt, acted = acted, breathedS = breathedS)
    private fun ctx(now: Long, journal: List<JournalEntry> = emptyList(), feeling: String? = null, kinds: List<String>? = null, blocked: (Anchor) -> Boolean = { false }, currentId: String? = null) =
        PickContext(now, feeling, journal, kinds, blocked, currentId, utc)
    private fun ids(l: List<Anchor>) = l.map { it.id }

    @Test fun setUp() {
        assertFalse("nothing on", isSetUp(AnchorPlan()))
        assertFalse("an empty note isn't set up", isSetUp(plan(note("a", text = "  "))))
        assertTrue(isSetUp(plan(note("a"))))
        assertTrue("only the feeling question", isSetUp(plan(ask = true)))
        assertFalse(isSetUp(plan(note("a", on = false))))
    }

    @Test fun normalizing() {
        val raw = AnchorPlan(
            anchors = listOf(
                Anchor("x", Kind.NOTE, text = "y".repeat(900), feelings = listOf("bored", "made-up"), times = listOf("night", "nope")),
                Anchor("x", Kind.NOTE, text = "duplicate"),
                Anchor("k", "unknown-kind"),
                Anchor("b", Kind.BREATHE, minutes = 7),
                Anchor("t", Kind.THINK, lines = listOf("one")),
                Anchor("all", Kind.DO, text = "Walk", times = listOf("morning", "afternoon", "evening", "night")),
            ),
            shown = listOf("bored", "bored", "nope", "own-1"),
            own = listOf(Feeling("own-1", "  Overwhelmed and more words than fit  "), Feeling("own-2", " ")),
        )
        val p = normalize(raw)
        assertEquals(listOf(BREATHE_ID, "x", "b", "t", "all"), ids(p.anchors))
        val x = p.anchors[1]
        assertEquals(Limits.NOTE, x.text!!.length)
        assertEquals(listOf("bored"), x.feelings)
        assertEquals(listOf("night"), x.times)
        assertEquals(3, p.anchors[2].minutes)
        assertEquals(listOf("one", "", ""), p.anchors[3].lines)
        assertNull("all four times = any time", p.anchors[4].times)
        assertEquals(listOf("bored", "own-1"), p.shown)
        assertEquals(listOf(Feeling("own-1", "Overwhelmed and more wor")), p.own)
        assertEquals(60, normalize(AnchorPlan(anchors = (1..90).map { note("n$it") })).anchors.size - 1)
    }

    @Test fun jsonFromTheWeb() {
        val raw = """{"v":1,"anchors":[{"id":"breathe","kind":"breathe","on":true,"minutes":5},{"id":"a","kind":"note","on":true,"text":"Hi","extra":1}],
            "ask":true,"shown":["tired"],"own":[],"updatedAt":5,"future":"x"}"""
        val p = normalize(anchorJson.decodeFromString(AnchorPlan.serializer(), raw))
        assertEquals(5, p.anchors[0].minutes)
        assertEquals("Hi", p.anchors[1].text)
        assertTrue(p.ask)
        val back = anchorJson.encodeToString(AnchorPlan.serializer(), p)
        assertFalse("nulls are left out", back.contains("null"))
        assertTrue(back.contains("\"on\":true"))
        assertEquals(DEFAULT_SHOWN, AnchorPlan().shown)
    }

    @Test fun words() {
        assertEquals("Breathe for 1 minute", anchorTitle(Anchor(BREATHE_ID, Kind.BREATHE, minutes = 1)))
        assertEquals("Breathe for 3 minutes", anchorTitle(Anchor(BREATHE_ID, Kind.BREATHE)))
        assertEquals("Note to self", anchorTitle(Anchor("n", Kind.NOTE, text = " ")))
        assertEquals("Later line", anchorTitle(Anchor("t", Kind.THINK, lines = listOf("", "Later line", ""))))
        assertEquals("example.com", anchorTitle(Anchor("l", Kind.LINK, url = "https://www.example.com/a")))
        assertEquals(listOf("Bored", "Overwhelmed"), shownFeelings(AnchorPlan(shown = listOf("bored", "own-1", "gone"), own = listOf(Feeling("own-1", "Overwhelmed")))).map { it.label })
        assertEquals("night", timeOfDay(23)); assertEquals("night", timeOfDay(4)); assertEquals("morning", timeOfDay(5))
        assertEquals("afternoon", timeOfDay(12)); assertEquals("evening", timeOfDay(17)); assertEquals("evening", timeOfDay(21))
    }

    @Test fun links() {
        assertEquals("example.com", linkInfo("example.com")!!.domain)
        assertEquals("website", linkInfo("http://m.example.com/x")!!.kind)
        assertEquals("example.com", linkInfo("http://m.example.com/x")!!.domain)
        assertNull(linkInfo("javascript:alert(1)"))
        assertNull(linkInfo("ftp://example.com"))
        assertNull(linkInfo("not a link"))
        assertNull(linkInfo("localhost"))
        assertNull(linkInfo(""))
        val ch = linkInfo("https://www.youtube.com/@CalmChannel/videos")!!
        assertEquals("youtube-channel", ch.kind); assertEquals("@calmchannel", ch.handle); assertEquals("@CalmChannel", ch.label)
        assertEquals("youtube-channel", linkInfo("youtube.com/channel/UC123")!!.kind)
        assertEquals("youtube-video", linkInfo("https://youtu.be/abc")!!.kind)
        assertEquals("youtube-video", linkInfo("https://m.youtube.com/watch?v=abc")!!.kind)
        assertEquals("youtube-short", linkInfo("https://youtube.com/shorts/abc")!!.kind)
        assertEquals("website", linkInfo("https://youtube.com/")!!.kind)
        assertTrue(usable(Anchor("l", Kind.LINK, url = "example.com")))
        assertFalse(usable(Anchor("l", Kind.LINK, url = "nope")))
        assertFalse(usable(Anchor("a", Kind.APP)))
    }

    @Test fun linksAreNeverABypass() {
        val now = at(12)
        val social = Profile(name = "Social", items = listOf(Item.Websites(listOf("reddit.com/r/drama", "x.com")), Item.Apps(listOf("com.instagram.android"))))
        val yt = Profile(name = "Creators", items = listOf(Item.Channels(listOf("@dailydrama", "daily drama")), Item.Sections(listOf(SectionRule("yt_shorts")))))
        val sites = Profile(name = "Account rules", items = listOf(Item.Sites(listOf(SiteRule("domain", "equals", "news.example.com")))))
        val words = Profile(name = "Words", items = listOf(Item.Keywords(listOf("daily drama"))))
        val ytApp = Profile(name = "YouTube app", items = listOf(Item.Apps(listOf("com.google.android.youtube"))))
        val paused = Profile(name = "Paused", items = listOf(Item.Websites(listOf("calm.example"))), pausedUntil = Long.MAX_VALUE)
        val all = listOf(social, yt, sites, words, paused)
        fun link(url: String) = Anchor("l", Kind.LINK, url = url)
        assertEquals("Social", blockedBy(link("https://www.x.com/home"), all, now))
        assertEquals("Social", blockedBy(link("reddit.com/r/drama/top"), all, now))
        assertNull(blockedBy(link("reddit.com/r/calm"), all, now))
        assertEquals("Creators", blockedBy(link("https://www.youtube.com/@DailyDrama"), all, now))
        assertEquals("Creators", blockedBy(link("https://youtube.com/shorts/abc"), all, now))
        assertNull(blockedBy(link("https://youtube.com/@calm"), all, now))
        assertEquals("Account rules", blockedBy(link("https://news.example.com/today"), all, now))
        assertEquals("Words", blockedBy(link("https://example.com/daily-drama-recap"), all, now))
        assertNull("a paused profile doesn't count", blockedBy(link("calm.example"), all, now))
        assertEquals("a YouTube link opens the YouTube app", "YouTube app", blockedBy(link("https://youtu.be/x"), listOf(ytApp), now))
        assertEquals("every website", "Everything", blockedBy(link("calm.example"), listOf(Profile(name = "Everything", items = listOf(Item.Websites(listOf("*"))))), now))
        val app = Anchor("a", Kind.APP, pkg = "com.instagram.android")
        assertEquals("Social", blockedBy(app, all, now))
        assertNull(blockedBy(app.copy(pkg = "org.calm.reader"), all, now))
        val focus = Profile(name = "Focus", mode = Mode.ALLOW_ONLY, items = listOf(Item.Apps(listOf("org.calm.reader", "com.android.chrome"))))
        assertNull("allowed app", blockedBy(app.copy(pkg = "org.calm.reader"), listOf(focus), now))
        assertEquals("not in allowed apps", "Focus", blockedBy(app, listOf(focus), now))
        assertNull("a link opening in an allowed browser", blockedBy(link("calm.example"), listOf(focus), now, linkApp = "com.android.chrome"))
        assertEquals("Focus", blockedBy(link("calm.example"), listOf(focus), now, linkApp = "org.mozilla.firefox"))
        assertNull("notes are never blocked", blockedBy(note("n"), all, now))
    }

    @Test fun choosing() {
        val p1 = plan(
            Anchor(BREATHE_ID, Kind.BREATHE, minutes = 3),
            note("night", times = listOf("night")),
            note("off", on = false),
            note("empty", text = ""),
            Anchor("do1", Kind.DO, text = "Drink a glass of water"),
        )
        assertEquals("night note fits and is more specific", listOf("night", BREATHE_ID, "do1"), ids(pickOrder(p1, ctx(at(23)))))
        assertEquals("night note waits for the night", listOf(BREATHE_ID, "do1"), ids(pickOrder(p1, ctx(at(10)))))
        assertEquals(listOf("do1"), ids(pickOrder(p1, ctx(at(10), kinds = listOf(Kind.DO)))))
        assertEquals(listOf(BREATHE_ID), ids(pickOrder(p1, ctx(at(10), blocked = { it.id == "do1" }))))
        assertTrue("nothing fits: no card", pickOrder(plan(note("n", times = listOf("night"))), ctx(at(10))).isEmpty())
        assertEquals("cooldown: only kinds that keep you there", listOf("n"), ids(pickOrder(plan(note("n"), Anchor("l", Kind.LINK, url = "example.com")), ctx(at(10), kinds = Kind.STAY))))
    }

    @Test fun feelings() {
        val p2 = plan(note("any"), note("bored", feelings = listOf("bored")), note("tired", feelings = listOf("tired")))
        assertEquals(listOf("bored", "any"), ids(pickOrder(p2, ctx(at(15), feeling = "bored"))))
        assertEquals("no feeling yet: all, plan order", listOf("any", "bored", "tired"), ids(pickOrder(p2, ctx(at(15)))))
    }

    @Test fun episodes() {
        val p3 = plan(note("a"), note("b"), note("c"))
        val prev = entry("e1", at(15, 0), anchor = "c", closedAt = at(15, 1))
        assertEquals("4 minutes after closing: same episode", "c", pickOrder(p3, ctx(at(15, 5), listOf(prev)))[0].id)
        assertNotEquals("a new episode: not the same first", "a", pickOrder(p3, ctx(at(16), listOf(entry("e2", at(15), anchor = "a", closedAt = at(15, 1)))))[0].id)
        assertEquals("the current entry isn't the previous one", "c", pickOrder(p3, ctx(at(15, 5), listOf(prev, entry("cur", at(15, 5))), currentId = "cur"))[0].id)
        val p4 = plan(note("a"), note("b"), note("lonely", feelings = listOf("lonely")))
        val prev2 = entry("e9", at(15, 0), anchor = "b", closedAt = at(15, 1))
        assertEquals("a feeling tapped now brings its own anchor", listOf("lonely", "a", "b"), ids(pickOrder(p4, ctx(at(15, 5), listOf(prev2), feeling = "lonely"))))
        assertEquals("a feeling with nothing of its own: same anchor", "b", pickOrder(p4, ctx(at(15, 5), listOf(prev2), feeling = "bored"))[0].id)
    }

    @Test fun learning() {
        val journal = mutableListOf<JournalEntry>()
        for (d in 1..4) {
            journal += entry("a$d", at(9, 0, d), anchor = "a", closedAt = at(9, 1, d))
            journal += entry("x$d", at(9, 3, d))
            journal += entry("b$d", at(13, 0, d), anchor = "b", closedAt = at(13, 1, d))
        }
        journal += entry("last", at(9, 0, 5)) // the latest block showed no card, so no rotation applies
        val st = helpedStats(journal, at(20, 0, 6))
        assertEquals(4, st["a"]!!.shown); assertEquals(0, st["a"]!!.helped)
        assertEquals(4, st["b"]!!.shown); assertEquals(4, st["b"]!!.helped)
        assertEquals("b", pickOrder(plan(note("a"), note("b")), ctx(at(20, 0, 6), journal))[0].id)
        assertEquals("never the previous episode's anchor first again", listOf("a", "b"), ids(pickOrder(plan(note("a"), note("b")), ctx(at(20, 0, 6), journal.dropLast(1)))))
        assertNull("too soon to tell", helpedStats(listOf(entry("s", at(9), anchor = "a", closedAt = at(9))), at(9, 5))["a"])
        assertEquals(1, helpedStats(listOf(entry("s", at(9), anchor = "a", closedAt = at(9))), at(9) + HELP_MS)["a"]!!.helped)
    }

    @Test fun choosingSomethingElse() {
        assertTrue(chose(entry("c1", at(9), acted = "did")))
        assertTrue(chose(entry("c2", at(9), acted = "opened")))
        assertTrue(chose(entry("c3", at(9), breathedS = 60)))
        assertFalse(chose(entry("c4", at(9), breathedS = 59)))
        assertFalse("naming a feeling is not choosing something else", chose(entry("c5", at(9)).copy(feeling = "bored")))
    }
}
