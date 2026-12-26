import { z } from "zod";
import { isValidTimeZone } from "./dates";

export const fullNameSchema = z
  .string()
  .trim()
  .min(1, "Please enter your full name.")
  .max(80, "Name must be 80 characters or fewer.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address.");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long.")
  .max(128, "Password is too long.")
  .refine((v) => /[A-Za-z]/.test(v), "Password must include at least one letter.")
  .refine((v) => /\d/.test(v), "Password must include at least one number.");

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Please enter the 6-digit verification code.");

export const otpPurposeSchema = z.enum(["signup", "login", "recovery"]);

export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    timezone: z.string().optional(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const loginPasswordSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Please enter your password."),
  rememberMe: z.boolean().default(false),
});

export const requestOtpSchema = z.object({
  email: emailSchema,
  purpose: otpPurposeSchema,
  rememberMe: z.boolean().optional(),
});

export const verifyOtpSchema = z.object({
  email: emailSchema,
  code: otpCodeSchema,
  purpose: otpPurposeSchema,
  rememberMe: z.boolean().optional(),
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const reminderTypeSchema = z.enum(["timer", "datetime", "daily"]);

export const taskFormSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z
      .string()
      .trim()
      .min(1, "Please enter a task name.")
      .max(100, "Task name must be 100 characters or fewer."),
    isRepetitive: z.boolean(),
    reminderEnabled: z.boolean(),
    reminderType: reminderTypeSchema.optional().nullable(),
    timerHours: z.number().int().min(0).max(168).optional(),
    timerMinutes: z.number().int().min(0).max(59).optional(),
    scheduledLocalDateTime: z.string().optional().nullable(),
    dailyTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, "Use HH:MM format.")
      .optional()
      .nullable(),
    timezone: z
      .string()
      .refine((tz) => isValidTimeZone(tz), "Invalid time zone.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.reminderEnabled) return;
    if (!data.reminderType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please choose a reminder type.",
        path: ["reminderType"],
      });
      return;
    }

    if (data.reminderType === "timer") {
      const totalMinutes = (data.timerHours ?? 0) * 60 + (data.timerMinutes ?? 0);
      if (totalMinutes < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Timer must be at least 1 minute.",
          path: ["timerMinutes"],
        });
      }
    }

    if (data.reminderType === "datetime") {
      if (!data.scheduledLocalDateTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please select a date and time.",
          path: ["scheduledLocalDateTime"],
        });
      }
    }

    if (data.reminderType === "daily") {
      if (!data.isRepetitive) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Daily reminders are only available for daily tasks.",
          path: ["reminderType"],
        });
      }
      if (!data.dailyTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please choose a daily reminder time.",
          path: ["dailyTime"],
        });
      }
    }
  });

export const themeSchema = z.enum(["light", "dark", "system"]);

export const timezoneSchema = z
  .string()
  .refine((tz) => isValidTimeZone(tz), "Invalid IANA timezone.");

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().startsWith("https://"),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  if (!local || !domain) return email;
  if (local.length <= 2) {
    return `${local[0] ?? "*"}*@${domain}`;
  }
  return `${local.slice(0, 2)}${"*".repeat(Math.min(local.length - 2, 5))}@${domain}`;
}
