import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoteHighwayCanvas } from "../NoteHighwayCanvas";

const WORD_MS = 3 * (60000 / 85);
const STUDY_MS = 3 * WORD_MS;
const BRIDGE_MS = 4 * (60000 / 85);
const TOTAL_MS = STUDY_MS + BRIDGE_MS;

interface FakeCtx {
  ctx: AudioContext;
  createOscillator: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}

function makeFakeCtx(): FakeCtx {
  const osc = {
    type: "sine",
    frequency: { setValueAtTime: vi.fn() },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const gain = {
    gain: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  };
  const createOscillator = vi.fn(() => osc);
  const close = vi.fn(async () => undefined);
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator,
    createGain: vi.fn(() => gain),
    close,
  };
  return { ctx: ctx as unknown as AudioContext, createOscillator, close };
}

function stubAudioContext(fake: FakeCtx) {
  vi.stubGlobal(
    "AudioContext",
    vi.fn(function () {
      return fake.ctx;
    }),
  );
}

function flushTimers(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function renderHighway(
  words: string[],
  onComplete = vi.fn(),
  laneCount?: number,
  sayAloudPrompt = true,
) {
  return render(
    <NoteHighwayCanvas
      words={words}
      laneCount={laneCount}
      sayAloudPrompt={sayAloudPrompt}
      onComplete={onComplete}
    />,
  );
}

describe("NoteHighwayCanvas", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stubAudioContext(makeFakeCtx());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows three color-coded lanes with descending words during study", () => {
    renderHighway(["pelican", "accordion", "burrito"]);

    const highway = screen.getByTestId("note-highway");
    expect(highway).toHaveAttribute("data-phase", "highway");
    expect(screen.getByTestId("highway-metronome")).toBeInTheDocument();
    expect(screen.getAllByTestId("highway-strike-line")).toHaveLength(3);

    expect(screen.getByTestId("highway-lane-0")).toBeInTheDocument();
    expect(screen.getByTestId("highway-lane-1")).toBeInTheDocument();
    expect(screen.getByTestId("highway-lane-2")).toBeInTheDocument();
    expect(screen.queryByTestId("highway-lane-3")).not.toBeInTheDocument();

    expect(screen.getByTestId("highway-word-0")).toHaveTextContent("pelican");
    expect(screen.getByTestId("highway-word-1")).toHaveTextContent(
      "accordion",
    );
    expect(screen.getByTestId("highway-word-2")).toHaveTextContent("burrito");
    expect(screen.getByTestId("highway-word-0")).toHaveAttribute(
      "data-struck",
      "false",
    );
  });

  it("marks a word struck and chimes when its strike time arrives", () => {
    const fake = makeFakeCtx();
    stubAudioContext(fake);
    renderHighway(["pelican", "accordion", "burrito"]);

    flushTimers(Math.ceil(WORD_MS));
    expect(screen.getByTestId("highway-word-0")).toHaveAttribute(
      "data-struck",
      "true",
    );
    expect(screen.getByTestId("highway-word-1")).toHaveAttribute(
      "data-struck",
      "false",
    );
    expect(fake.createOscillator).toHaveBeenCalledTimes(1);
  });

  it("switches to the look-away bridge, removes words from the DOM, and completes", () => {
    const onComplete = vi.fn();
    renderHighway(["pelican", "accordion", "burrito"], onComplete);

    flushTimers(Math.ceil(STUDY_MS));
    expect(screen.getByTestId("note-highway")).toHaveAttribute(
      "data-phase",
      "bridge",
    );
    expect(screen.getByTestId("highway-cue")).toHaveTextContent(
      "Close eyes — say them out loud!",
    );
    expect(screen.queryByTestId("highway-word-0")).not.toBeInTheDocument();
    expect(screen.queryByText("pelican")).not.toBeInTheDocument();
    expect(screen.queryByText("burrito")).not.toBeInTheDocument();

    flushTimers(Math.ceil(BRIDGE_MS));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("note-highway")).toHaveAttribute(
      "data-phase",
      "bridge",
    );
  });

  it("uses four lanes and cycles words when more than three are shown", () => {
    renderHighway(["pelican", "accordion", "burrito", "piano", "violin"]);

    expect(screen.getByTestId("highway-lane-0")).toBeInTheDocument();
    expect(screen.getByTestId("highway-lane-3")).toBeInTheDocument();
    expect(screen.queryByTestId("highway-lane-4")).not.toBeInTheDocument();

    const lane0 = screen.getByTestId("highway-lane-0");
    expect(lane0).toHaveTextContent("pelican");
    expect(lane0).toHaveTextContent("violin");
    expect(lane0.querySelector('[data-testid="highway-word-4"]')).not.toBeNull();
    expect(
      screen
        .getByTestId("highway-lane-3")
        .querySelector('[data-testid="highway-word-3"]'),
    ).not.toBeNull();
  });

  it("honors an explicit lane count", () => {
    renderHighway(["pelican", "accordion", "burrito"], vi.fn(), 5);
    expect(screen.getByTestId("highway-lane-4")).toBeInTheDocument();
  });

  it("shows the picture cue when sayAloudPrompt is false", () => {
    renderHighway(["pelican", "accordion", "burrito"], vi.fn(), undefined, false);
    flushTimers(Math.ceil(STUDY_MS));
    expect(screen.getByTestId("highway-cue")).toHaveTextContent(
      "Close eyes — picture the scene!",
    );
  });

  it("replays the chime on R outside text fields but not inside inputs", () => {
    const fake = makeFakeCtx();
    stubAudioContext(fake);
    renderHighway(["pelican", "accordion", "burrito"]);

    fireEvent.keyDown(window, { key: "r" });
    expect(fake.createOscillator).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "R" });
    expect(fake.createOscillator).toHaveBeenCalledTimes(2);

    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "r" });
    expect(fake.createOscillator).toHaveBeenCalledTimes(2);
  });

  it("closes the audio context and stops timers on unmount", () => {
    const fake = makeFakeCtx();
    stubAudioContext(fake);
    const onComplete = vi.fn();
    const { unmount } = renderHighway(
      ["pelican", "accordion", "burrito"],
      onComplete,
    );

    unmount();
    expect(fake.close).toHaveBeenCalledTimes(1);

    flushTimers(Math.ceil(TOTAL_MS) + 1000);
    expect(onComplete).not.toHaveBeenCalled();
  });
});