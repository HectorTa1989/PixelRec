// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useEffect, useState } from "react";
import { PRICING_TIERS, startCheckout, openBillingPortal, type Plan } from "../../../lib/polar";
import { billing } from "../../../lib/api";

export default function BillingPage() {
  const [token, setToken] = useState<string | null>(null);
  const [currentPlan, setCurrentPlan] = useState<string>("free");
  const [periodEnd, setPeriodEnd] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);

  useEffect(() => {
    const t = localStorage.getItem("pixelrec_token");
    setToken(t);
    if (!t) return;

    billing.getSubscription(t)
      .then((sub) => {
        setCurrentPlan(sub.plan);
        setPeriodEnd(sub.current_period_end ?? null);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  async function handleCheckout(plan: "creator" | "teams" | "sales") {
    if (!token) return;
    setCheckoutLoading(plan);
    try {
      await startCheckout(token, plan);
    } catch (e) {
      console.error(e);
      setCheckoutLoading(null);
    }
  }

  async function handlePortal() {
    if (!token) return;
    await openBillingPortal(token);
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Billing</h1>
        <p className="mt-1 text-sm text-white/40">
          Manage your subscription and upgrade your plan.
        </p>
      </div>

      {/* Current plan */}
      {!loading && (
        <div className="mb-8 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-6 py-4">
          <div>
            <p className="text-sm text-white/40">Current plan</p>
            <p className="mt-0.5 text-lg font-semibold capitalize">{currentPlan}</p>
            {periodEnd && (
              <p className="text-xs text-white/30">
                Renews {new Date(periodEnd).toLocaleDateString()}
              </p>
            )}
          </div>
          {currentPlan !== "free" && (
            <button
              onClick={handlePortal}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:bg-white/5"
            >
              Manage subscription →
            </button>
          )}
        </div>
      )}

      {/* Pricing grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PRICING_TIERS.map((tier) => {
          const isCurrent = tier.id === currentPlan;
          const isPaid = tier.id !== "free";

          return (
            <div
              key={tier.id}
              className={`relative flex flex-col rounded-xl border p-6 ${
                tier.highlighted
                  ? "border-indigo-500/50 bg-indigo-600/10"
                  : "border-white/[0.06] bg-white/[0.03]"
              }`}
            >
              {tier.highlighted && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-indigo-600 px-3 py-0.5 text-xs font-medium text-white">
                  Most popular
                </div>
              )}

              <div className="mb-4">
                <p className="font-semibold">{tier.name}</p>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-3xl font-bold">{tier.price}</span>
                  {tier.priceNote && (
                    <span className="text-sm text-white/40">{tier.priceNote}</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-white/40">{tier.description}</p>
              </div>

              <ul className="mb-6 flex flex-1 flex-col gap-1.5 text-sm">
                {tier.features.map((f) => (
                  <li key={f} className="flex gap-2 text-white/70">
                    <span className="mt-0.5 text-indigo-400">✓</span>
                    {f}
                  </li>
                ))}
              </ul>

              {isCurrent ? (
                <div className="rounded-lg border border-white/10 py-2 text-center text-sm text-white/40">
                  Current plan
                </div>
              ) : tier.id === "enterprise" ? (
                <a
                  href="mailto:sales@pixelrec.io"
                  className="rounded-lg border border-white/10 py-2 text-center text-sm hover:bg-white/5"
                >
                  Contact sales
                </a>
              ) : isPaid ? (
                <button
                  onClick={() => handleCheckout(tier.id as "creator" | "teams" | "sales")}
                  disabled={checkoutLoading === tier.id}
                  className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                    tier.highlighted
                      ? "bg-indigo-600 text-white hover:bg-indigo-500"
                      : "border border-white/10 hover:bg-white/5"
                  } disabled:opacity-50`}
                >
                  {checkoutLoading === tier.id ? "Redirecting…" : tier.cta}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="mt-6 text-center text-xs text-white/30">
        Payments handled securely by{" "}
        <a href="https://polar.sh" target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline">
          Polar.sh
        </a>
        . Cancel anytime.
      </p>
    </div>
  );
}
