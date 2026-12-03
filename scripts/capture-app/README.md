# Capturing the real app for the site

How the editor recording, the agent recording and the app stills on the site were made, so they can be made again.
Every file is the real Cutweave desktop app with its real engine (FFmpeg build), driven by Playwright like a person
(clicks, drags, keys and the app's own dialogs; only the OS file picker is stubbed). The footage is generated test media
only: no film, trailer, downloaded clip or camera footage.

## Files

| File | What it is |
|---|---|
| `make-media.mjs` | Makes the generated clips with FFmpeg's `lavfi` sources and writes `media-commands.txt`, the exact command of each clip. |
| `media-commands.txt` | The record: one ffmpeg command per clip. |
| `capture-kit.ts` | Shared capture helpers: the demo folder, a drawn pointer (Playwright's video has none), gliding clicks and drags, scene marks, stills. |
| `site-editor.spec.ts` | The editor recording and most stills. |
| `site-agent.spec.ts` | The "agent edits while you watch" recording: a scripted MCP client attached to the app's engine. |
| `run-capture.sh` | Copies a spec and the kit into a product worktree and runs it under the GPU lock on the hidden desktop. |
| `finish-media.mjs` | Cuts and encodes the videos (VP9, no sound), covers the export dialog's path field, adds the agent captions, and converts the stills to WebP. |

The specs are never committed to the product repo; they are copied into `apps/desktop/e2e/capture/` of a product
worktree only to run.

## Steps (Windows, Git Bash)

1. A detached worktree of the product repo at the pinned commit (here `46d43178`), then in it:
   `pnpm install --offline --frozen-lockfile`, `. scripts/ffmpeg/env.sh`, `just e2e-build` (with `CARGO_BUILD_JOBS=4`).
2. The media, into the worktree's `.tmp/Demo/media` (a short neutral folder; projects go next to it):
   `node scripts/capture-app/make-media.mjs --ffmpeg <bundle>/bin/ffmpeg.exe --out <worktree>/.tmp/Demo/media`
3. The captures, one at a time:
   `bash scripts/capture-app/run-capture.sh <worktree> site-editor video` and
   `bash scripts/capture-app/run-capture.sh <worktree> site-agent video`.
   Output goes to `<worktree>/.tmp/capture-out/`: the raw `main-window-1.webm` of each, scene marks, `agent-calls.json`,
   `agent-frame-2.5s.jpg` and the PNG stills.
4. Look at the raw recordings and pick the cuts, then run `finish-media.mjs` with them (the values used are in
   `src/assets/README.md`). The caption font is JetBrains Mono (OFL), converted from the site's own
   `@fontsource-variable/jetbrains-mono` WOFF2 with fontTools:
   `python -c "from fontTools.ttLib import TTFont; f=TTFont('<woff2>'); f.flavor=None; f.save('<ttf>')"`.
5. Check every frame of every published file for anything private (step below), then copy into the site.

## Privacy check

Nothing personal may be on screen: no user name, e-mail, token or local path. The projects live in a folder under the
worktree, so any field that shows a path shows a local path:

- The New project dialog (its Location field) is only in the set-up part, which is cut.
- The export dialog's "Save to" field is masked in its still (Playwright `mask`) and covered with a plain box in the
  video (`drawbox` over the field's box while the dialog is open).
- Every published video is checked by extracting all its frames at 2 fps into a contact sheet and looking at each,
  and every still is looked at whole.
