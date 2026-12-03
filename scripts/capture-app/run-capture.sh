#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Runs one capture spec against a product worktree (scripts/capture-app/README.md):
#   bash scripts/capture-app/run-capture.sh <product worktree> <site-editor|site-agent> [video]
# Copies the spec and capture-kit.ts into <worktree>/apps/desktop/e2e/capture/ (never committed
# there), and runs it under the product's GPU lock on the hidden desktop, with Playwright's video
# on when the third argument is "video". Media: <worktree>/.tmp/Demo/media (make-media.mjs);
# output: <worktree>/.tmp/capture-out/.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
wt="$(cd "$1" && pwd)"
spec="$2"
mkdir -p "$wt/apps/desktop/e2e/capture" "$wt/.tmp/capture-out"
cp "$here/capture-kit.ts" "$here/$spec.spec.ts" "$wt/apps/desktop/e2e/capture/"
cd "$wt"
export CAPTURE_DEMO="$wt/.tmp/Demo" CAPTURE_OUT="$wt/.tmp/capture-out"
# A fresh project each run (the media stays).
case "$spec" in
  site-editor) rm -rf "$CAPTURE_DEMO/Demo reel" "$CAPTURE_DEMO/Vertical short" ;;
  site-agent) rm -rf "$CAPTURE_DEMO/Agent demo" ;;
esac
video=""
if [ "${3:-}" = "video" ]; then
  rm -rf "$wt/.tmp/capture-out/video-$spec" && mkdir -p "$wt/.tmp/capture-out/video-$spec"
  video="CUTWEAVE_E2E_VIDEO_DIR=$wt/.tmp/capture-out/video-$spec"
fi
python scripts/gpu-lock.py -- python scripts/hidden-desktop.py -- "C:/Program Files/Git/bin/bash.exe" -c \
  ". scripts/ffmpeg/env.sh && export TMP='$wt/.tmp' TEMP='$wt/.tmp' TMPDIR='$wt/.tmp' $video && pnpm --filter @cutweave/desktop exec playwright test e2e/capture/$spec.spec.ts --reporter=list"
