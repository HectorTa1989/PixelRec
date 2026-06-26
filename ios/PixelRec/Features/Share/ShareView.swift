// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

struct ShareView: View {
    let recordingId: String
    @EnvironmentObject var store: RecordingStore

    @State private var linkData: ShareLinkData?
    @State private var isLoading = false
    @State private var error: String?
    @State private var copied = false

    var body: some View {
        ZStack {
            Color.pixelBg.ignoresSafeArea()

            ScrollView {
                VStack(spacing: 28) {
                    Spacer().frame(height: 20)

                    // Gradient icon
                    ZStack {
                        RoundedRectangle(cornerRadius: 28)
                            .fill(LinearGradient(colors: [.brand, .brandIndigo], startPoint: .topLeading, endPoint: .bottomTrailing))
                            .frame(width: 88, height: 88)
                        Image(systemName: "square.and.arrow.up.fill")
                            .font(.system(size: 36))
                            .foregroundColor(.white)
                    }

                    VStack(spacing: 6) {
                        Text("Share Recording")
                            .font(.title2.bold())
                            .foregroundColor(.textPrimary)
                        Text("Generate a shareable link with viewer analytics")
                            .font(.subheadline)
                            .foregroundColor(.textMuted)
                            .multilineTextAlignment(.center)
                    }

                    if let linkData {
                        // URL Card
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(spacing: 10) {
                                Image(systemName: "link").foregroundColor(.brand)
                                Text(linkData.shareUrl)
                                    .font(.caption)
                                    .foregroundColor(.textSecondary)
                                    .lineLimit(3)
                                    .textSelection(.enabled)
                            }
                        }
                        .padding(16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.surface)
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.brand.opacity(0.4), lineWidth: 1))

                        // Action buttons
                        HStack(spacing: 12) {
                            // Copy
                            Button {
                                UIPasteboard.general.string = linkData.shareUrl
                                withAnimation { copied = true }
                                DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                                    withAnimation { copied = false }
                                }
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: copied ? "checkmark" : "doc.on.doc")
                                    Text(copied ? "Copied!" : "Copy Link")
                                }
                                .frame(maxWidth: .infinity)
                                .frame(height: 46)
                                .foregroundColor(.white)
                                .background(copied ? Color.success : Color.brand)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                            }
                            .animation(.easeInOut(duration: 0.2), value: copied)

                            // System share sheet
                            ShareLink(item: URL(string: linkData.shareUrl)!) {
                                HStack(spacing: 6) {
                                    Image(systemName: "arrow.up.forward.app")
                                    Text("Share")
                                }
                                .frame(maxWidth: .infinity)
                                .frame(height: 46)
                                .foregroundColor(.brand)
                                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.brand.opacity(0.5), lineWidth: 1))
                            }
                        }

                    } else if isLoading {
                        ProgressView().tint(.brand)

                    } else {
                        if let error {
                            Text(error).font(.caption).foregroundColor(.pixelError).multilineTextAlignment(.center)
                        }

                        Button {
                            Task { await generateLink() }
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "link.badge.plus")
                                Text("Generate Share Link")
                            }
                            .frame(maxWidth: .infinity)
                            .frame(height: 52)
                            .foregroundColor(.white)
                            .background(LinearGradient(colors: [.brand, .brandIndigo], startPoint: .leading, endPoint: .trailing))
                            .clipShape(RoundedRectangle(cornerRadius: 14))
                        }
                    }
                }
                .padding(.horizontal, 24)
            }
        }
        .navigationTitle("Share")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarColorScheme(.dark, for: .navigationBar)
    }

    private func generateLink() async {
        isLoading = true
        error = nil
        do {
            linkData = try await store.createShareLink(id: recordingId)
        } catch {
            self.error = error.localizedDescription
        }
        isLoading = false
    }
}
