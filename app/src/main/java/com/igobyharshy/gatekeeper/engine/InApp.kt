package com.igobyharshy.gatekeeper.engine

import java.io.File

/**
 * What you do inside Instagram, YouTube, Reddit, X and Pinterest (Build 35): which part of the app
 * (Reels, Shorts, Home, Explore, a post, Messages…), whose reel / video / post, and its caption or
 * title. Read from the screen like a browser's page, one moment at a time; each moment lasts until
 * the next, so every reel, Short or post gets its own time.
 *
 * Never read: what's in messages and chats (only that you were in Messages).
 * The apps change their screens often, so every reader works from words and positions first and
 * view ids only as hints; the phone reports a sample of each part's views (devices.meta.inApps)
 * so the readers can be tuned from what the apps really show.
 */
object InApp {
    enum class App(val label: String) { INSTAGRAM("Instagram"), YOUTUBE("YouTube"), REDDIT("Reddit"), X("X"), PINTEREST("Pinterest") }

    private val YOUTUBE_PKGS = setOf("com.google.android.youtube", "app.revanced.android.youtube", "app.rvx.android.youtube", "com.vanced.android.youtube")

    fun appOf(pkg: String): App? = when (pkg) {
        "com.instagram.android", "com.instagram.lite" -> App.INSTAGRAM
        in YOUTUBE_PKGS -> App.YOUTUBE
        "com.reddit.frontpage" -> App.REDDIT
        "com.twitter.android" -> App.X
        "com.pinterest" -> App.PINTEREST
        else -> null
    }

    /** One moment inside an app. [section]: reels, shorts, home, explore, search, post, video, stories, profile, community, messages, notifications, other. */
    data class Moment(val section: String, val who: String? = null, val item: String? = null)

    /** Sections whose contents are never written down. */
    private val PRIVATE = setOf("messages")

    fun read(app: App, s: Screen): Moment? {
        val v = s.views()
        if (v.isEmpty()) return null
        val m = when (app) {
            App.INSTAGRAM -> instagram(v)
            App.YOUTUBE -> youtube(v, s)
            App.REDDIT -> reddit(v)
            App.X -> x(v)
            App.PINTEREST -> pinterest(v)
        }
        return if (m.section in PRIVATE) Moment(m.section) else m.copy(who = m.who?.let(::clip), item = m.item?.let(::clip))
    }

    // Helpers -------------------------------------------------------------------------------------

    private fun clip(t: String) = t.replace('\n', ' ').replace('\t', ' ').replace(Regex("\\s+"), " ").trim().take(160)

    private fun ids(v: List<ViewInfo>) = v.mapNotNullTo(HashSet()) { it.id?.lowercase() }
    private fun Set<String>.anyHas(vararg parts: String) = any { id -> parts.any { it in id } }

    /** The bottom bar's selected tab (its text or description), lower-cased. */
    private fun selectedTab(v: List<ViewInfo>): String? =
        v.filter { it.selected && it.top > 0.8f }.firstNotNullOfOrNull { it.words?.lowercase() }
            ?: v.filter { it.selected }.firstNotNullOfOrNull { it.words?.lowercase()?.takeIf { w -> w.length < 30 } }

    private val COUNT = Regex("^[\\d.,]+\\s*[kmb]?$|^\\d+[smhdw]$|^\\d+ (sec|min|hour|day|week)s?( ago)?$|^(like|likes|comment|comments|share|shares|reply|replies|repost|reposts|views?|follow|following|subscribe|subscribed|join|joined|more|less|send|save|remix|original audio|sponsored|ad|see translation|·)$", RegexOption.IGNORE_CASE)
    private fun isChrome(t: String) = COUNT.containsMatchIn(t.trim()) || t.length < 3

    /** The longest text between [from] and [to] (screen fractions) that isn't a count or a button. */
    private fun longest(v: List<ViewInfo>, from: Float, to: Float, min: Int = 12, skip: Set<String> = emptySet()): String? =
        v.filter { it.top >= from && it.top <= to }
            .mapNotNull { it.text ?: it.desc }
            .filter { it.length >= min && !isChrome(it) && it.lowercase() !in skip }
            .maxByOrNull { it.length }

    private val USERNAME = Regex("^[A-Za-z0-9._]{2,30}$")
    private val HANDLE = Regex("^@[A-Za-z0-9._]{1,40}$")

    /** The view whose id mentions one of [parts], nearest to [y]. */
    private fun byId(v: List<ViewInfo>, y: Float, vararg parts: String): ViewInfo? =
        v.filter { i -> i.words != null && parts.any { p -> i.id?.lowercase()?.contains(p) == true } }.minByOrNull { kotlin.math.abs(it.top - y) }

    // Instagram -----------------------------------------------------------------------------------

    private fun instagram(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            ids.anyHas("direct_", "thread_", "inbox") || tab?.startsWith("message") == true -> "messages"
            ids.anyHas("reel_viewer") -> "stories"
            ids.anyHas("clips_viewer", "clips_video", "clips_author", "clips_media") || tab == "reels" -> "reels"
            ids.anyHas("explore_grid", "action_bar_search_edit_text", "search_row") || tab?.startsWith("search") == true -> "explore"
            ids.anyHas("profile_header", "profile_tab") || tab == "profile" -> "profile"
            ids.anyHas("row_feed") || tab == "home" -> "home"
            else -> "other"
        }
        return when (section) {
            "reels" -> {
                val who = byId(v, 0.8f, "author_username", "username", "profile_name", "author")?.words
                    ?: v.filter { it.top > 0.55f }.mapNotNull { it.text }.firstOrNull { USERNAME.matches(it) && !isChrome(it) }
                val cap = byId(v, 0.85f, "caption", "comment_textview", "description")?.words
                    ?: longest(v, 0.55f, 0.98f, skip = setOfNotNull(who?.lowercase()))
                Moment(section, who, cap)
            }
            "stories" -> {
                val who = byId(v, 0.05f, "reel_viewer_title", "username", "profile_name")?.words
                    ?: v.filter { it.top < 0.15f }.mapNotNull { it.text }.firstOrNull { USERNAME.matches(it) }
                Moment(section, who)
            }
            "home" -> {
                // The post nearest the middle of the screen: its author above, its caption below.
                val author = v.filter { i -> i.words != null && i.id?.lowercase()?.let { "profile_name" in it || "username" in it } == true && i.top < 0.6f }
                    .maxByOrNull { it.top }
                val cap = author?.let { a -> v.filter { it.top > a.top && it.top < a.top + 0.6f && it.id?.lowercase()?.let { id -> "comment_textview" in id || "caption" in id } == true }.minByOrNull { it.top }?.words }
                Moment(section, author?.words, cap)
            }
            "profile" -> Moment(section, byId(v, 0.05f, "action_bar_title", "action_bar_large_title", "username")?.words
                ?: v.filter { it.top < 0.12f }.mapNotNull { it.text }.firstOrNull { USERNAME.matches(it) })
            else -> Moment(section)
        }
    }

    // YouTube -------------------------------------------------------------------------------------

    private fun youtube(v: List<ViewInfo>, s: Screen): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            ids.anyHas("reel_watch", "reel_recycler", "reel_player", "reel_channel") -> "shorts"
            ids.anyHas("search_edit_text", "search_query", "results") -> "search"
            ids.anyHas("watch_player", "player_view", "watch_while", "video_title", "slim_metadata") -> "video"
            tab == "shorts" -> "shorts"
            tab?.startsWith("subscriptions") == true -> "subscriptions"
            tab == "you" || tab == "library" -> "library"
            tab == "home" -> "home"
            else -> "other"
        }
        return when (section) {
            "shorts" -> {
                val who = v.filter { it.top > 0.5f }.mapNotNull { it.text ?: it.desc }.firstOrNull { HANDLE.matches(it) }
                    ?: byId(v, 0.85f, "channel", "owner")?.words
                val title = byId(v, 0.85f, "reel_main_title", "title", "multi_format")?.words?.takeIf { !HANDLE.matches(it) }
                    ?: longest(v, 0.55f, 0.98f, skip = setOfNotNull(who?.lowercase()))
                Moment(section, who, title)
            }
            "video" -> {
                val who = s.subscribeChannel()
                val title = byId(v, 0.35f, "video_title", "title")?.words?.takeIf { !isChrome(it) }
                    ?: longest(v, 0.2f, 0.6f, min = 8, skip = setOfNotNull(who?.lowercase()))
                Moment(section, who, title)
            }
            "search" -> Moment(section, null, v.firstOrNull { it.id?.lowercase()?.let { id -> "search_edit_text" in id || "search_query" in id } == true }?.text)
            else -> Moment(section)
        }
    }

    // Reddit --------------------------------------------------------------------------------------

    private val COMMUNITY = Regex("^(r|u)/[A-Za-z0-9_-]{2,30}$")

    private fun reddit(v: List<ViewInfo>): Moment {
        val tab = selectedTab(v)
        val names = v.filter { (it.text ?: it.desc)?.let { t -> COMMUNITY.matches(t.trim()) } == true }
        val topName = names.filter { it.top < 0.16f }.minByOrNull { it.top }
        val post = v.any { (it.text ?: it.desc)?.lowercase()?.let { t -> t.startsWith("join the conversation") || t.startsWith("add a comment") || t == "sort by" } == true }
        val section = when {
            tab?.startsWith("chat") == true -> "messages"
            tab?.startsWith("inbox") == true -> "notifications"
            post -> "post"
            topName != null -> "community"
            tab?.startsWith("answers") == true -> "answers"
            tab?.startsWith("communities") == true -> "explore"
            tab == "home" -> "home"
            else -> "other"
        }
        return when (section) {
            "post" -> {
                val who = topName ?: names.minByOrNull { it.top }
                Moment(section, who?.words?.trim(), longest(v, (who?.top ?: 0.08f), 0.6f, min = 8))
            }
            "community", "home", "other" -> {
                // The post nearest the middle: its community above its title.
                val c = names.filter { it.top < 0.6f && it.top > 0.12f }.maxByOrNull { it.top } ?: topName
                Moment(section, c?.words?.trim() ?: topName?.words?.trim(), c?.let { longest(v, it.top, it.top + 0.25f, min = 10, skip = setOf(it.words!!.lowercase())) })
            }
            else -> Moment(section)
        }
    }

    // X -------------------------------------------------------------------------------------------

    private fun x(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            ids.anyHas("dm_", "conversation", "inbox") || tab?.startsWith("messages") == true || tab?.startsWith("chat") == true -> "messages"
            ids.anyHas("immersive") -> "video"
            v.any { it.top < 0.1f && (it.text ?: it.desc) == "Post" } -> "post"
            tab?.startsWith("search") == true || tab?.startsWith("explore") == true -> "explore"
            tab?.startsWith("notifications") == true -> "notifications"
            tab?.startsWith("grok") == true -> "grok"
            tab?.startsWith("communities") == true -> "communities"
            tab?.startsWith("home") == true -> "home"
            else -> "other"
        }
        if (section in setOf("messages", "grok", "notifications")) return Moment(section)
        // The post nearest the middle (or the open post at the top): its @handle, then its text.
        val handles = v.filter { (it.text ?: "").let { t -> HANDLE.matches(t.trim()) } }
        val h = if (section == "post") handles.minByOrNull { it.top } else handles.filter { it.top < 0.62f }.maxByOrNull { it.top } ?: handles.minByOrNull { it.top }
        val text = h?.let { a ->
            v.filter { it.top >= a.top - 0.02f && it.top <= a.top + 0.3f && it.id?.lowercase()?.contains("content_text") == true }.minByOrNull { it.top }?.words
                ?: longest(v, a.top - 0.02f, a.top + 0.3f, min = 8, skip = setOf(a.text!!.lowercase()))
        }
        return Moment(section, h?.text?.trim(), text)
    }

    // Pinterest -----------------------------------------------------------------------------------

    private fun pinterest(v: List<ViewInfo>): Moment {
        val ids = ids(v)
        val tab = selectedTab(v)
        val section = when {
            ids.anyHas("conversation", "inbox_") || tab?.startsWith("inbox") == true || tab?.startsWith("messages") == true -> "messages"
            ids.anyHas("closeup", "pin_title", "pin_creator") -> "pin"
            ids.anyHas("search_bar", "search_query") || tab?.startsWith("search") == true -> "search"
            tab?.startsWith("saved") == true || tab?.startsWith("profile") == true -> "profile"
            tab?.startsWith("home") == true -> "home"
            else -> "other"
        }
        return if (section == "pin") Moment(section,
            byId(v, 0.6f, "creator", "user_name", "pinner")?.words,
            byId(v, 0.5f, "pin_title", "title")?.words ?: longest(v, 0.4f, 0.9f, min = 8))
        else Moment(section)
    }
}

/** A moment noted in an app at [t] (ms). */
data class AppMark(val pkg: String, val t: Long, val section: String, val who: String?, val item: String?)

/** A stretch of one app session spent on one moment. */
data class AppPiece(val pkg: String, val start: Long, val end: Long, val mark: AppMark?)

/**
 * The moments noted inside apps (file `inapp.tsv`, 8 days), and the phone's report of them
 * (devices.meta.inApps): counts per part, the last few moments, and a sample of each part's views.
 */
class InAppLog private constructor(private val file: File) {
    private var marks: MutableList<AppMark>? = null
    private val last = HashMap<String, AppMark>()

    private fun load(): MutableList<AppMark> = marks ?: run {
        val cutoff = System.currentTimeMillis() - KEEP_MS
        val l = runCatching { file.readLines() }.getOrDefault(emptyList()).mapNotNull(::decode).filter { it.t >= cutoff }.toMutableList()
        l.forEach { last[it.pkg] = it }
        marks = l
        l
    }

    /**
     * What [pkg] shows now. A read that finds the same part but no one (a reel still loading)
     * keeps the moment going; a caption that grows ("… more" opened) is the same moment.
     */
    @Synchronized fun note(pkg: String, t: Long, m: InApp.Moment) {
        val l = load()
        val prev = last[pkg]
        if (prev != null && prev.section == m.section) {
            if (m.who == null && m.item == null) return
            val sameWho = m.who == null || prev.who == null || prev.who.equals(m.who, ignoreCase = true)
            val sameItem = m.item == null || prev.item == null || prev.item.take(40) == m.item.take(40) || m.item.startsWith(prev.item.removeSuffix("…").take(30))
            if (sameWho && sameItem) {
                if ((prev.who == null && m.who != null) || (prev.item == null && m.item != null) || (m.item != null && (prev.item?.length ?: 0) < m.item.length && sameItem)) {
                    val i = l.indexOfLast { it === prev }
                    val next = prev.copy(who = prev.who ?: m.who, item = if ((m.item?.length ?: 0) > (prev.item?.length ?: 0)) m.item else prev.item)
                    if (i >= 0) l[i] = next
                    last[pkg] = next
                    save(l)
                }
                return
            }
        }
        val mark = AppMark(pkg, t, m.section, m.who, m.item)
        l += mark
        last[pkg] = mark
        if (l.size % 300 == 0) l.removeAll { it.t < t - KEEP_MS }
        save(l)
    }

    @Synchronized fun marks(): List<AppMark> = load().toList()

    // Report ---------------------------------------------------------------------------------------

    private class Sample(val at: Long, val ids: List<String>, val texts: List<String>)
    private val samples = HashMap<String, Sample>()

    /** Keeps what a part of an app looks like (view ids, a few texts) once every few minutes. */
    @Synchronized fun sample(pkg: String, section: String, v: List<ViewInfo>, now: Long) {
        val k = "$pkg|$section"
        if (now - (samples[k]?.at ?: 0) < 3 * 60_000) return
        val ids = v.mapNotNull { it.id }.distinct().take(40)
        val texts = if (section == "messages") emptyList() else v.filter { it.words != null }.take(18).map { i ->
            "${"%.2f".format(i.top)} ${i.id ?: "-"}${if (i.selected) " [sel]" else ""}: ${(i.words ?: "").replace('\n', ' ').take(70)}"
        }
        samples[k] = Sample(now, ids, texts)
    }

    @Synchronized fun report(now: Long): Map<String, Map<String, Any?>> {
        val day = load().filter { it.t > now - 86_400_000 }
        val pkgs = (day.map { it.pkg } + samples.keys.map { it.substringBefore('|') }).toSet()
        return pkgs.associateWith { pkg ->
            val mine = day.filter { it.pkg == pkg }
            mapOf(
                "moments24h" to mine.size,
                "withWho" to mine.count { it.who != null },
                "withItem" to mine.count { it.item != null },
                "sections" to mine.groupingBy { it.section }.eachCount(),
                "recent" to mine.takeLast(8).map { m -> "${java.time.Instant.ofEpochMilli(m.t)} ${m.section} | ${m.who ?: "-"} | ${m.item?.take(60) ?: ""}" },
                "samples" to samples.filterKeys { it.startsWith("$pkg|") }.mapKeys { it.key.substringAfter('|') }
                    .mapValues { (_, s) -> mapOf("at" to s.at, "ids" to s.ids, "texts" to s.texts) },
            )
        }
    }

    private fun save(l: List<AppMark>) {
        runCatching {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(l.joinToString("\n", transform = ::encode))
            tmp.renameTo(file)
        }
    }

    private fun clean(s: String?) = s?.replace('\t', ' ')?.replace('\n', ' ')?.take(200).orEmpty()
    private fun encode(m: AppMark) = listOf(m.pkg, m.t.toString(), m.section, clean(m.who), clean(m.item)).joinToString("\t")
    private fun decode(line: String): AppMark? {
        val p = line.split('\t')
        if (p.size < 5) return null
        return AppMark(p[0], p[1].toLongOrNull() ?: return null, p[2], p[3].ifEmpty { null }, p[4].ifEmpty { null })
    }

    companion object {
        private const val KEEP_MS = 8L * 24 * 3_600_000

        @Volatile private var instance: InAppLog? = null
        fun get(context: android.content.Context): InAppLog = instance ?: synchronized(this) {
            instance ?: InAppLog(File(context.filesDir, "inapp.tsv")).also { instance = it }
        }

        /**
         * One app session cut where the moments change: each piece carries the moment shown then.
         * A moment from before the session counts only if it was noted just before it began
         * (the screen that opened the app). Pieces under a second join the one before.
         */
        fun pieces(pkg: String, start: Long, end: Long, marks: List<AppMark>): List<AppPiece> {
            val mine = marks.filter { it.pkg == pkg && it.t < end }.sortedBy { it.t }
            if (mine.isEmpty()) return listOf(AppPiece(pkg, start, end, null))
            var cur: AppMark? = mine.lastOrNull { it.t <= start }?.takeIf { start - it.t < 3_000 }
            var at = start
            val out = ArrayList<AppPiece>()
            for (m in mine) {
                if (m.t <= start) continue
                if (m.t - at >= 1_000) { out += AppPiece(pkg, at, m.t, cur); at = m.t }
                else if (out.isEmpty()) { /* the opening moment replaces nothing */ }
                cur = m
            }
            if (end > at) out += AppPiece(pkg, at, end, cur)
            // Neighbours with the same moment are one piece.
            val joined = ArrayList<AppPiece>()
            for (p in out) {
                val l = joined.lastOrNull()
                if (l != null && l.end == p.start && same(l.mark, p.mark)) joined[joined.size - 1] = l.copy(end = p.end) else joined += p
            }
            return joined
        }

        private fun same(a: AppMark?, b: AppMark?) = a?.section == b?.section && a?.who == b?.who && a?.item == b?.item
    }
}
