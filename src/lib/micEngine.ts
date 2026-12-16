// Output-safe microphone engine for the karaoke stage.
//
// HARD RULE: the audio graph built here is   MediaStreamSource -> AnalyserNode   and ends there.
// Nothing in this file references `context.destination`, so the microphone can never be
// played back through the speakers. The mic is only ever *measured*.

import { useSyncExternalStore } from "react";
import { TICK_MS, VoiceGate } from "./voiceGate";

export type MicMode = "headphones" | "speakers";
export type MicDevice = { id: string; label: string };

export type MicApplied = {
  label: string;
  echoCancellation: boolean | null;
  noiseSuppression: boolean | null;
  autoGainControl: boolean | null;
  trackSampleRate: number | null;
  contextSampleRate: number;
  /** True when the analysis context was opened with no output device at all. */
  outputDetached: boolean;
  looksLikeBluetooth: boolean;
  /** Headset-class input. On Windows these are treated as "communications" devices and can duck other audio. */
  looksLikeHeadset: boolean;
};

export type MicState = {
  status: "off" | "starting" | "on" | "error";
  error: string;
  mode: MicMode;
  deviceId: string;
  sensitivity: number;
  devices: MicDevice[];
  applied: MicApplied | null;
};

export type MicLevel = {
  rms: number;
  db: number;
  floor: number;
  threshold: number;
  active: boolean;
  calibrating: boolean;
};

const SETTINGS_KEY = "vybe-mic-settings-v1";
const BLUETOOTH_HINT = /bluetooth|airpods|buds|hands-?free|hfp/i;
const HEADSET_HINT = /headset|headphone|jabra|plantronics|poly\b|sennheiser|bose|logitech h\d|bluetooth|airpods|buds|hands-?free|hfp/i;

const IDLE: MicLevel = { rms: 0, db: -90, floor: 0, threshold: 0.013, active: false, calibrating: false };

const makeBuffer = (size: number) => new Float32Array(size);

function readSettings(): { mode: MicMode; deviceId: string; sensitivity: number } {
  try {
    const v = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    return {
      mode: v.mode === "headphones" ? "headphones" : "speakers",
      deviceId: typeof v.deviceId === "string" ? v.deviceId : "",
      sensitivity: typeof v.sensitivity === "number" ? Math.min(1, Math.max(0, v.sensitivity)) : 0.5,
    };
  } catch {
    return { mode: "speakers", deviceId: "", sensitivity: 0.5 };
  }
}

function describeError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone access was blocked. Allow it from the lock icon in the address bar, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No microphone was found. Plug one in or pick another input.";
  if (name === "NotReadableError" || name === "AbortError")
    return "Another app is using the microphone, or it couldn't be opened.";
  return "The microphone couldn't be started.";
}

/**
 * Analysis-only AudioContext. On Chromium 110+ it is opened with sinkId "none", i.e. no output
 * device at all, so it cannot disturb playback. Elsewhere the option is ignored and we get a
 * normal context (still never connected to the destination).
 */
function createAnalysisContext(allowDetached: boolean): { context: AudioContext; detached: boolean } {
  const Ctor: typeof AudioContext | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error("no-audio-context");
  if (allowDetached) {
    try {
      const context = new Ctor({ latencyHint: "playback", sinkId: { type: "none" } } as AudioContextOptions);
      const sink = (context as unknown as { sinkId?: unknown }).sinkId;
      const detached =
        Boolean(sink) && typeof sink === "object" && (sink as { type?: string }).type === "none";
      return { context, detached };
    } catch {
      /* fall through to a plain context */
    }
  }
  return { context: new Ctor({ latencyHint: "playback" }), detached: false };
}

class MicEngine {
  private state: MicState;
  private listeners = new Set<() => void>();
  private tickers = new Set<(level: MicLevel) => void>();
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: ReturnType<typeof makeBuffer> | null = null;
  private timer: number | null = null;
  private gate = new VoiceGate();
  private token = 0;
  private level: MicLevel = IDLE;

  constructor() {
    const saved = readSettings();
    this.state = {
      status: "off",
      error: "",
      mode: saved.mode,
      deviceId: saved.deviceId,
      sensitivity: saved.sensitivity,
      devices: [],
      applied: null,
    };
    navigator.mediaDevices?.addEventListener?.("devicechange", () => void this.refreshDevices());
    void this.refreshDevices();
  }

  // ---- subscription (React useSyncExternalStore) ----
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getState = () => this.state;

  /** Fires ~20x/second while the mic is on. Returns an unsubscribe function. */
  onTick(callback: (level: MicLevel) => void) {
    this.tickers.add(callback);
    return () => {
      this.tickers.delete(callback);
    };
  }

  readLevel(): MicLevel {
    return this.level;
  }

  // ---- settings ----
  async setMode(mode: MicMode) {
    if (mode === this.state.mode) return;
    this.patch({ mode });
    this.save();
    await this.restartIfOn();
  }

  async setDevice(deviceId: string) {
    if (deviceId === this.state.deviceId) return;
    this.patch({ deviceId });
    this.save();
    await this.restartIfOn();
  }

  setSensitivity(sensitivity: number) {
    this.patch({ sensitivity: Math.min(1, Math.max(0, sensitivity)) });
    this.save();
  }

  /** Re-learn the quiet level: the singer stays silent for ~1 s while the music plays. */
  recalibrate() {
    if (this.state.status === "on") this.gate.recalibrate(performance.now());
  }

  async refreshDevices() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const devices = all
        .filter((d) => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications")
        .map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
      this.patch({ devices });
    } catch {
      /* device list is a nicety, never fatal */
    }
  }

  // ---- lifecycle ----
  async start(): Promise<boolean> {
    const { status } = this.state;
    if (status === "on") return true;
    if (status === "starting") return false;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.patch({
        status: "error",
        error: "Microphone access needs a secure page (https or localhost) and a modern browser.",
      });
      return false;
    }

    const token = ++this.token;
    this.patch({ status: "starting", error: "" });
    try {
      const stream = await this.openStream();
      if (token !== this.token) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      const track = stream.getAudioTracks()[0];
      if (!track) throw new Error("no-track");
      this.stream = stream;

      const detached = await this.buildGraph(stream, true);
      if (token !== this.token) {
        this.cleanup();
        return false;
      }

      track.addEventListener("ended", () => {
        if (this.stream !== stream) return;
        this.cleanup();
        this.patch({ status: "error", error: "The microphone was disconnected.", applied: null });
      });

      const s = track.getSettings();
      this.gate.reset(performance.now());
      this.timer = window.setInterval(this.tick, TICK_MS);
      this.patch({
        status: "on",
        applied: {
          label: track.label || "Microphone",
          echoCancellation: typeof s.echoCancellation === "boolean" ? s.echoCancellation : null,
          noiseSuppression: typeof s.noiseSuppression === "boolean" ? s.noiseSuppression : null,
          autoGainControl: typeof s.autoGainControl === "boolean" ? s.autoGainControl : null,
          trackSampleRate: s.sampleRate ?? null,
          contextSampleRate: this.context?.sampleRate ?? 0,
          outputDetached: detached,
          looksLikeBluetooth: BLUETOOTH_HINT.test(track.label),
          looksLikeHeadset: HEADSET_HINT.test(track.label),
        },
      });
      void this.refreshDevices(); // labels are only available after permission

      // Some browsers accept sinkId "none" but never render. If the clock isn't moving, use a normal context.
      if (detached) {
        window.setTimeout(() => {
          const ctx = this.context;
          if (token === this.token && ctx && this.stream === stream && ctx.currentTime < 0.25) {
            void this.buildGraph(stream, false).then(() => {
              if (this.state.applied)
                this.patch({
                  applied: {
                    ...this.state.applied,
                    outputDetached: false,
                    contextSampleRate: this.context?.sampleRate ?? 0,
                  },
                });
            });
          }
        }, 900);
      }
      return true;
    } catch (error) {
      this.cleanup();
      this.patch({ status: "error", error: describeError(error), applied: null });
      return false;
    }
  }

  stop() {
    this.token++;
    this.cleanup();
    this.level = IDLE;
    if (this.state.status !== "off") this.patch({ status: "off", error: "", applied: null });
  }

  // ---- internals ----
  private async restartIfOn() {
    if (this.state.status === "on" || this.state.status === "starting") {
      this.stop();
      await this.start();
    }
  }

  private async openStream(): Promise<MediaStream> {
    const { mode, deviceId } = this.state;
    const processing =
      mode === "speakers"
        ? { echoCancellation: true, noiseSuppression: true, autoGainControl: false }
        : { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    const constraints = (id: string): MediaTrackConstraints => ({
      ...processing,
      channelCount: 1,
      ...(id ? { deviceId: { exact: id } } : {}),
    });
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: constraints(deviceId) });
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      if (deviceId && (name === "OverconstrainedError" || name === "NotFoundError")) {
        this.patch({ deviceId: "" }); // the saved device is gone; fall back to the default
        this.save();
        return await navigator.mediaDevices.getUserMedia({ audio: constraints("") });
      }
      throw error;
    }
  }

  /** mic stream -> analyser. Deliberately nothing else. Returns whether the context has no output device. */
  private async buildGraph(stream: MediaStream, allowDetached: boolean): Promise<boolean> {
    const previous = this.context;
    const { context, detached } = createAnalysisContext(allowDetached);
    await context.resume().catch(() => undefined);
    if (context.state === "suspended") {
      // No user gesture yet (e.g. the stage was opened directly): resume on the first click or key press.
      const wake = () => void context.resume().catch(() => undefined);
      window.addEventListener("pointerdown", wake, { once: true });
      window.addEventListener("keydown", wake, { once: true });
    }
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0;
    context.createMediaStreamSource(stream).connect(analyser);
    this.context = context;
    this.analyser = analyser;
    this.buffer = makeBuffer(analyser.fftSize);
    if (previous) void previous.close().catch(() => undefined);
    return detached;
  }

  private cleanup() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    void this.context?.close().catch(() => undefined);
    this.context = null;
    this.analyser = null;
    this.buffer = null;
  }

  private tick = () => {
    const analyser = this.analyser;
    const buf = this.buffer;
    if (!analyser || !buf) return;
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const raw = Math.sqrt(sum / buf.length);

    const g = this.gate.step(raw, performance.now(), this.state.sensitivity);
    const level: MicLevel = {
      rms: g.rms,
      db: Math.max(-90, 20 * Math.log10(Math.max(g.rms, 1e-5))),
      floor: g.floor,
      threshold: g.threshold,
      active: g.active,
      calibrating: g.calibrating,
    };
    this.level = level;
    this.tickers.forEach((cb) => cb(level));
  };

  private patch(partial: Partial<MicState>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((l) => l());
  }

  private save() {
    try {
      const { mode, deviceId, sensitivity } = this.state;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ mode, deviceId, sensitivity }));
    } catch {
      /* storage can be unavailable */
    }
  }
}

export const micEngine = new MicEngine();

export function useMicState(): MicState {
  return useSyncExternalStore(micEngine.subscribe, micEngine.getState);
}