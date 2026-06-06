// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary

import { billing } from "./api";

export type Plan = "free" | "creator" | "teams" | "sales" | "enterprise";

export interface PricingTier {
  id: Plan;
  name: string;
  price: string;
  priceNote?: string;
  description: string;
  features: string[];
  cta: string;
  highlighted?: boolean;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    description: "For individuals and open source devs",
    features: [
      "Local recording (Recordly core)",
      "Whisper captions (local)",
      "Bug report recording",
      "Console + network log capture",
      "5 cloud exports per month",
      "1GB cloud storage",
    ],
    cta: "Get started free",
  },
  {
    id: "creator",
    name: "Creator",
    price: "$12",
    priceNote: "/ month",
    description: "For founders and indie makers",
    features: [
      "Everything in Free",
      "AI script generation",
      "AI voiceover (ElevenLabs)",
      "Smart zoom suggestions",
      "Social export presets",
      "Brand kit (colors, fonts, logo)",
      "Shareable links + embed codes",
      "50 cloud exports / month",
    ],
    cta: "Start Creator",
    highlighted: true,
  },
  {
    id: "teams",
    name: "Teams",
    price: "$99",
    priceNote: "/ month",
    description: "For product and marketing teams",
    features: [
      "Everything in Creator",
      "Brand kit with watermark",
      "Team recording library",
      "Landing page embed",
      "Viewer analytics",
      "CTA links on share pages",
      "500 exports / month",
      "Priority AI processing",
    ],
    cta: "Start Teams",
  },
  {
    id: "sales",
    name: "Sales",
    price: "$49",
    priceNote: "/ user / month",
    description: "For AEs and SDR teams",
    features: [
      "Personalized demo recordings",
      "AI intro personalization",
      "Viewer tracking per contact",
      "CTA booking links",
      "Team demo templates",
      "1,000 exports / month",
    ],
    cta: "Start Sales",
  },
];

/**
 * Redirects user to Polar.sh checkout for the given plan.
 */
export async function startCheckout(
  token: string,
  plan: "creator" | "teams" | "sales",
): Promise<void> {
  const { checkout_url } = await billing.createCheckout(token, plan);
  window.location.href = checkout_url;
}

/**
 * Opens Polar.sh customer portal for subscription management.
 */
export async function openBillingPortal(token: string): Promise<void> {
  const { portal_url } = await billing.getPortalUrl(token);
  window.location.href = portal_url;
}

export function planLabel(plan: Plan): string {
  return { free: "Free", creator: "Creator", teams: "Teams", sales: "Sales", enterprise: "Enterprise" }[plan] ?? plan;
}

export function canUseFeature(plan: Plan, feature: "script" | "voiceover" | "zoom" | "analytics" | "watermark"): boolean {
  const matrix: Record<string, Plan[]> = {
    script:     ["creator", "teams", "sales", "enterprise"],
    voiceover:  ["creator", "teams", "sales", "enterprise"],
    zoom:       ["creator", "teams", "sales", "enterprise"],
    analytics:  ["teams", "sales", "enterprise"],
    watermark:  ["teams", "sales", "enterprise"],
  };
  return (matrix[feature] ?? []).includes(plan);
}
