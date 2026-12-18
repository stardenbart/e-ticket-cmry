# Bulan K3 — countdown "crack" stage (design)

Date: 2026-12-17 · Branch: `feat/bulan-k3` (from `feat/integrate-main-satset` 5a479d1, = live) · Owner: Dave (+ mentor Farauk)

## Intent
Bulan K3 (Cimory safety month) reuses Mooniverse (CMD Employee Gathering 2026 app). The first K3 update is a
**build-up countdown**: the concert site "cracks" open and shows the coming K3 magic-school world behind it.
It is not a sign-up drive yet; it builds curiosity until release time. What comes after release is designed later.

## Goals
- While the countdown runs, the whole public site is reduced to one screen: the Mooniverse stage background
  only (no header, nav, title, buttons, chat bubble), cracked in the middle, with a countdown in the gap.
- A one-time intro: a short text + tap button, then the crack animation. Later visits go straight to the idle view.
- At release time (server clock, e.g. 08:00 WIB) the gate opens by itself. Logged-in users go on; others get a
  login card they cannot dismiss (login or sign up), then go on.
- Remove the old games (moordle, tts, arcade).
- Test on staging (port 3125) before anything reaches the live site.

## Non-goals (for now)
- The post-release stage/content (placeholder only).
- Counting who clicked / who watched (no server tracking; the "played" flag is per device).
- Houses, points, Daily Prophet, quizzes, etc.
- Removing the ticket system, ternak or the Mooniverse theme (kept; improved later).

## Anti-goals
- A stuttering or frozen-looking screen on mid-range phones or slow office Wi-Fi.
- Forcing the intro animation on every visit.
- Locking admin, scanner or login/sign-up.
- Release that can be skipped by changing the phone clock.
- Any Harry Potter names, logos or art in the K3 placeholder.

## Approaches considered
| | Approach | Trade-off |
|---|---|---|
| A | Stage image cut into hardcoded shards, CSS/WAAPI transform animation | Light, tweakable numbers, but less cinematic |
| B | Canvas / PixiJS scene | Rich particles, new dependency, more code, heavier idle |
| **C (chosen)** | **Pre-rendered video, see-through gap via "stacked alpha" MP4** | Best look; re-render to tweak (Dave: easy); file size handled by preloading + fallback |

Dave picked C. Plain alpha video is out: iPhone needs HEVC-with-alpha, which needs a Mac to encode.
**Stacked alpha**: each frame holds colour (left) and alpha mask (right) side by side in a normal H.264 MP4;
a small WebGL shader on the page recombines them so the gap is transparent. Works in every browser.

## The screen (layers, back to front)
1. **K3 background** — a plain image (placeholder now; Alfa's art later). Darkened by a page setting
   (opacity/brightness), so it reads as "shadowed" and is only clear through the crack. Swapping it = replace one file, no re-render.
2. **Crack video** (stacked-alpha MP4 → WebGL canvas): the Mooniverse stage splitting down the middle,
   debris falling, hanging cracked pieces that don't fall, occasional rift shake. Gap is transparent.
3. **UI**: countdown in the gap (may cover part of the K3 art), intro text + tap button, login card at release,
   fallback dust/glow layer.

```
┌──────────────────────────────────────────┐
│  MOO tower ▒▒▒▒╲      ╱▒▒▒▒ MOO tower    │
│  (stage, left) ▒▒╲ K3  ╱▒▒ (stage, right)│
│                 ▒▒│░░░░│▒▒  ← hanging bit │
│                   │ 12 : 04 : 33 : 09│   │
│               debris  ░░░░  debris       │
└──────────────────────────────────────────┘
```

## Video assets
- `crack-intro` ~3 s, plays once from the tap. `crack-idle` ~6–8 s, seamless loop (same resting pose as the intro's last frame).
- Two framings each: wide (desktop) and tall (phone); each device loads only its own. Est. 1–2 MB intro, 2–4 MB idle per framing.
- Plus a **still PNG/WebP of the idle resting pose** per framing (fallback + poster).
- Render source: the stage is already split into layers in the repo (`public/images/mooniverse/*`: towers, blimp, cow, crowd, beams, stage).
- Who renders: first draft by Claude in Blender (connected), Dave/creative team tweak and re-render. Output frames → ffmpeg → stacked-alpha H.264.

## Flow
1. **Visit during countdown (anyone, login optional):**
   - Device flag `k3_crack_seen` (localStorage) not set → intro screen: whole stage, short glitchy line (copy TBD,
     e.g. "Ada yang retak di Mooniverse…") + tap button. Intro video preloads while they read.
   - Tap → if video ready, play intro; if not, a short "retakan…" shimmer until it can play. On end → set flag → idle.
   - Flag set → straight to idle loop.
   - Login / sign-up links stay available but optional (small, unobtrusive).
2. **Idle:** idle loop plays muted, `playsinline`. If autoplay is blocked (iPhone Low Power Mode, data saver), show the
   still resting pose + CSS dust drift / rift glow pulse (transform/opacity only); first tap anywhere starts the loop.
3. **Release time reached** (checked with server clock via existing `useServerNow` / `/api/time`; server also enforces):
   - Logged in → "next stage" placeholder.
   - Not logged in → non-dismissable login card (login, or sign up → OTP → back), then next stage placeholder.
4. `prefers-reduced-motion` → skip intro video, show idle still + no shake.

## Lock (server side)
- Setting stored in DB (new single-row settings, like `game_settings`): `teaser_enabled boolean`, `release_at timestamptz`.
  Admin can edit both in the admin panel (no redeploy for a date change). Room left for more timed steps later.
- While `teaser_enabled` and `now() < release_at`: every public page except the allow-list redirects to `/`, and `/`
  renders the crack stage instead of the concert home.
- Allow-list: `/`, `/login`, `/daftar` (+google), `/verifikasi`, `/lupa-password`, `/ganti-password`, `/privasi`,
  `/syarat`, `/offline`, `/api/auth/*`, `/api/time`, `/api/me`, `/admin/*`, `/scanner/*`, static assets.
- After `release_at`: login required for the next stage; the rest of the site's state after release is decided later.
- Enforced in `proxy.ts` (revised in the final review, 17 Dec): layouts do not re-render on client-side navigation,
  so a layout check could be skipped. The proxy reads the settings through a 10 s cache (`k3SettingsCached`), computes
  the phase from a live clock, and fails open (site works normally) when the DB is unreachable. Nothing behind the lock
  is sensitive. The `(site)` layout does **no** DB read: static pages (`/offline`, `/privasi`, `/syarat`) prerender
  without a DB, and the site chrome hides itself on the client while the K3 stage is mounted.
- `/` itself decides countdown vs. normal home in its page server component.
- Rule for later: real post-release content must be **server-gated** (rendered only when the server-side phase is
  `released`), never revealed by the client countdown tick alone (the client clock offset can fall back to the phone clock).

## Games removal
Remove moordle, tts, arcade (dino, flappy, race, snake): pages, API routes, components, lib, admin games page parts
that only serve them. Keep `game_runs` / `coin_ledger` tables and data (no destructive migration). Ternak stays
(locked during teaser anyway); note ternak loses its coin sources.

## Constraints
- Next.js 16 (read `node_modules/next/dist/docs/` before code), postgres.js, migrations in `db/migrations/` (next = 018).
- Smooth on mid-range phones: only transform/opacity in CSS; one WebGL canvas; no layout animation.
- Staging: `scripts/staging.sh prod` → `http://172.20.240.61:3125`, own DB copy; email + Google login are off there
  (sign-up OTP can't complete on staging). Needs SSH access to the server (Farauk's key).
- Deploying this to live locks the concert pages (lucky draw/prize) — the concert ended 21 Nov; confirm with Farauk before live deploy.

## Left to the builder
- Exact copy text, tap-button look, countdown typography (Mooniverse style), login card look.
- Placeholder K3 background (original dark magic-school scene).
- Blender scene setup and render settings; ffmpeg encode settings; WebGL shader.
- Admin settings UI placement.
