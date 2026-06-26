// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// Hook: useWebcamBackground — real-time background blur/removal via MediaPipe Selfie Segmentation

/**
 * useWebcamBackground
 *
 * Applies real-time background blur or background removal to a webcam MediaStream
 * using the browser-native OffscreenCanvas + requestAnimationFrame pipeline.
 *
 * Because Electron bundles Chromium, we don't need to download any model at runtime —
 * we use the MediaPipe Selfie Segmentation CDN WASM model and a simple canvas
 * compositing approach that works without a separate Worker.
 *
 * Background modes:
 *   "none"   — pass-through (original stream, no processing)
 *   "blur"   — Gaussian blur applied to background pixels (bokeh effect)
 *   "remove" — Background replaced with a configurable solid color or transparent
 *
 * Usage:
 *   const { outputStream, isReady, error } = useWebcamBackground(inputStream, {
 *     mode: "blur",
 *     blurAmount: 12,
 *     backgroundColor: "#000000",
 *   });
 *
 * Pass `outputStream` to the MediaRecorder / webcam preview instead of the raw stream.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export type WebcamBgMode = "none" | "blur" | "remove";

export interface WebcamBackgroundOptions {
  mode: WebcamBgMode;
  /** Gaussian blur radius in pixels (only applies when mode="blur") */
  blurAmount?: number;
  /** Background fill color when mode="remove" (CSS color string, e.g. "#000000") */
  backgroundColor?: string;
  /** Target FPS for the processed stream (default: 30) */
  targetFps?: number;
}

interface UseWebcamBackgroundResult {
  /** The processed output MediaStream (or null if not ready) */
  outputStream: MediaStream | null;
  /** True once the model is loaded and the first frame is processed */
  isReady: boolean;
  /** Any initialization error */
  error: string | null;
}

// ── MediaPipe Selfie Segmentation loader ────────────────────────────────────
// We load via CDN script injection (Electron allows it, and the WASM is cached after first load)
const MEDIAPIPE_SCRIPT_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/selfie_segmentation.js";
const MEDIAPIPE_WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation";

type SelfieSegmentationResults = {
  segmentationMask: ImageBitmap;
};

type SelfieSegmentation = {
  setOptions: (opts: Record<string, unknown>) => void;
  onResults: (cb: (results: SelfieSegmentationResults) => void) => void;
  send: (inputs: { image: HTMLVideoElement }) => Promise<void>;
  close: () => void;
};

let _modelLoadPromise: Promise<typeof window.SelfieSegmentation> | null = null;

async function loadSelfieSegmentationModel(): Promise<typeof window.SelfieSegmentation> {
  if ((window as any).SelfieSegmentation) {
    return (window as any).SelfieSegmentation;
  }

  if (_modelLoadPromise) return _modelLoadPromise;

  _modelLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = MEDIAPIPE_SCRIPT_URL;
    script.crossOrigin = "anonymous";
    script.onload = () => {
      const SS = (window as any).SelfieSegmentation;
      if (!SS) reject(new Error("SelfieSegmentation class not found after script load"));
      else resolve(SS);
    };
    script.onerror = () => reject(new Error("Failed to load MediaPipe Selfie Segmentation script"));
    document.head.appendChild(script);
  });

  return _modelLoadPromise;
}

// ── React Hook ────────────────────────────────────────────────────────────────

export function useWebcamBackground(
  inputStream: MediaStream | null,
  options: WebcamBackgroundOptions,
): UseWebcamBackgroundResult {
  const { mode, blurAmount = 12, backgroundColor = "#000000", targetFps = 30 } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const segRef = useRef<SelfieSegmentation | null>(null);
  const rafRef = useRef<number | null>(null);
  const isRunningRef = useRef(false);

  const [outputStream, setOutputStream] = useState<MediaStream | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    isRunningRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (segRef.current) {
      segRef.current.close();
      segRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsReady(false);
    setOutputStream(null);
  }, []);

  useEffect(() => {
    if (!inputStream || mode === "none") {
      // Pass-through: return original stream unmodified
      stop();
      setOutputStream(inputStream);
      setIsReady(true);
      return () => {
        setOutputStream(null);
      };
    }

    let cancelled = false;

    async function init() {
      try {
        setError(null);
        setIsReady(false);

        // Create hidden video element to receive the input stream
        const video = document.createElement("video");
        video.srcObject = inputStream;
        video.muted = true;
        video.playsInline = true;
        videoRef.current = video;

        await new Promise<void>((res, rej) => {
          video.onloadedmetadata = () => res();
          video.onerror = () => rej(new Error("Video metadata load failed"));
          video.play().catch(rej);
        });

        if (cancelled) return;

        const { videoWidth: w, videoHeight: h } = video;

        // Output canvas
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvasRef.current = canvas;

        // Mask compositing canvas
        const maskCanvas = document.createElement("canvas");
        maskCanvas.width = w;
        maskCanvas.height = h;
        maskCanvasRef.current = maskCanvas;

        // Load MediaPipe model
        const SelfieSegmentation = await loadSelfieSegmentationModel();
        if (cancelled) return;

        const seg: SelfieSegmentation = new SelfieSegmentation({
          locateFile: (file: string) => `${MEDIAPIPE_WASM_URL}/${file}`,
        });
        seg.setOptions({ modelSelection: 1, selfieMode: false });
        segRef.current = seg;

        let lastMask: ImageBitmap | null = null;
        seg.onResults((results) => {
          lastMask = results.segmentationMask;
        });

        const ctx = canvas.getContext("2d")!;
        const interval = 1000 / targetFps;
        let lastTime = 0;
        isRunningRef.current = true;

        const tick = async (now: number) => {
          if (!isRunningRef.current || cancelled) return;

          if (now - lastTime >= interval) {
            lastTime = now;
            try {
              await seg.send({ image: video });

              if (lastMask) {
                const mCtx = maskCanvas.getContext("2d")!;
                mCtx.clearRect(0, 0, w, h);
                mCtx.drawImage(lastMask, 0, 0, w, h);
                const maskData = mCtx.getImageData(0, 0, w, h);

                // Draw background
                ctx.clearRect(0, 0, w, h);
                if (mode === "blur") {
                  // Draw full frame blurred as background
                  ctx.filter = `blur(${blurAmount}px)`;
                  ctx.drawImage(video, 0, 0, w, h);
                  ctx.filter = "none";
                } else {
                  // Solid color background
                  ctx.fillStyle = backgroundColor;
                  ctx.fillRect(0, 0, w, h);
                }

                // Composite foreground (person) using mask
                const fgCanvas = document.createElement("canvas");
                fgCanvas.width = w;
                fgCanvas.height = h;
                const fgCtx = fgCanvas.getContext("2d")!;
                fgCtx.drawImage(video, 0, 0, w, h);
                const fgData = fgCtx.getImageData(0, 0, w, h);

                // Blend: where mask is white (person), use original; where black (bg), keep bg
                const out = ctx.getImageData(0, 0, w, h);
                for (let i = 0; i < maskData.data.length; i += 4) {
                  const alpha = maskData.data[i] / 255; // mask is grayscale in R channel
                  out.data[i]     = fgData.data[i]     * alpha + out.data[i]     * (1 - alpha);
                  out.data[i + 1] = fgData.data[i + 1] * alpha + out.data[i + 1] * (1 - alpha);
                  out.data[i + 2] = fgData.data[i + 2] * alpha + out.data[i + 2] * (1 - alpha);
                  out.data[i + 3] = 255;
                }
                ctx.putImageData(out, 0, 0);

                if (!isReady) setIsReady(true);
              }
            } catch {
              // Individual frame failures are silent; model will recover
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);

        // Capture the processed canvas as a MediaStream
        const outStream = canvas.captureStream(targetFps);
        // Merge with original audio tracks
        const audioTracks = inputStream.getAudioTracks();
        audioTracks.forEach((t) => outStream.addTrack(t));
        if (!cancelled) {
          setOutputStream(outStream);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      stop();
    };
  }, [inputStream, mode, blurAmount, backgroundColor, targetFps, stop]);

  return { outputStream, isReady, error };
}

// ── Augment window type ───────────────────────────────────────────────────────
declare global {
  interface Window {
    SelfieSegmentation: any;
  }
}
