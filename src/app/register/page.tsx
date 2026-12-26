import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Create an Account",
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create an Account"
      subtitle="Start tracking your tasks and daily streaks across every device."
      supabaseConfigured={isSupabaseConfigured()}
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-accent underline-offset-4 hover:underline"
          >
            Login
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
