// Karaoke scoring from microphone activity. Pure logic: no React, no audio, no DOM.
//
// WHAT THIS MEASURES (and what it cannot):
//   For every lyric line we know when it starts (the LRC timestamp) and estimate when it ends.
//   The mic engine tells us, ~20x a second, whether a voice-level sound is present.
//   Per line we score  55% coverage (was there voice during the line?)
//                    + 45% timing   (how soon after the line began did you come in?).
//   It CANNOT tell what you sang. Humming through a line scores about the same as singing it,
//   and the backing track leaking into the mic looks like singing. A reliability rating,
//   based on activity during instrumental stretches, flags the second case.

export type LyricLine = { time: number; text: string };
export type Grade = "perfect" | "good" | "weak" | "miss";

export type LineWindow = {
  index: number;
  text: string;
  start: number;
  end: number;
  /** false for instrumental markers like "(solo)" or "♪" */
  scorable: boolean;
};

export type LineResult = {
  index: number;
  text: string;
  start: number;
  end: number;
  /** "skipped" = not scored (instrumental marker, or the mic wasn't listening for this line) */
  grade: Grade | "skipped";
  score: number; // 0-100
  coverage: number; // 0-1, after normalising so ~60% voiced time counts as full
  timing: number; // 0-1
  note?: string;
};

export type Reliability = {
  level: "good" | "fair" | "low" | "unknown";
  /** share of instrumental-stretch time the mic was "active" (should be ~0), or null if not measurable */
  gapActivity: number | null;
  note: string;
};

export type PerformanceResult = {
  score: number;
  lines: LineResult[];
  scoredLines: number;
  skippedLines: number;
  hits: number; // good + perfect
  perfects: number;
  bestStreak: number;
  avgCoverage: number; // 0-100
  avgTiming: number; // 0-100
  reliability: Reliability;
};

export type LiveSummary = {
  score: number;
  streak: number;
  bestStreak: number;
  done: number;
  total: number;
  /** the most recently completed scored line, for the feedback chip */
  last: LineResult | null;
};

export type SampleState = 0 | 1 | 2; // 0 = not listening, 1 = silent, 2 = voice

// ---- tuning ------------------------------------------------------------------------------
const BIN = 0.05; //          resolution of the recording (matches the mic tick)
const LEAD = 0.25; //         the timing window opens this early (catches an eager start)
const TAIL = 0.45; //         and a line counts as finished this long after its estimated end (reaction + latency)
const SPAN_FROM = 0.1; //     coverage is measured from here after the line start...
const SPAN_TAIL = 0.3; //     ...to here after the estimated end
const FULL_COVERAGE = 0.6; // 60% voiced time = full marks (people breathe and consonants are quiet)
const MIN_HEARD = 0.6; //     if the mic listened to less than this share of a line, don't score it
const ON_TIME = 0.7; //       full timing credit if you come in within this many seconds of the line start
const LATE_ZERO = 2.0; //     timing credit reaches zero this late
const GAP_AFTER_LINE = 2.0; // ignore this long after a line ends (held notes, tails)
const GAP_BEFORE_LINE = 1.0; // and this long before the next one (early breath, eager starts)
const MIN_GAP_SECONDS = 3; //  need this much measured quiet time for a reliability verdict

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const HAS_LETTERS = /[\p{L}\p{N}]/u;
const NOT_SUNG = /^[\W_]*(instrumental|solo|music|interlude|intro|outro|break)[\W_]*$/i;

export function isScorableText(text: string) {
  return HAS_LETTERS.test(text) && !NOT_SUNG.test(text.trim());
}

/** True when the raw lyrics contain LRC-style timestamps, i.e. the line times are real. */
export function hasTimedLyrics(raw: string) {
  return /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(raw);
}

/**
 * Turn timed lines into scoring windows. The LRC only gives starts, so the end of each line is an
 * ESTIMATE: roughly 0.45 s per word (+0.6 s), stretched by half for slow songs, but never past the next line.
 */
export function buildLineWindows(lines: LyricLine[]): LineWindow[] {
  return lines.map((line, i) => {
    const words = line.text.split(/\s+/).filter(Boolean).length;
    const estimate = clamp(words * 0.45 + 0.6, 1.4, 8);
    let next = Infinity;
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].time > line.time + 0.05) {
        next = lines[j].time;
        break;
      }
    }
    const gap = next - line.time;
    let duration = Math.min(estimate * 1.5, gap - 0.2);
    duration = Math.max(Math.min(0.8, gap - 0.05), duration);
    return {
      index: i,
      text: line.text,
      start: line.time,
      end: line.time + duration,
      scorable: isScorableText(line.text),
    };
  });
}

function gradeFor(score: number): Grade {
  if (score >= 85) return "perfect";
  if (score >= 65) return "good";
  if (score >= 35) return "weak";
  return "miss";
}

export class PerformanceRecorder {
  readonly windows: LineWindow[];
  private samples = new Map<number, 1 | 2>();
  private lastT: number | null = null;
  private cache: (LineResult | null)[];
  private quietSpans: [number, number][];

  constructor(lines: LyricLine[]) {
    this.windows = buildLineWindows(lines);
    this.cache = this.windows.map(() => null);
    this.quietSpans = this.computeQuietSpans();
  }

  get scorableCount() {
    return this.windows.filter((w) => w.scorable).length;
  }

  /** Start time of the first line that will be scored, or null. */
  get firstScorableStart(): number | null {
    return this.windows.find((w) => w.scorable)?.start ?? null;
  }

  /**
   * Record one mic reading at song time `t` (seconds). `state` 0 means "mic wasn't listening"
   * (calibrating) and writes nothing. Later readings overwrite earlier ones for the same moment,
   * so seeking back and re-singing simply replaces the old take.
   */
  push(t: number, state: SampleState) {
    if (state === 0 || !Number.isFinite(t) || t < 0) {
      this.lastT = null;
      return;
    }
    const k = Math.floor(t / BIN);
    if (this.lastT !== null && t > this.lastT && t - this.lastT <= 0.3) {
      // Fill the bins we skipped between readings (the song clock jitters).
      for (let j = Math.floor(this.lastT / BIN) + 1; j <= k; j++) this.samples.set(j, state);
    } else {
      this.samples.set(k, state);
    }
    this.lastT = t;
  }

  /** The user jumped to song time `t`: forget finished-line results that the new position invalidates. */
  seeked(t: number) {
    this.lastT = null;
    this.windows.forEach((w, i) => {
      if (w.end + TAIL > t) this.cache[i] = null;
    });
  }

  completedCount(t: number) {
    let n = 0;
    for (const w of this.windows) if (w.end + TAIL <= t) n++;
    return n;
  }

  /** Running score, streak, and the newest scored line, for the live HUD. */
  live(t: number): LiveSummary {
    let sum = 0;
    let weight = 0;
    let streak = 0;
    let best = 0;
    let done = 0;
    let last: LineResult | null = null;
    for (const w of this.windows) {
      if (w.end + TAIL > t) continue;
      const r = this.line(w.index);
      if (r.grade === "skipped") continue;
      done++;
      const wt = Math.max(1, w.end - w.start);
      sum += r.score * wt;
      weight += wt;
      if (r.grade === "good" || r.grade === "perfect") {
        streak++;
        best = Math.max(best, streak);
      } else streak = 0;
      last = r;
    }
    return {
      score: weight ? Math.round(sum / weight) : 0,
      streak,
      bestStreak: best,
      done,
      total: this.scorableCount,
      last,
    };
  }

  /** Final result. `speakers` only tunes the advice text. */
  finish(opts: { speakers: boolean; micDropped: boolean }): PerformanceResult {
    const lines = this.windows.map((w) => this.line(w.index));
    let sum = 0;
    let weight = 0;
    let scored = 0;
    let hits = 0;
    let perfects = 0;
    let streak = 0;
    let best = 0;
    let cov = 0;
    let tim = 0;
    for (const r of lines) {
      if (r.grade === "skipped") continue;
      const wt = Math.max(1, r.end - r.start);
      sum += r.score * wt;
      weight += wt;
      scored++;
      cov += r.coverage;
      tim += r.timing;
      if (r.grade === "perfect") perfects++;
      if (r.grade === "good" || r.grade === "perfect") {
        hits++;
        streak++;
        best = Math.max(best, streak);
      } else streak = 0;
    }
    return {
      score: weight ? Math.round(sum / weight) : 0,
      lines,
      scoredLines: scored,
      skippedLines: lines.length - scored,
      hits,
      perfects,
      bestStreak: best,
      avgCoverage: scored ? Math.round((cov / scored) * 100) : 0,
      avgTiming: scored ? Math.round((tim / scored) * 100) : 0,
      reliability: this.reliability(lines, opts),
    };
  }

  // ---- internals ----
  private get(k: number) {
    return this.samples.get(k) ?? 0;
  }

  private line(i: number): LineResult {
    const cached = this.cache[i];
    if (cached) return cached;
    const result = this.computeLine(this.windows[i]);
    this.cache[i] = result;
    return result;
  }

  private computeLine(w: LineWindow): LineResult {
    const base = { index: w.index, text: w.text, start: w.start, end: w.end };
    if (!w.scorable) return { ...base, grade: "skipped", score: 0, coverage: 0, timing: 0, note: "instrumental" };

    const a = Math.floor((w.start + SPAN_FROM) / BIN);
    const b = Math.floor((w.end + SPAN_TAIL) / BIN);
    let sampled = 0;
    let active = 0;
    for (let k = a; k <= b; k++) {
      const v = this.get(k);
      if (v) {
        sampled++;
        if (v === 2) active++;
      }
    }
    if (sampled / (b - a + 1) < MIN_HEARD)
      return { ...base, grade: "skipped", score: 0, coverage: 0, timing: 0, note: "mic wasn't listening" };

    const coverage = clamp(active / sampled / FULL_COVERAGE, 0, 1);

    // Timing: when did voice come in relative to the line start?
    const c0 = Math.floor((w.start - LEAD) / BIN);
    let timing = 0;
    let first = -1;
    if (this.get(c0) === 2) {
      // Already voiced when the window opened. Continuous through the start = carried over / eager.
      let s = c0;
      while (s <= b && this.get(s) === 2) s++;
      if (s * BIN >= w.start + 0.5) {
        timing = 0.8; // can't verify a fresh onset
        first = -2;
      } else first = this.firstActive(s, b);
    } else first = this.firstActive(c0, b);

    if (first >= 0) {
      const late = Math.max(0, first * BIN - w.start);
      timing = late <= ON_TIME ? 1 : clamp(1 - (late - ON_TIME) / (LATE_ZERO - ON_TIME), 0, 1);
    }

    const score = Math.round(100 * (0.55 * coverage + 0.45 * timing));
    return { ...base, grade: gradeFor(score), score, coverage, timing };
  }

  private firstActive(from: number, to: number) {
    for (let k = from; k <= to; k++) if (this.get(k) === 2) return k;
    return -1;
  }

  /** Stretches where nobody should be singing: the intro and the gaps between lines. */
  private computeQuietSpans(): [number, number][] {
    const spans: [number, number][] = [];
    const sung = this.windows.filter((w) => w.scorable);
    if (!sung.length) return spans;
    const add = (a: number, b: number) => {
      if (b - a >= 0.8) spans.push([a, b]);
    };
    add(0, sung[0].start - GAP_BEFORE_LINE);
    for (let i = 0; i + 1 < sung.length; i++)
      add(sung[i].end + GAP_AFTER_LINE, sung[i + 1].start - GAP_BEFORE_LINE);
    return spans;
  }

  private reliability(lines: LineResult[], opts: { speakers: boolean; micDropped: boolean }): Reliability {
    let sampled = 0;
    let active = 0;
    for (const [a, b] of this.quietSpans) {
      for (let k = Math.floor(a / BIN); k <= Math.floor(b / BIN); k++) {
        const v = this.get(k);
        if (v) {
          sampled++;
          if (v === 2) active++;
        }
      }
    }
    const advice = opts.speakers
      ? "If the music was playing through speakers, it was probably leaking into your mic. Use headphones or turn the music down."
      : "If you were silent, something loud was reaching your mic. Check which input is selected.";
    const dropped = opts.micDropped ? " The microphone also disconnected during the song." : "";

    if (sampled * BIN < MIN_GAP_SECONDS)
      return {
        level: "unknown",
        gapActivity: null,
        note: `This song has too little instrumental time to check whether the music leaked into your mic.${dropped}`,
      };

    const gapActivity = active / sampled;
    if (gapActivity >= 0.45)
      return {
        level: "low",
        gapActivity,
        note: `Your mic heard sound for ${Math.round(gapActivity * 100)}% of the instrumental parts (talking counts too), so this score may be inflated. ${advice}${dropped}`,
      };
    if (gapActivity >= 0.2)
      return {
        level: "fair",
        gapActivity,
        note: `Your mic picked up some sound during instrumental parts (${Math.round(gapActivity * 100)}%). The score is probably close, but a little may be music or chatter.${dropped}`,
      };
    const scored = lines.filter((l) => l.grade !== "skipped").length;
    return {
      level: "good",
      gapActivity,
      note: scored
        ? `The mic stayed quiet during instrumental parts, so the music wasn't leaking in.${dropped}`
        : `Nothing to verify yet.${dropped}`,
    };
  }
}

export const GRADE_LABEL: Record<Grade, string> = {
  perfect: "PERFECT",
  good: "GOOD",
  weak: "WEAK",
  miss: "MISS",
};