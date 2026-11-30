// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS � Proprietary

import Foundation
import Qonversion

// MARK: - Entitlement IDs (must match Qonversion Dashboard)
enum QEntitlement {
    static let creator    = "creator"
    static let teams      = "teams"
    static let sales      = "sales"
    static let enterprise = "enterprise"
}

// MARK: - Product IDs (must match App Store Connect)
enum QProduct {
    static let creatorMonthly = "pixelrec_creator_monthly"
    static let creatorAnnual  = "pixelrec_creator_annual"
    static let teamsMonthly   = "pixelrec_teams_monthly"
    static let teamsAnnual    = "pixelrec_teams_annual"
    static let salesMonthly   = "pixelrec_sales_monthly"
    static let salesAnnual    = "pixelrec_sales_annual"
}

enum QonversionServiceError: LocalizedError {
    case productNotFound(String)

    var errorDescription: String? {
        switch self {
        case .productNotFound(let id):
            return "The App Store product '\(id)' is not available."
        }
    }
}

// MARK: - Service Protocol

protocol BillingServiceProtocol {
    var entitlements: [String: Bool] { get async }
    func availableProductIDs() async throws -> Set<String>
    func purchase(productId: String) async throws
    func restore() async throws
    func identify(userId: String) async
    func logout() async
}

// MARK: - Implementation

actor QonversionService: BillingServiceProtocol {

    static let shared = QonversionService()

    // TODO: replace with your Qonversion Project Key from the dashboard
    private static let projectKey = "raMFfEKIzXQs4RtFRWGLtTG_1D_DLEoM"

    // MARK: SDK Launch � call once from PixelRecApp before first view renders

    static func launch() {
        let config = Qonversion.Configuration(
            projectKey: projectKey,
            launchMode: .subscriptionManagement
        )
        config.setEntitlementsCacheLifetime(.month)
        Qonversion.initWithConfig(config)
    }

    // MARK: BillingServiceProtocol

    var entitlements: [String: Bool] {
        get async {
            do {
                let map = try await Qonversion.shared().checkEntitlements()
                return map.mapValues { $0.isActive }
            } catch {
                return [:]
            }
        }
    }

    /// Fetch the products currently returned by App Store Connect through
    /// Qonversion. The paywall uses this before enabling a purchase button so
    /// customers are never sent into a purchase flow for an unconfigured SKU.
    func availableProductIDs() async throws -> Set<String> {
        let products = try await Qonversion.shared().products()
        return Set(products.keys)
    }

    func purchase(productId: String) async throws {
        let products = try await Qonversion.shared().products()
        guard let product = products[productId] else {
            throw QonversionServiceError.productNotFound(productId)
        }
        _ = try await Qonversion.shared().purchase(product)
    }

    func restore() async throws {
        _ = try await Qonversion.shared().restore()
    }

    func identify(userId: String) async {
        try? await Qonversion.shared().identify(userId)
    }

    func logout() async {
        Qonversion.shared().logout()
    }

    // MARK: Convenience

    func isActive(_ entitlementId: String) async -> Bool {
        await entitlements[entitlementId] == true
    }

    /// Returns the highest active PixelRec plan string
    func activePlan() async -> String {
        let ents = await entitlements
        if ents[QEntitlement.enterprise] == true { return "enterprise" }
        if ents[QEntitlement.sales]      == true { return "sales" }
        if ents[QEntitlement.teams]      == true { return "teams" }
        if ents[QEntitlement.creator]    == true { return "creator" }
        return "free"
    }
}
