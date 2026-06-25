// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useEffect, useState, useCallback } from "react";
import { PRICING_TIERS, startCheckout, openBillingPortal } from "../../../lib/polar";
import { billing, licenseDevices, type LicenseDevice } from "../../../lib/api";

// ── Platform icon helper ──────────────────────────────────────────────────────
function PlatformIcon({ platform }: { platform: string | null }) {
  if (platform === "darwin")  return <span title="macOS">🍎</span>;
  if (platform === "win32")   return <span title="Windows">🪟</span>;
  if (platform === "linux")   return <span title="Linux">🐧</span>;
  return <span title="Unknown">💻</span>;
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1)   return "just now";
  if (minutes < 60)  return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24)    return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ── Devices Panel ─────────────────────────────────────────────────────────────
function DevicesPanel({ token }: { token: string }) {
  const [devices, setDevices] = useState<LicenseDevice[]>([]);
  const [maxDevices, setMaxDevices] = useState(3);
  const [slotsUsed, setSlotsUsed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deactivating, setDeactivating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await licenseDevices.list(token);
      setDevices(data.devices);
      setMaxDevices(data.max_devices);
      setSlotsUsed(data.slots_used);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load devices");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function handleDeactivate(device: LicenseDevice) {
    if (!confirm(`Deactivate "${device.device_name}"?\n\nYou can reactivate by opening PixelRec on that machine.`)) return;
    setDeactivating(device.id);
    try {
      await licenseDevices.deactivate(token, device.id);
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Deactivation failed");
    } finally {
      setDeactivating(null);
    }
  }

  if (loading) {
    return (
      <div className="mt-10">
        <h2 className="mb-3 text-lg font-semibold">Activated Devices</h2>
        <div className="flex items-center gap-2 text-sm text-white/40">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white/60" />
          Loading devices…
        </div>
      </div>
    );
  }

  if (maxDevices === 0) return null; // Non-lifetime plan — hide this section

  return (
    <div className="mt-10">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Activated Devices</h2>
          <p className="mt-0.5 text-sm text-white/40">
            Your lifetime license is active on{" "}
            <span className="text-white font-medium">{slotsUsed}</span>{" "}
            of{" "}
            <span className="text-white font-medium">{maxDevices}</span>{" "}
            allowed devices.
          </p>
        </div>
        {/* Slot usage bar */}
        <div className="flex items-center gap-2">
          {Array.from({ length: maxDevices }).map((_, i) => (
            <div
              key={i}
              className={`h-3 w-3 rounded-full border-2 ${
                i < slotsUsed
                  ? "border-emerald-500 bg-emerald-500"
                  : "border-white/20 bg-transparent"
              }`}
            />
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {devices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 py-8 text-center text-sm text-white/30">
          No devices activated yet. Open PixelRec on your other machines to activate them.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {devices.map((device) => (
            <div
              key={device.id}
              className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-5 py-4"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xl">
                  <PlatformIcon platform={device.platform} />
                </div>
                <div>
                  <p className="text-sm font-medium">{device.device_name}</p>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-white/40">
                    {device.app_version && (
                      <span>v{device.app_version}</span>
                    )}
                    <span>·</span>
                    <span>Last seen {formatRelativeTime(device.last_seen_at)}</span>
                    <span>·</span>
                    <span
                      className="font-mono text-[10px] text-white/20"
                      title="Device fingerprint prefix"
                    >
                      {device.device_fingerprint_prefix}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleDeactivate(device)}
                disabled={deactivating === device.id}
                className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-50"
              >
                {deactivating === device.id ? "Deactivating…" : "Deactivate"}
              </button>
            </div>
          ))}
        </div>
      )}

      <p className="mt-3 text-xs text-white/25">
        Deactivating a device frees up a slot instantly. That machine will need to re-authenticate
        with your account to use PixelRec again.
      </p>
    </div>
  );
}

// ── Main Billing Page ─────────────────────────────────────────────────────────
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
            <div className="mt-0.5 flex items-center gap-2">
              <p className="text-lg font-semibold capitalize">{currentPlan}</p>
              {currentPlan === "lifetime" && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-400">
                  ♾ Lifetime
                </span>
              )}
            </div>
            {periodEnd && currentPlan !== "lifetime" && (
              <p className="text-xs text-white/30">
                Renews {new Date(periodEnd).toLocaleDateString()}
              </p>
            )}
          </div>
          {currentPlan !== "free" && currentPlan !== "lifetime" && (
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

      {/* Lifetime license device management */}
      {token && currentPlan === "lifetime" && (
        <DevicesPanel token={token} />
      )}
    </div>
  );
}
