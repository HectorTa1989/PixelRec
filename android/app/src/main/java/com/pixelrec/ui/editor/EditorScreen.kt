package com.pixelrec.ui.editor

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pixelrec.ui.share.ShareBottomSheet
import com.pixelrec.ui.theme.*
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

// Social export presets — mirrors SocialExportPanel.tsx
private data class ExportPreset(
    val id: String,
    val name: String,
    val ratio: String,
    val resolution: String,
    val icon: String,
    val isPremium: Boolean,
)

private val EXPORT_PRESETS = listOf(
    ExportPreset("16_9",  "YouTube / LinkedIn", "16:9", "1920×1080", "▶", false),
    ExportPreset("9_16",  "TikTok / Reels",     "9:16", "1080×1920", "📱", true),
    ExportPreset("1_1",   "Instagram",          "1:1",  "1080×1080", "⬛", true),
    ExportPreset("4_3",   "Standard",           "4:3",  "1440×1080", "🖥", true),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditorScreen(
    recordingId: String,
    onBack: () -> Unit,
    onAIClick: () -> Unit,
    onShareClick: () -> Unit,
    onBillingClick: () -> Unit,
    vm: EditorViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val isPremium = vm.isPremium()
    val context = androidx.compose.ui.platform.LocalContext.current

    var showUpgradeDialog by remember { mutableStateOf(false) }
    var upgradeFeatureName by remember { mutableStateOf("") }
    
    var showInterstitial by remember { mutableStateOf(false) }
    var interstitialCountdown by remember { mutableIntStateOf(3) }
    var showExportSuccess by remember { mutableStateOf(false) }

    // Show Loom-style share sheet when cloud upload completes
    val shareUrl = state.shareUrl
    if (shareUrl != null) {
        ShareBottomSheet(
            shareUrl = shareUrl,
            viewCount = state.viewCount,
            isAiReady = state.isAiReady,
            isPremium = isPremium,
            embedCode = state.embedCode,
            onDismiss = { vm.dismissShare() },
            onUpgradeTap = onBillingClick,
        )
    }

    LaunchedEffect(recordingId) { vm.load(recordingId) }

    if (showUpgradeDialog) {
        AlertDialog(
            onDismissRequest = { showUpgradeDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Stars, contentDescription = null, tint = Brand400, modifier = Modifier.size(24.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Unlock VIP Features", color = TextPrimary, fontWeight = FontWeight.Bold)
                }
            },
            text = {
                Text(
                    text = "The feature '$upgradeFeatureName' is exclusive to PixelRec VIP & Pro users. Upgrade now to get 1080p/4K recordings, FaceCam overlays, no watermarks, cloud storage, and AI features!",
                    color = TextSecondary
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showUpgradeDialog = false
                        onBillingClick()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Brand400)
                ) {
                    Text("Upgrade Plan", color = Color.White)
                }
            },
            dismissButton = {
                TextButton(onClick = { showUpgradeDialog = false }) {
                    Text("Maybe Later", color = TextMuted)
                }
            },
            containerColor = Surface700
        )
    }

    if (showInterstitial) {
        Dialog(onDismissRequest = {}) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Surface900),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("Sponsored Ad", style = MaterialTheme.typography.titleMedium, color = TextSecondary)
                    Spacer(Modifier.height(32.dp))
                    Icon(Icons.Default.Stars, contentDescription = null, tint = Brand400, modifier = Modifier.size(72.dp))
                    Spacer(Modifier.height(16.dp))
                    Text("PixelRec Premium", style = MaterialTheme.typography.headlineMedium, color = TextPrimary, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Text("Ad ends in $interstitialCountdown seconds...", color = TextMuted)
                    
                    CircularProgressIndicator(color = Brand400, modifier = Modifier.padding(24.dp))
                }
            }
        }
        LaunchedEffect(showInterstitial) {
            if (showInterstitial) {
                interstitialCountdown = 3
                while (interstitialCountdown > 0) {
                    kotlinx.coroutines.delay(1000)
                    interstitialCountdown--
                }
                
                val localPath = state.recording?.rawUrl
                if (localPath != null && !localPath.startsWith("http")) {
                    MediaExporter.exportToGallery(context, localPath, state.recording?.title ?: "PixelRec Video")
                }
                
                showInterstitial = false
                showExportSuccess = true
            }
        }
    }

    if (showExportSuccess) {
        AlertDialog(
            onDismissRequest = { showExportSuccess = false },
            title = { Text("Export Successful", color = TextPrimary) },
            text = { Text("Video has been watermarked and saved to your device.", color = TextSecondary) },
            confirmButton = {
                Button(onClick = { showExportSuccess = false }, colors = ButtonDefaults.buttonColors(containerColor = Brand400)) {
                    Text("OK", color = Color.White)
                }
            },
            containerColor = Surface700
        )
    }

    Scaffold(
        containerColor = Surface800,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = state.recording?.title ?: "Editor",
                        color = TextPrimary,
                        maxLines = 1,
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TextPrimary)
                    }
                },
                actions = {
                    IconButton(onClick = {
                        if (isPremium) {
                            onAIClick()
                        } else {
                            upgradeFeatureName = "AI Transcript Viewer"
                            showUpgradeDialog = true
                        }
                    }) {
                        Icon(Icons.Default.AutoAwesome, contentDescription = "AI", tint = if (isPremium) AccentCyan else TextMuted)
                    }
                    IconButton(onClick = {
                        if (isPremium) {
                            onShareClick()
                        } else {
                            upgradeFeatureName = "Cloud Link Sharing"
                            showUpgradeDialog = true
                        }
                    }) {
                        Icon(Icons.Default.Share, contentDescription = "Share", tint = if (isPremium) Brand400 else TextMuted)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Surface800),
            )
        },
        bottomBar = {
            // Upload / Save bar
            Surface(color = Surface700, tonalElevation = 4.dp) {
                Column {
                    // Upload progress bar
                    val uploadProgress = state.uploadProgress
                    if (uploadProgress != null) {
                        Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text("Uploading to cloud…", color = TextSecondary, style = MaterialTheme.typography.labelSmall)
                                Text("$uploadProgress%", color = Brand400, style = MaterialTheme.typography.labelSmall)
                            }
                            Spacer(Modifier.height(4.dp))
                            LinearProgressIndicator(
                                progress = { uploadProgress / 100f },
                                modifier = Modifier.fillMaxWidth(),
                                color = Brand400,
                                trackColor = Surface600,
                            )
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = if (uploadProgress != null) 8.dp else 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        OutlinedButton(
                            onClick = {
                                if (isPremium) {
                                    vm.triggerAI(recordingId)
                                } else {
                                    upgradeFeatureName = "AI Smart Silence Trimmer"
                                    showUpgradeDialog = true
                                }
                            },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = if (isPremium) AccentCyan else TextMuted),
                            border = BorderStroke(1.dp, if (isPremium) AccentCyan.copy(alpha = 0.5f) else Surface500),
                        ) {
                            Icon(Icons.Default.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (isPremium) "AI Enhance" else "AI Trimmer (👑)")
                        }
                        Button(
                            onClick = {
                                if (isPremium) {
                                    vm.upload(recordingId)
                                } else {
                                    showInterstitial = true
                                }
                            },
                            enabled = uploadProgress == null,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Brand400),
                        ) {
                            if (uploadProgress != null) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    color = Color.White,
                                    strokeWidth = 2.dp
                                )
                            } else {
                                Icon(
                                    imageVector = if (isPremium) Icons.Default.CloudUpload else Icons.Default.Save,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            Spacer(Modifier.width(6.dp))
                            Text(if (isPremium) "Upload to Cloud" else "Export Video")
                        }
                    }
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState()),
        ) {
            // Watermark Warning for free tier
            if (!isPremium) {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = Error.copy(alpha = 0.15f)),
                    border = BorderStroke(1.dp, Error.copy(alpha = 0.4f))
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Warning, contentDescription = null, tint = Error)
                        Spacer(Modifier.width(12.dp))
                        Column {
                            Text("Watermark Active", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold), color = Error)
                            Text("A 'Created with PixelRec' watermark will be added to exported video. Upgrade to remove.", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                        }
                    }
                }
            }

            // Section: Export Preset Selector (gated)
            SectionHeader(title = "Social Export Presets", icon = Icons.Default.AspectRatio)
            ExportPresetSelector(
                selected = state.selectedPreset,
                onSelect = { presetId ->
                    val preset = EXPORT_PRESETS.firstOrNull { it.id == presetId }
                    if (preset != null) {
                        if (!preset.isPremium || isPremium) {
                            vm.selectPreset(presetId)
                        } else {
                            upgradeFeatureName = "${preset.name} Social Preset"
                            showUpgradeDialog = true
                        }
                    }
                },
                isPremium = isPremium
            )

            HorizontalDivider(color = Surface500, modifier = Modifier.padding(vertical = 8.dp))

            // Section: Title Edit
            SectionHeader(title = "Title", icon = Icons.Default.Title)
            OutlinedTextField(
                value = state.title,
                onValueChange = vm::updateTitle,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                singleLine = true,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = Brand400,
                    unfocusedBorderColor = Surface500,
                    focusedTextColor = TextPrimary,
                    unfocusedTextColor = TextPrimary,
                    focusedContainerColor = Surface700,
                    unfocusedContainerColor = Surface700,
                ),
            )

            Spacer(Modifier.height(16.dp))

            // Section: Status
            state.uploadProgress?.let { progress ->
                HorizontalDivider(color = Surface500, modifier = Modifier.padding(vertical = 8.dp))
                SectionHeader(title = "Uploading…", icon = Icons.Default.CloudUpload)
                LinearProgressIndicator(
                    progress = { progress / 100f },
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    color = Brand400,
                    trackColor = Surface500,
                )
                Text(
                    text = "$progress%",
                    style = MaterialTheme.typography.labelSmall,
                    color = TextMuted,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                )
            }

            // Simulated Banner Ad
            if (!isPremium) {
                AdMobBanner()
            }
        }
    }
}

@Composable
private fun AdMobBanner() {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(16.dp),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Surface700),
        border = BorderStroke(1.dp, Surface500)
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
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
private fun SectionHeader(title: String, icon: androidx.compose.ui.graphics.vector.ImageVector) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(icon, contentDescription = null, tint = Brand400, modifier = Modifier.size(18.dp))
        Text(title, style = MaterialTheme.typography.titleSmall, color = TextSecondary)
    }
}

@Composable
private fun ExportPresetSelector(selected: String, onSelect: (String) -> Unit, isPremium: Boolean) {
    Column(
        modifier = Modifier.padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        EXPORT_PRESETS.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { preset ->
                    val isSelected = preset.id == selected
                    Card(
                        modifier = Modifier
                            .weight(1f)
                            .clickable { onSelect(preset.id) },
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (isSelected) Brand700.copy(alpha = 0.5f) else Surface700
                        ),
                        border = BorderStroke(
                            1.dp,
                            if (isSelected) Brand400 else Surface500
                        ),
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(preset.icon, style = MaterialTheme.typography.titleMedium)
                                if (preset.isPremium && !isPremium) {
                                    Text("👑", fontSize = 12.sp)
                                }
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(
                                preset.name,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = if (isSelected) Brand300 else TextPrimary,
                            )
                            Text(
                                "${preset.ratio} · ${preset.resolution}",
                                style = MaterialTheme.typography.labelSmall,
                                color = TextMuted,
                            )
                        }
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}
