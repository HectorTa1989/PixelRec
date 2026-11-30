// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

@main
struct PixelRecApp: App {

    @StateObject private var authManager = AuthManager()
    @StateObject private var router = AppRouter()

    init() {
        // Launch Qonversion SDK before first view renders.
        // Replace the project key in QonversionService.swift.
        QonversionService.launch()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(authManager)
                .environmentObject(router)
                .preferredColorScheme(.dark)
                // Sync user identity with Qonversion when auth state changes
                .onChange(of: authManager.currentUser?.id) { userId in
                    Task {
                        if let id = userId {
                            await QonversionService.shared.identify(userId: id)
                        } else {
                            await QonversionService.shared.logout()
                        }
                    }
                }
        }
    }
}


/// Routes the user to Login or Home based on auth state.
struct RootView: View {
    @EnvironmentObject var authManager: AuthManager

    var body: some View {
        if ProcessInfo.processInfo.arguments.contains("--review-screenshot") {
            NavigationStack { PaywallView() }
                .preferredColorScheme(.dark)
        } else {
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
                Text("PixRec")
                    .font(.title.bold())
                    .foregroundColor(.textPrimary)
                ProgressView()
                    .tint(.brand)
            }
        }
    }
}
