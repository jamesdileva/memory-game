import { useEffect } from "react";
import type { ErrorType, SlotResult } from "../types/game";

export interface RoundFeedback {
  results: SlotResult[];
  wordCount: number;
  correctCount: number;
  score: number;
  isCleanSweep: boolean;
  ladderNote: string | null;
  fatigue: boolean;
  roundNumber: number;
}

export interface FeedbackPanelProps {
  feedback: RoundFeedback;
  onNext: () => void;
  onExit: () => void;
}

const ERROR_LABELS: Record<ErrorType, string> = {
  none: "",
  dropped: "missed",
  carryover: "from last round",
  semantic_swap: "wrong category",
  order_swap: "wrong order",
};

function coachingHints(results: SlotResult[], wordCount: number): string[] {
  const hints: string[] = [];
  const middleDropped = results.some(
    (r) => !r.correct && r.slotIndex > 0 && r.slotIndex < wordCount - 1,
  );
  const tailDropped = results.some(
    (r) => !r.correct && r.slotIndex === wordCount - 1,
  );
  if (middleDropped) {
    hints.push(
      "Middle words are fading — pair them into a mini-story as you study.",
    );
  }
  if (tailDropped) {
    hints.push(
      "Tail-end drop-out is normal — rehearse the last word out loud.",
    );
  }
  if (results.some((r) => r.errorType === "carryover")) {
    hints.push("A word leaked in from the previous round — reset your head.");
  }
  if (results.some((r) => r.errorType === "order_swap")) {
    hints.push("Order matters — picture the words in a fixed sequence.");
  }
  if (results.some((r) => r.errorType === "semantic_swap")) {
    hints.push("Same-category mix-up — make each word vividly distinct.");
  }
  return hints;
}

export function FeedbackPanel({ feedback, onNext, onExit }: FeedbackPanelProps) {
  const {
    results,
    wordCount,
    correctCount,
    score,
    isCleanSweep,
    ladderNote,
    fatigue,
    roundNumber,
  } = feedback;
  const hints = coachingHints(results, wordCount);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter") {
        e.preventDefault();
        onNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNext]);

  return (
    <div
      data-testid="feedback-panel"
      className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-8"
    >
      <header className="text-center">
        <p className="text-sm uppercase tracking-widest text-arcade-muted">
          Round {roundNumber} feedback
        </p>
        <p
          data-testid="feedback-score"
          className="mt-1 text-4xl font-bold text-arcade-ink"
        >
          +{score} pts
        </p>
        <p data-testid="feedback-correct" className="text-arcade-muted">
          {correctCount} / {wordCount} correct
        </p>
      </header>

      {isCleanSweep && (
        <p
          data-testid="clean-sweep-banner"
          className="rounded-lg bg-arcade-good/15 px-4 py-3 text-center text-lg font-bold text-arcade-good"
        >
          Clean sweep!
        </p>
      )}

      {ladderNote && (
        <p
          data-testid="ladder-note"
          className="rounded-lg bg-arcade-accent/15 px-4 py-3 text-center font-semibold text-arcade-accent"
        >
          {ladderNote}
        </p>
      )}

      <ul data-testid="feedback-slots" className="flex flex-col gap-2">
        {results.map((slot) => (
          <li
            key={slot.slotIndex}
            data-testid={`feedback-slot-${slot.slotIndex}`}
            data-correct={slot.correct ? "true" : "false"}
            className={`flex items-center justify-between rounded-lg border px-4 py-3 ${
              slot.correct
                ? "border-arcade-good/40 bg-arcade-good/10"
                : "border-arcade-bad/40 bg-arcade-bad/10"
            }`}
          >
            <span className="text-lg font-semibold text-arcade-ink">
              {slot.target}
            </span>
            <span className="text-arcade-muted">
              {slot.correct
                ? "✓"
                : slot.recalled
                  ? `got "${slot.recalled}"`
                  : "—"}
              {slot.errorType !== "none" && (
                <span className="ml-2 text-sm text-arcade-bad">
                  {ERROR_LABELS[slot.errorType]}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>

      {hints.length > 0 && (
        <div
          data-testid="coaching-hints"
          className="rounded-lg border border-arcade-accent/30 bg-arcade-surface p-4"
        >
          <h3 className="text-sm font-semibold uppercase tracking-widest text-arcade-accent">
            Coaching
          </h3>
          <ul className="mt-2 list-inside list-disc text-sm text-arcade-muted">
            {hints.map((hint) => (
              <li key={hint}>{hint}</li>
            ))}
          </ul>
        </div>
      )}

      {fatigue && (
        <p
          data-testid="fatigue-note"
          className="rounded-lg bg-arcade-bad/15 px-4 py-3 text-center text-sm text-arcade-bad"
        >
          Accuracy has dipped over recent rounds — take a 5-minute break
          before continuing.
        </p>
      )}

      <div className="mt-auto flex gap-3">
        <button
          type="button"
          data-testid="next-round"
          onClick={onNext}
          className="flex-1 rounded-lg bg-arcade-accent px-6 py-3 text-lg font-semibold text-white transition hover:brightness-110"
        >
          Next round (Enter)
        </button>
        <button
          type="button"
          data-testid="exit-game"
          onClick={onExit}
          className="rounded-lg border border-arcade-accent/30 bg-arcade-surface px-6 py-3 text-lg font-semibold text-arcade-muted transition hover:border-arcade-accent/60"
        >
          Menu
        </button>
      </div>
    </div>
  );
}