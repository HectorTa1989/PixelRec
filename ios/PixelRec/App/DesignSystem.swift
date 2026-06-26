// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

// ── Brand Colors — mirrors desktop CSS vars ───────────────────────────────────
extension Color {
    // Primary brand (electric violet / indigo)
    static let brand        = Color(red: 0.545, green: 0.361, blue: 0.965)   // #8B5CF6
    static let brandDark    = Color(red: 0.427, green: 0.165, blue: 0.714)   // #6D28D9
    static let brandIndigo  = Color(red: 0.388, green: 0.400, blue: 0.945)   // #6366F1
    static let brandLight   = Color(red: 0.655, green: 0.545, blue: 0.980)   // #A78BFA
    static let brandCyan    = Color(red: 0.133, green: 0.827, blue: 0.933)   // #22D3EE

    // Surfaces (dark mode hierarchy)
    static let pixelBg      = Color(red: 0.039, green: 0.039, blue: 0.059)   // #0A0A0F
    static let pixelBg2     = Color(red: 0.059, green: 0.059, blue: 0.090)   // #0F0F17
    static let surface       = Color(red: 0.086, green: 0.086, blue: 0.122)   // #161622
    static let surfaceElevated = Color(red: 0.118, green: 0.118, blue: 0.180) // #1E1E2E
    static let surfaceInput  = Color(red: 0.165, green: 0.165, blue: 0.239)   // #2A2A3D
    static let surfaceBorder = Color(red: 0.239, green: 0.239, blue: 0.329)   // #3D3D54

    // Text
    static let textPrimary   = Color(red: 0.973, green: 0.973, blue: 1.000)   // #F8F8FF
    static let textSecondary = Color(red: 0.667, green: 0.667, blue: 0.686)   // #AAAAAF
    static let textMuted     = Color(red: 0.420, green: 0.420, blue: 0.478)   // #6B6B7A

    // Semantic
    static let success = Color(red: 0.133, green: 0.773, blue: 0.369)         // #22C55E
    static let warning = Color(red: 0.961, green: 0.620, blue: 0.043)         // #F59E0B
    static let pixelError = Color(red: 0.937, green: 0.267, blue: 0.267)      // #EF4444
    static let recordRed = Color(red: 0.937, green: 0.267, blue: 0.267)

    // Gradient helpers
    static let brandGradient = [Color.brand, Color.brandIndigo]
}

// ── Font ──────────────────────────────────────────────────────────────────────
extension Font {
    static func inter(_ size: CGFloat, weight: Weight = .regular) -> Font {
        .custom("Inter", size: size).weight(weight)
    }
}

// ── View Modifiers ────────────────────────────────────────────────────────────
extension View {
    func brandCard() -> some View {
        self
            .background(Color.surface)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .overlay(
                RoundedRectangle(cornerRadius: 16)
                    .stroke(Color.surfaceBorder, lineWidth: 1)
            )
    }

    func gradientBackground() -> some View {
        self.background(
            LinearGradient(
                colors: [Color.pixelBg, Color.pixelBg2],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()
        )
    }
}

// ── App Router ────────────────────────────────────────────────────────────────
class AppRouter: ObservableObject {
    @Published var selectedTab: Tab = .home

    enum Tab: Int {
        case home, record, settings
    }
}
