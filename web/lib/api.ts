// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

/** Decodes JWT payload without verifying signature (browser-safe). */
function jwtPayload(token: string): Record<string, unknown> {
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return {};
  }
}

/** Returns true when token expires within the next 24 hours. */
function isTokenExpiringSoon(token: string): boolean {
  const { exp } = jwtPayload(token) as { exp?: number };
  if (!exp) return false;
  return exp * 1000 - Date.now() < 24 * 60 * 60 * 1000;
}

/** Silently refreshes the stored token if it's expiring within 24h. */
async function maybeRefreshToken(token: string): Promise<string> {
  if (!isTokenExpiringSoon(token)) return token;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return token;
    const data = await res.json();
    const newToken: string = data.access_token;
    localStorage.setItem("pixelrec_token", newToken);
    const user = localStorage.getItem("pixelrec_user");
    if (user) {
      localStorage.setItem("pixelrec_user", JSON.stringify({ ...JSON.parse(user), token: newToken }));
    }
    return newToken;
  } catch {
    return token;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token: rawToken, ...init } = options;

  // Silent token refresh before every authenticated request
  const token = rawToken ? await maybeRefreshToken(rawToken) : rawToken;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    let message = body;
    try { message = JSON.parse(body).detail ?? body; } catch {}

    // On 401, clear stale session and redirect to login
    if (res.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("pixelrec_token");
      localStorage.removeItem("pixelrec_user");
      window.location.href = "/login";
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: { id: string; email: string; name: string; plan: string };
}

export const auth = {
  register: (email: string, password: string, name?: string) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  me: (token: string) =>
    request<AuthResponse["user"]>("/auth/me", { token }),
};

// ── Recordings ────────────────────────────────────────────────────────────────

export interface Recording {
  id: string;
  title: string;
  status: "uploading" | "processing" | "ready" | "failed";
  duration_ms: number;
  aspect_ratio: string;
  thumbnail_url?: string;
  share_url?: string;
  created_at: string;
  ai_metadata?: {
    script?: string;
    suggested_title?: string;
    captions?: Caption[];
    click_moments?: ClickMoment[];
    zoom_suggestions?: ZoomSuggestion[];
    voiceover_url?: string;
  };
}

export interface Caption {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface ClickMoment {
  timestamp_ms: number;
  confidence: number;
  x: number;
  y: number;
}

export interface ZoomSuggestion {
  start_ms: number;
  end_ms: number;
  region: { x: number; y: number; w: number; h: number };
}

export const recordings = {
  list: (token: string, params?: { limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params?.limit) q.set("limit", String(params.limit));
    if (params?.offset) q.set("offset", String(params.offset));
    return request<Recording[]>(`/recordings?${q}`, { token });
  },

  get: (token: string, id: string) =>
    request<Recording>(`/recordings/${id}`, { token }),

  getStatus: (token: string, id: string) =>
    request<{ status: string; share_url?: string; thumbnail_url?: string; ai_metadata?: Recording["ai_metadata"] }>(
      `/recordings/${id}/status`,
      { token },
    ),

  delete: (token: string, id: string) =>
    request<void>(`/recordings/${id}`, { method: "DELETE", token }),
};

// ── AI ────────────────────────────────────────────────────────────────────────

export const ai = {
  getResults: (token: string, recordingId: string) =>
    request<Recording["ai_metadata"]>(`/ai/results/${recordingId}`, { token }),

  generateScript: (token: string, recordingId: string, context?: string) =>
    request<{ script: string; suggested_title: string }>("/ai/script", {
      method: "POST",
      token,
      body: JSON.stringify({ recording_id: recordingId, context }),
    }),

  generateVoiceover: (token: string, recordingId: string, script: string, voiceId?: string) =>
    request<{ voiceover_url: string; duration_ms: number }>("/ai/voiceover", {
      method: "POST",
      token,
      body: JSON.stringify({ recording_id: recordingId, script, voice_id: voiceId }),
    }),
};

// ── Sharing ───────────────────────────────────────────────────────────────────

export interface ShareLinkData {
  token: string;
  share_url: string;
  embed_code: string;
  cta_url?: string;
  cta_text?: string;
}

export interface PublicShareData {
  recording: {
    id: string;
    title: string;
    video_url: string;
    thumbnail_url?: string;
    duration_ms: number;
    aspect_ratio: string;
    captions: Caption[];
  };
  cta_url?: string;
  cta_text?: string;
  viewer_tracking: boolean;
}

export const share = {
  create: (
    token: string,
    recordingId: string,
    options?: { cta_url?: string; cta_text?: string },
  ) =>
    request<ShareLinkData>("/share", {
      method: "POST",
      token,
      body: JSON.stringify({ recording_id: recordingId, ...options }),
    }),

  getPublic: (shareToken: string) =>
    request<PublicShareData>(`/share/${shareToken}`),

  trackEvent: (shareToken: string, event: string, timestampMs?: number) =>
    request<{ ok: boolean }>(`/share/${shareToken}/track`, {
      method: "POST",
      body: JSON.stringify({ event, timestamp_ms: timestampMs }),
    }),
};

// ── Billing ───────────────────────────────────────────────────────────────────

export const billing = {
  createCheckout: (token: string, plan: "creator" | "teams" | "sales") =>
    request<{ checkout_url: string }>("/billing/checkout", {
      method: "POST",
      token,
      body: JSON.stringify({ plan }),
    }),

  getPortalUrl: (token: string) =>
    request<{ portal_url: string }>("/billing/portal", { token }),

  getSubscription: (token: string) =>
    request<{ plan: string; status: string; current_period_end?: string }>(
      "/billing/subscription",
      { token },
    ),
};

// ── License Devices ───────────────────────────────────────────────────────────

export interface LicenseDevice {
  id: string;
  device_name: string;
  platform: string | null;
  app_version: string | null;
  activated_at: string;
  last_seen_at: string;
  /** First 8 chars of the fingerprint for display */
  device_fingerprint_prefix: string;
}

export interface DeviceListResponse {
  devices: LicenseDevice[];
  max_devices: number;
  slots_used: number;
}

export const licenseDevices = {
  list: (token: string) =>
    request<DeviceListResponse>("/billing/devices", { token }),

  deactivate: (token: string, deviceId: string) =>
    request<{ deactivated: boolean; device_id: string; device_name: string }>(
      `/billing/devices/${deviceId}`,
      { method: "DELETE", token },
    ),
};


// ── Analytics ─────────────────────────────────────────────────────────────────

export const analytics = {
  overview: (token: string) =>
    request<{ total_recordings: number; total_views: number; total_duration_ms: number }>(
      "/analytics/overview",
      { token },
    ),

  recording: (token: string, id: string) =>
    request<{
      total_views: number;
      cta_clicks: number;
      completions: number;
      completion_rate: number;
    }>(`/analytics/recordings/${id}`, { token }),
};
