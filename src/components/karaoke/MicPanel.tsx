import { useEffect, useRef, useState } from "react";
import { Headphones, Mic, MicOff, Speaker, TriangleAlert } from "lucide-react";
import { micEngine, useMicState, type MicMode } from "../../lib/micEngine";
import "../../styles/karaoke-mic.css";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const dbToPct = (db: number) => clamp01((db + 60) / 50) * 100;
const toDb = (rms: number) => 20 * Math.log10(Math.max(rms, 1e-5));

const MODES: { id: MicMode; label: string; icon: typeof Speaker; help: string }[] = [
  {
    id: "speakers",
    label: "Speakers",
    icon: Speaker,
    help: "Echo cancellation and noise suppression ON, so the backing track is filtered out of your mic. Use this when the music plays through speakers.",
  },
  {
    id: "headphones",
    label: "Headphones",
    icon: Headphones,
    help: "All processing OFF for the cleanest voice. Use this when the music can't reach the mic.",
  },
];

function flag(value: boolean | null) {
  return value === null ? "unknown" : value ? "on" : "off";
}

export default function MicPanel({ onToggle }: { onToggle: () => void }) {
  const mic = useMicState();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const markRef = useRef<HTMLSpanElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const numbersRef = useRef<HTMLElement>(null);
  const on = mic.status === "on";
  const busy = mic.status === "starting";

  useEffect(() => {
    if (!open) return;
    const down = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  // Live meter: written straight to the DOM so the stage doesn't re-render 60 times a second.
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let lastText = "";
    let lastNumbers = "";
    const loop = () => {
      const level = micEngine.readLevel();
      if (numbersRef.current) {
        const text = `you ${Math.round(level.db)} dB · line ${Math.round(toDb(level.threshold))} dB · room ${Math.round(toDb(level.floor))} dB`;
        if (text !== lastNumbers) {
          numbersRef.current.textContent = text;
          lastNumbers = text;
        }
      }
      buttonRef.current?.setAttribute("data-voice", level.active ? "1" : "0");
      if (barRef.current) {
        barRef.current.style.width = `${dbToPct(level.db)}%`;
        barRef.current.dataset.hot = level.active ? "1" : "0";
      }
      if (markRef.current) markRef.current.style.left = `${dbToPct(toDb(level.threshold))}%`;
      if (statusRef.current) {
        const text = level.calibrating
          ? "Calibrating… stay quiet for a second"
          : level.active
            ? "Voice detected"
            : "Listening";
        if (text !== lastText) {
          statusRef.current.textContent = text;
          statusRef.current.dataset.state = level.active ? "active" : level.calibrating ? "calibrating" : "idle";
          lastText = text;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on, open]);

  const wanted =
    mic.mode === "speakers"
      ? { echo: true, noise: true, gain: false }
      : { echo: false, noise: false, gain: false };
  const applied = mic.applied;
  const row = (label: string, want: boolean, got: boolean | null) => (
    <>
      <dt>{label}</dt>
      <dd className={got !== null && got !== want ? "mismatch" : ""}>
        {flag(got)}
        {got !== null && got !== want ? ` (asked for ${flag(want)})` : ""}
      </dd>
    </>
  );

  return (
    <div className="stage-menu-wrap mic-wrap" ref={wrapRef}>
      <button
        ref={buttonRef}
        className={`stage-icon mic-button ${on ? "stage-icon-active" : ""}`}
        data-voice="0"
        onClick={() => setOpen((v) => !v)}
        title="Microphone and scoring"
        aria-label="Microphone settings"
        aria-expanded={open}
      >
        {on ? <Mic size={18} /> : <MicOff size={18} />}
        {on && <i className="mic-live-dot" />}
      </button>

      {open && (
        <div className="stage-theme-dropdown mic-panel" role="dialog" aria-label="Microphone settings">
          <strong>
            <Mic size={15} /> MICROPHONE
          </strong>

          <button className={`mic-power ${on ? "on" : ""}`} onClick={onToggle} disabled={busy}>
            {busy ? "Starting…" : on ? "Mic on · tap to turn off" : "Turn mic on"}
          </button>

          {mic.status === "error" && mic.error && (
            <p className="mic-error-text">
              <TriangleAlert size={14} /> {mic.error}
            </p>
          )}

          <div className="mic-meter-box">
            <div className="mic-meter-bar">
              <span ref={barRef} className="mic-meter-fill" data-hot="0" />
              {on && <span ref={markRef} className="mic-meter-threshold" title="Your voice must cross this line" />}
            </div>
            <div className="mic-meter-row">
              {on ? (
                <span ref={statusRef} className="mic-meter-status" />
              ) : (
                <span className="mic-meter-status">Turn the mic on to see your level</span>
              )}
              {on && (
                <button
                  className="mic-link"
                  onClick={() => micEngine.recalibrate()}
                  title="Stay quiet for a second (music can keep playing) and the mic re-learns what 'silence' sounds like"
                >
                  Recalibrate
                </button>
              )}
            </div>
            {on && (
              <small ref={numbersRef} className="mic-numbers" title="Your voice must be above the line. The line sits above the room/music level.">
                &nbsp;
              </small>
            )}
          </div>

          <div className="mic-seg" role="radiogroup" aria-label="Listening mode">
            {MODES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                role="radio"
                aria-checked={mic.mode === id}
                className={mic.mode === id ? "selected" : ""}
                onClick={() => void micEngine.setMode(id)}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          <p className="mic-help">{MODES.find((m) => m.id === mic.mode)?.help}</p>

          <label className="mic-field">
            <span>Input</span>
            <select value={mic.deviceId} onChange={(e) => void micEngine.setDevice(e.target.value)}>
              <option value="">System default</option>
              {mic.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <label className="mic-field">
            <span>
              Sensitivity <em>{Math.round(mic.sensitivity * 100)}%</em>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step=".05"
              value={mic.sensitivity}
              onChange={(e) => micEngine.setSensitivity(Number(e.target.value))}
            />
          </label>
          <small className="mic-help">
            Raise it if "Voice detected" doesn't light up when you sing. Lower it if it lights up on the music.
          </small>

          {applied?.looksLikeHeadset && (
            <div className="mic-warn">
              <TriangleAlert size={14} />
              <div>
                <b>Headset mic: the music may get quieter.</b> Windows lowers other sound when a headset mic opens.
                Fix it once in Windows: Sound settings → More sound settings → <b>Communications</b> tab →{" "}
                <b>Do nothing</b>. Or keep your headphones for the music and pick your laptop mic as the{" "}
                <b>Input</b> above.
                {applied.looksLikeBluetooth && (
                  <>
                    {" "}
                    Bluetooth headsets also drop to call quality, which makes music sound thin. Picking another input
                    is the only fix for that.
                  </>
                )}
              </div>
            </div>
          )}

          {applied && (
            <details className="mic-readout">
              <summary>What the browser actually applied</summary>
              <dl>
                <dt>Input</dt>
                <dd>{applied.label}</dd>
                {row("Echo cancellation", wanted.echo, applied.echoCancellation)}
                {row("Noise suppression", wanted.noise, applied.noiseSuppression)}
                {row("Auto gain", wanted.gain, applied.autoGainControl)}
                <dt>Analysis output</dt>
                <dd>{applied.outputDetached ? "No output device (can't touch playback)" : "Shared default device"}</dd>
                <dt>Sample rate</dt>
                <dd>{applied.contextSampleRate} Hz</dd>
              </dl>
              <small>Your mic is only measured. It is never played through the speakers.</small>
            </details>
          )}

          <small className="mic-help">
            Test: play a song and stay silent. "Voice detected" should stay off. If it flickers with the beat, that's
            the speakers leaking into the mic.
          </small>
        </div>
      )}
    </div>
  );
}