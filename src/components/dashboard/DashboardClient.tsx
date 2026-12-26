"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BellOff,
  ChevronLeft,
  ChevronRight,
  Flame,
  Info,
  ListTodo,
  LogOut,
  Plus,
  WifiOff,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import { TaskCard } from "./TaskCard";
import { StreakCard } from "./StreakCard";
import { TaskModal, type TaskModalSubmitValues } from "./TaskModal";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import { NotificationPermissionDialog } from "./NotificationPermissionDialog";
import { logoutAction } from "@/app/actions/auth";
import {
  createTaskAction,
  deleteTaskAction,
  setCompletionAction,
  updateTaskAction,
} from "@/app/actions/tasks";
import {
  savePushSubscriptionAction,
  saveTimezoneAction,
} from "@/app/actions/preferences";
import { formatDashboardDate, getTodayInTimeZone } from "@/lib/dates";
import { sortTasksForDashboard } from "@/lib/streaks";
import {
  getNotificationSupportStatus,
  playNotificationChime,
  registerServiceWorker,
  showBrowserNotification,
  subscribeToWebPush,
  unsubscribeBrowserPush,
  type NotificationSupportStatus,
} from "@/lib/notifications";
import type { EnrichedTask, Profile } from "@/types/database";

interface DashboardClientProps {
  initialProfile: Profile;
  initialTasks: EnrichedTask[];
  initialToday: string;
}

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "there";
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

const NOTIF_PROMPTED_KEY = "streakflow-notif-explained";

export function DashboardClient({
  initialProfile,
  initialTasks,
  initialToday,
}: DashboardClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setThemePreference } = useTheme();
  const { showToast } = useToast();

  // D-04: Streaks = 0 (left), Tasks = 1 (right, default start screen)
  const [activeScreen, setActiveScreen] = useState<0 | 1>(1);
  const [tasks, setTasks] = useState<EnrichedTask[]>(initialTasks);
  const [today, setToday] = useState<string>(initialToday);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Modal / dialog states
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<EnrichedTask | null>(null);
  const [isSavingTask, setIsSavingTask] = useState(false);

  const [deletingTask, setDeletingTask] = useState<EnrichedTask | null>(null);
  const [isDeletingTask, setIsDeletingTask] = useState(false);

  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);

  // Notification states
  const [notifStatus, setNotifStatus] = useState<NotificationSupportStatus>("supported-default");
  const [notifDialogOpen, setNotifDialogOpen] = useState(false);
  const [showNotifLimits, setShowNotifLimits] = useState(false);
  const firedRemindersRef = useRef<Set<string>>(new Set());

  // Separate scroll containers so scroll position survives screen switching (NAV-04)
  const streaksScrollRef = useRef<HTMLDivElement>(null);
  const tasksScrollRef = useRef<HTMLDivElement>(null);

  // Touch/pointer swipe state
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);

  const firstName = useMemo(
    () => getFirstName(initialProfile.full_name),
    [initialProfile.full_name]
  );

  const dateLabel = useMemo(() => formatDashboardDate(today), [today]);

  const sortedTasks = useMemo(() => sortTasksForDashboard(tasks), [tasks]);
  const dailyTasks = useMemo(
    () => tasks.filter((t) => t.is_repetitive),
    [tasks]
  );

  // Restore saved account theme on mount (THM-02)
  useEffect(() => {
    if (initialProfile.theme === "light" || initialProfile.theme === "dark") {
      setThemePreference(initialProfile.theme, false);
    }
  }, [initialProfile.theme, setThemePreference]);

  // Sync browser IANA timezone with server & check notification support
  useEffect(() => {
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    void saveTimezoneAction(browserTz).catch(() => {});

    const status = getNotificationSupportStatus();
    setNotifStatus(status);
    void registerServiceWorker();

    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const highlightTask = useCallback((taskId: string) => {
    if (!taskId) return;
    setActiveScreen(1);
    setHighlightedTaskId(taskId);
    setTimeout(() => {
      const el = document.getElementById(`task-${taskId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 220);
    setTimeout(() => {
      setHighlightedTaskId((prev) => (prev === taskId ? null : prev));
    }, 2400);
  }, []);

  // Handle ?highlight=<taskId> from notification click or SW postMessage
  useEffect(() => {
    const paramId = searchParams.get("highlight");
    if (paramId) {
      highlightTask(paramId);
    }

    if ("serviceWorker" in navigator) {
      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === "STREAKFLOW_HIGHLIGHT_TASK" && event.data.taskId) {
          highlightTask(String(event.data.taskId));
        }
      };
      navigator.serviceWorker.addEventListener("message", handleMessage);
      return () => {
        navigator.serviceWorker.removeEventListener("message", handleMessage);
      };
    }
    return undefined;
  }, [searchParams, highlightTask]);

  // Refetch tasks from server (used on focus, after mutations, and at local midnight)
  const refetchTasks = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const res = await fetch(`/api/tasks?tz=${encodeURIComponent(tz)}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as {
        today?: string;
        tasks?: EnrichedTask[];
      };
      if (json.today) setToday(json.today);
      if (Array.isArray(json.tasks)) setTasks(json.tasks);
    } catch {
      // Keep current UI state; offline banner handles network drop
    }
  }, [router]);

  // Midnight rollover check every minute + refetch on window focus (STR-06)
  useEffect(() => {
    const checkDate = () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const current = getTodayInTimeZone(tz);
      if (current !== today) {
        setToday(current);
        void refetchTasks();
      }
    };

    const handleFocus = () => {
      checkDate();
      void refetchTasks();
    };

    const interval = setInterval(checkDate, 60_000);
    window.addEventListener("focus", handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [today, refetchTasks]);

  // Open-tab reminder watcher: plays chime + shows browser notification when due
  useEffect(() => {
    const checkDueReminders = () => {
      const now = Date.now();
      for (const task of tasks) {
        const rem = task.reminder;
        if (!rem || !rem.enabled || !rem.scheduled_at) continue;
        if (task.completedToday) continue;

        const key = `${rem.id}:${rem.scheduled_at}`;
        if (firedRemindersRef.current.has(key)) continue;

        const dueMs = new Date(rem.scheduled_at).getTime();
        if (Number.isNaN(dueMs)) continue;

        // Fire if due within the last 2 minutes
        if (dueMs <= now && now - dueMs < 120_000) {
          firedRemindersRef.current.add(key);
          playNotificationChime();
          showToast(`Reminder: ${task.name}`, "info", {
            actionLabel: "View",
            onAction: () => highlightTask(task.id),
            durationMs: 8000,
          });
          showBrowserNotification("StreakFlow Reminder", task.name, task.id, () =>
            highlightTask(task.id)
          );
        }
      }
    };

    const interval = setInterval(checkDueReminders, 15_000);
    return () => clearInterval(interval);
  }, [tasks, highlightTask, showToast]);

  // NAV-03: Left & right arrow keys switch screens when no input/modal is focused
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (taskModalOpen || deletingTask || notifDialogOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        setActiveScreen(0);
      } else if (e.key === "ArrowRight") {
        setActiveScreen(1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [taskModalOpen, deletingTask, notifDialogOpen]);

  // Touch/pointer swipe handlers (horizontal swipe on mobile/tablet)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY, active: false };
    setDragOffsetPx(0);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (!start.active) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        start.active = true;
      } else if (Math.abs(dy) > 12) {
        swipeStartRef.current = null;
        return;
      }
    }

    if (start.active) {
      // Gentle resistance at edges
      if ((activeScreen === 0 && dx > 0) || (activeScreen === 1 && dx < 0)) {
        setDragOffsetPx(dx * 0.25);
      } else {
        setDragOffsetPx(dx);
      }
    }
  };

  const handleTouchEnd = () => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (start?.active) {
      // Swiping RIGHT (positive dx) on Tasks (1) opens Streaks (0)
      if (activeScreen === 1 && dragOffsetPx > 55) {
        setActiveScreen(0);
      }
      // Swiping LEFT (negative dx) on Streaks (0) returns to Tasks (1)
      else if (activeScreen === 0 && dragOffsetPx < -55) {
        setActiveScreen(1);
      }
    }
    setDragOffsetPx(0);
  };

  const handleEnableNotifications = async () => {
    setNotifDialogOpen(false);
    if (!("Notification" in window)) {
      setNotifStatus("unsupported");
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      setNotifStatus("supported-granted");
      const subResult = await subscribeToWebPush();
      if (subResult.ok) {
        const saved = await savePushSubscriptionAction({
          endpoint: subResult.endpoint,
          keys: subResult.keys,
        });
        if (saved.ok) {
          showToast("Notifications enabled for this browser.", "success");
        } else {
          showToast(saved.error ?? "Could not save notification settings.", "error");
        }
      } else {
        showToast(subResult.error, "info");
      }
    } else if (permission === "denied") {
      setNotifStatus("supported-denied");
      showToast(
        "Notifications are blocked. Tasks still work normally.",
        "info"
      );
    }
  };

  const maybePromptForNotifications = () => {
    const status = getNotificationSupportStatus();
    setNotifStatus(status);
    if (status === "supported-granted" || status === "supported-denied" || status === "unsupported") {
      return;
    }
    try {
      if (window.localStorage.getItem(NOTIF_PROMPTED_KEY) === "1") {
        return;
      }
      window.localStorage.setItem(NOTIF_PROMPTED_KEY, "1");
    } catch {
      // proceed to show dialog
    }
    setNotifDialogOpen(true);
  };

  const handleSaveTask = async (values: TaskModalSubmitValues): Promise<string | null> => {
    if (!isOnline) {
      return "You are offline. Reconnect to save changes.";
    }

    setIsSavingTask(true);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

    try {
      const payload = {
        ...values,
        timezone: tz,
      };
      const res = values.id
        ? await updateTaskAction(payload)
        : await createTaskAction(payload);

      if (!res.ok) {
        if (res.error === "SESSION_EXPIRED") {
          router.replace("/login");
          return "Session expired. Redirecting to login...";
        }
        return res.error ?? "Could not save task.";
      }

      setTaskModalOpen(false);
      setEditingTask(null);
      showToast(values.id ? "Task updated." : "Task added.", "success");
      await refetchTasks();

      // REM-06: Ask for notification permission only when the first reminder is saved
      if (values.reminderEnabled) {
        maybePromptForNotifications();
      }

      return null;
    } finally {
      setIsSavingTask(false);
    }
  };

  const handleToggleComplete = async (task: EnrichedTask) => {
    if (!isOnline) {
      showToast("You are offline. Changes are blocked until you reconnect.", "error");
      return;
    }

    const previousTasks = tasks;
    const nextDone = !task.completedToday;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== task.id) return t;
        const delta = t.is_repetitive
          ? nextDone
            ? 1
            : -1
          : 0;
        const optimisticStreak = t.is_repetitive
          ? Math.max(0, t.currentStreak + delta)
          : 0;
        return {
          ...t,
          completedToday: nextDone,
          is_completed: nextDone,
          currentStreak: optimisticStreak,
          bestStreak: t.is_repetitive
            ? Math.max(t.bestStreak, optimisticStreak)
            : 0,
        };
      })
    );

    const res = await setCompletionAction(task.id, nextDone, tz);
    if (!res.ok) {
      // Roll back on failure (TASK-06)
      setTasks(previousTasks);
      if (res.error === "SESSION_EXPIRED") {
        router.replace("/login");
        return;
      }
      showToast(res.error ?? "Failed to update task. Please retry.", "error");
      return;
    }

    await refetchTasks();
  };

  const handleConfirmDelete = async () => {
    if (!deletingTask) return;
    if (!isOnline) {
      showToast("You are offline. Reconnect to delete tasks.", "error");
      setDeletingTask(null);
      return;
    }

    setIsDeletingTask(true);
    const target = deletingTask;
    const res = await deleteTaskAction(target.id);
    setIsDeletingTask(false);
    setDeletingTask(null);

    if (!res.ok) {
      if (res.error === "SESSION_EXPIRED") {
        router.replace("/login");
        return;
      }
      showToast(res.error ?? "Could not delete task.", "error");
      return;
    }

    setTasks((prev) => prev.filter((t) => t.id !== target.id));
    showToast("Task deleted.", "success");
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    const endpoint = await unsubscribeBrowserPush();
    await logoutAction(endpoint);
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      {/* Top App Header */}
      <header className="sticky top-0 z-20 border-b border-border/70 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[720px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo size={32} showWordmark />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              aria-label="Log out"
              title="Log out"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm font-medium text-fg transition-colors hover:bg-card-hover disabled:opacity-60 sm:px-4"
            >
              <LogOut className="h-4 w-4 text-muted" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Container (up to 720px on desktop) */}
      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-4 pb-6 pt-5 sm:px-6">
        {/* Offline Banner */}
        {!isOnline && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2.5 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>You are offline. Changes are blocked until you reconnect.</span>
          </div>
        )}

        {/* Personalized Greeting + Date + Desktop Switcher */}
        <section aria-label="Dashboard header" className="mb-5">
          <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Hello, {firstName}!
          </h1>
          <p className="mt-1 text-sm text-muted">
            Here are your tasks for today.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-fg/85">{dateLabel}</p>

            {/* Desktop Tabs + Arrow Buttons (NAV-02) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveScreen(0)}
                disabled={activeScreen === 0}
                aria-label="Previous screen: Streaks"
                className="hidden h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-fg transition-colors hover:bg-card-hover disabled:opacity-35 lg:inline-flex"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div
                role="tablist"
                aria-label="Dashboard screens"
                className="inline-flex rounded-full border border-border bg-card p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeScreen === 0}
                  onClick={() => setActiveScreen(0)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
                    activeScreen === 0
                      ? "bg-streak text-white shadow-sm"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  Streaks
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeScreen === 1}
                  onClick={() => setActiveScreen(1)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
                    activeScreen === 1
                      ? "bg-accent text-accent-fg shadow-sm"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  <ListTodo className="h-3.5 w-3.5" aria-hidden="true" />
                  Tasks
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveScreen(1)}
                disabled={activeScreen === 1}
                aria-label="Next screen: Tasks"
                className="hidden h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-fg transition-colors hover:bg-card-hover disabled:opacity-35 lg:inline-flex"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Honest Notification Status Banner (REM-07) */}
        {(notifStatus === "supported-denied" || notifStatus === "unsupported" || notifStatus === "ios-needs-homescreen") && (
          <div className="mb-4 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted">
            <div className="flex items-start gap-2.5">
              <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-streak" aria-hidden="true" />
              <div className="flex-1 leading-relaxed">
                {notifStatus === "supported-denied" && (
                  <span>
                    Browser notifications are blocked in your browser settings. Tasks
                    work normally; enable notifications for this site to receive alerts.
                  </span>
                )}
                {notifStatus === "ios-needs-homescreen" && (
                  <span>
                    On iPhone and iPad, add StreakFlow to your Home Screen (iOS 16.4+)
                    to receive push notifications.
                  </span>
                )}
                {notifStatus === "unsupported" && (
                  <span>
                    This browser does not support Web Notifications. Tasks and streaks
                    still work normally.
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowNotifLimits((p) => !p)}
                aria-label="Show notification limits"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-fg"
              >
                <Info className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {showNotifLimits && (
              <ul className="mt-2.5 space-y-1 border-t border-border pt-2.5 text-fg/85">
                <li>• Tab open: Notification plus chime (if audio is allowed)</li>
                <li>• Tab closed, browser running: Push notification with system sound</li>
                <li>• Browser fully closed or device off: May arrive late or not at all</li>
                <li>• Silent or focus mode: No sound</li>
              </ul>
            )}
          </div>
        )}

        {/* Two-Screen Horizontal Swipe Pager (Streaks left = 0, Tasks right = 1) */}
        <div
          className="relative flex-1 overflow-x-clip"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          <motion.div
            animate={{
              x: `calc(${activeScreen === 0 ? "0%" : "-50%"} + ${dragOffsetPx}px)`,
            }}
            transition={
              dragOffsetPx !== 0
                ? { duration: 0 }
                : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
            }
            className="flex w-[200%] items-start"
          >
            {/* SCREEN 0 (LEFT): DAILY STREAKS */}
            <section
              ref={streaksScrollRef}
              role="tabpanel"
              aria-label="Daily Streaks"
              aria-hidden={activeScreen !== 0}
              className="w-1/2 shrink-0 pr-1.5 sm:pr-2"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
                  <Flame className="h-4 w-4 text-streak" aria-hidden="true" />
                  Daily Streaks
                </h2>
                <span className="text-xs text-muted">
                  {dailyTasks.length}{" "}
                  {dailyTasks.length === 1 ? "habit" : "habits"}
                </span>
              </div>

              {dailyTasks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
                  <span className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-streak-soft text-streak">
                    <Flame className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold text-fg">
                    No daily streaks yet
                  </h3>
                  <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                    Turn on <strong>Repeat Daily</strong> when adding a task to start
                    building your streak.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTask(null);
                      setTaskModalOpen(true);
                    }}
                    className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Task
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {dailyTasks.map((task) => (
                    <StreakCard key={task.id} task={task} />
                  ))}
                  {/* Compact legend for STR-08 */}
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-streak" /> Completed
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-accent bg-accent-soft" /> Today
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-danger/40 bg-danger-soft" /> Missed
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-dashed border-border bg-surface" /> Upcoming
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* SCREEN 1 (RIGHT, DEFAULT): TO-DO LIST */}
            <section
              ref={tasksScrollRef}
              role="tabpanel"
              aria-label="To-do List"
              aria-hidden={activeScreen !== 1}
              className="w-1/2 shrink-0 pl-1.5 sm:pl-2"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
                  <ListTodo className="h-4 w-4 text-accent" aria-hidden="true" />
                  To-do List
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTask(null);
                    setTaskModalOpen(true);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg shadow-sm transition-opacity hover:opacity-90"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Task
                </button>
              </div>

              {sortedTasks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
                  <span className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <ListTodo className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold text-fg">
                    Your list is clear
                  </h3>
                  <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                    Add your first task to organize your day or start a daily streak.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTask(null);
                      setTaskModalOpen(true);
                    }}
                    className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Task
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {sortedTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        highlighted={highlightedTaskId === task.id}
                        onToggleComplete={handleToggleComplete}
                        onEdit={(t) => {
                          setEditingTask(t);
                          setTaskModalOpen(true);
                        }}
                        onDelete={(t) => setDeletingTask(t)}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </section>
          </motion.div>
        </div>

        {/* Bottom Page Indicator Dots (NAV-02) */}
        <nav
          aria-label="Screen indicators"
          className="mt-6 flex flex-col items-center gap-1.5"
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveScreen(0)}
              aria-label="Show Daily Streaks"
              aria-current={activeScreen === 0 ? "page" : undefined}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full"
            >
              <span
                className={`block rounded-full transition-all duration-200 ${
                  activeScreen === 0
                    ? "h-2.5 w-6 bg-streak"
                    : "h-2.5 w-2.5 bg-muted/40 hover:bg-muted/70"
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen(1)}
              aria-label="Show To-do List"
              aria-current={activeScreen === 1 ? "page" : undefined}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full"
            >
              <span
                className={`block rounded-full transition-all duration-200 ${
                  activeScreen === 1
                    ? "h-2.5 w-6 bg-accent"
                    : "h-2.5 w-2.5 bg-muted/40 hover:bg-muted/70"
                }`}
              />
            </button>
          </div>
          <p className="text-[11px] text-muted sm:hidden">
            {activeScreen === 1 ? "Swipe right for Streaks" : "Swipe left for Tasks"}
          </p>
        </nav>
      </main>

      {/* Add / Edit Task Modal (Bottom sheet on mobile, centered modal on desktop) */}
      <TaskModal
        open={taskModalOpen}
        editingTask={editingTask}
        isSaving={isSavingTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveTask}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        open={Boolean(deletingTask)}
        taskName={deletingTask?.name ?? ""}
        isDeleting={isDeletingTask}
        onCancel={() => setDeletingTask(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* First-reminder Notification Permission Explanation Dialog */}
      <NotificationPermissionDialog
        open={notifDialogOpen}
        isIosNeedsHomeScreen={notifStatus === "ios-needs-homescreen"}
        onEnable={handleEnableNotifications}
        onSkip={() => setNotifDialogOpen(false)}
      />
    </div>
  );
}
