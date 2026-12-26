import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { VerifyForm } from "@/components/auth/VerifyForm";
import { isSupabaseConfigured } from "@/lib/env";
import { maskEmail } from "@/lib/validation";
import type { OtpPurpose } from "@/types/database";

export const metadata: Metadata = {
  title: "Verify Email",
};

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    purpose?: string;
    remember?: string;
    notice?: string;
  }>;
}) {
  const params = await searchParams;
  const email = (params.email ?? "").trim().toLowerCase();
  if (!email) {
    redirect("/login");
  }

  const purpose: OtpPurpose =
    params.purpose === "login" || params.purpose === "recovery"
      ? params.purpose
      : "signup";
  const rememberMe = params.remember === "1";

  const title =
    purpose === "recovery"
      ? "Enter Recovery Code"
      : purpose === "login"
      ? "Check Your Email"
      : "Verify Your Email";

  const subtitle = `Enter the 6-digit code sent to ${maskEmail(email)}.`;

  return (
    <AuthShell
      title={title}
      subtitle={subtitle}
      supabaseConfigured={isSupabaseConfigured()}
      footer={
        <Link
          href="/login"
          className="font-semibold text-accent underline-offset-4 hover:underline"
        >
          Back to Login
        </Link>
      }
    >
      <VerifyForm
        email={email}
        purpose={purpose}
        rememberMe={rememberMe}
        unverifiedNotice={params.notice === "unverified"}
      />
    </AuthShell>
  );
}
