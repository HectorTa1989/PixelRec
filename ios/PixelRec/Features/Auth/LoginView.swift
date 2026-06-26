// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

struct LoginView: View {
    @EnvironmentObject var authManager: AuthManager

    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        ZStack {
            // Gradient background
            LinearGradient(
                colors: [Color.pixelBg, Color.pixelBg2],
                startPoint: .top, endPoint: .bottom
            )
            .ignoresSafeArea()

            ScrollView {
                VStack(spacing: 0) {
                    Spacer().frame(height: 80)

                    // Logo
                    ZStack {
                        RoundedRectangle(cornerRadius: 24)
                            .fill(LinearGradient(
                                colors: [.brand, .brandIndigo],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            ))
                            .frame(width: 80, height: 80)
                        Image(systemName: "video.fill")
                            .font(.system(size: 36))
                            .foregroundColor(.white)
                    }

                    Spacer().frame(height: 24)

                    Text("Welcome to PixelRec")
                        .font(.title.bold())
                        .foregroundColor(.textPrimary)

                    Text("AI-powered screen recording")
                        .font(.subheadline)
                        .foregroundColor(.textMuted)
                        .padding(.top, 6)

                    Spacer().frame(height: 48)

                    // Form
                    VStack(spacing: 16) {
                        PixelTextField(
                            title: "Email",
                            text: $email,
                            icon: "envelope.fill",
                            keyboardType: .emailAddress
                        )

                        PixelSecureField(
                            title: "Password",
                            text: $password,
                            showPassword: $showPassword
                        )
                    }
                    .padding(.horizontal, 32)

                    // Error
                    if let error = errorMessage {
                        Text(error)
                            .font(.caption)
                            .foregroundColor(.pixelError)
                            .padding(.top, 12)
                            .padding(.horizontal, 32)
                            .multilineTextAlignment(.center)
                            .transition(.opacity)
                    }

                    Spacer().frame(height: 32)

                    // Sign in button
                    Button {
                        Task { await signIn() }
                    } label: {
                        ZStack {
                            if isLoading {
                                ProgressView().tint(.white)
                            } else {
                                Text("Sign In")
                                    .font(.headline)
                                    .foregroundColor(.white)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(
                            LinearGradient(
                                colors: email.isEmpty || password.isEmpty
                                    ? [Color.surfaceInput, Color.surfaceInput]
                                    : [.brand, .brandIndigo],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                    }
                    .disabled(email.isEmpty || password.isEmpty || isLoading)
                    .padding(.horizontal, 32)

                    HStack {
                        VStack { Divider().background(Color.surfaceBorder) }
                        Text("OR")
                            .font(.caption)
                            .foregroundColor(.textMuted)
                            .padding(.horizontal, 8)
                        VStack { Divider().background(Color.surfaceBorder) }
                    }
                    .padding(.horizontal, 32)
                    .padding(.vertical, 16)

                    // Social login row
                    HStack(spacing: 12) {
                        Button {
                            Task { await signInOAuth(provider: "google", email: "google_vip@pixelrec.com", name: "Google VIP User") }
                        } label: {
                            Text("🌐 Google")
                                .font(.subheadline.bold())
                                .foregroundColor(.textPrimary)
                                .frame(maxWidth: .infinity)
                                .frame(height: 48)
                                .background(Color.surface)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 12)
                                        .stroke(Color.surfaceBorder, lineWidth: 1)
                                )
                        }

                        Button {
                            Task { await signInOAuth(provider: "apple", email: "apple_pro@pixelrec.com", name: "Apple Pro User") }
                        } label: {
                            Text("🍎 Apple")
                                .font(.subheadline.bold())
                                .foregroundColor(.textPrimary)
                                .frame(maxWidth: .infinity)
                                .frame(height: 48)
                                .background(Color.surface)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 12)
                                        .stroke(Color.surfaceBorder, lineWidth: 1)
                                )
                        }
                    }
                    .padding(.horizontal, 32)

                    Button {
                        authManager.continueAsGuest()
                    } label: {
                        Text("Continue as Guest (Free Tier)")
                            .font(.subheadline.bold())
                            .foregroundColor(.brand)
                    }
                    .padding(.top, 24)

                    Spacer().frame(height: 60)
                }
            }
        }
        .animation(.easeInOut(duration: 0.2), value: errorMessage)
    }

    private func signIn() async {
        isLoading = true
        errorMessage = nil
        do {
            let response = try await PixelRecAPIClient.shared.login(email: email.trimmingCharacters(in: .whitespaces), password: password)
            await authManager.saveSession(token: response.accessToken, user: response.user)
        } catch APIError.unauthorized {
            errorMessage = "Invalid email or password."
        } catch APIError.networkError {
            errorMessage = "Cannot connect to server. Check your connection."
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func signInOAuth(provider: String, email: String, name: String) async {
        isLoading = true
        errorMessage = nil
        do {
            let response = try await PixelRecAPIClient.shared.oauthLogin(provider: provider, email: email, name: name)
            await authManager.saveSession(token: response.accessToken, user: response.user)
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}

// ── Reusable field components ─────────────────────────────────────────────────

struct PixelTextField: View {
    let title: String
    @Binding var text: String
    let icon: String
    var keyboardType: UIKeyboardType = .default

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .foregroundColor(text.isEmpty ? .textMuted : .brand)
                .frame(width: 20)
            TextField(title, text: $text)
                .keyboardType(keyboardType)
                .autocapitalization(.none)
                .disableAutocorrection(true)
                .foregroundColor(.textPrimary)
        }
        .padding(16)
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(text.isEmpty ? Color.surfaceBorder : Color.brand.opacity(0.6), lineWidth: 1)
        )
    }
}

struct PixelSecureField: View {
    let title: String
    @Binding var text: String
    @Binding var showPassword: Bool

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "lock.fill")
                .foregroundColor(text.isEmpty ? .textMuted : .brand)
                .frame(width: 20)
            Group {
                if showPassword {
                    TextField(title, text: $text)
                } else {
                    SecureField(title, text: $text)
                }
            }
            .foregroundColor(.textPrimary)
            .autocapitalization(.none)

            Button {
                showPassword.toggle()
            } label: {
                Image(systemName: showPassword ? "eye.slash.fill" : "eye.fill")
                    .foregroundColor(.textMuted)
            }
        }
        .padding(16)
        .background(Color.surface)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(text.isEmpty ? Color.surfaceBorder : Color.brand.opacity(0.6), lineWidth: 1)
        )
    }
}
