// Pure voice-activity gate. No DOM, no audio: feed it one RMS reading per tick, get back
// "is someone singing right now?". Kept separate from micEngine so it can be tested with synthetic input.
//
// The hard problem: the same level can be a quiet singer, room noise, or the backing track leaking
// into the mic. The gate tracks a noise FLOOR and calls anything clearly above it "voice".
// The floor must follow the room, but must not chase a quiet singer upward (a floor that follows
// sustained levels too eagerly lifts the line above the singer). Chasing is the only thing that
// rejects steady background music, so the speed is a trade-off, tuned with synthetic-signal tests.

export const TICK_MS = 50;
export const CALIBRATE_MS = 1200;
const HOLD_MS = 220; //     keep "active" briefly so words don't flicker between syllables
const SUSTAIN_MS = 10000; // "active" for this long without a break is background, not a phrase
const FLOOR_MIN = 0.0004;
const FLOOR_MAX = 0.08;

// Time constants (ms) for how fast the floor moves, so behaviour doesn't depend on tick rate.
const TAU_CALIBRATE = 170; // while calibrating: lock onto whatever the room sounds like
const TAU_FALL = 220; //      level dropped below the floor: follow it down quickly
const TAU_CREEP = 10000; //   level sits between floor and line (quiet singing lives here): chase it slowly
const TAU_ACTIVE = 62000; //  voice detected: barely move, so sustained singing can't lift the line
const TAU_SUSTAINED = 1600; // "voice" for 10s+ straight: it's a new background level, adapt to it

export type GateResult = {
  rms: number;
  floor: number;
  threshold: number;
  active: boolean;
  calibrating: boolean;
};

/**
 * How far above the floor the level must rise to count as voice.
 * sensitivity 0 -> strict, 1 -> very sensitive.
 *   ratio:   3.0x .. 1.6x the floor      (was 3.0x .. 1.8x)
 *   margin:  0.006 .. 0.002 added on top (was a fixed 0.004)
 *   minimum: 0.020 .. 0.006 absolute     (unchanged)
 */
export function thresholdFor(floor: number, sensitivity: number) {
  const s = Math.min(1, Math.max(0, sensitivity));
  const minimum = 0.02 - 0.014 * s;
  const ratio = 3 - 1.4 * s;
  const margin = 0.006 - 0.004 * s;
  return Math.max(minimum, floor * ratio + margin);
}

export class VoiceGate {
  private floor = 0.01;
  private smooth = 0;
  private holdUntil = 0;
  private activeSince: number | null = null;
  private calibrateUntil = 0;
  private lastNow: number | null = null;

  /** Start fresh (mic just opened). Calibrates for the first CALIBRATE_MS. */
  reset(now: number) {
    this.floor = 0.01;
    this.smooth = 0;
    this.holdUntil = 0;
    this.activeSince = null;
    this.lastNow = now;
    this.calibrateUntil = now + CALIBRATE_MS;
  }

  /** Re-learn the floor from the next CALIBRATE_MS (the singer stays quiet, music may be playing). */
  recalibrate(now: number) {
    this.holdUntil = 0;
    this.activeSince = null;
    this.calibrateUntil = now + CALIBRATE_MS;
  }

  step(raw: number, now: number, sensitivity: number): GateResult {
    const dt = Math.min(1000, Math.max(1, now - (this.lastNow ?? now - TICK_MS)));
    this.lastNow = now;

    // Fast attack, slower release.
    this.smooth = raw > this.smooth ? raw * 0.6 + this.smooth * 0.4 : raw * 0.25 + this.smooth * 0.75;
    const rms = this.smooth;

    const calibrating = now < this.calibrateUntil;
    const threshold = thresholdFor(this.floor, sensitivity);

    const loud = !calibrating && rms > threshold;
    if (loud) this.holdUntil = now + HOLD_MS;
    const active = !calibrating && (loud || now < this.holdUntil);
    if (!active) this.activeSince = null;
    else if (this.activeSince === null) this.activeSince = now;

    let tau: number;
    if (calibrating) tau = TAU_CALIBRATE;
    else if (rms < this.floor) tau = TAU_FALL;
    else if (active) tau = now - (this.activeSince ?? now) > SUSTAIN_MS ? TAU_SUSTAINED : TAU_ACTIVE;
    else tau = TAU_CREEP;

    const k = 1 - Math.exp(-dt / tau);
    this.floor = Math.min(FLOOR_MAX, Math.max(FLOOR_MIN, this.floor + (rms - this.floor) * k));

    return { rms, floor: this.floor, threshold, active, calibrating };
  }
}