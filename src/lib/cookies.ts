export const REMEMBER_COOKIE = "sf_remember";
export const RECOVERY_COOKIE = "sf_recovery_verified";
export const REMEMBER_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const RECOVERY_MAX_AGE_SECONDS = 60 * 10; // 10 minutes
export const THEME_STORAGE_KEY = "streakflow-theme";
export const COLOR_SCHEME_STORAGE_KEY = "color-scheme";

export function isSecureCookieEnv(): boolean {
  return process.env.NODE_ENV === "production";
}
