export type ThemePreference = "light" | "dark" | "system";
export type ReminderType = "timer" | "datetime" | "daily";
export type OtpPurpose = "signup" | "login" | "recovery";

export interface Profile {
  user_id: string;
  full_name: string;
  email: string;
  theme: ThemePreference;
  timezone: string;
  created_at: string;
}

export interface TaskRow {
  id: string;
  user_id: string;
  name: string;
  is_repetitive: boolean;
  is_completed: boolean;
  completed_at: string | null;
  repeat_start_date: string | null;
  longest_streak: number;
  created_at: string;
  updated_at: string;
}

export interface CompletionHistoryRow {
  id: string;
  task_id: string;
  user_id: string;
  completion_date: string;
  created_at: string;
}

export interface ReminderRow {
  id: string;
  task_id: string;
  user_id: string;
  type: ReminderType;
  scheduled_at: string | null;
  daily_time: string | null;
  timer_minutes: number | null;
  enabled: boolean;
  retry_count: number;
  last_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
  created_at: string;
}

export type DayStatus =
  | "completed"
  | "missed"
  | "pending_today"
  | "upcoming"
  | "not_tracked";

export interface WeekDayEntry {
  date: string;
  label: string;
  dayNumber: number;
  status: DayStatus;
  isToday: boolean;
}

export interface EnrichedTask extends TaskRow {
  /** Whether the task counts as completed for today's view */
  completedToday: boolean;
  currentStreak: number;
  bestStreak: number;
  weekHistory: WeekDayEntry[];
  reminder: ReminderRow | null;
}

export interface ActionResult<T = void> {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}
