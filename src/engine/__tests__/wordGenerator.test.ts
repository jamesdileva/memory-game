import { describe, expect, it } from "vitest";
import type { WordBank, WordEntry } from "../../types/game";
import wordBankJson from "../../assets/wordBank.json";
import {
  generateRound,
  gridTileCount,
  MAX_WORD_COUNT,
  MIN_WORD_COUNT,
} from "../wordGenerator";
import { levenshtein } from "../textDistance";

const bank = wordBankJson as WordBank;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const byId = new Map<number, WordEntry>(bank.words.map((w) => [w.id, w]));

function assertStrictInvariants(targets: WordEntry[]): void {
  const ids = new Set(targets.map((t) => t.id));
  expect(ids.size).toBe(targets.length);
  const onsets = new Set(targets.map((t) => t.onset));
  expect(onsets.size).toBe(targets.length);
  const rhymes = new Set(targets.map((t) => t.rhyme));
  expect(rhymes.size).toBe(targets.length);
  const prefixes = new Set(targets.map((t) => t.prefix3));
  expect(prefixes.size).toBe(targets.length);
  for (let i = 0; i < targets.length; i++) {
    for (let j = i + 1; j < targets.length; j++) {
      expect(levenshtein(targets[i].word, targets[j].word)).toBeGreaterThanOrEqual(3);
    }
  }
}

describe("gridTileCount", () => {
  it("maps word counts to tile grid sizes", () => {
    expect(gridTileCount(3)).toBe(9);
    expect(gridTileCount(4)).toBe(12);
    expect(gridTileCount(6)).toBe(12);
    expect(gridTileCount(7)).toBe(16);
    expect(gridTileCount(8)).toBe(16);
  });
});

describe("generateRound invariants on the real word bank", () => {
  for (let n = MIN_WORD_COUNT; n <= MAX_WORD_COUNT; n++) {
    it(`satisfies all invariants for N=${n} across 25 seeds`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const { targets } = generateRound(bank, {
          wordCount: n,
          random: mulberry32(seed),
        });
        expect(targets).toHaveLength(n);
        assertStrictInvariants(targets);
        const categories = new Set(targets.map((t) => t.category));
        expect(categories.size).toBe(n);
      }
    });
  }

  it("excludes cooldown words", () => {
    const excluded = bank.words.slice(0, 30).map((w) => w.word);
    for (let seed = 1; seed <= 10; seed++) {
      const { targets } = generateRound(bank, {
        wordCount: 5,
        excludedWords: excluded,
        random: mulberry32(seed),
      });
      expect(targets).toHaveLength(5);
      for (const t of targets) {
        expect(excluded).not.toContain(t.word);
      }
      assertStrictInvariants(targets);
    }
  });

  it("throws when the remaining pool cannot fill the round", () => {
    const excluded = bank.words.slice(2).map((w) => w.word);
    expect(() =>
      generateRound(bank, { wordCount: 3, excludedWords: excluded }),
    ).toThrow(/word pool too small/);
  });

  it("is deterministic for a given seed", () => {
    const a = generateRound(bank, { wordCount: 6, random: mulberry32(42) });
    const b = generateRound(bank, { wordCount: 6, random: mulberry32(42) });
    expect(a.targets.map((t) => t.id)).toEqual(b.targets.map((t) => t.id));
  });

  it("rejects out-of-range word counts", () => {
    expect(() => generateRound(bank, { wordCount: 2 })).toThrow(RangeError);
    expect(() => generateRound(bank, { wordCount: 9 })).toThrow(RangeError);
  });
});

describe("generateRound tap-tile grids", () => {
  for (const [n, tiles] of [
    [3, 9],
    [4, 12],
    [6, 12],
    [7, 16],
  ] as const) {
    it(`fills a ${tiles}-tile grid for N=${n} with collision-free distractors`, () => {
      for (let seed = 1; seed <= 10; seed++) {
        const { targets, gridWords } = generateRound(bank, {
          wordCount: n,
          includeGrid: true,
          random: mulberry32(seed * 7),
        });
        expect(gridWords).not.toBeNull();
        expect(gridWords!).toHaveLength(tiles);
        for (const t of targets) {
          expect(gridWords!.some((g) => g.id === t.id)).toBe(true);
        }
        expect(new Set(gridWords!.map((g) => g.id)).size).toBe(tiles);
        assertStrictInvariants(gridWords!);
        for (const g of gridWords!) {
          expect(byId.get(g.id)).toBeDefined();
        }
      }
    });
  }

  it("returns no grid when not requested", () => {
    const { gridWords } = generateRound(bank, {
      wordCount: 4,
      random: mulberry32(1),
    });
    expect(gridWords).toBeNull();
  });
});

describe("generateRound relaxation path", () => {
  const miniBank: WordBank = {
    version: "test",
    description: "mini bank forcing phonetic relaxation",
    total_words: 5,
    categories: ["animal"],
    words: [
      { id: 101, word: "cat", category: "animal", onset: "c", rhyme: "at", length: 3, prefix3: "cat" },
      { id: 102, word: "hat", category: "animal", onset: "h", rhyme: "at", length: 3, prefix3: "hat" },
      { id: 103, word: "wagon", category: "animal", onset: "w", rhyme: "at", length: 5, prefix3: "wag" },
      { id: 104, word: "zebra", category: "animal", onset: "z", rhyme: "ebra", length: 5, prefix3: "zeb" },
      { id: 105, word: "penguin", category: "animal", onset: "p", rhyme: "in", length: 7, prefix3: "pen" },
    ],
  };

  it("relaxes phonetic rules when the strict pool cannot fill the round", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { targets } = generateRound(miniBank, {
        wordCount: 4,
        random: mulberry32(seed),
      });
      expect(targets).toHaveLength(4);
      expect(new Set(targets.map((t) => t.id)).size).toBe(4);
      const rhymeCounts = new Map<string, number>();
      for (const t of targets) {
        rhymeCounts.set(t.rhyme, (rhymeCounts.get(t.rhyme) ?? 0) + 1);
      }
      const hasSharedRhyme = [...rhymeCounts.values()].some((c) => c >= 2);
      expect(hasSharedRhyme).toBe(true);
    }
  });

  it("throws when even the relaxed pool is insufficient", () => {
    const tinyBank: WordBank = {
      ...miniBank,
      words: miniBank.words.filter((w) => w.id === 101 || w.id === 102),
    };
    expect(() => generateRound(tinyBank, { wordCount: 3 })).toThrow(
      /word pool too small/,
    );
  });
});