import type { AppSettings, WordBank, WordEntry } from "../../types/game";

export function entry(id: number, word: string, category: string): WordEntry {
  return {
    id,
    word,
    category,
    onset: word[0],
    rhyme: word.slice(-2),
    length: word.length,
    prefix3: word.slice(0, 3),
  };
}

export const bank: WordBank = {
  version: "test",
  description: "synthetic fixture bank",
  total_words: 10,
  categories: [
    "animal",
    "food",
    "instrument",
    "landmark_nature",
    "vehicle",
  ],
  words: [
    entry(1, "pelican", "animal"),
    entry(2, "accordion", "instrument"),
    entry(3, "burrito", "food"),
    entry(4, "piano", "instrument"),
    entry(5, "penguin", "animal"),
    entry(6, "pyramid", "landmark_nature"),
    entry(7, "broccoli", "food"),
    entry(8, "drum", "instrument"),
    entry(9, "violin", "instrument"),
    entry(10, "violon", "instrument"),
  ],
};

export const settings: AppSettings = {
  preferredInputStyle: "prefix",
  studySecondsPerWord: 1,
  lookAwaySeconds: 1,
  sayAloudPrompt: true,
  pairGroupingGuides: false,
};

export function gridEntries(words: string[]): WordEntry[] {
  return words.map((w, i) => entry(i + 1, w, "vehicle"));
}