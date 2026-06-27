package com.pixelrec.ui.share

import androidx.compose.animation.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ClipboardManager
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pixelrec.ui.theme.*

/**
 * ShareBottomSheet — Loom-style cloud share panel.
 *
 * Shown after a successful cloud upload. Features:
 *  - Shareable cloud link with one-tap copy
 *  - Share via Android share intent
 *  - Viewer analytics (views, watch time, CTA clicks)
 *  - Embed code snippet (premium only)
 *  - AI transcription status badge
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShareBottomSheet(
    shareUrl: String,
    viewCount: Int = 0,
    isAiReady: Boolean = false,
    isPremium: Boolean = false,
    embedCode: String? = null,
    onDismiss: () -> Unit,
    onUpgradeTap: () -> Unit = {},
) {
    val clipboardManager: ClipboardManager = LocalClipboardManager.current
    val context = LocalContext.current
    var copied by remember { mutableStateOf(false) }
    var showEmbed by remember { mutableStateOf(false) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Surface800,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        dragHandle = {
            Box(
                modifier = Modifier
                    .padding(top = 12.dp)
                    .size(40.dp, 4.dp)
                    .clip(RoundedCornerShape(2.dp))
                    .background(Surface500)
            )
        }
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 24.dp, vertical = 16.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(
                            Brush.linearGradient(listOf(Brand400, Color(0xFF7C3AED)))
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Default.Link, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                }
                Spacer(Modifier.width(12.dp))
                Column {
                    Text("Recording Shared!", color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    Text("Link is live and ready to share", color = TextSecondary, fontSize = 13.sp)
                }
            }

            HorizontalDivider(color = Surface600)

            // Share link row
            Surface(
                color = Surface700,
                shape = RoundedCornerShape(12.dp),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = shareUrl,
                        color = Brand400,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(8.dp))
                    AnimatedContent(targetState = copied, label = "copy") { isCopied ->
                        if (isCopied) {
                            Icon(Icons.Default.Check, "Copied", tint = Color(0xFF4ADE80), modifier = Modifier.size(20.dp))
                        } else {
                            Icon(
                                Icons.Default.ContentCopy, "Copy",
                                tint = TextSecondary,
                                modifier = Modifier
                                    .size(20.dp)
                                    .clickable {
                                        clipboardManager.setText(AnnotatedString(shareUrl))
                                        copied = true
                                    }
                            )
                        }
                    }
                }
            }

            // Action buttons
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(
                    onClick = {
                        clipboardManager.setText(AnnotatedString(shareUrl))
                        copied = true
                    },
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = Brand400),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Default.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Copy Link")
                }
                OutlinedButton(
                    onClick = {
                        val intent = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(android.content.Intent.EXTRA_TEXT, shareUrl)
                        }
                        context.startActivity(android.content.Intent.createChooser(intent, "Share recording via"))
                    },
                    modifier = Modifier.weight(1f),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Surface500),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp), tint = TextPrimary)
                    Spacer(Modifier.width(6.dp))
                    Text("Share via…", color = TextPrimary)
                }
            }

            HorizontalDivider(color = Surface600)

            // Analytics row
            Text("Viewer Analytics", color = TextSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                AnalyticChip(Icons.Default.Visibility, "$viewCount", "views")
                AnalyticChip(Icons.Default.Psychology, if (isAiReady) "Ready" else "Processing", "AI captions")
            }

            // Embed code (premium)
            if (isPremium && embedCode != null) {
                TextButton(
                    onClick = { showEmbed = !showEmbed },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(if (showEmbed) Icons.Default.ExpandLess else Icons.Default.ExpandMore, null, tint = TextSecondary)
                    Spacer(Modifier.width(4.dp))
                    Text("Embed Code", color = TextSecondary, fontSize = 13.sp)
                }
                AnimatedVisibility(visible = showEmbed) {
                    Surface(
                        color = Surface700,
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = embedCode,
                            color = Color(0xFF86EFAC),
                            fontSize = 10.sp,
                            fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }
            } else if (!isPremium) {
                // Upsell embed code
                Surface(
                    color = Surface700,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onUpgradeTap() }
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Code, null, tint = Brand400, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("Embed Code", color = TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text("Upgrade to embed your video anywhere", color = TextSecondary, fontSize = 11.sp)
                        }
                        Icon(Icons.Default.ChevronRight, null, tint = TextMuted, modifier = Modifier.size(18.dp))
                    }
                }
            }

            Spacer(Modifier.height(8.dp))
        }
    }
}

@Composable
private fun AnalyticChip(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    value: String,
    label: String,
) {
    Surface(
        color = Surface700,
        shape = RoundedCornerShape(10.dp),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(icon, contentDescription = null, tint = Brand400, modifier = Modifier.size(16.dp))
            Column {
                Text(value, color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(label, color = TextSecondary, fontSize = 10.sp)
            }
        }
    }
}
