// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import ReplayKit
import AVFoundation
import Combine
import Photos

// ── Recording State ───────────────────────────────────────────────────────────

enum ScreenRecordState: Equatable {
    case idle
    case recording(startedAt: Date)
    case stopped(fileURL: URL)
    case failed(String)
}

// ── ScreenRecordManager ───────────────────────────────────────────────────────

/// Manages iOS screen recording via `RPScreenRecorder` (in-app content)
/// and shows the system `RPSystemBroadcastPickerView` to launch the
/// Broadcast Upload Extension for recording other apps.
///
/// Equivalent to Android's `ScreenRecorderService` (MediaProjection).
///
/// Note: `RPScreenRecorder` can only record the current app's content.
/// To record other apps, the user must tap the Broadcast Extension button
/// which launches `PixelRecBroadcast/SampleHandler`.
@MainActor
final class ScreenRecordManager: ObservableObject {

    static let shared = ScreenRecordManager()

    @Published private(set) var state: ScreenRecordState = .idle
    @Published var includeMic: Bool = true
    @Published var includeCamera: Bool = false
    
    // Quality Purist settings
    @Published var selectedResolution: String = "720p"
    @Published var selectedFramerate: Int = 30
    @Published var selectedBitrateMbps: Int = 6
    @Published var losslessAudio: Bool = false

    private let recorder = RPScreenRecorder.shared()
    private var assetWriter: AVAssetWriter?
    private var videoInput: AVAssetWriterInput?
    private var audioInput: AVAssetWriterInput?
    private var outputURL: URL?

    // ── In-App Recording (RPScreenRecorder) ──────────────────────────────────

    private func getTargetResolution(_ resolution: String) -> (Int, Int) {
        let bounds = UIScreen.main.nativeBounds
        let screenWidth = Int(bounds.width)
        let screenHeight = Int(bounds.height)
        let isPortrait = screenWidth < screenHeight
        let shortDim = isPortrait ? screenWidth : screenHeight
        let longDim = isPortrait ? screenHeight : screenWidth
        let ratio = Double(longDim) / Double(shortDim)
        
        let targetShort: Int
        switch resolution {
        case "720p": targetShort = 720
        case "1080p": targetShort = 1080
        case "4K": targetShort = 2160
        default: targetShort = shortDim
        }
        
        if targetShort >= shortDim {
            return (screenWidth, screenHeight)
        }
        
        let targetLong = Int(Double(targetShort) * ratio)
        let w = (isPortrait ? targetShort : targetLong) / 2 * 2
        let h = (isPortrait ? targetLong : targetShort) / 2 * 2
        return (w, h)
    }

    func startInAppRecording() async {
        guard recorder.isAvailable else {
            state = .failed("Screen recording not available on this device.")
            return
        }

        let url = makeOutputURL()
        outputURL = url

        do {
            let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
            let (width, height) = getTargetResolution(selectedResolution)
            let bitrate = selectedBitrateMbps * 1_000_000

            let compressionProperties: [String: Any] = [
                AVVideoAverageBitRateKey: bitrate,
                AVVideoExpectedSourceFrameRateKey: selectedFramerate,
                AVVideoMaxKeyFrameIntervalKey: selectedFramerate,
            ]

            let videoSettings: [String: Any] = [
                AVVideoCodecKey: AVVideoCodecType.h264,
                AVVideoWidthKey: width,
                AVVideoHeightKey: height,
                AVVideoCompressionPropertiesKey: compressionProperties
            ]
            let videoIn = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
            videoIn.expectsMediaDataInRealTime = true

            var audioSettings: [String: Any] = [:]
            if losslessAudio {
                audioSettings = [
                    AVFormatIDKey: kAudioFormatLinearPCM,
                    AVSampleRateKey: 48000,
                    AVNumberOfChannelsKey: 2,
                    AVLinearPCMBitDepthKey: 16,
                    AVLinearPCMIsBigEndianKey: false,
                    AVLinearPCMIsFloatKey: false,
                    AVLinearPCMIsNonInterleaved: false
                ]
            } else {
                audioSettings = [
                    AVFormatIDKey: kAudioFormatMPEG4AAC,
                    AVSampleRateKey: 44100,
                    AVNumberOfChannelsKey: 2,
                    AVEncoderBitRateKey: 128_000,
                ]
            }
            let audioIn = AVAssetWriterInput(mediaType: .audio, outputSettings: audioSettings)
            audioIn.expectsMediaDataInRealTime = true

            writer.add(videoIn)
            writer.add(audioIn)
            assetWriter = writer
            videoInput = videoIn
            audioInput = audioIn

            recorder.isMicrophoneEnabled = includeMic
            recorder.isCameraEnabled     = includeCamera

            try await recorder.startCapture { [weak self] sampleBuffer, bufferType, error in
                guard let self, error == nil else { return }
                Task { await self.handleSampleBuffer(sampleBuffer, type: bufferType) }
            }

            writer.startWriting()
            writer.startSession(atSourceTime: CMTime.zero)
            state = .recording(startedAt: Date())

        } catch {
            state = .failed(error.localizedDescription)
        }
    }

    func stopInAppRecording() async {
        do {
            try await recorder.stopCapture()
        } catch {
            // Capture may already have stopped
        }

        await withCheckedContinuation { continuation in
            assetWriter?.finishWriting {
                continuation.resume()
            }
        }

        if let url = outputURL {
            // Export recording to the Photos library
            await exportToPhotos(url: url)
            state = .stopped(fileURL: url)
        } else {
            state = .idle
        }
        assetWriter = nil
        videoInput = nil
        audioInput = nil
    }

    /// Saves the MP4 to Photos so it appears in the Camera Roll.
    private func exportToPhotos(url: URL) async {
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else { return }
        do {
            try await PHPhotoLibrary.shared().performChanges {
                PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
            }
        } catch {
            // Export to Photos failed silently — file still accessible at url
        }
    }

    func reset() {
        state = .idle
        outputURL = nil
    }

    // ── Sample Buffer Handler ─────────────────────────────────────────────────

    private func handleSampleBuffer(_ buffer: CMSampleBuffer, type: RPSampleBufferType) async {
        guard let writer = assetWriter, writer.status == .writing else { return }

        switch type {
        case .video:
            if videoInput?.isReadyForMoreMediaData == true {
                videoInput?.append(buffer)
            }
        case .audioMic:
            if includeMic, audioInput?.isReadyForMoreMediaData == true {
                audioInput?.append(buffer)
            }
        default: break
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private func makeOutputURL() -> URL {
        let dir = FileManager.default
            .urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Recordings", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let timestamp = Int(Date().timeIntervalSince1970)
        return dir.appendingPathComponent("pixelrec_\(timestamp).mp4")
    }
}
