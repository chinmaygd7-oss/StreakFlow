"use server";

import { createClient } from "@/lib/supabase/server";
import { nextOccurrence } from "@/lib/dates";
import {
  pushSubscriptionSchema,
  themeSchema,
  timezoneSchema,
} from "@/lib/validation";
import type { ActionResult, ThemePreference } from "@/types/database";

export async function saveThemeAction(theme: ThemePreference): Promise<ActionResult> {
  const parsed = themeSchema.safeParse(theme);
  if (!parsed.success) {
    return { ok: false, error: "Invalid theme preference." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    // Signed-out users persist theme in localStorage (THM-03)
    return { ok: true };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ theme: parsed.data })
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "Could not save theme preference." };
  }
  return { ok: true };
}

export async function saveTimezoneAction(timezone: string): Promise<ActionResult> {
  const parsed = timezoneSchema.safeParse(timezone);
  if (!parsed.success) {
    return { ok: false, error: "Invalid timezone." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "SESSION_EXPIRED" };
  }

  const { data: existing } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("user_id", user.id)
    .maybeSingle<{ timezone: string }>();

  if (existing?.timezone === parsed.data) {
    return { ok: true };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ timezone: parsed.data })
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "Could not update timezone." };
  }

  // Per PRD edge cases: daily reminders follow the new local time
  const { data: dailyReminders } = await supabase
    .from("reminders")
    .select("id, daily_time")
    .eq("user_id", user.id)
    .eq("type", "daily")
    .eq("enabled", true);

  for (const rem of dailyReminders ?? []) {
    if (!rem.daily_time) continue;
    await supabase
      .from("reminders")
      .update({ scheduled_at: nextOccurrence(rem.daily_time, parsed.data) })
      .eq("id", rem.id)
      .eq("user_id", user.id);
  }

  return { ok: true };
}

export async function savePushSubscriptionAction(input: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<ActionResult> {
  const parsed = pushSubscriptionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid push subscription payload." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "SESSION_EXPIRED" };
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth_key: parsed.data.keys.auth,
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    return { ok: false, error: "Could not store notification subscription." };
  }

  return { ok: true, message: "Notifications enabled for this browser." };
}
