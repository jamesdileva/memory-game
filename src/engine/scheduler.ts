import type { ReviewItemRow } from "../types/game";

export const INTERVAL_STEPS_DAYS = [0, 1, 3, 7, 14] as const;
export const MISS_RESET_DAYS = 1;
export const MAX_INTERVAL_DAYS = 14;

const DAY_MS = 86_400_000;

export function nextIntervalDays(
  currentDays: number,
  wasCorrect: boolean,
): number {
  if (!wasCorrect) return MISS_RESET_DAYS;
  const current = Number.isFinite(currentDays)
    ? Math.max(0, Math.round(currentDays))
    : 0;
  const next = INTERVAL_STEPS_DAYS.find((step) => step > current);
  return next ?? MAX_INTERVAL_DAYS;
}

export interface ScheduledReview {
  intervalDays: number;
  dueAt: string;
  lapses: number;
}

export function scheduleAfterReview(
  item: Pick<ReviewItemRow, "intervalDays" | "lapses">,
  wasCorrect: boolean,
  nowMs: number,
): ScheduledReview {
  const intervalDays = nextIntervalDays(item.intervalDays, wasCorrect);
  return {
    intervalDays,
    dueAt: new Date(nowMs + intervalDays * DAY_MS).toISOString(),
    lapses: item.lapses + (wasCorrect ? 0 : 1),
  };
}

const BARE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

export function parseDueMs(value: string): number {
  return Date.parse(
    BARE_TIMESTAMP.test(value) ? `${value.replace(" ", "T")}Z` : value,
  );
}

export function isDue(dueAt: string, nowMs: number): boolean {
  const due = parseDueMs(dueAt);
  if (Number.isNaN(due)) return true;
  return due <= nowMs;
}

export function normalizeAnswer(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function splitListItems(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .sort();
}

export function answersMatch(expected: string, actual: string): boolean {
  const want = normalizeAnswer(expected);
  const got = normalizeAnswer(actual);
  if (want === got) return true;
  const wantItems = splitListItems(want);
  const gotItems = splitListItems(got);
  return (
    wantItems.length > 1 &&
    wantItems.length === gotItems.length &&
    wantItems.every((item, index) => item === gotItems[index])
  );
}