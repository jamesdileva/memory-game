import type { SlotResult, WordBank } from "../types/game";
import { damerauLevenshtein } from "./textDistance";

export function typoTolerance(wordLength: number): number {
  if (wordLength >= 8) return 2;
  if (wordLength >= 5) return 1;
  return 0;
}

export interface GradeContext {
  bank: WordBank;
  carryoverWords?: string[];
}

interface MatchOutcome {
  matched: boolean;
  viaExact: boolean;
}

function makeMatcher(bank: WordBank) {
  const bankWords = new Set(bank.words.map((w) => w.word.toLowerCase()));
  const categoryOf = new Map(bank.words.map((w) => [w.word.toLowerCase(), w.category]));

  return {
    bankWords,
    categoryOf,
    match(entry: string, target: string): MatchOutcome {
      if (entry === target) return { matched: true, viaExact: true };
      if (entry.length >= 3 && target.startsWith(entry)) {
        return { matched: true, viaExact: false };
      }
      const withinTolerance =
        damerauLevenshtein(entry, target) <= typoTolerance(target.length);
      if (withinTolerance && !bankWords.has(entry)) {
        return { matched: true, viaExact: false };
      }
      return { matched: false, viaExact: false };
    },
  };
}

export function gradeRound(
  targets: string[],
  entries: (string | null)[],
  context: GradeContext,
): SlotResult[] {
  const { bank, carryoverWords = [] } = context;
  const matcher = makeMatcher(bank);
  const carryover = new Set(carryoverWords.map((w) => w.toLowerCase()));
  const normalizedTargets = targets.map((t) => t.toLowerCase());
  const results: SlotResult[] = [];

  for (let i = 0; i < targets.length; i++) {
    const target = normalizedTargets[i];
    const raw = entries[i];
    const entry = raw ? raw.trim().toLowerCase() : "";
    const base = {
      slotIndex: i,
      target: targets[i],
      recalled: raw ?? null,
    };

    if (!entry) {
      results.push({ ...base, correct: false, errorType: "dropped" });
      continue;
    }

    const own = matcher.match(entry, target);
    if (own.matched) {
      results.push({ ...base, correct: true, errorType: "none" });
      continue;
    }

    let errorType: SlotResult["errorType"] = "dropped";
    if (carryover.has(entry)) {
      errorType = "carryover";
    } else {
      const matchesOtherTarget = normalizedTargets.some(
        (other, j) => j !== i && matcher.match(entry, other).matched,
      );
      if (matchesOtherTarget) {
        errorType = "order_swap";
      } else if (
        matcher.bankWords.has(entry) &&
        matcher.categoryOf.get(entry) === matcher.categoryOf.get(target)
      ) {
        errorType = "semantic_swap";
      }
    }
    results.push({ ...base, correct: false, errorType });
  }

  return results;
}

export function scoreMultiplier(consecutiveCleanRounds: number): number {
  return Math.pow(2, Math.min(Math.max(consecutiveCleanRounds, 0), 3));
}

export function computeScore(
  correctCount: number,
  wordCount: number,
  consecutiveCleanRoundsBefore: number,
): number {
  const multiplier = scoreMultiplier(consecutiveCleanRoundsBefore);
  const base = correctCount * 10 * multiplier;
  const cleanSweepBonus = correctCount === wordCount ? 50 * multiplier : 0;
  return base + cleanSweepBonus;
}