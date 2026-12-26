"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { COLOR_SCHEME_STORAGE_KEY } from "@/lib/cookies";
import { saveThemeAction } from "@/app/actions/preferences";
import type { ThemePreference } from "@/types/database";

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: "light" | "dark";
  toggleTheme: () => void;
  setThemePreference: (pref: ThemePreference, persistToAccount?: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: "system",
  resolved: "light",
  toggleTheme: () => {},
  setThemePreference: () => {},
});

function getSystemScheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyMetaColorScheme(content: "light" | "dark" | "light dark") {
  if (typeof document === "undefined") return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", content);
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  const syncFromStorage = useCallback(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    } catch {
      stored = null;
    }

    if (stored === "light" || stored === "dark") {
      setPreference(stored);
      setResolved(stored);
      applyMetaColorScheme(stored);
    } else {
      setPreference("system");
      setResolved(getSystemScheme());
      applyMetaColorScheme("light dark");
    }
  }, []);

  useEffect(() => {
    syncFromStorage();

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMqChange = () => {
      let stored: string | null = null;
      try {
        stored = window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
      } catch {
        stored = null;
      }
      if (stored !== "light" && stored !== "dark") {
        setResolved(mq.matches ? "dark" : "light");
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === COLOR_SCHEME_STORAGE_KEY) {
        syncFromStorage();
      }
    };

    mq.addEventListener("change", handleMqChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      mq.removeEventListener("change", handleMqChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, [syncFromStorage]);

  const setThemePreference = useCallback(
    (pref: ThemePreference, persistToAccount = true) => {
      setPreference(pref);
      const sys = getSystemScheme();

      if (pref === "system") {
        try {
          window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
        applyMetaColorScheme("light dark");
        setResolved(sys);
      } else {
        try {
          window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, pref);
        } catch {
          // ignore storage errors
        }
        applyMetaColorScheme(pref);
        setResolved(pref);
      }

      if (persistToAccount) {
        void saveThemeAction(pref).catch(() => {});
      }
    },
    []
  );

  // Two-state toggle per Modern Web Guidance:
  // If target matches current system preference, clear stored override so it reverts to system.
  const toggleTheme = useCallback(() => {
    const sys = getSystemScheme();
    const currentlyRendered: "light" | "dark" =
      preference === "system" ? sys : preference;
    const target: "light" | "dark" = currentlyRendered === "dark" ? "light" : "dark";
    const nextPref: ThemePreference = target === sys ? "system" : target;

    if (nextPref === "system") {
      try {
        window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
      } catch {
        // ignore
      }
      applyMetaColorScheme("light dark");
    } else {
      try {
        window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, nextPref);
      } catch {
        // ignore
      }
      applyMetaColorScheme(nextPref);
    }

    setPreference(nextPref);
    setResolved(target);
    // Persist the explicit rendered choice to the account so it follows across devices (THM-02)
    void saveThemeAction(target).catch(() => {});
  }, [preference]);

  return (
    <ThemeContext.Provider
      value={{ preference, resolved, toggleTheme, setThemePreference }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
