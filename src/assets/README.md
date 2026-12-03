# Image sources

Every image the site uses must be recorded here with where it came from, so it can be replaced.
Only images that a page uses are copied. The golden frames are small, lossless PNGs and are used as they are, byte for
byte (Astro fingerprints the file name but does not re-encode it), so they stay verifiable against the product repo.

## render/

Frames rendered by the production compositor (`cutweave-render`, WP-1F.02 and WP-1F.03), copied byte for byte from the
product repo's committed test goldens (Git LFS) at `origin/main` `7728d7c`. They are **synthetic test cards**
(color bars, a gradient sweep, solid colors), not footage. The site labels them "Rendered by the production
compositor (test golden)". Adapter: DX12 on the NVIDIA GeForce RTX 3080 laptop GPU.

| File here | Source path in the product repo | Size | Notes |
|---|---|---|---|
| `render/contact-sheet.png` | `crates/cutweave-render/testdata/golden/dx12-nvidia-geforce-rtx-3080-laptop-gpu/contact_sheet_3x2.golden.png` | 640 x 290 | The `render.contact_sheet` golden: six frames over 8 s, 3 columns, timecodes burned in. Test `contact_sheet_golden_per_adapter` in `crates/cutweave-render/src/gpu/query_tests.rs`. |
| `render/pip-rotated-cropped.png` | `testdata/golden/render/dx12-nvidia-geforce-rtx-3080-laptop-gpu/pip_rotated_cropped.png` | 384 x 216 | A picture-in-picture layer rotated 17 degrees, cropped, at 80% opacity over color bars. Scene `pip_rotated_cropped` in `crates/cutweave-render/src/gpu/tests.rs`. SHA-256 equals the LFS pointer's oid (`cdfe4488…`). |

Extract again with `git -C <product repo> show origin/main:<path> | git lfs smudge > file` (the committed blob is an LFS pointer).
Used on `/how-it-works/`. Closes part of GAP-19 (see `docs/content-gaps.md`).

## app/ and public/media/ (the real app, 3 December 2026)

Captured on 2026-12-03 from the real Cutweave app built from the product repo at `origin/main` `46d43178` (a detached
worktree; `just e2e-build`: debug build, the engine with `--features ffmpeg` and the FFmpeg 8.1 bundle), on Windows 11,
window 1440 x 900 at 100%. The scripts are in `scripts/capture-app/` (runbook: its `README.md`): Playwright drives the app
like a person (clicks, drags, keys, the app's own dialogs; only the OS file picker is stubbed), under the product's GPU
lock on a hidden desktop. Playwright's video has no mouse pointer, so the capture draws one where the page's pointer
events are (it takes no clicks). Every clip on screen is generated test media made by `scripts/capture-app/make-media.mjs`;
the exact ffmpeg command of each is in `scripts/capture-app/media-commands.txt`:

| Clip | What it is |
|---|---|
| `aurora_1080p30.mp4` | A slowly turning linear gradient (`gradients`, navy, teal, marigold, plum), 1920 x 1080, 30 fps, 12 s, with the music bed |
| `mandelbrot_720p25.mp4` | A Mandelbrot zoom (`mandelbrot`, hue turned to violet), 1280 x 720, 25 fps, 10 s, with a two-note sine drone |
| `life_1080p30.mp4` | Conway's Game of Life (`life`, 320 x 180 cells scaled up), 1920 x 1080, 30 fps, 10 s, silent |
| `cellauto_vertical_1080x1920.mp4` | Rule 110 (`cellauto`), 1080 x 1920 (9:16), 30 fps, 10 s, silent |
| `testsrc2_720p60.mp4` | `testsrc2`, 1280 x 720, 60 fps, 8 s, with a 440 Hz tone that beeps each second |
| `smptehdbars_1080p25.mp4` | `smptehdbars`, 1920 x 1080, 25 fps, 6 s, with a 1 kHz tone at -20 dB |
| `colourfield_1080p24.mp4` | One colour turning round the hue circle with a vignette (`color`, `hue`), 1920 x 1080, 24 fps, 12 s |
| `music_bed_48k.wav` | A four-chord bed of sine pad, arpeggio and bass (`aevalsrc`, `aecho`), 24 s, 48 kHz stereo |

Labelled "Real app, recorded 3 December 2026, pre-alpha, Windows. Footage: generated test media." (`src/data/app-media.ts`).

**Privacy.** The project folders were under the product worktree's `.tmp/Demo`, so a field that shows a path shows a
local path. The New project dialog is in the cut set-up only. The export dialog's "Save to" field is masked in its still
(Playwright `mask`) and covered in the editor video with a plain `drawbox` (x 402, y 441, 412 x 30 px of the 1280 x 800
recording) from 53.85 s to 56.1 s of the raw recording, the whole time the dialog is open. Checked: every frame of the
covered stretch, both videos at 2 frames per second in contact sheets, and each still whole. Nothing else shows a path, a
user name or a token; the toasts name only the file (`Demo reel.mp4`).

| File here | How it was made | Notes |
|---|---|---|
| `public/media/editor-demo.webm` | `site-editor.spec.ts`, raw recording 1280 x 800, 106.6 s. Cut by `finish-media.mjs` with `EDITOR_CUTS=[[18.4,22.0],[24.4,27.2],[28.2,31.4],[36.4,42.6],[47.4,52.6],[53.7,57.7],[62.4,67.0]]` (seconds of the raw recording, hard cuts), the cover above, VP9 `-crf 31 -b:v 0`, no sound | 1.4 MB, 1280 x 800, 29.6 s. Playback; a ripple trim; a test pattern scaled to 45% and its position keyed in the Inspector, then the graph editor (a key made bezier and dragged); the mixer's meters while it plays; Export, the progress hidden to the Exports panel, "Export complete: 870 frames (29.00 s) with h264_nvenc". On `/` and `/roadmap/`. |
| `public/media/editor-demo-poster.webp` | Frame at 18.5 s of the published video, `libwebp -quality 82` | The mixer while it plays. |
| `public/media/agent-live.webm` | `site-agent.spec.ts`, raw recording 1280 x 800, 32.4 s. `AGENT_CUT=[8.7,31.8]`, `AGENT_OFFSET=0.55` (the recording starts that much after the capture's clock), a 64 px band added under the window with one caption per MCP call at the time the client sent it (from `agent-calls.json`, which the capture writes), in JetBrains Mono; VP9 `-crf 32`, no sound | 0.7 MB, 1280 x 864, 23.1 s. A scripted MCP client (`cutweave mcp --attach --run-dir … --pid …`, the app's own engine) makes 13 tool calls: `project_info`, `media_list`, `timeline_insert` x 4, `clip_trim`, `track_add` x 2, `item_set_props`, `cutweave_execute` (`text.add`), `timeline_add_marker`, `view_set`; then the person presses Play. On `/` and `/agents/#live`. |
| `public/media/agent-live-poster.webp` | Frame at 21.6 s of the published video | The title, the picture in picture and the gradient while it plays. |
| `app/graph-editor.webp` | Still `04-graph-editor` (`page.screenshot`, 1440 x 900), `libwebp -quality 84` | `/roadmap/` |
| `app/keyframe-lanes.webp` | Still `03-keyframe-lanes` | `/roadmap/` |
| `app/mixer.webp` | Still `05-mixer`, while it plays | `/roadmap/` |
| `app/export-dialog.webp` | Still `06-export-dialog`, "Save to" masked | `/roadmap/` |
| `app/export-queue.webp` | Still `07-export-queue` | `/roadmap/` |
| `app/busy-timeline.webp` | Still `09-busy-timeline` | `/roadmap/` |
| `app/settings.webp` | Still `10-settings` (Appearance) | `/roadmap/` |
| `app/vertical-blurred-fill.webp` | Still `11-vertical-blurred-fill`, a second project ("Vertical short") made 1080 x 1920 in the Sequence section, Fill: Blurred picture | `/roadmap/`, `/how-it-works/` |
| `app/compound-clip.webp` | Still `12-compound-clip`, the same project's two clips made one compound clip | `/roadmap/` |
| `app/agent-title.webp` | Still `22-agent-playing` of `site-agent.spec.ts`, taken while the agent's edit plays: the `text.add` title over the gradient with the picture in picture | `/how-it-works/` |

The stills come from a later run of the same scripts than the editor video (the same steps; the video's run had failed
on the last two optional stills). Limits seen while capturing, at this product version: in the app a paused frame, and
`render_frame` from the attached client, did not draw the new title (the gradient alone), while playback did; the
headless `cutweave mcp` engine drew it in `render_frame`. That is why the title still is taken during playback and the
agent video's captions do not say the paused frame shows it.

The M1 recording (`m1-demo.webm`, its poster) and its three stills (`editor-preview`, `export-progress`,
`export-complete`) were removed on 3 December; they are in the site's git history.

## render/ (M1 gate frames)

Copied from `E:\projects\Vidai\target\m1\validate\render\` (written by `just m1-gate`; the folder is not committed in the
product repo and was not modified). They are frames of the saved M1 project rendered by `cutweave render` from decoded,
self-generated test clips (frames 30 and 255 of the 12 s cut at 30 fps). Resized from 1920 x 1080 PNG to 960 x 540
WebP (`libwebp -quality 85`), so they are not byte copies. Labelled "Rendered by cutweave render from decoded test clips
(M1 gate)". Used on `/how-it-works/`.

| File here | Source | Notes |
|---|---|---|
| `render/m1-f00030.webp` | `target/m1/validate/render/f00030.png` | Frame 30, from the H.264 1080p60 clip. 48.9 dB PSNR against the exported frame. |
| `agents/render-frame-5s.jpg` | The `render_frame` image block (`t: "5s"`), base64-decoded as received, from the recorded MCP run `docs/captures/2026-11-26-real-media-run.jsonl` (`scripts/capture-mcp-run.mjs`, binary built from product commit `24a5c01`). It shows the self-generated corpus clip `hevc_10bit_sdr.mp4` (`testdata/corpus.toml`) | 768 x 432 JPEG, 19,004 bytes. Used on `/agents/#real-run`. |
| `render/m1-f00255.webp` | `target/m1/validate/render/f00255.png` | Frame 255, from the rotated variable-frame-rate clip. 47.7 dB. |

Frame 150 (`f00150.png`) was not used.
