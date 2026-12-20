package com.igobyharshy.gatekeeper.engine

import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SiteRule

sealed interface Decision {
    data class Block(
        val profileId: String,
        val label: String,
        val reason: BlockReason,
        val action: Action,
    ) : Decision

    /** Home feed sections: tap another tab instead of showing the block screen. */
    data class RedirectTab(val profileId: String, val label: String, val tabHints: List<String>) : Decision

    /** Hide distractions: one Back out of it (Shorts, Reels, comments), no block screen. */
    data class QuietBack(val profileId: String, val label: String) : Decision

    enum class Action {
        /** Leave the app (apps, allow-only, limits). */
        HOME,
        /** Leave the page but stay in the app (keywords, websites, sections, Settings). */
        BACK,
    }
}

/** Pure matching logic: given what is on screen and the saved rules, decide what to do. */
class RuleEngine(
    private val conditions: ConditionEvaluator,
    private val guard: SettingsGuard,
    /** Apps that are never blocked (Gatekeeper, launcher, keyboard, phone, system UI). */
    private val essentials: () -> Set<String>,
    private val appLabel: (String) -> String,
    /** Adult sites (null when the lists couldn't be read). */
    private val adult: () -> AdultSites? = { null },
) {

    fun decide(s: Screen, state: AppState): Decision? {
        guard.check(s, state.strict)?.let { return it }
        if (s.pkg in essentials()) return null
        if (state.adult && isBrowser(s.pkg, state)) {
            val url = s.url()
            val term = url?.let { adult()?.verdict(it) }
            if (term != null) {
                return Decision.Block(ADULT_ID, term, BlockReason("Adult content", term, appLabel(s.pkg), BlockReason.Kind.WEBSITE), Decision.Action.BACK)
            }
        }

        val now = System.currentTimeMillis()
        for (profile in state.profiles) {
            if (profile.isPaused(now)) continue
            matchProfile(profile, s, state)?.let { return it }
        }
        return null
    }

    /** Whether a whole app is blocked right now (used to mute its notifications). */
    fun isAppBlocked(pkg: String, state: AppState): Boolean {
        if (pkg in essentials()) return false
        val now = System.currentTimeMillis()
        return state.profiles.any { p ->
            if (p.isPaused(now)) return@any false
            val apps = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }
            val listed = pkg in apps
            when (p.mode) {
                Mode.ALLOW_ONLY -> !listed && conditions.evaluate(p, listOf(pkg), state.stats) != null
                Mode.BLOCK -> listed && conditions.evaluate(p, apps, state.stats) != null
            }
        }
    }

    private fun matchProfile(p: Profile, s: Screen, state: AppState): Decision? {
        val profileApps = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }
        val counted = profileApps.ifEmpty { listOf(s.pkg) }

        if (p.mode == Mode.ALLOW_ONLY) {
            if (s.pkg in profileApps) return null
            conditions.evaluate(p, listOf(s.pkg), state.stats) ?: return null
            return block(p, appLabel(s.pkg), appLabel(s.pkg), BlockReason.Kind.ALLOW_ONLY, Decision.Action.HOME)
        }

        // Cheap matching first; conditions (which may query usage stats) only when something matched.
        val hit = firstHit(p, s, state) ?: return null
        val trigger = conditions.evaluate(p, counted, state.stats) ?: return null
        return when (hit) {
            is Hit.Redirect -> Decision.RedirectTab(p.id, hit.label, hit.tabs)
            is Hit.Quiet -> Decision.QuietBack(p.id, hit.label)
            is Hit.Match -> {
                val kind = when (trigger) {
                    ConditionEvaluator.Trigger.USAGE_LIMIT -> BlockReason.Kind.USAGE_LIMIT
                    ConditionEvaluator.Trigger.LAUNCH_COUNT -> BlockReason.Kind.LAUNCH_COUNT
                    ConditionEvaluator.Trigger.REELS -> BlockReason.Kind.REELS_LIMIT
                    ConditionEvaluator.Trigger.POSTS -> BlockReason.Kind.POSTS_LIMIT
                    ConditionEvaluator.Trigger.SCROLLS -> BlockReason.Kind.SCROLLS_LIMIT
                    else -> hit.kind
                }
                block(p, hit.label, hit.where, kind, hit.action)
            }
        }
    }

    private sealed interface Hit {
        data class Match(val label: String, val where: String, val kind: BlockReason.Kind, val action: Decision.Action) : Hit
        data class Redirect(val label: String, val tabs: List<String>) : Hit
        data class Quiet(val label: String) : Hit
    }

    private fun firstHit(p: Profile, s: Screen, state: AppState): Hit? {
        val where = appLabel(s.pkg)
        for (item in p.items) {
            when (item) {
                is Item.Apps -> if (s.pkg in item.packages) {
                    return Hit.Match(where, where, BlockReason.Kind.APP, Decision.Action.HOME)
                }

                is Item.Websites -> {
                    if (!isBrowser(s.pkg, state)) continue
                    val url = s.url() ?: continue
                    val entry = item.entries.firstOrNull { matchesSite(it, url) }
                    if (entry != null) return Hit.Match(if (entry == "*") "All websites" else entry, where, BlockReason.Kind.WEBSITE, Decision.Action.BACK)
                }

                is Item.Keywords -> {
                    val scope = keywordScope(item.targets, s.pkg, state) ?: continue
                    val word = item.words.firstOrNull { w -> keywordOnScreen(scope, s, w) } ?: continue
                    val place = if (scope == Scope.SETTINGS_TITLE) "Settings" else where
                    return Hit.Match(word, place, BlockReason.Kind.KEYWORD, Decision.Action.BACK)
                }

                is Item.Sections -> for (rule in item.sections) {
                    val def = Catalog.section(rule.sectionId) ?: continue
                    if (!def.covers(s.pkg) || !sectionVisible(def, s)) continue
                    val label = "${def.appName} ${def.name}"
                    return when {
                        rule.redirect == Redirect.QUIET_BACK -> Hit.Quiet(label)
                        rule.redirect == Redirect.OPEN_SUBSCRIPTIONS -> Hit.Redirect(label, Catalog.subscriptionsTabHints)
                        rule.redirect == Redirect.OPEN_FOLLOWING -> Hit.Redirect(label, Catalog.followingTabHints)
                        def.isHomeFeed && rule.redirect == Redirect.OPEN_MESSAGES -> Hit.Redirect(label, Catalog.messagesTabHints)
                        def.isHomeFeed && rule.redirect == Redirect.OPEN_PROFILE -> Hit.Redirect(label, Catalog.profileTabHints)
                        else -> Hit.Match(label, def.appName, BlockReason.Kind.SECTION, Decision.Action.BACK)
                    }
                }

                is Item.Sites -> {
                    if (!isBrowser(s.pkg, state)) continue
                    val url = s.url() ?: continue
                    val r = item.rules.firstOrNull { siteMatches(it, url) } ?: continue
                    return Hit.Match(r.value.removePrefix("https://").removePrefix("http://").removePrefix("www."), where, BlockReason.Kind.WEBSITE, Decision.Action.BACK)
                }

                is Item.Channels -> {
                    val name = channelHere(item.names, s, state) ?: continue
                    return Hit.Match(name, where, BlockReason.Kind.KEYWORD, Decision.Action.BACK)
                }

                is Item.Communities -> {
                    val name = communityOnScreen(item.names.toHashSet(), s, state) ?: nameAsKeyword(item.names, p, s, state) ?: continue
                    return Hit.Match(name, where, BlockReason.Kind.KEYWORD, Decision.Action.BACK)
                }
            }
        }
        return null
    }

    private fun block(p: Profile, label: String, where: String, kind: BlockReason.Kind, action: Decision.Action) =
        Decision.Block(p.id, label, BlockReason(p.name, label, where, kind), action)

    // Matching helpers -----------------------------------------------------------------------

    private fun isBrowser(pkg: String, state: AppState) = Catalog.isKnownBrowser(pkg) || pkg in state.settings.addedBrowsers || pkg in detectedBrowsers

    /** Where keywords are looked for in this app, or null when the profile doesn't cover it. */
    private enum class Scope { SETTINGS_TITLE, BROWSER, APP }

    private fun keywordScope(t: KeywordTargets, pkg: String, state: AppState): Scope? = when {
        // Settings added under "Your apps" is matched by page title, like NopoX's setting keywords.
        pkg in SettingsGuard.SETTINGS -> if (pkg in t.customApps && pkg !in t.disabledCustomApps) Scope.SETTINGS_TITLE else null
        isBrowser(pkg, state) -> if (t.browsersOn && pkg !in t.disabledBrowsers) Scope.BROWSER else null
        Catalog.social.any { it.pkg == pkg } -> if (t.socialOn && pkg !in t.disabledSocial) Scope.APP else null
        pkg in t.customApps && pkg !in t.disabledCustomApps -> Scope.APP
        else -> null
    }

    /**
     * A Reddit community name used like a keyword (NopoX does the same): in the
     * browsers the profile's keywords count in, its name in the page title, the address or what
     * just changed on the page blocks it, on any site. Short names (3 letters or fewer) don't.
     */
    private fun nameAsKeyword(names: List<String>, p: Profile, s: Screen, state: AppState): String? {
        val targets = p.items.filterIsInstance<Item.Keywords>().firstOrNull()?.targets ?: KeywordTargets()
        if (keywordScope(targets, s.pkg, state) != Scope.BROWSER) return null
        val texts = listOfNotNull(s.pageTitleLower(), s.url()) + s.eventTexts
        return names.firstOrNull { n ->
            val bare = n.removePrefix("@")
            bare.length > 3 && texts.any { t -> containsPhrase(t, n) || (n.startsWith("@") && t.contains(n)) }
        }
    }

    private fun keywordOnScreen(scope: Scope, s: Screen, word: String): Boolean = when (scope) {
        // Title-based, like NopoX's "setting keywords": the page title must contain the keyword.
        Scope.SETTINGS_TITLE -> s.title()?.let { containsPhrase(it, word) } == true ||
            (s.windowChange && s.eventTexts.any { containsPhrase(it, word) })
        // Address bar (any part of the URL), page title and visible page text.
        Scope.BROWSER -> s.url()?.contains(word.trim().lowercase().replace(' ', '+')) == true ||
            s.url()?.contains(word.trim().lowercase().replace(' ', '-')) == true ||
            s.containsText(word)
        Scope.APP -> s.containsText(word)
    }

    private fun matchesSite(entry: String, url: String): Boolean {
        val e = entry.trim().lowercase().removePrefix("https://").removePrefix("http://").removePrefix("www.").trimEnd('/')
        if (e.isEmpty()) return false
        if (e == "*") return url.isNotBlank()
        val bare = url.removePrefix("https://").removePrefix("http://").removePrefix("www.")
        val host = bare.substringBefore('/').substringBefore('?')
        return if ('/' in e) bare.startsWith(e) else host == e || host.endsWith(".$e")
    }

    private fun sectionVisible(def: Catalog.SectionDef, s: Screen): Boolean =
        def.viewIdHints.any { id -> def.idPkgs(s.pkg).any { s.hasViewId("$it:id/$id") } } ||
            def.selectedTabHints.any { s.isTabSelected(it) }

    // Synced profiles (Build 26) ---------------------------------------------------------------

    /** A site rule from the account, against the address bar ("reddit.com/r/x", scheme usually hidden). */
    private fun siteMatches(r: SiteRule, rawUrl: String): Boolean {
        val url = bareUrl(rawUrl)
        val v = r.value.trim().lowercase()
        if (v.isEmpty()) return false
        if (r.op == "regex") return runCatching { Regex(r.value, RegexOption.IGNORE_CASE).containsMatchIn(rawUrl) }.getOrDefault(false)
        return if (r.field == "domain") {
            val host = url.substringBefore('/').substringBefore('?').substringBefore('#')
            val want = bareUrl(v).trimEnd('/')
            when (r.op) {
                "equals" -> host == want || host.endsWith(".$want")
                "contains" -> want in host
                "prefix" -> host.startsWith(want)
                "suffix" -> host.endsWith(want)
                else -> false
            }
        } else {
            val want = bareUrl(v)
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

    private fun bareUrl(u: String) = u.trim().lowercase().removePrefix("https://").removePrefix("http://").removePrefix("www.").removePrefix("m.")

    /**
     * A blocked YouTube channel on the phone (Build 35). Two ways:
     * - In a browser, only on YouTube: "youtube" in the address and the channel's name on the page
     *   (beside Subscribe, in the title, in what just changed or the visible text). Searching the
     *   name on Google isn't watching the channel, so other sites never block.
     * - In any other app (the YouTube app, ReVanced, NewPipe, any client), the name works like a
     *   keyword: seen anywhere on screen, it blocks. Never in Settings or Android's own screens.
     * Names of 3 letters or fewer only count standing alone (under a video, on its page).
     */
    private fun channelHere(names: List<String>, s: Screen, state: AppState): String? {
        if (names.isEmpty()) return null
        if (s.pkg in SettingsGuard.SETTINGS || s.pkg in SettingsGuard.INSTALLERS || s.pkg in SYSTEM_SCREENS) return null
        val set = names.toHashSet()
        val browser = isBrowser(s.pkg, state)
        if (browser) {
            val url = s.url() ?: return null
            if ("youtube" !in url && "youtu.be" !in url) return null
            s.pageChannel()?.let { c -> names.firstOrNull { it == c || it == "@$c" }?.let { return it } }
            val labels = s.labels()
            val texts = listOfNotNull(s.pageTitleLower(), url) + s.eventTexts + labels.map { it.text }
            names.firstOrNull { n -> keywordLike(n) && texts.any { t -> containsPhrase(t, n) || (n.startsWith("@") && n in t) } }?.let { return it }
            return labels.firstOrNull { it.text in set }?.text
        }
        // One read of the screen's texts for all names (a search per name would be dozens of calls a second).
        val labels = s.labels()
        val texts = s.eventTexts + labels.map { it.text }
        names.firstOrNull { n -> keywordLike(n) && texts.any { t -> containsPhrase(t, n) } }?.let { return it }
        return labels.firstOrNull { l -> l.text in set && l.id?.contains("item", ignoreCase = true) != true }?.text
    }

    private fun keywordLike(name: String) = name.removePrefix("@").length > 3

    /**
     * A blocked subreddit (or user) you opened: in a browser by its address, the same rule as on a PC;
     * in a Reddit app by the screen you're on ([RedditScreen]), never by a post in a feed.
     */
    private fun communityOnScreen(names: Set<String>, s: Screen, state: AppState): String? {
        if (names.isEmpty()) return null
        if (isBrowser(s.pkg, state)) {
            val url = s.url()?.let(::bareUrl) ?: return null
            val m = Regex("^(?:[a-z]+\\.)?reddit\\.com/(r|u|user)/([\\w-]+)").find(url)
            if (m != null) return ((if (m.groupValues[1] == "r") "r/" else "u/") + m.groupValues[2]).takeIf { it in names }
            // Only the site shows (Firefox): a community's page or post says "r/name" in its title.
            if (!Regex("^(?:[a-z]+\\.)?reddit\\.com/?$").matches(url)) return null
            val title = s.pageTitleLower() ?: return null
            return Regex("(?:^|[\\s:(])(r|u)/([\\w-]+)").findAll(title).map { "${it.groupValues[1]}/${it.groupValues[2]}" }.firstOrNull { it in names }
        }
        if (s.pkg !in Catalog.redditApps) return null
        // In a Reddit app, only what the screen is about: a community's page or a post from it.
        // Never a feed card, a search suggestion or a sidebar; a screen it can't read doesn't block.
        val here = RedditScreen.read(s.pkg, s.views())
        RedditScreen.note(s.pkg, here)
        return here.community?.takeIf { here.blockable && it in names }
    }

    companion object {
        const val ADULT_ID = "adult"

        /** Android's own screens, never searched for channel names. */
        private val SYSTEM_SCREENS = setOf("android", "com.android.systemui", "com.google.android.permissioncontroller", "com.android.permissioncontroller")

        /** Apps found to have a browser's address bar (the service checks each app once). */
        val detectedBrowsers: MutableSet<String> = java.util.concurrent.ConcurrentHashMap.newKeySet()
    }
}
