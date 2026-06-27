package com.pixelrec.ui.record

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import com.pixelrec.ui.theme.Brand400
import com.pixelrec.ui.theme.Surface700

/**
 * DrawingAnnotationOverlay — Transparent on-screen canvas overlay for real-time annotation.
 *
 * Sits above the FaceCam and recording UI. Tools:
 *   Pen — thin strokes for precise annotations
 *   Highlighter — semi-transparent thick strokes
 *   Arrow — tap-drag to draw an arrow line
 *   Eraser — removes strokes
 *   Undo — removes last stroke
 *   Clear — clears all strokes
 *
 * Colors and stroke width are configurable from the toolbar.
 */

data class AnnotationStroke(
    val points: List<Offset>,
    val color: Color,
    val strokeWidth: Float,
    val alpha: Float = 1f,
    val isArrow: Boolean = false,
)

@Composable
fun DrawingAnnotationOverlay(
    modifier: Modifier = Modifier,
) {
    var strokes by remember { mutableStateOf(listOf<AnnotationStroke>()) }
    var currentStroke by remember { mutableStateOf(listOf<Offset>()) }

    var selectedTool by remember { mutableStateOf(DrawingTool.Pen) }
    var selectedColor by remember { mutableStateOf(Color(0xFFFF4444)) }
    var strokeWidth by remember { mutableFloatStateOf(4f) }
    var showColorPicker by remember { mutableStateOf(false) }

    val toolAlpha = if (selectedTool == DrawingTool.Highlighter) 0.45f else 1f
    val actualStrokeWidth = when (selectedTool) {
        DrawingTool.Highlighter -> strokeWidth * 4f
        DrawingTool.Eraser -> strokeWidth * 8f
        else -> strokeWidth
    }

    Box(modifier = modifier) {
        // Transparent drawing canvas — fills the entire screen
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(selectedTool, selectedColor, strokeWidth) {
                    detectDragGestures(
                        onDragStart = { offset ->
                            currentStroke = listOf(offset)
                        },
                        onDrag = { change, _ ->
                            currentStroke = currentStroke + change.position
                        },
                        onDragEnd = {
                            if (selectedTool == DrawingTool.Eraser) {
                                // Remove strokes that intersect with eraser path
                                val eraserBounds = currentStroke
                                strokes = strokes.filter { stroke ->
                                    stroke.points.none { pt ->
                                        currentStroke.any { ep -> (ep - pt).getDistance() < actualStrokeWidth }
                                    }
                                }
                            } else {
                                strokes = strokes + AnnotationStroke(
                                    points = currentStroke,
                                    color = selectedColor,
                                    strokeWidth = actualStrokeWidth,
                                    alpha = toolAlpha,
                                    isArrow = selectedTool == DrawingTool.Arrow,
                                )
                            }
                            currentStroke = emptyList()
                        }
                    )
                }
        ) {
            // Draw committed strokes
            strokes.forEach { stroke ->
                if (stroke.points.size >= 2) {
                    val path = Path().apply {
                        moveTo(stroke.points.first().x, stroke.points.first().y)
                        stroke.points.drop(1).forEach { pt -> lineTo(pt.x, pt.y) }
                    }
                    drawPath(
                        path = path,
                        color = stroke.color.copy(alpha = stroke.alpha),
                        style = Stroke(
                            width = stroke.strokeWidth,
                            cap = StrokeCap.Round,
                            join = StrokeJoin.Round
                        )
                    )
                    // Draw arrowhead at the end of arrow strokes
                    if (stroke.isArrow && stroke.points.size >= 2) {
                        val last = stroke.points.last()
                        val prev = stroke.points[stroke.points.size.coerceAtLeast(2) - 2]
                        val angle = kotlin.math.atan2(
                            (last.y - prev.y).toDouble(),
                            (last.x - prev.x).toDouble()
                        ).toFloat()
                        val arrowLen = 24f
                        val arrowAngle = 0.5f
                        drawLine(
                            color = stroke.color.copy(alpha = stroke.alpha),
                            start = last,
                            end = Offset(
                                last.x - arrowLen * kotlin.math.cos(angle - arrowAngle),
                                last.y - arrowLen * kotlin.math.sin(angle - arrowAngle)
                            ),
                            strokeWidth = stroke.strokeWidth,
                            cap = StrokeCap.Round
                        )
                        drawLine(
                            color = stroke.color.copy(alpha = stroke.alpha),
                            start = last,
                            end = Offset(
                                last.x - arrowLen * kotlin.math.cos(angle + arrowAngle),
                                last.y - arrowLen * kotlin.math.sin(angle + arrowAngle)
                            ),
                            strokeWidth = stroke.strokeWidth,
                            cap = StrokeCap.Round
                        )
                    }
                }
            }

            // Draw current in-progress stroke
            if (currentStroke.size >= 2) {
                val path = Path().apply {
                    moveTo(currentStroke.first().x, currentStroke.first().y)
                    currentStroke.drop(1).forEach { pt -> lineTo(pt.x, pt.y) }
                }
                drawPath(
                    path = path,
                    color = selectedColor.copy(alpha = toolAlpha),
                    style = Stroke(width = actualStrokeWidth, cap = StrokeCap.Round, join = StrokeJoin.Round)
                )
            }
        }

        // Annotation toolbar — floating bottom bar
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 24.dp)
        ) {
            // Color picker row (shown on demand)
            if (showColorPicker) {
                ColorPickerRow(
                    selectedColor = selectedColor,
                    onColorSelected = { selectedColor = it; showColorPicker = false }
                )
                Spacer(Modifier.height(8.dp))
            }

            // Main toolbar
            Surface(
                color = Surface700.copy(alpha = 0.92f),
                shape = RoundedCornerShape(24.dp),
                tonalElevation = 4.dp,
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    DrawingTool.entries.forEach { tool ->
                        ToolButton(
                            icon = tool.icon,
                            label = tool.label,
                            selected = selectedTool == tool,
                            onClick = { selectedTool = tool }
                        )
                    }

                    Spacer(Modifier.width(8.dp))
                    Divider(modifier = Modifier.height(28.dp).width(1.dp), color = Color.White.copy(0.2f))
                    Spacer(Modifier.width(8.dp))

                    // Color swatch
                    IconButton(
                        onClick = { showColorPicker = !showColorPicker },
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(selectedColor)
                    ) {}

                    // Undo
                    IconButton(
                        onClick = { if (strokes.isNotEmpty()) strokes = strokes.dropLast(1) },
                        modifier = Modifier.size(36.dp)
                    ) {
                        Icon(Icons.Default.Undo, "Undo", tint = Color.White, modifier = Modifier.size(18.dp))
                    }

                    // Clear
                    IconButton(
                        onClick = { strokes = emptyList() },
                        modifier = Modifier.size(36.dp)
                    ) {
                        Icon(Icons.Default.Delete, "Clear", tint = Color.White, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun ToolButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    IconButton(
        onClick = onClick,
        modifier = Modifier
            .size(36.dp)
            .clip(RoundedCornerShape(8.dp))
            .background(if (selected) Brand400 else Color.Transparent)
    ) {
        Icon(icon, label, tint = Color.White, modifier = Modifier.size(18.dp))
    }
}

@Composable
private fun ColorPickerRow(
    selectedColor: Color,
    onColorSelected: (Color) -> Unit,
) {
    val palette = listOf(
        Color(0xFFFF4444), Color(0xFFFF8800), Color(0xFFFFDD00),
        Color(0xFF44DD44), Color(0xFF44AAFF), Color(0xFFAA44FF),
        Color(0xFFFFFFFF), Color(0xFF000000),
    )
    Surface(
        color = Surface700.copy(alpha = 0.92f),
        shape = RoundedCornerShape(20.dp),
    ) {
        Row(
            modifier = Modifier.padding(8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            palette.forEach { color ->
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(color)
                        .then(
                            if (color == selectedColor)
                                Modifier.padding(2.dp)
                                    .clip(CircleShape)
                                    .background(Color.White)
                            else Modifier
                        )
                        .pointerInput(Unit) {
                            detectDragGestures(onDragStart = { onColorSelected(color) }, onDrag = { _, _ -> })
                        }
                )
            }
        }
    }
}

enum class DrawingTool(
    val label: String,
    val icon: androidx.compose.ui.graphics.vector.ImageVector,
) {
    Pen("Pen", Icons.Default.Edit),
    Highlighter("Highlight", Icons.Default.BorderColor),
    Arrow("Arrow", Icons.Default.TrendingFlat),
    Eraser("Eraser", Icons.Default.AutoFixNormal),
}
