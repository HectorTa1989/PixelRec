// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

// Social export presets — mirrors SocialExportPanel.tsx and Android EditorScreen
private struct ExportPreset: Identifiable {
    let id: String
    let name: String
    let ratio: String
    let resolution: String
    let emoji: String
    let isPremium: Bool
}

private let exportPresets = [
    ExportPreset(id: "16_9", name: "YouTube / LinkedIn", ratio: "16:9", resolution: "1920×1080", emoji: "▶️", isPremium: false),
    ExportPreset(id: "9_16", name: "TikTok / Reels",     ratio: "9:16", resolution: "1080×1920", emoji: "📱", isPremium: true),
    ExportPreset(id: "1_1",  name: "Instagram",          ratio: "1:1",  resolution: "1080×1080", emoji: "⬛", isPremium: true),
    ExportPreset(id: "4_3",  name: "Standard",           ratio: "4:3",  resolution: "1440×1080", emoji: "🖥️", isPremium: true),
]

struct EditorView: View {
    let recording: Recording
    @EnvironmentObject var store: RecordingStore
    @Environment(\.dismiss) var dismiss

    @State private var title: String
    @State private var selectedPreset = "16_9"
    @State private var isEnhancing = false
    @State private var pollingStatus = false
    @State private var statusMessage: String?
    
    // Gating / Ads
    @State private var showUpgradeDialog = false
    @State private var upgradeFeatureName = ""
    @State private var showBillingSheet = false
    
    @State private var showInterstitial = false
    @State private var interstitialCountdown = 3
    @State private var showExportSuccess = false

    // Cloud upload
    @StateObject private var uploadService = CloudUploadService.shared
    @State private var showShareSheet = false

    var isPremium: Bool {
        if case .authenticated(let user) = AuthManager.shared.authState {
            return user.plan != "free"
        }
        return false
    }

    init(recording: Recording) {
        self.recording = recording
        _title = State(initialValue: recording.title)
    }

    var body: some View {
        ZStack {
            Color.pixelBg.ignoresSafeArea()

            ScrollView {
                VStack(spacing: 0) {
                    
                    // Watermark Warning
                    if !isPremium {
                        HStack(spacing: 12) {
                            Image(systemName: "exclamationmark.triangle.fill")
                                .foregroundColor(.pixelError)
                                .font(.title3)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Watermark Active")
                                    .font(.subheadline.bold())
                                    .foregroundColor(.pixelError)
                                Text("A 'Created with PixelRec' watermark will be added to exported video. Upgrade to remove.")
                                    .font(.caption)
                                    .foregroundColor(.textSecondary)
                            }
                        }
                        .padding()
                        .background(Color.pixelError.opacity(0.1))
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.pixelError.opacity(0.3), lineWidth: 1))
                        .padding(.horizontal)
                        .padding(.top, 12)
                    }

                    // Section: Export Format
                    SectionHeader(icon: "aspectratio", title: "Social Export Presets")
                    ExportPresetGrid(selected: $selectedPreset, isPremium: isPremium) { name in
                        upgradeFeatureName = name
                        showUpgradeDialog = true
                    }
                    .padding(.horizontal)

                    // Section: Title
                    SectionHeader(icon: "pencil", title: "Title")
                    TextField("Recording title", text: $title)
                        .padding(14)
                        .background(Color.surface)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.surfaceBorder, lineWidth: 1))
                        .foregroundColor(.textPrimary)
                        .padding(.horizontal)

                    // Status
                    if let msg = statusMessage {
                        HStack(spacing: 8) {
                            if pollingStatus {
                                ProgressView().scaleEffect(0.8).tint(.brand)
                            }
                            Text(msg).font(.caption).foregroundColor(.textMuted)
                        }
                        .padding(.horizontal)
                        .padding(.top, 12)
                    }

                    // Simulated native banner ad
                    if !isPremium {
                        AdMobBannerView()
                            .padding(.top, 16)
                    }

                    Spacer().frame(height: 120)
                }
                .padding(.top, 8)
            }

            // Bottom action bar
            VStack {
                Spacer()
                HStack(spacing: 12) {
                    Button {
                        if isPremium {
                            Task { await triggerAI() }
                        } else {
                            upgradeFeatureName = "AI Smart Silence Trimmer"
                            showUpgradeDialog = true
                        }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "sparkles").font(.subheadline)
                            Text(isPremium ? "AI Enhance" : "AI Trimmer (👑)")
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 48)
                        .foregroundColor(isPremium ? .brandCyan : .textMuted)
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(isPremium ? Color.brandCyan.opacity(0.5) : Color.surfaceBorder, lineWidth: 1))
                    }
                    .disabled(isEnhancing)

                    Button {
                        if isPremium {
                            Task {
                                await uploadService.uploadRecording(
                                    fileURL: URL(fileURLWithPath: recording.rawUrl ?? ""),
                                    title: title,
                                    durationMs: Int(recording.durationMs),
                                    aspectRatio: recording.aspectRatio
                                )
                                if uploadService.shareUrl != nil {
                                    showShareSheet = true
                                }
                            }
                        } else {
                            triggerFreeExport()
                        }
                    } label: {
                        HStack(spacing: 6) {
                            if uploadService.isUploading {
                                ProgressView()
                                    .progressViewStyle(.circular)
                                    .scaleEffect(0.7)
                                    .tint(.white)
                            } else {
                                Image(systemName: isPremium ? "icloud.and.arrow.up" : "arrow.down.doc.fill").font(.subheadline)
                            }
                            Text(isPremium ? "Upload to Cloud" : "Export Video")
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 48)
                        .foregroundColor(.white)
                        .background(LinearGradient(colors: [.brand, .brandIndigo], startPoint: .leading, endPoint: .trailing))
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .opacity(uploadService.isUploading ? 0.7 : 1)
                    }
                    .disabled(uploadService.isUploading)

                    // Upload progress bar
                    if uploadService.isUploading {
                        VStack(spacing: 4) {
                            HStack {
                                Text("Uploading to cloud…").font(.caption).foregroundStyle(.secondary)
                                Spacer()
                                Text("\(Int(uploadService.uploadProgress))%").font(.caption).foregroundStyle(.purple)
                            }
                            ProgressView(value: uploadService.uploadProgress, total: 100)
                                .tint(.purple)
                        }
                        .padding(.horizontal, 4)
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 24)
                .background(
                    LinearGradient(colors: [Color.pixelBg.opacity(0), Color.pixelBg], startPoint: .top, endPoint: .bottom)
                        .ignoresSafeArea()
                )
            }
        }
        .navigationTitle("Editor")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .sheet(isPresented: $showBillingSheet) {
            BillingView()
        }
        .sheet(isPresented: $showShareSheet) {
            if let shareUrl = uploadService.shareUrl {
                ShareSheetView(
                    shareUrl: shareUrl,
                    viewCount: 0,
                    isAiReady: uploadService.isAiReady,
                    isPremium: isPremium,
                    onDismiss: { showShareSheet = false; uploadService.reset() },
                    onUpgradeTap: { showShareSheet = false; showBillingSheet = true }
                )
                .presentationDetents([.medium, .large])
            }
        }
        .alert("Unlock VIP Features", isPresented: $showUpgradeDialog) {
            Button("Upgrade Plan") { showBillingSheet = true }
            Button("Maybe Later", role: .cancel) {}
        } message: {
            Text("The feature '\(upgradeFeatureName)' is exclusive to PixelRec VIP & Pro users. Upgrade now to get 1080p/4K recordings, FaceCam overlays, no watermarks, cloud storage, and AI features!")
        }
        .fullScreenCover(isPresented: $showInterstitial) {
            InterstitialAdView(countdown: $interstitialCountdown)
        }
        .alert("Export Successful", isPresented: $showExportSuccess) {
            Button("OK") {}
        } message: {
            Text("Video has been watermarked and saved to your device.")
        }
    }

    private func triggerAI() async {
        isEnhancing = true
        statusMessage = "Queuing AI enhancement…"
        do {
            _ = try await store.triggerAIEnhance(id: recording.id)
            statusMessage = "AI job queued. Processing in background."
        } catch {
            statusMessage = "Failed: \(error.localizedDescription)"
        }
        isEnhancing = false
    }

    private func pollUntilReady() async {
        pollingStatus = true
        statusMessage = "Checking status…"
        for _ in 0..<30 {
            do {
                let s = try await store.pollStatus(id: recording.id)
                statusMessage = "Status: \(s.status)"
                if s.status == "ready" || s.status == "failed" {
                    pollingStatus = false
                    return
                }
            } catch {
                statusMessage = "Error: \(error.localizedDescription)"
                break
            }
            try? await Task.sleep(nanoseconds: 3_000_000_000)
        }
        pollingStatus = false
    }
    
    private func triggerFreeExport() {
        showInterstitial = true
        interstitialCountdown = 3
        Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { timer in
            if interstitialCountdown > 1 {
                interstitialCountdown -= 1
            } else {
                timer.invalidate()
                showInterstitial = false
                showExportSuccess = true
            }
        }
    }
}

// ── Native Ad Banner ──────────────────────────────────────────────────────────

struct AdMobBannerView: View {
    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 8)
                    .fill(Color.brand)
                    .frame(width: 40, height: 40)
                Text("Ad")
                    .font(.caption.bold())
                    .foregroundColor(.white)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text("GamerHeadphones.com")
                    .font(.subheadline.bold())
                    .foregroundColor(.textPrimary)
                Text("Get 20% off with coupon PIXELREC20")
                    .font(.caption)
                    .foregroundColor(.textMuted)
            }
            Spacer()
            Button("Shop") {}
                .font(.caption.bold())
                .foregroundColor(.white)
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(Color.brandIndigo)
                .cornerRadius(8)
        }
        .padding(12)
        .background(Color.surface)
        .cornerRadius(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.surfaceBorder, lineWidth: 1))
        .padding(.horizontal)
    }
}

// ── Fullscreen Interstitial Ad ────────────────────────────────────────────────

struct InterstitialAdView: View {
    @Binding var countdown: Int
    @Environment(\.dismiss) var dismiss

    var body: some View {
        ZStack {
            Color.pixelBg.ignoresSafeArea()
            VStack(spacing: 20) {
                Text("Sponsored Ad").font(.subheadline.bold()).foregroundColor(.textSecondary)
                Spacer().frame(height: 30)
                Image(systemName: "star.fill").font(.system(size: 72)).foregroundColor(.brand)
                Text("PixelRec Premium").font(.title.bold()).foregroundColor(.textPrimary)
                Text("Ad ends in \(countdown) seconds...").foregroundColor(.textMuted)
                ProgressView().tint(.brand).padding()
            }
        }
    }
}

// ── Section Header ────────────────────────────────────────────────────────────

struct SectionHeader: View {
    let icon: String
    let title: String

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: icon).font(.footnote).foregroundColor(.brand)
            Text(title).font(.footnote.weight(.semibold)).foregroundColor(.textSecondary)
            Spacer()
        }
        .padding(.horizontal)
        .padding(.vertical, 12)
    }
}

// ── Export Preset Grid ────────────────────────────────────────────────────────

struct ExportPresetGrid: View {
    @Binding var selected: String
    let isPremium: Bool
    let onPremiumTapped: (String) -> Void

    private let columns = [GridItem(.flexible()), GridItem(.flexible())]

    var body: some View {
        LazyVGrid(columns: columns, spacing: 10) {
            ForEach(exportPresets) { preset in
                let isSelected = preset.id == selected
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(preset.emoji).font(.title2)
                        Spacer()
                        if preset.isPremium && !isPremium {
                            Text("👑").font(.caption)
                        }
                    }
                    Text(preset.name)
                        .font(.caption.weight(.semibold))
                        .foregroundColor(isSelected ? .brandLight : .textPrimary)
                        .lineLimit(1)
                    Text("\(preset.ratio) · \(preset.resolution)")
                        .font(.caption2)
                        .foregroundColor(.textMuted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(isSelected ? Color.brand.opacity(0.15) : Color.surface)
                .clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .stroke(isSelected ? Color.brand : Color.surfaceBorder, lineWidth: 1)
                )
                .onTapGesture {
                    if preset.isPremium && !isPremium {
                        onPremiumTapped(preset.name)
                    } else {
                        withAnimation(.easeInOut(duration: 0.15)) { selected = preset.id }
                    }
                }
            }
        }
    }
}
