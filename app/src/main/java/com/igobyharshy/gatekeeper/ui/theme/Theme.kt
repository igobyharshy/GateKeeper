package com.igobyharshy.gatekeeper.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MotionScheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.DeviceFontFamilyName
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.googlefonts.Font
import androidx.compose.ui.text.googlefonts.GoogleFont
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.igobyharshy.gatekeeper.R

// Colors: the GM3 baseline from the Penpot design system ("GM3 Light / …"), plus its dark twin.

private val Light = lightColorScheme(
    primary = Color(0xFF0B57D0),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFD3E3FD),
    onPrimaryContainer = Color(0xFF041E49),
    inversePrimary = Color(0xFFA8C7FA),
    secondary = Color(0xFF00639B),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFC2E7FF),
    onSecondaryContainer = Color(0xFF001D35),
    tertiary = Color(0xFF146C2E),
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFC4EED0),
    onTertiaryContainer = Color(0xFF072711),
    error = Color(0xFFB3261E),
    onError = Color.White,
    errorContainer = Color(0xFFF9DEDC),
    onErrorContainer = Color(0xFF410E0B),
    background = Color(0xFFF0F4F9),
    onBackground = Color(0xFF1F1F1F),
    surface = Color(0xFFF8FAFD),
    onSurface = Color(0xFF1F1F1F),
    surfaceVariant = Color(0xFFE1E3E1),
    onSurfaceVariant = Color(0xFF444746),
    surfaceTint = Color(0xFF0B57D0),
    inverseSurface = Color(0xFF303030),
    inverseOnSurface = Color(0xFFF2F2F2),
    outline = Color(0xFF747775),
    outlineVariant = Color(0xFFC4C7C5),
    scrim = Color.Black,
    surfaceBright = Color(0xFFF8FAFD),
    surfaceDim = Color(0xFFD3DBE5),
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFF3F6FC),
    surfaceContainer = Color(0xFFF0F4F9),
    surfaceContainerHigh = Color(0xFFE9EEF6),
    surfaceContainerHighest = Color(0xFFDDE3EA),
)

private val Dark = darkColorScheme(
    primary = Color(0xFFA8C7FA),
    onPrimary = Color(0xFF062E6F),
    primaryContainer = Color(0xFF0842A0),
    onPrimaryContainer = Color(0xFFD3E3FD),
    inversePrimary = Color(0xFF0B57D0),
    secondary = Color(0xFF7FCFFF),
    onSecondary = Color(0xFF003355),
    secondaryContainer = Color(0xFF004A77),
    onSecondaryContainer = Color(0xFFC2E7FF),
    tertiary = Color(0xFF6DD58C),
    onTertiary = Color(0xFF0A3818),
    tertiaryContainer = Color(0xFF0F5223),
    onTertiaryContainer = Color(0xFFC4EED0),
    error = Color(0xFFF2B8B5),
    onError = Color(0xFF601410),
    errorContainer = Color(0xFF8C1D18),
    onErrorContainer = Color(0xFFF9DEDC),
    background = Color(0xFF131314),
    onBackground = Color(0xFFE3E3E3),
    surface = Color(0xFF131314),
    onSurface = Color(0xFFE3E3E3),
    surfaceVariant = Color(0xFF444746),
    onSurfaceVariant = Color(0xFFC4C7C5),
    surfaceTint = Color(0xFFA8C7FA),
    inverseSurface = Color(0xFFE3E3E3),
    inverseOnSurface = Color(0xFF303030),
    outline = Color(0xFF8E918F),
    outlineVariant = Color(0xFF444746),
    scrim = Color.Black,
    surfaceBright = Color(0xFF37393B),
    surfaceDim = Color(0xFF131314),
    surfaceContainerLowest = Color(0xFF0E0E0E),
    surfaceContainerLow = Color(0xFF1B1B1B),
    surfaceContainer = Color(0xFF1E1F20),
    surfaceContainerHigh = Color(0xFF282A2C),
    surfaceContainerHighest = Color(0xFF333537),
)

/**
 * Roles the designs use that Material doesn't name directly.
 * In light mode screens sit on Surface Container with white cards; in dark mode
 * cards must be lighter than the background, so they can't simply map to "lowest".
 */
@Immutable
data class GkColors(
    val background: Color,
    val card: Color,
    val sheet: Color,
    val selected: Color,
    val onSelected: Color,
)

private val LightGk = GkColors(
    background = Color(0xFFF0F4F9),
    card = Color.White,
    sheet = Color(0xFFF3F6FC),
    selected = Color(0xFFD3E3FD),
    onSelected = Color(0xFF041E49),
)

private val DarkGk = GkColors(
    background = Color(0xFF131314),
    card = Color(0xFF1F2022),
    sheet = Color(0xFF1B1C1D),
    selected = Color(0xFF0842A0),
    onSelected = Color(0xFFD3E3FD),
)

val LocalGkColors = staticCompositionLocalOf { LightGk }

object Gk {
    val colors: GkColors
        @Composable @ReadOnlyComposable get() = LocalGkColors.current
    val scheme: ColorScheme
        @Composable @ReadOnlyComposable get() = MaterialTheme.colorScheme
}

// Type: Google Sans Flex for display, headline and Title Large (from Google Play services, like
// the Pixel apps do), Roboto for everything else — exactly the Penpot typography styles.

private val provider = GoogleFont.Provider(
    providerAuthority = "com.google.android.gms.fonts",
    providerPackage = "com.google.android.gms",
    certificates = R.array.com_google_android_gms_fonts_certs,
)

private val sansFlex = GoogleFont("Google Sans Flex")

/** Screenshot tests turn this off: there is no Google Play services font provider there. */
object FontConfig {
    var downloadable = true
}

/** Falls back to the Pixel system Google Sans, then the default sans-serif. */
private val GoogleSansFlex = FontFamily(
    Font(sansFlex, provider, FontWeight.Normal),
    Font(sansFlex, provider, FontWeight.Medium),
    Font(sansFlex, provider, FontWeight.SemiBold),
    Font(DeviceFontFamilyName("google-sans"), weight = FontWeight.Normal),
    Font(DeviceFontFamilyName("google-sans-medium"), weight = FontWeight.Medium),
)

private val SystemGoogleSans = FontFamily(Font(DeviceFontFamilyName("google-sans"), weight = FontWeight.Normal))

private fun flex(family: FontFamily, size: Int, line: Int, spacing: Double = 0.0) = TextStyle(
    fontFamily = family,
    fontWeight = FontWeight.Normal,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = spacing.sp,
)

private fun roboto(size: Int, line: Int, weight: FontWeight, spacing: Double) = TextStyle(
    fontFamily = FontFamily.Default,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = spacing.sp,
)

private fun typography(f: FontFamily) = Typography(
    displayLarge = flex(f, 57, 64, -0.25),
    displayMedium = flex(f, 45, 52),
    displaySmall = flex(f, 36, 44),
    headlineLarge = flex(f, 32, 40),
    headlineMedium = flex(f, 28, 36),
    headlineSmall = flex(f, 24, 32),
    titleLarge = flex(f, 22, 28),
    titleMedium = roboto(16, 24, FontWeight.Medium, 0.15),
    titleSmall = roboto(14, 20, FontWeight.Medium, 0.1),
    bodyLarge = roboto(16, 24, FontWeight.Normal, 0.5),
    bodyMedium = roboto(14, 20, FontWeight.Normal, 0.25),
    bodySmall = roboto(12, 16, FontWeight.Normal, 0.4),
    labelLarge = roboto(14, 20, FontWeight.Medium, 0.1),
    labelMedium = roboto(12, 16, FontWeight.Medium, 0.5),
    labelSmall = roboto(11, 16, FontWeight.Medium, 0.5),
)

private val GkTypography by lazy { typography(if (FontConfig.downloadable) GoogleSansFlex else SystemGoogleSans) }

private val GkShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun GatekeeperTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalGkColors provides if (dark) DarkGk else LightGk) {
        MaterialExpressiveTheme(
            colorScheme = if (dark) Dark else Light,
            motionScheme = MotionScheme.expressive(),
            shapes = GkShapes,
            typography = GkTypography,
        ) {
            CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurface, content = content)
        }
    }
}
