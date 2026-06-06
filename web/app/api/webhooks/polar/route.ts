// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
// Proxies Polar.sh webhooks to the FastAPI backend

import { NextRequest, NextResponse } from "next/server";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function POST(req: NextRequest) {
  const body = await req.text();
  const polarSig = req.headers.get("polar-signature") ?? "";

  const res = await fetch(`${API_URL}/billing/webhook`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Polar-Signature": polarSig,
    },
    body,
  });

  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
