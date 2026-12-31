import { describe, expect, it } from "vitest";
import type { WordBank } from "../../types/game";
import {
  computeScore,
  gradeRound,
  scoreMultiplier,
  typoTolerance,
} from "../grader";

const bank: WordBank = {
  version: "test",
  description: "synthetic fixture bank",
  total_words: 10,
  categories: ["animal", "food", "instrument", "landmark_nature", "vehicle"],
  words: [
    { id: 1, word: "pelican", category: "animal", onset: "p", rhyme: "an", length: 7, prefix3: "pel" },
    { id: 2, word: "accordion", category: "instrument", onset: "a", rhyme: "on", length: 9, prefix3: "acc" },
    { id: 3, word: "burrito", category: "food", onset: "b", rhyme: "ito", length: 7, prefix3: "bur" },
    { id: 4, word: "piano", category: "instrument", onset: "p", rhyme: "ano", length: 5, prefix3: "pia" },
    { id: 5, word: "penguin", category: "animal", onset: "p", rhyme: "in", length: 6, prefix3: "pen" },
    { id: 6, word: "pyramid", category: "landmark_nature", onset: "p", rhyme: "amid", length: 7, prefix3: "pyr" },
    { id: 7, word: "broccoli", category: "food", onset: "b", rhyme: "oli", length: 8, prefix3: "bro" },
    { id: 8, word: "drum", category: "instrument", onset: "d", rhyme: "um", length: 4, prefix3: "dru" },
    { id: 9, word: "violin", category: "instrument", onset: "v", rhyme: "in", length: 6, prefix3: "vio" },
    { id: 10, word: "violon", category: "instrument", onset: "v", rhyme: "on", length: 6, prefix3: "vio" },
  ],
};

const ctx = { bank };

describe("typoTolerance", () => {
  it("scales tolerance with word length", () => {
    expect(typoTolerance(4)).toBe(0);
    expect(typoTolerance(5)).toBe(1);
    expect(typoTolerance(7)).toBe(1);
    expect(typoTolerance(8)).toBe(2);
    expect(typoTolerance(9)).toBe(2);
  });
});

describe("gradeRound exact and prefix matches", () => {
  it("accepts exact matches", () => {
    const results = gradeRound(["pelican", "burrito"], ["pelican", "burrito"], ctx);
    expect(results.map((r) => r.correct)).toEqual([true, true]);
    expect(results.map((r) => r.errorType)).toEqual(["none", "none"]);
  });

  it("accepts fast-prefix entries of 3+ letters", () => {
    const results = gradeRound(["pelican", "accordion"], ["pel", "acc"], ctx);
    expect(results.map((r) => r.correct)).toEqual([true, true]);
  });

  it("rejects prefixes shorter than 3 letters", () => {
    const results = gradeRound(["pelican"], ["pe"], ctx);
    expect(results[0].correct).toBe(false);
    expect(results[0].errorType).toBe("dropped");
  });

  it("normalizes case and whitespace", () => {
    const results = gradeRound(["Pelican"], ["  PELICAN "], ctx);
    expect(results[0].correct).toBe(true);
    expect(results[0].recalled).toBe("  PELICAN ");
  });
});

describe("gradeRound typo tolerance", () => {
  it("accepts accordian -> accordion (distance 1, tolerance 2)", () => {
    const results = gradeRound(["accordion"], ["accordian"], ctx);
    expect(results[0].correct).toBe(true);
  });

  it("accepts pyrtamid -> pyramid (distance 1, tolerance 1)", () => {
    const results = gradeRound(["pyramid"], ["pyrtamid"], ctx);
    expect(results[0].correct).toBe(true);
  });

  it("accepts brocolli -> broccoli (distance 2, tolerance 2)", () => {
    const results = gradeRound(["broccoli"], ["brocolli"], ctx);
    expect(results[0].correct).toBe(true);
  });

  it("rejects typos on short words (tolerance 0)", () => {
    const results = gradeRound(["drum"], ["durm"], ctx);
    expect(results[0].correct).toBe(false);
    expect(results[0].errorType).toBe("dropped");
  });

  it("never accepts a typo-distance entry that is exactly another bank word", () => {
    const results = gradeRound(["violin"], ["violon"], ctx);
    expect(results[0].correct).toBe(false);
    expect(results[0].errorType).toBe("semantic_swap");
  });
});

describe("gradeRound error classification", () => {
  it("marks blank slots as dropped", () => {
    const results = gradeRound(["pelican", "burrito"], [null, ""], ctx);
    expect(results.map((r) => r.errorType)).toEqual(["dropped", "dropped"]);
  });

  it("classifies words from the previous rounds as carryover", () => {
    const results = gradeRound(
      ["pelican", "burrito"],
      ["burrito", null],
      { bank, carryoverWords: ["Burrito"] },
    );
    expect(results[0].errorType).toBe("carryover");
    expect(results[1].errorType).toBe("dropped");
  });

  it("prioritizes carryover over order_swap", () => {
    const results = gradeRound(
      ["pelican", "burrito"],
      ["burrito", null],
      { bank, carryoverWords: ["burrito"] },
    );
    expect(results[0].errorType).toBe("carryover");
  });

  it("classifies a target word at the wrong index as order_swap", () => {
    const results = gradeRound(
      ["pelican", "burrito"],
      ["burrito", "pelican"],
      ctx,
    );
    expect(results.map((r) => r.errorType)).toEqual(["order_swap", "order_swap"]);
    expect(results.map((r) => r.correct)).toEqual([false, false]);
  });

  it("classifies a same-category bank word as semantic_swap", () => {
    const results = gradeRound(["pelican"], ["penguin"], ctx);
    expect(results[0].errorType).toBe("semantic_swap");
  });

  it("falls back to dropped for unrelated wrong words", () => {
    const results = gradeRound(["pelican"], ["xyzzy"], ctx);
    expect(results[0].errorType).toBe("dropped");
  });

  it("reports slot index, target, and recalled verbatim", () => {
    const results = gradeRound(["Pelican"], ["penguin"], ctx);
    expect(results[0]).toEqual({
      slotIndex: 0,
      target: "Pelican",
      recalled: "penguin",
      correct: false,
      errorType: "semantic_swap",
    });
  });
});

describe("scoring", () => {
  it("caps the streak multiplier at 8x", () => {
    expect(scoreMultiplier(0)).toBe(1);
    expect(scoreMultiplier(1)).toBe(2);
    expect(scoreMultiplier(2)).toBe(4);
    expect(scoreMultiplier(3)).toBe(8);
    expect(scoreMultiplier(5)).toBe(8);
    expect(scoreMultiplier(-2)).toBe(1);
  });

  it("scores correct words times the multiplier plus a clean-sweep bonus", () => {
    expect(computeScore(3, 3, 0)).toBe(80);
    expect(computeScore(3, 3, 1)).toBe(160);
    expect(computeScore(3, 3, 3)).toBe(640);
    expect(computeScore(2, 3, 0)).toBe(20);
    expect(computeScore(0, 3, 0)).toBe(0);
  });
});