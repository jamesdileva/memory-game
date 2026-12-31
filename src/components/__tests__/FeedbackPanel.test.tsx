import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SlotResult } from "../../types/game";
import { FeedbackPanel, type RoundFeedback } from "../FeedbackPanel";

const mixedResults: SlotResult[] = [
  {
    slotIndex: 0,
    target: "penguin",
    recalled: "penguin",
    correct: true,
    errorType: "none",
  },
  {
    slotIndex: 1,
    target: "burrito",
    recalled: null,
    correct: false,
    errorType: "dropped",
  },
  {
    slotIndex: 2,
    target: "piano",
    recalled: "penguin",
    correct: false,
    errorType: "carryover",
  },
];

function makeFeedback(overrides: Partial<RoundFeedback> = {}): RoundFeedback {
  return {
    results: mixedResults,
    wordCount: 3,
    correctCount: 1,
    score: 10,
    isCleanSweep: false,
    ladderNote: null,
    fatigue: false,
    roundNumber: 5,
    ...overrides,
  };
}

describe("FeedbackPanel", () => {
  it("shows score, per-slot results, and error labels", () => {
    render(
      <FeedbackPanel
        feedback={makeFeedback()}
        onNext={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    expect(screen.getByTestId("feedback-score")).toHaveTextContent("+10 pts");
    expect(screen.getByTestId("feedback-correct")).toHaveTextContent(
      "1 / 3 correct",
    );
    expect(screen.getByTestId("feedback-slot-0")).toHaveAttribute(
      "data-correct",
      "true",
    );
    expect(screen.getByTestId("feedback-slot-1")).toHaveAttribute(
      "data-correct",
      "false",
    );
    expect(screen.getByTestId("feedback-slot-1")).toHaveTextContent("—");
    expect(screen.getByTestId("feedback-slot-2")).toHaveTextContent(
      'got "penguin"',
    );
    expect(screen.getByTestId("feedback-slot-2")).toHaveTextContent(
      "from last round",
    );
    expect(screen.queryByTestId("clean-sweep-banner")).not.toBeInTheDocument();
  });

  it("shows coaching hints for middle and tail drops", () => {
    render(
      <FeedbackPanel
        feedback={makeFeedback()}
        onNext={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    const hints = screen.getByTestId("coaching-hints");
    expect(hints).toHaveTextContent(/middle words are fading/i);
    expect(hints).toHaveTextContent(/tail-end drop-out/i);
    expect(hints).toHaveTextContent(/leaked in from the previous round/i);
  });

  it("shows the clean sweep banner and hides hints on a perfect round", () => {
    const perfect: SlotResult[] = mixedResults.map((r) => ({
      ...r,
      recalled: r.target,
      correct: true,
      errorType: "none",
    }));
    render(
      <FeedbackPanel
        feedback={makeFeedback({
          results: perfect,
          correctCount: 3,
          score: 80,
          isCleanSweep: true,
        })}
        onNext={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    expect(screen.getByTestId("clean-sweep-banner")).toBeInTheDocument();
    expect(screen.queryByTestId("coaching-hints")).not.toBeInTheDocument();
  });

  it("shows ladder and fatigue notes when provided", () => {
    render(
      <FeedbackPanel
        feedback={makeFeedback({
          ladderNote: "Level up! 4 words next.",
          fatigue: true,
        })}
        onNext={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    expect(screen.getByTestId("ladder-note")).toHaveTextContent(
      "Level up! 4 words next.",
    );
    expect(screen.getByTestId("fatigue-note")).toBeInTheDocument();
  });

  it("advances to the next round on Enter", () => {
    const onNext = vi.fn();
    render(
      <FeedbackPanel
        feedback={makeFeedback()}
        onNext={onNext}
        onExit={vi.fn()}
      />,
    );

    fireEvent.keyDown(window, { key: "Enter" });
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("calls onExit from the menu button", async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();
    render(
      <FeedbackPanel
        feedback={makeFeedback()}
        onNext={vi.fn()}
        onExit={onExit}
      />,
    );

    await user.click(screen.getByTestId("exit-game"));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});