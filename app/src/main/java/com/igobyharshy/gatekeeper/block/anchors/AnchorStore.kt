package com.igobyharshy.gatekeeper.block.anchors

import android.content.Context
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * The plan and the journal, on this phone only: in noBackupFilesDir (never in Android's cloud
 * backup) and never synced. Kept in memory after the first read (the block screen reads them on the
 * main thread); every change is written in the background, whole and atomically.
 */
object AnchorStore {
    private const val PLAN = "anchors.json"
    private const val JOURNAL = "anchors_journal.json"
    const val KEEP_MS = 90L * 24 * 60 * 60_000
    const val MAX_ENTRIES = 3000

    /** Tests lower it. */
    internal var maxEntries = MAX_ENTRIES

    private val lock = Any()
    private var dir: File? = null
    private var plan: AnchorPlan? = null
    private var journal: MutableList<JournalEntry>? = null
    private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "anchors").apply { isDaemon = true } }
    private val journalSerializer = ListSerializer(JournalEntry.serializer())

    /** Tests: forget what's in memory (the files stay). */
    fun reset() = synchronized(lock) { dir = null; plan = null; journal = null; maxEntries = MAX_ENTRIES }

    /** Tests: wait for the background writes. */
    fun flush() { io.submit {}.get(5, TimeUnit.SECONDS) }

    private fun dir(context: Context): File = dir ?: context.applicationContext.noBackupFilesDir.also { dir = it }

    fun plan(context: Context): AnchorPlan = synchronized(lock) {
        plan ?: read(context, PLAN) { normalize(anchorJson.decodeFromString(AnchorPlan.serializer(), it)) }.let { it ?: AnchorPlan() }.also { plan = it }
    }

    /** Saves a plan (sizes clamped), and returns what was saved. */
    fun setPlan(context: Context, next: AnchorPlan, now: Long = System.currentTimeMillis()): AnchorPlan = synchronized(lock) {
        val p = normalize(next).copy(updatedAt = now)
        plan = p
        write(context, PLAN) { anchorJson.encodeToString(AnchorPlan.serializer(), p) }
        p
    }

    private fun entries(context: Context): MutableList<JournalEntry> =
        journal ?: (read(context, JOURNAL) { anchorJson.decodeFromString(journalSerializer, it) }?.toMutableList() ?: mutableListOf()).also { journal = it }

    /** The journal from [since] on, oldest first. */
    fun journal(context: Context, since: Long = 0): List<JournalEntry> = synchronized(lock) {
        entries(context).filter { it.at >= since }.sortedBy { it.at }
    }

    /** A new block screen: its entry, written at once. Old entries go (90 days, at most 3000). */
    fun add(context: Context, e: JournalEntry, now: Long = System.currentTimeMillis()) = synchronized(lock) {
        val list = entries(context)
        list.removeAll { it.at < now - KEEP_MS }
        list += e
        if (list.size > maxEntries) { list.sortBy { it.at }; repeat(list.size - maxEntries) { list.removeAt(0) } }
        saveJournal(context)
    }

    /** Changes one entry; nothing when it's gone (deleted in the Journal meanwhile). */
    fun update(context: Context, id: String, change: (JournalEntry) -> JournalEntry) = synchronized(lock) {
        val list = entries(context)
        val i = list.indexOfFirst { it.id == id }
        if (i < 0) return@synchronized
        val next = change(list[i])
        if (next == list[i]) return@synchronized
        list[i] = next
        saveJournal(context)
    }

    /**
     * The Journal page's changes (the bridge): `{id, feeling?, note?}` sets them (null or "" clears),
     * `{id, delete: true}` deletes one, `{restore: entry}` puts one back (Undo), `{deleteAll: true}`.
     */
    fun edit(context: Context, raw: String): Boolean = synchronized(lock) {
        val o = runCatching { anchorJson.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return@synchronized false
        val list = entries(context)
        when {
            o.flag("deleteAll") -> list.clear()
            o["restore"] != null -> {
                val e = runCatching { anchorJson.decodeFromJsonElement<JournalEntry>(o["restore"]!!) }.getOrNull() ?: return@synchronized false
                if (list.any { it.id == e.id }) return@synchronized true
                list += clamp(e)
            }
            else -> {
                val id = o.text("id") ?: return@synchronized false
                val i = list.indexOfFirst { it.id == id }
                if (i < 0) return@synchronized false
                if (o.flag("delete")) list.removeAt(i)
                else {
                    var e = list[i]
                    if (o.containsKey("feeling")) e = e.copy(feeling = o.text("feeling")?.take(40))
                    if (o.containsKey("note")) e = e.copy(note = o.text("note")?.take(Limits.ENTRY_NOTE))
                    list[i] = e
                }
            }
        }
        saveJournal(context)
        true
    }

    fun planJson(context: Context): String = anchorJson.encodeToString(AnchorPlan.serializer(), plan(context))

    /** The page's plan; returns the saved plan as JSON, or "" when it couldn't be read. */
    fun setPlanJson(context: Context, raw: String): String {
        val p = runCatching { anchorJson.decodeFromString(AnchorPlan.serializer(), raw) }.getOrNull() ?: return ""
        return anchorJson.encodeToString(AnchorPlan.serializer(), setPlan(context, p))
    }

    fun journalJson(context: Context, since: Long): String = anchorJson.encodeToString(journalSerializer, journal(context, since))

    private fun clamp(e: JournalEntry) = e.copy(
        id = e.id.take(40), what = e.what.take(120), where = e.where?.take(120), profile = e.profile?.take(120),
        feeling = e.feeling?.take(40), note = e.note?.take(Limits.ENTRY_NOTE), anchor = e.anchor?.take(40),
    )

    private fun JsonObject.flag(key: String) = this[key]?.let { runCatching { it.jsonPrimitive.booleanOrNull }.getOrNull() } == true
    private fun JsonObject.text(key: String) = this[key]?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }?.takeIf { it.isNotBlank() }

    private fun saveJournal(context: Context) {
        val snapshot = entries(context).toList()
        write(context, JOURNAL) { anchorJson.encodeToString(journalSerializer, snapshot) }
    }

    private fun <T> read(context: Context, name: String, parse: (String) -> T): T? {
        val f = File(dir(context), name)
        if (!f.exists()) return null
        return runCatching { parse(f.readText()) }.getOrNull()
    }

    /** Latest text per file, waiting to be written; several quick changes become one write. */
    private val pending = ConcurrentHashMap<String, () -> String>()

    /** In the background (encoding too), whole: a temporary file, then renamed over the old one. */
    private fun write(context: Context, name: String, text: () -> String) {
        val d = dir(context)
        if (pending.put(name, text) != null) return // the queued write takes this newer text
        io.execute {
            val make = pending.remove(name) ?: return@execute
            runCatching {
                val body = make()
                val tmp = File(d, "$name.tmp")
                tmp.writeText(body)
                if (!tmp.renameTo(File(d, name))) { File(d, name).writeText(body); tmp.delete() }
            }
        }
    }
}
