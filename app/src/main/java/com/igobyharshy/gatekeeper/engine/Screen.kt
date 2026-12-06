package com.igobyharshy.gatekeeper.engine

import android.view.accessibility.AccessibilityNodeInfo
import com.igobyharshy.gatekeeper.catalog.Catalog

/**
 * What the rules can ask about the current screen. Answers are looked up on demand and cached,
 * so a screen that matches nothing costs only a few lookups (NopoX works the same way: it never
 * walks the whole tree, it asks Android for nodes by text or by view id).
 */
interface Screen {
    val pkg: String
    /** Activity / window class from the last window change, e.g. "com.android.settings.SubSettings". */
    val className: String?
    /** Lower-cased text carried by the event: the window title on a window change, the changed text otherwise. */
    val eventTexts: List<String>
    /** True when this check comes from a window change (a new screen or page title). */
    val windowChange: Boolean

    /** Address bar text in a browser (lower-cased), or null. */
    fun url(): String?

    /** Page title: toolbar / collapsing title (Settings and most apps), dialog title, or the window title. */
    fun title(): String?

    /** Whether [phrase] is visible on screen as a whole word or phrase (case-insensitive). */
    fun containsText(phrase: String): Boolean

    /** Whether a view with this full id ("pkg:id/name") is on screen. */
    fun hasViewId(fullId: String): Boolean

    /** Whether a tab/button whose label starts with [label] is selected. */
    fun isTabSelected(label: String): Boolean

    /** App name in a Settings "App info" header, or null. */
    fun entityHeader(): String?

    /**
     * The visible texts on screen, each on its own (one per view), with the view's id and how far
     * down the screen it starts (0 = top, 1 = bottom). Read once per check and capped, for rules
     * that look for a name standing alone, like a channel's name under a video.
     */
    fun labels(): List<Label> = emptyList()
}

data class Label(val text: String, val id: String?, val top: Float)

/** A browser's address bar: its text, whether you're typing in it, and how it was found ("id" or "scan"). */
data class Address(val text: String, val focused: Boolean, val how: String)

private val wordCache = HashMap<String, Regex>()

/** Whole-word / whole-phrase match, so "admin" matches "Device admin apps" but not "badminton". */
fun containsPhrase(text: String, phrase: String): Boolean {
    val p = phrase.trim().lowercase()
    if (p.isEmpty()) return false
    val t = text.lowercase()
    if (p !in t) return false
    val re = synchronized(wordCache) {
        wordCache.getOrPut(p) { Regex("(^|[^\\p{L}\\p{N}])" + Regex.escape(p) + "($|[^\\p{L}\\p{N}])") }
    }
    return re.containsMatchIn(t)
}

private const val MAX_NODES = 700

/** [Screen] backed by the active window's root node. Use from a background thread. */
class NodeScreen(
    private val root: AccessibilityNodeInfo,
    override val pkg: String,
    override val className: String?,
    override val eventTexts: List<String>,
    override val windowChange: Boolean,
) : Screen {

    private val textCache = HashMap<String, Boolean>()
    private val idCache = HashMap<String, Boolean>()
    private var urlDone = false
    private var urlValue: String? = null
    private var titleDone = false
    private var titleValue: String? = null

    private fun byId(id: String): List<AccessibilityNodeInfo> =
        runCatching { root.findAccessibilityNodeInfosByViewId(id) }.getOrNull().orEmpty()

    private fun nodeText(n: AccessibilityNodeInfo): String? =
        (n.text ?: n.contentDescription)?.toString()?.takeIf { it.isNotBlank() }

    override fun url(): String? {
        if (urlDone) return urlValue
        urlDone = true
        val ids = Catalog.browsers.firstOrNull { it.pkg == pkg }?.urlBarIds.orEmpty() +
            Catalog.genericUrlBarIds.map { "$pkg:id/$it" }
        for (id in ids) {
            val t = byId(id).firstNotNullOfOrNull(::nodeText)
            if (t != null) { urlValue = t.lowercase(); break }
        }
        return urlValue
    }

    /**
     * The address bar as written (not lower-cased: paths can be case-sensitive) and whether it has
     * focus (then it holds what you're typing, not the page). Null when there's no address bar.
     * Known view ids first; then, for browsers whose toolbar has none (Firefox's newer toolbar is
     * drawn without view ids), any text outside the web page that reads as an address. Where both a
     * label and a description read as one, the longer wins (it has the path).
     */
    fun addressBar(): Address? {
        val ids = Catalog.browsers.firstOrNull { it.pkg == pkg }?.urlBarIds.orEmpty() +
            Catalog.genericUrlBarIds.filter { it != "url" }.map { "$pkg:id/$it" }
        for (id in ids) {
            val n = byId(id).firstOrNull { nodeText(it) != null } ?: continue
            return Address(best(n) ?: nodeText(n)!!.trim(), n.isFocused, "id")
        }
        // Scan the browser's own views (not the page) for an address.
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        var found: Pair<AccessibilityNodeInfo, String>? = null
        val screen = android.graphics.Rect().also(root::getBoundsInScreen)
        val r = android.graphics.Rect()
        // A toolbar sits at the top or the bottom; links in the middle (a new tab's shortcuts) aren't the address.
        fun atEdge(n: AccessibilityNodeInfo): Boolean {
            n.getBoundsInScreen(r)
            val h = screen.height().coerceAtLeast(1)
            return r.bottom - screen.top <= h * 0.2 || screen.bottom - r.top <= h * 0.2
        }
        while (queue.isNotEmpty() && seen < 500) {
            val n = queue.removeFirst()
            seen++
            if (n.className?.toString()?.endsWith("WebView") == true) continue
            val t = best(n)?.takeIf { n.isVisibleToUser && atEdge(n) }
            if (t != null) {
                val id = n.viewIdResourceName.orEmpty().lowercase()
                val toolbarish = listOf("url", "address", "toolbar", "omnibar", "location").any { it in id }
                if (found == null || toolbarish) found = n to t
                if (toolbarish) break
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        return found?.let { (n, t) -> Address(t, n.isFocused || n.parent?.isFocused == true, "scan") }
    }

    /** The node's text or description that reads as an address (the longer one if both do). */
    private fun best(n: AccessibilityNodeInfo): String? =
        listOfNotNull(n.text?.toString()?.trim(), n.contentDescription?.toString()?.trim())
            .filter { Pages.parse(it) != null }
            .maxByOrNull { it.length }

    /** View ids of the browser's own labelled views (no text), for the dashboard's checks when no address is found. */
    fun toolbarIds(): List<String> {
        val out = LinkedHashSet<String>()
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        while (queue.isNotEmpty() && seen < 300 && out.size < 20) {
            val n = queue.removeFirst()
            seen++
            if (n.className?.toString()?.endsWith("WebView") == true) continue
            if (nodeText(n) != null) out += (n.viewIdResourceName ?: n.className?.toString()?.substringAfterLast('.') ?: "?")
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        return out.toList()
    }

    /** The web page's title: the page node's own label (Chromium and Gecko both give it), else Firefox's toolbar title. */
    fun pageTitle(): String? {
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        while (queue.isNotEmpty() && seen < 250) {
            val n = queue.removeFirst()
            seen++
            if (n.className?.toString()?.endsWith("WebView") == true) {
                val t = nodeText(n)?.trim()
                if (!t.isNullOrEmpty() && t.length <= 300) return t
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        return byId("$pkg:id/mozac_browser_toolbar_title_view").firstNotNullOfOrNull(::nodeText)?.trim()
    }

    /**
     * The channel of a YouTube video open in a browser: the name beside the page's Subscribe
     * button (m.youtube.com lays out avatar, name, subscriber count, Subscribe). Null when unsure.
     */
    fun youtubeChannel(): String? {
        fun isSub(t: String) = t == "subscribe" || t == "subscribed" || t.startsWith("subscribe to ") || t.startsWith("unsubscribe from ")
        var buttons = runCatching { root.findAccessibilityNodeInfosByText("Subscribe") }.getOrNull().orEmpty()
            .filter { n -> nodeText(n)?.trim()?.lowercase()?.let(::isSub) == true }
        if (buttons.isEmpty()) {
            val queue = ArrayDeque<AccessibilityNodeInfo>()
            queue.add(root)
            var seen = 0
            val found = ArrayList<AccessibilityNodeInfo>()
            while (queue.isNotEmpty() && seen < 900 && found.isEmpty()) {
                val n = queue.removeFirst()
                seen++
                if (nodeText(n)?.trim()?.lowercase()?.let(::isSub) == true) found += n
                for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
            }
            buttons = found
        }
        val count = Regex("^[\\d.,]+\\s*[kmb]?\\s*(subscribers?)?$|subscribers?$|^@", RegexOption.IGNORE_CASE)
        for (b in buttons) {
            // "Subscribe to Name." names it outright.
            nodeText(b)?.trim()?.let { t ->
                Regex("^(?:un)?subscribe (?:to|from) (.+?)\\.?$", RegexOption.IGNORE_CASE).find(t)?.groupValues?.get(1)?.let { return it.trim() }
            }
            var box: AccessibilityNodeInfo? = b.parent
            repeat(3) {
                val c = box ?: return@repeat
                val texts = ArrayList<String>()
                fun walk(n: AccessibilityNodeInfo, depth: Int) {
                    if (texts.size > 12 || depth > 5 || n == b) return
                    nodeText(n)?.trim()?.let { if (it.length in 1..60) texts += it }
                    for (i in 0 until n.childCount) n.getChild(i)?.let { walk(it, depth + 1) }
                }
                walk(c, 0)
                texts.firstOrNull { t -> !count.containsMatchIn(t) && !isSub(t.lowercase()) && t.lowercase() != "join" }?.let { return it }
                box = c.parent
            }
        }
        return null
    }

    /** Private tabs (incognito, private browsing) are never written down. Checked by view ids and labels. */
    fun looksPrivate(): Boolean {
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        while (queue.isNotEmpty() && seen < 120) {
            val n = queue.removeFirst()
            seen++
            val id = n.viewIdResourceName.orEmpty().lowercase()
            if ("incognito" in id || "private_browsing" in id || "privatebrowsing" in id) return true
            val d = (n.contentDescription ?: n.text)?.toString()?.lowercase().orEmpty()
            if (d.length < 60 && ("incognito" in d || "private tab" in d || "private browsing" in d)) return true
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        return false
    }

    override fun title(): String? {
        if (titleDone) return titleValue
        titleDone = true
        for (id in Catalog.titleIds(pkg)) {
            val t = byId(id).firstOrNull { it.isVisibleToUser }?.let(::nodeText)
            if (t != null) { titleValue = t.lowercase(); return titleValue }
        }
        // Fall back to the window title Android reports with the window change.
        titleValue = eventTexts.firstOrNull { it.isNotBlank() && it.length < 80 }
        return titleValue
    }

    override fun containsText(phrase: String): Boolean {
        val p = phrase.trim().lowercase()
        if (p.isEmpty()) return false
        return textCache.getOrPut(p) {
            if (eventTexts.any { containsPhrase(it, p) }) return@getOrPut true
            // One call searches the whole window, inside web pages too (Chrome supports it).
            val nodes = runCatching { root.findAccessibilityNodeInfosByText(p) }.getOrNull().orEmpty()
            nodes.any { n -> n.isVisibleToUser && nodeText(n)?.let { containsPhrase(it, p) } == true }
        }
    }

    override fun hasViewId(fullId: String): Boolean =
        idCache.getOrPut(fullId) { byId(fullId).any { it.isVisibleToUser } }

    override fun isTabSelected(label: String): Boolean {
        val nodes = runCatching { root.findAccessibilityNodeInfosByText(label) }.getOrNull().orEmpty()
        return nodes.any { n ->
            if (!n.isVisibleToUser) return@any false
            // The label is often a child of the selected tab, so check the node and two parents.
            var c: AccessibilityNodeInfo? = n
            repeat(3) { if (c?.isSelected == true) return@any true; c = c?.parent }
            false
        }
    }

    private var labelCache: List<Label>? = null

    override fun labels(): List<Label> {
        labelCache?.let { return it }
        val out = ArrayList<Label>()
        val screen = android.graphics.Rect()
        root.getBoundsInScreen(screen)
        val height = screen.height().coerceAtLeast(1).toFloat()
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        val r = android.graphics.Rect()
        while (queue.isNotEmpty() && seen < MAX_NODES) {
            val n = queue.removeFirst()
            seen++
            if (!n.isVisibleToUser) continue
            val t = (n.text ?: n.contentDescription)?.toString()?.trim()
            if (!t.isNullOrEmpty() && t.length <= 120) {
                n.getBoundsInScreen(r)
                out += Label(t.lowercase(), n.viewIdResourceName, ((r.top - screen.top) / height).coerceIn(0f, 1f))
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        labelCache = out
        return out
    }

    override fun entityHeader(): String? =
        byId("com.android.settings:id/entity_header_title").firstNotNullOfOrNull(::nodeText)
}
