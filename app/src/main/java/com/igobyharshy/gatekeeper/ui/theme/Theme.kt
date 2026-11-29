package com.igobyharshy.gatekeeper.ui.theme

import android.content.Context
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MotionScheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Gatekeeper's look is Ontrack's: plain Material 3, Roboto, 12 colour themes (see Accents.kt) and
 * light / dark / system. The choice is the account's (Settings › Appearance on the dashboard) and
 * is mirrored here so the phone matches the web.
 */
object ThemePrefs {
    var mode by mutableStateOf("system")
    var accent by mutableStateOf("purple")

    fun load(context: Context) {
        val p = context.getSharedPreferences("theme", Context.MODE_PRIVATE)
        mode = p.getString("mode", "system") ?: "system"
        accent = p.getString("accent", "purple") ?: "purple"
    }

    fun set(context: Context, mode: String? = null, accent: String? = null) {
        if (mode != null) this.mode = mode
        if (accent != null) this.accent = accent
        context.getSharedPreferences("theme", Context.MODE_PRIVATE).edit().putString("mode", this.mode).putString("accent", this.accent).apply()
    }
}

/**
 * Roles the screens use that Material doesn't name directly. Like Ontrack: pages sit on Surface,
 * cards and rows on Surface Container Low.
 */
@Immutable
data class GkColors(
    val background: Color,
    val card: Color,
    val sheet: Color,
    val selected: Color,
    val onSelected: Color,
    /** Rating colours, the same as the dashboard's. */
    val bad: Color,
    val good: Color,
)

private fun gkColors(s: ColorScheme, dark: Boolean) = GkColors(
    background = s.surface,
    card = s.surfaceContainerLow,
    sheet = s.surfaceContainerLow,
    selected = s.secondaryContainer,
    onSelected = s.onSecondaryContainer,
    bad = if (dark) Color(0xFFFF8A80) else Color(0xFFC62828),
    good = if (dark) Color(0xFF8FD49B) else Color(0xFF2E8540),
)

val LocalGkColors = staticCompositionLocalOf { gkColors(ACCENTS[0].light, false) }

object Gk {
    val colors: GkColors
        @Composable @ReadOnlyComposable get() = LocalGkColors.current
    val scheme: ColorScheme
        @Composable @ReadOnlyComposable get() = MaterialTheme.colorScheme
}

/** Kept for the screenshot tests; the app no longer downloads fonts. */
object FontConfig {
    var downloadable = false
}

private fun roboto(size: Int, line: Int, weight: FontWeight = FontWeight.Normal, spacing: Double = 0.0) = TextStyle(
    fontFamily = FontFamily.Default,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = spacing.sp,
)

// Ontrack's phone type ramp: Roboto, a step smaller than the M3 defaults, medium-weight titles.
private val GkTypography = Typography(
    displayLarge = roboto(48, 56, spacing = -0.25),
    displayMedium = roboto(40, 48),
    displaySmall = roboto(34, 42),
    headlineLarge = roboto(28, 36),
    headlineMedium = roboto(26, 34),
    headlineSmall = roboto(24, 32),
    titleLarge = roboto(20, 28, FontWeight.Medium),
    titleMedium = roboto(16, 24, FontWeight.Medium, 0.15),
    titleSmall = roboto(14, 20, FontWeight.Medium, 0.1),
    bodyLarge = roboto(16, 24, spacing = 0.15),
    bodyMedium = roboto(14, 20, spacing = 0.2),
    bodySmall = roboto(12, 16, spacing = 0.3),
    labelLarge = roboto(14, 20, FontWeight.Medium, 0.1),
    labelMedium = roboto(12, 16, FontWeight.Medium, 0.4),
    labelSmall = roboto(11, 16, FontWeight.Medium, 0.4),
)

private val GkShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun GatekeeperTheme(dark: Boolean? = null, content: @Composable () -> Unit) {
    val isDark = dark ?: when (ThemePrefs.mode) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    val a = accent(ThemePrefs.accent)
    val scheme = if (isDark) a.dark else a.light
    CompositionLocalProvider(LocalGkColors provides gkColors(scheme, isDark)) {
        MaterialExpressiveTheme(colorScheme = scheme, motionScheme = MotionScheme.standard(), shapes = GkShapes, typography = GkTypography) {
            CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurface, content = content)
        }
    }
}
