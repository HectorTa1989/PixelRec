// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

struct SettingsView: View {
    @EnvironmentObject var authManager: AuthManager
    @State private var showLogoutAlert = false
    @State private var showDeleteAccountAlert = false
    @State private var isDeletingAccount = false
    @State private var deletionError: String?
    @State private var subscription: SubscriptionInfo?

    var user: AuthUser? { authManager.currentUser }

    var body: some View {
        NavigationStack {
            ZStack {
                Color.pixelBg.ignoresSafeArea()

                ScrollView {
                    VStack(spacing: 20) {
                        Spacer().frame(height: 8)

                        // Profile Card
                        if let user {
                            ProfileCard(user: user, subscription: subscription)
                        }

                        // App info section
                        SettingsSection(title: "App") {
                            SettingsRow(icon: "info.circle.fill", title: "Version", value: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0")
                            Divider().background(Color.surfaceBorder).padding(.leading, 48)
                            SettingsRow(icon: "server.rack", title: "API Server", value: APIConfig.baseURL.replacingOccurrences(of: "https://", with: ""))
                        }

                        // Account section
                        SettingsSection(title: "Account") {
                            NavigationLink(destination: BillingView()) {
                                SettingsRow(icon: "creditcard.fill", title: "Billing & Plans", value: user?.plan.capitalized ?? "Free", showChevron: true)
                            }
                            if user != nil {
                                Divider().background(Color.surfaceBorder).padding(.leading, 48)
                                Button {
                                    showDeleteAccountAlert = true
                                } label: {
                                    SettingsRow(
                                        icon: "person.crop.circle.badge.minus",
                                        title: isDeletingAccount ? "Deleting Account…" : "Delete Account",
                                        isDestructive: true
                                    )
                                }
                                .disabled(isDeletingAccount)
                            }
                        }

                        SettingsSection(title: "Help & Legal") {
                            Link(destination: URL(string: "https://github.com/HectorTa1989/PixelRec/blob/main/PRIVACY.md")!) {
                                SettingsRow(icon: "hand.raised.fill", title: "Privacy Policy", showChevron: true)
                            }
                            Divider().background(Color.surfaceBorder).padding(.leading, 48)
                            Link(destination: URL(string: "https://github.com/HectorTa1989/PixelRec/blob/codex/ios-release-scaffold/SUPPORT.md")!) {
                                SettingsRow(icon: "questionmark.circle.fill", title: "Support", showChevron: true)
                            }
                        }

                        // Logout
                        SettingsSection(title: "Session") {
                            Button {
                                showLogoutAlert = true
                            } label: {
                                SettingsRow(icon: "arrow.right.square.fill", title: "Sign Out", isDestructive: true)
                            }
                        }

                        Spacer().frame(height: 40)
                    }
                    .padding(.horizontal)
                }
            }
            .navigationTitle("Settings")
            .alert("Sign Out", isPresented: $showLogoutAlert) {
                Button("Sign Out", role: .destructive) { authManager.clearSession() }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("Are you sure you want to sign out?")
            }
            .alert("Delete Account Permanently?", isPresented: $showDeleteAccountAlert) {
                Button("Delete Account", role: .destructive) {
                    Task { await deleteAccount() }
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("This deletes your PixRec account, cloud recordings, shared links, and associated data. Any Apple subscription continues until you cancel it in App Store subscription settings.")
            }
            .alert(
                "Account Deletion Failed",
                isPresented: Binding(
                    get: { deletionError != nil },
                    set: { if !$0 { deletionError = nil } }
                )
            ) {
                Button("OK") { deletionError = nil }
            } message: {
                Text(deletionError ?? "Please try again.")
            }
            .task { await loadSubscription() }
        }
    }

    private func loadSubscription() async {
        subscription = try? await PixelRecAPIClient.shared.getSubscription()
    }

    private func deleteAccount() async {
        isDeletingAccount = true
        defer { isDeletingAccount = false }

        do {
            try await authManager.deleteAccount()
        } catch {
            deletionError = error.localizedDescription
        }
    }
}

// ── Profile Card ──────────────────────────────────────────────────────────────

struct ProfileCard: View {
    let user: AuthUser
    let subscription: SubscriptionInfo?

    var avatarLetter: String {
        (user.name?.first ?? user.email.first).map { String($0).uppercased() } ?? "?"
    }

    var body: some View {
        HStack(spacing: 16) {
            ZStack {
                Circle()
                    .fill(LinearGradient(colors: [.brand, .brandIndigo], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 56, height: 56)
                Text(avatarLetter)
                    .font(.title2.bold())
                    .foregroundColor(.white)
            }

            VStack(alignment: .leading, spacing: 4) {
                Text(user.name ?? "User")
                    .font(.headline)
                    .foregroundColor(.textPrimary)
                Text(user.email)
                    .font(.caption)
                    .foregroundColor(.textMuted)
                HStack(spacing: 6) {
                    Text(user.plan.capitalized)
                        .font(.caption.weight(.semibold))
                        .foregroundColor(.brandLight)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Color.brand.opacity(0.15))
                        .clipShape(RoundedRectangle(cornerRadius: 6))

                    if let sub = subscription, sub.status == "active" {
                        Image(systemName: "checkmark.seal.fill")
                            .font(.caption)
                            .foregroundColor(.success)
                    }
                }
            }
            Spacer()
        }
        .padding(16)
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.surfaceBorder, lineWidth: 1))
    }
}

// ── Settings Section + Row ────────────────────────────────────────────────────

struct SettingsSection<Content: View>: View {
    let title: String
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title.uppercased())
                .font(.caption.weight(.semibold))
                .foregroundColor(.textMuted)
                .padding(.leading, 4)
                .padding(.bottom, 6)

            VStack(spacing: 0) {
                content()
            }
            .background(Color.surface)
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.surfaceBorder, lineWidth: 1))
        }
    }
}

struct SettingsRow: View {
    let icon: String
    let title: String
    var value: String? = nil
    var isDestructive: Bool = false
    var showChevron: Bool = false

    var tint: Color { isDestructive ? .pixelError : .brand }

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .foregroundColor(tint)
                .frame(width: 22)
            Text(title)
                .font(.subheadline)
                .foregroundColor(isDestructive ? .pixelError : .textPrimary)
            Spacer()
            if let value {
                Text(value).font(.caption).foregroundColor(.textMuted)
            }
            if showChevron {
                Image(systemName: "chevron.right").font(.caption).foregroundColor(.textMuted)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
    }
}
