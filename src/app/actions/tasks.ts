"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  getTodayInTimeZone,
  nextOccurrence,
  normalizeTimeZone,
  zonedDateTimeToUtc,
} from "@/lib/dates";
import { longestStreak } from "@/lib/streaks";
import { taskFormSchema } from "@/lib/validation";
import type { ActionResult, ReminderType } from "@/types/database";

interface TaskSaveInput {
  id?: string;
  name: string;
  isRepetitive: boolean;
  reminderEnabled: boolean;
  reminderType?: ReminderType | null;
  timerHours?: number;
  timerMinutes?: number;
  scheduledLocalDateTime?: string | null;
  dailyTime?: string | null;
  timezone?: string;
}

function resolveReminderSchedule(
  data: TaskSaveInput,
  tz: string
): {
  ok: true;
  type: ReminderType | null;
  scheduledAt: string | null;
  dailyTime: string | null;
  timerMinutes: number | null;
} | { ok: false; error: string } {
  if (!data.reminderEnabled || !data.reminderType) {
    return {
      ok: true,
      type: null,
      scheduledAt: null,
      dailyTime: null,
      timerMinutes: null,
    };
  }

  const now = new Date();

  if (data.reminderType === "timer") {
    const totalMinutes = (data.timerHours ?? 0) * 60 + (data.timerMinutes ?? 0);
    if (totalMinutes < 1) {
      return { ok: false, error: "Timer must be at least 1 minute." };
    }
    const target = new Date(now.getTime() + totalMinutes * 60_000);
    // D-07: Timer on a daily task fires once; only date-and-time/daily reminders repeat
    return {
      ok: true,
      type: "timer",
      scheduledAt: target.toISOString(),
      dailyTime: null,
      timerMinutes: totalMinutes,
    };
  }

  if (data.reminderType === "datetime") {
    if (!data.scheduledLocalDateTime) {
      return { ok: false, error: "Please select a date and time." };
    }
    const [datePart, timePart] = data.scheduledLocalDateTime.split("T");
    if (!datePart || !timePart) {
      return { ok: false, error: "Please select a valid date and time." };
    }
    const target = zonedDateTimeToUtc(datePart, timePart.slice(0, 5), tz);
    if (target.getTime() <= now.getTime()) {
      return { ok: false, error: "Reminder date and time must be in the future." };
    }
    return {
      ok: true,
      type: "datetime",
      scheduledAt: target.toISOString(),
      dailyTime: null,
      timerMinutes: null,
    };
  }

  // Daily reminder at fixed local wall-clock time
  if (!data.isRepetitive) {
    return { ok: false, error: "Daily reminders require Repeat Daily to be enabled." };
  }
  if (!data.dailyTime) {
    return { ok: false, error: "Please choose a daily reminder time." };
  }
  const hhmm = data.dailyTime.slice(0, 5);
  return {
    ok: true,
    type: "daily",
    scheduledAt: nextOccurrence(hhmm, tz, now),
    dailyTime: `${hhmm}:00`,
    timerMinutes: null,
  };
}

export async function createTaskAction(
  input: TaskSaveInput
): Promise<ActionResult<{ taskId: string }>> {
  const parsed = taskFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task details." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "SESSION_EXPIRED" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("user_id", user.id)
    .maybeSingle<{ timezone: string }>();

  const tz = normalizeTimeZone(parsed.data.timezone ?? profile?.timezone);
  const today = getTodayInTimeZone(tz);
  const schedule = resolveReminderSchedule(parsed.data, tz);
  if (!schedule.ok) {
    return { ok: false, error: schedule.error };
  }

  const { data: taskId, error } = await supabase.rpc("create_task_with_reminder", {
    p_name: parsed.data.name,
    p_is_repetitive: parsed.data.isRepetitive,
    p_repeat_start_date: parsed.data.isRepetitive ? today : null,
    p_reminder_enabled: parsed.data.reminderEnabled && schedule.type !== null,
    p_reminder_type: schedule.type,
    p_scheduled_at: schedule.scheduledAt,
    p_daily_time: schedule.dailyTime,
    p_timer_minutes: schedule.timerMinutes,
  });

  if (error || !taskId) {
    return { ok: false, error: "Could not save your task. Please try again." };
  }

  revalidatePath("/app");
  return { ok: true, message: "Task added.", data: { taskId: String(taskId) } };
}

export async function updateTaskAction(
  input: TaskSaveInput
): Promise<ActionResult> {
  if (!input.id) {
    return { ok: false, error: "Task ID is missing." };
  }

  const parsed = taskFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task details." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "SESSION_EXPIRED" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("user_id", user.id)
    .maybeSingle<{ timezone: string }>();

  const tz = normalizeTimeZone(parsed.data.timezone ?? profile?.timezone);
  const today = getTodayInTimeZone(tz);
  const schedule = resolveReminderSchedule(parsed.data, tz);
  if (!schedule.ok) {
    return { ok: false, error: schedule.error };
  }

  const { data: updated, error } = await supabase.rpc("update_task_with_reminder", {
    p_task_id: input.id,
    p_name: parsed.data.name,
    p_is_repetitive: parsed.data.isRepetitive,
    p_today: today,
    p_reminder_enabled: parsed.data.reminderEnabled && schedule.type !== null,
    p_reminder_type: schedule.type,
    p_scheduled_at: schedule.scheduledAt,
    p_daily_time: schedule.dailyTime,
    p_timer_minutes: schedule.timerMinutes,
  });

  if (error || !updated) {
    return { ok: false, error: "Could not update this task. Please try again." };
  }

  revalidatePath("/app");
  return { ok: true, message: "Task updated." };
}

export async function deleteTaskAction(taskId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "SESSION_EXPIRED" };
  }

  // Child rows (completion_history, reminders) cascade on delete
  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "Could not delete task. Please try again." };
  }

  revalidatePath("/app");
  return { ok: true, message: "Task deleted." };
}

export async function setCompletionAction(
  taskId: string,
  done: boolean,
  clientTimezone?: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "SESSION_EXPIRED" };
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("id, user_id, is_repetitive, longest_streak")
    .eq("id", taskId)
    .eq("user_id", user.id)
    .maybeSingle<{
      id: string;
      user_id: string;
      is_repetitive: boolean;
      longest_streak: number;
    }>();

  if (!task) {
    return { ok: false, error: "Task not found." };
  }

  if (task.is_repetitive) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("timezone")
      .eq("user_id", user.id)
      .maybeSingle<{ timezone: string }>();

    const tz = normalizeTimeZone(clientTimezone ?? profile?.timezone);
    const today = getTodayInTimeZone(tz);

    if (done) {
      const { error: insertErr } = await supabase
        .from("completion_history")
        .upsert(
          { task_id: task.id, user_id: user.id, completion_date: today },
          { onConflict: "task_id,completion_date", ignoreDuplicates: true }
        );
      if (insertErr) {
        return { ok: false, error: "Could not save completion. Please retry." };
      }

      // Cancel pending one-time (timer/datetime) reminders on completion; keep daily reminders active (D-06/D-07)
      await supabase
        .from("reminders")
        .update({ enabled: false })
        .eq("task_id", task.id)
        .eq("user_id", user.id)
        .in("type", ["timer", "datetime"]);
    } else {
      const { error: delErr } = await supabase
        .from("completion_history")
        .delete()
        .eq("task_id", task.id)
        .eq("user_id", user.id)
        .eq("completion_date", today);
      if (delErr) {
        return { ok: false, error: "Could not update completion. Please retry." };
      }
    }

    // Recompute longest streak from history
    const { data: allRows } = await supabase
      .from("completion_history")
      .select("completion_date")
      .eq("task_id", task.id)
      .eq("user_id", user.id)
      .order("completion_date", { ascending: true });

    const newBest = longestStreak((allRows ?? []).map((r) => r.completion_date));
    await supabase
      .from("tasks")
      .update({
        is_completed: done,
        completed_at: done ? new Date().toISOString() : null,
        longest_streak: newBest,
      })
      .eq("id", task.id)
      .eq("user_id", user.id);
  } else {
    const { error: updateErr } = await supabase
      .from("tasks")
      .update({
        is_completed: done,
        completed_at: done ? new Date().toISOString() : null,
      })
      .eq("id", task.id)
      .eq("user_id", user.id);

    if (updateErr) {
      return { ok: false, error: "Could not save completion. Please retry." };
    }

    // REM-05: Completing a one-time task cancels pending reminders
    if (done) {
      await supabase
        .from("reminders")
        .update({ enabled: false })
        .eq("task_id", task.id)
        .eq("user_id", user.id);
    }
  }

  revalidatePath("/app");
  return { ok: true };
}
