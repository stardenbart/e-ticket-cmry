# Bulan K3 Countdown Crack Stage — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lock the public Mooniverse site to a single "cracked stage" countdown screen until an admin-set release time, with a one-time crack intro, an idle loop, a login gate at release, and the old games removed.

**Architecture:** A single-row `k3_settings` table (teaser on/off + `release_at`) drives a pure `teaserPhase()` function. The `(site)` layout redirects non-allow-listed pages to `/` during the countdown and drops the site chrome on `/`; `/` renders a client `K3Stage` that stacks a K3 background image, a stacked-alpha crack video recombined by a small WebGL player, and the countdown/login UI. Video assets come from a Blender render encoded with ffmpeg.

**Tech Stack:** Next.js 16 App Router (read `node_modules/next/dist/docs/` before code), React 19, Tailwind 4, postgres.js, zod, vitest (node, pure tests only — no DB in tests), WebGL 1, Blender 4.4 (via Blender MCP), ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-17-k3-countdown-crack-design.md`

## Global Constraints

- Branch `feat/bulan-k3` (local, based on `feat/integrate-main-satset` 5a479d1). Do not push. Do not touch `main`.
- Next migration number: `018`. Migrations are additive; never drop `game_runs` / `coin_ledger` / existing data.
- CSS animation: only `transform` / `opacity`. One WebGL canvas for the video. No layout animation.
- Device flag key: `localStorage["k3_crack_seen"] = "1"`. No server-side click tracking.
- Release time is judged by the server clock (`useServerNow` / `/api/time` on the client; `now()` on the server).
- Lock allow-list (exact): `/`, `/login`, `/daftar` (and `/daftar/*`), `/verifikasi`, `/lupa-password`, `/ganti-password`, `/privasi`, `/syarat`, `/offline`. Admin (`/admin/*`), scanner (`/scanner/*`), `/api/*` and static assets are outside the `(site)` layout and unaffected.
- Login is optional during countdown; required after release (non-dismissable card linking `/login?next=/` and `/daftar?next=/`).
- `prefers-reduced-motion: reduce` → no intro video, idle still image, no shake.
- K3 placeholder art: original magic-school look; no Harry Potter names, logos, crests or art.
- UI copy in Indonesian. Intro line placeholder: `Ada yang retak di Mooniverse…`; tap button: `Sentuh`; wait shimmer: `retakan…`; post-release placeholder: `Bulan K3 dimulai`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Countdown reaches zero while the page is open → the stage switches to the release gate without a reload (Task 5 test `stageAfterTick`).
2. `localStorage` throws (private mode / blocked storage) → no crash; intro plays and the stage still reaches idle (Task 5 test `readSeen` returns false on throw).
3. Video fails to load or decode (404, unsupported, WebGL unavailable) → still image of the resting pose is shown, never a black hole (Task 4 test `pickSource` + `onError` fallback in Task 5).
4. `teaser_enabled = true` with `release_at = null` → countdown phase with no numbers (copy `Segera`), never "released" (Task 1 test).
5. Phone clock far off → countdown and release still follow the server (Task 1 test passes `now` explicitly; Task 5 uses `useServerNow`).

---

### Task 1: K3 settings table + phase logic

**Files:**
- Create: `db/migrations/020_k3_teaser.sql`
- Create: `src/lib/k3/teaser.ts`
- Test: `tests/k3-teaser.test.ts`

**Interfaces:**
- Produces:
  - `type K3Settings = { teaserEnabled: boolean; releaseAt: Date | null }`
  - `type TeaserPhase = "off" | "countdown" | "released"`
  - `teaserPhase(s: K3Settings, now?: number): TeaserPhase`
  - `isTeaserAllowedPath(pathname: string): boolean` (strips query string)
  - `k3Settings(): Promise<K3Settings>` / `setK3Settings(s: K3Settings, actorId: string): Promise<void>`
  - `k3Status(): Promise<{ phase: TeaserPhase; releaseAt: string | null }>`

- [ ] **Step 1: Write the failing tests** in `tests/k3-teaser.test.ts`:

```ts
const R = new Date("2027-01-05T01:00:00Z"); // 08:00 WIB
it("off when disabled", () => expect(teaserPhase({ teaserEnabled: false, releaseAt: R }, R.getTime() - 1)).toBe("off"));
it("countdown before release", () => expect(teaserPhase({ teaserEnabled: true, releaseAt: R }, R.getTime() - 1)).toBe("countdown"));
it("released at exact release time", () => expect(teaserPhase({ teaserEnabled: true, releaseAt: R }, R.getTime())).toBe("released"));
it("enabled without date stays countdown", () => expect(teaserPhase({ teaserEnabled: true, releaseAt: null }, R.getTime() + 9e9)).toBe("countdown"));
it.each(["/", "/login", "/login?next=/", "/daftar", "/daftar/google", "/verifikasi", "/lupa-password", "/ganti-password", "/privasi", "/syarat", "/offline"])("allows %s", (p) => expect(isTeaserAllowedPath(p)).toBe(true));
it.each(["/games", "/games/ternak", "/tiket-saya", "/event/x", "/prize", "/faq", "/profil", "/loginx", "/daftarku"])("blocks %s", (p) => expect(isTeaserAllowedPath(p)).toBe(false));
```

- [ ] **Step 2: Run** `npx vitest run tests/k3-teaser.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Write migration** `020_k3_teaser.sql`: table `k3_settings (id boolean PRIMARY KEY DEFAULT true CHECK (id), teaser_enabled boolean NOT NULL DEFAULT false, release_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid REFERENCES users(id) ON DELETE SET NULL)` + `INSERT INTO k3_settings (id) VALUES (true);` (same pattern as `game_settings` in 007).
- [ ] **Step 4: Implement** `src/lib/k3/teaser.ts` with the signatures above; DB access mirrors `src/lib/games/lock.ts` (`SELECT ... WHERE id`, `UPDATE ... WHERE id`). Path match = exact path or path + `/`-prefix for `/daftar` only.
- [ ] **Step 5: Run** `npx vitest run tests/k3-teaser.test.ts` — Expected: PASS. Run `npm run migrate` against local DB — Expected: `020_k3_teaser.sql` applied.
- [ ] **Step 6: Commit** `k3: settings table + teaser phase logic`.

### Task 2: Admin control + public status API

**Files:**
- Create: `src/app/api/admin/k3-teaser/route.ts`, `src/app/api/k3/status/route.ts`
- Create: `src/components/admin/k3-teaser.tsx`, `src/app/admin/(panel)/k3/page.tsx`
- Modify: `src/components/admin/sidebar.tsx` (add "Bulan K3" link to `/admin/k3`)

**Interfaces:**
- Consumes: Task 1 `k3Settings`, `setK3Settings`, `k3Status`.
- Produces: `GET /api/admin/k3-teaser` → `{ teaserEnabled, releaseAt: ISO|null, phase }`; `PUT` body `{ teaserEnabled: boolean, releaseAt: ISO-with-offset | null }`; `GET /api/k3/status` (public) → `{ phase, releaseAt }`.

- [ ] **Step 1:** Implement both routes copying the pattern of `src/app/api/admin/games-lock/route.ts` (`route`, `requireAdmin`, zod `z.string().datetime({ offset: true }).nullable()`, `audit` with action `k3.teaser`, before/after). Public status route has no auth, `dynamic = "force-dynamic"`.
- [ ] **Step 2:** Admin page: toggle "Mode teaser K3" + datetime-local input interpreted as WIB (+07:00) + Simpan; shows current phase. Reuse `src/components/admin/kit.tsx` parts like `games-lock.tsx` does. Page guarded with `requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login")`.
- [ ] **Step 3: Verify:** `npm run typecheck` — no errors. `npm run dev`, log in as seed admin, set a release time 5 min ahead, `curl http://localhost:3100/api/k3/status` → `{"phase":"countdown","releaseAt":"…"}`; PUT with invalid date → 400.
- [ ] **Step 4: Commit** `k3: admin teaser switch + status API`.

### Task 3: Site lock during countdown

**Files:**
- Modify: `src/app/(site)/layout.tsx`, `src/app/(site)/page.tsx`

**Interfaces:**
- Consumes: Task 1 `k3Settings`, `teaserPhase`, `isTeaserAllowedPath`; pathname from request header `x-pathname` (set in `src/proxy.ts`).
- Produces: during `countdown`/`released`, `/` renders `<K3Stage phase releaseAt loggedIn />` (Task 5) with no header/footer/HelpBubble/Backsound; other site pages unchanged when phase is `off`.

- [ ] **Step 1:** In the layout (async server component): read phase; if `countdown` and `!isTeaserAllowedPath(pathname)` → `redirect("/")`. If phase ≠ `off` and pathname is `/`, render children without `SiteHeader`, `SiteFooter`, `HelpBubble`, `Backsound`, `RevealOnScroll`, the `mv-backdrop` star sky. Check the Next 16 docs for `headers()`/`redirect()` in layouts before writing.
- [ ] **Step 2:** In `page.tsx`: if phase ≠ `off`, return `<K3Stage …/>` (temporary stub `<div data-k3-stage />` until Task 5) before any event queries.
- [ ] **Step 3: Verify** (dev server, teaser on, release 10 min ahead): `/games`, `/tiket-saya`, `/faq` → 307 to `/`; `/login`, `/daftar`, `/privasi` → 200 with normal chrome; `/admin` and `/scanner/login` → unaffected; `/` shows no header/nav/chat bubble. Teaser off → site exactly as before.
- [ ] **Step 4: Commit** `k3: lock public site to stage during countdown`.

### Task 4: Stacked-alpha video player

**Files:**
- Create: `src/components/k3/stacked-alpha-video.tsx`, `src/components/k3/media.ts`
- Test: `tests/k3-media.test.ts`

**Interfaces:**
- Produces:
  - `type Framing = "wide" | "tall"`; `pickFraming(w: number, h: number): Framing` (tall when `h > w`)
  - `k3Media(framing: Framing): { intro: string; idle: string; still: string; k3bg: string }` → paths `/media/k3/crack-intro-<f>.mp4`, `/media/k3/crack-idle-<f>.mp4`, `/media/k3/crack-rest-<f>.webp`, `/media/k3/k3-bg-<f>.webp`
  - `<StackedAlphaVideo src loop onReady onEnded onError className />` — renders one `<canvas>`; draws a hidden muted `playsInline` `<video>` whose frame is colour (left half) + alpha mask (right half, luminance = alpha) into RGBA via a WebGL fragment shader; exposes `play(): Promise<void>` via `ref`. Canvas size = half video width × video height, scaled with CSS `object-fit: cover` behaviour.

- [ ] **Step 1: Write tests:** `pickFraming(1920,1080)` → `"wide"`, `pickFraming(390,844)` → `"tall"`, `pickFraming(800,800)` → `"wide"`; `k3Media("tall").idle` === `/media/k3/crack-idle-tall.mp4`.
- [ ] **Step 2: Run** `npx vitest run tests/k3-media.test.ts` — FAIL.
- [ ] **Step 3: Implement** `media.ts`, then the component. Shader samples `uv.x * 0.5` for colour and `0.5 + uv.x * 0.5` for alpha; premultiplied alpha off; `requestVideoFrameCallback` when available, else `requestAnimationFrame`. If `getContext("webgl")` is null or the video errors → call `onError`. Stop the frame loop when the video is paused or the tab is hidden.
- [ ] **Step 4: Run** tests — PASS. Manual check with a test clip (any stacked-alpha MP4 made in Task 6, or a 2-colour test made with ffmpeg `color` sources): gap area shows the page behind the canvas.
- [ ] **Step 5: Commit** `k3: stacked-alpha WebGL video player`.

### Task 5: K3Stage (intro → crack → idle → release gate)

**Files:**
- Create: `src/components/k3/k3-stage.tsx`, `src/components/k3/stage-state.ts`, `src/components/k3/k3-stage.css`
- Modify: `src/app/(site)/page.tsx` (replace Task 3 stub)
- Test: `tests/k3-stage.test.ts`

**Interfaces:**
- Consumes: Task 4 `StackedAlphaVideo`, `pickFraming`, `k3Media`; `useServerNow`, `splitDuration` from `src/components/site/use-server-now.ts`; Task 1 `TeaserPhase`.
- Produces: `<K3Stage phase: TeaserPhase; releaseAt: string | null; loggedIn: boolean />`;
  `type StageView = "intro" | "waiting" | "cracking" | "idle" | "gate" | "next"`;
  `initialView(o: { seen: boolean; reducedMotion: boolean; released: boolean; loggedIn: boolean }): StageView`;
  `stageAfterTick(view: StageView, o: { now: number; releaseAt: number | null; loggedIn: boolean }): StageView`;
  `readSeen(storage: Pick<Storage, "getItem"> | null): boolean`; `markSeen(storage: Pick<Storage, "setItem"> | null): void`.

- [ ] **Step 1: Write tests:**

```ts
expect(initialView({ seen: false, reducedMotion: false, released: false, loggedIn: false })).toBe("intro");
expect(initialView({ seen: true, reducedMotion: false, released: false, loggedIn: false })).toBe("idle");
expect(initialView({ seen: false, reducedMotion: true, released: false, loggedIn: false })).toBe("idle");
expect(initialView({ seen: true, reducedMotion: false, released: true, loggedIn: false })).toBe("gate");
expect(initialView({ seen: false, reducedMotion: false, released: true, loggedIn: true })).toBe("next");
expect(stageAfterTick("idle", { now: 10, releaseAt: 10, loggedIn: false })).toBe("gate");
expect(stageAfterTick("idle", { now: 10, releaseAt: 10, loggedIn: true })).toBe("next");
expect(stageAfterTick("idle", { now: 9, releaseAt: 10, loggedIn: false })).toBe("idle");
expect(stageAfterTick("idle", { now: 99, releaseAt: null, loggedIn: false })).toBe("idle");
expect(stageAfterTick("cracking", { now: 10, releaseAt: 10, loggedIn: false })).toBe("cracking"); // never cut the intro
expect(readSeen({ getItem: () => { throw new Error("blocked"); } })).toBe(false);
expect(readSeen({ getItem: () => "1" })).toBe(true);
expect(() => markSeen({ setItem: () => { throw new Error("quota"); } })).not.toThrow();
```

- [ ] **Step 2: Run** `npx vitest run tests/k3-stage.test.ts` — FAIL.
- [ ] **Step 3: Implement `stage-state.ts`** (pure, signatures above).
- [ ] **Step 4: Implement `k3-stage.tsx`** — layers back→front: K3 bg `<img>` (CSS var `--k3-bg-dim`, default brightness 0.35), `StackedAlphaVideo`, UI. Behaviour:
  - `intro`: whole stage still (`crack-rest` is NOT used here — show `/images/mooniverse/stage-hero-*.webp`), line + `Sentuh` button; intro video preloads (`preload="auto"`) meanwhile.
  - tap → `cracking` if video ready, else `waiting` (shimmer `retakan…`, then `cracking` on ready). `onEnded` → `markSeen` → `idle`.
  - `idle`: idle loop; if `play()` rejects or `onError` → still `crack-rest` image + CSS dust/glow layer, first `pointerdown` anywhere retries `play()`.
  - Countdown in the gap: `d : h : m : s` from `splitDuration(releaseAt - serverNow)`; `releaseAt` null → `Segera`. Every tick run `stageAfterTick`.
  - `gate`: non-dismissable card (no close button, Esc does nothing, focus trapped) with buttons to `/login?next=/` and `/daftar?next=/`.
  - `next`: placeholder `Bulan K3 dimulai`.
  - Small optional `Masuk` / `Daftar` link during countdown (corner, low emphasis).
  - Reduced motion: no intro, no shake, still image.
- [ ] **Step 5: Run** tests — PASS; `npm run typecheck` — clean.
- [ ] **Step 6: Browser check** (dev, Chrome + 390×844 mobile emulation): first visit → intro → tap → crack plays → idle; reload → straight to idle; set release 1 min ahead → gate appears at zero without reload (logged out) / `next` (logged in); DevTools "Emulate prefers-reduced-motion" → still; block `/media/k3/*` in DevTools → still image shown. Performance panel: no layout/paint storms during idle.
- [ ] **Step 7: Commit** `k3: crack stage (intro, idle, countdown, release gate)`.

### Task 6: Placeholder art + crack video renders

**Files:**
- Create: `design/k3/crack.blend` (scene), `design/k3/README.md` (how to re-render + encode), `scripts/k3-encode.mjs`
- Create (output): `public/media/k3/k3-bg-{wide,tall}.webp`, `crack-intro-{wide,tall}.mp4`, `crack-idle-{wide,tall}.mp4`, `crack-rest-{wide,tall}.webp`

**Interfaces:**
- Produces: the 8 files named in Task 4 `k3Media`. Wide = 1920×1080 (encoded stacked 3840×1080), tall = 1080×1920 (encoded stacked 2160×1920). 30 fps. Intro ~3 s; idle 6–8 s, first frame = last frame (seamless) and equal to the intro's final pose; `crack-rest` = that pose with alpha.

- [ ] **Step 1: ffmpeg** — not installed on this laptop. Ask Dave to install (`winget install Gyan.FFmpeg`) before this task; do not download binaries without his OK.
- [ ] **Step 2: K3 placeholder background** — original dark magic-school scene (stone arches, floating candles/lanterns, starry ceiling, safety-yellow accent; no HP elements), rendered in Blender (MCP) to both framings → WebP.
- [ ] **Step 3: Crack scene** in Blender: stage planes built from `public/images/mooniverse/*` layers (stage, towers, blimp, cow, crowd, beams); a hand-shaped zig-zag fracture down the middle; halves pull apart, chunks fall, 2–3 hanging pieces stay; idle = small periodic rift shake + occasional falling chip. Render RGBA PNG sequences with a transparent background.
- [ ] **Step 4: `scripts/k3-encode.mjs <pngDir> <out.mp4>`** — runs ffmpeg: split RGBA → `[rgb][alphaextract]` → `hstack` → H.264 `yuv420p`, `-crf 26 -preset slow -movflags +faststart`, no audio. Also writes `crack-rest-*.webp` from the last frame.
- [ ] **Step 5: Verify** sizes: each intro ≤ 2.5 MB, each idle ≤ 4.5 MB (raise CRF if over). Play in the Task 5 browser check.
- [ ] **Step 6: Commit** `k3: placeholder K3 art + crack renders` (commit `.blend` only if < 50 MB; otherwise note its location in the README).

### Task 7: Remove old games (moordle, tts, arcade)

**Files:**
- Delete: `src/app/(site)/games/[game]/`, `src/app/(site)/games/moordle/`, `src/app/(site)/games/tts/`, `src/app/api/games/arcade/`, `src/app/api/games/moordle/`, `src/app/api/games/tts/`, `src/components/games/{arcade-shell,dino,flappy,race,snake,moordle,tts,game-focus,neon-scene,neon-frame}.tsx|ts` (only those left unused), `src/lib/games/{moordle,moordle-words,tts-puzzle,service}.ts` (only if unused after ternak edits)
- Modify: `src/app/(site)/games/page.tsx` (hub shows Ternak + Pemenang only), `src/lib/ternak/service.ts` + `src/lib/ternak/earn.ts` (drop tts/moordle/arcade grant paths), `src/components/ternak/farm.tsx` (move `fmtDuration` to `src/lib/format.ts`), `tests/games.test.ts` (keep play-window tests, drop TTS/Moordle tests), `src/app/api/games/earnings/route.ts` and `leaderboard` if they reference removed games.
- Keep: `src/lib/games/lock.ts`, `game_runs`/`coin_ledger` tables and rows, ternak, pemenang, admin games period page.

- [ ] **Step 1:** Delete/modify as above; let `npm run typecheck` drive leftovers until clean.
- [ ] **Step 2: Run** `npm test` — all pass. `npm run build` — succeeds.
- [ ] **Step 3: Verify** (teaser off, dev): `/games` lists only Ternak + Pemenang; `/games/tts`, `/games/moordle`, `/games/flappy` → 404; `/games/ternak` loads.
- [ ] **Step 4: Commit** `games: remove moordle, tts and arcade games`.

### Task 8: Full check + staging hand-off

- [ ] **Step 1:** `npm run typecheck && npm test && npm run build` — all green.
- [ ] **Step 2:** Whole-flow browser check (Task 5 Step 6 list) on `npm run build && npm start`, desktop + mobile emulation.
- [ ] **Step 3: Staging** needs SSH to `usersentul01@172.20.240.61` (no key on this laptop). Write the exact commands for Farauk/Dave in `design/k3/README.md`: from this branch `bash scripts/staging.sh prod` → open `http://172.20.240.61:3125` → in admin `/admin/k3` turn teaser on + set release time. Note: email/Google are off on staging (sign-up OTP cannot finish there). The container runs migrations on start (Dockerfile CMD), so 018 applies to the staging DB copy only; live gets it only on a live deploy. `bash scripts/staging.sh down` to remove.
- [ ] **Step 4:** Do not push or deploy live. Report to Dave: what works, what is placeholder (K3 art, copy, next stage), sizes of the videos.
