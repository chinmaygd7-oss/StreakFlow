import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getTodayInTimeZone, normalizeTimeZone } from "@/lib/dates";
import { enrichTasks, sortTasksForDashboard } from "@/lib/streaks";

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Service not configured" }, { status: 503 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tzParam = request.nextUrl.searchParams.get("tz");

  const [profileRes, tasksRes, historyRes, remindersRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id, full_name, email, theme, timezone, created_at")
      .eq("user_id", user.id)
      .maybeSingle(),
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

  const timezone = normalizeTimeZone(tzParam ?? profileRes.data?.timezone);
  const today = getTodayInTimeZone(timezone);

  const enriched = sortTasksForDashboard(
    enrichTasks(
      tasksRes.data ?? [],
      historyRes.data ?? [],
      remindersRes.data ?? [],
      today
    )
  );

  return NextResponse.json({
    today,
    timezone,
    profile: profileRes.data,
    tasks: enriched,
  });
}
