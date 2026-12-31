import type { WordBank, WordEntry } from "../types/game";
import { levenshtein } from "./textDistance";

export const MIN_WORD_COUNT = 3;
export const MAX_WORD_COUNT = 8;
export const COOLDOWN_ROUND_WINDOW = 8;
export const MIN_LEVENSHTEIN = 3;

export interface GenerateOptions {
  wordCount: number;
  excludedWords?: string[];
  includeGrid?: boolean;
  random?: () => number;
}

export interface GeneratedRound {
  targets: WordEntry[];
  gridWords: WordEntry[] | null;
}

export function gridTileCount(wordCount: number): number {
  if (wordCount <= 3) return 9;
  if (wordCount <= 6) return 12;
  return 16;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

type CollisionLevel = "strict" | "noPrefix" | "noPhonetics";

function collides(
  candidate: WordEntry,
  selected: WordEntry[],
  level: CollisionLevel,
): boolean {
  for (const other of selected) {
    if (other.id === candidate.id) continue;
    if (level !== "noPhonetics" && candidate.onset === other.onset) return true;
    if (level !== "noPhonetics" && candidate.rhyme === other.rhyme) return true;
    if (level === "strict" && candidate.prefix3 === other.prefix3) return true;
    if (
      level !== "noPrefix" &&
      levenshtein(candidate.word, other.word) < MIN_LEVENSHTEIN
    ) {
      return true;
    }
  }
  return false;
}

const COLLISION_LEVELS: CollisionLevel[] = ["strict", "noPrefix", "noPhonetics"];

export function generateRound(bank: WordBank, options: GenerateOptions): GeneratedRound {
  const { wordCount, excludedWords = [], includeGrid = false } = options;
  const random = options.random ?? Math.random;

  if (wordCount < MIN_WORD_COUNT || wordCount > MAX_WORD_COUNT) {
    throw new RangeError(
      `wordCount must be between ${MIN_WORD_COUNT} and ${MAX_WORD_COUNT}`,
    );
  }

  const excluded = new Set(excludedWords.map((w) => w.toLowerCase()));
  const pool = bank.words.filter((w) => !excluded.has(w.word.toLowerCase()));

  const byCategory = new Map<string, WordEntry[]>();
  for (const word of pool) {
    const list = byCategory.get(word.category);
    if (list) list.push(word);
    else byCategory.set(word.category, [word]);
  }
  const categories = shuffle(
    [...byCategory.keys()].filter((c) => (byCategory.get(c)!.length > 0)),
    random,
  );
  for (const list of byCategory.values()) shuffle(list, random);

  const selected: WordEntry[] = [];
  const selectedIds = new Set<number>();

  for (const level of COLLISION_LEVELS) {
    const cursors = new Map(categories.map((c) => [c, 0]));
    let progress = true;
    while (selected.length < wordCount && progress) {
      progress = false;
      for (const category of categories) {
        if (selected.length >= wordCount) break;
        const list = byCategory.get(category)!;
        let cursor = cursors.get(category)!;
        while (cursor < list.length) {
          const candidate = list[cursor];
          cursor++;
          cursors.set(category, cursor);
          if (selectedIds.has(candidate.id)) continue;
          if (!collides(candidate, selected, level)) {
            selected.push(candidate);
            selectedIds.add(candidate.id);
            progress = true;
            break;
          }
        }
      }
    }
    if (selected.length >= wordCount) break;
  }

  if (selected.length < wordCount) {
    throw new Error(
      `word pool too small: selected ${selected.length}/${wordCount} after exclusions`,
    );
  }

  let gridWords: WordEntry[] | null = null;
  if (includeGrid) {
    const tileCount = gridTileCount(wordCount);
    const targetIds = new Set(selected.map((w) => w.id));
    const distractorPool = shuffle(
      pool.filter((w) => !targetIds.has(w.id)),
      random,
    );
    const grid: WordEntry[] = selected.slice();
    const gridIds = new Set(targetIds);
    for (const level of COLLISION_LEVELS) {
      let progress = true;
      while (grid.length < tileCount && progress) {
        progress = false;
        for (const candidate of distractorPool) {
          if (grid.length >= tileCount) break;
          if (gridIds.has(candidate.id)) continue;
          if (!collides(candidate, grid, level)) {
            grid.push(candidate);
            gridIds.add(candidate.id);
            progress = true;
          }
        }
      }
      if (grid.length >= tileCount) break;
    }
    gridWords = shuffle(grid, random);
  }

  return { targets: selected, gridWords };
}