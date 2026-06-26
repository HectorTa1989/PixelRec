// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

@main
struct PixelRecApp: App {

    @StateObject private var authManager = AuthManager()
    @StateObject private var router = AppRouter()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(authManager)
                .environmentObject(router)
                .preferredColorScheme(.dark)
        }
    }
}

/// Routes the user to Login or Home based on auth state.
struct RootView: View {
    @EnvironmentObject var authManager: AuthManager

    var body: some View {
        Group {
            switch authManager.authState {
            case .loading:
                SplashView()
            case .unauthenticated:
                LoginView()
            case .guest, .authenticated:
                MainTabView()
            }
        }
        .animation(.easeInOut(duration: 0.3), value: authManager.authState)
    }
}

struct SplashView: View {
    var body: some View {
        ZStack {
            Color.pixelBg.ignoresSafeArea()
            VStack(spacing: 16) {
                Image(systemName: "video.fill")
                    .font(.system(size: 48))
                    .foregroundStyle(
                        LinearGradient(
                            colors: [.brand, .brandIndigo],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        )
                    )
                Text("PixelRec")
                    .font(.title.bold())
                    .foregroundColor(.textPrimary)
                ProgressView()
                    .tint(.brand)
            }
        }
    }
}
