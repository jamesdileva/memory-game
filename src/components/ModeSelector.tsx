import { useState } from "react";
import type { AppSettings, InputStyle, Mode } from "../types/game";

export interface GameConfig {
  mode: Mode;
  wordCount: number;
  inputStyle: InputStyle;
}

export interface ModeSelectorProps {
  settings: AppSettings;
  onStart: (config: GameConfig) => void;
  onShowStats?: () => void;
}

interface ModeOption {
  mode: Mode;
  label: string;
  description: string;
  wordCount: number | null;
  available: boolean;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    mode: "sprint_3",
    label: "3-Word Sprint",
    description: "Warm-up length. One clean sweep per round.",
    wordCount: 3,
    available: true,
  },
  {
    mode: "sprint_4",
    label: "4-Word Sprint",
    description: "The standard training length.",
    wordCount: 4,
    available: true,
  },
  {
    mode: "sprint_5",
    label: "5-Word Sprint",
    description: "Push past the classic 4-item limit.",
    wordCount: 5,
    available: true,
  },
  {
    mode: "ladder",
    label: "Streak Ladder",
    description: "Climb 3 → 8 words. Three clean sweeps per level.",
    wordCount: null,
    available: true,
  },
  {
    mode: "highway",
    label: "Note Highway",
    description: "Rhythm-based recall. Words ride the beat — catch every strike.",
    wordCount: 3,
    available: true,
  },
  {
    mode: "warmup",
    label: "Real-Life Practice",
    description: "Names, errands, instructions. Recall on a spaced schedule.",
    wordCount: null,
    available: true,
  },
];

const INPUT_STYLES: { style: InputStyle; label: string; available: boolean }[] =
  [
    { style: "prefix", label: "Fast prefix", available: true },
    { style: "full_type", label: "Full typing", available: true },
    { style: "tap_grid", label: "Tap grid", available: true },
    { style: "voice", label: "Voice (soon)", available: false },
  ];

export function ModeSelector({ settings, onStart, onShowStats }: ModeSelectorProps) {
  const [mode, setMode] = useState<Mode>("sprint_4");
  const [inputStyle, setInputStyle] = useState<InputStyle>(
    settings.preferredInputStyle === "voice"
      ? "prefix"
      : settings.preferredInputStyle,
  );

  const selected = MODE_OPTIONS.find((o) => o.mode === mode);

  return (
    <div
      data-testid="mode-selector"
      className="mx-auto flex min-h-screen max-w-2xl flex-col gap-8 p-8"
    >
      <header className="text-center">
        <h1 className="text-3xl font-bold text-arcade-ink">
          Working Memory Arcade
        </h1>
        <p className="mt-1 text-arcade-muted">
          Train 3&ndash;5 chunks of focused attention.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm uppercase tracking-widest text-arcade-muted">
          Mode
        </h2>
        <div className="flex flex-col gap-2">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.mode}
              type="button"
              data-testid={`mode-${option.mode}`}
              data-selected={mode === option.mode ? "true" : "false"}
              disabled={!option.available}
              onClick={() => setMode(option.mode)}
              className={`rounded-lg border px-4 py-3 text-left transition disabled:opacity-40 ${
                mode === option.mode
                  ? "border-arcade-accent bg-arcade-accent/15"
                  : "border-arcade-accent/25 bg-arcade-surface hover:border-arcade-accent/60"
              }`}
            >
              <span className="block font-semibold text-arcade-ink">
                {option.label}
              </span>
              <span className="block text-sm text-arcade-muted">
                {option.description}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm uppercase tracking-widest text-arcade-muted">
          Input style
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {INPUT_STYLES.map((option) => (
            <button
              key={option.style}
              type="button"
              data-testid={`input-style-${option.style}`}
              data-selected={inputStyle === option.style ? "true" : "false"}
              disabled={!option.available}
              onClick={() => setInputStyle(option.style)}
              className={`rounded-lg border px-4 py-2 text-sm font-medium transition disabled:opacity-40 ${
                inputStyle === option.style
                  ? "border-arcade-accent bg-arcade-accent/15 text-arcade-ink"
                  : "border-arcade-accent/25 bg-arcade-surface text-arcade-muted hover:border-arcade-accent/60"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <div className="flex gap-3">
        <button
          type="button"
          data-testid="start-game"
          onClick={() =>
            onStart({
              mode,
              wordCount: selected?.wordCount ?? 3,
              inputStyle,
            })
          }
          className="flex-1 rounded-lg bg-arcade-accent px-6 py-4 text-xl font-bold text-white transition hover:brightness-110"
        >
          Start
        </button>
        {onShowStats && (
          <button
            type="button"
            data-testid="show-stats"
            onClick={onShowStats}
            className="rounded-lg border border-arcade-accent/40 px-6 py-4 text-xl font-bold text-arcade-accent transition hover:border-arcade-accent"
          >
            Stats
          </button>
        )}
      </div>
    </div>
  );
}