package com.igobyharshy.gatekeeper.engine

import com.igobyharshy.gatekeeper.cloud.AppSession
import java.io.File

/**
 * Sites in phone browsers (Build 29). Android lets no app read another browser's history, so
 * Gatekeeper notes the page a browser shows while you use it, from its address bar (the same
 * thing the blocking rules read), and the time comes from the browser's own sessions. So YouTube
 * watched in Firefox counts as youtube.com, like the extension does on a computer.
 */

/** From [t] on, browser [pkg] showed this page (until its next mark). No [domain] and no [title] = nothing to count. */
data class PageMark(val pkg: String, val t: Long, val domain: String?, val url: String?, val title: String?, val channel: String? = null)

/** Time on one page, inside the browser's time in front. */
data class WebVisit(val pkg: String, val start: Long, val end: Long, val domain: String?, val url: String?, val title: String?, val channel: String? = null)

object Pages {
    /** Browsers whose address bar isn't found by the generic ids, or that aren't in the catalog. */
    val extraBrowsers = setOf(
        "app.vanadium.browser", "org.mozilla.fenix", "org.mozilla.firefox_beta", "org.mozilla.focus", "org.mozilla.klar",
        "io.github.forkmaintainers.iceraven", "us.spotco.fennec_dos", "org.ironfoxoss.ironfox", "com.kiwibrowser.browser",
        "org.cromite.cromite", "com.chrome.beta", "com.chrome.dev", "org.bromite.bromite", "com.opera.mini.native",
    )

    private val notPages = Regex("^(about|chrome|edge|brave|vivaldi|opera|view-source|file|content|data|javascript|moz-extension|chrome-extension|intent|blob):", RegexOption.IGNORE_CASE)
    private val address = Regex("^(?:([a-z][a-z0-9+.-]*)://)?([^/?#:@\\s]+)(?::\\d+)?([/?#]\\S*)?$", RegexOption.IGNORE_CASE)
    private val host = Regex("^[a-z0-9-]+(\\.[a-z0-9-]+)*\\.[a-z][a-z0-9-]{1,}$")

    /**
     * The site in an address bar's text, or null when it isn't an address (a search being typed,
     * a new tab, an internal page). Domains drop "www.", "m." and "mobile.", so m.youtube.com on
     * the phone is the same site as youtube.com on the computer. The address is kept only when it
     * has more than the site (some browsers show just the site).
     */
    fun parse(text: String?): Pair<String, String?>? {
        val t = clean(text.orEmpty())
        if (t.isEmpty() || t.length > 4000 || t.any { it.isWhitespace() } || notPages.containsMatchIn(t)) return null
        val m = address.matchEntire(t) ?: return null
        val scheme = m.groupValues[1].lowercase()
        if (scheme.isNotEmpty() && scheme != "http" && scheme != "https") return null
        val h = m.groupValues[2].lowercase().trimEnd('.')
        if (!host.matches(h)) return null
        val domain = h.replace(Regex("^(www|m|mobile)\\."), "")
        val rest = m.groupValues[3]
        val url = if (rest.isEmpty() || rest == "/") null else (if (scheme.isEmpty()) "https://$t" else t)
        return domain to url
    }

    // Direction marks, zero-width spaces and the like: browsers wrap addresses in them so they
    // read left to right; they aren't part of the address.
    private val invisible = Regex("[\\p{Cf}\\u200B-\\u200F\\u2028-\\u202F\\u2060-\\u206F\\uFEFF]")
    private val ellipsis = Regex("(…|\\.\\.\\.)$")

    /** The text without invisible marks, outer spaces or a trailing ellipsis. */
    fun clean(text: String): String = invisible.replace(text, "").trim().replace(ellipsis, "").trim()

    private val token = Regex("(?:https?://)?(?:[a-z0-9-]+\\.)+[a-z][a-z0-9-]+(?::\\d+)?(?:[/?#][^\\s,]*)?", RegexOption.IGNORE_CASE)

    /** An address somewhere inside a longer text, or null. */
    fun find(text: String): String? = token.findAll(clean(text)).map { it.value.trimEnd('.', ')') }.firstOrNull { parse(it) != null }

    /** The shape of a text with its letters and digits hidden: "aaaaaaa.aaa", "<U+2068>". For the phone's report. */
    fun shape(text: String): String = text.take(60).map { c ->
        when {
            c.isLetter() && c.code < 128 -> "a"
            c.isDigit() -> "9"
            c == ' ' -> "_"
            c.code in 33..126 -> c.toString()
            c.isLetter() -> "A"
            else -> "<U+%04X>".format(c.code)
        }
    }.joinToString("")

    /**
     * The site a page title names, when the address can't be read: "… - YouTube" is YouTube,
     * "r/…" or "… : r/…" is Reddit, "… / X" is X, and so on. Only well-known sites.
     */
    fun siteOfTitle(title: String?): String? {
        val t = clean(title ?: return null)
        val l = t.lowercase()
        return when {
            l == "youtube" || l.endsWith(" - youtube") || l.endsWith(" - youtube music") -> if ("youtube music" in l) "music.youtube.com" else "youtube.com"
            l == "reddit" || l.startsWith("reddit -") || Regex("(^|[\\s:])r/[a-z0-9_]+", RegexOption.IGNORE_CASE).containsMatchIn(t) && ("reddit" in l || ": r/" in l || l.startsWith("r/")) -> "reddit.com"
            l.endsWith(" / x") || l == "x" || l.endsWith(" on x") || l.endsWith(" / twitter") -> "x.com"
            l.endsWith("• instagram photos and videos") || l == "instagram" || l.endsWith("| instagram") || l.endsWith("on instagram") -> "instagram.com"
            l.endsWith("| facebook") || l == "facebook" -> "facebook.com"
            l.endsWith("| tiktok") || l == "tiktok" -> "tiktok.com"
            l.endsWith(" - twitch") || l == "twitch" -> "twitch.tv"
            l.endsWith("| linkedin") || l == "linkedin" -> "linkedin.com"
            else -> null
        }
    }

    /**
     * Visits from marks and the browsers' sessions: each page lasts from its mark to the browser's
     * next mark, and counts only while that browser was in front (screen on, unlocked).
     * A piece known only by its title next to one with the same title and a site is that site
     * (the toolbar hides while a video plays). Touching pieces of the same page are joined first,
     * then pieces under two seconds are dropped.
     */
    fun visits(marks: List<PageMark>, sessions: List<AppSession>): List<WebVisit> {
        val byPkg = marks.groupBy { it.pkg }.mapValues { (_, l) -> l.sortedBy { it.t } }
        val raw = ArrayList<WebVisit>()
        for (s in sessions.sortedBy { it.start }) {
            val ms = byPkg[s.pkg] ?: continue
            for ((i, m) in ms.withIndex()) {
                val end = ms.getOrNull(i + 1)?.t ?: Long.MAX_VALUE
                val a = maxOf(m.t, s.start)
                val b = minOf(end, s.end)
                if ((m.domain == null && m.title == null) || b <= a) continue
                raw += WebVisit(m.pkg, a, b, m.domain, m.url, m.title, m.channel)
            }
        }
        // Title-only pieces take the site of a neighbour with the same title.
        for (i in raw.indices) {
            val v = raw[i]
            if (v.domain != null || v.title == null) continue
            val n = listOfNotNull(raw.getOrNull(i - 1), raw.getOrNull(i + 1))
                .firstOrNull { it.pkg == v.pkg && it.domain != null && it.title == v.title && (it.end - v.start in -3000..3000 || v.end - it.start in -3000..3000) }
            if (n != null) raw[i] = v.copy(domain = n.domain, url = v.url ?: n.url, channel = v.channel ?: n.channel)
        }
        val out = ArrayList<WebVisit>()
        for (v in raw) {
            val last = out.lastOrNull()
            if (last != null && last.pkg == v.pkg && last.domain == v.domain && (last.title == v.title || last.title == null || v.title == null) &&
                (last.url == v.url || last.url == null || v.url == null) && v.start - last.end < 3000) {
                out[out.size - 1] = last.copy(end = maxOf(last.end, v.end), title = last.title ?: v.title, url = last.url ?: v.url, channel = last.channel ?: v.channel)
            } else out += v
        }
        return out.filter { it.end - it.start >= MIN_MS }
    }

    private const val MIN_MS = 2_000L
}

/**
 * The marks, kept in a small file for a week (sessions are recounted for up to a week).
 * Written by the accessibility service, read by the sync.
 */
class PageLog private constructor(private val file: File) {
    private var marks: MutableList<PageMark>? = null
    private val last = HashMap<String, PageMark>()

    private fun load(): MutableList<PageMark> = marks ?: run {
        val cutoff = System.currentTimeMillis() - KEEP_MS
        val l = runCatching { file.readLines() }.getOrDefault(emptyList()).mapNotNull(::decode).filter { it.t >= cutoff }.toMutableList()
        l.forEach { last[it.pkg] = it }
        marks = l
        l
    }

    /**
     * What [pkg] shows now. Writes only when the page changes, or when its title or channel first
     * arrives (pages load after their address shows). A new title on the same address (Firefox
     * shows only the site, so every page of a site has the same address) is a new page.
     */
    @Synchronized fun note(pkg: String, t: Long, domain: String?, url: String?, title: String?, channel: String? = null) {
        val l = load()
        val prev = last[pkg]
        // The same page: same site, an address that agrees (some reads show only the site), a title that agrees.
        if (prev != null && prev.domain == domain && (prev.url == url || url == null || prev.url == null) && (title == null || prev.title == null || prev.title == title)) {
            if ((domain != null || prev.title != null) && ((prev.title == null && title != null) || (prev.channel == null && channel != null) || (prev.url == null && url != null))) {
                val i = l.indexOfLast { it === prev }
                val next = prev.copy(title = prev.title ?: title, channel = prev.channel ?: channel, url = prev.url ?: url)
                if (i >= 0) l[i] = next
                last[pkg] = next
                save(l)
            }
            return
        }
        val m = PageMark(pkg, t, domain, url, title, channel?.takeIf { domain != null })
        l += m
        last[pkg] = m
        // Drop a week-old start now and then.
        if (l.size % 200 == 0) l.removeAll { it.t < t - KEEP_MS }
        save(l)
    }

    @Synchronized fun marks(): List<PageMark> = load().toList()

    // What the dashboard's checks see: per browser, how its address bar was last found ("id",
    // "scan" or "none"), when, and (when none) which views it has. No page text.
    private class Diag(var at: Long, var how: String, var ids: List<String>?, var idsAt: Long, var unparsed: String? = null, var titles: Int = 0)
    private val diags = HashMap<String, Diag>()

    @Synchronized fun seen(pkg: String, t: Long, how: String, ids: List<String>?, unparsed: String? = null, titleSeen: Boolean = false) {
        val d = diags.getOrPut(pkg) { Diag(t, how, null, 0) }
        d.at = t; d.how = how
        if (ids != null) { d.ids = ids; d.idsAt = t }
        if (unparsed != null) d.unparsed = unparsed
        if (titleSeen) d.titles++
    }

    @Synchronized fun wantsIds(pkg: String, t: Long): Boolean = t - (diags[pkg]?.idsAt ?: 0) > 60_000

    /** For the phone's report: browsers seen, how, and pages noted in the last day. */
    @Synchronized fun report(now: Long): Map<String, Map<String, Any?>> {
        val day = load().filter { it.t > now - 86_400_000 }
        return diags.mapValues { (pkg, d) ->
            val mine = day.filter { it.pkg == pkg && it.domain != null }
            mapOf(
                "at" to d.at, "how" to d.how, "ids" to d.ids, "unparsed" to d.unparsed, "titlesSeen" to d.titles,
                "pages24h" to mine.size, "lastPageAt" to mine.lastOrNull()?.t,
                "withPath" to mine.count { it.url != null }, "withTitle" to mine.count { it.title != null },
                // The last few pages noted, to check against the dashboard (the owner's own data).
                "recent" to day.filter { it.pkg == pkg }.takeLast(6).map { m ->
                    "${java.time.Instant.ofEpochMilli(m.t)} ${m.domain ?: "-"} ${m.url?.take(80) ?: ""} | ${m.title?.take(60) ?: ""}"
                },
            )
        }
    }

    /** The page [pkg] showed last. */
    @Synchronized fun last(pkg: String): PageMark? { load(); return last[pkg] }

    private fun save(l: List<PageMark>) {
        runCatching {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(l.joinToString("\n", transform = ::encode))
            tmp.renameTo(file)
        }
    }

    private fun clean(s: String?) = s?.replace('\t', ' ')?.replace('\n', ' ')?.take(500).orEmpty()
    private fun encode(m: PageMark) = listOf(m.pkg, m.t.toString(), clean(m.domain), clean(m.url), clean(m.title), clean(m.channel)).joinToString("\t")
    private fun decode(line: String): PageMark? {
        val p = line.split('\t')
        if (p.size < 5) return null
        val t = p[1].toLongOrNull() ?: return null
        return PageMark(p[0], t, p[2].ifEmpty { null }, p[3].ifEmpty { null }, p[4].ifEmpty { null }, p.getOrNull(5)?.ifEmpty { null })
    }

    companion object {
        private const val KEEP_MS = 8L * 24 * 3600_000
        @Volatile private var instance: PageLog? = null
        fun get(context: android.content.Context): PageLog = instance ?: synchronized(this) {
            instance ?: PageLog(File(context.applicationContext.filesDir, "pages.tsv")).also { instance = it }
        }
    }
}
