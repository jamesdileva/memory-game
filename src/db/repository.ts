import Database from "@tauri-apps/plugin-sql";
import { isDue, parseDueMs, scheduleAfterReview } from "../engine/scheduler";
import type {
  AppSettings,
  Drill,
  InputStyle,
  LadderState,
  LifetimeStats,
  Mode,
  NewRound,
  ReviewItemRow,
  RoundRecord,
  SlotAccuracy,
} from "../types/game";
import { STARTER_REVIEW_ITEMS } from "./starterDrills";

const MAX_DUE_BATCH = 10;

const DB_URL = "sqlite:memory_arcade.db";

let dbPromise: Promise<Database> | null = null;

export function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load(DB_URL).catch((err: unknown) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function ensureInitialized(): Promise<void> {
  await getDb();
  const style = await getSetting("preferred_input_style");
  if (style === null) {
    await setSetting("preferred_input_style", "prefix");
  }
  await ensureStarterReviewItems();
}

interface UserStateRow {
  key: string;
  value: string;
}

async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<UserStateRow[]>(
    "SELECT value FROM user_state WHERE key = $1",
    [key],
  );
  return rows.length > 0 ? rows[0].value : null;
}

async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT INTO user_state (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value],
  );
}

const SETTINGS_KEYS: Record<keyof AppSettings, string> = {
  preferredInputStyle: "preferred_input_style",
  studySecondsPerWord: "study_seconds_per_word",
  lookAwaySeconds: "look_away_seconds",
  sayAloudPrompt: "say_aloud_prompt",
  pairGroupingGuides: "pair_grouping_guides",
};

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.select<UserStateRow[]>(
    "SELECT key, value FROM user_state",
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    preferredInputStyle:
      (map.get("preferred_input_style") as InputStyle | undefined) ??
      "prefix",
    studySecondsPerWord: Number(map.get("study_seconds_per_word") ?? 2),
    lookAwaySeconds: Number(map.get("look_away_seconds") ?? 4),
    sayAloudPrompt: (map.get("say_aloud_prompt") ?? "true") === "true",
    pairGroupingGuides: (map.get("pair_grouping_guides") ?? "true") === "true",
  };
}

export async function updateSettings(
  patch: Partial<AppSettings>,
): Promise<void> {
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const dbKey = SETTINGS_KEYS[key as keyof AppSettings];
    await setSetting(dbKey, String(value));
  }
}

export async function getLadderState(): Promise<LadderState> {
  const db = await getDb();
  const rows = await db.select<UserStateRow[]>(
    "SELECT key, value FROM user_state WHERE key LIKE 'ladder_%'",
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    currentLevel: Number(map.get("ladder_current_level") ?? 3),
    streakAtLevel: Number(map.get("ladder_streak_at_level") ?? 0),
    secondChanceActive:
      (map.get("ladder_second_chance_active") ?? "0") === "1",
    highestLevel: Number(map.get("ladder_highest_level") ?? 3),
  };
}

export async function saveLadderState(state: LadderState): Promise<void> {
  await setSetting("ladder_current_level", String(state.currentLevel));
  await setSetting("ladder_streak_at_level", String(state.streakAtLevel));
  await setSetting(
    "ladder_second_chance_active",
    state.secondChanceActive ? "1" : "0",
  );
  await setSetting("ladder_highest_level", String(state.highestLevel));
}

export async function createSession(
  mode: Mode,
  inputStyle: InputStyle,
): Promise<number> {
  const db = await getDb();
  const res = await db.execute(
    "INSERT INTO sessions (mode, input_style) VALUES ($1, $2)",
    [mode, inputStyle],
  );
  return res.lastInsertId ?? 0;
}

export async function endSession(
  sessionId: number,
  roundsPlayed: number,
  cleanSweeps: number,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE sessions SET ended_at = datetime('now'), rounds_played = $2, clean_sweeps = $3 WHERE id = $1",
    [sessionId, roundsPlayed, cleanSweeps],
  );
}

interface RoundRow {
  id: number;
  session_id: number;
  played_at: string;
  mode: string;
  word_count: number;
  is_retry: number;
  target_words_json: string;
  user_words_json: string;
  correct_count: number;
  is_clean_sweep: number;
  recall_ms: number | null;
  score: number;
}

function mapRound(row: RoundRow): RoundRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    playedAt: row.played_at,
    mode: row.mode as Mode,
    wordCount: row.word_count,
    isRetry: row.is_retry === 1,
    targetWords: JSON.parse(row.target_words_json) as string[],
    userWords: JSON.parse(row.user_words_json) as (string | null)[],
    correctCount: row.correct_count,
    isCleanSweep: row.is_clean_sweep === 1,
    recallMs: row.recall_ms,
    score: row.score,
  };
}

export async function insertRound(round: NewRound): Promise<number> {
  const db = await getDb();
  const res = await db.execute(
    `INSERT INTO rounds
       (session_id, mode, word_count, is_retry, target_words_json, user_words_json,
        correct_count, is_clean_sweep, recall_ms, score)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      round.sessionId,
      round.mode,
      round.wordCount,
      round.isRetry ? 1 : 0,
      JSON.stringify(round.targetWords),
      JSON.stringify(round.userWords),
      round.correctCount,
      round.isCleanSweep ? 1 : 0,
      round.recallMs,
      round.score,
    ],
  );
  const roundId = res.lastInsertId ?? 0;

  for (const slot of round.slotResults) {
    await db.execute(
      `INSERT INTO slot_results
         (round_id, word_count, slot_index, target_word, recalled_word, was_correct, error_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        roundId,
        round.wordCount,
        slot.slotIndex,
        slot.target,
        slot.recalled,
        slot.correct ? 1 : 0,
        slot.errorType,
      ],
    );
  }

  for (const target of round.targetWords) {
    await db.execute(
      `INSERT INTO word_cooldowns (word, last_used_round_id, times_seen)
       VALUES ($1, $2, 1)
       ON CONFLICT(word) DO UPDATE SET
         last_used_round_id = excluded.last_used_round_id,
         times_seen = times_seen + 1`,
      [target, roundId],
    );
  }
  for (const slot of round.slotResults) {
    if (slot.correct) {
      await db.execute(
        "UPDATE word_cooldowns SET times_recalled = times_recalled + 1 WHERE word = $1",
        [slot.target],
      );
    }
  }

  return roundId;
}

export async function getRecentRounds(limit = 20): Promise<RoundRecord[]> {
  const db = await getDb();
  const rows = await db.select<RoundRow[]>(
    `SELECT id, session_id, played_at, mode, word_count, is_retry,
            target_words_json, user_words_json, correct_count, is_clean_sweep,
            recall_ms, score
     FROM rounds ORDER BY id DESC LIMIT $1`,
    [limit],
  );
  return rows.map(mapRound);
}

export async function getCarryoverWords(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ target_words_json: string }[]>(
    "SELECT target_words_json FROM rounds ORDER BY id DESC LIMIT 2",
  );
  const set = new Set<string>();
  for (const row of rows) {
    for (const word of JSON.parse(row.target_words_json) as string[]) {
      set.add(word);
    }
  }
  return [...set];
}

export async function getExcludedWords(roundWindow = 8): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ word: string }[]>(
    `SELECT word FROM word_cooldowns
     WHERE last_used_round_id >
       (SELECT COALESCE(MAX(last_used_round_id), 0) FROM word_cooldowns) - $1`,
    [roundWindow],
  );
  return rows.map((r) => r.word);
}

export async function getRecentRoundAccuracies(limit = 5): Promise<number[]> {
  const db = await getDb();
  const rows = await db.select<{ correct_count: number; word_count: number }[]>(
    "SELECT correct_count, word_count FROM rounds ORDER BY id DESC LIMIT $1",
    [limit],
  );
  return rows.map((r) =>
    r.word_count > 0 ? r.correct_count / r.word_count : 1,
  );
}

interface SlotResultRow {
  slot_index: number;
  word_count: number;
  was_correct: number;
}

export async function getSlotAccuracy(): Promise<SlotAccuracy> {
  const db = await getDb();
  const rows = await db.select<SlotResultRow[]>(
    "SELECT slot_index, word_count, was_correct FROM slot_results",
  );
  const accuracy: SlotAccuracy = {
    front: { correct: 0, total: 0 },
    middle: { correct: 0, total: 0 },
    tail: { correct: 0, total: 0 },
  };
  for (const row of rows) {
    const bucket =
      row.slot_index === 0
        ? "front"
        : row.slot_index === row.word_count - 1
          ? "tail"
          : "middle";
    accuracy[bucket].total += 1;
    accuracy[bucket].correct += row.was_correct;
  }
  return accuracy;
}

export async function getLifetimeStats(): Promise<LifetimeStats> {
  const db = await getDb();
  const rows = await db.select<{
    correct_count: number;
    word_count: number;
    is_clean_sweep: number;
  }[]>("SELECT correct_count, word_count, is_clean_sweep FROM rounds");
  const totalWords = rows.reduce((sum, r) => sum + r.word_count, 0);
  const correct = rows.reduce((sum, r) => sum + r.correct_count, 0);
  const highestLevel = Number(await getSetting("ladder_highest_level") ?? 3);
  return {
    totalRounds: rows.length,
    cleanSweeps: rows.filter((r) => r.is_clean_sweep === 1).length,
    accuracy: totalWords > 0 ? correct / totalWords : 0,
    highestLevel,
  };
}

export async function getAccuracyByInputStyle(): Promise<
  Record<string, { correct: number; total: number }>
> {
  const db = await getDb();
  const rows = await db.select<{
    input_style: string;
    correct_count: number;
    word_count: number;
  }[]>(
    `SELECT s.input_style, r.correct_count, r.word_count
     FROM rounds r JOIN sessions s ON s.id = r.session_id`,
  );
  const out: Record<string, { correct: number; total: number }> = {};
  for (const row of rows) {
    if (!out[row.input_style]) {
      out[row.input_style] = { correct: 0, total: 0 };
    }
    out[row.input_style].total += row.word_count;
    out[row.input_style].correct += row.correct_count;
  }
  return out;
}

interface ReviewItemDbRow {
  id: number;
  drill: string;
  prompt: string;
  answer: string;
  interval_days: number;
  due_at: string;
  lapses: number;
}

const REVIEW_ITEM_COLUMNS = "id, drill, prompt, answer, interval_days, due_at, lapses";

function mapReviewItem(row: ReviewItemDbRow): ReviewItemRow {
  return {
    id: row.id,
    drill: row.drill as Drill,
    prompt: row.prompt,
    answer: row.answer,
    intervalDays: row.interval_days,
    dueAt: row.due_at,
    lapses: row.lapses,
  };
}

export async function ensureStarterReviewItems(): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ total: number }[]>(
    "SELECT COUNT(*) AS total FROM review_items",
  );
  if ((rows[0]?.total ?? 0) > 0) return;
  for (const item of STARTER_REVIEW_ITEMS) {
    await db.execute(
      "INSERT INTO review_items (drill, prompt, answer) VALUES ($1, $2, $3)",
      [item.drill, item.prompt, item.answer],
    );
  }
}

export async function listDueReviewItems(
  nowIso?: string,
): Promise<ReviewItemRow[]> {
  const db = await getDb();
  const rows = await db.select<ReviewItemDbRow[]>(
    `SELECT ${REVIEW_ITEM_COLUMNS} FROM review_items`,
  );
  const nowMs = nowIso === undefined ? Date.now() : Date.parse(nowIso);
  return rows
    .map(mapReviewItem)
    .filter((item) => isDue(item.dueAt, nowMs))
    .sort((a, b) => {
      const dueDiff = parseDueMs(a.dueAt) - parseDueMs(b.dueAt);
      return dueDiff !== 0 ? dueDiff : a.id - b.id;
    })
    .slice(0, MAX_DUE_BATCH);
}

export async function recordReview(
  itemId: number,
  wasCorrect: boolean,
  nowIso?: string,
): Promise<ReviewItemRow> {
  const db = await getDb();
  const rows = await db.select<ReviewItemDbRow[]>(
    `SELECT ${REVIEW_ITEM_COLUMNS} FROM review_items WHERE id = $1`,
    [itemId],
  );
  const row = rows[0];
  if (!row) throw new Error(`review item ${itemId} not found`);
  const item = mapReviewItem(row);
  const nowMs = nowIso === undefined ? Date.now() : Date.parse(nowIso);
  const next = scheduleAfterReview(item, wasCorrect, nowMs);
  await db.execute(
    "INSERT INTO reviews (item_id, reviewed_at, was_correct) VALUES ($1, $2, $3)",
    [itemId, new Date(nowMs).toISOString(), wasCorrect ? 1 : 0],
  );
  await db.execute(
    "UPDATE review_items SET interval_days = $2, due_at = $3, lapses = $4 WHERE id = $1",
    [itemId, next.intervalDays, next.dueAt, next.lapses],
  );
  return { ...item, ...next };
}