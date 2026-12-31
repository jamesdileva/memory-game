import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudyReveal } from "../StudyReveal";

function flushTimers(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("StudyReveal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs study -> look-away -> cue -> complete and clears words from the DOM", () => {
    const onComplete = vi.fn();
    render(
      <StudyReveal
        words={["penguin", "burrito", "piano"]}
        studySecondsPerWord={2}
        lookAwaySeconds={4}
        sayAloudPrompt
        onComplete={onComplete}
      />,
    );

    const reveal = screen.getByTestId("study-reveal");
    expect(reveal).toHaveAttribute("data-phase", "study");
    expect(screen.getByTestId("study-word-0")).toHaveTextContent("penguin");
    expect(screen.getByTestId("study-word-1")).toHaveTextContent("burrito");
    expect(screen.getByTestId("study-word-2")).toHaveTextContent("piano");

    flushTimers(5999);
    expect(screen.getByTestId("study-reveal")).toHaveAttribute(
      "data-phase",
      "study",
    );

    flushTimers(1);
    expect(screen.getByTestId("study-reveal")).toHaveAttribute(
      "data-phase",
      "lookAway",
    );
    expect(screen.queryByTestId("study-words")).not.toBeInTheDocument();
    expect(screen.queryByText("penguin")).not.toBeInTheDocument();

    flushTimers(2000);
    expect(screen.getByTestId("study-reveal")).toHaveAttribute(
      "data-phase",
      "cue",
    );
    expect(screen.getByTestId("say-aloud-cue")).toBeInTheDocument();

    flushTimers(2000);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("does not show the cue when sayAloudPrompt is false", () => {
    const onComplete = vi.fn();
    render(
      <StudyReveal
        words={["drum"]}
        studySecondsPerWord={1}
        lookAwaySeconds={5}
        sayAloudPrompt={false}
        onComplete={onComplete}
      />,
    );

    flushTimers(1000);
    expect(screen.getByTestId("study-reveal")).toHaveAttribute(
      "data-phase",
      "lookAway",
    );
    flushTimers(3000);
    expect(screen.queryByTestId("say-aloud-cue")).not.toBeInTheDocument();
    flushTimers(2000);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("groups words into pairs when pairGrouping is enabled", () => {
    render(
      <StudyReveal
        words={["penguin", "burrito", "piano"]}
        studySecondsPerWord={2}
        lookAwaySeconds={4}
        sayAloudPrompt={false}
        pairGrouping
        onComplete={vi.fn()}
      />,
    );

    expect(screen.getByTestId("pair-group-0")).toHaveTextContent("penguin");
    expect(screen.getByTestId("pair-group-0")).toHaveTextContent("burrito");
    expect(screen.getByTestId("pair-group-1")).toHaveTextContent("piano");
    expect(screen.getByTestId("study-word-0")).toHaveTextContent("penguin");
    expect(screen.getByTestId("study-word-2")).toHaveTextContent("piano");
  });

  it("cleans up timers on unmount", () => {
    const onComplete = vi.fn();
    const { unmount } = render(
      <StudyReveal
        words={["drum"]}
        studySecondsPerWord={1}
        lookAwaySeconds={2}
        sayAloudPrompt
        onComplete={onComplete}
      />,
    );
    unmount();
    flushTimers(10_000);
    expect(onComplete).not.toHaveBeenCalled();
  });
});