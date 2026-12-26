import React, { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getTodayInTimeZone, normalizeTimeZone } from "@/lib/dates";
import { enrichTasks, sortTasksForDashboard } from "@/lib/streaks";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import type {
  CompletionHistoryRow,
  Profile,
  ReminderRow,
  TaskRow,
} from "@/types/database";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [profileRes, tasksRes, historyRes, remindersRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id, full_name, email, theme, timezone, created_at")
      .eq("user_id", user.id)
      .maybeSingle<Profile>(),
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("completion_history")
      .select("*")
      .eq("user_id", user.id)
      .order("completion_date", { ascending: false }),
    supabase.from("reminders").select("*").eq("user_id", user.id),
  ]);

  const fallbackName =
    typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim().slice(0, 80)
      : (user.email ?? "User").split("@")[0] ?? "User";

  const profile: Profile = profileRes.data ?? {
    user_id: user.id,
    full_name: fallbackName,
    email: user.email ?? "",
    theme: "system",
    timezone: "UTC",
    created_at: new Date().toISOString(),
  };

  const timezone = normalizeTimeZone(profile.timezone);
  const today = getTodayInTimeZone(timezone);

  const enriched = sortTasksForDashboard(
    enrichTasks(
      (tasksRes.data ?? []) as TaskRow[],
      (historyRes.data ?? []) as CompletionHistoryRow[],
      (remindersRes.data ?? []) as ReminderRow[],
      today
    )
  );

  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-bg text-sm text-muted">
          Loading your dashboard...
        </div>
      }
    >
      <DashboardClient
        initialProfile={profile}
        initialTasks={enriched}
        initialToday={today}
      />
    </Suspense>
  );
}
