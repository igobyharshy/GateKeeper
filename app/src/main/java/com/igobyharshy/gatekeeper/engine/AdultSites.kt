package com.igobyharshy.gatekeeper.engine

import android.content.Context
import org.json.JSONObject

/**
 * Block adult content on the phone: the same lists the extension uses (shared/adult.ts, written to
 * assets/adult.json by tools/adult/phone-asset.mjs). Looks at the address in any browser: a listed
 * adult site, an adult word in the site's name, or an adult search.
 */
class AdultSites(private val lists: Lists) {

    class Lists(
        val domains: Set<String>,
        val hostTerms: List<String>,
        val hostExcept: Map<String, List<String>>,
        val allowHosts: List<String>,
        val strong: Set<String>,
    )

    /** What made [url] adult ("site", a word), or null. [url] is the address bar's text. */
    fun verdict(url: String): String? {
        val bare = url.trim().lowercase().removePrefix("https://").removePrefix("http://")
        val host = bare.substringBefore('/').substringBefore('?').substringBefore('#').substringBefore(':').removePrefix("www.")
        if (host.isEmpty() || '.' !in host || ' ' in host) return null
        if (lists.allowHosts.any { host == it || host.endsWith(".$it") }) return null
        var h = host
        while ('.' in h) {
            if (h in lists.domains) return h
            h = h.substringAfter('.')
        }
        for (t in lists.hostTerms) {
            if (t !in host) continue
            if (lists.hostExcept[t].orEmpty().any { it in host }) continue
            return t
        }
        // A search for an adult word on a search engine.
        if (SEARCH.containsMatchIn(host)) {
            val q = Regex("[?&](q|p|query|text|wd)=([^&#]*)").find(bare)?.groupValues?.get(2) ?: return null
            val words = runCatching { java.net.URLDecoder.decode(q, "UTF-8") }.getOrDefault(q).lowercase().split(Regex("[^\\p{L}\\p{N}]+"))
            words.firstOrNull { it in lists.strong }?.let { return it }
        }
        return null
    }

    companion object {
        private val SEARCH = Regex("(^|\\.)(google\\.[a-z.]+|bing\\.com|duckduckgo\\.com|search\\.yahoo\\.com|yandex\\.[a-z]+|search\\.brave\\.com|ecosia\\.org|startpage\\.com|baidu\\.com|naver\\.com)$")
        @Volatile private var loaded: AdultSites? = null

        fun get(context: Context): AdultSites? = loaded ?: synchronized(this) {
            loaded ?: runCatching {
                val o = JSONObject(context.assets.open("adult.json").bufferedReader().use { it.readText() })
                fun strings(k: String) = o.getJSONArray(k).let { a -> List(a.length()) { a.getString(it) } }
                val except = o.getJSONObject("hostExcept").let { e -> e.keys().asSequence().associateWith { k -> e.getJSONArray(k).let { a -> List(a.length()) { a.getString(it) } } } }
                AdultSites(Lists(strings("domains").toHashSet(), strings("hostTerms"), except, strings("allowHosts"), strings("strong").toHashSet()))
            }.getOrNull()?.also { loaded = it }
        }
    }
}
