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

    /** On a YouTube video page in a browser: the channel's name beside its Subscribe button, lower-cased. */
    fun pageChannel(): String? = null

    /** A browser's page title (the web page's own), lower-cased. */
    fun pageTitleLower(): String? = null

    /**
     * Every visible view with its own text and description as shown (not lower-cased), its short id,
     * where it sits and whether it's selected: what's going on inside an app (Build 35, [InApp]).
     */
    fun views(): List<ViewInfo> = emptyList()

    /** In an app: the channel beside a Subscribe button (YouTube's video page), as shown. */
    fun subscribeChannel(): String? = null
}

data class Label(val text: String, val id: String?, val top: Float)

/**
 * One visible view: [id] is the short id ("clips_author_username", without "pkg:id/"), [top] and
 * [bottom] are fractions of the screen's height, [left] of its width.
 */
data class ViewInfo(
    val id: String?,
    val text: String?,
    val desc: String?,
    val top: Float,
    val bottom: Float,
    val left: Float,
    val selected: Boolean,
    val cls: String?,
) {
    /** What it says: its text, else its description. */
    val words: String? get() = text?.takeIf { it.isNotBlank() } ?: desc?.takeIf { it.isNotBlank() }
}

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
    /** A browser: its address bar is read, and keywords are looked for in the page too. */
    private val browser: Boolean = Catalog.isKnownBrowser(pkg),
    /** The address this browser showed last, for while its toolbar is hidden (a video playing). */
    private val lastAddress: String? = null,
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

    /**
     * The address bar's text, lower-cased: what blocking matches sites, channels and communities
     * against. The same reader as for counting sites ([address]); while the toolbar is hidden, the
     * address this browser showed last. While you type, it's what you typed.
     */
    override fun url(): String? {
        if (urlDone) return urlValue
        urlDone = true
        val a = address()
        // Firefox mostly shows just the site; when this browser last showed the same site with
        // its full address (a page loading shows it), that address says more: use it.
        val shown = a?.text?.let(Pages::clean)
        val fuller = if (a != null && !a.focused && shown != null && lastAddress != null) {
            val s = Pages.parse(shown)
            val l = Pages.parse(lastAddress)
            if (s != null && s.second == null && l?.second != null && l.first == s.first) lastAddress else null
        } else null
        urlValue = (fuller ?: shown ?: lastAddress)?.let(Pages::clean)?.lowercase()?.takeIf { it.isNotEmpty() }
        return urlValue
    }

    private var addressDone = false
    private var addressValue: Address? = null

    /** The address bar (see [readAddress]), read once per screen. Only in browsers. */
    fun address(): Address? {
        if (addressDone) return addressValue
        addressDone = true
        addressValue = if (browser) readAddress() else null
        return addressValue
    }

    /**
     * The address bar as written (not lower-cased: paths can be case-sensitive) and whether it has
     * focus (then it holds what you're typing, not the page). Null when there's no address bar.
     * Known view ids first; then, for browsers whose toolbar has none (Firefox's newer toolbar is
     * drawn without view ids), any text outside the web page that reads as an address. Where both a
     * label and a description read as one, the longer wins (it has the path).
     */
    private fun readAddress(): Address? {
        for (id in Catalog.urlBarIds(pkg)) {
            val n = byId(id).firstOrNull { nodeText(it) != null } ?: continue
            // Typing: what's typed is the address for blocking ("youtube.com" before Enter).
            if (n.isFocused) return Address(nodeText(n)!!.trim(), true, "id")
            val t = best(n, lenient = true) ?: continue
            return Address(t, false, "id")
        }
        // Scan the browser's own views (not the page). Firefox's toolbar is drawn with Compose and
        // tags its parts (ADDRESSBAR_URL_BOX…) instead of having view ids: a view whose tag says
        // url/address/toolbar is the address bar wherever it sits, and its text (or a child's) is
        // read leniently. Any other view must sit at the top or bottom edge and read as an address.
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        var found: Pair<AccessibilityNodeInfo, String>? = null
        val screen = android.graphics.Rect().also(root::getBoundsInScreen)
        val r = android.graphics.Rect()
        fun atEdge(n: AccessibilityNodeInfo): Boolean {
            n.getBoundsInScreen(r)
            val h = screen.height().coerceAtLeast(1)
            return r.bottom - screen.top <= h * 0.22 || screen.bottom - r.top <= h * 0.22
        }
        unparsed = null
        while (queue.isNotEmpty() && seen < 600) {
            val n = queue.removeFirst()
            seen++
            if (n.className?.toString()?.endsWith("WebView") == true) continue
            val id = n.viewIdResourceName.orEmpty().lowercase()
            val toolbarish = listOf("url", "address", "omnibar", "location").any { it in id }
            if (toolbarish) {
                if (n.isFocused) { nodeText(n)?.let { return Address(it.trim(), true, "scan") } }
                val t = best(n, lenient = true) ?: childAddress(n)
                if (t != null) { found = n to t; break }
                if (unparsed == null) unparsed = nodeText(n)?.let(Pages::shape)
            } else if (found == null) {
                val t = best(n, lenient = false)?.takeIf { n.isVisibleToUser && atEdge(n) }
                if (t != null) found = n to t
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        return found?.let { (n, t) -> Address(t, n.isFocused || n.parent?.isFocused == true, "scan") }
    }

    /** When the address box has no readable address: its text's shape (letters → a, digits → 9), for the phone's report. */
    var unparsed: String? = null
        private set

    /** An address in one of the node's children (Compose puts the text a level or two down). */
    private fun childAddress(n: AccessibilityNodeInfo, depth: Int = 0): String? {
        if (depth > 3) return null
        for (i in 0 until n.childCount) {
            val c = n.getChild(i) ?: continue
            (best(c, lenient = true) ?: childAddress(c, depth + 1))?.let { return it }
        }
        return null
    }

    /**
     * The node's text or description that reads as an address (the longer one if both do).
     * Leniently, an address inside other words counts too ("youtube.com, secure connection").
     */
    private fun best(n: AccessibilityNodeInfo, lenient: Boolean): String? {
        val all = listOfNotNull(n.text?.toString(), n.contentDescription?.toString())
        val whole = all.map(Pages::clean).filter { Pages.parse(it) != null }.maxByOrNull { it.length }
        if (whole != null || !lenient) return whole
        return all.firstNotNullOfOrNull(Pages::find)
    }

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

    private var pageTitleDone = false
    private var pageTitleValue: String? = null

    /**
     * The web page's title: the page's own label (Chromium and Gecko give the web content's root
     * node the document title; Firefox's page view is "engineView"), else Firefox's toolbar title.
     * Read once per screen.
     */
    fun pageTitle(): String? {
        if (pageTitleDone) return pageTitleValue
        pageTitleDone = true
        val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Boolean>>()
        queue.add(root to false)
        var seen = 0
        while (queue.isNotEmpty() && seen < 300) {
            val (n, inEngine) = queue.removeFirst()
            seen++
            val cls = n.className?.toString().orEmpty()
            val id = n.viewIdResourceName.orEmpty()
            val engine = inEngine || id.endsWith("engineView") || cls.endsWith("GeckoView")
            if (cls.endsWith("WebView") || (inEngine && n.childCount > 0)) {
                val t = nodeText(n)?.let(Pages::clean)
                if (!t.isNullOrEmpty() && t.length <= 300 && Pages.parse(t) == null) { pageTitleValue = t; return t }
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let { queue.add(it to engine) }
        }
        pageTitleValue = byId("$pkg:id/mozac_browser_toolbar_title_view").firstNotNullOfOrNull(::nodeText)?.trim()
        return pageTitleValue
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
            // What just changed on screen (the event's text and the view that changed), like NopoX.
            if (eventTexts.any { containsPhrase(it, p) }) return@getOrPut true
            // One call searches the whole window, inside web pages too where the browser supports it (Chrome).
            val nodes = runCatching { root.findAccessibilityNodeInfosByText(p) }.getOrNull().orEmpty()
            if (nodes.any { n -> n.isVisibleToUser && nodeText(n)?.let { containsPhrase(it, p) } == true }) return@getOrPut true
            // Firefox's page engine doesn't answer that search: read the page title and the visible text.
            browser && (pageTitle()?.let { containsPhrase(it, p) } == true || labels().any { containsPhrase(it.text, p) })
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

    override fun pageChannel(): String? = if (browser) youtubeChannel()?.lowercase() else null

    override fun subscribeChannel(): String? = if (browser) null else youtubeChannel()

    private var viewCache: List<ViewInfo>? = null

    override fun views(): List<ViewInfo> {
        viewCache?.let { return it }
        val out = ArrayList<ViewInfo>()
        val screen = android.graphics.Rect()
        root.getBoundsInScreen(screen)
        val h = screen.height().coerceAtLeast(1).toFloat()
        val w = screen.width().coerceAtLeast(1).toFloat()
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var seen = 0
        val r = android.graphics.Rect()
        while (queue.isNotEmpty() && seen < MAX_NODES) {
            val n = queue.removeFirst()
            seen++
            if (!n.isVisibleToUser) continue
            n.getBoundsInScreen(r)
            val text = n.text?.toString()?.trim()?.take(400)?.ifEmpty { null }
            val desc = n.contentDescription?.toString()?.trim()?.take(400)?.ifEmpty { null }
            val id = n.viewIdResourceName?.substringAfter(":id/")
            if (text != null || desc != null || id != null || n.isSelected) {
                out += ViewInfo(
                    id, text, desc,
                    ((r.top - screen.top) / h).coerceIn(0f, 1f), ((r.bottom - screen.top) / h).coerceIn(0f, 1f),
                    ((r.left - screen.left) / w).coerceIn(0f, 1f), n.isSelected, n.className?.toString()?.substringAfterLast('.'),
                )
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let(queue::add)
        }
        viewCache = out
        return out
    }

    override fun pageTitleLower(): String? = if (browser) pageTitle()?.lowercase() else null

    override fun entityHeader(): String? =
        byId("com.android.settings:id/entity_header_title").firstNotNullOfOrNull(::nodeText)
}
