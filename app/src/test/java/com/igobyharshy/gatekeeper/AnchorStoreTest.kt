package com.igobyharshy.gatekeeper

import android.app.Application
import com.igobyharshy.gatekeeper.block.anchors.Anchor
import com.igobyharshy.gatekeeper.block.anchors.AnchorPlan
import com.igobyharshy.gatekeeper.block.anchors.AnchorStore
import com.igobyharshy.gatekeeper.block.anchors.BREATHE_ID
import com.igobyharshy.gatekeeper.block.anchors.JournalEntry
import com.igobyharshy.gatekeeper.block.anchors.Kind
import com.igobyharshy.gatekeeper.block.anchors.Limits
import com.igobyharshy.gatekeeper.block.anchors.anchorJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.io.File

/** The plan and the journal on this phone: saved, read back, clamped, pruned, edited from the Journal page. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AnchorStoreTest {

    private val app: Application get() = RuntimeEnvironment.getApplication()
    private val day = 24 * 60 * 60_000L

    @Before
    fun setUp() {
        AnchorStore.reset()
        File(app.noBackupFilesDir, "anchors.json").delete()
        File(app.noBackupFilesDir, "anchors_journal.json").delete()
    }

    private fun entry(id: String, at: Long) = JournalEntry(id, at, "Short videos", where = "YouTube", profile = "Evenings")

    @Test fun nothingSetUpAtFirst() {
        val p = AnchorStore.plan(app)
        assertFalse(p.ask)
        assertEquals(listOf(BREATHE_ID), p.anchors.map { it.id })
        assertFalse(p.anchors[0].on)
        assertTrue(AnchorStore.journal(app).isEmpty())
    }

    @Test fun planIsSavedOnThisPhone() {
        AnchorStore.setPlan(app, AnchorPlan(anchors = listOf(Anchor("n", Kind.NOTE, text = "x".repeat(900))), ask = true), now = 42)
        AnchorStore.flush()
        assertTrue("never in Android's cloud backup", File(app.noBackupFilesDir, "anchors.json").exists())
        AnchorStore.reset()
        val p = AnchorStore.plan(app)
        assertTrue(p.ask)
        assertEquals(42, p.updatedAt)
        assertEquals(Limits.NOTE, p.anchors.first { it.id == "n" }.text!!.length)
        assertEquals("Breathe is always there", BREATHE_ID, p.anchors[0].id)
    }

    @Test fun planFromThePage() {
        val saved = AnchorStore.setPlanJson(app, """{"v":1,"anchors":[{"id":"l","kind":"link","on":true,"url":"https://example.com/"}],"ask":false,"shown":["bored"],"own":[],"updatedAt":0}""")
        assertTrue(saved.contains("\"url\":\"https://example.com/\""))
        assertEquals("", AnchorStore.setPlanJson(app, "not json"))
        assertEquals(saved, AnchorStore.planJson(app))
    }

    @Test fun journal() {
        val now = 1_000 * day
        AnchorStore.add(app, entry("old", now - 91 * day), now - 91 * day)
        AnchorStore.add(app, entry("a", now - day), now)
        AnchorStore.add(app, entry("b", now), now)
        assertEquals("older than 90 days goes", listOf("a", "b"), AnchorStore.journal(app).map { it.id })
        assertEquals(listOf("b"), AnchorStore.journal(app, since = now).map { it.id })

        AnchorStore.update(app, "b") { it.copy(feeling = "bored", acted = "did", anchor = "d1", closedAt = now + 5_000) }
        AnchorStore.update(app, "gone") { it.copy(feeling = "x") }
        assertEquals("bored", AnchorStore.journal(app).last().feeling)

        // The Journal page: fix the feeling, add words, clear, delete, Undo, delete all.
        assertTrue(AnchorStore.edit(app, """{"id":"a","feeling":"tired","note":"${"y".repeat(400)}"}"""))
        val a = AnchorStore.journal(app).first()
        assertEquals("tired", a.feeling)
        assertEquals(Limits.ENTRY_NOTE, a.note!!.length)
        assertTrue(AnchorStore.edit(app, """{"id":"a","feeling":null}"""))
        assertNull(AnchorStore.journal(app).first().feeling)
        assertEquals("the words stay", Limits.ENTRY_NOTE, AnchorStore.journal(app).first().note!!.length)
        assertFalse(AnchorStore.edit(app, """{"id":"nope","feeling":"sad"}"""))
        assertFalse(AnchorStore.edit(app, "{"))

        val b = AnchorStore.journal(app).last()
        assertTrue(AnchorStore.edit(app, """{"id":"b","delete":true}"""))
        assertEquals(listOf("a"), AnchorStore.journal(app).map { it.id })
        assertTrue(AnchorStore.edit(app, """{"restore":${anchorJson.encodeToString(JournalEntry.serializer(), b)}}"""))
        assertEquals(b, AnchorStore.journal(app).last())

        AnchorStore.flush()
        AnchorStore.reset()
        assertEquals("read back from the file", listOf("a", "b"), AnchorStore.journal(app).map { it.id })

        assertTrue(AnchorStore.edit(app, """{"deleteAll":true}"""))
        assertTrue(AnchorStore.journal(app).isEmpty())
        assertEquals("[]", AnchorStore.journalJson(app, 0))
    }

    @Test fun keepsTheNewest() {
        assertEquals(3000, AnchorStore.MAX_ENTRIES)
        AnchorStore.maxEntries = 10
        val now = 1_000 * day
        repeat(15) { i -> AnchorStore.add(app, entry("e$i", now - 10 * day + i), now) }
        val list = AnchorStore.journal(app)
        assertEquals(10, list.size)
        assertEquals("the oldest go first", "e5", list.first().id)
    }
}
