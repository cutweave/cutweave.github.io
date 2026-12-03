// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Turn the raw captures into the site's media (scripts/capture-app/README.md).
 *
 * Usage:
 *   node scripts/capture-app/finish-media.mjs --ffmpeg <ffmpeg> --in <capture-out folder> --font <JetBrains Mono .ttf>
 *
 * - The editor video: the cuts below from the raw Playwright recording, joined with hard cuts, the export dialog's
 *   "Save to" field covered with a plain box while it is on screen (it shows a local path), VP9 without sound;
 *   and a poster frame.
 * - The agent video: one stretch of the raw recording, with a caption band under it naming each MCP tool call at the
 *   time the client sent it (from agent-calls.json, written by the capture); VP9 without sound; and a poster frame.
 * - The stills: PNG screenshots to WebP. Paths were masked when the screenshot was taken.
 *
 * The cut lists are times in the raw recordings, chosen by looking at them; OFFSET is how far the recording's clock is
 * behind the capture's own (the recording starts when the window opens).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const ffmpeg = arg('ffmpeg');
const input = arg('in');
const font = arg('font');
if (!ffmpeg || !input) {
  console.error('usage: node scripts/capture-app/finish-media.mjs --ffmpeg <ffmpeg> --in <capture-out> [--font <ttf>]');
  process.exit(2);
}
const run = (args) => {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}`);
};
const kb = (f) => `${Math.round(statSync(f).size / 1024)} KB`;
const vp9 = ['-c:v', 'libvpx-vp9', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p', '-an'];
const media = join(root, 'public', 'media');
const assets = join(root, 'src', 'assets', 'app');
mkdirSync(media, { recursive: true });
mkdirSync(assets, { recursive: true });

// ---- the editor video ----
const EDITOR = {
  raw: join(input, 'video-site-editor', 'main-window-1.webm'),
  // [start, end] in the raw recording, seconds.
  cuts: JSON.parse(process.env.EDITOR_CUTS ?? 'null'),
  // The "Save to" field while the export dialog is open: [from, to] in the raw recording, and its box in pixels.
  cover: JSON.parse(process.env.EDITOR_COVER ?? 'null'),
  crf: Number(process.env.EDITOR_CRF ?? 38),
  poster: Number(process.env.EDITOR_POSTER ?? 3),
};
if (EDITOR.cuts !== null && existsSync(EDITOR.raw)) {
  const parts = [];
  let chain = '[0:v]';
  if (EDITOR.cover !== null) {
    const { from, to, x, y, w, h } = EDITOR.cover;
    chain += `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=0x1d1d20:t=fill:enable='between(t,${from},${to})',`;
  }
  chain += `split=${EDITOR.cuts.length}${EDITOR.cuts.map((_, i) => `[s${i}]`).join('')}`;
  parts.push(chain);
  EDITOR.cuts.forEach(([a, b], i) => parts.push(`[s${i}]trim=${a}:${b},setpts=PTS-STARTPTS[c${i}]`));
  parts.push(`${EDITOR.cuts.map((_, i) => `[c${i}]`).join('')}concat=n=${EDITOR.cuts.length}:v=1:a=0,fps=30[v]`);
  const out = join(media, 'editor-demo.webm');
  run(['-i', EDITOR.raw, '-filter_complex', parts.join(';'), '-map', '[v]', ...vp9, '-crf', String(EDITOR.crf), out]);
  run(['-ss', String(EDITOR.poster), '-i', out, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', join(media, 'editor-demo-poster.webp')]);
  console.log(`editor-demo.webm ${kb(out)}`);
}

// ---- the agent video ----
const AGENT = {
  raw: join(input, 'video-site-agent', 'main-window-1.webm'),
  cut: JSON.parse(process.env.AGENT_CUT ?? 'null'),
  offset: Number(process.env.AGENT_OFFSET ?? 0),
  crf: Number(process.env.AGENT_CRF ?? 38),
  poster: Number(process.env.AGENT_POSTER ?? 10),
};
if (AGENT.cut !== null && existsSync(AGENT.raw) && font) {
  const { calls } = JSON.parse(readFileSync(join(input, 'agent-calls.json'), 'utf8'));
  const [a, b] = AGENT.cut;
  const fontPath = font.replace(/\\/g, '/').replace(/^([A-Za-z]):/, '$1\\:');
  const esc = (t) => t.replace(/\\/g, '\\\\').replace(/'/g, '\u2019').replace(/:/g, '\\:').replace(/%/g, '\\%');
  const band = 64;
  const draws = [
    `drawtext=fontfile='${fontPath}':text='MCP agent':x=24:y=800+(${band}-text_h)/2:fontsize=17:fontcolor=0x6aa5ff`,
  ];
  calls.forEach((c, i) => {
    const from = c.at - AGENT.offset - a;
    const to = i + 1 < calls.length ? calls[i + 1].at - AGENT.offset - a : b - a;
    draws.push(
      `drawtext=fontfile='${fontPath}':text='${esc(c.caption)}':x=150:y=800+(${band}-text_h)/2:fontsize=17:fontcolor=0xf2f2f2:enable='between(t,${from.toFixed(2)},${to.toFixed(2)})'`,
    );
  });
  const graph = `[0:v]trim=${a}:${b},setpts=PTS-STARTPTS,pad=1280:${800 + band}:0:0:color=0x141416,${draws.join(',')},fps=30[v]`;
  const out = join(media, 'agent-live.webm');
  run(['-i', AGENT.raw, '-filter_complex', graph, '-map', '[v]', ...vp9, '-crf', String(AGENT.crf), out]);
  run(['-ss', String(AGENT.poster), '-i', out, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', join(media, 'agent-live-poster.webp')]);
  console.log(`agent-live.webm ${kb(out)}`);
}

// ---- stills ----
const STILLS = JSON.parse(process.env.STILLS ?? 'null'); // { "<png name>": "<webp name>" }
if (STILLS !== null) {
  for (const [png, webp] of Object.entries(STILLS)) {
    const from = join(input, 'stills', `${png}.png`);
    const to = join(assets, `${webp}.webp`);
    run(['-i', from, '-c:v', 'libwebp', '-quality', '84', to]);
    console.log(`${webp}.webp ${kb(to)}`);
  }
}
writeFileSync(join(input, 'finished.txt'), `${new Date().toISOString()}\n`);
