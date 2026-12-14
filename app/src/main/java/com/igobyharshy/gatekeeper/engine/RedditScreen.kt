package com.igobyharshy.gatekeeper.engine

/**
 * Which Reddit screen is in front, read from what the accessibility service sees (Build 45).
 *
 * Blocking a subreddit acts only on [Kind.COMMUNITY] (its page) and [Kind.POST] (a post opened from
 * it). A feed, a search and anything not recognised never block, so a Reddit update that renames
 * its views turns blocking off instead of blocking the wrong screen. The rules, what they rely on
 * and how they can break: docs/reddit-subreddit-blocking.md.
 */
object RedditScreen {
    enum class Kind { COMMUNITY, POST, SEARCH, FEED, UNKNOWN }

    /** [community] is "r/name" lower-cased; [why] says which rule decided (for the log). */
    data class Context(val kind: Kind, val community: String? = null, val why: String) {
        val blockable: Boolean get() = (kind == Kind.COMMUNITY || kind == Kind.POST) && community != null
        override fun toString() = "$kind ${community ?: "-"} ($why)"
    }

    const val OFFICIAL = "com.reddit.frontpage"

    private val NAME = Regex("^/?r/([A-Za-z0-9_]{2,30})$", RegexOption.IGNORE_CASE)
    /** The community page's header: "r/AskReddit has 45.2M members." (its content description). */
    private val HEADER = Regex("^r/([A-Za-z0-9_]{2,30}) has [\\d.,]+\\s*[KMB]?\\s+members?", RegexOption.IGNORE_CASE)
    /** A post's detail screen (or its comments sheet over a video). */
    private val POST_MARKS = setOf("comment_lazy_column", "add_comment_button", "modern_add_comment_button", "reply_text_view", "fbp_comment_sort_bar")
    /** Where the post's community is written on its detail screen. */
    private val NAMEPLATE = setOf("creditBar_primary_nameplate", "nameplate_text", "post_subreddit_name", "subreddit_name")
    /** Typing a search: suggestions and results only list names. */
    private val SEARCH_PREFIXES = listOf("search_suggestion", "search_result", "typeahead")
    private val FEED_MARKS = setOf("feed_lazy_column", "post_unit", "home_tab_bar", "bottom_nav")

    fun read(pkg: String, v: List<ViewInfo>): Context {
        if (v.isEmpty()) return Context(Kind.UNKNOWN, why = "nothing on screen")
        return if (pkg == OFFICIAL) official(v) else other(v)
    }

    private fun official(v: List<ViewInfo>): Context {
        val ids = v.mapNotNullTo(HashSet()) { it.id }
        // 1. A post's own screen: comments, the comment box or "Join the conversation".
        val post = ids.any { it in POST_MARKS } || v.any { it.words?.trim()?.startsWith("Join the conversation", true) == true }
        if (post) return Context(Kind.POST, postCommunity(v), "post screen")
        // 2. Searching (Reddit's or a community's own search): names in suggestions don't count.
        val searching = ids.any { id -> SEARCH_PREFIXES.any { id.startsWith(it) } } ||
            v.any { it.words?.trim()?.startsWith("Searching in", true) == true }
        if (searching) return Context(Kind.SEARCH, why = "search suggestions or results")
        // 3. A community's page: its header says how many members it has.
        v.firstNotNullOfOrNull { i -> i.words?.trim()?.let { HEADER.find(it) } }?.let { m ->
            return Context(Kind.COMMUNITY, "r/" + m.groupValues[1].lowercase(), "community header")
        }
        if (v.any { it.cls?.contains("EditText") == true && it.top < 0.2f }) return Context(Kind.SEARCH, why = "search box")
        if (ids.any { it in FEED_MARKS }) return Context(Kind.FEED, why = "feed")
        return Context(Kind.UNKNOWN, why = "no known views")
    }

    /**
     * The community a post belongs to: its nameplate, else the nearest "r/name" above its title,
     * else the one in the top bar. None found: no block (a user's own post, a changed layout).
     */
    private fun postCommunity(v: List<ViewInfo>): String? {
        fun name(i: ViewInfo) = i.words?.trim()?.let { NAME.find(it) }?.let { "r/" + it.groupValues[1].lowercase() }
        v.filter { it.id in NAMEPLATE }.firstNotNullOfOrNull(::name)?.let { return it }
        val title = v.firstOrNull { it.id == "post_title" }
        if (title != null) v.filter { it.top <= title.top && it.top >= title.top - 0.25f }.mapNotNull { i -> name(i)?.let { i.top to it } }
            .maxByOrNull { it.first }?.let { return it.second }
        return v.filter { it.top < 0.12f }.firstNotNullOfOrNull(::name)
    }

    /**
     * Other Reddit apps (Infinity, Sync, RedReader…), whose views aren't known: only a lone "r/name"
     * at the very top (the toolbar's title on a community or a post from it), and only when every
     * "r/name" on screen is that one. A feed shows several communities, so it never blocks.
     */
    private fun other(v: List<ViewInfo>): Context {
        if (v.any { it.cls?.contains("EditText") == true && it.top < 0.2f }) return Context(Kind.SEARCH, why = "search box")
        val names = v.mapNotNull { i -> i.words?.trim()?.let { NAME.find(it) }?.let { i.top to "r/" + it.groupValues[1].lowercase() } }
        if (names.isEmpty()) return Context(Kind.UNKNOWN, why = "no community named")
        val distinct = names.map { it.second }.toSet()
        val top = names.minByOrNull { it.first }!!
        if (distinct.size == 1 && top.first < 0.1f) return Context(Kind.COMMUNITY, top.second, "toolbar title")
        return Context(if (distinct.size > 1) Kind.FEED else Kind.UNKNOWN, why = "${distinct.size} communities on screen")
    }

    // What the detector last thought, for tuning (Logcat tag GkReddit, and the phone's report). ---

    private val trail = ArrayDeque<String>()
    private var last: String? = null

    /** Notes [c] when it differs from the last screen; returns true when it did. */
    @Synchronized fun note(pkg: String, c: Context, now: Long = System.currentTimeMillis()): Boolean {
        val line = "$pkg $c"
        if (line == last) return false
        last = line
        trail.addLast("${java.time.Instant.ofEpochMilli(now)} $line")
        while (trail.size > 20) trail.removeFirst()
        runCatching { android.util.Log.d("GkReddit", line) }
        return true
    }

    @Synchronized fun trail(): List<String> = trail.toList()
}
