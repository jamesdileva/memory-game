import type { LadderState } from "../types/game";

export const MIN_LEVEL = 3;
export const MAX_LEVEL = 8;
export const CLEAN_SWEEPS_TO_LEVEL_UP = 3;

export interface LadderOutcome {
  state: LadderState;
  cleanSweep: boolean;
  leveledUp: boolean;
  leveledDown: boolean;
  secondChanceGranted: boolean;
  secondChanceConsumed: boolean;
}

export function initialLadderState(): LadderState {
  return {
    currentLevel: MIN_LEVEL,
    streakAtLevel: 0,
    secondChanceActive: false,
    highestLevel: MIN_LEVEL,
  };
}

export function applyRoundResult(
  state: LadderState,
  correctCount: number,
  wordCount: number,
): LadderOutcome {
  const correct = Math.max(0, Math.min(correctCount, wordCount));
  const cleanSweep = correct === wordCount;
  const next: LadderState = { ...state };
  let leveledUp = false;
  let leveledDown = false;
  let secondChanceGranted = false;
  let secondChanceConsumed = false;

  if (cleanSweep) {
    next.secondChanceActive = false;
    next.streakAtLevel = state.streakAtLevel + 1;
    if (next.streakAtLevel >= CLEAN_SWEEPS_TO_LEVEL_UP) {
      next.currentLevel = Math.min(MAX_LEVEL, state.currentLevel + 1);
      leveledUp = next.currentLevel > state.currentLevel;
      next.streakAtLevel = 0;
      if (next.currentLevel > next.highestLevel) {
        next.highestLevel = next.currentLevel;
      }
    }
  } else {
    next.streakAtLevel = 0;
    if (wordCount - correct === 1 && !state.secondChanceActive) {
      next.secondChanceActive = true;
      secondChanceGranted = true;
    } else {
      secondChanceConsumed = state.secondChanceActive;
      next.secondChanceActive = false;
      next.currentLevel = Math.max(MIN_LEVEL, state.currentLevel - 1);
      leveledDown = next.currentLevel < state.currentLevel;
    }
  }

  return {
    state: next,
    cleanSweep,
    leveledUp,
    leveledDown,
    secondChanceGranted,
    secondChanceConsumed,
  };
}