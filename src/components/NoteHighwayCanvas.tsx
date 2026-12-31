import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildTimeline,
  createAudioContext,
  DEFAULT_BPM,
  laneForIndex,
  playStrikeChime,
  strikeFrequencyHz,
} from "../engine/rhythmAudio";

export interface NoteHighwayCanvasProps {
  words: string[];
  bpm?: number;
  laneCount?: number;
  sayAloudPrompt?: boolean;
  onComplete: () => void;
}

type HighwayPhase = "highway" | "bridge";

const LANE_COLORS = [
  "border-arcade-accent/60",
  "border-arcade-good/50",
  "border-arcade-bad/50",
  "border-arcade-muted/40",
];

export function NoteHighwayCanvas({
  words,
  bpm = DEFAULT_BPM,
  laneCount,
  sayAloudPrompt = true,
  onComplete,
}: NoteHighwayCanvasProps) {
  const [phase, setPhase] = useState<HighwayPhase>("highway");
  const [struckCount, setStruckCount] = useState(0);
  const audioRef = useRef<AudioContext | null>(null);

  const resolvedLaneCount = laneCount ?? (words.length > 3 ? 4 : 3);
  const timeline = useMemo(
    () => buildTimeline(words.length, bpm, resolvedLaneCount),
    [words.length, bpm, resolvedLaneCount],
  );

  useEffect(() => {
    audioRef.current = createAudioContext();

    const strikeTimers = timeline.strikeTimesMs.map((strikeAt, index) =>
      window.setTimeout(() => {
        setStruckCount(index + 1);
        const ctx = audioRef.current;
        if (!ctx) return;
        try {
          playStrikeChime(
            ctx,
            undefined,
            strikeFrequencyHz(laneForIndex(index, timeline.laneCount)),
          );
        } catch {
          // audio is best-effort; the visual strike still counts
        }
      }, strikeAt),
    );

    const toBridge = window.setTimeout(
      () => setPhase("bridge"),
      timeline.studyMs,
    );
    const toDone = window.setTimeout(onComplete, timeline.totalMs);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "r" && event.key !== "R") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      const ctx = audioRef.current;
      if (!ctx) return;
      try {
        playStrikeChime(ctx);
      } catch {
        // ignore replay failures
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      strikeTimers.forEach((timer) => window.clearTimeout(timer));
      window.clearTimeout(toBridge);
      window.clearTimeout(toDone);
      window.removeEventListener("keydown", onKeyDown);
      const ctx = audioRef.current;
      audioRef.current = null;
      if (!ctx) return;
      try {
        void ctx.close().catch(() => undefined);
      } catch {
        // ignore close failures
      }
    };
  }, [timeline, onComplete]);

  const cueText = sayAloudPrompt
    ? "Close eyes — say them out loud!"
    : "Close eyes — picture the scene!";

  return (
    <div
      data-testid="note-highway"
      data-phase={phase}
      className="flex min-h-[70vh] flex-col items-center justify-center gap-5 p-4"
    >
      <div className="flex items-center gap-3">
        <div
          data-testid="highway-metronome"
          className="h-5 w-5 rounded-full bg-arcade-accent"
          style={{
            animation: `metronome-pulse ${timeline.beatMs}ms ease-in-out infinite`,
          }}
        />
        <p className="text-sm uppercase tracking-widest text-arcade-muted">
          Note Highway · {timeline.bpm} BPM · {words.length} words
        </p>
      </div>

      <div
        data-testid="highway-track"
        className="relative flex h-[55vh] w-full max-w-3xl gap-2"
      >
        {Array.from({ length: timeline.laneCount }, (_, lane) => (
          <div
            key={lane}
            data-testid={`highway-lane-${lane}`}
            data-lane={lane}
            className={`relative flex-1 overflow-hidden rounded-xl border-2 bg-arcade-surface ${
              LANE_COLORS[lane % LANE_COLORS.length]
            }`}
          >
            <div
              data-testid="highway-strike-line"
              className="absolute left-0 right-0 h-1 bg-arcade-accent"
              style={{ top: "78%" }}
            />
            {phase === "highway" &&
              words.map((word, index) =>
                laneForIndex(index, timeline.laneCount) === lane ? (
                  <div
                    key={`${word}-${index}`}
                    data-testid={`highway-word-${index}`}
                    data-struck={struckCount > index ? "true" : "false"}
                    className={`absolute left-0 right-0 px-2 text-center text-2xl font-bold transition-opacity duration-300 ${
                      struckCount > index
                        ? "text-arcade-muted opacity-30"
                        : "text-arcade-ink"
                    }`}
                    style={{
                      animation: `highway-descend ${timeline.wordDurationMs}ms linear ${
                        index * timeline.wordDurationMs
                      }ms both`,
                    }}
                  >
                    {word}
                  </div>
                ) : null,
              )}
          </div>
        ))}
      </div>

      {phase === "bridge" && (
        <p
          data-testid="highway-cue"
          className="animate-pulse text-center text-2xl font-bold text-arcade-accent"
        >
          {cueText}
        </p>
      )}
    </div>
  );
}