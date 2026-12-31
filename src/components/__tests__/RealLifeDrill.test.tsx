import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  createSession,
  endSession,
  listDueReviewItems,
  recordReview,
} from "../../db/repository";
import { RealLifeDrill } from "../RealLifeDrill";
import { settings } from "./fixtures";

const { starterItem } = vi.hoisted(() => ({
  starterItem: {
    id: 1,
    drill: "errands" as const,
    prompt: "Thursday shopping list",
    answer: "milk, eggs, bread",
    intervalDays: 0,
    dueAt: "2026-01-01T00:00:00.000Z",
    lapses: 0,
  },
}));

vi.mock("../../db/repository", () => ({
  createSession: vi.fn(async () => 9),
  endSession: vi.fn(async () => undefined),
  listDueReviewItems: vi.fn(async () => [starterItem]),
  recordReview: vi.fn(async () => starterItem),
}));

const STUDY_MS = 3000;
const DISTRACTOR_MS = 20000;

const flush = () => act(async () => {});

function phase(): string {
  return screen.getByTestId("real-life-drill").getAttribute("data-phase") ?? "";
}

async function reachRecall() {
  await act(async () => {});
  expect(phase()).toBe("study");
  act(() => vi.advanceTimersByTime(STUDY_MS));
  expect(phase()).toBe("distractor");
  fireEvent.change(screen.getByTestId("drill-distractor-input"), {
    target: { value: "56" },
  });
  fireEvent.click(screen.getByTestId("drill-distractor-submit"));
  await flush();
  expect(phase()).toBe("recall");
}

async function submitRecall(value: string) {
  const input = screen.getByTestId("drill-recall-input");
  await act(async () => {
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: "Enter" });
    await flush();
  });
}

describe("RealLifeDrill", () => {
  const onExit = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    onExit.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs a full correct drill and closes the session", async () => {
    render(
      <RealLifeDrill settings={settings} inputStyle="prefix" onExit={onExit} />,
    );
    await flush();

    expect(createSession).toHaveBeenCalledWith("warmup", "prefix");
    expect(listDueReviewItems).toHaveBeenCalled();
    expect(phase()).toBe("study");
    expect(screen.getByTestId("drill-study-prompt").textContent).toBe(
      starterItem.prompt,
    );
    expect(screen.getByTestId("drill-study-answer").textContent).toBe(
      starterItem.answer,
    );

    await reachRecall();

    expect(screen.getByTestId("drill-recall-prompt").textContent).toBe(
      starterItem.prompt,
    );
    expect(
      screen.queryByTestId("drill-study-answer"),
    ).toBeNull();

    await submitRecall("bread, milk, eggs");

    expect(recordReview).toHaveBeenCalledWith(1, true);
    expect(phase()).toBe("result");
    expect(
      screen.getByTestId("drill-result").getAttribute("data-correct"),
    ).toBe("true");
    expect(screen.getByTestId("drill-result-expected").textContent).toBe(
      starterItem.answer,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("drill-next"));
      await flush();
    });
    expect(phase()).toBe("done");

    await act(async () => {
      fireEvent.click(screen.getByTestId("drill-exit"));
      await flush();
    });
    expect(endSession).toHaveBeenCalledWith(9, 1, 1);
    expect(onExit).toHaveBeenCalled();
  });

  it("records a miss, resets the interval, and exits with zero clean sweeps", async () => {
    vi.mocked(recordReview).mockResolvedValueOnce({
      ...starterItem,
      intervalDays: 1,
      lapses: 1,
    });
    render(
      <RealLifeDrill settings={settings} inputStyle="prefix" onExit={onExit} />,
    );
    await flush();
    await reachRecall();

    await submitRecall("milk and eggs");

    expect(recordReview).toHaveBeenCalledWith(1, false);
    expect(phase()).toBe("result");
    expect(
      screen.getByTestId("drill-result").getAttribute("data-correct"),
    ).toBe("false");
    expect(screen.getByTestId("drill-result-next").textContent).toContain(
      "1 day",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("drill-next"));
      await flush();
    });
    expect(phase()).toBe("done");

    await act(async () => {
      fireEvent.click(screen.getByTestId("drill-exit"));
      await flush();
    });
    expect(endSession).toHaveBeenCalledWith(9, 1, 0);
  });

  it("auto-advances from the distractor after 20 seconds", async () => {
    render(
      <RealLifeDrill settings={settings} inputStyle="prefix" onExit={onExit} />,
    );
    await flush();
    act(() => vi.advanceTimersByTime(STUDY_MS));
    expect(phase()).toBe("distractor");
    act(() => vi.advanceTimersByTime(DISTRACTOR_MS));
    await flush();
    expect(phase()).toBe("recall");
  });

  it("keeps the distractor phase when the answer is wrong", async () => {
    render(
      <RealLifeDrill settings={settings} inputStyle="prefix" onExit={onExit} />,
    );
    await flush();
    act(() => vi.advanceTimersByTime(STUDY_MS));
    await act(async () => {
      fireEvent.change(screen.getByTestId("drill-distractor-input"), {
        target: { value: "55" },
      });
      fireEvent.click(screen.getByTestId("drill-distractor-submit"));
      await flush();
    });
    expect(phase()).toBe("distractor");
  });

  it("shows the empty state and exits with no reviews when nothing is due", async () => {
    vi.mocked(listDueReviewItems).mockResolvedValueOnce([]);
    render(
      <RealLifeDrill settings={settings} inputStyle="prefix" onExit={onExit} />,
    );
    await flush();
    expect(phase()).toBe("empty");
    expect(screen.getByTestId("drill-empty")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByTestId("drill-exit"));
      await flush();
    });
    expect(endSession).toHaveBeenCalledWith(9, 0, 0);
    expect(onExit).toHaveBeenCalled();
  });
});