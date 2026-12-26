<<<<<<< HEAD
# StreakFlow Web

**Your tasks. Your streaks. Your progress.**

StreakFlow Web is a full-stack personal to-do list, daily streak tracker, and reminder web application built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Supabase (Auth + Postgres + RLS)**, and **Web Push**.

It preserves StreakFlow's core two-screen horizontal swipe workflow (**Streaks** on the left, **To-do List** on the right as the default start screen), light/dark theming, daily repetition rules, and honest reminder system — while adding real email-verified accounts, password login, Email OTP login, password recovery, Remember Me (30-day session vs. browser session), and cross-device persistence.

---

## Features

- **Authentication & Accounts**
  - Registration with full name (1–80 chars), email, password (8+ chars, letter & number), and confirm password.
  - Real 6-digit email OTP verification (auto-advance, backspace, arrow keys, full paste, `autocomplete="one-time-code"`).
  - Neutral responses on duplicate registration and forgot-password requests (prevents account enumeration).
  - Server-side 5-attempt OTP limit & 60-second resend cooldown enforced via the `auth_attempts` table.
  - Login with email/password or Email OTP (never creates a new account).
  - Complete Forgot Password → Verify Recovery Code → Reset Password flow that signs out all existing sessions.
  - **Remember Me**: 30 days renewed on use when checked; browser-session cookie when unchecked.
  - Logout removes the current browser's push subscription without deleting any saved tasks or streaks.
- **Personalized Dashboard (`/app`)**
  - Greeting using the registered user's name (e.g., `Hello, Rahul!`) and local date.
  - Pending tasks listed above completed ones; optimistic completion toggle with rollback on failure.
  - Add/Edit task form (bottom sheet on mobile, centered modal on desktop) with Repeat Daily and conditional Reminder controls.
  - Delete confirmation dialog with safe default focus on Cancel.
  - Offline banner blocking edits while disconnected.
- **Daily Streaks**
  - Pure calendar-date streak engine using each user's IANA timezone (DST-safe).
  - Current streak stays intact while today is open; resets to 0 after missing an entire calendar day; best streak is preserved.
  - Mon–Sun current week strip with distinct indicators: completed, missed, pending today, upcoming, and not tracked yet.
  - Switching a task from daily → one-time hides its history without deleting it; switching one-time → daily starts tracking from today (and counts today if already done).
- **Horizontal Swipe Navigation**
  - Streaks sits left of Tasks; swiping right from Tasks opens Streaks, swiping left returns to Tasks.
  - Two clickable indicator dots, desktop tabs & arrow buttons, and Left/Right arrow keyboard shortcuts.
  - Both screens stay mounted so scroll position and task state survive switching.
- **Reminders & Web Push**
  - Timer (hours & minutes, min 1 min), specific future date & time, and daily wall-clock time (for repetitive tasks).
  - Permission is requested only after saving the first reminder, following a clear explanation dialog.
  - `POST /api/cron/reminders` claims due reminders atomically (`FOR UPDATE SKIP LOCKED`), skips completed daily tasks, deletes 404/410 push subscriptions, disables one-time reminders >24h overdue, and retries temporary failures up to 3 times.
  - In-tab reminder chime (Web Audio API) and click-to-highlight routing (`?highlight=<taskId>`).
- **Light & Dark Mode**
  - Exact StreakFlow palette (`#FAFAFC`/`#F1EEFF`/`#4F46E5`/`#C2410C` in light, `#121214`/`#222226`/`#A5B4FC`/`#FB923C` in dark).
  - Top-right toggle on every page synced to `localStorage`, system preference, and the user's Supabase profile.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, Framer Motion |
| Server | Next.js Server Actions & Route Handlers, Zod validation |
| Database & Auth | Supabase Postgres + Auth (`@supabase/ssr` cookies, strict RLS) |
| Email Delivery | Custom SMTP in Supabase Auth (Brevo or Resend) |
| Reminders | Service Worker (`public/sw.js`), Web Push (`web-push` + VAPID), `pg_cron` + `pg_net` |
| Testing | Vitest (unit tests) & Playwright (end-to-end checks) |

---

## Environment Variables

Copy `.env.example` to `.env.local` for local development (never commit `.env.local`):

| Variable | Exposure | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server secret | Used only for `auth_attempts` enforcement, global sign-out on reset, and cron reminder dispatch |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public | Generated VAPID public key for browser push subscription |
| `VAPID_PRIVATE_KEY` | Server secret | Generated VAPID private key for signing Web Push requests |
| `VAPID_SUBJECT` | Server secret | Contact URI such as `mailto:you@example.com` |
| `CRON_SECRET` | Server secret | Random secret protecting `POST /api/cron/reminders` |
| `NEXT_PUBLIC_SITE_URL` | Public | Deployed public URL (e.g., `https://streakflow.vercel.app`) |

Generate VAPID keys and `CRON_SECRET` in one command:

```bash
npm run keys:generate
```

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Fill in your Supabase and VAPID environment variables
npm run dev
```

Visit `http://localhost:3000`.

### Scripts

- `npm run dev` — Start development server
- `npm run build` — Production build
- `npm run typecheck` — TypeScript check
- `npm run lint` — ESLint
- `npm test` — Run Vitest unit tests (streaks, dates, DST, validation, crypto)
- `npm run test:e2e` — Run Playwright end-to-end tests

---

## Deployment Guide (Supabase + Custom SMTP + Vercel)

1. **Create a Supabase project** and run [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) in the SQL Editor (or via `supabase db push`).
2. **Configure Custom SMTP (mandatory for public OTP delivery):**
   - Supabase's built-in mailer is restricted (~2 emails/hour, team only).
   - Connect a free transactional provider such as **Brevo** (300 emails/day free) or **Resend** in **Project Settings → Authentication → SMTP Settings**.
   - Verify your sender domain with SPF and DKIM records so OTP codes do not land in spam.
3. **Configure Auth OTP settings & Email Templates:**
   - Under **Authentication → Providers → Email**, enable **Confirm email**, set **OTP Length** to `6`, and **OTP Expiry** to `600` seconds (10 minutes).
   - Edit the **Confirm signup**, **Magic Link**, and **Reset Password** email templates to display the 6-digit code using `{{ .Token }}` instead of a clickable link.
4. **Generate VAPID keys & `CRON_SECRET`:**
   - Run `npm run keys:generate`.
5. **Deploy to Vercel:**
   - Import this repository into Vercel.
   - Add all environment variables listed above (marking secret keys as server-only).
   - Set `NEXT_PUBLIC_SITE_URL` to your live `https://...` URL and redeploy.
6. **Enable Background Reminder Cron (`pg_cron` + `pg_net`):**
   - Update placeholders in [`supabase/migrations/0002_cron_setup.sql`](supabase/migrations/0002_cron_setup.sql) with your live URL and `CRON_SECRET`, then execute it in Supabase SQL Editor.
   - It invokes `POST /api/cron/reminders` every minute with `Authorization: Bearer <CRON_SECRET>`.
7. **Verify T-01 through T-10** on the live URL using two separate accounts (including checking direct `GET /api/tasks/<otherUserTaskId>` returns `404`).

---

## Honest Reminder Limitations

StreakFlow calls these **notifications**, never guaranteed alarms:

| Situation | Expected Behaviour |
| --- | --- |
| Tab open | Notification plus a soft in-page chime (if browser permits audio) |
| Tab closed, browser running | Push notification with the system sound |
| Browser fully closed or device off | May arrive late or not at all |
| iPhone or iPad | Requires adding the site to the Home Screen (iOS 16.4+) |
| Silent or Focus mode | No sound will play |

---

## No Hardcoded Users or Fake Auth

StreakFlow never displays OTP codes on screen, never logs codes, and never falls back to simulated authentication. If Supabase environment variables are missing, the authentication pages show a clear setup notice instead of mocking accounts.
=======
# to-do-list
>>>>>>> 8f477bfd2fc97f754da1ae755a68d40d39d80f37
