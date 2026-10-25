// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

struct HomeView: View {
    @EnvironmentObject var store: RecordingStore
    @State private var selectedRecording: Recording?
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                Color.pixelBg.ignoresSafeArea()

                if store.isLoading && store.recordings.isEmpty {
                    ProgressView().tint(.brand)
                } else if store.recordings.isEmpty {
                    EmptyLibraryView()
                } else {
                    ScrollView {
                        LazyVStack(spacing: 12) {
                            // Stats header
                            StatsHeaderView(recordings: store.recordings)
                                .padding(.horizontal)
                                .padding(.top, 8)

                            ForEach(store.recordings) { recording in
                                RecordingCardView(recording: recording)
                                    .padding(.horizontal)
                                    .onTapGesture {
                                        path.append(NavDest.player(recording))
                                    }
                                    .contextMenu {
                                        Button {
                                            path.append(NavDest.editor(recording))
                                        } label: {
                                            Label("Edit", systemImage: "pencil")
                                        }
                                        Button {
                                            path.append(NavDest.aiResults(recording.id))
                                        } label: {
                                            Label("AI Results", systemImage: "sparkles")
                                        }
                                        Button {
                                            path.append(NavDest.share(recording.id))
                                        } label: {
                                            Label("Share", systemImage: "square.and.arrow.up")
                                        }
                                        Divider()
                                        Button(role: .destructive) {
                                            Task { try? await store.deleteRecording(id: recording.id) }
                                        } label: {
                                            Label("Delete", systemImage: "trash")
                                        }
                                    }
                            }
                            Spacer().frame(height: 32)
                        }
                    }
                    .refreshable { await store.sync() }
                }
            }
            .navigationTitle("")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    HStack(spacing: 0) {
                        Text("Pixel").font(.title2.bold()).foregroundColor(.textPrimary)
                        Text("Rec").font(.title2.bold()).foregroundColor(.brand)
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        path.append(NavDest.billing)
                    } label: {
                        Image(systemName: "star.fill")
                            .foregroundColor(.brand)
                    }
                }
            }
            .navigationDestination(for: NavDest.self) { dest in
                switch dest {
                case .player(let r):    PlayerView(recording: r)
                case .editor(let r):    EditorView(recording: r)
                case .aiResults(let id): AIResultsView(recordingId: id)
                case .share(let id):    ShareView(recordingId: id)
                case .billing:          BillingView()
                }
            }
        }
    }
}

// ── Navigation Destinations ───────────────────────────────────────────────────

enum NavDest: Hashable {
    case player(Recording)
    case editor(Recording)
    case aiResults(String)
    case share(String)
    case billing

    private var identity: String {
        switch self {
        case .player(let recording):
            return "player:\(recording.id)"
        case .editor(let recording):
            return "editor:\(recording.id)"
        case .aiResults(let id):
            return "ai-results:\(id)"
        case .share(let id):
            return "share:\(id)"
        case .billing:
            return "billing"
        }
    }

    static func == (lhs: NavDest, rhs: NavDest) -> Bool {
        lhs.identity == rhs.identity
    }

    func hash(into hasher: inout Hasher) {
        hasher.combine(identity)
    }
}

// ── Stats Header ──────────────────────────────────────────────────────────────

struct StatsHeaderView: View {
    let recordings: [Recording]

    var totalDuration: Int { recordings.reduce(0) { $0 + $1.durationMs } }
    var totalViews: Int { recordings.reduce(0) { $0 + $1.viewCount } }

    var body: some View {
        HStack(spacing: 12) {
            StatChip(value: "\(recordings.count)", label: "Recordings", icon: "play.square.stack")
            StatChip(value: totalDuration.durationString, label: "Total", icon: "clock")
            StatChip(value: "\(totalViews)", label: "Views", icon: "eye")
        }
    }
}

struct StatChip: View {
    let value: String
    let label: String
    let icon: String

    var body: some View {
        VStack(spacing: 2) {
            HStack(spacing: 4) {
                Image(systemName: icon).font(.caption2).foregroundColor(.brand)
                Text(value).font(.caption.bold()).foregroundColor(.textPrimary)
            }
            Text(label).font(.caption2).foregroundColor(.textMuted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.surfaceBorder, lineWidth: 1))
    }
}

// ── Recording Card ────────────────────────────────────────────────────────────

struct RecordingCardView: View {
    let recording: Recording

    var body: some View {
        HStack(spacing: 12) {
            // Thumbnail
            ZStack(alignment: .topLeading) {
                AsyncImage(url: recording.thumbnailUrl.flatMap(URL.init)) { img in
                    img.resizable().scaledToFill()
                } placeholder: {
                    Color.surfaceElevated
                        .overlay(Image(systemName: "video.fill").foregroundColor(.textMuted))
                }
                .frame(width: 96, height: 64)
                .clipShape(RoundedRectangle(cornerRadius: 10))

                if recording.isProcessing {
                    StatusBadge(status: recording.status)
                        .padding(4)
                }
            }

            // Info
            VStack(alignment: .leading, spacing: 4) {
                Text(recording.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundColor(.textPrimary)
                    .lineLimit(2)

                HStack(spacing: 6) {
                    Text(recording.durationMs.durationString)
                        .font(.caption)
                        .foregroundColor(.textMuted)

                    if recording.viewCount > 0 {
                        Text("·").foregroundColor(.textMuted).font(.caption)
                        Image(systemName: "eye").font(.caption2).foregroundColor(.textMuted)
                        Text("\(recording.viewCount)").font(.caption).foregroundColor(.textMuted)
                    }

                    if recording.aiMetadata?.script != nil {
                        Text("·").foregroundColor(.textMuted).font(.caption)
                        Image(systemName: "sparkles").font(.caption2).foregroundColor(.brand)
                    }
                }
            }

            Spacer()

            Image(systemName: "chevron.right")
                .font(.caption)
                .foregroundColor(.textMuted)
        }
        .padding(12)
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.surfaceBorder, lineWidth: 1))
    }
}

struct StatusBadge: View {
    let status: String

    var color: Color {
        switch status {
        case "processing": return .warning
        case "uploading":  return .brandCyan
        case "failed":     return .pixelError
        default:           return .clear
        }
    }

    var label: String {
        switch status {
        case "processing": return "AI"
        case "uploading":  return "↑"
        case "failed":     return "!"
        default:           return ""
        }
    }

    var body: some View {
        Text(label)
            .font(.system(size: 9, weight: .bold))
            .foregroundColor(.white)
            .padding(.horizontal, 5)
            .padding(.vertical, 2)
            .background(color.opacity(0.9))
            .clipShape(RoundedRectangle(cornerRadius: 4))
    }
}

// ── Empty State ───────────────────────────────────────────────────────────────

struct EmptyLibraryView: View {
    var body: some View {
        VStack(spacing: 20) {
            ZStack {
                RoundedRectangle(cornerRadius: 28)
                    .fill(LinearGradient(colors: [.brand.opacity(0.3), .surfaceElevated], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 90, height: 90)
                Image(systemName: "video.badge.plus")
                    .font(.system(size: 40))
                    .foregroundColor(.brand)
            }
            Text("No recordings yet").font(.title3.bold()).foregroundColor(.textPrimary)
            Text("Go to the Record tab to capture\nyour first screen recording.")
                .font(.subheadline)
                .foregroundColor(.textMuted)
                .multilineTextAlignment(.center)
        }
    }
}
