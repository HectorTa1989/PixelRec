// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/recordings", label: "Recordings", icon: "⏺" },
  { href: "/billing", label: "Billing", icon: "💳" },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<{ name: string; email: string; plan: string } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("pixelrec_token");
    if (!token) { router.push("/login"); return; }
    const raw = localStorage.getItem("pixelrec_user");
    if (raw) setUser(JSON.parse(raw));
  }, [router]);

  function handleLogout() {
    localStorage.removeItem("pixelrec_token");
    localStorage.removeItem("pixelrec_user");
    router.push("/login");
  }

  return (
    <div className="flex h-screen bg-[#0a0a0f]">
      {/* Sidebar */}
      <aside className="flex w-56 flex-col border-r border-white/[0.06] bg-[#0d0d14]">
        {/* Logo */}
        <div className="flex h-14 items-center gap-2 border-b border-white/[0.06] px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-xs">⬛</div>
          <span className="font-semibold tracking-tight">PixelRec</span>
        </div>

        {/* Nav */}
        <nav className="flex flex-1 flex-col gap-0.5 p-3">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || (item.href !== "/" && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-indigo-600/20 text-indigo-300"
                    : "text-white/50 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span className="text-base">{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* User */}
        {user && (
          <div className="border-t border-white/[0.06] p-3">
            <div className="mb-2 rounded-lg bg-white/5 px-3 py-2">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs capitalize text-indigo-400">{user.plan} plan</p>
            </div>
            <button
              onClick={handleLogout}
              className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-white/40 hover:bg-white/5 hover:text-white/70"
            >
              Sign out
            </button>
          </div>
        )}
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
