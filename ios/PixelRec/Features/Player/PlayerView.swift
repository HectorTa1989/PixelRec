// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI
import AVKit

struct PlayerView: View {
    let recording: Recording
    @Environment(\.dismiss) var dismiss

    @State private var player: AVPlayer?
    @State private var isLoading = true

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let player {
                VideoPlayer(player: player)
                    .ignoresSafeArea()
                    .onAppear { player.play() }
                    .onDisappear { player.pause() }
            } else if isLoading {
                ProgressView().tint(.brand)
            } else {
                VStack(spacing: 12) {
                    Image(systemName: "exclamationmark.triangle").font(.largeTitle).foregroundColor(.textMuted)
                    Text("Video not available").foregroundColor(.textMuted)
                }
            }
        }
        .navigationTitle(recording.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .navigationBarBackButtonHidden(false)
        .onAppear { setupPlayer() }
        .onDisappear { player?.pause(); player = nil }
    }

    private func setupPlayer() {
        guard let url = recording.videoUrl else {
            isLoading = false
            return
        }
        player = AVPlayer(url: url)
        isLoading = false
    }
}
