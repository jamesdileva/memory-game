import { useCallback, useEffect, useState } from "react";
import type { InputStyle, WordEntry } from "../types/game";

export interface RecallInputProps {
  wordCount: number;
  inputStyle: InputStyle;
  gridWords: WordEntry[] | null;
  onSubmit: (entries: (string | null)[]) => void;
}

function padEntries(tokens: string[], wordCount: number): (string | null)[] {
  const out: (string | null)[] = [];
  for (let i = 0; i < wordCount; i++) {
    out.push(tokens[i] ?? null);
  }
  return out;
}

function TextRecall({
  wordCount,
  inputStyle,
  onSubmit,
}: {
  wordCount: number;
  inputStyle: InputStyle;
  onSubmit: (entries: (string | null)[]) => void;
}) {
  const [text, setText] = useState("");
  const tokens = text.split(/\s+/).filter(Boolean);
  const canSubmit = tokens.length > 0;
  const isVoice = inputStyle === "voice";

  const submit = useCallback(() => {
    if (tokens.length === 0) return;
    onSubmit(padEntries(tokens, wordCount));
  }, [tokens, wordCount, onSubmit]);

  return (
    <div
      data-testid="recall-text"
      className="flex min-h-screen flex-col items-center justify-center gap-6 p-8"
    >
      <p className="text-sm uppercase tracking-widest text-arcade-muted">
        {isVoice
          ? "Voice is coming soon — type what you remember"
          : inputStyle === "prefix"
            ? "Fast prefix — type the first 3+ letters of each word, separated by spaces"
            : "Type each word, separated by spaces"}
      </p>
      <input
        data-testid="recall-text-input"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={`${wordCount} words…`}
        aria-label="Recall entries"
        className="w-full max-w-xl rounded-lg border border-arcade-accent/40 bg-arcade-surface px-4 py-3 text-xl text-arcade-ink outline-none focus:border-arcade-accent"
      />
      <div data-testid="recall-token-count" className="text-arcade-muted">
        {tokens.length} / {wordCount} entered
      </div>
      <button
        type="button"
        data-testid="recall-submit"
        onClick={submit}
        disabled={!canSubmit}
        className="rounded-lg bg-arcade-accent px-6 py-3 text-lg font-semibold text-white disabled:opacity-40"
      >
        Submit
      </button>
    </div>
  );
}

function TapGridRecall({
  wordCount,
  gridWords,
  onSubmit,
}: {
  wordCount: number;
  gridWords: WordEntry[];
  onSubmit: (entries: (string | null)[]) => void;
}) {
  const [selected, setSelected] = useState<number[]>([]);

  const toggle = useCallback((index: number) => {
    setSelected((prev) =>
      prev.includes(index)
        ? prev.filter((i) => i !== index)
        : prev.length < wordCount
          ? [...prev, index]
          : prev,
    );
  }, [wordCount]);

  const submit = useCallback(() => {
    if (selected.length === 0) return;
    onSubmit(padEntries(selected.map((i) => gridWords[i].word), wordCount));
  }, [selected, gridWords, wordCount, onSubmit]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key >= "1" && e.key <= "9") {
        const index = Number(e.key) - 1;
        if (index < gridWords.length) {
          e.preventDefault();
          toggle(index);
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setSelected((prev) => prev.slice(0, -1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gridWords.length, toggle, submit]);

  const gridCols =
    gridWords.length <= 9
      ? "grid-cols-3"
      : gridWords.length <= 12
        ? "grid-cols-4"
        : "grid-cols-4";

  return (
    <div
      data-testid="recall-grid"
      className="flex min-h-screen flex-col items-center justify-center gap-6 p-8"
    >
      <p className="text-sm uppercase tracking-widest text-arcade-muted">
        Tap your words in order (or press 1&ndash;9)
      </p>
      <div
        data-testid="grid-tiles"
        className={`grid ${gridCols} w-full max-w-2xl gap-3`}
      >
        {gridWords.map((entry, index) => {
          const order = selected.indexOf(index);
          const isSel = order !== -1;
          return (
            <button
              key={entry.id}
              type="button"
              data-testid={`tile-${index}`}
              data-selected={isSel ? "true" : "false"}
              onClick={() => toggle(index)}
              className={`relative rounded-lg border px-3 py-4 text-lg font-medium transition ${
                isSel
                  ? "border-arcade-accent bg-arcade-accent/20 text-arcade-ink"
                  : "border-arcade-accent/30 bg-arcade-surface text-arcade-muted hover:border-arcade-accent/60"
              }`}
            >
              {entry.word}
              {isSel && (
                <span
                  data-testid={`tile-order-${index}`}
                  className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-arcade-accent text-xs font-bold text-white"
                >
                  {order + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div data-testid="grid-selection" className="text-arcade-muted">
        {selected.length
          ? selected.map((i) => gridWords[i].word).join(" → ")
          : "nothing selected"}{" "}
        ({selected.length} / {wordCount})
      </div>
      <button
        type="button"
        data-testid="recall-submit"
        onClick={submit}
        disabled={selected.length === 0}
        className="rounded-lg bg-arcade-accent px-6 py-3 text-lg font-semibold text-white disabled:opacity-40"
      >
        Submit
      </button>
    </div>
  );
}

export function RecallInput(props: RecallInputProps) {
  const { inputStyle, gridWords } = props;
  if (inputStyle === "tap_grid" && gridWords) {
    return <TapGridRecall {...props} gridWords={gridWords} />;
  }
  return <TextRecall {...props} />;
}