package com.igobyharshy.gatekeeper.cloud

import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SectionRule

/**
 * What a sync does to a phone whose Strict Mode is locked: it takes anything that adds blocking and
 * nothing that takes blocking away. No Android in here, so the whole table is unit tested.
 *
 * "Stricter" is read off how the rule engine and the condition evaluator behave:
 *  - Rules (apps, words, sites, channels, communities, sections) only ever block more when there are
 *    more of them, so the held profile keeps every one it had and gains every new one.
 *  - A condition narrows when a profile blocks, and all of them must hold. So *no* condition of a kind
 *    is the strictest (always), a bigger allowance or open count blocks later, hours and days block
 *    exactly where they say, and Wi-Fi blocks only on its networks.
 *  - Allow-only turns it round: its apps are the ones that are NOT blocked, so a longer list is looser.
 */
object LockedMerge {
    const val HIDE_ID = "hide-distractions"
    /** Quick blocks' profiles: "quick:<end ms>:<kind>:<app or site>" (see ProfileSync.quickProfiles). */
    const val QUICK_PREFIX = "quick:"

    /** A quick block whose end has passed: dropped by any sync, locked or not. */
    fun quickEnded(id: String, now: Long): Boolean =
        id.startsWith(QUICK_PREFIX) && (id.removePrefix(QUICK_PREFIX).substringBefore(':').toLongOrNull() ?: 0L) <= now

    /** The state after a sync read [sets] (the account's profiles), [hide] (Hide distractions) and [adult]. */
    fun applyPull(st: AppState, sets: List<Profile>, hide: Profile?, adult: Boolean, now: Long = System.currentTimeMillis()): AppState {
        val incoming = sets + listOfNotNull(hide)
        // Locked: only more blocking. Unlocked, or unlocked for a while: the account as it is.
        val locked = st.strict.isLocked(now)
        val profiles = if (locked) keepWhileLocked(st.profiles.filterNot { quickEnded(it.id, now) }, incoming, now) else incoming
        return st.copy(profiles = profiles, adult = adult || (locked && st.adult))
    }

    fun keepWhileLocked(old: List<Profile>, incoming: List<Profile>, now: Long = System.currentTimeMillis()): List<Profile> {
        val oldById = old.associateBy { it.id }
        val incomingIds = incoming.mapTo(HashSet()) { it.id }
        val merged = incoming.map { p -> oldById[p.id]?.let { o -> tighten(o, p, now) } ?: p }
        // Gone from the account (Hide distractions included): keeps blocking here while it was blocking.
        val kept = old.filter { it.id !in incomingIds && !it.isPaused(now) }
        return merged + kept
    }

    /** [o] is what this phone enforces now, [p] what the account says: the one that blocks at least as much as both. */
    private fun tighten(o: Profile, p: Profile, now: Long): Profile {
        // It wasn't blocking here, so there is nothing to protect: the account's version, as it is.
        if (o.isPaused(now)) return p
        // Allow-only and blocking mean different things for the same apps; a switch waits for the unlock.
        if (o.mode != p.mode) return o.copy(name = p.name, updatedAt = p.updatedAt)
        return p.copy(
            items = if (o.mode == Mode.ALLOW_ONLY) allowList(o, p) else mergeItems(o.items, p.items),
            conditions = mergeConditions(o.conditions, p.conditions),
            // Turned off, paused or moved to other devices elsewhere: still on here.
            pausedUntil = null,
        )
    }

    // Rules ------------------------------------------------------------------------------------------

    private fun mergeItems(old: List<Item>, incoming: List<Item>): List<Item> {
        val classes = (incoming + old).map { it::class }.distinct()
        return classes.map { c ->
            val a = incoming.filter { it::class == c }
            val b = old.filter { it::class == c }
            (a + b).reduce(::mergeItem)
        }
    }

    // Exhaustive on purpose: a new kind of rule won't compile until it says how it is merged.
    private fun mergeItem(a: Item, b: Item): Item = when (a) {
        is Item.Keywords -> { b as Item.Keywords; a.copy(words = (a.words + b.words).distinct(), targets = stricter(a.targets, b.targets)) }
        is Item.Apps -> { b as Item.Apps; a.copy(packages = (a.packages + b.packages).distinct()) }
        is Item.Websites -> { b as Item.Websites; a.copy(entries = (a.entries + b.entries).distinct()) }
        is Item.Sections -> { b as Item.Sections; a.copy(sections = mergeSections(a.sections, b.sections)) }
        is Item.Sites -> { b as Item.Sites; a.copy(rules = (a.rules + b.rules).distinct()) }
        is Item.Channels -> { b as Item.Channels; a.copy(names = (a.names + b.names).distinct()) }
        is Item.Communities -> { b as Item.Communities; a.copy(names = (a.names + b.names).distinct()) }
    }

    /** Where keywords count: more places is stricter, so a place switched off elsewhere stays on. */
    private fun stricter(a: KeywordTargets, b: KeywordTargets) = KeywordTargets(
        browsersOn = a.browsersOn || b.browsersOn,
        disabledBrowsers = a.disabledBrowsers intersect b.disabledBrowsers,
        socialOn = a.socialOn || b.socialOn,
        disabledSocial = a.disabledSocial intersect b.disabledSocial,
        customApps = a.customApps + b.customApps,
        disabledCustomApps = a.disabledCustomApps intersect b.disabledCustomApps,
    )

    /** A section keeps its block screen: a softer redirect from the account waits for the unlock, a block screen is taken. */
    private fun mergeSections(incoming: List<SectionRule>, old: List<SectionRule>): List<SectionRule> {
        val oldById = old.associateBy { it.sectionId }
        val merged = incoming.map { n ->
            val o = oldById[n.sectionId]
            if (o == null || n.redirect == o.redirect || n.redirect == Redirect.BLOCK_SCREEN) n else o
        }
        return merged + old.filter { o -> incoming.none { it.sectionId == o.sectionId } }
    }

    /** Allow-only: only the apps both lists allow stay allowed (a longer list from the account is looser). */
    private fun allowList(o: Profile, p: Profile): List<Item> {
        val had = o.items.filterIsInstance<Item.Apps>().flatMap { it.packages }.toSet()
        val now = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }.filter { it in had }.distinct()
        // Other kinds of rule do nothing in allow-only mode; the account's are kept as they are.
        return p.items.filterNot { it is Item.Apps } + listOfNotNull(now.takeIf { it.isNotEmpty() }?.let { Item.Apps(it) })
    }

    // When a profile blocks ---------------------------------------------------------------------------

    private fun mergeConditions(old: List<Condition>, incoming: List<Condition>): List<Condition> {
        // More than one of a kind is not something sync makes; if it ever shows up, hold what we had.
        if (listOf(old, incoming).any { l -> l.groupBy { it::class }.any { it.value.size > 1 } }) return old
        // No condition of a kind means "always": the strictest. So a kind missing on either side is dropped.
        val ot = old.filterIsInstance<Condition.Time>().firstOrNull(); val pt = incoming.filterIsInstance<Condition.Time>().firstOrNull()
        val ou = old.filterIsInstance<Condition.UsageLimit>().firstOrNull(); val pu = incoming.filterIsInstance<Condition.UsageLimit>().firstOrNull()
        val ol = old.filterIsInstance<Condition.LaunchCount>().firstOrNull(); val pl = incoming.filterIsInstance<Condition.LaunchCount>().firstOrNull()
        val ow = old.filterIsInstance<Condition.Wifi>().firstOrNull(); val pw = incoming.filterIsInstance<Condition.Wifi>().firstOrNull()
        val os = old.filterIsInstance<Condition.Scrolled>().firstOrNull(); val ps = incoming.filterIsInstance<Condition.Scrolled>().firstOrNull()
        return listOfNotNull(
            if (ot != null && pt != null) Condition.Time((pt.ranges + ot.ranges).distinct(), pt.days + ot.days) else null,
            if (ou != null && pu != null) Condition.UsageLimit(minOf(ou.minutes, pu.minutes), perHour = ou.perHour && pu.perHour, days = pu.days + ou.days, warnMinutesBefore = pu.warnMinutesBefore) else null,
            if (ol != null && pl != null) Condition.LaunchCount(minOf(ol.opens, pl.opens), perHour = ol.perHour && pl.perHour, days = pl.days + ol.days) else null,
            if (ow != null && pw != null) Condition.Wifi(pw.ssids + ow.ssids) else null,
            // Reels and posts: either limit blocks, so each kind keeps the lower one it has; the counter stays if either kept it.
            if (os != null && ps != null) Condition.Scrolled(lowest(os.reels, ps.reels), lowest(os.posts, ps.posts), lowest(os.scrolls, ps.scrolls), ps.days + os.days, counter = os.counter || ps.counter) else null,
        )
    }

    /** The lower of two counts where 0 means "no limit of this kind". */
    private fun lowest(a: Int, b: Int): Int = when {
        a <= 0 -> b.coerceAtLeast(0)
        b <= 0 -> a
        else -> minOf(a, b)
    }
}
