import { describe, expect, it } from "vitest";
import {
  maskEmail,
  otpCodeSchema,
  passwordSchema,
  registerSchema,
  taskFormSchema,
} from "@/lib/validation";
import { hashEmail, safeCompareSecret } from "@/lib/crypto";

describe("validation schemas", () => {
  it("enforces password complexity (8+ chars, letter + number)", () => {
    expect(passwordSchema.safeParse("short1").success).toBe(false);
    expect(passwordSchema.safeParse("onlyletters").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(false);
    expect(passwordSchema.safeParse("Streak123").success).toBe(true);
  });

  it("rejects mismatched confirmation passwords on registration", () => {
    const res = registerSchema.safeParse({
      fullName: "Rahul Sharma",
      email: "rahul@example.com",
      password: "Password1",
      confirmPassword: "Password2",
    });
    expect(res.success).toBe(false);
  });

  it("validates 6-digit numeric OTP codes", () => {
    expect(otpCodeSchema.safeParse("12345").success).toBe(false);
    expect(otpCodeSchema.safeParse("12345a").success).toBe(false);
    expect(otpCodeSchema.safeParse("042918").success).toBe(true);
  });

  it("validates task form & reminder rules", () => {
    // Valid minimal task
    expect(
      taskFormSchema.safeParse({
        name: "Read 20 pages",
        isRepetitive: false,
        reminderEnabled: false,
      }).success
    ).toBe(true);

    // Timer must be at least 1 minute
    expect(
      taskFormSchema.safeParse({
        name: "Stretch",
        isRepetitive: false,
        reminderEnabled: true,
        reminderType: "timer",
        timerHours: 0,
        timerMinutes: 0,
      }).success
    ).toBe(false);

    // Daily reminder requires repetitive task
    expect(
      taskFormSchema.safeParse({
        name: "Meditate",
        isRepetitive: false,
        reminderEnabled: true,
        reminderType: "daily",
        dailyTime: "07:30",
      }).success
    ).toBe(false);
  });

  it("masks emails safely for /verify display", () => {
    expect(maskEmail("rahul.sharma@example.com")).toBe("ra*****@example.com");
    expect(maskEmail("a@b.com")).toBe("a*@b.com");
  });
});

describe("crypto helpers", () => {
  it("hashes email case-insensitively and trims whitespace", () => {
    expect(hashEmail("  Rahul@Example.COM ")).toBe(hashEmail("rahul@example.com"));
  });

  it("performs constant-time secret comparison", () => {
    expect(safeCompareSecret("secret123", "secret123")).toBe(true);
    expect(safeCompareSecret("secret124", "secret123")).toBe(false);
    expect(safeCompareSecret(null, "secret123")).toBe(false);
  });
});
