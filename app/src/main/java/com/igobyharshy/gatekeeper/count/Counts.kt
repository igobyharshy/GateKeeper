package com.igobyharshy.gatekeeper.count

import android.content.Context
import com.igobyharshy.gatekeeper.engine.InApp
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.LocalDate
import kotlin.random.Random

/**
 * Today's Reels and posts on this phone (file `counts.json`; never synced, nothing readable in it)
 * and the counter's own settings. Fed by the service's worker thread; read by blocking (same thread)
 * and by the floating chip (main thread), so every access is synchronized.
 */
class Counts private constructor(private val context: Context) {

    /** Where the floating counter shows for apps no profile limits. */
    enum class Counter(val id: String) {
        /** Reels everywhere; posts only where a profile's limit has its counter on ("Only Reels"). */
        LIMIT("limit"),
        /** Reels and posts in every counted app, with or without a limit. The default (Build 53): posts show in feeds. */
        ALWAYS("always"),
        /** Never, whatever the profiles say. */
        NEVER("never");

        companion object { fun of(id: String?) = entries.firstOrNull { it.id == id } ?: ALWAYS }
    }

    /** What the screen in front shows, for the chip: the app, the kind that counts there, the part of the app. */
    data class Here(val pkg: String, val app: InApp.App, val kind: CountKind?, val section: String?, val at: Long)

    private val file = File(context.filesDir, "counts.json")
    private val prefs get() = context.getSharedPreferences("gk_counting", Context.MODE_PRIVATE)
    private var book: CountBook = CountBook.fromJson(runCatching { file.readText() }.getOrNull(), today(), Random.nextLong())
    private var dirty = false
    private var savedAt = 0L

    @Volatile var here: Here? = null
        private set

    /** Called on the worker thread when the count or the part of the app changes (the chip follows). */
    @Volatile var onChange: (() -> Unit)? = null

    val counter: Counter get() = Counter.of(prefs.getString("counter", null))
    val diagnostics: Boolean get() = prefs.getBoolean("diagnostics", false)

    private fun today() = LocalDate.now().toString()

    @Synchronized private fun current(): CountBook {
        book.rollTo(today(), Random.nextLong())
        return book
    }

    @Synchronized fun count(pkg: String, kind: CountKind): Int = current().count(pkg, kind)
    /** For [CountKind.SCROLLS]: a profile's "Scrolls a day", every post, Reel and swipe together (Focus.scrolls). */
    @Synchronized fun count(pkgs: Collection<String>, kind: CountKind): Int =
        if (kind == CountKind.SCROLLS) pkgs.distinct().sumOf { scrollsIn(it) } else current().count(pkgs, kind)

    /** Today's scrolls in [pkg], as "Scrolls a day" counts them. */
    @Synchronized fun scrollsIn(pkg: String): Int = todayOf(pkg).let { (r, p, s) -> com.igobyharshy.gatekeeper.focus.Focus.scrolls(pkg, r, p, s) }
    @Synchronized fun unavailable(pkg: String): Boolean = current().unavailable(pkg)

    /** One look at [pkg]'s screen ([s] null: nothing counts there). Worker thread. */
    fun observe(pkg: String, app: InApp.App, s: Sighting?, now: Long) {
        val got = synchronized(this) { s?.let { current().observe(pkg, it, now) } ?: emptyList() }
        log(pkg, now, got)
        val added = got.size
        val next = Here(pkg, app, s?.kind, s?.section, now)
        val prev = here
        here = next
        if (added > 0) synchronized(this) { dirty = true; if (now - savedAt > SAVE_MS) save(now) }
        if (added > 0 || prev == null || prev.pkg != next.pkg || prev.kind != next.kind || prev.section != next.section) onChange?.invoke()
    }

    /**
     * What has now stayed on screen long enough counts (Build 53). Worker thread, a moment after a
     * look; returns when to settle again, or null.
     */
    fun settle(now: Long): Long? {
        val pkg: String?
        val got: List<Counted>
        val next: Long?
        synchronized(this) { val b = current(); pkg = b.pendingPkg(); got = b.settle(now); next = b.nextSettle() }
        log(pkg ?: return next, now, got)
        if (got.isNotEmpty()) { synchronized(this) { dirty = true; if (now - savedAt > SAVE_MS) save(now) }; onChange?.invoke() }
        return next
    }

    /** When something on screen will have stayed long enough to count, or null. */
    @Synchronized fun nextSettleAt(): Long? = book.nextSettle()

    /** Kept for the dashboard, while "Inside apps" tracking is on. */
    private fun log(pkg: String, now: Long, got: List<Counted>) {
        if (got.isEmpty() || !trackInApps()) return
        val l = SeenLog.get(context)
        got.forEach { l.add(pkg, now, it) }
    }

    private fun trackInApps() = runCatching { com.igobyharshy.gatekeeper.cloud.CloudStore(context).trackInApps }.getOrDefault(false)

    /**
     * An app no reader understands is in front (Build 47): its scrolls count ([swipe]); the chip
     * shows them where a limit is set. Worker thread.
     */
    fun at(pkg: String, app: InApp.App, now: Long) {
        val prev = here
        if (prev != null && prev.pkg == pkg && prev.kind == CountKind.SCROLLS) return
        here = Here(pkg, app, CountKind.SCROLLS, null, now)
        onChange?.invoke()
    }

    /**
     * Reels are on screen where they're counted by the swipe (CountReader.swipeReels; Build 52):
     * the Reels pill shows, and each swipe counts one ([reel]). Worker thread.
     */
    fun reelsAt(pkg: String, app: InApp.App, now: Long) {
        val prev = here
        if (prev != null && prev.pkg == pkg && prev.kind == CountKind.REELS && prev.section == SWIPED) return
        here = Here(pkg, app, CountKind.REELS, SWIPED, now)
        onChange?.invoke()
    }

    /** One Reel swiped to in [pkg]. Main thread. */
    fun reel(pkg: String, now: Long) {
        synchronized(this) { current().reel(pkg); dirty = true; if (now - savedAt > SAVE_MS) save(now) }
        // A Reel counted by the swipe: nothing on screen names it.
        log(pkg, now, listOf(Counted(CountKind.REELS, "reels", null, null)))
        onChange?.invoke()
    }

    /** One swipe in [pkg] (focus/Focus.kt, SwipeCounter). Main thread; the chip and blocking follow. */
    fun swipe(pkg: String, now: Long) {
        synchronized(this) { current().swipe(pkg); dirty = true; if (now - savedAt > SAVE_MS) save(now) }
        onChange?.invoke()
    }

    /** Today's counts of [pkg]: reels, posts, scrolls. */
    @Synchronized fun todayOf(pkg: String): Triple<Int, Int, Int> = current().let { Triple(it.count(pkg, CountKind.REELS), it.count(pkg, CountKind.POSTS), it.count(pkg, CountKind.SCROLLS)) }

    /** Apps with anything counted today. */
    @Synchronized fun countedApps(): Set<String> = current().apps()

    /** An app that isn't counted is in front: the chip stops showing a count. */
    fun away(now: Long) {
        synchronized(this) { book.leave() }
        if (here == null) return
        here = null
        onChange?.invoke()
        synchronized(this) { if (dirty) save(now) }
    }

    @Synchronized private fun save(now: Long) {
        runCatching {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(book.toJson())
            tmp.renameTo(file)
        }
        dirty = false; savedAt = now
    }

    @Synchronized fun flush() { if (dirty) save(System.currentTimeMillis()); runCatching { SeenLog.get(context).flush() } }

    /** For Settings → This phone → Reels and posts: today's counts per app, and the settings. */
    @Synchronized fun toJson(labels: (String) -> String): String {
        val b = current()
        return JSONObject().apply {
            put("counter", counter.id); put("diagnostics", diagnostics)
            put("apps", JSONArray().also { a ->
                b.all().forEach { (pkg, rp) ->
                    a.put(JSONObject().put("pkg", pkg).put("label", labels(pkg)).put("reels", rp.first).put("posts", rp.second)
                        .put("word", CountLimits.word(CountKind.REELS, InApp.appOf(pkg))).put("unavailable", b.unavailable(pkg)))
                }
                // Apps where counting can't read the screen, even with nothing counted.
                KNOWN.filter { it !in b.all().keys && b.unavailable(it) }.forEach { pkg ->
                    a.put(JSONObject().put("pkg", pkg).put("label", labels(pkg)).put("reels", 0).put("posts", 0).put("unavailable", true))
                }
            })
        }.toString()
    }

    /** From the page: {"counter": "always"} and/or {"diagnostics": true}. */
    fun set(json: String): Boolean {
        val o = runCatching { JSONObject(json) }.getOrNull() ?: return false
        val e = prefs.edit()
        if (o.has("counter")) e.putString("counter", Counter.of(o.optString("counter")).id)
        if (o.has("diagnostics")) e.putBoolean("diagnostics", o.optBoolean("diagnostics"))
        e.apply()
        onChange?.invoke()
        return true
    }

    companion object {
        /** [Here.section] of Reels counted by the swipe ([reelsAt]). */
        const val SWIPED = "swiped"
        private const val SAVE_MS = 5_000L
        private val KNOWN = listOf("com.instagram.android", "com.google.android.youtube", "com.reddit.frontpage", "com.twitter.android")

        @Volatile private var instance: Counts? = null
        fun get(context: Context): Counts = instance ?: synchronized(this) {
            instance ?: Counts(context.applicationContext).also { instance = it }
        }
    }
}
