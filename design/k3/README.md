> **2026-12-18: the rift is now drawn live in the browser** (`src/components/k3/rift-geometry.ts`,
> `rift-draw.ts`, `rift-scene.tsx`), ported from `design/k3/rift.py` (the approved preview). It grows in
> four daily steps (28 → 31 Dec) and shatters at release, which pre-rendered clips could not do.
> Only `crack-start-{wide,tall}.webp` (the intact Mooniverse stage) is still used; the clips, rest stills
> and placeholder K3 backgrounds below were removed (the K3 world is now `public/images/bk3n/nightscape-*`).
> The Blender pipeline below is kept for reference / re-rendering the stage picture.

# Bulan K3 crack stage — render + encode

Source for the 12 files in `public/media/k3/` (named by `src/components/k3/media.ts`, which holds the contract):

| File | What |
|---|---|
| `crack-intro-{wide,tall,tall-lite}.mp4` | 3 s crack intro (90 frames), stacked alpha |
| `crack-idle-{wide,tall,tall-lite}.mp4` | 7 s seamless idle loop, 210 frames, stacked alpha. Rendered as 211 frames (frame 210 == frame 0 == intro's last frame, proves the loop closes) and encoded with `--frames 210` so the loop never holds a pose twice |
| `crack-start-{wide,tall}.webp` | intro's first frame, opaque — the intro screen picture. The page crops it exactly like the WebGL clip (centre cover), so the crossfade into the crack lines up on every screen shape |
| `crack-rest-{wide,tall}.webp` | resting cracked pose with alpha (last intro frame) — fallback / bridge still |
| `k3-bg-{wide,tall}.webp` | placeholder K3 world behind the rift (opaque) — swap for the final art, no re-render needed |

Wide = 1920×1080 (encoded 3840×1080), tall = 1080×1920 (encoded 2160×1920, portrait tablets),
tall-lite = 576×1024 (encoded 1152×1024, portrait phones: short side < 600 CSS px), 30 fps.
tall-lite is downsampled from the tall PNGs (`--size 576x1024`, area filter after the colour fill).
Stacked alpha = colour on the left half (straight alpha, colour filled in under
alpha 0), alpha as greyscale on the right half (levels crushed: 0–3 → 0, 252–255 → 255).

## Tools

- Blender 4.4 (headless; EEVEE). Everything is plain Python, no `.blend` needed:
  - `build_crack.py` — builds the cracked stage from `public/images/mooniverse/stage-hero-1600.webp`
    (cover-cropped like the page: 50% / 30%) and renders RGBA PNG frames.
  - `build_k3_bg.py` — builds and renders the placeholder K3 hall (event palette: midnight
    navy, antique gold, safety yellow, teal; violet mist ribbon, sparkles, warning sigil).
  - `encode_stacked.py` — stacks + encodes with Blender's bundled FFmpeg (H.264, yuv420p, CRF preset).
  - `verify.py` — seam check, decode check, size limits.
- `scripts/k3-faststart.mjs` — moves the MP4 `moov` atom to the front (Blender's writer puts it last).
- `scripts/k3-encode.mjs` — same encode with a **system ffmpeg** (`winget install Gyan.FFmpeg`);
  uses `out/<clip>/stacked/` if `encode_stacked.py` already wrote it.

Raw frames go to `design/k3/out/` (git-ignored, ~1 GB).

## Re-render (PowerShell or Git Bash, from the repo root)

```sh
B="C:/Program Files/Blender Foundation/Blender 4.4/blender.exe"
R=$(pwd)

# 1. crack frames (about 2 s/frame on an RTX 2050; ~20 min for all four)
for f in wide tall; do for c in intro idle; do
  "$B" -b --factory-startup --python design/k3/build_crack.py -- --framing $f --clip $c --out "$R/design/k3/out/$f-$c"
done; done
# preview a few frames only:  ... --frames 0,30,89

# 2. background (64 samples, ~1 min each)
for f in wide tall; do
  "$B" -b --factory-startup --python design/k3/build_k3_bg.py -- --framing $f --out "$R/public/media/k3/k3-bg-$f.webp"
done

# 3. encode (Blender FFmpeg) + intro-screen still (first frame) + resting still (last frame)
E=design/k3/encode_stacked.py
for f in wide tall; do
  "$B" -b --factory-startup --python $E -- --src "$R/design/k3/out/$f-intro" \
     --out "$R/public/media/k3/crack-intro-$f.mp4" --crf LOW \
     --still "$R/public/media/k3/crack-rest-$f.webp" --first-still "$R/public/media/k3/crack-start-$f.webp"
  "$B" -b --factory-startup --python $E -- --src "$R/design/k3/out/$f-idle" \
     --out "$R/public/media/k3/crack-idle-$f.mp4" --crf LOW --frames 210
done
# phone clips (same tall PNGs, downsampled)
"$B" -b --factory-startup --python $E -- --src "$R/design/k3/out/tall-intro" \
   --out "$R/public/media/k3/crack-intro-tall-lite.mp4" --crf LOW --size 576x1024
"$B" -b --factory-startup --python $E -- --src "$R/design/k3/out/tall-idle" \
   --out "$R/public/media/k3/crack-idle-tall-lite.mp4" --crf LOW --size 576x1024 --frames 210
# required: Blender's writer puts the moov atom last; without this the browser must download
# the whole clip before the first frame
node scripts/k3-faststart.mjs public/media/k3/*.mp4

# 4. check
"$B" -b --factory-startup --python design/k3/verify.py | grep K3
```

`--crf` presets: HIGH (20), MEDIUM (23), LOW (26), VERYLOW (29), LOWEST (32). Raise it if a
file goes over the limits (intro ≤ 2.5 MB, idle ≤ 4.5 MB).

Encoding only (PNGs unchanged): add `--reuse-stacked` to skip re-stacking frames already in
`out/<clip>/stacked[-WxH]/`. Delete those folders after re-rendering the PNGs.

Prefer the Blender path above (no extra install). `scripts/k3-encode.mjs` predates `--size`,
`--frames` and `--first-still`: with it, trim the idle to 210 frames and make the lite and
start files by hand.

With a system ffmpeg instead of step 3 (see the caveat above):
`node scripts/k3-encode.mjs design/k3/out/wide-intro public/media/k3/crack-intro-wide.mp4 --still public/media/k3/crack-rest-wide.webp`
(it already writes `+faststart`).

## Tweaking the crack

All motion is a pure function of the frame number in `Stage.pose()` (`build_crack.py`):
crack lines 0.25–0.9 s, impact + split at 0.9 s, chunks fall 0.95–2.6 s, hanging pieces
settle by 2.6 s, rest pose from frame 89. Idle: rift shakes at frames 52 and 137, chips at
58/63/101/143/172, rim glow pulses twice per loop, motes rise (period = 210 frames).
The rift shape comes from a fixed seed (`Fracture(seed=7)`); gap widths per framing are in
`Frame.__init__` (`gap_mid`, `gap_edge`, `sep`). Change the shape → re-render all four clips
and the stills together so intro, idle and still stay the same pose.

## Staging test

Needs an SSH key for `usersentul01@172.20.240.61`. Only Farauk has it right now (not on Dave's laptop).
`scripts/staging.sh` builds the **local commit `HEAD`** (`git archive HEAD`) and uploads it, same as
`scripts/deploy.sh`. Unlike `deploy.sh` it does NOT check for a clean tree, so uncommitted changes are
silently left out: commit first and run it from branch `feat/bulan-k3`.

```sh
git switch feat/bulan-k3
bash scripts/staging.sh prod     # copies the live DB once, binds 0.0.0.0, port 3125
# open http://172.20.240.61:3125
bash scripts/staging.sh down     # removes the staging container + eticket_staging DB + Redis db 1
```

- `prod` mode = one-way snapshot of live data into `eticket_staging`; live data is never touched.
  Plain `bash scripts/staging.sh` (no arg) seeds demo data and listens on the server's localhost only
  (needs `ssh -L 3125:127.0.0.1:3125`).
- Migration 018 (`k3_settings`) runs when the staging container starts, on the staging DB copy only.
  Live gets it only on a live deploy.
- Email and Google sign-in are off on staging, so sign-up OTP cannot finish there. Use existing accounts
  from the copied data.
- Then in `/admin/k3` turn the teaser on and set the release time.
- **Ask Farauk before any live deploy:** the teaser locks the concert pages for everyone.

### Browser checklist (run on staging, desktop and phone)

1. First visit (clear site data): intro line + `Sentuh` -> tap -> crack plays -> idle loop, countdown shows in the gap.
2. Reload: skips the intro, goes straight to the idle loop.
3. Locked paths (`/tiket-saya`, `/games`, ...) redirect to `/` during the countdown. Allowed paths (`/login`, `/daftar`, `/privasi`) open normally.
4. Set the release time about 2 minutes ahead and leave the page open. At zero, with no reload: logged-out shows the non-dismissable login/sign-up card; logged-in goes through.
5. `prefers-reduced-motion: reduce` shows the still image, no intro video, no shake.
6. Mobile portrait uses the `tall-lite` clips (DevTools Network: `crack-*-tall-lite.mp4`); a portrait tablet uses `tall`.
7. Real mid-range Android phone: the crack video plays smoothly. Phones get 1152x1024 stacked frames (tall-lite); tablets 2160x1920, desktops 3840x1080. If a phone still stutters, try `--crf VERYLOW` or a smaller `--size` for the lite clips.
8. Turn the teaser off in `/admin/k3`: the normal site is back.
9. While the stage shows, no site header, footer, help bubble, music button or "Pasang aplikasi" banner appears, also after clicking from another page to `/` (client navigation).

## Build check without a database

The Docker image builds with placeholder env (the DB is never opened during `next build`). Same locally:

```sh
DATABASE_URL=postgres://build:build@127.0.0.1:1/build REDIS_URL=redis://127.0.0.1:1 npm run build
```

The `(site)` layout must stay DB-free: `/offline`, `/privasi`, `/syarat` are prerendered at build time.

## Cinzel (countdown font) — waiting for approval

The countdown digits, "Segera", "Bulan K3 dimulai" and the gate title use the ceremonial font Cinzel
(`--k3-font-ceremonial` in `src/components/k3/k3-stage.css`), in antique gold on the K3 palette.
The font files are **not** in the repo yet. Until they are, the stack falls back to a locally installed
Cinzel, then Trajan Pro / Palatino Linotype / Palatino / Book Antiqua / Georgia. Digits sit in fixed-width
boxes, so the row never jiggles whichever face renders.

To wire it once Dave approves adding the OFL files: put `cinzel-700.woff2` in `src/fonts/` and
uncomment the `localFont` block in `src/components/k3/fonts.ts` (marked "CINZEL HOOK"). Then re-tune
`.k3-digit { width }` (0.78em) to Cinzel's widest figure and the colon's `line-height` if needed.
