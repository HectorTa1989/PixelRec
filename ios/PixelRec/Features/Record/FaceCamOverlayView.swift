// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI
import AVFoundation

/// FaceCamOverlayView — Draggable, floating front-camera PiP preview.
///
/// Displayed on top of the recording UI using a ZStack.
/// Mirrors Android FaceCamOverlay.kt.
struct FaceCamOverlayView: View {
    let isRecording: Bool

    @State private var position: CGSize = .init(width: 16, height: 80)
    @State private var dragOffset: CGSize = .zero
    @State private var useFrontCamera = true
    @State private var captureSession: AVCaptureSession?
    @State private var previewLayer: AVCaptureVideoPreviewLayer?

    // Pulsing border animation during recording
    @State private var borderOpacity: Double = 0.6

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                // PiP camera preview
                CameraPreviewRepresentable(useFrontCamera: useFrontCamera)
                    .frame(width: 100, height: 140)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .overlay(
                        RoundedRectangle(cornerRadius: 16)
                            .stroke(
                                isRecording ? Color.purple.opacity(borderOpacity) : Color.white.opacity(0.3),
                                lineWidth: 2
                            )
                    )
                    .overlay(alignment: .topTrailing) {
                        // Flip camera button
                        Button {
                            useFrontCamera.toggle()
                        } label: {
                            Image(systemName: "camera.rotate.fill")
                                .font(.caption2)
                                .foregroundStyle(.white)
                                .padding(4)
                                .background(.black.opacity(0.4), in: Circle())
                        }
                        .padding(4)
                    }
                    .overlay(alignment: .bottomLeading) {
                        if isRecording {
                            Text("● LIVE")
                                .font(.system(size: 9, weight: .bold))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 5)
                                .padding(.vertical, 2)
                                .background(Color.red.opacity(0.85), in: RoundedRectangle(cornerRadius: 4))
                                .padding(6)
                        }
                    }
                    .offset(
                        x: position.width + dragOffset.width,
                        y: position.height + dragOffset.height
                    )
                    .gesture(
                        DragGesture()
                            .onChanged { value in
                                dragOffset = value.translation
                            }
                            .onEnded { value in
                                position = CGSize(
                                    width: (position.width + value.translation.width)
                                        .clamped(to: 8...(geo.size.width - 108)),
                                    height: (position.height + value.translation.height)
                                        .clamped(to: 8...(geo.size.height - 148))
                                )
                                dragOffset = .zero
                            }
                    )
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        .onAppear {
            if isRecording {
                startPulse()
            }
        }
        .onChange(of: isRecording) { _, recording in
            if recording { startPulse() }
        }
        .allowsHitTesting(true)
        .ignoresSafeArea()
    }

    private func startPulse() {
        withAnimation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) {
            borderOpacity = 1.0
        }
    }
}

extension Comparable {
    func clamped(to range: ClosedRange<Self>) -> Self {
        max(range.lowerBound, min(self, range.upperBound))
    }
}

// MARK: — UIViewRepresentable for AVCaptureSession preview

struct CameraPreviewRepresentable: UIViewRepresentable {
    let useFrontCamera: Bool

    func makeUIView(context: Context) -> CameraPreviewUIView {
        let view = CameraPreviewUIView()
        view.startSession(useFront: useFrontCamera)
        return view
    }

    func updateUIView(_ uiView: CameraPreviewUIView, context: Context) {
        uiView.switchCamera(useFront: useFrontCamera)
    }
}

final class CameraPreviewUIView: UIView {
    private var captureSession = AVCaptureSession()
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private var currentInput: AVCaptureDeviceInput?

    override func layoutSubviews() {
        super.layoutSubviews()
        previewLayer?.frame = bounds
    }

    func startSession(useFront: Bool) {
        let layer = AVCaptureVideoPreviewLayer(session: captureSession)
        layer.videoGravity = .resizeAspectFill
        self.layer.addSublayer(layer)
        self.previewLayer = layer

        switchCamera(useFront: useFront)
        DispatchQueue.global(qos: .userInitiated).async {
            self.captureSession.startRunning()
        }
    }

    func switchCamera(useFront: Bool) {
        let position: AVCaptureDevice.Position = useFront ? .front : .back
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position),
              let input = try? AVCaptureDeviceInput(device: device) else { return }

        captureSession.beginConfiguration()
        if let existing = currentInput {
            captureSession.removeInput(existing)
        }
        if captureSession.canAddInput(input) {
            captureSession.addInput(input)
            currentInput = input
        }
        captureSession.commitConfiguration()
    }
}
