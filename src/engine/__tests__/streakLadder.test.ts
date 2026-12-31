import { describe, expect, it } from "vitest";
import {
  applyRoundResult,
  initialLadderState,
  MAX_LEVEL,
  MIN_LEVEL,
} from "../streakLadder";

describe("streakLadder state machine", () => {
  it("starts at level 3 with zeroed streak and no second chance", () => {
    const s = initialLadderState();
    expect(s).toEqual({
      currentLevel: 3,
      streakAtLevel: 0,
      secondChanceActive: false,
      highestLevel: 3,
    });
  });

  it("levels up after 3 clean sweeps and resets the streak", () => {
    let s = initialLadderState();
    s = applyRoundResult(s, 3, 3).state;
    expect(s.currentLevel).toBe(3);
    expect(s.streakAtLevel).toBe(1);
    s = applyRoundResult(s, 3, 3).state;
    expect(s.currentLevel).toBe(3);
    expect(s.streakAtLevel).toBe(2);
    const outcome = applyRoundResult(s, 4, 4);
    expect(outcome.state.currentLevel).toBe(4);
    expect(outcome.state.streakAtLevel).toBe(0);
    expect(outcome.state.highestLevel).toBe(4);
    expect(outcome.leveledUp).toBe(true);
  });

  it("caps the level at 8", () => {
    let s = { ...initialLadderState(), currentLevel: MAX_LEVEL, highestLevel: MAX_LEVEL };
    for (let i = 0; i < 6; i++) s = applyRoundResult(s, 3, 3).state;
    expect(s.currentLevel).toBe(8);
    expect(s.highestLevel).toBe(8);
  });

  it("grants a second chance on a single-word miss without changing the level", () => {
    const s = initialLadderState();
    const outcome = applyRoundResult(s, 2, 3);
    expect(outcome.secondChanceGranted).toBe(true);
    expect(outcome.state.secondChanceActive).toBe(true);
    expect(outcome.state.currentLevel).toBe(3);
  });

  it("steps down when the retry is also missed", () => {
    let s = initialLadderState();
    s = applyRoundResult(s, 2, 3).state;
    expect(s.secondChanceActive).toBe(true);
    const outcome = applyRoundResult(s, 2, 3);
    expect(outcome.secondChanceConsumed).toBe(true);
    expect(outcome.state.secondChanceActive).toBe(false);
    expect(outcome.state.currentLevel).toBe(MIN_LEVEL);
  });

  it("steps down immediately on a 2+ word miss with no second chance", () => {
    const s = { ...initialLadderState(), currentLevel: 5 };
    const outcome = applyRoundResult(s, 3, 5);
    expect(outcome.secondChanceGranted).toBe(false);
    expect(outcome.state.currentLevel).toBe(4);
    expect(outcome.leveledDown).toBe(true);
  });

  it("floors the level at 3", () => {
    const s = initialLadderState();
    const outcome = applyRoundResult(s, 1, 3);
    expect(outcome.state.currentLevel).toBe(MIN_LEVEL);
    expect(outcome.leveledDown).toBe(false);
  });

  it("resets the streak on an imperfect round", () => {
    let s = initialLadderState();
    s = applyRoundResult(s, 3, 3).state;
    s = applyRoundResult(s, 3, 3).state;
    expect(s.streakAtLevel).toBe(2);
    s = applyRoundResult(s, 2, 3).state;
    expect(s.streakAtLevel).toBe(0);
  });

  it("never lowers the highest level", () => {
    let s = { ...initialLadderState(), currentLevel: 6, highestLevel: 6 };
    s = applyRoundResult(s, 0, 3).state;
    expect(s.currentLevel).toBe(5);
    expect(s.highestLevel).toBe(6);
  });

  it("does not mutate the input state", () => {
    const s = initialLadderState();
    applyRoundResult(s, 3, 3);
    expect(s).toEqual(initialLadderState());
  });
});