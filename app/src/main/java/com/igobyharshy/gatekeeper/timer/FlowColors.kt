package com.igobyharshy.gatekeeper.timer

import androidx.compose.ui.graphics.Color

/**
 * The flow timer's three colours, as in Your Hour (green 00B062, amber FFAB00, red D32F2F). They
 * mean the same in light and dark themes, so they're not theme tokens. Text on amber is dark: white
 * on it can't be read.
 */
object FlowColors {
    val green = Color(0xFF00B062)
    val amber = Color(0xFFFFAB00)
    val red = Color(0xFFD32F2F)

    fun background(f: Flow) = when (f) { Flow.GREEN -> green; Flow.AMBER -> amber; Flow.RED -> red }
    fun text(f: Flow) = if (f == Flow.AMBER) Color(0xFF241A00) else Color.White
}
