/**
 * Calendar-date utilities that avoid 24-hour offset bugs across DST transitions.
 * All date strings use strict ISO calendar format: YYYY-MM-DD.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone || typeof timeZone !== "string" || timeZone.length > 64) {
    return false;
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeZone(timeZone: string | null | undefined): string {
  return isValidTimeZone(timeZone) ? timeZone : "UTC";
}

/** Returns YYYY-MM-DD for the given instant in the given IANA timezone. */
export function getTodayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const tz = normalizeTimeZone(timeZone);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/** Formats a friendly local header date like "Sun, 27 December". */
export function formatDashboardDate(dateStr: string): string {
  const parsed = parseDateParts(dateStr);
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
  const weekday = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  }).format(utc);
  const month = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    timeZone: "UTC",
  }).format(utc);
  return `${weekday}, ${parsed.day} ${month}`;
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const match = DATE_RE.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid calendar date string: "${dateStr}"`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Adds a whole number of calendar days using UTC calendar arithmetic so DST
 * transitions (23-hour or 25-hour days) never skip or repeat a date.
 */
export function addDays(dateStr: string, days: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const utc = new Date(Date.UTC(year, month - 1, day + days, 12, 0, 0));
  const y = String(utc.getUTCFullYear()).padStart(4, "0");
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Returns day of week with Monday = 0, Tuesday = 1, ..., Sunday = 6. */
export function getIsoWeekdayIndex(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  const utcDay = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
  return (utcDay + 6) % 7;
}

/** Returns the 7 calendar dates (Mon–Sun) for the week containing `today`. */
export function getCurrentWeekDates(today: string): string[] {
  const offsetFromMonday = getIsoWeekdayIndex(today);
  const monday = addDays(today, -offsetFromMonday);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

const SHORT_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function getWeekdayShortLabel(isoWeekdayIndex: number): string {
  return SHORT_WEEKDAYS[isoWeekdayIndex] ?? "Mon";
}

/**
 * Computes the UTC offset in milliseconds for a given UTC instant and IANA timezone.
 * Positive values mean local time is ahead of UTC (e.g., Asia/Kolkata = +19800000).
 */
function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const localAsUtc = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    hour,
    map.minute,
    map.second
  );
  return localAsUtc - date.getTime();
}

/**
 * Converts a local calendar date (YYYY-MM-DD) and wall-clock time (HH:MM) in the
 * specified IANA timezone to an exact UTC Date instance, handling DST offsets.
 */
export function zonedDateTimeToUtc(
  dateStr: string,
  timeStr: string,
  timeZone: string
): Date {
  const tz = normalizeTimeZone(timeZone);
  const { year, month, day } = parseDateParts(dateStr);
  const [hourStr = "0", minuteStr = "0"] = timeStr.split(":");
  const hour = Number(hourStr);
  const minute = Number(minuteStr);

  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const firstOffset = getTimeZoneOffsetMs(new Date(naiveUtcMs), tz);
  const candidate = new Date(naiveUtcMs - firstOffset);
  const secondOffset = getTimeZoneOffsetMs(candidate, tz);
  return new Date(naiveUtcMs - secondOffset);
}

/**
 * Computes the next future UTC ISO timestamp for a daily wall-clock time (HH:MM or HH:MM:SS)
 * in the user's IANA timezone.
 */
export function nextOccurrence(
  dailyTime: string,
  timeZone: string,
  now: Date = new Date()
): string {
  const tz = normalizeTimeZone(timeZone);
  const hhmm = dailyTime.slice(0, 5);
  const today = getTodayInTimeZone(tz, now);
  const todayCandidate = zonedDateTimeToUtc(today, hhmm, tz);

  if (todayCandidate.getTime() > now.getTime()) {
    return todayCandidate.toISOString();
  }

  const tomorrow = addDays(today, 1);
  return zonedDateTimeToUtc(tomorrow, hhmm, tz).toISOString();
}

/** Formats "20:00:00" or "20:00" into "8:00 PM". */
export function formatTimeLabel(timeStr: string): string {
  const [hourStr = "0", minuteStr = "00"] = timeStr.split(":");
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const date = new Date(Date.UTC(2026, 0, 1, hour, minute, 0));
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(date);
}
