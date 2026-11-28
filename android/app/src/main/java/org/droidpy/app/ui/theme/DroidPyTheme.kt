package org.droidpy.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.shape.RoundedCornerShape

@Immutable
data class DroidPyDimensions(
    val compact: androidx.compose.ui.unit.Dp = 4.dp,
    val small: androidx.compose.ui.unit.Dp = 8.dp,
    val medium: androidx.compose.ui.unit.Dp = 12.dp,
    val standard: androidx.compose.ui.unit.Dp = 16.dp,
    val roomy: androidx.compose.ui.unit.Dp = 20.dp,
    val large: androidx.compose.ui.unit.Dp = 24.dp,
    val extraLarge: androidx.compose.ui.unit.Dp = 32.dp,
    val touchTarget: androidx.compose.ui.unit.Dp = 48.dp,
    val comfortableTouchTarget: androidx.compose.ui.unit.Dp = 52.dp,
)

@Immutable
data class DroidPyMotion(
    val shortMillis: Int = 120,
    val standardMillis: Int = 220,
    val longMillis: Int = 320,
)

val DroidPySpace = DroidPyDimensions()
val DroidPyMotionTokens = DroidPyMotion()

private val DroidPyDarkColors = darkColorScheme(
    primary = Color(0xFF10B981),
    onPrimary = Color(0xFF04150F),
    secondary = Color(0xFFF59E0B),
    onSecondary = Color(0xFF201303),
    background = Color(0xFF0B0F17),
    onBackground = Color(0xFFE9EEF6),
    surface = Color(0xFF121826),
    onSurface = Color(0xFFE9EEF6),
    surfaceVariant = Color(0xFF1A2232),
    onSurfaceVariant = Color(0xFFB6C0CF),
    outline = Color(0xFF3B465A),
)

private val DroidPyLightColors = lightColorScheme(
    primary = Color(0xFF087F5B),
    onPrimary = Color.White,
    secondary = Color(0xFF9A5B00),
    onSecondary = Color.White,
    background = Color(0xFFF7F9FC),
    onBackground = Color(0xFF17202D),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF17202D),
    surfaceVariant = Color(0xFFE9EEF5),
    onSurfaceVariant = Color(0xFF465366),
    outline = Color(0xFF8793A5),
)

private val DroidPyShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun DroidPyTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DroidPyDarkColors else DroidPyLightColors,
        typography = Typography(),
        shapes = DroidPyShapes,
        content = content,
    )
}
