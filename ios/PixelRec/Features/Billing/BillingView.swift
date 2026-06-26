// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI
import WebKit

struct BillingView: View {
    @State private var portalURL: URL?
    @State private var isLoading = true

    var body: some View {
        ZStack {
            Color.pixelBg.ignoresSafeArea()

            if isLoading {
                ProgressView().tint(.brand)
            } else if let url = portalURL {
                WebView(url: url)
                    .ignoresSafeArea(edges: .bottom)
            } else {
                VStack(spacing: 12) {
                    Image(systemName: "creditcard.fill").font(.largeTitle).foregroundColor(.brand)
                    Text("Could not load billing portal").foregroundColor(.textMuted)
                    Button("Retry") { Task { await loadPortal() } }.foregroundColor(.brand)
                }
            }
        }
        .navigationTitle("Billing & Plans")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .task { await loadPortal() }
    }

    private func loadPortal() async {
        isLoading = true
        do {
            let urlString = try await PixelRecAPIClient.shared.getBillingPortalUrl()
            portalURL = URL(string: urlString)
        } catch {
            portalURL = URL(string: "\(APIConfig.dashboardURL)/billing")
        }
        isLoading = false
    }
}

/// WKWebView wrapper — JavaScript-enabled for Polar.sh checkout
struct WebView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.backgroundColor = UIColor(Color.pixelBg)
        webView.isOpaque = false
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        if webView.url != url {
            webView.load(URLRequest(url: url))
        }
    }
}
