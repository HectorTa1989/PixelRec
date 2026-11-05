package com.pixelrec.recording

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageProxy
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.selfie.SelfieSegmenterOptions
import com.google.mlkit.vision.segmentation.Segmentation
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * WebcamSegmentation — real-time background blur/removal for the webcam overlay.
 *
 * Functional equivalent of the desktop's [useWebcamBackground.ts] hook using
 * ML Kit Selfie Segmentation instead of MediaPipe.
 *
 * Modes:
 *   NONE   — pass-through (no processing)
 *   BLUR   — Gaussian blur applied to background pixels
 *   REMOVE — Background replaced with a solid color
 *
 * Usage: Call [processFrame] on each camera frame from CameraX ImageAnalysis.
 */
@androidx.annotation.OptIn(markerClass = [ExperimentalGetImage::class])
class WebcamSegmentation(context: Context) {

    enum class Mode { NONE, BLUR, REMOVE }

    private val segmenter = Segmentation.getClient(
        SelfieSegmenterOptions.Builder()
            .setDetectorMode(SelfieSegmenterOptions.STREAM_MODE)
            .enableRawSizeMask()
            .build()
    )

    /**
     * Process a single camera frame. Returns a new Bitmap with the background
     * blurred or removed according to [mode].
     *
     * Must be called from a coroutine scope. The returned bitmap is a fresh
     * ARGB_8888 bitmap — caller is responsible for recycling.
     */
    suspend fun processFrame(
        imageProxy: ImageProxy,
        mode: Mode,
        blurRadius: Int = 24,
        bgColor: Int = android.graphics.Color.BLACK,
    ): Bitmap = suspendCancellableCoroutine { cont ->
        if (mode == Mode.NONE) {
            cont.resume(imageProxy.toBitmap())
            imageProxy.close()
            return@suspendCancellableCoroutine
        }

        val inputImage = InputImage.fromMediaImage(
            imageProxy.image!!,
            imageProxy.imageInfo.rotationDegrees,
        )

        segmenter.process(inputImage)
            .addOnSuccessListener { result ->
                val width = result.width
                val height = result.height
                val maskBuffer = result.buffer
                val originalBitmap = imageProxy.toBitmap()
                imageProxy.close()

                // Build output bitmap
                val output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(output)

                // Step 1: Draw background
                when (mode) {
                    Mode.BLUR -> {
                        val blurred = originalBitmap.gaussianBlur(blurRadius)
                        canvas.drawBitmap(blurred, 0f, 0f, null)
                        blurred.recycle()
                    }
                    Mode.REMOVE -> {
                        canvas.drawColor(bgColor)
                    }
                    Mode.NONE -> { /* unreachable */ }
                }

                // Step 2: Composite foreground pixels using segmentation mask
                val maskPixels = FloatArray(width * height)
                maskBuffer.rewind()
                for (i in maskPixels.indices) {
                    maskPixels[i] = maskBuffer.float
                }

                val originalPixels = IntArray(width * height)
                originalBitmap.getPixels(originalPixels, 0, width, 0, 0, width, height)
                val outputPixels = IntArray(width * height)
                output.getPixels(outputPixels, 0, width, 0, 0, width, height)
                originalBitmap.recycle()

                val blendedPixels = IntArray(width * height)
                for (i in blendedPixels.indices) {
                    val alpha = maskPixels[i]
                    val fg = originalPixels[i]
                    val bg = outputPixels[i]
                    blendedPixels[i] = blendColors(fg, bg, alpha)
                }
                output.setPixels(blendedPixels, 0, width, 0, 0, width, height)

                cont.resume(output)
            }
            .addOnFailureListener { e ->
                imageProxy.close()
                cont.resumeWithException(e)
            }
    }

    /** Alpha-blend foreground over background using mask confidence. */
    private fun blendColors(fg: Int, bg: Int, alpha: Float): Int {
        val a = (alpha * 255).toInt().coerceIn(0, 255)
        val r = ((android.graphics.Color.red(fg) * alpha) + (android.graphics.Color.red(bg) * (1 - alpha))).toInt()
        val g = ((android.graphics.Color.green(fg) * alpha) + (android.graphics.Color.green(bg) * (1 - alpha))).toInt()
        val b = ((android.graphics.Color.blue(fg) * alpha) + (android.graphics.Color.blue(bg) * (1 - alpha))).toInt()
        return android.graphics.Color.argb(a, r, g, b)
    }

    fun close() = segmenter.close()
}

/** Simple box-blur approximation for Bitmap (fast, no RenderScript required). */
private fun Bitmap.gaussianBlur(radius: Int): Bitmap {
    val paint = Paint().apply {
        maskFilter = android.graphics.BlurMaskFilter(
            radius.toFloat(),
            android.graphics.BlurMaskFilter.Blur.NORMAL,
        )
    }
    val blurred = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(blurred)
    canvas.drawBitmap(this, 0f, 0f, paint)
    return blurred
}
