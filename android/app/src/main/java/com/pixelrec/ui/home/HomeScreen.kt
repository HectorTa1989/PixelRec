package com.pixelrec.ui.home

import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.pixelrec.data.api.models.Recording
import com.pixelrec.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    onRecordClick: () -> Unit,
    onRecordingClick: (String) -> Unit,
    onEditClick: (String) -> Unit,
    onAIClick: (String) -> Unit,
    onShareClick: (String) -> Unit,
    onBillingClick: () -> Unit,
    onSettingsClick: () -> Unit,
    vm: HomeViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()

    Scaffold(
        containerColor = Surface800,
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        // Gradient logo text
                        Text(
                            text = "Pixel",
                            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                            color = TextPrimary,
                        )
                        Text(
                            text = "Rec",
                            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                            color = Brand400,
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Surface800),
                actions = {
                    IconButton(onClick = onBillingClick) {
                        Icon(Icons.Default.Stars, contentDescription = "Upgrade", tint = Brand400)
                    }
                    IconButton(onClick = onSettingsClick) {
                        Icon(Icons.Default.Settings, contentDescription = "Settings", tint = TextSecondary)
                    }
                },
            )
        },
        floatingActionButton = {
            // Record FAB with gradient background
            Box(
                modifier = Modifier
                    .size(64.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(
                        Brush.linearGradient(listOf(Brand400, AccentIndigo))
                    )
                    .clickable(onClick = onRecordClick),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Default.FiberManualRecord,
                    contentDescription = "Start Recording",
                    tint = Color.White,
                    modifier = Modifier.size(28.dp),
                )
            }
        },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            val isPremium = vm.isPremium()
            when {
                state.isLoading && state.recordings.isEmpty() -> {
                    CircularProgressIndicator(
                        modifier = Modifier.align(Alignment.Center),
                        color = Brand400,
                    )
                }
                state.recordings.isEmpty() -> EmptyState(onRecordClick)
                else -> RecordingsList(
                    recordings = state.recordings,
                    isRefreshing = state.isLoading,
                    onRefresh = vm::refresh,
                    onRecordingClick = onRecordingClick,
                    onEditClick = onEditClick,
                    onAIClick = onAIClick,
                    onShareClick = onShareClick,
                    onDeleteClick = vm::delete,
                    isPremium = isPremium,
                )
            }
        }
    }
}

// ── Recordings List ───────────────────────────────────────────────────────────

@Composable
private fun AdMobBanner() {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Surface700),
        border = BorderStroke(1.dp, Surface500)
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Brand400),
                contentAlignment = Alignment.Center
            ) {
                Text("Ad", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text("GamerHeadphones.com", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold), color = TextPrimary)
                Text("Get 20% off with coupon PIXELREC20", style = MaterialTheme.typography.bodySmall, color = TextMuted)
            }
            Button(
                onClick = {},
                colors = ButtonDefaults.buttonColors(containerColor = AccentIndigo),
                shape = RoundedCornerShape(8.dp),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
            ) {
                Text("Shop", fontSize = 11.sp, color = Color.White)
            }
        }
    }
}

@Composable
private fun RecordingsList(
    recordings: List<Recording>,
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    onRecordingClick: (String) -> Unit,
    onEditClick: (String) -> Unit,
    onAIClick: (String) -> Unit,
    onShareClick: (String) -> Unit,
    onDeleteClick: (String) -> Unit,
    isPremium: Boolean,
) {
    // Pull-to-refresh via LazyColumn scroll
    LazyColumn(
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            // Stats header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "${recordings.size} recordings",
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextMuted,
                )
                if (isRefreshing) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), color = Brand400, strokeWidth = 2.dp)
                }
            }
        }

        if (!isPremium) {
            item {
                AdMobBanner()
            }
        }

        items(recordings, key = { it.id }) { recording ->
            RecordingCard(
                recording = recording,
                onClick = { onRecordingClick(recording.id) },
                onEditClick = { onEditClick(recording.id) },
                onAIClick = { onAIClick(recording.id) },
                onShareClick = { onShareClick(recording.id) },
                onDeleteClick = { onDeleteClick(recording.id) },
            )
        }

        item { Spacer(Modifier.height(80.dp)) }  // FAB clearance
    }
}

// ── Recording Card ────────────────────────────────────────────────────────────

@Composable
private fun RecordingCard(
    recording: Recording,
    onClick: () -> Unit,
    onEditClick: () -> Unit,
    onAIClick: () -> Unit,
    onShareClick: () -> Unit,
    onDeleteClick: () -> Unit,
) {
    var showMenu by remember { mutableStateOf(false) }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Surface700),
        border = BorderStroke(1.dp, Surface500),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Row(modifier = Modifier.padding(12.dp)) {
            // Thumbnail
            Box(
                modifier = Modifier
                    .size(80.dp, 56.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Surface600),
                contentAlignment = Alignment.Center,
            ) {
                if (recording.thumbnailUrl != null) {
                    AsyncImage(
                        model = recording.thumbnailUrl,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    Icon(Icons.Default.VideoCameraBack, contentDescription = null, tint = TextMuted)
                }

                // Status badge
                StatusBadge(
                    status = recording.status,
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(4.dp),
                )
            }

            Spacer(Modifier.width(12.dp))

            // Info
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = recording.title,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = TextPrimary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(4.dp))
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = formatDuration(recording.durationMs),
                        style = MaterialTheme.typography.labelSmall,
                        color = TextMuted,
                    )
                    if (recording.viewCount > 0) {
                        Text("·", color = TextMuted, fontSize = 10.sp)
                        Icon(Icons.Default.Visibility, contentDescription = null,
                            tint = TextMuted, modifier = Modifier.size(12.dp))
                        Text(
                            text = "${recording.viewCount}",
                            style = MaterialTheme.typography.labelSmall,
                            color = TextMuted,
                        )
                    }
                    if (recording.aiMetadata?.script != null) {
                        Text("·", color = TextMuted, fontSize = 10.sp)
                        Icon(Icons.Default.AutoAwesome, contentDescription = null,
                            tint = Brand400, modifier = Modifier.size(12.dp))
                    }
                }
            }

            // Overflow menu
            Box {
                IconButton(onClick = { showMenu = true }) {
                    Icon(Icons.Default.MoreVert, contentDescription = "Menu", tint = TextSecondary)
                }
                DropdownMenu(
                    expanded = showMenu,
                    onDismissRequest = { showMenu = false },
                    modifier = Modifier.background(Surface600),
                ) {
                    DropdownMenuItem(
                        text = { Text("Edit", color = TextPrimary) },
                        leadingIcon = { Icon(Icons.Default.Edit, contentDescription = null, tint = Brand400) },
                        onClick = { showMenu = false; onEditClick() },
                    )
                    DropdownMenuItem(
                        text = { Text("AI Enhance", color = TextPrimary) },
                        leadingIcon = { Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = AccentCyan) },
                        onClick = { showMenu = false; onAIClick() },
                    )
                    DropdownMenuItem(
                        text = { Text("Share", color = TextPrimary) },
                        leadingIcon = { Icon(Icons.Default.Share, contentDescription = null, tint = Brand300) },
                        onClick = { showMenu = false; onShareClick() },
                    )
                    HorizontalDivider(color = Surface500)
                    DropdownMenuItem(
                        text = { Text("Delete", color = Error) },
                        leadingIcon = { Icon(Icons.Default.Delete, contentDescription = null, tint = Error) },
                        onClick = { showMenu = false; onDeleteClick() },
                    )
                }
            }
        }
    }
}

// ── Status Badge ──────────────────────────────────────────────────────────────

@Composable
private fun StatusBadge(status: String, modifier: Modifier = Modifier) {
    val (color, label) = when (status) {
        "ready"      -> Success to null
        "processing" -> Warning to "AI"
        "uploading"  -> Info to "↑"
        "failed"     -> Error to "!"
        else         -> Color.Transparent to null
    }
    if (label != null) {
        Surface(
            modifier = modifier,
            shape = RoundedCornerShape(4.dp),
            color = color.copy(alpha = 0.9f),
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = Color.White,
                modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp),
            )
        }
    }
}

// ── Empty State ───────────────────────────────────────────────────────────────

@Composable
private fun EmptyState(onRecordClick: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(
            modifier = Modifier
                .size(80.dp)
                .clip(RoundedCornerShape(24.dp))
                .background(Brush.linearGradient(listOf(Brand700, Surface600))),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Default.Videocam, contentDescription = null,
                tint = Brand400, modifier = Modifier.size(40.dp))
        }
        Spacer(Modifier.height(20.dp))
        Text("No recordings yet", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Tap the button below to start your first screen recording",
            style = MaterialTheme.typography.bodyMedium,
            color = TextMuted,
            modifier = Modifier.padding(horizontal = 40.dp),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
        Spacer(Modifier.height(24.dp))
        Button(
            onClick = onRecordClick,
            colors = ButtonDefaults.buttonColors(containerColor = Brand400),
            shape = RoundedCornerShape(12.dp),
        ) {
            Icon(Icons.Default.FiberManualRecord, contentDescription = null, tint = Color.White)
            Spacer(Modifier.width(8.dp))
            Text("Start Recording", color = Color.White)
        }
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

private fun formatDuration(ms: Long): String {
    val totalSec = ms / 1000
    val min = totalSec / 60
    val sec = totalSec % 60
    return if (min > 0) "${min}m ${sec}s" else "${sec}s"
}
