import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSession,
  endSession,
  getLadderState,
  insertRound,
  saveLadderState,
} from "../../db/repository";
import { GameScreen } from "../GameScreen";
import { bank, settings } from "./fixtures";

vi.mock("../../db/repository", () => ({
  createSession: vi.fn(async () => 7),
  endSession: vi.fn(async () => undefined),
  getCarryoverWords: vi.fn(async () => [] as string[]),
  getExcludedWords: vi.fn(async () => [] as string[]),
  getLadderState: vi.fn(async () => ({
    currentLevel: 3,
    streakAtLevel: 0,
    secondChanceActive: false,
    highestLevel: 3,
  })),
  getRecentRoundAccuracies: vi.fn(async () => [] as number[]),
  insertRound: vi.fn(async () => 11),
  saveLadderState: vi.fn(async () => undefined),
}));

async function flush() {
  await act(async () => {});
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function readStudyWords(count: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    (screen.getByTestId(`study-word-${i}`).textContent ?? "").trim(),
  );
}

function submitAllTargets(targets: string[]) {
  const input = screen.getByTestId("recall-text-input");
  fireEvent.change(input, { target: { value: targets.join(" ") } });
  fireEvent.keyDown(input, { key: "Enter" });
}

describe("GameScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("plays a full sprint round end to end", async () => {
    const onExit = vi.fn();
    render(
      <GameScreen
        mode="sprint_3"
        wordCount={3}
        inputStyle="prefix"
        settings={settings}
        bank={bank}
        onExit={onExit}
      />,
    );
    await flush();

    expect(createSession).toHaveBeenCalledWith("sprint_3", "prefix");
    expect(screen.getByTestId("study-reveal")).toHaveAttribute(
      "data-phase",
      "study",
    );
    expect(screen.getByTestId("hud-round")).toHaveTextContent("Round 1");

    const targets = readStudyWords(3);
    expect(new Set(targets).size).toBe(3);

    // study 3s + look-away 1s -> recall phase
    advance(4000);
    expect(screen.getByTestId("recall-text")).toBeInTheDocument();

    submitAllTargets(targets);
    await flush();

    expect(screen.getByTestId("feedback-panel")).toBeInTheDocument();
    expect(screen.getByTestId("feedback-correct")).toHaveTextContent(
      "3 / 3 correct",
    );
    expect(screen.getByTestId("clean-sweep-banner")).toBeInTheDocument();
    expect(screen.getByTestId("feedback-score")).toHaveTextContent("+80 pts");
    expect(insertRound).toHaveBeenCalledTimes(1);
    expect(insertRound).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 7,
        mode: "sprint_3",
        wordCount: 3,
        correctCount: 3,
        isCleanSweep: true,
        score: 80,
      }),
    );

    fireEvent.click(screen.getByTestId("hud-exit"));
    await flush();
    expect(endSession).toHaveBeenCalledWith(7, 1, 1);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("wires the streak ladder in ladder mode", async () => {
    render(
      <GameScreen
        mode="ladder"
        wordCount={5}
        inputStyle="prefix"
        settings={settings}
        bank={bank}
        onExit={vi.fn()}
      />,
    );
    await flush();

    expect(getLadderState).toHaveBeenCalled();
    // ladder starts at level 3 regardless of the configured word count
    const targets = readStudyWords(3);
    expect(targets).toHaveLength(3);

    advance(4000);
    submitAllTargets(targets);
    await flush();

    expect(saveLadderState).toHaveBeenCalledWith(
      expect.objectContaining({ currentLevel: 3, streakAtLevel: 1 }),
    );
    expect(screen.getByTestId("ladder-note")).toHaveTextContent(
      "Clean sweep! 1/3",
    );

    fireEvent.click(screen.getByTestId("next-round"));
    await flush();
    expect(screen.getByTestId("study-reveal")).toBeInTheDocument();
    expect(readStudyWords(3)).toHaveLength(3);
  });

  it("plays a full Note Highway round with the rhythm timing bonus", async () => {
    render(
      <GameScreen
        mode="highway"
        wordCount={3}
        inputStyle="prefix"
        settings={settings}
        bank={bank}
        onExit={vi.fn()}
      />,
    );
    await flush();

    expect(createSession).toHaveBeenCalledWith("highway", "prefix");
    expect(screen.getByTestId("note-highway")).toHaveAttribute(
      "data-phase",
      "highway",
    );
    expect(screen.getByTestId("hud-round")).toHaveTextContent("Note Highway");

    const targets = [0, 1, 2].map((i) =>
      (screen.getByTestId(`highway-word-${i}`).textContent ?? "").trim(),
    );
    expect(new Set(targets).size).toBe(3);

    // 3 words x 3 beats + 4-beat bridge at 85 BPM -> recall phase
    const wordMs = 3 * (60000 / 85);
    advance(Math.ceil(3 * wordMs + 4 * (wordMs / 3)) + 10);
    expect(screen.getByTestId("recall-text")).toBeInTheDocument();

    submitAllTargets(targets);
    await flush();

    expect(screen.getByTestId("feedback-panel")).toBeInTheDocument();
    expect(screen.getByTestId("feedback-score")).toHaveTextContent("+110 pts");
    expect(insertRound).toHaveBeenCalledTimes(1);
    expect(insertRound).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 7,
        mode: "highway",
        wordCount: 3,
        correctCount: 3,
        isCleanSweep: true,
        score: 110,
      }),
    );
  });

  it("shows an error state when the session cannot be created", async () => {
    const onExit = vi.fn();
    vi.mocked(createSession).mockRejectedValueOnce(new Error("db offline"));
    render(
      <GameScreen
        mode="sprint_4"
        wordCount={4}
        inputStyle="prefix"
        settings={settings}
        bank={bank}
        onExit={onExit}
      />,
    );
    await flush();

    expect(screen.getByTestId("game-error")).toBeInTheDocument();
    expect(screen.getByTestId("game-error-message")).toHaveTextContent(
      "db offline",
    );

    fireEvent.click(screen.getByTestId("game-error-exit"));
    await flush();
    expect(endSession).not.toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});