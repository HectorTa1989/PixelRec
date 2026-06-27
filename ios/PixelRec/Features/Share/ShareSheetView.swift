// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

/// ShareSheetView — Loom-style share panel shown after cloud upload completes.
///
/// Features:
///  - Shareable cloud URL with one-tap copy
///  - Share via iOS share sheet
///  - Viewer analytics badge (views, AI status)
///  - Embed code for premium users
///
/// Mirrors Android ShareBottomSheet.kt.
struct ShareSheetView: View {
    let shareUrl: String
    let viewCount: Int
    let isAiReady: Bool
    let isPremium: Bool
    let onDismiss: () -> Void
    let onUpgradeTap: () -> Void

    @State private var copied = false
    @State private var showEmbed = false
    @State private var showShareSheet = false

    var body: some View {
        VStack(spacing: 0) {
            // Drag handle
            Capsule()
                .fill(Color.secondary.opacity(0.4))
                .frame(width: 40, height: 4)
                .padding(.top, 12)

            ScrollView {
                VStack(spacing: 20) {
                    // Header
                    HStack(spacing: 12) {
                        ZStack {
                            LinearGradient(colors: [.purple, Color(red: 0.5, green: 0.1, blue: 1)],
                                           startPoint: .topLeading, endPoint: .bottomTrailing)
                            Image(systemName: "link")
                                .foregroundStyle(.white)
                                .font(.title3)
                        }
                        .frame(width: 44, height: 44)
                        .clipShape(RoundedRectangle(cornerRadius: 11))

                        VStack(alignment: .leading, spacing: 2) {
                            Text("Recording Shared!")
                                .font(.headline)
                                .foregroundStyle(.primary)
                            Text("Link is live and ready to share")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                    }
                    .padding(.top, 16)

                    Divider()

                    // URL row
                    HStack {
                        Text(shareUrl)
                            .font(.caption)
                            .foregroundStyle(.purple)
                            .lineLimit(1)
                            .truncationMode(.middle)
                        Spacer()
                        Button {
                            UIPasteboard.general.string = shareUrl
                            copied = true
                            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { copied = false }
                        } label: {
                            Image(systemName: copied ? "checkmark" : "doc.on.doc")
                                .font(.subheadline)
                                .foregroundStyle(copied ? .green : .secondary)
                                .animation(.easeInOut, value: copied)
                        }
                    }
                    .padding(12)
                    .background(.quaternary, in: RoundedRectangle(cornerRadius: 12))

                    // Action buttons
                    HStack(spacing: 12) {
                        Button {
                            UIPasteboard.general.string = shareUrl
                            copied = true
                        } label: {
                            Label("Copy Link", systemImage: "doc.on.doc.fill")
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.purple)

                        Button {
                            showShareSheet = true
                        } label: {
                            Label("Share via…", systemImage: "square.and.arrow.up")
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                        }
                        .buttonStyle(.bordered)
                    }

                    Divider()

                    // Analytics
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Viewer Analytics")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)

                        HStack(spacing: 12) {
                            AnalyticPillView(icon: "eye.fill", value: "\(viewCount)", label: "views")
                            AnalyticPillView(
                                icon: "brain.filled.head.profile",
                                value: isAiReady ? "Ready" : "Processing",
                                label: "AI captions",
                                color: isAiReady ? .green : .orange
                            )
                        }
                    }

                    Divider()

                    // Embed code (premium)
                    if isPremium {
                        DisclosureGroup("Embed Code", isExpanded: $showEmbed) {
                            Text("<iframe src=\"\(shareUrl)\" allowfullscreen></iframe>")
                                .font(.system(.caption, design: .monospaced))
                                .foregroundStyle(.green)
                                .padding(10)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(.quaternary, in: RoundedRectangle(cornerRadius: 8))
                        }
                        .tint(.purple)
                    } else {
                        // Embed upsell
                        Button(action: onUpgradeTap) {
                            HStack {
                                Image(systemName: "chevron.left.forwardslash.chevron.right")
                                    .foregroundStyle(.purple)
                                VStack(alignment: .leading) {
                                    Text("Embed Code")
                                        .font(.subheadline.weight(.semibold))
                                    Text("Upgrade to embed your video anywhere")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .foregroundStyle(.secondary)
                                    .font(.caption)
                            }
                            .padding(12)
                            .background(.quaternary, in: RoundedRectangle(cornerRadius: 12))
                        }
                        .buttonStyle(.plain)
                    }

                    Spacer(minLength: 32)
                }
                .padding(.horizontal, 20)
            }
        }
        .background(Color(.systemBackground))
        .clipShape(RoundedRectangle(cornerRadius: 24))
        .sheet(isPresented: $showShareSheet) {
            ShareSheet(activityItems: [shareUrl])
        }
    }
}

struct AnalyticPillView: View {
    let icon: String
    let value: String
    let label: String
    var color: Color = .purple

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: icon)
                .foregroundStyle(color)
                .font(.caption)
            VStack(alignment: .leading, spacing: 1) {
                Text(value)
                    .font(.subheadline.weight(.bold))
                Text(label)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(.quaternary, in: RoundedRectangle(cornerRadius: 10))
    }
}

// UIKit share sheet wrapper
struct ShareSheet: UIViewControllerRepresentable {
    let activityItems: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: activityItems, applicationActivities: nil)
    }
    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
