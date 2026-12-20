package com.igobyharshy.gatekeeper.timer

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance

/**
 * The flow timer's colours, as in Your Hour (green 00B062, amber FFAB00, red D32F2F). They mean
 * the same in light and dark themes, so they're not theme tokens. Since Build 49 the tag slides
 * smoothly from green through amber to red as it gets further along ([at]); text turns dark where
 * the colour is too light for white.
 */
object FlowColors {
    val green = Color(0xFF00B062)
    val amber = Color(0xFFFFAB00)
    val red = Color(0xFFD32F2F)
    private val dark = Color(0xFF241A00)

    fun background(f: Flow) = when (f) { Flow.GREEN -> green; Flow.AMBER -> amber; Flow.RED -> red }
    fun text(f: Flow) = if (f == Flow.AMBER) dark else Color.White

    /** The colour at [fraction] of the way (0 green, ½ amber, 1 and past it red). */
    fun at(fraction: Float): Color {
        val f = fraction.coerceIn(0f, 1f)
        return if (f <= 0.5f) lerp(green, amber, f / 0.5f) else lerp(amber, red, (f - 0.5f) / 0.5f)
    }

    /** White, or dark on the light middle of the slide (white can't be read on amber). */
    fun textOn(bg: Color): Color = if (bg.luminance() > 0.4f) dark else Color.White
}
