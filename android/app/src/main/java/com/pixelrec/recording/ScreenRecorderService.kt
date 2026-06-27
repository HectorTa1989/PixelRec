package com.pixelrec.recording

import android.app.*
import android.content.Context
import android.content.Intent
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.MediaRecorder
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Binder
import android.os.Build
import android.os.IBinder
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import com.pixelrec.MainActivity
import com.pixelrec.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.File
import java.text.SimpleDateFormat
import java.util.*

/**
 * ScreenRecorderService — MediaProjection-based screen recording.
 *
 * Runs as a foreground service (type: mediaProjection | microphone | camera).
 * The calling Activity must obtain MediaProjection consent via
 * MediaProjectionManager.createScreenCaptureIntent() before binding.
 *
 * Output: MP4 file in app-internal files/recordings/ directory.
 * The file path is exposed via [recordingState] for the upload flow.
 */
class ScreenRecorderService : Service() {

    private val binder = LocalBinder()

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var mediaRecorder: MediaRecorder? = null

    private val _recordingState = MutableStateFlow<RecordingState>(RecordingState.Idle)
    val recordingState: StateFlow<RecordingState> = _recordingState.asStateFlow()

    // ── Binder ────────────────────────────────────────────────────────────────

    inner class LocalBinder : Binder() {
        fun getService(): ScreenRecorderService = this@ScreenRecorderService
    }

    override fun onBind(intent: Intent?): IBinder = binder

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Do not call startForeground here immediately since we don't have the MediaProjection token yet.
        // It will be promoted to foreground in startRecording() when capture begins.
        return START_STICKY
    }

    override fun onDestroy() {
        stopRecordingInternal()
        super.onDestroy()
    }

    // ── Public API ────────────────────────────────────────────────────────────

    /**
     * Begin recording. Call after receiving MediaProjection consent.
     *
     * @param resultCode      — from Activity.onActivityResult (MediaProjection consent)
     * @param data            — from Activity.onActivityResult (MediaProjection consent)
     * @param includeMic      — capture microphone audio
     * @param videoResolution — resolution limit (720p, 1080p, 4K)
     * @param videoFrameRate  — frames per second (30, 60, 120)
     * @param videoBitrate    — custom encoding bitrate (bps)
     * @param losslessAudio   — enable high quality / FLAC audio
     */
    fun startRecording(
        resultCode: Int,
        data: Intent,
        includeMic: Boolean = true,
        videoResolution: String = "720p",
        videoFrameRate: Int = 30,
        videoBitrate: Int = 6_000_000,
        losslessAudio: Boolean = false,
    ) {
        if (_recordingState.value is RecordingState.Recording) return

        // Promote to foreground service with appropriate flags on Android 10+
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            var typeFlags = android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            if (includeMic) {
                typeFlags = typeFlags or android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            }
            startForeground(NOTIFICATION_ID, buildNotification(), typeFlags)
        } else {
            startForeground(NOTIFICATION_ID, buildNotification())
        }

        val projectionManager =
            getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        mediaProjection = projectionManager.getMediaProjection(resultCode, data)

        val metrics = getDisplayMetrics()
        val (width, height) = getTargetResolution(metrics, videoResolution)
        val outputFile = createOutputFile()
        
        val recorder = buildMediaRecorder(
            metrics = metrics,
            outputFile = outputFile,
            includeMic = includeMic,
            videoResolution = videoResolution,
            videoFrameRate = videoFrameRate,
            videoBitrate = videoBitrate,
            losslessAudio = losslessAudio
        )

        virtualDisplay = mediaProjection!!.createVirtualDisplay(
            "PixelRecCapture",
            width, height, metrics.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            recorder.surface,
            null, null,
        )

        recorder.start()
        mediaRecorder = recorder

        _recordingState.value = RecordingState.Recording(
            filePath = outputFile.absolutePath,
            startedAt = System.currentTimeMillis(),
        )
    }

    /** Stop recording and finalize the MP4 file. Returns the output file path. */
    fun stopRecording(): String? {
        val state = _recordingState.value as? RecordingState.Recording ?: return null
        stopRecordingInternal()
        _recordingState.value = RecordingState.Stopped(filePath = state.filePath)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
        return state.filePath
    }

    // ── Internal ──────────────────────────────────────────────────────────────

    private fun getTargetResolution(metrics: DisplayMetrics, resolution: String): Pair<Int, Int> {
        val screenWidth = metrics.widthPixels
        val screenHeight = metrics.heightPixels
        val isPortrait = screenWidth < screenHeight
        val shortDim = if (isPortrait) screenWidth else screenHeight
        val longDim = if (isPortrait) screenHeight else screenWidth
        val ratio = longDim.toFloat() / shortDim.toFloat()

        val targetShort = when (resolution) {
            "720p" -> 720
            "1080p" -> 1080
            "4K" -> 2160
            else -> shortDim
        }

        if (targetShort >= shortDim) {
            return Pair(screenWidth, screenHeight)
        }

        val targetLong = (targetShort * ratio).toInt()
        val w = (if (isPortrait) targetShort else targetLong) / 2 * 2
        val h = (if (isPortrait) targetLong else targetShort) / 2 * 2
        return Pair(w, h)
    }

    private fun stopRecordingInternal() {
        try {
            mediaRecorder?.apply {
                stop()
                release()
            }
        } catch (_: Exception) { /* ignore if already stopped */ }
        mediaRecorder = null

        virtualDisplay?.release()
        virtualDisplay = null

        mediaProjection?.stop()
        mediaProjection = null
    }

    private fun buildMediaRecorder(
        metrics: DisplayMetrics,
        outputFile: File,
        includeMic: Boolean,
        videoResolution: String,
        videoFrameRate: Int,
        videoBitrate: Int,
        losslessAudio: Boolean,
    ): MediaRecorder {
        val (width, height) = getTargetResolution(metrics, videoResolution)
        
        @Suppress("DEPRECATION")
        val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(this)
        } else {
            MediaRecorder()
        }
        return recorder.apply {
            if (includeMic) {
                setAudioSource(MediaRecorder.AudioSource.MIC)
            }
            setVideoSource(MediaRecorder.VideoSource.SURFACE)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)

            if (includeMic) {
                if (losslessAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    setAudioEncoder(7) // MediaRecorder.AudioEncoder.FLAC is 7 on API 29+
                    setAudioSamplingRate(48000)
                } else {
                    setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                    setAudioSamplingRate(44100)
                    setAudioEncodingBitRate(if (losslessAudio) 320_000 else 128_000)
                }
            }

            setVideoEncoder(MediaRecorder.VideoEncoder.H264)
            setVideoSize(width, height)
            setVideoEncodingBitRate(videoBitrate)
            setVideoFrameRate(videoFrameRate)

            setOutputFile(outputFile.absolutePath)
            prepare()
        }
    }

    private fun getDisplayMetrics(): DisplayMetrics {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        return DisplayMetrics().also {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                wm.currentWindowMetrics.bounds.let { b ->
                    it.widthPixels = b.width()
                    it.heightPixels = b.height()
                    it.densityDpi = resources.displayMetrics.densityDpi
                }
            } else {
                @Suppress("DEPRECATION")
                wm.defaultDisplay.getMetrics(it)
            }
        }
    }

    private fun createOutputFile(): File {
        val dir = File(filesDir, "recordings").also { it.mkdirs() }
        val timestamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.getDefault()).format(Date())
        return File(dir, "pixelrec_$timestamp.mp4")
    }

    // ── Notification ──────────────────────────────────────────────────────────

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Screen Recording",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "PixelRec is recording your screen"
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java)
                .createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val stopIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).apply {
                action = ACTION_STOP_RECORDING
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Recording in progress")
            .setContentText("Tap to return to PixelRec")
            .setSmallIcon(R.drawable.ic_record)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(R.drawable.ic_stop, "Stop", stopIntent)
            .build()
    }

    companion object {
        const val NOTIFICATION_ID = 1001
        const val CHANNEL_ID = "pixelrec_recording"
        const val ACTION_STOP_RECORDING = "com.pixelrec.STOP_RECORDING"
    }
}

// ── State ─────────────────────────────────────────────────────────────────────

sealed class RecordingState {
    data object Idle : RecordingState()
    data class Recording(
        val filePath: String,
        val startedAt: Long,
    ) : RecordingState()
    data class Stopped(val filePath: String) : RecordingState()
    data class Error(val message: String) : RecordingState()
}
