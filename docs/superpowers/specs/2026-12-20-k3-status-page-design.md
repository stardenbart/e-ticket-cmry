# Status page (replaces Tiket Saya) — design

Date: 2026-12-20 · Branch: feat/bulan-k3-weekend · Status: draft for Dave's approval

## Why
Bulan K3 is mandatory, but joining and coming back every day has to feel worth it. Status is the
participant's home for progress: their points, their streak, their House contribution, and the one
personal QR they show at company activities (weekly morning exercise attendance, later the fun walk).
The event e-ticket concept is retired in favour of this QR.

## Goals
- One page, `/status`, in the Bulan K3 theme (navy / gold / ivory, Cinzel), nav tab "Status"
  replacing "Tiket Saya".
- Mascot slot: a framed empty place for the 3D owl (asset comes later from Dave), styled like the
  member card's crest slot, with a "Maskot segera hadir" label.
- Personal points total, rank inside own House and across the factory.
- Points breakdown per game segment: Daily UAUC (live), Quiz, Goodness Challenge, Weekly Exercise
  (shown as "Segera" until each exists).
- House contribution: crest, House score, "+x untuk House-mu" (personal points ÷ headcount × 100,
  same formula as `scoreHouses`).
- Activity calendar (month view, own K3 design): a day is marked when the person did any challenge
  that day (today: a UAUC report; later quiz / goodness / exercise). Today ringed, future muted,
  "n/N" count for the month. Tap a day → what was done.
- Streak: consecutive active days counting Monday–Saturday only (Sunday never breaks or extends a
  streak). Shown as a counter next to the calendar.
- Streak bonus points: awarded at milestones (placeholder: every 7 counted days → +10, rising per
  milestone), recorded in `points_ledger` as source `STREAK_BONUS`, idempotent per milestone.
  Numbers are placeholders in one constants block, like the UAUC numbers, until HSE decides.
- Personal QR: one per user, never regenerated, no button. Signed token (Ed25519, same keys and
  style as ticket QR) with a new prefix and payload carrying the employee ident, so a scanner can
  verify it offline. Shown large on the page (≥ 200px), with the name and NIK under it.
- Old `/tiket-saya` and `/tiket-saya/[id]` redirect to `/status`.

## Non-goals
- Scanner / attendance recording for the QR (later, with the exercise feature).
- Quiz, Goodness Challenge, Weekly Exercise games themselves.
- The real owl model.
- Final point values.
- Changes to the ticket backend, admin ticket pages or the Scanner app (mentor's work, untouched).

## Anti-goals
- Streak rules that punish a rest day (Sunday).
- A QR that can be forged by editing its contents, or that changes over time.
- Heavy motion on every visit: only the "star pops in / streak ticks up" moment animates, once.

## Approaches (QR)
- A. Signed token like the ticket QR — offline-verifiable, unforgeable; denser QR. **Chosen.**
- B. Short random code in the DB — tiny QR, typeable; every scan needs internet. Rejected: batch
  outdoor attendance scans need offline.

## Decided
- Streak days: Mon–Sat. Activity = any challenge that day (WIB date).
- Ticket user pages removed (code remains in git: this branch history and origin/main); redirects.
- Ticket backend stays.

## Left to the builder
- Exact calendar visual, milestone ladder, layout order on phone vs PC (owl + total first).
