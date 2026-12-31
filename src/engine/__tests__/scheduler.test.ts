import { describe, expect, it } from "vitest";
import {
  answersMatch,
  isDue,
  nextIntervalDays,
  parseDueMs,
  scheduleAfterReview,
} from "../scheduler";

describe("nextIntervalDays", () => {
  it("advances 0 → 1 → 3 → 7 → 14 on correct reviews", () => {
    expect(nextIntervalDays(0, true)).toBe(1);
    expect(nextIntervalDays(1, true)).toBe(3);
    expect(nextIntervalDays(3, true)).toBe(7);
    expect(nextIntervalDays(7, true)).toBe(14);
  });

  it("caps at 14 days once the ladder is maxed", () => {
    expect(nextIntervalDays(14, true)).toBe(14);
  });

  it("resets to 1 day on a miss", () => {
    expect(nextIntervalDays(0, false)).toBe(1);
    expect(nextIntervalDays(7, false)).toBe(1);
    expect(nextIntervalDays(14, false)).toBe(1);
  });

  it("treats invalid current intervals as fresh", () => {
    expect(nextIntervalDays(Number.NaN, true)).toBe(1);
    expect(nextIntervalDays(-3, true)).toBe(1);
  });
});

describe("scheduleAfterReview", () => {
  const now = Date.parse("2026-01-01T00:00:00.000Z");

  it("moves the due date forward by the new interval on correct", () => {
    const next = scheduleAfterReview({ intervalDays: 3, lapses: 2 }, true, now);
    expect(next).toEqual({
      intervalDays: 7,
      dueAt: new Date(now + 7 * 86_400_000).toISOString(),
      lapses: 2,
    });
  });

  it("reschedules to 1 day and counts the lapse on a miss", () => {
    const next = scheduleAfterReview({ intervalDays: 7, lapses: 0 }, false, now);
    expect(next.intervalDays).toBe(1);
    expect(next.lapses).toBe(1);
    expect(Date.parse(next.dueAt)).toBe(now + 86_400_000);
  });
});

describe("isDue", () => {
  const now = Date.parse("2026-06-01T12:00:00.000Z");

  it("is due when the due time has passed or matches now", () => {
    expect(isDue("2026-05-31T00:00:00.000Z", now)).toBe(true);
    expect(isDue(new Date(now).toISOString(), now)).toBe(true);
  });

  it("is not due in the future", () => {
    expect(isDue("2026-06-02T00:00:00.000Z", now)).toBe(false);
  });

  it("treats unparseable due dates as due", () => {
    expect(isDue("not-a-date", now)).toBe(true);
  });

  it("parses sqlite datetime('now') style values", () => {
    expect(isDue("2026-05-30 12:00:00", now)).toBe(true);
    expect(isDue("2026-06-03 12:00:00", now)).toBe(false);
  });

  it("reads bare sqlite timestamps as UTC regardless of host timezone", () => {
    expect(isDue("2026-06-01 11:59:59", now)).toBe(true);
    expect(isDue("2026-06-01 12:00:00", now)).toBe(true);
    expect(isDue("2026-06-01 12:00:01", now)).toBe(false);
  });
});

describe("parseDueMs", () => {
  it("treats bare timestamps as UTC and leaves ISO strings alone", () => {
    expect(parseDueMs("2026-06-01 12:00:00")).toBe(
      Date.parse("2026-06-01T12:00:00Z"),
    );
    expect(parseDueMs("2026-06-01T12:00:00.000Z")).toBe(
      Date.parse("2026-06-01T12:00:00Z"),
    );
    expect(Number.isNaN(parseDueMs("not-a-date"))).toBe(true);
  });
});

describe("answersMatch", () => {
  it("matches ignoring case and whitespace", () => {
    expect(answersMatch("4829", "  4829 ")).toBe(true);
    expect(answersMatch("Priya", "PRIYA")).toBe(true);
  });

  it("matches comma or semicolon lists in any order", () => {
    expect(answersMatch("milk, eggs, bread", "bread, MILK, eggs")).toBe(true);
    expect(answersMatch("milk; eggs; bread", "eggs, bread, milk")).toBe(true);
  });

  it("rejects lists with missing or extra items", () => {
    expect(answersMatch("milk, eggs, bread", "milk, eggs")).toBe(false);
    expect(
      answersMatch("milk, eggs, bread", "milk, eggs, bread, jam"),
    ).toBe(false);
  });

  it("rejects wrong single answers", () => {
    expect(answersMatch("4829", "4839")).toBe(false);
    expect(answersMatch("", "x")).toBe(false);
  });
});