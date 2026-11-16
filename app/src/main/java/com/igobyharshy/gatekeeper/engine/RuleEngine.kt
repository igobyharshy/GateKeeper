package com.igobyharshy.gatekeeper.engine

import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect

sealed interface Decision {
    data class Block(
        val profileId: String,
        val label: String,
        val reason: BlockReason,
        val action: Action,
    ) : Decision

    /** Home feed sections: tap another tab instead of showing the block screen. */
    data class RedirectTab(val profileId: String, val label: String, val tabHints: List<String>) : Decision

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
) {

    fun decide(s: Screen, state: AppState): Decision? {
        guard.check(s, state.strict)?.let { return it }
        if (s.pkg in essentials()) return null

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
            is Hit.Match -> {
                val kind = when (trigger) {
                    ConditionEvaluator.Trigger.USAGE_LIMIT -> BlockReason.Kind.USAGE_LIMIT
                    ConditionEvaluator.Trigger.LAUNCH_COUNT -> BlockReason.Kind.LAUNCH_COUNT
                    else -> hit.kind
                }
                block(p, hit.label, hit.where, kind, hit.action)
            }
        }
    }

    private sealed interface Hit {
        data class Match(val label: String, val where: String, val kind: BlockReason.Kind, val action: Decision.Action) : Hit
        data class Redirect(val label: String, val tabs: List<String>) : Hit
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
                    if (def.pkg != s.pkg || !sectionVisible(def, s)) continue
                    val label = "${def.appName} ${def.name}"
                    return when {
                        def.isHomeFeed && rule.redirect == Redirect.OPEN_MESSAGES -> Hit.Redirect(label, Catalog.messagesTabHints)
                        def.isHomeFeed && rule.redirect == Redirect.OPEN_PROFILE -> Hit.Redirect(label, Catalog.profileTabHints)
                        else -> Hit.Match(label, def.appName, BlockReason.Kind.SECTION, Decision.Action.BACK)
                    }
                }
            }
        }
        return null
    }

    private fun block(p: Profile, label: String, where: String, kind: BlockReason.Kind, action: Decision.Action) =
        Decision.Block(p.id, label, BlockReason(p.name, label, where, kind), action)

    // Matching helpers -----------------------------------------------------------------------

    private fun isBrowser(pkg: String, state: AppState) = Catalog.isKnownBrowser(pkg) || pkg in state.settings.addedBrowsers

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
        def.viewIdHints.any { s.hasViewId("${def.pkg}:id/$it") } ||
            def.selectedTabHints.any { s.isTabSelected(it) }
}
