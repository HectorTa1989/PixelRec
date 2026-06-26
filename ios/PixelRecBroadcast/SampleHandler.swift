// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS Broadcast Extension — Proprietary
// This file lives in the PixelRecBroadcast extension target.

import ReplayKit
import AVFoundation

/// `SampleHandler` — RPBroadcastSampleHandler for the Broadcast Upload Extension.
///
/// This is the ONLY way to record other apps' screens on iOS.
/// The user triggers this via `RPSystemBroadcastPickerView` in the main app.
///
/// Data flow:
///   1. User taps "Start Broadcast" in PixelRec
///   2. iOS launches this extension process
///   3. Each video/audio frame arrives via `processSampleBuffer`
///   4. We write frames to an App Group shared container
///   5. The main app reads from the shared container and uploads
///
/// App Group: group.com.pixelrec.shared
class SampleHandler: RPBroadcastSampleHandler {

    private let appGroupID = "group.com.pixelrec.shared"
    private var assetWriter: AVAssetWriter?
    private var videoInput: AVAssetWriterInput?
    private var audioMicInput: AVAssetWriterInput?
    private var audioAppInput: AVAssetWriterInput?
    private var sessionStarted = false
    private var outputURL: URL?

    override func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {
        guard let containerURL = FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: appGroupID)?
            .appendingPathComponent("broadcast", isDirectory: true)
        else {
            finishBroadcastWithError(NSError(domain: "PixelRec", code: -1,
                userInfo: [NSLocalizedDescriptionKey: "Cannot access shared container"]))
            return
        }
        try? FileManager.default.createDirectory(at: containerURL, withIntermediateDirectories: true)

        let timestamp = Int(Date().timeIntervalSince1970)
        let url = containerURL.appendingPathComponent("broadcast_\(timestamp).mp4")
        outputURL = url

        do {
            let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)

            // Video input
            let videoDims = CMVideoDimensions(width: 1920, height: 1080)
            let videoSettings: [String: Any] = [
                AVVideoCodecKey: AVVideoCodecType.h264,
                AVVideoWidthKey: videoDims.width,
                AVVideoHeightKey: videoDims.height,
                AVVideoCompressionPropertiesKey: [
                    AVVideoAverageBitRateKey: 6_000_000,
                    AVVideoMaxKeyFrameIntervalKey: 60,
                ],
            ]
            let videoIn = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
            videoIn.expectsMediaDataInRealTime = true

            // Mic audio
            let audioSettings: [String: Any] = [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: 44100,
                AVNumberOfChannelsKey: 2,
                AVEncoderBitRateKey: 128_000,
            ]
            let micIn = AVAssetWriterInput(mediaType: .audio, outputSettings: audioSettings)
            micIn.expectsMediaDataInRealTime = true
            let appIn = AVAssetWriterInput(mediaType: .audio, outputSettings: audioSettings)
            appIn.expectsMediaDataInRealTime = true

            writer.add(videoIn)
            writer.add(micIn)
            writer.add(appIn)

            assetWriter    = writer
            videoInput     = videoIn
            audioMicInput  = micIn
            audioAppInput  = appIn

            writer.startWriting()

        } catch {
            finishBroadcastWithError(error as NSError)
        }
    }

    override func processSampleBuffer(_ sampleBuffer: CMSampleBuffer, with sampleBufferType: RPSampleBufferType) {
        guard let writer = assetWriter, writer.status == .writing else { return }

        if !sessionStarted {
            writer.startSession(atSourceTime: CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
            sessionStarted = true
        }

        switch sampleBufferType {
        case .video:
            if videoInput?.isReadyForMoreMediaData == true {
                videoInput?.append(sampleBuffer)
            }
        case .audioMic:
            if audioMicInput?.isReadyForMoreMediaData == true {
                audioMicInput?.append(sampleBuffer)
            }
        case .audioApp:
            if audioAppInput?.isReadyForMoreMediaData == true {
                audioAppInput?.append(sampleBuffer)
            }
        @unknown default: break
        }
    }

    override func broadcastFinished() {
        assetWriter?.finishWriting { [weak self] in
            guard let url = self?.outputURL else { return }
            // Signal main app via shared UserDefaults that a new broadcast is ready
            let defaults = UserDefaults(suiteName: self?.appGroupID)
            defaults?.set(url.path, forKey: "latestBroadcastPath")
            defaults?.synchronize()
        }
    }

    override func broadcastAnnotated(withApplicationInfo applicationInfo: [AnyHashable: Any]) {}

    override func broadcastPaused() {}
    override func broadcastResumed() {}
}
