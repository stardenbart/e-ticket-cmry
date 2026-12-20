# Status Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Tiket Saya with `/status`: owl slot, points, House share, Mon–Sat streak calendar with bonus, personal signed QR.

**Architecture:** Pure logic (streak, QR encoding) in small tested modules; one server loader builds the page data; server page + one client calendar component; proxy redirects old ticket URLs.

**Tech Stack:** Next.js 16 App Router, React 19, postgres.js, vitest, `qrcode`, `@noble/curves` Ed25519.

**Spec:** docs/superpowers/specs/2026-12-20-k3-status-page-design.md

## Global Constraints
- Dates are WIB calendar dates (`wibDate` in `src/lib/bk3n/points.ts`).
- Streak counts Mon–Sat; Sunday neither breaks nor extends.
- Placeholder numbers live in one constants block: bonus at every 7 counted days, milestone k pays `min(10*k, 30)`.
- Do not edit the mentor's ticket QR files (`src/lib/qr.ts`, `src/lib/qr-shared.ts`) or the ticket backend / scanner.
- Motion: transform/opacity only, reduced-motion fallback; only the today-star pop animates.
- Execution: inline by Claude (Dave: no subagents).

## Review Focus
- Today not done yet must not break the streak shown (streak counts up to yesterday).
- A Sunday gap between Saturday and Monday keeps the streak.
- Reloading Status must not award the same streak bonus twice (unique source+ref).
- A ticket QR token must not verify as a member QR (domain separation), and vice versa.
- Users with no linked NIK get no QR and a link to /profil, not a crash.

---

### Task 1: Streak logic — `src/lib/bk3n/streak.ts`, `tests/bk3n-streak.test.ts`
- `isStreakDay(ymd: string): boolean` (Mon–Sat).
- `currentStreak(active: Set<string>, today: string): number` — walks back over streak days; today counts if active, otherwise start from the previous streak day.
- `streakRuns(active: Set<string>): { start: string; length: number }[]`.
- `streakBonuses(runs): { start: string; k: number; points: number }[]`.
- Tests: Sat→Mon across Sunday continues; missing Tuesday resets; today not active keeps yesterday's streak; 14-day run yields k=1,2 with 10, 20.

### Task 2: Member QR — `src/lib/bk3n/member-qr-shared.ts`, `src/lib/bk3n/member-qr.ts`, `tests/bk3n-member-qr.test.ts`
- Token `K3M1` + base64url(payload || sig). Payload `[1, kid, len, ...utf8(ident)]`; signature over `utf8("K3M1") || payload`.
- `signMemberQr(ident: string): string` (server), `verifyMemberQr(token, publicKeys)` (browser-safe).
- Tests: round trip; tampered ident fails; ticket `ET1` token rejected; member token rejected by `verifyQrToken`.

### Task 3: Data — migration `db/migrations/021_bk3n_streak.sql` (segment `STREAK`), `src/lib/bk3n/status.ts`
- `loadStatus(user)` returns total, per-segment points, rank in House and factory, House (crest, score, headcount, contribution), active days (UAUC report WIB dates), streak, month calendar; awards missing streak bonuses with deterministic ref ids (sha256 → uuid) inside one transaction.

### Task 4: Page — `src/app/(site)/status/page.tsx`, `status.css`, `streak-calendar.tsx`
- Owl slot, total + ranks, QR card, calendar + streak, segment list, House share. Desktop two columns, phone stacked.

### Task 5: Routing — nav item "Status", footer, proxy (login guard + `/tiket-saya*` → `/status`), delete `src/app/(site)/tiket-saya`.

### Task 6: Verify — tsc, vitest, screenshots at 1440 and 390, commit.
