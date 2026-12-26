package com.igobyharshy.gatekeeper.count

import android.content.Context
import java.io.File

/** A Reel or post counted at [t] in [pkg] (Build 53). */
data class SeenMark(val pkg: String, val t: Long, val kind: CountKind, val section: String, val who: String?, val title: String?)

/**
 * Every Reel and post counted, with whose it was and its title as the screen showed them (file
 * `seen.tsv`, 8 days), kept only while "Inside apps" tracking is on. Sent to the dashboard as
 * zero-length usage rows with `seen` set, so it can total them by day, app, part and community.
 * The day's counts themselves stay in counts.json (hashes only), whatever this setting is.
 */
class SeenLog private constructor(private val file: File) {
    private var marks: MutableList<SeenMark>? = null
    private var dirty = 0

    private fun load(): MutableList<SeenMark> = marks ?: run {
        val cutoff = System.currentTimeMillis() - KEEP_MS
        runCatching { file.readLines() }.getOrDefault(emptyList()).mapNotNull(::decode).filter { it.t >= cutoff }.toMutableList().also { marks = it }
    }

    @Synchronized fun add(pkg: String, t: Long, c: Counted) {
        val l = load()
        l += SeenMark(pkg, t, c.kind, c.section, c.who, c.title)
        if (l.size % 500 == 0) l.removeAll { it.t < t - KEEP_MS }
        if (++dirty >= 5) flush()
    }

    @Synchronized fun flush() {
        if (dirty == 0) return
        dirty = 0
        val l = load()
        runCatching {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(l.joinToString("\n", transform = ::encode))
            tmp.renameTo(file)
        }
    }

    @Synchronized fun marks(): List<SeenMark> { flush(); return load().toList() }

    companion object {
        private const val KEEP_MS = 8L * 24 * 3_600_000

        private fun clean(s: String?) = s?.replace('\t', ' ')?.replace('\n', ' ')?.trim()?.take(200).orEmpty()
        internal fun encode(m: SeenMark) = listOf(m.pkg, m.t.toString(), m.kind.id, clean(m.section), clean(m.who), clean(m.title)).joinToString("\t")
        internal fun decode(line: String): SeenMark? {
            val p = line.split('\t')
            if (p.size < 6) return null
            return SeenMark(p[0], p[1].toLongOrNull() ?: return null, CountKind.of(p[2]) ?: return null, p[3], p[4].ifEmpty { null }, p[5].ifEmpty { null })
        }

        @Volatile private var instance: SeenLog? = null
        fun get(context: Context): SeenLog = instance ?: synchronized(this) {
            instance ?: SeenLog(File(context.applicationContext.filesDir, "seen.tsv")).also { instance = it }
        }
    }
}
