package com.igobyharshy.gatekeeper.service

import android.accessibilityservice.AccessibilityService
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.igobyharshy.gatekeeper.block.BlockActivity
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.engine.ConditionEvaluator
import com.igobyharshy.gatekeeper.engine.Decision
import com.igobyharshy.gatekeeper.engine.RuleEngine
import com.igobyharshy.gatekeeper.engine.ScreenSnapshot
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import com.igobyharshy.gatekeeper.util.Apps

/**
 * Reads the screen and closes what the user's profiles block. Everything stays on the device:
 * screen text is matched in memory and never stored.
 */
class GatekeeperAccessibilityService : AccessibilityService() {

    private lateinit var store: Store
    private lateinit var engine: RuleEngine

    private var essentials: Set<String> = emptySet()
    private var essentialsAt = 0L

    private var lastForeground: String? = null
    private var lastEvalAt = 0L
    private var lastActionAt = 0L
    private var lastActionKey: String? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        store = Store.get(this)
        store.pruneStats()
        val usage = UsageTracker(this)
        engine = RuleEngine(
            conditions = ConditionEvaluator(this, usage),
            guard = SettingsGuard(ownAppName = Apps.label(this, packageName)),
            essentials = ::currentEssentials,
            appLabel = { Apps.label(this, it) },
        )
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        if (!::engine.isInitialized) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) return

        val isWindowChange = event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
        if (isWindowChange) trackLaunch(pkg)

        // Content changes fire constantly while scrolling; look at most a few times a second.
        val now = SystemClock.uptimeMillis()
        if (!isWindowChange && now - lastEvalAt < THROTTLE_MS) return
        lastEvalAt = now

        val state = store.current
        StrictModeManager.tick(store, state)
        if (state.profiles.isEmpty() && !state.strict.enabled) return

        val strictChecks = state.strict.isLocked()
        if (strictChecks && handleSystemUi(event, pkg, state.strict)) return

        val root = rootInActiveWindow ?: return
        if (root.packageName?.toString() != pkg) return
        val snapshot = snapshot(root, pkg, event.className?.toString())
        when (val d = engine.decide(snapshot, state)) {
            is Decision.Block -> act(d, pkg)
            is Decision.RedirectTab -> redirect(root, d)
            null -> Unit
        }
    }

    override fun onInterrupt() = Unit

    // ---------------------------------------------------------------------------------------

    private fun act(d: Decision.Block, pkg: String) {
        val key = "$pkg|${d.label}"
        val now = SystemClock.uptimeMillis()
        if (key == lastActionKey && now - lastActionAt < REPEAT_MS) return
        lastActionKey = key; lastActionAt = now

        performGlobalAction(if (d.action == Decision.Action.HOME) GLOBAL_ACTION_HOME else GLOBAL_ACTION_BACK)
        store.recordBlock(d.profileId, d.label)
        // Settings protection is silent: going back is enough and avoids a loop of block screens.
        if (d.profileId != SettingsGuard.PROFILE_ID) {
            BlockActivity.show(this, d.reason, store.current.settings.blockCountdownSeconds)
        }
    }

    private fun redirect(root: AccessibilityNodeInfo, d: Decision.RedirectTab) {
        val now = SystemClock.uptimeMillis()
        if (now - lastActionAt < REPEAT_MS) return
        val target = findClickable(root) { node ->
            val label = (node.contentDescription ?: node.text)?.toString()?.lowercase() ?: return@findClickable false
            d.tabHints.any { label.startsWith(it.lowercase()) }
        }
        lastActionAt = now
        if (target != null) {
            target.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            store.recordBlock(d.profileId, d.label)
        }
    }

    /** Recents, power menu and the notification shade (Strict Mode › Advanced). */
    private fun handleSystemUi(event: AccessibilityEvent, pkg: String, strict: com.igobyharshy.gatekeeper.model.StrictMode): Boolean {
        val cls = event.className?.toString().orEmpty()
        if (strict.blockSplitScreen && windows.any { it.type == AccessibilityWindowInfo.TYPE_SPLIT_SCREEN_DIVIDER }) {
            performGlobalAction(GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN)
            return true
        }
        val action = when {
            strict.blockRecents && ("Recents" in cls || "Overview" in cls) -> GLOBAL_ACTION_HOME
            strict.blockPowerMenu && pkg == SYSTEM_UI && "GlobalActions" in cls -> GLOBAL_ACTION_BACK
            strict.blockNotificationShade && pkg == SYSTEM_UI &&
                event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && "Shade" in cls -> GLOBAL_ACTION_BACK
            else -> return false
        }
        performGlobalAction(action)
        return true
    }

    private fun trackLaunch(pkg: String) {
        if (pkg == lastForeground || pkg in currentEssentials()) return
        lastForeground = pkg
        store.recordLaunch(pkg)
    }

    private fun currentEssentials(): Set<String> {
        val now = SystemClock.uptimeMillis()
        if (essentials.isEmpty() || now - essentialsAt > 60_000) {
            essentials = Apps.essentials(this); essentialsAt = now
        }
        return essentials
    }

    // Snapshot ------------------------------------------------------------------------------

    private fun snapshot(root: AccessibilityNodeInfo, pkg: String, className: String?): ScreenSnapshot {
        val texts = ArrayList<String>(128)
        val ids = HashSet<String>(128)
        val selected = HashSet<String>()
        var visited = 0
        var url: String? = null
        var pageTitle: String? = null
        var header: String? = null
        val urlIds = Catalog.browsers.firstOrNull { it.pkg == pkg }?.urlBarIds.orEmpty()

        fun walk(node: AccessibilityNodeInfo, depth: Int) {
            if (visited >= MAX_NODES || depth > MAX_DEPTH) return
            visited++
            val id = node.viewIdResourceName
            val text = node.text?.toString()
            val desc = node.contentDescription?.toString()
            if (id != null) {
                ids += id
                if (url == null && (id in urlIds || (urlIds.isEmpty() && URL_ID_HINTS.any { id.endsWith(it) }))) url = text
                if (pageTitle == null && TITLE_IDS.any { id.endsWith(it) }) pageTitle = text ?: desc
                if (header == null && id.endsWith(":id/entity_header_title")) header = text
            }
            if (!text.isNullOrBlank()) texts += text.lowercase()
            if (!desc.isNullOrBlank()) texts += desc.lowercase()
            if (node.isSelected) (desc ?: text)?.let { selected += it.lowercase() }
            for (i in 0 until node.childCount) {
                val child = node.getChild(i) ?: continue
                walk(child, depth + 1)
            }
        }
        walk(root, 0)

        // Window titles also count, e.g. a browser tab title or a video title in the task switcher.
        windows.firstOrNull { it.isActive }?.title?.toString()?.takeIf { it.isNotBlank() }?.let { texts += it.lowercase() }

        return ScreenSnapshot(pkg, className, texts, ids, selected, url, pageTitle, header)
    }

    private fun findClickable(root: AccessibilityNodeInfo, predicate: (AccessibilityNodeInfo) -> Boolean): AccessibilityNodeInfo? {
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        while (queue.isNotEmpty() && seen < MAX_NODES) {
            val n = queue.removeFirst()
            seen++
            if (predicate(n)) {
                var c: AccessibilityNodeInfo? = n
                while (c != null && !c.isClickable) c = c.parent
                if (c != null) return c
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        return null
    }

    private companion object {
        const val THROTTLE_MS = 300L
        const val REPEAT_MS = 1500L
        const val MAX_NODES = 1500
        const val MAX_DEPTH = 60
        const val SYSTEM_UI = "com.android.systemui"
        val TITLE_IDS = listOf(":id/collapsing_toolbar", ":id/collapsing_appbar_extended_title", ":id/action_bar_title", ":id/toolbar_title")
        val URL_ID_HINTS = listOf(":id/url_bar", ":id/url_field", ":id/address_bar", ":id/location_bar_edit_text")
    }
}
