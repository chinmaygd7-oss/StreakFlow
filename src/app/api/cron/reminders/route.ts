import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeCompareSecret } from "@/lib/crypto";
import { getTodayInTimeZone, nextOccurrence } from "@/lib/dates";
import { sendWebPush } from "@/lib/push";
import { isSupabaseAdminConfigured, isVapidConfigured } from "@/lib/env";

interface ClaimedReminder {
  reminder_id: string;
  task_id: string;
  user_id: string;
  task_name: string;
  is_repetitive: boolean;
  is_completed: boolean;
  reminder_type: "timer" | "datetime" | "daily";
  scheduled_at: string;
  daily_time: string | null;
  retry_count: number;
  timezone: string;
}

const MAX_RETRIES = 3;
const ONE_TIME_OVERDUE_MS = 24 * 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

  if (!safeCompareSecret(token, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured" }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: claimed, error: claimError } = await admin.rpc("claim_due_reminders", {
    p_limit: 50,
  });

  if (claimError) {
    return NextResponse.json({ error: "Failed to claim reminders" }, { status: 500 });
  }

  const reminders = (claimed ?? []) as ClaimedReminder[];
  const now = new Date();
  let sentCount = 0;
  let skippedCount = 0;
  let disabledCount = 0;
  let deletedSubsCount = 0;

  for (const r of reminders) {
    const scheduledMs = new Date(r.scheduled_at).getTime();

    // PRD: A one-time reminder more than 24 hours overdue is disabled without sending
    if (!r.daily_time && now.getTime() - scheduledMs > ONE_TIME_OVERDUE_MS) {
      await admin
        .from("reminders")
        .update({ enabled: false, retry_count: 0 })
        .eq("id", r.reminder_id);
      disabledCount++;
      continue;
    }

    // Check whether task is already completed today (D-06: daily task already done skips reminder)
    let doneToday = r.is_completed;
    if (r.is_repetitive) {
      const today = getTodayInTimeZone(r.timezone, now);
      const { data: historyRow } = await admin
        .from("completion_history")
        .select("id")
        .eq("task_id", r.task_id)
        .eq("completion_date", today)
        .maybeSingle();
      doneToday = Boolean(historyRow);
    }

    let pushSucceeded = true;

    if (doneToday) {
      skippedCount++;
    } else if (isVapidConfigured()) {
      const { data: subs } = await admin
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth_key")
        .eq("user_id", r.user_id);

      if (subs && subs.length > 0) {
        let anyDelivered = false;
        let hadTemporaryFailure = false;

        for (const sub of subs) {
          const result = await sendWebPush(sub, {
            title: "StreakFlow Reminder",
            body: r.task_name,
            taskId: r.task_id,
            url: `/app?highlight=${encodeURIComponent(r.task_id)}`,
            tag: `streakflow-${r.task_id}`,
          });

          if (result.ok) {
            anyDelivered = true;
          } else if (result.shouldDelete) {
            // 404 or 410 removes dead subscription
            await admin.from("push_subscriptions").delete().eq("id", sub.id);
            deletedSubsCount++;
          } else {
            hadTemporaryFailure = true;
          }
        }

        if (anyDelivered) {
          sentCount++;
        } else if (hadTemporaryFailure) {
          pushSucceeded = false;
        }
      }
    }

    if (!pushSucceeded && r.retry_count + 1 < MAX_RETRIES) {
      // Retry temporary failures up to 3 times (backoff 1 minute)
      await admin
        .from("reminders")
        .update({
          retry_count: r.retry_count + 1,
          scheduled_at: new Date(now.getTime() + 60_000).toISOString(),
        })
        .eq("id", r.reminder_id);
      continue;
    }

    // Reschedule daily reminders; disable one-time/timer reminders
    if (r.daily_time) {
      await admin
        .from("reminders")
        .update({
          scheduled_at: nextOccurrence(r.daily_time, r.timezone, now),
          last_sent_at: doneToday ? undefined : now.toISOString(),
          retry_count: 0,
        })
        .eq("id", r.reminder_id);
    } else {
      await admin
        .from("reminders")
        .update({
          enabled: false,
          last_sent_at: doneToday ? undefined : now.toISOString(),
          retry_count: 0,
        })
        .eq("id", r.reminder_id);
      disabledCount++;
    }
  }

  return NextResponse.json({
    processed: reminders.length,
    sent: sentCount,
    skipped: skippedCount,
    disabled: disabledCount,
    deletedSubscriptions: deletedSubsCount,
  });
}
