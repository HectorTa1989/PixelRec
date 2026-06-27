// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI
import ReplayKit

struct RecordSetupView: View {
    @EnvironmentObject var store: RecordingStore
    @StateObject private var recorder = ScreenRecordManager.shared
    @State private var showBroadcastPicker = false
    @State private var isUploading = false
    @State private var uploadError: String?
    @State private var navigateToEditor: Recording?
    
    @State private var showUpgradeDialog = false
    @State private var upgradeFeatureName = ""
    @State private var showBillingSheet = false

    var isPremium: Bool {
        if case .authenticated(let user) = AuthManager.shared.authState {
            return user.plan != "free"
        }
        return false
    }

    var body: some View {
        NavigationStack {
            ZStack {
                Color.pixelBg.ignoresSafeArea()

                switch recorder.state {
                case .idle:
                    ScrollView {
                        SetupIdleView(
                            recorder: recorder,
                            isPremium: isPremium,
                            upgradeFeatureName: $upgradeFeatureName,
                            showUpgradeDialog: $showUpgradeDialog,
                            onStartBroadcast: { showBroadcastPicker = true }
                        )
                    }

                case .recording(let startedAt):
                    ZStack {
                        RecordingActiveView(startedAt: startedAt) {
                            Task { await recorder.stopInAppRecording() }
                        }

                        // FaceCam PiP overlay
                        if recorder.includeCamera {
                            FaceCamOverlayView(isRecording: true)
                        }

                        // Drawing annotation overlay
                        DrawingAnnotationView()
                    }

                case .stopped(let url):
                    UploadProgressView(isUploading: isUploading, error: uploadError)
                        .task {
                            await handleStoppedRecording(url: url)
                        }

                case .failed(let msg):
                    VStack(spacing: 16) {
                        Image(systemName: "exclamationmark.triangle.fill").font(.largeTitle).foregroundColor(.pixelError)
                        Text(msg).foregroundColor(.textSecondary).multilineTextAlignment(.center).padding(.horizontal, 32)
                        Button("Try Again") { recorder.reset() }
                            .foregroundColor(.brand)
                    }
                }
            }
            .navigationTitle("Record")
            .navigationBarTitleDisplayMode(.large)
            .navigationDestination(item: $navigateToEditor) { recording in
                EditorView(recording: recording)
            }
            .sheet(isPresented: $showBroadcastPicker) {
                BroadcastPickerSheet()
            }
            .sheet(isPresented: $showBillingSheet) {
                BillingView()
            }
            .alert("Unlock VIP Features", isPresented: $showUpgradeDialog) {
                Button("Upgrade Plan") {
                    showBillingSheet = true
                }
                Button("Maybe Later", role: .cancel) {}
            } message: {
                Text("The feature '\(upgradeFeatureName)' is exclusive to PixelRec VIP & Pro users. Upgrade now to get 1080p/4K recordings, FaceCam overlays, no watermarks, cloud storage, and AI features!")
            }
        }
    }

    private func handleStoppedRecording(url: URL) async {
        isUploading = true
        uploadError = nil
        do {
            let title = "Recording \(Date().formatted(.dateTime.month().day().hour().minute()))"
            let recording: Recording
            if isPremium {
                recording = try await store.uploadRecording(
                    fileURL: url,
                    title: title,
                    durationMs: 0,
                    aspectRatio: "9:16"
                )
            } else {
                recording = try await store.saveLocalRecordingOnly(
                    fileURL: url,
                    title: "Local \(title)",
                    durationMs: 0,
                    aspectRatio: "9:16"
                )
            }
            navigateToEditor = recording
            recorder.reset()
        } catch {
            uploadError = error.localizedDescription
        }
        isUploading = false
    }
}

// ── Setup / Idle ──────────────────────────────────────────────────────────────

struct SetupIdleView: View {
    @ObservedObject var recorder: ScreenRecordManager
    let isPremium: Bool
    @Binding var upgradeFeatureName: String
    @Binding var showUpgradeDialog: Bool
    let onStartBroadcast: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            Spacer().frame(height: 24)

            // Big record button
            Button {
                Task { await recorder.startInAppRecording() }
            } label: {
                ZStack {
                    Circle().fill(Color.recordRed.opacity(0.15)).frame(width: 120, height: 120)
                    Circle().fill(Color.recordRed.opacity(0.25)).frame(width: 96, height: 96)
                    Circle().fill(Color.recordRed).frame(width: 72, height: 72)
                    Image(systemName: "record.circle").font(.system(size: 32)).foregroundColor(.white)
                }
            }
            .buttonStyle(.plain)

            Text("Record this app").font(.headline).foregroundColor(.textPrimary).padding(.top, 16)
            Text("Captures PixelRec's own screen").font(.caption).foregroundColor(.textMuted).padding(.top, 4)

            Spacer().frame(height: 32)

            // Options
            VStack(spacing: 12) {
                ToggleOption(icon: "mic.fill", title: "Microphone", subtitle: "Capture your voice", isOn: $recorder.includeMic)
                
                HStack(spacing: 14) {
                    Image(systemName: "camera.fill")
                        .foregroundColor(recorder.includeCamera ? .brand : .textMuted)
                        .frame(width: 22)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Camera Overlay \(isPremium ? "" : "👑 VIP")").font(.subheadline.weight(.semibold)).foregroundColor(.textPrimary)
                        Text("Face cam in corner").font(.caption).foregroundColor(.textMuted)
                    }
                    Spacer()
                    Toggle("", isOn: Binding(
                        get: { recorder.includeCamera },
                        set: { val in
                            if isPremium {
                                recorder.includeCamera = val
                            } else {
                                upgradeFeatureName = "FaceCam Overlay"
                                showUpgradeDialog = true
                            }
                        }
                    )).tint(.brand).labelsHidden()
                }
                .padding(14)
                .background(recorder.includeCamera ? Color.brand.opacity(0.1) : Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(recorder.includeCamera ? Color.brand.opacity(0.4) : Color.surfaceBorder, lineWidth: 1))
            }
            .padding(.horizontal, 24)

            // Quality Settings Section
            VStack(alignment: .leading, spacing: 12) {
                Text("Quality Settings (Quality Purists)")
                    .font(.subheadline.bold())
                    .foregroundColor(.textSecondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 24)
                    .padding(.top, 24)
                
                // Resolution picker
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("Resolution").font(.subheadline.weight(.semibold))
                        Spacer()
                        Text(recorder.selectedResolution).font(.caption).foregroundColor(.brand)
                    }
                    Picker("Resolution", selection: Binding(
                        get: { recorder.selectedResolution },
                        set: { val in
                            if val == "720p" || isPremium {
                                recorder.selectedResolution = val
                            } else {
                                upgradeFeatureName = "\(val) Recording"
                                showUpgradeDialog = true
                            }
                        }
                    )) {
                        Text("720p").tag("720p")
                        Text("1080p 👑").tag("1080p")
                        Text("4K 👑").tag("4K")
                    }
                    .pickerStyle(.segmented)
                }
                .padding(14)
                .background(Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .padding(.horizontal, 24)

                // Framerate Lock picker
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("Frame Rate Lock").font(.subheadline.weight(.semibold))
                        Spacer()
                        Text("\(recorder.selectedFramerate) FPS").font(.caption).foregroundColor(.brand)
                    }
                    Picker("Frame Rate", selection: Binding(
                        get: { recorder.selectedFramerate },
                        set: { val in
                            if val == 30 || isPremium {
                                recorder.selectedFramerate = val
                            } else {
                                upgradeFeatureName = "\(val) fps Lock"
                                showUpgradeDialog = true
                            }
                        }
                    )) {
                        Text("30 FPS").tag(30)
                        Text("60 FPS 👑").tag(60)
                        Text("120 FPS 👑").tag(120)
                    }
                    .pickerStyle(.segmented)
                }
                .padding(14)
                .background(Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .padding(.horizontal, 24)

                // Bitrate Slider
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("Custom Bitrate Slider 👑").font(.subheadline.weight(.semibold))
                        Spacer()
                        Text("\(recorder.selectedBitrateMbps) Mbps").font(.caption).foregroundColor(.brand)
                    }
                    Slider(
                        value: Binding(
                            get: { Double(recorder.selectedBitrateMbps) },
                            set: { val in
                                if isPremium {
                                    recorder.selectedBitrateMbps = Int(val)
                                } else {
                                    upgradeFeatureName = "Custom Bitrate Slider"
                                    showUpgradeDialog = true
                                }
                            }
                        ),
                        in: 1...50,
                        step: 1
                    )
                    .tint(.brand)
                }
                .padding(14)
                .background(Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .padding(.horizontal, 24)

                // Lossless Audio toggle
                HStack {
                    Image(systemName: "music.note")
                        .foregroundColor(recorder.losslessAudio ? .brand : .textMuted)
                        .frame(width: 22)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Lossless Audio Capture 👑").font(.subheadline.weight(.semibold)).foregroundColor(.textPrimary)
                        Text("Capture studio sound (LinearPCM)").font(.caption).foregroundColor(.textMuted)
                    }
                    Spacer()
                    Toggle("", isOn: Binding(
                        get: { recorder.losslessAudio },
                        set: { val in
                            if isPremium {
                                recorder.losslessAudio = val
                            } else {
                                upgradeFeatureName = "Lossless Audio Capture"
                                showUpgradeDialog = true
                            }
                        }
                    ))
                    .tint(.brand)
                    .labelsHidden()
                }
                .padding(14)
                .background(recorder.losslessAudio ? Color.brand.opacity(0.1) : Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(recorder.losslessAudio ? Color.brand.opacity(0.4) : Color.surfaceBorder, lineWidth: 1))
                .padding(.horizontal, 24)
            }

            Spacer().frame(height: 24)

            // Broadcast button (other apps)
            Divider().background(Color.surfaceBorder).padding(.horizontal, 24)
            Spacer().frame(height: 20)

            Button(action: onStartBroadcast) {
                HStack {
                    Image(systemName: "tv.and.mediabox").foregroundColor(.brandCyan)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Record Any App").font(.subheadline.weight(.semibold)).foregroundColor(.textPrimary)
                        Text("Uses iOS Broadcast Extension").font(.caption).foregroundColor(.textMuted)
                    }
                    Spacer()
                    Image(systemName: "chevron.right").foregroundColor(.textMuted).font(.caption)
                }
                .padding(16)
                .background(Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.brandCyan.opacity(0.4), lineWidth: 1))
            }
            .padding(.horizontal, 24)

            Spacer().frame(height: 24)
        }
    }
}

            Spacer().frame(height: 24)

            // Broadcast button (other apps)
            Divider().background(Color.surfaceBorder).padding(.horizontal, 24)
            Spacer().frame(height: 20)

            Button(action: onStartBroadcast) {
                HStack {
                    Image(systemName: "tv.and.mediabox").foregroundColor(.brandCyan)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Record Any App").font(.subheadline.weight(.semibold)).foregroundColor(.textPrimary)
                        Text("Uses iOS Broadcast Extension").font(.caption).foregroundColor(.textMuted)
                    }
                    Spacer()
                    Image(systemName: "chevron.right").foregroundColor(.textMuted).font(.caption)
                }
                .padding(16)
                .background(Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.brandCyan.opacity(0.4), lineWidth: 1))
            }
            .padding(.horizontal, 24)

            Spacer()
        }
    }
}

// ── Active Recording ──────────────────────────────────────────────────────────

struct RecordingActiveView: View {
    let startedAt: Date
    let onStop: () -> Void

    @State private var elapsed: TimeInterval = 0
    let timer = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(spacing: 0) {
            Spacer()

            // Pulsing red dot
            Circle()
                .fill(Color.recordRed)
                .frame(width: 14, height: 14)
                .shadow(color: .recordRed.opacity(0.6), radius: 8)

            Spacer().frame(height: 20)

            Text(elapsed.timerString)
                .font(.system(size: 64, weight: .bold, design: .monospaced))
                .foregroundColor(.textPrimary)
                .monospacedDigit()

            Text("Recording in progress")
                .font(.subheadline)
                .foregroundColor(.textMuted)
                .padding(.top, 8)

            Spacer().frame(height: 60)

            Button(action: onStop) {
                HStack(spacing: 10) {
                    Image(systemName: "stop.fill")
                    Text("Stop Recording")
                        .font(.headline)
                }
                .foregroundColor(.white)
                .frame(maxWidth: 240)
                .frame(height: 52)
                .background(Color.recordRed)
                .clipShape(RoundedRectangle(cornerRadius: 16))
            }

            Spacer()
        }
        .onReceive(timer) { _ in
            elapsed = Date().timeIntervalSince(startedAt)
        }
    }
}

// ── Upload Progress ───────────────────────────────────────────────────────────

struct UploadProgressView: View {
    let isUploading: Bool
    let error: String?

    var body: some View {
        VStack(spacing: 20) {
            if isUploading {
                ProgressView().tint(.brand).scaleEffect(1.5)
                Text("Uploading recording…").foregroundColor(.textSecondary)
            } else if let err = error {
                Image(systemName: "exclamationmark.triangle").foregroundColor(.pixelError).font(.largeTitle)
                Text(err).foregroundColor(.textSecondary).multilineTextAlignment(.center).padding(.horizontal, 40)
            }
        }
    }
}

// ── Broadcast Picker Sheet ────────────────────────────────────────────────────

struct BroadcastPickerSheet: View {
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                Spacer()
                Image(systemName: "tv.and.mediabox").font(.system(size: 56)).foregroundColor(.brandCyan)
                Text("Record Any App").font(.title2.bold()).foregroundColor(.textPrimary)
                Text("Tap the button below to start the Broadcast Extension. You can then switch to any app and PixelRec will record it.")
                    .font(.subheadline).foregroundColor(.textMuted)
                    .multilineTextAlignment(.center).padding(.horizontal, 32)

                // RPSystemBroadcastPickerView — triggers the system broadcast picker
                BroadcastPickerRepresentable()
                    .frame(width: 100, height: 100)

                Spacer()
            }
            .background(Color.pixelBg.ignoresSafeArea())
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Close") { dismiss() }
                }
            }
        }
    }
}

/// UIViewRepresentable wrapper for `RPSystemBroadcastPickerView`.
struct BroadcastPickerRepresentable: UIViewRepresentable {
    func makeUIView(context: Context) -> RPSystemBroadcastPickerView {
        let picker = RPSystemBroadcastPickerView()
        picker.preferredExtension = "com.pixelrec.PixelRecBroadcast"
        picker.showsMicrophoneButton = true
        return picker
    }
    func updateUIView(_ uiView: RPSystemBroadcastPickerView, context: Context) {}
}

// ── Option Toggle ─────────────────────────────────────────────────────────────

struct ToggleOption: View {
    let icon: String
    let title: String
    let subtitle: String
    @Binding var isOn: Bool

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: icon)
                .foregroundColor(isOn ? .brand : .textMuted)
                .frame(width: 22)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold)).foregroundColor(.textPrimary)
                Text(subtitle).font(.caption).foregroundColor(.textMuted)
            }
            Spacer()
            Toggle("", isOn: $isOn).tint(.brand).labelsHidden()
        }
        .padding(14)
        .background(isOn ? Color.brand.opacity(0.1) : Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(isOn ? Color.brand.opacity(0.4) : Color.surfaceBorder, lineWidth: 1))
        .animation(.easeInOut(duration: 0.15), value: isOn)
    }
}

// ── Time formatting ───────────────────────────────────────────────────────────

extension TimeInterval {
    var timerString: String {
        let totalSec = Int(self)
        let h = totalSec / 3600
        let m = (totalSec % 3600) / 60
        let s = totalSec % 60
        if h > 0 { return String(format: "%02d:%02d:%02d", h, m, s) }
        return String(format: "%02d:%02d", m, s)
    }
}
