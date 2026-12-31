import { useEffect, useState } from "react";
import {
  getAccuracyByInputStyle,
  getLifetimeStats,
  getSlotAccuracy,
} from "../db/repository";
import type { LifetimeStats, SlotAccuracy } from "../types/game";

export interface StatsDashboardProps {
  onBack: () => void;
}

const SLOT_LABELS: Record<keyof SlotAccuracy, string> = {
  front: "Front of list",
  middle: "Middle of list",
  tail: "End of list",
};

const INPUT_STYLE_LABELS: Record<string, string> = {
  prefix: "Fast prefix",
  full_type: "Full typing",
  tap_grid: "Tap grid",
  voice: "Voice",
};

function percentOf(correct: number, total: number): string | null {
  if (total <= 0) return null;
  return `${Math.round((correct / total) * 100)}%`;
}

export function StatsDashboard({ onBack }: StatsDashboardProps) {
  const [slotAccuracy, setSlotAccuracy] = useState<SlotAccuracy | null>(null);
  const [byStyle, setByStyle] = useState<Record<
    string,
    { correct: number; total: number }
  > | null>(null);
  const [lifetime, setLifetime] = useState<LifetimeStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getSlotAccuracy(),
      getAccuracyByInputStyle(),
      getLifetimeStats(),
    ])
      .then(([slots, styles, stats]) => {
        if (cancelled) return;
        setSlotAccuracy(slots);
        setByStyle(styles);
        setLifetime(stats);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      data-testid="stats-dashboard"
      className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-arcade-ink">Your stats</h2>
        <button
          type="button"
          data-testid="stats-back"
          onClick={onBack}
          className="rounded-lg border border-arcade-muted/40 px-4 py-2 text-arcade-ink hover:border-arcade-accent"
        >
          Back
        </button>
      </div>

      {failed && (
        <p data-testid="stats-error" className="text-arcade-bad">
          Could not load stats. Try again after the next round.
        </p>
      )}

      {!failed && (!slotAccuracy || !byStyle || !lifetime) && (
        <p data-testid="stats-loading" className="text-arcade-muted">
          Loading…
        </p>
      )}

      {!failed && slotAccuracy && byStyle && lifetime && (
        <>
          <section data-testid="stats-heatmap" className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-arcade-ink">
              Accuracy by position
            </h3>
            {(Object.keys(SLOT_LABELS) as (keyof SlotAccuracy)[]).map(
              (slot) => {
                const { correct, total } = slotAccuracy[slot];
                const percent = percentOf(correct, total);
                return (
                  <div
                    key={slot}
                    data-testid={`heatmap-${slot}`}
                    data-correct={correct}
                    data-total={total}
                    data-percent={percent ?? ""}
                    className="flex items-center justify-between rounded-lg border border-arcade-muted/30 bg-arcade-surface px-4 py-3"
                  >
                    <span className="text-arcade-ink">{SLOT_LABELS[slot]}</span>
                    <span className="font-mono text-arcade-accent">
                      {percent ?? "no data yet"}
                    </span>
                  </div>
                );
              },
            )}
          </section>

          <section
            data-testid="stats-input-styles"
            className="flex flex-col gap-3"
          >
            <h3 className="text-lg font-semibold text-arcade-ink">
              Accuracy by input style
            </h3>
            {Object.keys(byStyle).length === 0 && (
              <p data-testid="stats-no-styles" className="text-arcade-muted">
                Play a round with each input style to see a comparison.
              </p>
            )}
            {Object.entries(byStyle).map(([style, { correct, total }]) => (
              <div
                key={style}
                data-testid={`stats-style-${style}`}
                data-correct={correct}
                data-total={total}
                className="flex items-center justify-between rounded-lg border border-arcade-muted/30 bg-arcade-surface px-4 py-3"
              >
                <span className="text-arcade-ink">
                  {INPUT_STYLE_LABELS[style] ?? style}
                </span>
                <span className="font-mono text-arcade-accent">
                  {percentOf(correct, total) ?? "no data yet"}
                </span>
              </div>
            ))}
          </section>

          <section
            data-testid="stats-lifetime"
            className="grid grid-cols-2 gap-3"
          >
            <div className="rounded-lg border border-arcade-muted/30 bg-arcade-surface px-4 py-3">
              <p className="text-xs uppercase tracking-widest text-arcade-muted">
                Rounds played
              </p>
              <p
                data-testid="stat-rounds"
                className="font-mono text-2xl text-arcade-ink"
              >
                {lifetime.totalRounds}
              </p>
            </div>
            <div className="rounded-lg border border-arcade-muted/30 bg-arcade-surface px-4 py-3">
              <p className="text-xs uppercase tracking-widest text-arcade-muted">
                Clean sweeps
              </p>
              <p
                data-testid="stat-sweeps"
                className="font-mono text-2xl text-arcade-ink"
              >
                {lifetime.cleanSweeps}
              </p>
            </div>
            <div className="rounded-lg border border-arcade-muted/30 bg-arcade-surface px-4 py-3">
              <p className="text-xs uppercase tracking-widest text-arcade-muted">
                Overall accuracy
              </p>
              <p
                data-testid="stat-accuracy"
                className="font-mono text-2xl text-arcade-ink"
              >
                {percentOf(
                  Math.round(lifetime.accuracy * 100),
                  100,
                ) ?? "no data yet"}
              </p>
            </div>
            <div className="rounded-lg border border-arcade-muted/30 bg-arcade-surface px-4 py-3">
              <p className="text-xs uppercase tracking-widest text-arcade-muted">
                Highest ladder level
              </p>
              <p
                data-testid="stat-level"
                className="font-mono text-2xl text-arcade-ink"
              >
                {lifetime.highestLevel}
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}