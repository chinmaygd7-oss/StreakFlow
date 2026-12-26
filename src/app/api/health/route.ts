import { NextResponse } from "next/server";
import { isSupabaseConfigured, isVapidConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    supabaseConfigured: isSupabaseConfigured(),
    pushConfigured: isVapidConfigured(),
  });
}
