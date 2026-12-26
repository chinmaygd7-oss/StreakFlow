import { describe, expect, it } from "vitest";
import {
  addDays,
  formatDashboardDate,
  getCurrentWeekDates,
  getTodayInTimeZone,
  nextOccurrence,
  zonedDateTimeToUtc,
} from "@/lib/dates";
import {
  buildWeekHistory,
  currentStreak,
  enrichTasks,
  longestStreak,
  sortTasksForDashboard,
} from "@/lib/streaks";
import type { TaskRow } from "@/types/database";

describe("calendar date utilities (T-06)", () => {
  it("handles month boundaries including leap years", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2024-02-29", 1)).toBe("2024-03-01");
    expect(addDays("2025-02-28", 1)).toBe("2025-03-01");
  });

  it("handles year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("computes Mon–Sun current week accurately", () => {
    // 2026-12-27 is a Sunday
    const week = getCurrentWeekDates("2026-12-27");
    expect(week).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
  });

  it("derives local date in an IANA timezone", () => {
    // 2026-12-26T20:00:00Z is already 2026-12-27 01:30 in Asia/Kolkata (+05:30)
    const instant = new Date("2026-12-26T20:00:00Z");
    expect(getTodayInTimeZone("UTC", instant)).toBe("2026-12-26");
    expect(getTodayInTimeZone("Asia/Kolkata", instant)).toBe("2026-12-27");
  });

  it("handles daylight saving transitions safely when scheduling daily reminders", () => {
    // US spring-forward day in America/New_York: 2026-03-08 (clocks jump 02:00 -> 03:00)
    const beforeDst = new Date("2026-03-08T05:00:00Z"); // 00:00 EST
    const nextIso = nextOccurrence("20:00", "America/New_York", beforeDst);
    // 20:00 EDT is 00:00 UTC next day (UTC-4)
    expect(nextIso).toBe("2026-03-09T00:00:00.000Z");

    // Standard day check (UTC-5)
    const winter = zonedDateTimeToUtc("2026-01-15", "20:00", "America/New_York");
    expect(winter.toISOString()).toBe("2026-01-16T01:00:00.000Z");
  });

  it("formats dashboard date nicely", () => {
    expect(formatDashboardDate("2026-12-27")).toBe("Sun, 27 December");
  });
});

describe("streak calculations (STR-01 to STR-08)", () => {
  it("gives streak 1 on first completion", () => {
    expect(currentStreak(new Set(["2026-12-27"]), "2026-12-27")).toBe(1);
  });

  it("extends a 3-day streak ending yesterday to 4 when completed today", () => {
    const history = new Set(["2026-12-24", "2026-12-25", "2026-12-26"]);
    // Today still open: does not reset!
    expect(currentStreak(history, "2026-12-27")).toBe(3);

    history.add("2026-12-27");
    expect(currentStreak(history, "2026-12-27")).toBe(4);
  });

  it("breaks streak after missing an entire day while preserving best streak", () => {
    const dates = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"];
    // Last completion was 2026-12-24; opening app on 2026-12-26 => missed 25th completely
    expect(currentStreak(new Set(dates), "2026-12-26")).toBe(0);
    expect(longestStreak(dates)).toBe(5);

    // Completing again on 2026-12-26 starts new streak at 1
    const afterRestart = [...dates, "2026-12-26"];
    expect(currentStreak(new Set(afterRestart), "2026-12-26")).toBe(1);
    expect(longestStreak(afterRestart)).toBe(5);
  });

  it("deduplicates repeated entries on the same calendar day", () => {
    expect(
      longestStreak(["2026-12-25", "2026-12-25", "2026-12-26", "2026-12-26"])
    ).toBe(2);
  });

  it("builds distinct week day statuses (completed, missed, pending_today, upcoming, not_tracked)", () => {
    const week = buildWeekHistory(
      new Set(["2026-12-23"]),
      "2026-12-25", // Friday
      "2026-12-23" // started tracking Wednesday
    );

    expect(week.map((d) => [d.label, d.status])).toEqual([
      ["Mon", "not_tracked"],
      ["Tue", "not_tracked"],
      ["Wed", "completed"],
      ["Thu", "missed"],
      ["Fri", "pending_today"],
      ["Sat", "upcoming"],
      ["Sun", "upcoming"],
    ]);
  });

  it("excludes one-time tasks from streaks and orders pending above completed", () => {
    const baseTask: Omit<TaskRow, "id" | "name" | "is_repetitive" | "is_completed"> = {
      user_id: "u1",
      completed_at: null,
      repeat_start_date: null,
      longest_streak: 0,
      created_at: "2026-12-27T01:00:00Z",
      updated_at: "2026-12-27T01:00:00Z",
    };

    const tasks: TaskRow[] = [
      { ...baseTask, id: "t1", name: "Pay fee", is_repetitive: false, is_completed: true },
      { ...baseTask, id: "t2", name: "Study", is_repetitive: true, is_completed: false, repeat_start_date: "2026-12-25" },
    ];

    const enriched = sortTasksForDashboard(
      enrichTasks(
        tasks,
        [
          {
            id: "h1",
            task_id: "t2",
            user_id: "u1",
            completion_date: "2026-12-26",
            created_at: "2026-12-26T10:00:00Z",
          },
        ],
        [],
        "2026-12-27"
      )
    );

    expect(enriched[0]?.id).toBe("t2");
    expect(enriched[0]?.currentStreak).toBe(1);
    expect(enriched[1]?.id).toBe("t1");
    expect(enriched[1]?.currentStreak).toBe(0);
    expect(enriched[1]?.weekHistory).toEqual([]);
  });
});
