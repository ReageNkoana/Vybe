import { motion } from "framer-motion";
import { Check, Info, TriangleAlert } from "lucide-react";
import { GRADE_LABEL, type PerformanceResult } from "../../lib/karaokeScoring";
import "../../styles/karaoke-scoring.css";

export type ResultMode = "lines" | "activity" | "none";

const RELIABILITY_TITLE = {
  good: "Mic check: clean",
  fair: "Mic check: mostly clean",
  low: "Mic check: score may be inflated",
  unknown: "Mic check: couldn't verify",
} as const;

export default function ResultsBreakdown({ mode, detail }: { mode: ResultMode; detail?: PerformanceResult }) {
  if (mode === "none")
    return (
      <p className="rb-note">
        This turn wasn't scored. Turn on the mic from the toolbar, or switch Score on for the singer in Party Setup,
        to get a score next time.
      </p>
    );

  if (mode === "activity" || !detail)
    return (
      <p className="rb-note">
        These lyrics have no timestamps, so this is an <b>activity estimate</b>: how much of the song your mic heard a
        voice. Add a timed .lrc file to score each line.
      </p>
    );

  const rel = detail.reliability;
  const scored = detail.lines.filter((l) => l.grade !== "skipped");
  return (
    <div className="rb">
      <motion.div
        className="rb-stats"
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.25 } } }}
      >
        {[
          ["Timing", `${detail.avgTiming}%`],
          ["Voice", `${detail.avgCoverage}%`],
          ["Lines hit", `${detail.hits}/${detail.scoredLines}`],
          ["Best streak", `${detail.bestStreak}`],
        ].map(([label, value]) => (
          <motion.div
            key={label}
            className="rb-stat"
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
          >
            <b>{value}</b>
            <small>{label}</small>
          </motion.div>
        ))}
      </motion.div>

      <motion.div
        className={`rb-reliability rel-${rel.level}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
      >
        {rel.level === "good" ? <Check size={15} /> : rel.level === "unknown" ? <Info size={15} /> : <TriangleAlert size={15} />}
        <div>
          <strong>{RELIABILITY_TITLE[rel.level]}</strong>
          <span>{rel.note}</span>
        </div>
      </motion.div>

      {scored.length > 0 && (
        <details className="rb-lines">
          <summary>Line by line</summary>
          <ol>
            {scored.map((line, i) => (
              <motion.li
                key={line.index}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(0.6, i * 0.03) }}
              >
                <span className={`rb-grade grade-${line.grade}`}>{line.grade === "skipped" ? "" : GRADE_LABEL[line.grade]}</span>
                <span className="rb-line-text">{line.text}</span>
                <span className="rb-line-score">{line.score}</span>
              </motion.li>
            ))}
          </ol>
        </details>
      )}

      <p className="rb-note">
        Scores timing and whether you were singing on each line. It can't check the words or the pitch.
        {detail.skippedLines > 0 &&
          ` ${detail.skippedLines} line${detail.skippedLines === 1 ? " wasn't" : "s weren't"} scored (instrumental, or the mic wasn't on yet).`}
      </p>
    </div>
  );
}