package com.pixelrec.ui.record

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.media.projection.MediaProjectionManager
import android.os.IBinder
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.*
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.foundation.*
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
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pixelrec.recording.RecordingState
import com.pixelrec.recording.ScreenRecorderService
import com.pixelrec.ui.theme.*
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RecordScreen(
    onRecordingComplete: (recordingId: String) -> Unit,
    onBack: () -> Unit,
    onBillingClick: () -> Unit,
    vm: RecordViewModel = hiltViewModel(),
) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val isPremium = vm.isPremium()

    var showUpgradeDialog by remember { mutableStateOf(false) }
    var upgradeFeatureName by remember { mutableStateOf("") }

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
                    text = "The feature '$upgradeFeatureName' is exclusive to PixelRec VIP & Pro users. Upgrade now to get 1080p/4K recordings, FaceCam overlays, no watermarks, cloud storage, and advanced quality controls!",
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

    // Bind to ScreenRecorderService
    var recorderService by remember { mutableStateOf<ScreenRecorderService?>(null) }
    val connection = remember {
        object : ServiceConnection {
            override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
                recorderService = (binder as ScreenRecorderService.LocalBinder).getService()
            }
            override fun onServiceDisconnected(name: ComponentName?) { recorderService = null }
        }
    }

    DisposableEffect(Unit) {
        val intent = Intent(context, ScreenRecorderService::class.java)
        context.startService(intent)
        context.bindService(intent, connection, Context.BIND_AUTO_CREATE)
        onDispose { context.unbindService(connection) }
    }

    // Observe recording state from service
    val recordingState by recorderService?.recordingState?.collectAsStateWithLifecycle(RecordingState.Idle)
        ?: remember { mutableStateOf(RecordingState.Idle) }

    // Handle stop → navigate to editor
    LaunchedEffect(recordingState) {
        if (recordingState is RecordingState.Stopped) {
            val filePath = (recordingState as RecordingState.Stopped).filePath
            vm.onRecordingStopped(filePath) { recordingId ->
                onRecordingComplete(recordingId)
            }
        }
    }

    // MediaProjection permission launcher
    val projectionManager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    val projectionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            recorderService?.startRecording(
                resultCode = result.resultCode,
                data = result.data!!,
                includeMic = state.includeMic,
                videoResolution = state.selectedResolution,
                videoFrameRate = state.selectedFramerate,
                videoBitrate = state.selectedBitrateMbps * 1_000_000,
                losslessAudio = state.losslessAudio,
            )
        }
    }

    val permissionsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        val micGranted = permissions[android.Manifest.permission.RECORD_AUDIO] ?: false
        val cameraGranted = permissions[android.Manifest.permission.CAMERA] ?: false
        
        val micRequired = state.includeMic
        val cameraRequired = state.includeWebcam
        
        val micOk = !micRequired || micGranted
        val cameraOk = !cameraRequired || cameraGranted
        
        if (micOk && cameraOk) {
            projectionLauncher.launch(projectionManager.createScreenCaptureIntent())
        } else {
            android.widget.Toast.makeText(context, "Microphone and Camera permissions are required to record.", android.widget.Toast.LENGTH_LONG).show()
        }
    }

    Scaffold(
        containerColor = Surface800,
        topBar = {
            TopAppBar(
                title = { Text("New Recording", color = TextPrimary) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TextPrimary)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Surface800),
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(Modifier.height(16.dp))

            // Recording toggle options
            if (recordingState is RecordingState.Idle || recordingState is RecordingState.Stopped) {
                // Setup Options
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Recording Options", style = MaterialTheme.typography.titleMedium, color = TextSecondary)

                    OptionToggleCard(
                        icon = Icons.Default.Mic,
                        title = "Microphone",
                        subtitle = "Capture your voice",
                        enabled = state.includeMic,
                        onToggle = vm::toggleMic,
                    )
                    OptionToggleCard(
                        icon = Icons.Default.Videocam,
                        title = "Webcam Overlay",
                        subtitle = "Picture-in-picture face cam",
                        enabled = state.includeWebcam,
                        onToggle = {
                            if (isPremium) {
                                vm.toggleWebcam()
                            } else {
                                upgradeFeatureName = "FaceCam Webcam Overlay"
                                showUpgradeDialog = true
                            }
                        },
                        trailingLabel = if (!isPremium) "👑 VIP" else null
                    )
                }

                Spacer(Modifier.height(24.dp))
                Text("Quality Settings (Quality Purists)", style = MaterialTheme.typography.titleMedium, color = TextSecondary, modifier = Modifier.align(Alignment.Start))
                Spacer(Modifier.height(12.dp))

                // Resolution Selector
                Card(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Surface700),
                    border = BorderStroke(1.dp, Surface500)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Resolution", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = TextPrimary)
                            Text(state.selectedResolution, style = MaterialTheme.typography.bodySmall, color = Brand300)
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf("720p", "1080p", "4K").forEach { res ->
                                val isSelected = state.selectedResolution == res
                                val isPremiumRes = res != "720p"
                                Button(
                                    onClick = {
                                        if (!isPremiumRes || isPremium) {
                                            vm.setResolution(res)
                                        } else {
                                            upgradeFeatureName = "$res Recording"
                                            showUpgradeDialog = true
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(8.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (isSelected) Brand400 else Surface600
                                    )
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(res, color = if (isSelected) Color.White else TextPrimary, fontSize = 11.sp)
                                        if (isPremiumRes) {
                                            Spacer(Modifier.width(2.dp))
                                            Text("👑", fontSize = 9.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Framerate Selector
                Card(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Surface700),
                    border = BorderStroke(1.dp, Surface500)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Frame Rate Lock", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = TextPrimary)
                            Text("${state.selectedFramerate} FPS", style = MaterialTheme.typography.bodySmall, color = Brand300)
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf(30, 60, 120).forEach { fps ->
                                val isSelected = state.selectedFramerate == fps
                                val isPremiumFps = fps != 30
                                Button(
                                    onClick = {
                                        if (!isPremiumFps || isPremium) {
                                            vm.setFramerate(fps)
                                        } else {
                                            upgradeFeatureName = "$fps fps Lock"
                                            showUpgradeDialog = true
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(8.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (isSelected) Brand400 else Surface600
                                    )
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text("${fps} fps", color = if (isSelected) Color.White else TextPrimary, fontSize = 11.sp)
                                        if (isPremiumFps) {
                                            Spacer(Modifier.width(2.dp))
                                            Text("👑", fontSize = 9.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Bitrate Slider
                Card(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Surface700),
                    border = BorderStroke(1.dp, Surface500)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Custom Bitrate Slider", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = TextPrimary)
                                Spacer(Modifier.width(4.dp))
                                Text("👑", fontSize = 12.sp)
                            }
                            Text("${state.selectedBitrateMbps} Mbps", style = MaterialTheme.typography.bodySmall, color = Brand300)
                        }
                        Spacer(Modifier.height(8.dp))
                        Slider(
                            value = state.selectedBitrateMbps.toFloat(),
                            onValueChange = {
                                if (isPremium) {
                                    vm.setBitrate(it.toInt())
                                } else {
                                    upgradeFeatureName = "Custom Bitrate Slider"
                                    showUpgradeDialog = true
                                }
                            },
                            valueRange = 1f..50f,
                            steps = 49,
                            colors = SliderDefaults.colors(
                                thumbColor = Brand400,
                                activeTrackColor = Brand400,
                                inactiveTrackColor = Surface600
                            )
                        )
                    }
                }

                // Lossless Audio toggle
                Card(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Surface700),
                    border = BorderStroke(1.dp, Surface500)
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Mic, contentDescription = null, tint = Brand400, modifier = Modifier.size(24.dp))
                        Spacer(Modifier.width(16.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Lossless Audio Capture", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = TextPrimary)
                                Spacer(Modifier.width(4.dp))
                                Text("👑", fontSize = 12.sp)
                            }
                            Text("Capture raw studio sound (FLAC)", style = MaterialTheme.typography.bodySmall, color = TextMuted)
                        }
                        Switch(
                            checked = state.losslessAudio,
                            onCheckedChange = {
                                if (isPremium) {
                                    vm.toggleLosslessAudio()
                                } else {
                                    upgradeFeatureName = "Lossless Audio"
                                    showUpgradeDialog = true
                                }
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.White,
                                checkedTrackColor = Brand400,
                                uncheckedTrackColor = Surface500,
                            )
                        )
                    }
                }

                Spacer(Modifier.height(32.dp))
                RecordButton(
                    isRecording = false,
                    onClick = {
                        val permissionsToRequest = mutableListOf<String>()
                        if (state.includeMic && context.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                            permissionsToRequest.add(android.Manifest.permission.RECORD_AUDIO)
                        }
                        if (state.includeWebcam && context.checkSelfPermission(android.Manifest.permission.CAMERA) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                            permissionsToRequest.add(android.Manifest.permission.CAMERA)
                        }
                        
                        if (permissionsToRequest.isEmpty()) {
                            projectionLauncher.launch(projectionManager.createScreenCaptureIntent())
                        } else {
                            permissionsLauncher.launch(permissionsToRequest.toTypedArray())
                        }
                    }
                )
            } else if (recordingState is RecordingState.Recording) {
                Box(modifier = Modifier.fillMaxSize()) {
                    RecordingActiveUI(
                        startedAt = (recordingState as RecordingState.Recording).startedAt,
                        onStop = { recorderService?.stopRecording() },
                    )

                    // FaceCam PiP overlay — shown when webcam is enabled
                    if (state.includeWebcam) {
                        FaceCamOverlay(
                            isRecording = true,
                            modifier = Modifier
                                .padding(16.dp)
                                .align(Alignment.TopEnd)
                        )
                    }

                    // Drawing annotation overlay — full screen transparent canvas
                    DrawingAnnotationOverlay(modifier = Modifier.fillMaxSize())
                }
            }

            Spacer(Modifier.height(48.dp))
        }
    }
}

// ── Setup Options ─────────────────────────────────────────────────────────────

@Composable
private fun OptionToggleCard(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    enabled: Boolean,
    onToggle: () -> Unit,
    trailingLabel: String? = null,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = if (enabled) Brand700.copy(alpha = 0.4f) else Surface700),
        border = BorderStroke(1.dp, if (enabled) Brand400.copy(alpha = 0.6f) else Surface500),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(icon, contentDescription = null, tint = if (enabled) Brand400 else TextMuted, modifier = Modifier.size(24.dp))
            Spacer(Modifier.width(16.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = TextPrimary)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = TextMuted)
            }
            if (trailingLabel != null) {
                Text(
                    text = trailingLabel,
                    color = Brand300,
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                    modifier = Modifier
                        .clickable { onToggle() }
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                )
            } else {
                Switch(
                    checked = enabled,
                    onCheckedChange = { onToggle() },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.White,
                        checkedTrackColor = Brand400,
                        uncheckedTrackColor = Surface500,
                    ),
                )
            }
        }
    }
}

// ── Record Button ─────────────────────────────────────────────────────────────

@Composable
private fun RecordButton(isRecording: Boolean, onClick: () -> Unit) {
    Box(contentAlignment = Alignment.Center) {
        Box(
            modifier = Modifier
                .size(100.dp)
                .clip(CircleShape)
                .background(RecordRed.copy(alpha = 0.15f))
        )
        Box(
            modifier = Modifier
                .size(80.dp)
                .clip(CircleShape)
                .background(RecordRed.copy(alpha = 0.25f))
                .clickable(onClick = onClick),
            contentAlignment = Alignment.Center,
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .clip(CircleShape)
                    .background(RecordRed),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Default.FiberManualRecord, contentDescription = "Record",
                    tint = Color.White, modifier = Modifier.size(28.dp))
            }
        }
    }
    Spacer(Modifier.height(12.dp))
    Text("Tap to record", style = MaterialTheme.typography.bodyMedium, color = TextMuted)
}

// ── Active Recording UI ───────────────────────────────────────────────────────

@Composable
private fun RecordingActiveUI(startedAt: Long, onStop: () -> Unit) {
    var elapsed by remember { mutableLongStateOf(0L) }
    LaunchedEffect(Unit) {
        while (true) {
            elapsed = System.currentTimeMillis() - startedAt
            delay(1000)
        }
    }

    Column(
        modifier = Modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(
            modifier = Modifier.size(12.dp).clip(CircleShape).background(RecordRed)
        )
        Spacer(Modifier.height(16.dp))
        Text(
            text = formatElapsed(elapsed),
            style = MaterialTheme.typography.displayMedium.copy(fontWeight = FontWeight.Bold),
            color = TextPrimary,
        )
        Spacer(Modifier.height(8.dp))
        Text("Recording in progress", style = MaterialTheme.typography.bodyMedium, color = TextMuted)
        Spacer(Modifier.height(48.dp))

        Button(
            onClick = onStop,
            colors = ButtonDefaults.buttonColors(containerColor = RecordRed),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.height(52.dp).fillMaxWidth(0.5f),
        ) {
            Icon(Icons.Default.Stop, contentDescription = null, tint = Color.White)
            Spacer(Modifier.width(8.dp))
            Text("Stop", color = Color.White, fontWeight = FontWeight.SemiBold)
        }
    }
}

private fun formatElapsed(ms: Long): String {
    val totalSec = ms / 1000
    val h = totalSec / 3600
    val m = (totalSec % 3600) / 60
    val s = totalSec % 60
    return if (h > 0) "%02d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}
