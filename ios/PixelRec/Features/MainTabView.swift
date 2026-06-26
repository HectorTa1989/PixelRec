// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

// ── Main Tab View ─────────────────────────────────────────────────────────────

struct MainTabView: View {
    @EnvironmentObject var router: AppRouter
    @EnvironmentObject var authManager: AuthManager
    @StateObject private var store = RecordingStore()

    var body: some View {
        TabView(selection: $router.selectedTab) {
            HomeView()
                .environmentObject(store)
                .tabItem {
                    Label("Library", systemImage: "play.square.stack.fill")
                }
                .tag(AppRouter.Tab.home)

            RecordSetupView()
                .environmentObject(store)
                .tabItem {
                    Label("Record", systemImage: "record.circle.fill")
                }
                .tag(AppRouter.Tab.record)

            SettingsView()
                .tabItem {
                    Label("Settings", systemImage: "gearshape.fill")
                }
                .tag(AppRouter.Tab.settings)
        }
        .tint(.brand)
        .toolbarBackground(Color.surface, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
    }
}
