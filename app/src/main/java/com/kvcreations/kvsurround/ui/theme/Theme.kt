package com.kvcreations.kvsurround.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val BackgroundDark = Color(0xFF0F131B)
val SurfaceDark = Color(0xFF0A0E16)
val CardBackground = Color(0xFF181C24)
val CardBorder = Color(0xFF262A33)

val CyanAccent = Color(0xFF00E3FD)
val CyanGlow = Color(0x3300E3FD)
val AmberAccent = Color(0xFFFF7A00)
val AmberSoft = Color(0xFFFFB68B)
val RedMute = Color(0xFFFF5252)
val GreenActive = Color(0xFF00E676)

val TextPrimary = Color(0xFFDFE2EE)
val TextSecondary = Color(0xFFA8B2C3)
val TextMuted = Color(0xFF768092)

private val DarkColorScheme = darkColorScheme(
    primary = CyanAccent,
    onPrimary = Color.Black,
    primaryContainer = CardBackground,
    onPrimaryContainer = CyanAccent,
    secondary = AmberAccent,
    onSecondary = Color.Black,
    background = BackgroundDark,
    onBackground = TextPrimary,
    surface = SurfaceDark,
    onSurface = TextPrimary,
    surfaceVariant = CardBackground,
    onSurfaceVariant = TextSecondary,
    outline = CardBorder
)

val KVSurroundTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        color = TextPrimary
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        color = TextPrimary
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        color = TextPrimary
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        color = TextSecondary
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        color = TextMuted
    )
)

@Composable
fun KVSurroundTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DarkColorScheme,
        typography = KVSurroundTypography,
        content = content
    )
}
