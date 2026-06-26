package com.pixelrec.ui.theme

import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = darkColorScheme(
    primary          = Brand400,
    onPrimary        = Color.White,
    primaryContainer = Brand700,
    onPrimaryContainer = Brand100,

    secondary        = AccentIndigo,
    onSecondary      = Color.White,
    secondaryContainer = Color(0xFF1E1E4E),
    onSecondaryContainer = Brand200,

    tertiary         = AccentCyan,
    onTertiary       = Color(0xFF002020),

    background       = Surface800,
    onBackground     = TextPrimary,

    surface          = Surface700,
    onSurface        = TextPrimary,
    surfaceVariant   = Surface600,
    onSurfaceVariant = TextSecondary,

    outline          = Surface400,
    outlineVariant   = Surface500,

    error            = Error,
    onError          = Color.White,
    errorContainer   = Color(0xFF4A1010),
    onErrorContainer = Color(0xFFFFDAD6),
)

@Composable
fun PixelRecTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DarkColorScheme,
        typography = PixelRecTypography,
        content = content,
    )
}
