import { describe, expect, it, vi } from "vitest";
import {
  BEATS_PER_WORD,
  beatMs,
  buildTimeline,
  clampBpm,
  computeTimingBonus,
  createAudioContext,
  DEFAULT_BPM,
  laneForIndex,
  LOOK_AWAY_BEATS,
  MAX_BPM,
  MAX_TIMING_BONUS_BEATS,
  MIN_BPM,
  PAR_RECALL_MS_PER_WORD,
  playStrikeChime,
  strikeFrequencyHz,
  TIMING_BONUS_PER_BEAT,
  wordDurationMs,
} from "../rhythmAudio";

interface FakeOscillator {
  type: string;
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface FakeAudioContext {
  currentTime: number;
  destination: object;
  createOscillator: ReturnType<typeof vi.fn>;
  createGain: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}

function makeFakeAudioContext(): {
  ctx: AudioContext;
  osc: FakeOscillator;
  gainNode: {
    gain: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
  };
} {
  const osc: FakeOscillator = {
    type: "sine",
    frequency: { setValueAtTime: vi.fn() },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const gainNode = {
    gain: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  };
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator: vi.fn(() => osc),
    createGain: vi.fn(() => gainNode),
    close: vi.fn(async () => undefined),
  } satisfies FakeAudioContext;
  return { ctx: ctx as unknown as AudioContext, osc, gainNode };
}

describe("clampBpm", () => {
  it("clamps to the 70-110 range and rounds", () => {
    expect(clampBpm(85)).toBe(85);
    expect(clampBpm(50)).toBe(MIN_BPM);
    expect(clampBpm(200)).toBe(MAX_BPM);
    expect(clampBpm(84.6)).toBe(85);
  });

  it("falls back to the default for non-finite values", () => {
    expect(clampBpm(Number.NaN)).toBe(DEFAULT_BPM);
    expect(clampBpm(Number.POSITIVE_INFINITY)).toBe(DEFAULT_BPM);
  });
});

describe("beat and word durations", () => {
  it("computes one beat from BPM", () => {
    expect(beatMs(85)).toBeCloseTo(60000 / 85, 6);
    expect(beatMs(70)).toBeCloseTo(60000 / 70, 6);
  });

  it("clamps sub-minimum tempos", () => {
    expect(beatMs(60)).toBeCloseTo(60000 / MIN_BPM, 6);
  });

  it("gives each word three beats", () => {
    expect(wordDurationMs(85)).toBeCloseTo(3 * beatMs(85), 6);
    expect(BEATS_PER_WORD).toBe(3);
  });
});

describe("buildTimeline", () => {
  it("lays out study, strike, and bridge phases at the default tempo", () => {
    const timeline = buildTimeline(3);
    const word = wordDurationMs(DEFAULT_BPM);
    expect(timeline.bpm).toBe(DEFAULT_BPM);
    expect(timeline.studyMs).toBeCloseTo(3 * word, 6);
    expect(timeline.bridgeMs).toBeCloseTo(LOOK_AWAY_BEATS * beatMs(DEFAULT_BPM), 6);
    expect(timeline.totalMs).toBeCloseTo(timeline.studyMs + timeline.bridgeMs, 6);
    expect(timeline.strikeTimesMs).toEqual([word, 2 * word, 3 * word]);
    expect(timeline.laneCount).toBe(3);
  });

  it("clamps an out-of-range tempo", () => {
    expect(buildTimeline(4, 200).bpm).toBe(MAX_BPM);
    expect(buildTimeline(4, 10).bpm).toBe(MIN_BPM);
    expect(buildTimeline(4, 200).beatMs).toBeCloseTo(beatMs(MAX_BPM), 6);
  });

  it("honors the lane count", () => {
    expect(buildTimeline(5, DEFAULT_BPM, 4).laneCount).toBe(4);
    expect(buildTimeline(1, DEFAULT_BPM).strikeTimesMs).toHaveLength(1);
  });
});

describe("laneForIndex", () => {
  it("cycles words across lanes", () => {
    expect(laneForIndex(0, 3)).toBe(0);
    expect(laneForIndex(1, 3)).toBe(1);
    expect(laneForIndex(2, 3)).toBe(2);
    expect(laneForIndex(3, 3)).toBe(0);
    expect(laneForIndex(4, 4)).toBe(0);
  });

  it("normalizes negative indexes and guards lane count", () => {
    expect(laneForIndex(-1, 3)).toBe(2);
    expect(laneForIndex(5, 0)).toBe(0);
  });
});

describe("strikeFrequencyHz", () => {
  it("maps lanes to pentatonic notes and wraps", () => {
    expect(strikeFrequencyHz(0)).toBeCloseTo(523.25, 2);
    expect(strikeFrequencyHz(1)).toBeCloseTo(587.33, 2);
    expect(strikeFrequencyHz(2)).toBeCloseTo(659.25, 2);
    expect(strikeFrequencyHz(3)).toBeCloseTo(783.99, 2);
    expect(strikeFrequencyHz(4)).toBeCloseTo(523.25, 2);
  });
});

describe("createAudioContext", () => {
  it("returns null when Web Audio is unavailable", () => {
    expect(window.AudioContext).toBeUndefined();
    expect(createAudioContext()).toBeNull();
  });

  it("constructs a context when available", () => {
    const fake = makeFakeAudioContext();
    vi.stubGlobal("AudioContext", vi.fn(function () {
      return fake.ctx;
    }));
    try {
      expect(createAudioContext()).toBe(fake.ctx);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("playStrikeChime", () => {
  it("plays a triangle-wave chime envelope on the audio graph", () => {
    const { ctx, osc, gainNode } = makeFakeAudioContext();
    playStrikeChime(ctx);
    expect(ctx.createOscillator).toHaveBeenCalledTimes(1);
    expect(ctx.createGain).toHaveBeenCalledTimes(1);
    expect(osc.type).toBe("triangle");
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(523.25, 0);
    expect(gainNode.gain.setValueAtTime).toHaveBeenCalledWith(0.0001, 0);
    expect(gainNode.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(
      0.22,
      0.012,
    );
    expect(gainNode.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(
      0.0001,
      0.35,
    );
    expect(osc.connect).toHaveBeenCalledWith(gainNode);
    expect(gainNode.connect).toHaveBeenCalledWith(ctx.destination);
    expect(osc.start).toHaveBeenCalledWith(0);
    expect((osc.stop.mock.calls[0] as [number])[0]).toBeCloseTo(0.4, 6);
  });

  it("honors an explicit start time and frequency", () => {
    const { ctx, osc, gainNode } = makeFakeAudioContext();
    playStrikeChime(ctx, 1.5, 659.25);
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(659.25, 1.5);
    expect(gainNode.gain.setValueAtTime).toHaveBeenCalledWith(0.0001, 1.5);
    expect(osc.start).toHaveBeenCalledWith(1.5);
  });
});

describe("computeTimingBonus", () => {
  it("returns 0 for missing or slower-than-par recall", () => {
    expect(computeTimingBonus(null, 3)).toBe(0);
    expect(computeTimingBonus(Number.NaN, 3)).toBe(0);
    expect(computeTimingBonus(3 * PAR_RECALL_MS_PER_WORD, 3)).toBe(0);
    expect(computeTimingBonus(3 * PAR_RECALL_MS_PER_WORD + 1000, 3)).toBe(0);
  });

  it("awards five points per beat saved against par", () => {
    // par for 3 words is 4500ms; instant recall saves floor(4500/705.88) = 6 beats
    expect(computeTimingBonus(0, 3)).toBe(6 * TIMING_BONUS_PER_BEAT);
    expect(computeTimingBonus(100, 3)).toBe(6 * TIMING_BONUS_PER_BEAT);
  });

  it("caps the bonus at eight saved beats", () => {
    expect(computeTimingBonus(0, 10)).toBe(
      MAX_TIMING_BONUS_BEATS * TIMING_BONUS_PER_BEAT,
    );
    expect(computeTimingBonus(0, 5)).toBe(
      MAX_TIMING_BONUS_BEATS * TIMING_BONUS_PER_BEAT,
    );
  });
});