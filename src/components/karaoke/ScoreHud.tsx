import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Mic, MicOff } from "lucide-react";
import { micEngine, type MicState } from "../../lib/micEngine";
import { GRADE_LABEL, type Grade, type LiveSummary } from "../../lib/karaokeScoring";
import "../../styles/karaoke-scoring.css";

type Props = {
  enabled: boolean;
  arming: boolean;
  /** true when the lyrics have real timestamps, so lines can be scored */
  timed: boolean;
  live: LiveSummary | null;
  micStatus: MicState["status"];
};

/** Eases a displayed number toward its target so score changes tick up instead of jumping. */
function useCountTo(target: number) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const diff = target - current.current;
      if (Math.abs(diff) < 0.5) {
        current.current = target;
        setShown(target);
        return;
      }
      current.current += diff * 0.18;
      setShown(Math.round(current.current));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

export default function ScoreHud({ enabled, arming, timed, live, micStatus }: Props) {
  const dotRef = useRef<HTMLSpanElement>(null);
  const score = useCountTo(live?.score ?? 0);
  const [chip, setChip] = useState<{ key: number; grade: Grade; streak: number } | null>(null);
  const on = micStatus === "on";

  // The mic dot reacts to your voice so you can see, instantly, that it hears you.
  useEffect(() => {
    if (!enabled || !on) return;
    let raf = 0;
    const loop = () => {
      const level = micEngine.readLevel();
      const el = dotRef.current;
      if (el) {
        el.style.setProperty("--lvl", String(Math.min(1, Math.max(0, (level.db + 60) / 40))));
        el.dataset.voice = level.active ? "1" : "0";
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [enabled, on]);

  // A grade chip pops when each line finishes, then fades.
  const lastIndex = live?.last?.index ?? -1;
  const lastGrade = live?.last?.grade;
  const streak = live?.streak ?? 0;
  useEffect(() => {
    if (lastIndex < 0 || !lastGrade || lastGrade === "skipped") {
      setChip(null);
      return;
    }
    setChip({ key: lastIndex, grade: lastGrade, streak });
    const timer = window.setTimeout(() => setChip(null), 1700);
    return () => window.clearTimeout(timer);
    // streak is captured at the moment the line completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastIndex, lastGrade]);

  if (!enabled) return null;

  const hot = streak >= 3;
  return (
    <>
      <div className="score-hud" data-state={arming ? "arming" : micStatus === "error" ? "error" : "ok"} role="status">
        <div className="hud-pill">
          <span ref={dotRef} className="hud-mic" data-voice="0" aria-hidden="true">
            {on ? <Mic size={14} /> : <MicOff size={14} />}
          </span>
          {arming ? (
            <span className="hud-text">Allow your microphone to start…</span>
          ) : micStatus === "error" ? (
            <span className="hud-text hud-warn">Mic disconnected · scoring paused</span>
          ) : timed ? (
            <>
              <span className="hud-stat">
                <small>SCORE</small>
                <b>{score}</b>
              </span>
              <span className="hud-stat hud-streak" data-hot={hot ? "1" : "0"}>
                <small>STREAK</small>
                <b>
                  {hot && <Flame size={14} />}
                  {streak}
                </b>
              </span>
              <span className="hud-stat hud-lines">
                <small>LINES</small>
                <b>
                  {live?.done ?? 0}/{live?.total ?? 0}
                </b>
              </span>
            </>
          ) : (
            <span className="hud-text">Scoring by mic activity · lyrics aren't timed</span>
          )}
        </div>
      </div>

      <div className="hud-chip-wrap" aria-live="polite">
        <AnimatePresence mode="popLayout">
          {chip && (
            <motion.div
              key={chip.key}
              className={`hud-chip grade-${chip.grade}`}
              initial={{ opacity: 0, y: 16, scale: 0.7 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
            >
              {GRADE_LABEL[chip.grade]}
              {chip.streak >= 3 && <em>×{chip.streak}</em>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}