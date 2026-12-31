import { useCallback, useEffect, useRef, useState } from "react";
import { answersMatch } from "../engine/scheduler";
import {
  createSession,
  endSession,
  listDueReviewItems,
  recordReview,
} from "../db/repository";
import type { AppSettings, InputStyle, ReviewItemRow } from "../types/game";

const DISTRACTOR_SECONDS = 20;
const DISTRACTOR_QUESTION = "7 \u00d7 8 =";
const DISTRACTOR_ANSWER = "56";

export type DrillPhase =
  | "loading"
  | "study"
  | "distractor"
  | "recall"
  | "result"
  | "done"
  | "empty"
  | "error";

export interface RealLifeDrillProps {
  settings: AppSettings;
  inputStyle: InputStyle;
  onExit: () => void;
}

interface DrillResult {
  wasCorrect: boolean;
  expected: string;
  actual: string;
  nextIntervalDays: number;
}

export function RealLifeDrill({
  settings,
  inputStyle,
  onExit,
}: RealLifeDrillProps) {
  const [phase, setPhase] = useState<DrillPhase>("loading");
  const [queue, setQueue] = useState<ReviewItemRow[]>([]);
  const [current, setCurrent] = useState<ReviewItemRow | null>(null);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [distractorInput, setDistractorInput] = useState("");
  const [recallInput, setRecallInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState({ reviewed: 0, correct: 0 });
  const sessionIdRef = useRef<number | null>(null);
  const statsRef = useRef({ reviewed: 0, correct: 0 });

  const studyMs = Math.max(3, settings.studySecondsPerWord * 3) * 1000;

  const finish = useCallback(() => {
    const sessionId = sessionIdRef.current;
    sessionIdRef.current = null;
    const done = endSession(
      sessionId ?? 0,
      statsRef.current.reviewed,
      statsRef.current.correct,
    );
    void done.then(onExit).catch(() => onExit());
  }, [onExit]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const sessionId = await createSession("warmup", inputStyle);
        if (cancelled) return;
        sessionIdRef.current = sessionId;
        const due = await listDueReviewItems();
        if (cancelled) return;
        if (due.length === 0) {
          setPhase("empty");
          return;
        }
        setQueue(due);
        setCurrent(due[0]);
        setSecondsLeft(Math.ceil(studyMs / 1000));
        setPhase("study");
      } catch (err: unknown) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inputStyle, studyMs]);

  useEffect(() => {
    if (phase !== "study" && phase !== "distractor") return;
    const ticker = window.setInterval(() => {
      setSecondsLeft((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(ticker);
  }, [phase]);

  useEffect(() => {
    if (phase !== "study") return;
    const toDistractor = window.setTimeout(() => {
      setSecondsLeft(DISTRACTOR_SECONDS);
      setPhase("distractor");
    }, studyMs);
    return () => window.clearTimeout(toDistractor);
  }, [phase, studyMs]);

  useEffect(() => {
    if (phase !== "distractor") return;
    const toRecall = window.setTimeout(
      () => setPhase("recall"),
      DISTRACTOR_SECONDS * 1000,
    );
    return () => window.clearTimeout(toRecall);
  }, [phase]);

  const submitDistractor = () => {
    if (answersMatch(DISTRACTOR_ANSWER, distractorInput)) {
      setPhase("recall");
    }
  };

  const submitRecall = async () => {
    if (!current || busy) return;
    setBusy(true);
    const wasCorrect = answersMatch(current.answer, recallInput);
    try {
      const updated = await recordReview(current.id, wasCorrect);
      statsRef.current.reviewed += 1;
      if (wasCorrect) statsRef.current.correct += 1;
      setResult({
        wasCorrect,
        expected: current.answer,
        actual: recallInput,
        nextIntervalDays: updated.intervalDays,
      });
      setPhase("result");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase("error");
    } finally {
      setBusy(false);
    }
  };

  const goToNext = () => {
    setResult(null);
    setRecallInput("");
    setDistractorInput("");
    const remaining = current ? queue.filter((item) => item.id !== current.id) : queue;
    if (remaining.length === 0) {
      setQueue([]);
      setCurrent(null);
      setSummary({ reviewed: statsRef.current.reviewed, correct: statsRef.current.correct });
      setPhase("done");
      return;
    }
    setQueue(remaining);
    setCurrent(remaining[0]);
    setSecondsLeft(Math.ceil(studyMs / 1000));
    setPhase("study");
  };

  const exitHidden = phase === "loading";

  return (
    <div
      data-testid="real-life-drill"
      data-phase={phase}
      className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-8"
    >
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-arcade-ink">
            Real-Life Practice
          </h1>
          <p className="text-sm text-arcade-muted">
            Recall, not rereading &mdash; answer before the answer is shown.
          </p>
        </div>
        {!exitHidden && (
          <button
            type="button"
            data-testid="drill-exit"
            onClick={finish}
            className="rounded-lg border border-arcade-accent/40 px-4 py-2 text-sm font-bold text-arcade-accent transition hover:border-arcade-accent"
          >
            Exit
          </button>
        )}
      </header>

      {phase === "loading" && (
        <p data-testid="drill-loading" className="animate-pulse text-arcade-muted">
          Loading due drills&hellip;
        </p>
      )}

      {phase === "study" && current && (
        <section className="flex flex-col gap-4 rounded-2xl border-2 border-arcade-accent/50 bg-arcade-surface p-6">
          <p className="text-sm uppercase tracking-widest text-arcade-muted">
            Study &mdash; {current.drill} &middot;{" "}
            <span data-testid="drill-study-seconds">{secondsLeft}s</span>
          </p>
          <p data-testid="drill-study-prompt" className="text-xl font-semibold text-arcade-ink">
            {current.prompt}
          </p>
          <p data-testid="drill-study-answer" className="text-3xl font-bold tracking-tight text-arcade-accent">
            {current.answer}
          </p>
        </section>
      )}

      {phase === "distractor" && (
        <section className="flex flex-col gap-4 rounded-2xl border-2 border-arcade-accent/25 bg-arcade-surface p-6">
          <p className="text-sm uppercase tracking-widest text-arcade-muted">
            Distractor &mdash; {secondsLeft}s left
          </p>
          <p data-testid="drill-distractor-question" className="text-2xl font-bold text-arcade-ink">
            {DISTRACTOR_QUESTION}
          </p>
          <input
            data-testid="drill-distractor-input"
            value={distractorInput}
            onChange={(e) => setDistractorInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitDistractor();
            }}
            inputMode="numeric"
            aria-label="Distractor answer"
            className="rounded-lg border border-arcade-accent/40 bg-arcade-bg px-4 py-3 text-xl text-arcade-ink outline-none focus:border-arcade-accent"
          />
          <button
            type="button"
            data-testid="drill-distractor-submit"
            onClick={submitDistractor}
            className="rounded-lg bg-arcade-accent px-4 py-2 font-bold text-white transition hover:brightness-110"
          >
            Continue
          </button>
        </section>
      )}

      {phase === "recall" && current && (
        <section className="flex flex-col gap-4 rounded-2xl border-2 border-arcade-accent/50 bg-arcade-surface p-6">
          <p className="text-sm uppercase tracking-widest text-arcade-muted">
            Recall &mdash; {current.drill}
          </p>
          <p data-testid="drill-recall-prompt" className="text-xl font-semibold text-arcade-ink">
            {current.prompt}
          </p>
          <input
            data-testid="drill-recall-input"
            value={recallInput}
            onChange={(e) => setRecallInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submitRecall();
            }}
            aria-label="Recall answer"
            className="rounded-lg border border-arcade-accent/40 bg-arcade-bg px-4 py-3 text-xl text-arcade-ink outline-none focus:border-arcade-accent"
          />
          <button
            type="button"
            data-testid="drill-submit"
            onClick={() => void submitRecall()}
            className="rounded-lg bg-arcade-accent px-4 py-2 font-bold text-white transition hover:brightness-110"
          >
            Submit
          </button>
        </section>
      )}

      {phase === "result" && result && (
        <section
          data-testid="drill-result"
          data-correct={result.wasCorrect ? "true" : "false"}
          className="flex flex-col gap-4 rounded-2xl border-2 border-arcade-accent/50 bg-arcade-surface p-6"
        >
          <p
            data-testid={result.wasCorrect ? "drill-result-correct" : "drill-result-incorrect"}
            className={`text-2xl font-bold ${
              result.wasCorrect ? "text-arcade-good" : "text-arcade-bad"
            }`}
          >
            {result.wasCorrect ? "Correct" : "Missed"}
          </p>
          <p className="text-arcade-muted">
            Expected:{" "}
            <span data-testid="drill-result-expected" className="font-semibold text-arcade-ink">
              {result.expected}
            </span>
          </p>
          <p data-testid="drill-result-next" className="text-sm text-arcade-muted">
            Next review in {result.nextIntervalDays}{" "}
            {result.nextIntervalDays === 1 ? "day" : "days"}.
          </p>
          <button
            type="button"
            data-testid="drill-next"
            onClick={goToNext}
            className="rounded-lg bg-arcade-accent px-4 py-2 font-bold text-white transition hover:brightness-110"
          >
            Next
          </button>
        </section>
      )}

      {phase === "done" && (
        <section
          data-testid="drill-done"
          className="flex flex-col gap-4 rounded-2xl border-2 border-arcade-accent/50 bg-arcade-surface p-6 text-center"
        >
          <p className="text-2xl font-bold text-arcade-good">All done</p>
          <p data-testid="drill-done-summary" className="text-arcade-muted">
            {summary.reviewed} reviewed &middot; {summary.correct} correct
          </p>
        </section>
      )}

      {phase === "empty" && (
        <section
          data-testid="drill-empty"
          className="flex flex-col gap-4 rounded-2xl border-2 border-arcade-accent/25 bg-arcade-surface p-6 text-center"
        >
          <p className="text-2xl font-bold text-arcade-ink">All caught up</p>
          <p className="text-arcade-muted">
            No drills are due right now. Come back later.
          </p>
        </section>
      )}

      {phase === "error" && (
        <section
          data-testid="drill-error"
          className="flex flex-col gap-4 rounded-2xl border-2 border-arcade-bad/50 bg-arcade-surface p-6 text-center"
        >
          <p className="text-xl font-semibold text-arcade-bad">Drill error</p>
          <p className="text-arcade-muted">{error}</p>
        </section>
      )}
    </div>
  );
}