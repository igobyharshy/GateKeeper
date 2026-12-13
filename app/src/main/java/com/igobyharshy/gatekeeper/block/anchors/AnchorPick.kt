package com.igobyharshy.gatekeeper.block.anchors

import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.SiteRule
import java.time.Instant
import java.time.ZoneId

/** What the choice depends on. Same as PickContext in shared/anchors.ts. */
data class PickContext(
    val now: Long,
    /** The feeling tapped on this block screen. */
    val feeling: String? = null,
    val journal: List<JournalEntry> = emptyList(),
    /** Only these kinds (the cooldown: Kind.STAY). */
    val kinds: List<String>? = null,
    /** Links and apps that can't be used right now (blocked, or the app is gone). */
    val blocked: (Anchor) -> Boolean = { false },
    /** The entry of the block screen being shown, so it isn't read as the previous one. */
    val currentId: String? = null,
    val zone: ZoneId = ZoneId.systemDefault(),
)

data class Helped(val shown: Int, val helped: Int)

/** Per anchor: how often it was on screen when a block screen closed, and how often no block followed for 10 minutes. */
fun helpedStats(journal: List<JournalEntry>, now: Long): Map<String, Helped> {
    val out = HashMap<String, Helped>()
    val sorted = journal.sortedBy { it.at }
    sorted.forEachIndexed { i, e ->
        val id = e.anchor ?: return@forEachIndexed
        val next = sorted.getOrNull(i + 1)
        val gap = (next?.at ?: now) - (e.closedAt ?: e.at)
        if (next == null && gap < HELP_MS) return@forEachIndexed // too soon to tell
        val s = out[id] ?: Helped(0, 0)
        out[id] = Helped(s.shown + 1, s.helped + if (gap >= HELP_MS) 1 else 0)
    }
    return out
}

/**
 * The anchors to show, best first (shape.md §6): on, usable, not blocked, right time of day; a
 * tapped feeling brings its anchors first and drops anchors only for other feelings; the same anchor
 * stays first within one episode (unless a tapped feeling brings a better fit); otherwise more
 * specific first, then the higher "helped" rate, then the one shown longest ago, and not the previous
 * episode's anchor first again.
 */
fun pickOrder(plan: AnchorPlan, c: PickContext): List<Anchor> {
    val tod = timeOfDay(Instant.ofEpochMilli(c.now).atZone(c.zone).hour)
    val list = plan.anchors.filter { a ->
        a.on && usable(a) && (c.kinds == null || a.kind in c.kinds) && !c.blocked(a) &&
            (a.times.isNullOrEmpty() || tod in a.times) &&
            (c.feeling == null || a.feelings.isNullOrEmpty() || c.feeling in a.feelings)
    }
    if (list.isEmpty()) return emptyList()
    val past = c.journal.filter { it.id != c.currentId && it.at <= c.now }
    val stats = helpedStats(past, c.now)
    val lastShown = HashMap<String, Long>()
    for (e in past) { val id = e.anchor ?: continue; if ((lastShown[id] ?: -1L) < e.at) lastShown[id] = e.at }
    fun spec(a: Anchor) = (if (c.feeling != null && a.feelings?.contains(c.feeling) == true) 2 else 0) + (if (a.times.isNullOrEmpty()) 0 else 1)
    fun rate(a: Anchor): Double = stats[a.id].let { ((it?.helped ?: 0) + 1).toDouble() / ((it?.shown ?: 0) + 2) }
    val order = plan.anchors.withIndex().associate { it.value.id to it.index }
    val sorted = list.sortedWith(
        compareByDescending<Anchor> { spec(it) }.thenByDescending { rate(it) }.thenBy { lastShown[it.id] ?: -1L }.thenBy { order[it.id] ?: 0 },
    )
    val prev = past.maxByOrNull { it.at } ?: return sorted
    val prevAnchor = prev.anchor?.let { id -> sorted.firstOrNull { it.id == id } } ?: return sorted
    if (c.now - (prev.closedAt ?: prev.at) < EPISODE_MS) {
        return if (spec(prevAnchor) >= spec(sorted[0])) listOf(prevAnchor) + sorted.filter { it !== prevAnchor } else sorted
    }
    if (sorted[0] === prevAnchor && sorted.size > 1) return listOf(sorted[1], sorted[0]) + sorted.drop(2)
    return sorted
}

/** "Chose something else": I'll do this, Open, or a minute or more of breathing. */
fun chose(e: JournalEntry) = e.acted == "did" || e.acted == "opened" || (e.breathedS ?: 0) >= BREATHE_COUNTS_S

// Links are never a bypass ---------------------------------------------------------------------------

private const val YOUTUBE = "com.google.android.youtube"
private val REDDIT = Regex("^(?:[a-z]+\\.)?reddit\\.com/(r|u|user)/([\\w-]+)")

/**
 * The profile on this phone that blocks this link or app, or null. The same matching as the
 * blocker (RuleEngine), with the schedule ignored, so "blocked at some times" counts; profiles that
 * are paused, off or meant for other devices don't (sync pauses those). A YouTube link also checks
 * the YouTube app. [linkApp]: the app this phone opens the link in, when known (allow-only profiles).
 */
fun blockedBy(a: Anchor, profiles: List<Profile>, now: Long, linkApp: String? = null): String? {
    val live = profiles.filter { !it.isPaused(now) }
    when (a.kind) {
        Kind.LINK -> {
            val info = linkInfo(a.url ?: "") ?: return null
            val url = info.url.lowercase()
            val yt = info.kind != "website"
            for (p in live) {
                if (p.mode == Mode.ALLOW_ONLY) {
                    val allowed = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }
                    if (linkApp != null && linkApp !in allowed) return p.name
                    continue
                }
                for (item in p.items) {
                    val hit = when (item) {
                        is Item.Websites -> item.entries.any { siteEntryMatches(it, url) }
                        is Item.Sites -> item.rules.any { siteRuleMatches(it, url) }
                        is Item.Keywords -> item.targets.browsersOn && item.words.any { w -> keywordInUrl(w, url) }
                        is Item.Channels -> info.handle != null && (info.handle in item.names || info.handle.removePrefix("@") in item.names)
                        is Item.Apps -> (yt && item.packages.any { it == YOUTUBE || it in Catalog.youtubeBuilds }) || (linkApp != null && linkApp in item.packages)
                        is Item.Sections -> info.kind == "youtube-short" && item.sections.any { it.sectionId == "yt_shorts" }
                        is Item.Communities -> REDDIT.find(bare(url))?.let { m -> ((if (m.groupValues[1] == "r") "r/" else "u/") + m.groupValues[2]) in item.names } == true
                    }
                    if (hit) return p.name
                }
            }
        }
        Kind.APP -> {
            val pkg = a.pkg ?: return null
            for (p in live) {
                val apps = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }
                val blocked = if (p.mode == Mode.ALLOW_ONLY) pkg !in apps else pkg in apps
                if (blocked) return p.name
            }
        }
    }
    return null
}

private fun bare(u: String) = u.trim().lowercase().removePrefix("https://").removePrefix("http://").removePrefix("www.").removePrefix("m.")

/** RuleEngine.matchesSite: a website entry ("*", a domain, or a domain with a path). */
internal fun siteEntryMatches(entry: String, url: String): Boolean {
    val e = entry.trim().lowercase().removePrefix("https://").removePrefix("http://").removePrefix("www.").trimEnd('/')
    if (e.isEmpty()) return false
    if (e == "*") return url.isNotBlank()
    val b = url.removePrefix("https://").removePrefix("http://").removePrefix("www.")
    val host = b.substringBefore('/').substringBefore('?')
    return if ('/' in e) b.startsWith(e) else host == e || host.endsWith(".$e")
}

/** RuleEngine.siteMatches: a site rule from the account. */
internal fun siteRuleMatches(r: SiteRule, rawUrl: String): Boolean {
    val url = bare(rawUrl)
    val v = r.value.trim().lowercase()
    if (v.isEmpty()) return false
    if (r.op == "regex") return runCatching { Regex(r.value, RegexOption.IGNORE_CASE).containsMatchIn(rawUrl) }.getOrDefault(false)
    return if (r.field == "domain") {
        val host = url.substringBefore('/').substringBefore('?').substringBefore('#')
        val want = bare(v).trimEnd('/')
        when (r.op) {
            "equals" -> host == want || host.endsWith(".$want")
            "contains" -> want in host
            "prefix" -> host.startsWith(want)
            "suffix" -> host.endsWith(want)
            else -> false
        }
    } else {
        val want = bare(v)
        val u = url.trimEnd('/')
        when (r.op) {
            "equals" -> u == want.trimEnd('/')
            "contains" -> want in url || v in rawUrl.lowercase()
            "prefix" -> url.startsWith(want)
            "suffix" -> u.endsWith(want.trimEnd('/'))
            else -> false
        }
    }
}

/** A keyword in the address, the way the blocker reads it in a browser ("daily drama" as daily+drama or daily-drama). */
private fun keywordInUrl(word: String, url: String): Boolean {
    val w = word.trim().lowercase()
    if (w.isEmpty()) return false
    return w.replace(' ', '+') in url || w.replace(' ', '-') in url
}
