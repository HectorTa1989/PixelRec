// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// License IPC: device activation/deactivation for lifetime license holders

import { ipcMain, app } from "electron";
import * as os from "node:os";
import * as crypto from "node:crypto";

const API_URL = process.env.PIXELREC_API_URL ?? "http://localhost:8000";
const API_KEY = process.env.PIXELREC_API_KEY ?? "";

function authHeaders(userToken: string): Record<string, string> {
  return {
    Authorization: `Bearer ${userToken}`,
    "X-Desktop-Key": API_KEY,
    "Content-Type": "application/json",
  };
}

/**
 * Generates a stable device fingerprint from machine-specific properties.
 * The fingerprint is a SHA-256 hash so no PII is transmitted.
 *
 * Inputs: os.hostname() + os.platform() + os.arch() + os.cpus()[0].model
 * These are stable across reboots but change if you replace the CPU, which is
 * a reasonable proxy for "this is a different machine".
 */
function getDeviceFingerprint(): string {
  const raw = [
    os.hostname(),
    os.platform(),
    os.arch(),
    os.cpus()[0]?.model ?? "unknown-cpu",
  ].join("|");
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/** Platform-friendly device name (e.g. "MacBook Pro — darwin" or "DESKTOP-ABC — win32") */
function getDeviceName(): string {
  return `${os.hostname()} — ${os.platform()}`;
}

export function registerLicenseHandlers() {
  /**
   * pixelrec:license-activate
   *
   * Called on app startup (after the user is logged in) for lifetime license holders.
   * Registers this machine with the backend.
   *
   * Returns:
   *   { activated: true, device_id, reactivated? }
   *   { error: string }  — including the 403 device-limit message
   */
  ipcMain.handle(
    "pixelrec:license-activate",
    async (_event, { userToken }: { userToken: string }) => {
      try {
        const res = await fetch(`${API_URL}/billing/devices/activate`, {
          method: "POST",
          headers: authHeaders(userToken),
          body: JSON.stringify({
            device_fingerprint: getDeviceFingerprint(),
            device_name: getDeviceName(),
            platform: os.platform(),
            app_version: app.getVersion(),
          }),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          return { error: body.detail ?? `HTTP ${res.status}` };
        }
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:license-list-devices
   *
   * Returns all active device activations for the current user.
   *
   * Returns:
   *   { devices: LicenseDevice[], max_devices: number, slots_used: number }
   *   { error: string }
   */
  ipcMain.handle(
    "pixelrec:license-list-devices",
    async (_event, { userToken }: { userToken: string }) => {
      try {
        const res = await fetch(`${API_URL}/billing/devices`, {
          headers: authHeaders(userToken),
        });
        if (!res.ok) return { error: `HTTP ${res.status}` };
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:license-deactivate-device
   *
   * Remotely deactivates a specific device by its ID, freeing a slot.
   *
   * Args: { userToken, deviceId }
   * Returns: { deactivated: true, device_id, device_name } | { error }
   */
  ipcMain.handle(
    "pixelrec:license-deactivate-device",
    async (_event, { userToken, deviceId }: { userToken: string; deviceId: string }) => {
      try {
        const res = await fetch(`${API_URL}/billing/devices/${deviceId}`, {
          method: "DELETE",
          headers: authHeaders(userToken),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          return { error: body.detail ?? `HTTP ${res.status}` };
        }
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:license-get-fingerprint
   *
   * Returns the current machine's device fingerprint prefix (first 8 chars)
   * so the UI can highlight "this device" in the device list.
   */
  ipcMain.handle("pixelrec:license-get-fingerprint", () => {
    return { prefix: getDeviceFingerprint().substring(0, 8) };
  });
}
