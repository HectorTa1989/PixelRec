// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary

import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "PixelRec", template: "%s · PixelRec" },
  description: "AI-powered screen recording — record, enhance, and share product demos.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://app.pixelrec.io"),
  openGraph: {
    type: "website",
    siteName: "PixelRec",
    images: [{ url: "/og.png", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans antialiased bg-[#0a0a0f] text-white`}>
        {children}
      </body>
    </html>
  );
}
