import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { RECOVERY_COOKIE } from "@/lib/cookies";
import { verifyRecoveryToken } from "@/lib/crypto";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Reset Password",
};

export default async function ResetPasswordPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const cookieStore = await cookies();
  const recoveryToken = cookieStore.get(RECOVERY_COOKIE)?.value;
  const supabase = await createClient(false);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Reachable ONLY after verifying a recovery OTP code
  if (!user || !verifyRecoveryToken(recoveryToken, user.id)) {
    redirect("/forgot-password");
  }

  return (
    <AuthShell
      title="Set New Password"
      subtitle="Choose a strong new password. All existing sessions will be signed out."
      supabaseConfigured
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
