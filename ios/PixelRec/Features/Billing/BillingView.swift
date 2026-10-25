// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

/// Entry point for Billing & Plans.
/// - On iOS, purchases are handled natively via QonversionService / App Store.
/// - The old WKWebView/Polar.sh redirect is replaced with a native PaywallView.
struct BillingView: View {
    @State private var activePlan: String = "free"
    @State private var isLoadingPlan = true

    var body: some View {
        ZStack {
            Color.pixelBg.ignoresSafeArea()

            ScrollView {
                VStack(spacing: 24) {
                    Spacer().frame(height: 8)

                    // Current plan banner
                    currentPlanBanner

                    // Upgrade / Manage CTA
                    if activePlan == "free" {
                        NavigationLink(destination: PaywallView()) {
                            Label("Upgrade to Pro", systemImage: "sparkles")
                                .font(.headline)
                                .foregroundColor(.white)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 16)
                                .background(
                                    LinearGradient(
                                        colors: [.brand, .brandIndigo],
                                        startPoint: .leading, endPoint: .trailing
                                    )
                                )
                                .clipShape(RoundedRectangle(cornerRadius: 14))
                        }
                        .padding(.horizontal)
                    } else {
                        // Paid plan — show manage + cancel links (Apple handles cancellation)
                        VStack(spacing: 12) {
                            Link(destination: URL(string: "https://apps.apple.com/account/subscriptions")!) {
                                Label("Manage Subscription", systemImage: "creditcard.fill")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundColor(.brand)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 14)
                                    .background(Color.brand.opacity(0.12))
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                            }
                            .padding(.horizontal)

                            NavigationLink(destination: PaywallView()) {
                                Text("View All Plans")
                                    .font(.subheadline)
                                    .foregroundColor(.textMuted)
                            }
                        }
                    }

                    // Restore Purchases (required by Apple)
                    Button {
                        Task { try? await QonversionService.shared.restore() }
                    } label: {
                        Text("Restore Purchases")
                            .font(.caption)
                            .foregroundColor(.textMuted)
                    }

                    Spacer().frame(height: 40)
                }
                .padding(.vertical)
            }
        }
        .navigationTitle("Billing & Plans")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .task { await refreshPlan() }
    }

    // MARK: Subviews

    private var currentPlanBanner: some View {
        HStack(spacing: 16) {
            Image(systemName: planIcon)
                .font(.title2)
                .foregroundStyle(
                    LinearGradient(colors: [.brand, .brandIndigo], startPoint: .topLeading, endPoint: .bottomTrailing)
                )
                .frame(width: 48, height: 48)
                .background(Color.brand.opacity(0.12))
                .clipShape(RoundedRectangle(cornerRadius: 12))

            VStack(alignment: .leading, spacing: 4) {
                if isLoadingPlan {
                    ProgressView().tint(.brand)
                } else {
                    Text(activePlan.capitalized + " Plan")
                        .font(.headline).foregroundColor(.textPrimary)
                    Text(activePlan == "free" ? "Upgrade to unlock AI features" : "Active subscription ✓")
                        .font(.caption).foregroundColor(.textMuted)
                }
            }
            Spacer()
        }
        .padding(16)
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.surfaceBorder, lineWidth: 1))
        .padding(.horizontal)
    }

    private var planIcon: String {
        switch activePlan {
        case "creator":    return "wand.and.stars"
        case "teams":      return "person.3.fill"
        case "sales":      return "chart.line.uptrend.xyaxis"
        case "enterprise": return "building.2.fill"
        default:           return "creditcard.fill"
        }
    }

    // MARK: Data

    private func refreshPlan() async {
        isLoadingPlan = true
        activePlan = await QonversionService.shared.activePlan()
        isLoadingPlan = false
    }
}
