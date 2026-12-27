package com.igobyharshy.gatekeeper.count

import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.engine.ViewInfo
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.TimeRange
import org.json.JSONArray
import org.json.JSONObject

/**
 * Reels and posts (17 Dec 2026): what counts on a screen, and the day's book of what reached it.
 * No Android here, so every rule is unit-tested (CountingTest). The service feeds it the screen it
 * already reads for blocking; count/Counts.kt keeps the book on the phone.
 *
 * A Reel, Short or post counts once a day, the first time it reaches the screen, even when you
 * scroll past it fast; scrolling back to it never counts it again.
 */
enum class CountKind(val id: String) {
    /** Full-screen short videos you swipe through: Instagram Reels, YouTube Shorts, Reddit's and X's video feeds. */
    REELS("reels"),
    /** Posts in a feed: Instagram's feed, Reddit (home and communities), X's timelines, Facebook's and Threads' feeds. */
    POSTS("posts"),
    /** Any other app (Build 47): one full swipe of the screen (focus/Focus.kt, SwipeCounter). */
    SCROLLS("scrolls");

    companion object { fun of(id: String?) = entries.firstOrNull { it.id == id } }
}

/**
 * One look at the screen: which kind counts here, the items on it now (each as a key that stays the
 * same while the item is on screen), and whether the keys are the apps' own ids ([exact]) or built
 * from what the screen says. An empty [items] in a feed means nothing could be read.
 */
data class Sighting(
    val kind: CountKind,
    val items: List<String>,
    val exact: Boolean,
    val section: String,
    /** What the screen says of each item (key to whose it is: r/name, @handle, creator; and its title or caption), as shown. */
    val about: Map<String, About> = emptyMap(),
)

/** Whose an item is and its title, as the screen shows them (null when it doesn't: never guessed). */
data class About(val who: String?, val title: String?)

/** One Reel or post counted (Build 53): sent to the dashboard as a "seen" row. */
data class Counted(val kind: CountKind, val section: String, val who: String?, val title: String?)

object CountReader {

    /** The apps whose Reels or posts are counted. */
    fun counts(app: InApp.App): Boolean = app == InApp.App.INSTAGRAM || app == InApp.App.YOUTUBE || app == InApp.App.REDDIT || app == InApp.App.X || app == InApp.App.FACEBOOK || app == InApp.App.THREADS

    /** What counts on this screen of [app]; null where nothing does (messages, a profile, search…). */
    fun read(app: InApp.App, m: InApp.Moment?, v: List<ViewInfo>): Sighting? = when (app) {
        InApp.App.INSTAGRAM -> instagram(m, v)
        InApp.App.YOUTUBE -> if (m?.section == "shorts") one(CountKind.REELS, m) else null
        InApp.App.REDDIT -> reddit(m, v)
        InApp.App.X -> x(m, v)
        // Facebook's reels by their creator and caption; where they can't be read, by the swipe.
        InApp.App.FACEBOOK -> if (m?.section == "reels") one(CountKind.REELS, m) else facebook(m, v)
        InApp.App.THREADS -> threads(m, v)
        else -> null
    }

    /** TikTok is nothing but Reels. */
    private val TIKTOK = setOf("com.zhiliaoapp.musically", "com.ss.android.ugc.trill")

    /**
     * Whether a Reels-style pager is on screen where its Reels can't be told apart one by one, so
     * each swipe there is one Reel (Build 52, from the screens of Facebook 591, Reddit 2026.50 and
     * X 12.54 on a Pixel): Facebook's Reels tab, Reddit's full-screen video pager, X's immersive
     * video, Instagram's Reels header, and all of TikTok.
     */
    fun swipeReels(pkg: String, v: List<ViewInfo>): Boolean {
        if (pkg in TIKTOK) return true
        val ids = v.mapNotNull { it.id?.lowercase() }
        return when (InApp.appOf(pkg)) {
            InApp.App.REDDIT -> ids.any { "fbp_vertical_pager" in it || "fbp_video" in it || "fbp_screen" in it }
            InApp.App.X -> ids.any { "immersivevideo" in it || it.endsWith("videotab") }
            InApp.App.INSTAGRAM -> ids.any { "clips_viewer" in it || "clips_video" in it } ||
                (!InApp.instagramProfile(ids) &&
                    v.any { i -> i.top < 0.12f && i.words?.trim()?.lowercase()?.let { it == "reels" || it.startsWith("reels,") } == true })
            else -> pkg in FACEBOOK && facebookReels(v)
        }
    }

    private val FACEBOOK = setOf("com.facebook.katana", "com.facebook.lite")

    /**
     * Facebook hides its view ids: its Reels are the selected "Reels, tab 2 of 6" (or a Video tab on
     * older layouts), or the full-screen viewer a reel in the feed opens (no tab bar; an "Add a
     * comment" bar with "View …'s reels" or the player's rewind and fast-forward; Facebook 591).
     */
    internal fun facebookReels(v: List<ViewInfo>): Boolean {
        val words = v.mapNotNull { it.words?.trim()?.lowercase() }
        if (v.any { i -> i.selected && i.words?.trim()?.lowercase()?.let { w -> w == "reels" || w.startsWith("reels, tab") || w == "video" || w.startsWith("video, tab") } == true }) return true
        if (words.any { it.contains(", tab ") }) return false
        return "add a comment" in words &&
            (words.any { it.startsWith("view ") && it.endsWith("'s reels") } || words.any { it.startsWith("rewind ") } && words.any { it.startsWith("fast forward ") })
    }

    /** A caption or title on one line, as it is shown. */
    private fun caption(t: String) = t.replace('\n', ' ').replace(Regex("\\s+"), " ").trim().take(160)

    private fun norm(t: String?) = t?.lowercase()?.replace(Regex("\\s+"), " ")?.trim()?.take(40).orEmpty()

    /** A full-screen item: its author and caption, once the author can be read. */
    private fun one(kind: CountKind, m: InApp.Moment): Sighting {
        if (m.who == null) return Sighting(kind, emptyList(), false, m.section)
        val key = "${norm(m.who)}|${norm(m.item)}"
        return Sighting(kind, listOf(key), false, m.section, mapOf(key to About(m.who, m.item)))
    }

    // Instagram -----------------------------------------------------------------------------------

    private fun instagram(m: InApp.Moment?, v: List<ViewInfo>): Sighting? = when (m?.section) {
        "reels" -> one(CountKind.REELS, m)
        "home" -> {
            // Each post's author line (row_feed_photo_profile_name), told apart by its header ("name posted
            // a carousel December 6", Instagram on a Pixel 9a, Build 54), else by the caption below it when it has an id.
            val authors = v.filter { i -> i.words != null && i.id?.lowercase()?.let { "row_feed_photo_profile_name" in it || ("profile_name" in it && "tray" !in it) } == true }
            val headers = v.filter { i -> i.words != null && i.id?.lowercase()?.let { "row_feed_profile_header" in it } == true }
            val captions = v.filter { i -> i.words != null && i.id?.lowercase()?.let { "comment_textview" in it || "caption" in it } == true }
            val about = LinkedHashMap<String, About>()
            authors.sortedBy { it.top }.forEach { a ->
                val head = headers.filter { kotlin.math.abs(it.top - a.top) < 0.04f }.minByOrNull { kotlin.math.abs(it.top - a.top) }?.words
                val cap = captions.filter { it.top > a.top && it.top < a.top + 0.75f }.minByOrNull { it.top }
                about.putIfAbsent("${norm(a.words)}|${norm(head ?: cap?.words)}", About(a.words?.trim(), cap?.words?.let(::caption)))
            }
            Sighting(CountKind.POSTS, about.keys.toList(), false, "home", about)
        }
        else -> null
    }

    // Facebook and Threads (Build 54) --------------------------------------------------------------

    /** Where a feed's posts never count: what's in them isn't a feed you scroll. */
    private val NOT_A_FEED = setOf("messages", "notifications", "search", "marketplace", "reels")

    /** Each post by its author and the start of its text; a post whose text isn't on screen yet waits for it (CountBook.same). */
    private fun posts(section: String, list: List<Pair<String, String?>>): Sighting {
        val about = LinkedHashMap<String, About>()
        list.forEach { (who, text) -> about.putIfAbsent("${norm(who)}|${norm(text)}", About(who, text)) }
        return Sighting(CountKind.POSTS, about.keys.toList(), false, section, about)
    }

    private fun facebook(m: InApp.Moment?, v: List<ViewInfo>): Sighting? {
        val section = m?.section ?: "other"
        if (section in NOT_A_FEED) return null
        val list = InApp.facebookPosts(v)
        // Not a feed at all (a profile's About, settings): nothing to count, and no miss either.
        if (list.isEmpty() && section != "home") return null
        return posts(section, list.map { it.who to it.text })
    }

    private fun threads(m: InApp.Moment?, v: List<ViewInfo>): Sighting? {
        val section = m?.section ?: "other"
        if (section in NOT_A_FEED) return null
        val list = InApp.threadsPosts(v)
        if (list.isEmpty() && section != "home") return null
        return posts(section, list.map { it.who to it.text })
    }

    // Reddit --------------------------------------------------------------------------------------

    /** Reddit tags each post's title with its id: feed_post_title_t3_abc12 (classic: feed_classic_post_t3_…). */
    private val REDDIT_ID = Regex("(?:^|_)(t3_[a-z0-9]{3,12})$")
    private val COMMUNITY = Regex("^r/[A-Za-z0-9_-]{2,30}$")

    /** A Reddit post by its title, the same in the feed and on its own page. */
    private fun titleKey(t: String) = "t|${norm(t)}"

    /** A post title's tag in Reddit's newer feeds (no id in it). */
    internal fun redditTitleTag(id: String): Boolean =
        id.endsWith("post_title") || "post_unit_title_thumbnail_title" in id || id.startsWith("feed_post_title")

    private fun reddit(m: InApp.Moment?, v: List<ViewInfo>): Sighting? {
        val section = m?.section ?: "other"
        if (section in setOf("messages", "notifications", "answers", "search")) return null
        // Reddit 2026.50: the feed describes each post ("From GTA, Posted 5 hours ago, <title>…"); ads don't count.
        val units = InApp.redditPosts(v).filter { !it.ad }.mapNotNull { p -> p.title?.let { it to p.community } }
        if (units.isNotEmpty()) {
            val about = LinkedHashMap<String, About>()
            units.forEach { (t, c) -> about.putIfAbsent(titleKey(t), About(c, t)) }
            return Sighting(CountKind.POSTS, about.keys.toList(), false, section, about)
        }
        // A post opened (its page, or the full-screen viewer): one post, the same one the feed counted
        // when it did (by its title), so opening a post you scrolled past counts it once.
        if (section == "post") {
            // In the full-screen viewer a video is a Reel ("content_video_view" says "Video…"); a picture or text is a post.
            val media = v.firstOrNull { it.id == "content_video_view" }?.desc?.trim()?.lowercase()
            val kind = if (media != null && !media.startsWith("image") && !media.startsWith("gallery") && !media.startsWith("text")) CountKind.REELS else CountKind.POSTS
            val t = m?.item ?: return Sighting(kind, emptyList(), false, section)
            return Sighting(kind, listOf(titleKey(t)), false, section, mapOf(titleKey(t) to About(m.who, t)))
        }
        val ids = v.mapNotNull { it.id?.lowercase() }
        val video = ids.any { "full_bleed" in it }
        val kind = if (video) CountKind.REELS else CountKind.POSTS
        val posts = v.filter { it.id != null }.sortedBy { it.top }.mapNotNull { i -> REDDIT_ID.find(i.id!!.lowercase())?.groupValues?.get(1) }.distinct()
        if (posts.isNotEmpty()) return Sighting(kind, posts, true, if (video) "video" else section)
        // Reddit 2026.50's post units tag the title without the post's id ("post_title",
        // "post_unit_title_thumbnail_title"): the title itself tells posts apart (Build 49).
        val titles = v.filter { i -> i.words != null && i.id?.lowercase()?.let(::redditTitleTag) == true }
            .sortedBy { it.top }.map { titleKey(it.words!!) }.distinct()
        if (titles.isNotEmpty()) return Sighting(kind, titles, false, if (video) "video" else section)
        val feed = video || "feed_lazy_column" in ids || section == "home" || section == "community"
        if (!feed) return null
        // No ids (a different version): a community name with the title under it.
        val names = v.filter { (it.text ?: it.desc)?.trim()?.let(COMMUNITY::matches) == true && it.top > 0.12f }
        val texts = v.filter { (it.text?.length ?: 0) >= 12 }
        val items = names.sortedBy { it.top }.map { n ->
            val title = texts.filter { it.top > n.top && it.top < n.top + 0.2f }.minByOrNull { it.top }
            "${norm(n.words)}|${norm(title?.text)}"
        }
        return Sighting(kind, items.distinct(), false, if (video) "video" else section)
    }

    // X -------------------------------------------------------------------------------------------

    private val HANDLE = Regex("^@[A-Za-z0-9_]{1,40}$")
    private val TIME = Regex("^(\\d+[smhd]|now|\\d{1,2} [a-z]{3}|[a-z]{3} \\d{1,2})$", RegexOption.IGNORE_CASE)
    private val CHROME = Regex("^[\\d.,]+\\s*[kmb]?$|^(reply|replies|repost|reposts|like|likes|views?|share|bookmark|more|show more|translate post|follow|following|subscribe|ad|promoted|·)$", RegexOption.IGNORE_CASE)

    private fun x(m: InApp.Moment?, v: List<ViewInfo>): Sighting? {
        val section = m?.section ?: "other"
        if (section in setOf("messages", "notifications", "grok", "post")) return null
        if (section == "video") return m?.let { one(CountKind.REELS, it) }
        val handles = v.filter { it.text?.trim()?.let(HANDLE::matches) == true }.sortedBy { it.top }
        val about = HashMap<String, About>()
        val items = handles.mapIndexedNotNull { i, h ->
            val next = handles.getOrNull(i + 1)?.top
            val inPost = v.filter { it.top >= h.top - 0.02f && it.top < minOf(next ?: 2f, h.top + 0.35f) }
            val text = inPost.mapNotNull { it.text?.trim() }.filter { it.length >= 8 && !CHROME.matches(it) && !HANDLE.matches(it) }.maxByOrNull { it.length }
            when {
                text != null -> "${norm(h.text)}|${norm(text)}".also { about[it] = About(h.text?.trim(), caption(text)) }
                // A post with no words (a photo): by its time, once the next post shows it's whole on screen.
                next != null -> inPost.mapNotNull { it.text?.trim() }.firstOrNull { TIME.matches(it) }?.let { "${norm(h.text)}|${norm(it)}".also { k -> about[k] = About(h.text?.trim(), null) } }
                // The last one on screen with its words still below the edge: counted when they show.
                else -> null
            }
        }
        return Sighting(CountKind.POSTS, items.distinct(), false, section, about)
    }
}

/**
 * The day's counts on this phone. Items are kept as salted hashes (a new salt every day), never as
 * text. [observe] counts what's new; [count] is what profiles and the floating counter read.
 */
class CountBook(
    var day: String,
    private var salt: Long,
    private val counts: MutableMap<String, Int> = HashMap(),
    private val seen: MutableMap<String, LinkedHashSet<Long>> = HashMap(),
    /** Per app: looks at a feed that found nothing to count / something to count (today). */
    private val misses: MutableMap<String, Int> = HashMap(),
    private val hits: MutableMap<String, Int> = HashMap(),
) {
    /** The last few keys counted per app and kind, in memory only: a post first seen without its text is the same post with it. */
    private val recent = HashMap<String, ArrayDeque<String>>()

    /** Starts a new day: counts, ids and the salt go. */
    fun rollTo(today: String, newSalt: Long) {
        if (today == day) return
        day = today; salt = newSalt
        counts.clear(); seen.clear(); misses.clear(); hits.clear(); recent.clear(); pending.clear(); pendingOf = null
    }

    fun count(pkg: String, kind: CountKind): Int = counts["$pkg|${kind.id}"] ?: 0
    fun count(pkgs: Collection<String>, kind: CountKind): Int = pkgs.distinct().sumOf { count(it, kind) }

    /** Apps where counting found feeds but never anything in them today: their version isn't read. */
    fun unavailable(pkg: String): Boolean = (hits[pkg] ?: 0) == 0 && (misses[pkg] ?: 0) >= MISSES_BEFORE_UNAVAILABLE

    /** All of today's counts: pkg to (reels, posts). */
    fun all(): Map<String, Pair<Int, Int>> =
        counts.keys.map { it.substringBefore('|') }.distinct().associateWith { count(it, CountKind.REELS) to count(it, CountKind.POSTS) }

    /** Apps with anything counted today. */
    fun apps(): Set<String> = counts.keys.map { it.substringBefore('|') }.toSet()

    /** One more swipe in [pkg] (an app no reader understands). Returns the new count. */
    fun swipe(pkg: String): Int {
        val k = "$pkg|${CountKind.SCROLLS.id}"
        val n = (counts[k] ?: 0) + 1
        counts[k] = n
        return n
    }

    /** One more Reel in [pkg], counted by the swipe (Facebook, TikTok). Returns the new count. */
    fun reel(pkg: String): Int {
        val k = "$pkg|${CountKind.REELS.id}"
        val n = (counts[k] ?: 0) + 1
        counts[k] = n
        return n
    }

    /** Items on screen not counted yet: key to (first seen, what it was). Only the app in front's. */
    private val pending = LinkedHashMap<String, Pair<Long, Pair<String, Sighting>>>()
    private var pendingOf: String? = null

    /**
     * Counts what has stayed on screen [DWELL_MS] (Build 53): a Reel or post counts once it has been on
     * screen a moment, so speeding past a feed counts only what you stopped on. Returns what counted now.
     */
    fun observe(pkg: String, s: Sighting, now: Long): List<Counted> {
        if (s.items.isEmpty()) { misses[pkg] = (misses[pkg] ?: 0) + 1; settleOthers(pkg, s.kind); return emptyList() }
        hits[pkg] = (hits[pkg] ?: 0) + 1
        val k = "$pkg|${s.kind.id}"
        if (pendingOf != k) { pending.clear(); pendingOf = k }
        val set = seen.getOrPut(k) { LinkedHashSet() }
        val last = recent.getOrPut(k) { ArrayDeque() }
        val before = HashMap(pending)
        pending.clear()
        for (item in s.items) {
            val h = hash(item)
            if (h in set) continue
            if (!s.exact && sameAsRecent(item, last)) { set += h; remember(last, item); continue }
            // Still on screen since it was first seen; one read again with more of its words keeps its time.
            val first = before[item]?.first
                ?: if (!s.exact) before.entries.firstOrNull { (o, _) -> same(o, item) }?.value?.first else null
            pending[item] = (first ?: now) to (item to s)
        }
        return settle(now)
    }

    private fun settleOthers(pkg: String, kind: CountKind) { if (pendingOf != "$pkg|${kind.id}") pending.clear() }

    /**
     * Counts what is still on screen after [DWELL_MS]: nothing changed on screen since the last look
     * (no new look came), so what it showed is still there. The service calls it a moment after a look.
     */
    fun settle(now: Long): List<Counted> {
        val k = pendingOf ?: return emptyList()
        val set = seen.getOrPut(k) { LinkedHashSet() }
        val last = recent.getOrPut(k) { ArrayDeque() }
        val out = ArrayList<Counted>()
        val it = pending.entries.iterator()
        while (it.hasNext()) {
            val (item, v) = it.next()
            val (first, what) = v
            if (now - first < DWELL_MS) continue
            it.remove()
            val s = what.second
            val h = hash(item)
            if (h in set) continue
            set += h
            if (!s.exact && sameAsRecent(item, last)) { remember(last, item); continue }
            remember(last, item)
            if (set.size > MAX_SEEN) set.remove(set.first())
            counts[k] = (counts[k] ?: 0) + 1
            val a = s.about[item]
            out += Counted(s.kind, s.section, a?.who, a?.title)
        }
        return out
    }

    /** When the next [settle] can count something, or null when nothing waits. */
    fun nextSettle(): Long? = pending.values.minOfOrNull { it.first }?.plus(DWELL_MS)

    /** The app whose items wait to count. */
    fun pendingPkg(): String? = pendingOf?.substringBeforeLast('|')

    /** The app left the screen: what hadn't stayed long enough doesn't count. */
    fun leave() { pending.clear(); pendingOf = null }

    /** Two keys for one item: the same author, the words of one the start of the other's (or not read yet). */
    private fun same(a: String, b: String): Boolean {
        if (a.substringBefore('|') != b.substringBefore('|')) return false
        val ta = a.substringAfter('|', ""); val tb = b.substringAfter('|', "")
        return ta.isEmpty() || tb.isEmpty() || ta.startsWith(tb) || tb.startsWith(ta)
    }

    /**
     * "author|" (its text not on screen yet) and "author|text" are one item when the other was
     * counted moments ago; so is a reel read again with its caption.
     */
    private fun sameAsRecent(item: String, last: ArrayDeque<String>): Boolean {
        val author = item.substringBefore('|')
        val text = item.substringAfter('|', "")
        return last.withIndex().any { (i, r) ->
            val rt = r.substringAfter('|', "")
            r.substringBefore('|') == author && when {
                // Without its words, only the last few by the same author can be the same item.
                text.isEmpty() || rt.isEmpty() -> i >= last.size - 3
                // A caption that grew ("… more" opened) or was cut.
                else -> text.startsWith(rt) || rt.startsWith(text)
            }
        }
    }

    private fun remember(last: ArrayDeque<String>, item: String) {
        last.addLast(item)
        while (last.size > RECENT) last.removeFirst()
    }

    /** FNV-1a over the salt and the key: the same item gives the same number all day, and nothing readable. */
    private fun hash(key: String): Long {
        var h = -0x340d631b7bdddcdbL xor salt
        for (c in key) { h = h xor c.code.toLong(); h *= 0x100000001b3L }
        return h
    }

    fun toJson(): String = JSONObject().apply {
        put("day", day); put("salt", salt)
        put("counts", JSONObject(counts as Map<*, *>))
        put("misses", JSONObject(misses as Map<*, *>)); put("hits", JSONObject(hits as Map<*, *>))
        put("seen", JSONObject().also { o -> seen.forEach { (k, v) -> o.put(k, JSONArray().also { a -> v.forEach(a::put) }) } })
    }.toString()

    companion object {
        const val MAX_SEEN = 3_000
        const val RECENT = 12
        const val MISSES_BEFORE_UNAVAILABLE = 40
        /**
         * How long a Reel or post stays on screen before it counts. 1.5 s: long enough to look at it
         * (reading a title takes about a second), short enough that a Reel you swipe away after a
         * glance still counts; a fast scroll passes each post in well under a second.
         */
        const val DWELL_MS = 1_500L

        fun fromJson(json: String?, today: String, newSalt: Long): CountBook {
            val o = json?.let { runCatching { JSONObject(it) }.getOrNull() }
            if (o == null || o.optString("day") != today) return CountBook(today, newSalt)
            fun ints(name: String): MutableMap<String, Int> = HashMap<String, Int>().also { m ->
                o.optJSONObject(name)?.let { j -> j.keys().forEach { k -> m[k] = j.optInt(k) } }
            }
            val seen = HashMap<String, LinkedHashSet<Long>>()
            o.optJSONObject("seen")?.let { j -> j.keys().forEach { k -> val a = j.optJSONArray(k) ?: return@forEach; seen[k] = LinkedHashSet<Long>().also { s -> for (i in 0 until a.length()) s += a.optLong(i) } } }
            return CountBook(today, o.optLong("salt", newSalt), ints("counts"), seen, ints("misses"), ints("hits"))
        }
    }
}

/** What profiles ask of the counts, and what the floating counter says. */
object CountLimits {

    /** The lowest limit of [kind] that applies to [pkg] today, and whether its counter shows. */
    data class Limit(val count: Int, val counter: Boolean)

    /** Whether [p] covers [pkg]: one of its apps, or one of its app sections. */
    fun covers(p: Profile, pkg: String): Boolean = p.items.any { i ->
        when (i) {
            is Item.Apps -> pkg in i.packages
            is Item.Sections -> i.sections.any { Catalog.section(it.sectionId)?.covers(pkg) == true }
            else -> false
        }
    }

    /**
     * The limit for [kind] in [pkg] now: from active blocking profiles that cover the app, on a day
     * they count and inside their hours. The lowest wins; its profile decides whether the counter shows.
     */
    fun limitFor(profiles: List<Profile>, pkg: String, kind: CountKind, dayOfWeek: Int, minuteOfDay: Int, now: Long): Limit? {
        var best: Limit? = null
        for (p in profiles) {
            if (p.isPaused(now) || p.mode != Mode.BLOCK || !covers(p, pkg)) continue
            val c = p.conditions.filterIsInstance<Condition.Scrolled>().firstOrNull() ?: continue
            if (dayOfWeek !in c.days) continue
            if (p.conditions.filterIsInstance<Condition.Time>().any { t -> dayOfWeek !in t.days || t.ranges.none { inRange(it, minuteOfDay) } }) continue
            val n = when (kind) { CountKind.REELS -> c.reelsLimit; CountKind.POSTS -> c.postsLimit; CountKind.SCROLLS -> c.scrolls }
            if (n <= 0) continue
            if (best == null || n < best.count) best = Limit(n, c.counter)
        }
        return best
    }

    /** The lowest "Reels and posts together" that applies to [pkg] now, and the apps it counts together (its profile's). */
    data class ScrollLimit(val count: Int, val counter: Boolean, val apps: Set<String>)

    fun scrollLimitFor(profiles: List<Profile>, pkg: String, dayOfWeek: Int, minuteOfDay: Int, now: Long): ScrollLimit? {
        var best: ScrollLimit? = null
        for (p in profiles) {
            if (p.isPaused(now) || p.mode != Mode.BLOCK) continue
            val apps = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }.toSet()
            if (pkg !in apps) continue
            val c = p.conditions.filterIsInstance<Condition.Scrolled>().firstOrNull()?.takeIf { it.scrolls > 0 } ?: continue
            if (dayOfWeek !in c.days) continue
            if (p.conditions.filterIsInstance<Condition.Time>().any { t -> dayOfWeek !in t.days || t.ranges.none { inRange(it, minuteOfDay) } }) continue
            if (best == null || c.scrolls < best.count) best = ScrollLimit(c.scrolls, c.counter, apps)
        }
        return best
    }

    /** Apps whose swipes are counted (Reddit's and X's floor for posts): the apps of every profile with Reels and posts together. */
    fun scrollApps(profiles: List<Profile>): Set<String> = profiles.filter { p -> p.conditions.any { it is Condition.Scrolled && it.scrolls > 0 } }
        .flatMap { p -> p.items.filterIsInstance<Item.Apps>().flatMap { it.packages } }.toSet()

    private fun inRange(r: TimeRange, m: Int): Boolean = when {
        r.startMinute == r.endMinute -> true
        r.startMinute < r.endMinute -> m >= r.startMinute && m < r.endMinute
        else -> m >= r.startMinute || m < r.endMinute
    }

    /** Whether any profile counts Reels or posts at all (so the counts matter for blocking). */
    fun anyLimit(profiles: List<Profile>): Boolean = profiles.any { p -> p.conditions.any { it is Condition.Scrolled } }

    /** The word for [kind] in [app]: YouTube calls them Shorts. */
    fun word(kind: CountKind, app: InApp.App?): String = when {
        kind == CountKind.POSTS -> "posts"
        kind == CountKind.SCROLLS -> "Reels and posts"
        app == InApp.App.YOUTUBE -> "Shorts"
        else -> "Reels"
    }

    /**
     * What the counter says: "12/30 Reels" with a limit, "12 posts" without, "–" when this app's
     * version can't be counted. [where] (diagnostics) puts the part of the app first: "home · 12 posts".
     */
    fun text(kind: CountKind, app: InApp.App?, count: Int, limit: Int?, unavailable: Boolean, where: String? = null): String {
        val n = if (unavailable) "–" else count.toString()
        val body = if (limit != null) "$n/$limit ${word(kind, app)}" else "$n ${word(kind, app)}"
        return if (where != null) "$where · $body" else body
    }

    /** For TalkBack: "12 of 30 Reels today". */
    fun spoken(kind: CountKind, app: InApp.App?, count: Int, limit: Int?, unavailable: Boolean): String = when {
        unavailable -> "${word(kind, app)} can’t be counted in this version of the app"
        limit != null -> "$count of $limit ${word(kind, app)} today"
        else -> "$count ${word(kind, app)} today"
    }
}
