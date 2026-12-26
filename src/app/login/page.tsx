import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Login",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const params = await searchParams;
  const resetSuccess = params.reset === "success";

  return (
    <AuthShell
      title="Welcome Back"
      subtitle="Sign in to view your tasks and keep your streaks alive."
      supabaseConfigured={isSupabaseConfigured()}
      footer={
        <>
          New to StreakFlow?{" "}
          <Link
            href="/register"
            className="font-semibold text-accent underline-offset-4 hover:underline"
          >
            Create an Account
          </Link>
        </>
      }
    >
      <LoginForm resetSuccess={resetSuccess} />
    </AuthShell>
  );
}
