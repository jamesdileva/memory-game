import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AppSettings,
  InputStyle,
  LadderState,
  Mode,
  WordBank,
} from "../types/game";
import {
  createSession,
  endSession,
  getCarryoverWords,
  getExcludedWords,
  getLadderState,
  getRecentRoundAccuracies,
  insertRound,
  saveLadderState,
} from "../db/repository";
import { generateRound, type GeneratedRound } from "../engine/wordGenerator";
import { computeScore, gradeRound } from "../engine/grader";
import { applyRoundResult } from "../engine/streakLadder";
import { computeTimingBonus } from "../engine/rhythmAudio";
import { StudyReveal } from "./StudyReveal";
import { RecallInput } from "./RecallInput";
import { NoteHighwayCanvas } from "./NoteHighwayCanvas";
import { FeedbackPanel, type RoundFeedback } from "./FeedbackPanel";

const FATIGUE_ROUND_THRESHOLD = 15;
const FATIGUE_ACCURACY_FLOOR = 0.6;

type Phase = "boot" | "study" | "recall" | "feedback" | "error";

export interface GameScreenProps {
  mode: Mode;
  wordCount: number;
  inputStyle: InputStyle;
  settings: AppSettings;
  bank: WordBank;
  onExit: () => void;
}

interface PendingRound {
  wordCount: number;
  isRetry: boolean;
}

export function GameScreen({
  mode,
  wordCount,
  inputStyle,
  settings,
  bank,
  onExit,
}: GameScreenProps) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [round, setRound] = useState<GeneratedRound | null>(null);
  const [feedback, setFeedback] = useState<RoundFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roundNumber, setRoundNumber] = useState(0);

  const initRef = useRef(false);
  const exitingRef = useRef(false);
  const submittingRef = useRef(false);
  const sessionIdRef = useRef<number | null>(null);
  const ladderRef = useRef<LadderState | null>(null);
  const roundRef = useRef<GeneratedRound | null>(null);
  const carryoverRef = useRef<string[]>([]);
  const pendingRoundRef = useRef<PendingRound>({ wordCount, isRetry: false });
  const cleanStreakRef = useRef(0);
  const roundsPlayedRef = useRef(0);
  const cleanSweepsRef = useRef(0);
  const roundNumberRef = useRef(0);
  const recallStartRef = useRef<number | null>(null);

  const startRound = useCallback(
    async (nextWordCount: number, isRetry: boolean) => {
      setPhase("boot");
      submittingRef.current = false;
      try {
        const excluded = await getExcludedWords();
        const carryover = await getCarryoverWords();
        const generated = generateRound(bank, {
          wordCount: nextWordCount,
          excludedWords: excluded,
          includeGrid: inputStyle === "tap_grid",
        });
        roundRef.current = generated;
        carryoverRef.current = carryover;
        pendingRoundRef.current = { wordCount: nextWordCount, isRetry };
        setRound(generated);
        setFeedback(null);
        setError(null);
        setPhase("study");
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    },
    [bank, inputStyle],
  );

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    void (async () => {
      try {
        const sessionId = await createSession(mode, inputStyle);
        sessionIdRef.current = sessionId;
        let initialWordCount = wordCount;
        if (mode === "ladder") {
          const ladder = await getLadderState();
          ladderRef.current = ladder;
          initialWordCount = ladder.currentLevel;
        }
        await startRound(initialWordCount, false);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    })();
  }, [mode, inputStyle, wordCount, startRound]);

  const handleStudyComplete = useCallback(() => {
    recallStartRef.current = performance.now();
    setPhase("recall");
  }, []);

  const handleRecallSubmit = useCallback(
    async (entries: (string | null)[]) => {
      const generated = roundRef.current;
      if (!generated || submittingRef.current) return;
      submittingRef.current = true;
      try {
        const targets = generated.targets.map((t) => t.word);
        const results = gradeRound(targets, entries, {
          bank,
          carryoverWords: carryoverRef.current,
        });
        const correctCount = results.filter((r) => r.correct).length;
        const isCleanSweep = correctCount === targets.length;
        const recallMs =
          recallStartRef.current !== null
            ? Math.max(0, Math.round(performance.now() - recallStartRef.current))
            : null;
        const baseScore = computeScore(
          correctCount,
          targets.length,
          cleanStreakRef.current,
        );
        const score =
          mode === "highway"
            ? baseScore + computeTimingBonus(recallMs, targets.length)
            : baseScore;

        let ladderNote: string | null = null;
        let nextWordCount = targets.length;
        let nextIsRetry = false;

        if (mode === "ladder" && ladderRef.current) {
          const outcome = applyRoundResult(
            ladderRef.current,
            correctCount,
            targets.length,
          );
          ladderRef.current = outcome.state;
          await saveLadderState(outcome.state);
          nextWordCount = outcome.state.currentLevel;
          if (outcome.leveledUp) {
            ladderNote = `Level up! ${outcome.state.currentLevel} words next.`;
          } else if (outcome.secondChanceGranted) {
            nextIsRetry = true;
            ladderNote = `Second chance — one more try at ${outcome.state.currentLevel} words.`;
          } else if (outcome.leveledDown) {
            ladderNote = `Stepped down to ${outcome.state.currentLevel} words.`;
          } else if (outcome.secondChanceConsumed) {
            ladderNote = `Second chance used — ${outcome.state.currentLevel} words next.`;
          } else if (outcome.cleanSweep) {
            ladderNote = `Clean sweep! ${outcome.state.streakAtLevel}/3 toward the next level.`;
          }
        }

        const isRetry = pendingRoundRef.current.isRetry;
        roundsPlayedRef.current += 1;
        roundNumberRef.current += 1;
        setRoundNumber(roundNumberRef.current);
        if (isCleanSweep) {
          cleanSweepsRef.current += 1;
          cleanStreakRef.current += 1;
        } else {
          cleanStreakRef.current = 0;
        }

        await insertRound({
          sessionId: sessionIdRef.current ?? 0,
          mode,
          wordCount: targets.length,
          isRetry,
          targetWords: targets,
          userWords: entries,
          slotResults: results,
          correctCount,
          isCleanSweep,
          recallMs,
          score,
        });

        let fatigue = false;
        if (roundsPlayedRef.current >= FATIGUE_ROUND_THRESHOLD) {
          const accuracies = await getRecentRoundAccuracies(5);
          if (accuracies.length > 0) {
            const avg =
              accuracies.reduce((a, b) => a + b, 0) / accuracies.length;
            fatigue = avg < FATIGUE_ACCURACY_FLOOR;
          }
        }

        pendingRoundRef.current = {
          wordCount: nextWordCount,
          isRetry: nextIsRetry,
        };
        setFeedback({
          results,
          wordCount: targets.length,
          correctCount,
          score,
          isCleanSweep,
          ladderNote,
          fatigue,
          roundNumber: roundNumberRef.current,
        });
        setPhase("feedback");
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    },
    [bank, mode],
  );

  const handleNextRound = useCallback(() => {
    const pending = pendingRoundRef.current;
    void startRound(pending.wordCount, pending.isRetry);
  }, [startRound]);

  const handleExit = useCallback(async () => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    try {
      if (sessionIdRef.current !== null) {
        await endSession(
          sessionIdRef.current,
          roundsPlayedRef.current,
          cleanSweepsRef.current,
        );
      }
    } finally {
      onExit();
    }
  }, [onExit]);

  if (phase === "error") {
    return (
      <div
        data-testid="game-error"
        className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center"
      >
        <p className="text-xl font-semibold text-arcade-bad">
          Something went wrong
        </p>
        <p data-testid="game-error-message" className="text-arcade-muted">
          {error}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="game-retry"
            onClick={() => {
              const pending = pendingRoundRef.current;
              void startRound(pending.wordCount, pending.isRetry);
            }}
            className="rounded-lg bg-arcade-accent px-6 py-3 font-semibold text-white"
          >
            Try again
          </button>
          <button
            type="button"
            data-testid="game-error-exit"
            onClick={() => void handleExit()}
            className="rounded-lg border border-arcade-accent/30 bg-arcade-surface px-6 py-3 font-semibold text-arcade-muted"
          >
            Menu
          </button>
        </div>
      </div>
    );
  }

  if (phase === "boot" || !round) {
    return (
      <div
        data-testid="game-boot"
        className="flex min-h-screen items-center justify-center p-8"
      >
        <p className="animate-pulse text-xl text-arcade-muted">
          Preparing round…
        </p>
      </div>
    );
  }

  const header = (
    <header className="flex items-center justify-between px-6 pt-4">
      <span data-testid="hud-round" className="text-sm text-arcade-muted">
        Round {phase === "feedback" ? roundNumber : roundNumber + 1} ·{" "}
        {mode === "ladder"
          ? "Streak Ladder"
          : mode === "highway"
            ? "Note Highway"
            : `${round.targets.length}-word`}
      </span>
      <button
        type="button"
        data-testid="hud-exit"
        onClick={() => void handleExit()}
        className="rounded border border-arcade-accent/30 px-3 py-1 text-sm text-arcade-muted hover:border-arcade-accent/60"
      >
        End session
      </button>
    </header>
  );

  if (phase === "study") {
    return (
      <div className="flex min-h-screen flex-col">
        {header}
        <div className="flex-1">
          {mode === "highway" ? (
            <NoteHighwayCanvas
              words={round.targets.map((t) => t.word)}
              sayAloudPrompt={settings.sayAloudPrompt}
              onComplete={handleStudyComplete}
            />
          ) : (
            <StudyReveal
              words={round.targets.map((t) => t.word)}
              studySecondsPerWord={settings.studySecondsPerWord}
              lookAwaySeconds={settings.lookAwaySeconds}
              sayAloudPrompt={settings.sayAloudPrompt}
              pairGrouping={settings.pairGroupingGuides}
              onComplete={handleStudyComplete}
            />
          )}
        </div>
      </div>
    );
  }

  if (phase === "recall") {
    return (
      <div className="flex min-h-screen flex-col">
        {header}
        <div className="flex-1">
          <RecallInput
            wordCount={round.targets.length}
            inputStyle={inputStyle}
            gridWords={round.gridWords}
            onSubmit={(entries) => void handleRecallSubmit(entries)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {header}
      <div className="flex-1">
        {feedback && (
          <FeedbackPanel
            feedback={feedback}
            onNext={handleNextRound}
            onExit={() => void handleExit()}
          />
        )}
      </div>
    </div>
  );
}