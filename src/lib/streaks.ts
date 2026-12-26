import {
  addDays,
  getCurrentWeekDates,
  getWeekdayShortLabel,
  parseDateParts,
} from "./dates";
import type {
  CompletionHistoryRow,
  DayStatus,
  EnrichedTask,
  ReminderRow,
  TaskRow,
  WeekDayEntry,
} from "@/types/database";

/**
 * Exact PRD current streak calculation:
 * - If completed today, counts backwards from today.
 * - If not completed today, counts backwards from yesterday so the streak
 *   does not reset while today is still open.
 * - Missing yesterday (and today) yields 0.
 */
export function currentStreak(dates: Set<string>, today: string): number {
  let day = dates.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (dates.has(day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

/**
 * Exact PRD longest streak calculation over unique sorted YYYY-MM-DD strings.
 */
export function longestStreak(sortedDates: string[]): number {
  const uniqueSorted = Array.from(new Set(sortedDates)).sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of uniqueSorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/**
 * Builds the Mon–Sun weekly completion strip for the current week.
 * Distinguishes: completed, missed, pending_today, upcoming, and not_tracked.
 */
export function buildWeekHistory(
  completedDates: Set<string>,
  today: string,
  repeatStartDate: string | null
): WeekDayEntry[] {
  const weekDates = getCurrentWeekDates(today);
  return weekDates.map((date, idx) => {
    const { day } = parseDateParts(date);
    let status: DayStatus;

    if (completedDates.has(date)) {
      status = "completed";
    } else if (date > today) {
      status = "upcoming";
    } else if (date === today) {
      status = "pending_today";
    } else if (repeatStartDate && date < repeatStartDate) {
      status = "not_tracked";
    } else {
      status = "missed";
    }

    return {
      date,
      label: getWeekdayShortLabel(idx),
      dayNumber: day,
      status,
      isToday: date === today,
    };
  });
}

/** Combines raw DB rows into enriched UI task objects for the user's local date. */
export function enrichTasks(
  tasks: TaskRow[],
  historyRows: CompletionHistoryRow[],
  reminders: ReminderRow[],
  today: string
): EnrichedTask[] {
  const historyByTask = new Map<string, Set<string>>();
  for (const row of historyRows) {
    let set = historyByTask.get(row.task_id);
    if (!set) {
      set = new Set<string>();
      historyByTask.set(row.task_id, set);
    }
    set.add(row.completion_date);
  }

  const reminderByTask = new Map<string, ReminderRow>();
  for (const rem of reminders) {
    reminderByTask.set(rem.task_id, rem);
  }

  return tasks.map((task) => {
    const dates = historyByTask.get(task.id) ?? new Set<string>();
    const reminder = reminderByTask.get(task.id) ?? null;

    if (task.is_repetitive) {
      const completedToday = dates.has(today);
      const streak = currentStreak(dates, today);
      const computedBest = longestStreak(Array.from(dates));
      const bestStreak = Math.max(task.longest_streak, computedBest);
      const weekHistory = buildWeekHistory(dates, today, task.repeat_start_date);

      return {
        ...task,
        completedToday,
        currentStreak: streak,
        bestStreak,
        weekHistory,
        reminder,
      };
    }

    return {
      ...task,
      completedToday: task.is_completed,
      currentStreak: 0,
      bestStreak: 0,
      weekHistory: [],
      reminder,
    };
  });
}

/** Pending tasks listed above completed ones; preserve newest/created order within each group. */
export function sortTasksForDashboard(tasks: EnrichedTask[]): EnrichedTask[] {
  return [...tasks].sort((a, b) => {
    if (a.completedToday !== b.completedToday) {
      return a.completedToday ? 1 : -1;
    }
    return a.created_at.localeCompare(b.created_at);
  });
}
