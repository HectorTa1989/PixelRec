// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import Vision
import CoreImage
import CoreVideo
import UIKit

// ── Background Segmentation ───────────────────────────────────────────────────

/// Real-time selfie background blur/removal using Vision `VNGeneratePersonSegmentationRequest`.
///
/// Functional equivalent of the desktop's `useWebcamBackground.ts` (MediaPipe) and
/// the Android `WebcamSegmentation.kt` (ML Kit).
///
/// Modes:
///   .none   — pass-through, no processing
///   .blur   — Gaussian blur on background, person composited over it
///   .remove — background replaced with solid color
final class BackgroundSegmentation {

    enum Mode {
        case none
        case blur(radius: Float)
        case remove(color: UIColor)
    }

    private let request: VNGeneratePersonSegmentationRequest
    private let ciContext = CIContext(options: [.useSoftwareRenderer: false])

    init() {
        request = VNGeneratePersonSegmentationRequest()
        // Quality: `.accurate` for best results, `.balanced` for real-time
        request.qualityLevel = .balanced
        request.outputPixelFormat = kCVPixelFormatType_OneComponent8
    }

    /// Process a camera `CVPixelBuffer` and return a composited buffer.
    /// Returns `nil` if mode is `.none` (caller uses original buffer).
    func process(pixelBuffer: CVPixelBuffer, mode: Mode) -> CVPixelBuffer? {
        guard case .none = mode else { return processInternal(pixelBuffer: pixelBuffer, mode: mode) }
        return nil
    }

    private func processInternal(pixelBuffer: CVPixelBuffer, mode: Mode) -> CVPixelBuffer? {
        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, options: [:])
        do {
            try handler.perform([request])
        } catch {
            return nil
        }

        guard let observation = request.results?.first,
              let maskPixelBuffer = observation.pixelBuffer
        else { return nil }

        let original = CIImage(cvPixelBuffer: pixelBuffer)
        let mask = CIImage(cvPixelBuffer: maskPixelBuffer)
            .applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": CIVector(x: 1, y: 0, z: 0, w: 0),
                "inputGVector": CIVector(x: 1, y: 0, z: 0, w: 0),
                "inputBVector": CIVector(x: 1, y: 0, z: 0, w: 0),
                "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0),
            ])
        let scaledMask = mask.samplingLinear()
            .transformed(by: CGAffineTransform(
                scaleX: original.extent.width / mask.extent.width,
                y: original.extent.height / mask.extent.height
            ))

        // Build background layer
        let background: CIImage
        switch mode {
        case .none:
            return nil
        case .blur(let radius):
            background = original
                .clampedToExtent()
                .applyingGaussianBlur(sigma: Double(radius))
                .cropped(to: original.extent)
        case .remove(let color):
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 1
            color.getRed(&r, green: &g, blue: &b, alpha: &a)
            background = CIImage(color: CIColor(red: r, green: g, blue: b, alpha: a))
                .cropped(to: original.extent)
        }

        // Composite: blend original over background using mask
        let composited = original.applyingFilter("CIBlendWithMask", parameters: [
            "inputBackgroundImage": background,
            "inputMaskImage": scaledMask,
        ])

        // Render back to CVPixelBuffer
        var outputBuffer: CVPixelBuffer?
        let width = CVPixelBufferGetWidth(pixelBuffer)
        let height = CVPixelBufferGetHeight(pixelBuffer)
        CVPixelBufferCreate(
            kCFAllocatorDefault, width, height,
            CVPixelBufferGetPixelFormatType(pixelBuffer),
            nil, &outputBuffer
        )
        guard let out = outputBuffer else { return nil }
        ciContext.render(composited, to: out)
        return out
    }
}
