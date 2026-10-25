// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import Foundation
import Security
import Combine

// ── Auth State ────────────────────────────────────────────────────────────────

enum AuthState: Equatable {
    case loading
    case unauthenticated
    case guest
    case authenticated(AuthUser)
}

// ── AuthManager ───────────────────────────────────────────────────────────────

/// Persists JWT token in Keychain and user profile in UserDefaults.
/// Publishes `authState` so the UI reacts reactively to login/logout.
///
/// Functional equivalent of the Android `AuthManager` (EncryptedSharedPreferences)
/// and the web `localStorage` token storage in `web/lib/api.ts`.
@MainActor
final class AuthManager: ObservableObject {

    static let shared = AuthManager()

    @Published private(set) var authState: AuthState = .loading
    @Published private(set) var currentUser: AuthUser?

    private let tokenKey  = "pixelrec.token"
    private let userKey   = "pixelrec.user"
    private let guestKey  = "pixelrec.isGuest"
    private let api       = PixelRecAPIClient.shared

    private var unauthorizedObserver: AnyCancellable?

    init() {
        restore()
        // Listen for 401 from the API client
        unauthorizedObserver = NotificationCenter.default
            .publisher(for: .pixelRecUnauthorized)
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in self?.clearSession() }
    }

    var token: String? {
        KeychainHelper.read(key: tokenKey)
    }

    // ── Session Management ────────────────────────────────────────────────────

    func saveSession(token: String, user: AuthUser) async {
        KeychainHelper.write(key: tokenKey, value: token)
        if let data = try? JSONEncoder().encode(user) {
            UserDefaults.standard.set(data, forKey: userKey)
        }
        UserDefaults.standard.set(false, forKey: guestKey)
        await api.setToken(token)
        currentUser = user
        authState = .authenticated(user)
    }

    func continueAsGuest() {
        KeychainHelper.delete(key: tokenKey)
        UserDefaults.standard.removeObject(forKey: userKey)
        UserDefaults.standard.set(true, forKey: guestKey)
        Task { await api.setToken(nil) }
        currentUser = nil
        authState = .guest
    }

    func updateToken(_ newToken: String) async {
        KeychainHelper.write(key: tokenKey, value: newToken)
        await api.setToken(newToken)
    }

    func clearSession() {
        KeychainHelper.delete(key: tokenKey)
        UserDefaults.standard.removeObject(forKey: userKey)
        UserDefaults.standard.set(false, forKey: guestKey)
        Task { await api.setToken(nil) }
        currentUser = nil
        authState = .unauthenticated
    }

    func deleteAccount() async throws {
        try await api.deleteAccount()
        clearSession()
    }

    // ── Restore on Launch ─────────────────────────────────────────────────────

    private func restore() {
        let isGuestUser = UserDefaults.standard.bool(forKey: guestKey)
        
        guard let token = KeychainHelper.read(key: tokenKey),
              let data = UserDefaults.standard.data(forKey: userKey),
              let user = try? JSONDecoder().decode(AuthUser.self, from: data)
        else {
            if isGuestUser {
                authState = .guest
            } else {
                authState = .unauthenticated
            }
            return
        }
        Task {
            await api.setToken(token)
        }
        currentUser = user
        authState = .authenticated(user)
    }
}

// ── Keychain Helper ───────────────────────────────────────────────────────────

enum KeychainHelper {

    @discardableResult
    static func write(key: String, value: String) -> Bool {
        let data = value.data(using: .utf8)!
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
            kSecValueData as String: data,
        ]
        SecItemDelete(query as CFDictionary)
        let status = SecItemAdd(query as CFDictionary, nil)
        return status == errSecSuccess
    }

    static func read(key: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess,
              let data = result as? Data,
              let string = String(data: data, encoding: .utf8)
        else { return nil }
        return string
    }

    @discardableResult
    static func delete(key: String) -> Bool {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
        ]
        return SecItemDelete(query as CFDictionary) == errSecSuccess
    }
}

// ── Actor extension to set token ──────────────────────────────────────────────

extension PixelRecAPIClient {
    func setToken(_ token: String?) {
        self.token = token
    }
}
