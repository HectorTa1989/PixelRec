// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

struct AIResultsView: View {
    let recordingId: String
    @EnvironmentObject var store: RecordingStore

    @State private var metadata: AIMetadata?
    @State private var isLoading = true
    @State private var error: String?

    var body: some View {
        ZStack {
            Color.pixelBg.ignoresSafeArea()

            if isLoading {
                ProgressView().tint(.brand)
            } else if let error {
                VStack(spacing: 12) {
                    Image(systemName: "exclamationmark.triangle").font(.largeTitle).foregroundColor(.pixelError)
                    Text(error).foregroundColor(.textSecondary).multilineTextAlignment(.center).padding(.horizontal, 32)
                    Button("Retry") { Task { await load() } }.foregroundColor(.brand)
                }
            } else if let metadata {
                ScrollView {
                    VStack(spacing: 16) {
                        if let script = metadata.script {
                            AISection(icon: "doc.text.fill", title: "Generated Script", accentColor: .brandCyan) {
                                Text(script)
                                    .font(.subheadline)
                                    .foregroundColor(.textSecondary)
                                    .textSelection(.enabled)
                            }
                        }

                        if let captions = metadata.captions, !captions.isEmpty {
                            AISection(icon: "captions.bubble.fill", title: "Auto Captions", accentColor: .brand) {
                                VStack(alignment: .leading, spacing: 6) {
                                    ForEach(captions.prefix(6)) { cap in
                                        HStack(alignment: .top, spacing: 10) {
                                            Text(cap.startMs.timestampString)
                                                .font(.system(.caption, design: .monospaced))
                                                .foregroundColor(.brand)
                                                .frame(width: 42, alignment: .leading)
                                            Text(cap.text)
                                                .font(.caption)
                                                .foregroundColor(.textSecondary)
                                        }
                                    }
                                    if captions.count > 6 {
                                        Text("+\(captions.count - 6) more captions")
                                            .font(.caption)
                                            .foregroundColor(.textMuted)
                                            .padding(.top, 2)
                                    }
                                }
                            }
                        }

                        if let clicks = metadata.clickMoments, !clicks.isEmpty {
                            AISection(icon: "cursorarrow.click.2", title: "Click Detection", accentColor: .brandCyan) {
                                VStack(alignment: .leading, spacing: 6) {
                                    ForEach(clicks.prefix(5)) { click in
                                        HStack {
                                            Text(click.timestampMs.timestampString)
                                                .font(.system(.caption, design: .monospaced))
                                                .foregroundColor(.brand)
                                                .frame(width: 42)
                                            Text("(\(Int(click.x)), \(Int(click.y)))")
                                                .font(.caption).foregroundColor(.textSecondary)
                                            Spacer()
                                            Text("\(Int(click.confidence * 100))%")
                                                .font(.caption2).foregroundColor(.textMuted)
                                        }
                                    }
                                }
                            }
                        }

                        if metadata.voiceoverUrl != nil {
                            AISection(icon: "waveform.and.mic", title: "AI Voiceover", accentColor: .brandLight) {
                                HStack(spacing: 8) {
                                    Image(systemName: "checkmark.circle.fill").foregroundColor(.success)
                                    Text("Voiceover generated and ready").font(.subheadline).foregroundColor(.success)
                                }
                            }
                        }

                        if metadata.script == nil && (metadata.captions?.isEmpty ?? true) {
                            NoAIDataView {
                                Task {
                                    _ = try? await store.triggerAIEnhance(id: recordingId)
                                }
                            }
                        }
                    }
                    .padding()
                }
            } else {
                NoAIDataView {
                    Task { _ = try? await store.triggerAIEnhance(id: recordingId) }
                }
            }
        }
        .navigationTitle("AI Results")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Task { await load() }
                } label: {
                    Image(systemName: "arrow.clockwise").foregroundColor(.brand)
                }
            }
        }
        .task { await load() }
    }

    private func load() async {
        isLoading = true
        error = nil
        do {
            metadata = try await store.getAIResults(id: recordingId)
        } catch {
            self.error = error.localizedDescription
        }
        isLoading = false
    }
}

// ── AI Section Card ───────────────────────────────────────────────────────────

struct AISection<Content: View>: View {
    let icon: String
    let title: String
    let accentColor: Color
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 8)
                        .fill(accentColor.opacity(0.15))
                        .frame(width: 32, height: 32)
                    Image(systemName: icon).font(.footnote).foregroundColor(accentColor)
                }
                Text(title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundColor(.textPrimary)
                Spacer()
            }
            content()
        }
        .padding(16)
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.surfaceBorder, lineWidth: 1))
    }
}

struct NoAIDataView: View {
    let onEnhance: () -> Void

    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "sparkles").font(.system(size: 48)).foregroundColor(.brand)
            Text("No AI results yet").font(.title3.bold()).foregroundColor(.textPrimary)
            Text("Run AI Enhancement to generate a script,\ncaptions, and click detection.")
                .font(.subheadline).foregroundColor(.textMuted).multilineTextAlignment(.center)
            Button(action: onEnhance) {
                HStack { Image(systemName: "sparkles"); Text("Run AI Enhance") }
                    .padding(.horizontal, 24).padding(.vertical, 12)
                    .background(Color.brand).foregroundColor(.white)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
            }
        }
        .padding(32)
    }
}
