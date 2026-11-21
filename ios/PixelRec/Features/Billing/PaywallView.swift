// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI
import Qonversion

// MARK: - Plan Tier Model

struct PlanTier: Identifiable {
    let id: String          // Qonversion entitlement id
    let name: String
    let description: String
    let icon: String        // SF Symbol
    let color: Color
    let monthlyProductId: String
    let annualProductId: String
    let monthlyPrice: String
    let annualPrice: String
    let features: [String]
}

extension PlanTier {
    static let all: [PlanTier] = [
        PlanTier(
            id: QEntitlement.creator,
            name: "Creator",
            description: "For founders & marketers",
            icon: "wand.and.stars",
            color: .brand,
            monthlyProductId: QProduct.creatorMonthly,
            annualProductId:  QProduct.creatorAnnual,
            monthlyPrice: "$12",
            annualPrice: "$99",
            features: ["AI zoom & captions", "Script generation", "Social exports", "Brand kit", "50 recordings/mo"]
        ),
        PlanTier(
            id: QEntitlement.teams,
            name: "Teams",
            description: "For product teams",
            icon: "person.3.fill",
            color: .brandIndigo,
            monthlyProductId: QProduct.teamsMonthly,
            annualProductId:  QProduct.teamsAnnual,
            monthlyPrice: "$99",
            annualPrice: "$899",
            features: ["Everything in Creator", "Team library", "Landing page embed", "Analytics dashboard", "Unlimited recordings"]
        ),
        PlanTier(
            id: QEntitlement.sales,
            name: "Sales",
            description: "For AEs & SDRs",
            icon: "chart.line.uptrend.xyaxis",
            color: Color(hue: 0.55, saturation: 0.8, brightness: 0.9),
            monthlyProductId: QProduct.salesMonthly,
            annualProductId:  QProduct.salesAnnual,
            monthlyPrice: "$49",
            annualPrice: "$449",
            features: ["Personalised AI intro", "CRM sync", "Viewer tracking", "CTAs & lead capture", "Priority support"]
        ),
    ]
}

// MARK: - ViewModel

@MainActor
final class PaywallViewModel: ObservableObject {
    @Published var selectedTier: PlanTier = PlanTier.all[0]
    @Published var isAnnual = false
    @Published var isLoading = false
    @Published private(set) var availableProductIDs = Set<String>()
    @Published private(set) var productsLoaded = false
    @Published var alert: AlertContent?
    @Published var purchaseSuccess = false

    struct AlertContent: Identifiable {
        let id = UUID()
        let title: String
        let message: String
    }

    var activeProductId: String {
        isAnnual ? selectedTier.annualProductId : selectedTier.monthlyProductId
    }

    var isSelectedProductAvailable: Bool {
        availableProductIDs.contains(activeProductId)
    }

    func loadProducts() {
        Task {
            do {
                availableProductIDs = try await QonversionService.shared.availableProductIDs()
            } catch {
                availableProductIDs = []
            }
            productsLoaded = true
        }
    }

    func purchase() {
        isLoading = true
        Task {
            do {
                try await QonversionService.shared.purchase(productId: activeProductId)
                purchaseSuccess = true
            } catch {
                alert = AlertContent(
                    title: "Purchase Failed",
                    message: error.localizedDescription
                )
            }
            isLoading = false
        }
    }

    func restore() {
        isLoading = true
        Task {
            do {
                try await QonversionService.shared.restore()
                alert = AlertContent(
                    title: "Purchases Restored",
                    message: "Your previous purchases have been restored."
                )
            } catch {
                alert = AlertContent(
                    title: "Restore Failed",
                    message: error.localizedDescription
                )
            }
            isLoading = false
        }
    }
}

// MARK: - Native SwiftUI Paywall

struct PaywallView: View {
    @StateObject private var vm = PaywallViewModel()
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack {
            // Background gradient
            LinearGradient(
                colors: [Color(hex: "#0D0D14"), Color(hex: "#12101F")],
                startPoint: .top, endPoint: .bottom
            )
            .ignoresSafeArea()

            ScrollView(showsIndicators: false) {
                VStack(spacing: 28) {
                    // Header
                    headerSection

                    // Billing toggle
                    billingToggle

                    // Plan cards
                    ForEach(PlanTier.all) { tier in
                        PlanCard(
                            tier: tier,
                            isAnnual: vm.isAnnual,
                            isSelected: vm.selectedTier.id == tier.id
                        ) {
                            withAnimation(.spring(response: 0.3)) {
                                vm.selectedTier = tier
                            }
                        }
                    }

                    // CTA
                    ctaSection

                    // Footer links
                    footerLinks

                    Spacer().frame(height: 40)
                }
                .padding(.horizontal, 20)
                .padding(.top, 16)
            }

            // Loading overlay
            if vm.isLoading {
                Color.black.opacity(0.5).ignoresSafeArea()
                ProgressView()
                    .tint(.brand)
                    .scaleEffect(1.5)
            }
        }
        .navigationTitle("Upgrade PixRec")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .alert(item: $vm.alert) { a in
            Alert(title: Text(a.title), message: Text(a.message), dismissButton: .default(Text("OK")))
        }
        .onChange(of: vm.purchaseSuccess) { success in
            if success { dismiss() }
        }
        .task {
            vm.loadProducts()
        }
    }

    // MARK: Subviews

    private var headerSection: some View {
        VStack(spacing: 8) {
            Image(systemName: "sparkles")
                .font(.system(size: 44))
                .foregroundStyle(
                    LinearGradient(
                        colors: [.brand, .brandIndigo],
                        startPoint: .topLeading, endPoint: .bottomTrailing
                    )
                )
                .padding(.top, 8)

            Text("Unlock PixRec Pro")
                .font(.title.bold())
                .foregroundColor(.textPrimary)

            Text("Turn recordings into polished product stories.\nAI-powered. One click.")
                .font(.subheadline)
                .foregroundColor(.textMuted)
                .multilineTextAlignment(.center)
        }
    }

    private var billingToggle: some View {
        HStack(spacing: 0) {
            toggleTab(label: "Monthly", selected: !vm.isAnnual) {
                withAnimation { vm.isAnnual = false }
            }
            toggleTab(label: "Annual  ?? Save 30%", selected: vm.isAnnual) {
                withAnimation { vm.isAnnual = true }
            }
        }
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.surfaceBorder, lineWidth: 1))
    }

    private func toggleTab(label: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label)
                .font(.subheadline.weight(selected ? .semibold : .regular))
                .foregroundColor(selected ? .white : .textMuted)
                .padding(.vertical, 10)
                .frame(maxWidth: .infinity)
                .background(selected ? Color.brand : Color.clear)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .padding(2)
        }
        .buttonStyle(.plain)
    }

    private var ctaSection: some View {
        VStack(spacing: 12) {
            Button {
                vm.purchase()
            } label: {
                HStack {
                    if vm.isLoading {
                        ProgressView().tint(.white)
                    } else {
                        Text("Start \(vm.selectedTier.name) Plan")
                            .font(.headline)
                            .foregroundColor(.white)
                    }
                }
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
            .disabled(vm.isLoading || !vm.productsLoaded || !vm.isSelectedProductAvailable)
            .buttonStyle(.plain)

            if vm.productsLoaded && !vm.isSelectedProductAvailable {
                Text("This plan is not available in the App Store yet.")
                    .font(.caption)
                    .foregroundColor(.textMuted)
                    .multilineTextAlignment(.center)
            }

            Text(
                vm.isAnnual
                    ? "\(vm.selectedTier.annualPrice)/year — billed annually via App Store"
                    : "\(vm.selectedTier.monthlyPrice)/month — billed monthly via App Store"
            )
            .font(.caption)
            .foregroundColor(.textMuted)
        }
    }

    private var footerLinks: some View {
        HStack(spacing: 20) {
            Button("Restore Purchases") { vm.restore() }
            Link("Privacy Policy",  destination: URL(string: "https://pixelrec.app/privacy")!)
            Link("Terms of Use",    destination: URL(string: "https://pixelrec.app/terms")!)
        }
        .font(.caption)
        .foregroundColor(.textMuted)
    }
}

// MARK: - Plan Card

struct PlanCard: View {
    let tier: PlanTier
    let isAnnual: Bool
    let isSelected: Bool
    let onTap: () -> Void

    var displayPrice: String {
        isAnnual ? "\(tier.annualPrice)/yr" : "\(tier.monthlyPrice)/mo"
    }

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 16) {
                // Title row
                HStack {
                    Image(systemName: tier.icon)
                        .foregroundColor(tier.color)
                        .font(.title3)
                        .frame(width: 36, height: 36)
                        .background(tier.color.opacity(0.15))
                        .clipShape(RoundedRectangle(cornerRadius: 10))

                    VStack(alignment: .leading, spacing: 2) {
                        Text(tier.name).font(.headline).foregroundColor(.textPrimary)
                        Text(tier.description).font(.caption).foregroundColor(.textMuted)
                    }
                    Spacer()
                    Text(displayPrice)
                        .font(.subheadline.bold())
                        .foregroundColor(tier.color)
                }

                // Feature list
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(tier.features, id: \.self) { feature in
                        HStack(spacing: 8) {
                            Image(systemName: "checkmark.circle.fill")
                                .foregroundColor(tier.color)
                                .font(.caption)
                            Text(feature)
                                .font(.caption)
                                .foregroundColor(.textMuted)
                        }
                    }
                }
            }
            .padding(16)
            .background(Color.surface)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .overlay(
                RoundedRectangle(cornerRadius: 16)
                    .stroke(isSelected ? tier.color : Color.surfaceBorder, lineWidth: isSelected ? 2 : 1)
            )
            .shadow(color: isSelected ? tier.color.opacity(0.25) : .clear, radius: 8, y: 4)
        }
        .buttonStyle(.plain)
        .animation(.spring(response: 0.25), value: isSelected)
    }
}

// MARK: - Hex Color helper (if not already in DesignSystem)

private extension Color {
    init(hex: String) {
        let scanner = Scanner(string: hex.hasPrefix("#") ? String(hex.dropFirst()) : hex)
        var rgb: UInt64 = 0
        scanner.scanHexInt64(&rgb)
        let r = Double((rgb >> 16) & 0xFF) / 255.0
        let g = Double((rgb >> 8)  & 0xFF) / 255.0
        let b = Double(rgb         & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}
