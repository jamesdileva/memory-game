import { useEffect, useState } from "react";

export type StudyPhase = "study" | "lookAway" | "cue";

export interface StudyRevealProps {
  words: string[];
  studySecondsPerWord: number;
  lookAwaySeconds: number;
  sayAloudPrompt: boolean;
  pairGrouping?: boolean;
  onComplete: () => void;
}

function chunkPairs(words: string[]): string[][] {
  const groups: string[][] = [];
  for (let i = 0; i < words.length; i += 2) {
    groups.push(words.slice(i, i + 2));
  }
  return groups;
}

export function StudyReveal({
  words,
  studySecondsPerWord,
  lookAwaySeconds,
  sayAloudPrompt,
  pairGrouping = false,
  onComplete,
}: StudyRevealProps) {
  const [phase, setPhase] = useState<StudyPhase>("study");

  const studyMs = Math.max(0.1, studySecondsPerWord) * 1000 * words.length;
  const lookAwayMs = Math.max(1, lookAwaySeconds) * 1000;
  const cueAtMs = Math.max(0, lookAwayMs - 2000);
  const showCue = sayAloudPrompt && cueAtMs > 0;

  useEffect(() => {
    const toLookAway = window.setTimeout(() => setPhase("lookAway"), studyMs);
    const toCue = showCue
      ? window.setTimeout(() => setPhase("cue"), studyMs + cueAtMs)
      : 0;
    const toDone = window.setTimeout(onComplete, studyMs + lookAwayMs);
    return () => {
      window.clearTimeout(toLookAway);
      if (toCue) window.clearTimeout(toCue);
      window.clearTimeout(toDone);
    };
  }, [studyMs, lookAwayMs, cueAtMs, showCue, onComplete]);

  if (phase === "study") {
    return (
      <div
        data-testid="study-reveal"
        data-phase="study"
        className="flex min-h-screen flex-col items-center justify-center gap-8 p-8"
      >
        <p className="text-sm uppercase tracking-widest text-arcade-muted">
          Study &mdash; {words.length} words
        </p>
        {pairGrouping ? (
          <div
            data-testid="study-words"
            className="flex flex-wrap items-center justify-center gap-4"
          >
            {chunkPairs(words).map((group, gi) => (
              <div
                key={gi}
                data-testid={`pair-group-${gi}`}
                className="flex gap-3 rounded-2xl border-2 border-arcade-accent/50 bg-arcade-surface px-6 py-4"
              >
                {group.map((word, wi) => (
                  <span
                    key={`${word}-${gi}-${wi}`}
                    data-testid={`study-word-${gi * 2 + wi}`}
                    className="text-4xl font-bold tracking-tight text-arcade-ink"
                  >
                    {word}
                  </span>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <ul
            data-testid="study-words"
            className="flex flex-col items-center gap-4"
          >
            {words.map((word, i) => (
              <li
                key={`${word}-${i}`}
                data-testid={`study-word-${i}`}
                className="text-5xl font-bold tracking-tight text-arcade-ink"
              >
                {word}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="study-reveal"
      data-phase={phase}
      className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center"
    >
      <p
        data-testid="look-away"
        className="text-3xl font-semibold text-arcade-muted"
      >
        Close your eyes &mdash; picture the scene
      </p>
      {phase === "cue" && (
        <p
          data-testid="say-aloud-cue"
          className="animate-pulse text-2xl font-bold text-arcade-accent"
        >
          Say them out loud!
        </p>
      )}
    </div>
  );
}