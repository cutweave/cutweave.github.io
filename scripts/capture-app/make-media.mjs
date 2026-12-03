// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Make the generated test media the site's app recordings use (GAP-01, GAP-02).
 *
 * Usage:
 *   node scripts/capture-app/make-media.mjs --ffmpeg <path to ffmpeg> --out <folder>
 *
 * Every clip is made by FFmpeg's own `lavfi` sources (mandelbrot, gradients, life, cellauto, testsrc2, smptehdbars,
 * color, aevalsrc, sine): no film, no downloaded clip, no camera footage. Resolutions and frame rates differ on purpose
 * (a 9:16 clip, 720p, 60 fps, 25 fps, 24 fps), so the editor shows mixed media. The same command gives the same clip:
 * every random source has a fixed seed.
 *
 * It also writes `media-commands.txt` next to this script: the exact ffmpeg command of every clip, with `ffmpeg` for the
 * program and the clip's file name for the output, so a clip can be made again by hand.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const ffmpeg = arg('ffmpeg');
const out = arg('out');
if (!ffmpeg || !out) {
  console.error('usage: node scripts/capture-app/make-media.mjs --ffmpeg <ffmpeg> --out <folder>');
  process.exit(2);
}

const h264 = (fps) => ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-g', String(fps * 2)];
const aac = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000'];
const common = ['-hide_banner', '-loglevel', 'error', '-y'];

// A four-chord music bed (C, Am, F, G, two seconds each): a soft pad, a plucked arpeggio in eighths and a bass note,
// all sines, with an echo. One expression; the stereo channels share it.
const musicExpr = [
  'st(0,floor(mod(t,8)/2))',
  'st(1,if(eq(ld(0),0),261.63,if(eq(ld(0),1),220,if(eq(ld(0),2),174.61,196))))',
  'st(2,if(eq(ld(0),0),329.63,if(eq(ld(0),1),261.63,if(eq(ld(0),2),220,246.94))))',
  'st(3,if(eq(ld(0),0),392,if(eq(ld(0),1),329.63,if(eq(ld(0),2),261.63,293.66))))',
  'st(4,mod(floor(t*4),4))',
  'st(5,if(eq(ld(4),0),ld(1),if(eq(ld(4),1),ld(2),if(eq(ld(4),2),ld(3),2*ld(1)))))',
  '0.07*(1-exp(-2*mod(t,2)))*(sin(2*PI*ld(1)*t)+sin(2*PI*ld(2)*t)+sin(2*PI*ld(3)*t))' +
    '+0.16*exp(-7*mod(t,0.25))*(sin(4*PI*ld(5)*t)+0.3*sin(8*PI*ld(5)*t))' +
    '+0.16*exp(-1.2*mod(t,2))*sin(PI*ld(1)*t)',
].join(';');

/** name, then the ffmpeg arguments after the common ones (inputs, filters, codecs), output last. */
const CLIPS = [
  {
    name: 'music_bed_48k.wav',
    what: 'A 24 s four-chord music bed: sine pad, arpeggio and bass, with an echo; 48 kHz stereo',
    args: [
      '-f', 'lavfi', '-i', `aevalsrc=exprs='${musicExpr}':c=stereo:s=48000:d=24`,
      '-af', 'aecho=0.8:0.6:120|240:0.25|0.15,afade=t=in:d=1,afade=t=out:st=22:d=2,volume=0.9',
      '-c:a', 'pcm_s16le',
    ],
  },
  {
    name: 'aurora_1080p30.mp4',
    what: 'A slowly turning linear gradient in navy, teal, marigold and plum; 1920 x 1080, 30 fps, 12 s, with the music bed',
    args: [
      '-f', 'lavfi', '-i', 'gradients=s=1920x1080:r=30:d=12:type=linear:nb_colors=4:c0=0x0b1d3a:c1=0x1f7a8c:c2=0xe8a33d:c3=0x5c2a7a:x0=0:y0=0:x1=1920:y1=1080:speed=0.008',
      '-f', 'lavfi', '-i', `aevalsrc=exprs='${musicExpr}':c=stereo:s=48000:d=12`,
      '-filter_complex', '[1:a]aecho=0.8:0.6:120|240:0.25|0.15,afade=t=in:d=0.5,afade=t=out:st=11:d=1[a]',
      '-map', '0:v', '-map', '[a]', ...h264(30), ...aac, '-shortest',
    ],
  },
  {
    name: 'mandelbrot_720p25.mp4',
    what: 'A Mandelbrot zoom into the seahorse valley, hue turned to violet; 1280 x 720, 25 fps, 10 s, with a low two-note drone',
    args: [
      '-f', 'lavfi', '-i', 'mandelbrot=s=1280x720:r=25:maxiter=1500:end_pts=250:end_scale=0.02:outer=normalized_iteration_count:inner=mincol,hue=h=140',
      '-f', 'lavfi', '-i', "aevalsrc=exprs='0.14*sin(2*PI*110*t)*(0.6+0.4*sin(2*PI*0.25*t))+0.08*sin(2*PI*164.81*t)':c=stereo:s=48000:d=10",
      '-map', '0:v', '-map', '1:a', '-t', '10', ...h264(25), ...aac,
    ],
  },
  {
    name: 'life_1080p30.mp4',
    what: "Conway's Game of Life in marigold on navy, with a dark teal trail; 320 x 180 cells scaled to 1920 x 1080, 30 fps, 10 s, silent",
    args: [
      '-f', 'lavfi', '-i', 'life=s=320x180:r=30:seed=42:mold=8:life_color=#f2b134:death_color=#0e1628:mold_color=#16384a,scale=1920:1080:flags=neighbor',
      '-t', '10', ...h264(30),
    ],
  },
  {
    name: 'cellauto_vertical_1080x1920.mp4',
    what: 'Cellular automaton rule 110 scrolling up, in marigold on navy; 1080 x 1920 (9:16), 30 fps, 10 s, silent',
    args: [
      '-f', 'lavfi', '-i', "cellauto=s=270x480:r=30:rule=110:random_seed=9:start_full=1:scroll=1,format=rgb24,lutrgb=r='if(gt(val,128),242,14)':g='if(gt(val,128),177,22)':b='if(gt(val,128),52,40)',scale=1080:1920:flags=neighbor",
      '-t', '10', ...h264(30),
    ],
  },
  {
    name: 'testsrc2_720p60.mp4',
    what: 'The testsrc2 test pattern; 1280 x 720, 60 fps, 8 s, with a 440 Hz tone that beeps every second',
    args: [
      '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=60:d=8',
      '-f', 'lavfi', '-i', 'sine=f=440:beep_factor=2:sample_rate=48000:d=8',
      '-filter_complex', '[1:a]volume=0.3,aformat=channel_layouts=stereo[a]',
      '-map', '0:v', '-map', '[a]', ...h264(60), ...aac,
    ],
  },
  {
    name: 'smptehdbars_1080p25.mp4',
    what: 'SMPTE HD colour bars; 1920 x 1080, 25 fps, 6 s, with a 1 kHz line-up tone at -20 dB',
    args: [
      '-f', 'lavfi', '-i', 'smptehdbars=s=1920x1080:r=25:d=6',
      '-f', 'lavfi', '-i', 'sine=f=1000:sample_rate=48000:d=6',
      '-filter_complex', '[1:a]volume=-20dB,aformat=channel_layouts=stereo[a]',
      '-map', '0:v', '-map', '[a]', ...h264(25), ...aac,
    ],
  },
  {
    name: 'colourfield_1080p24.mp4',
    what: 'A slow colour field: one colour turning once round the hue circle, with a vignette; 1920 x 1080, 24 fps, 12 s, silent',
    args: [
      '-f', 'lavfi', '-i', 'color=c=0x2b4f7a:s=1920x1080:r=24:d=12,hue=h=30*t:s=1.3,vignette=angle=PI/4',
      ...h264(24),
    ],
  },
];

mkdirSync(out, { recursive: true });
const record = [
  '# The generated test media of the site recordings (scripts/capture-app/make-media.mjs).',
  '# Each line is the exact command; `ffmpeg` is the FFmpeg 8.1 build of the product repo (BtbN n8.1 win64 gpl shared).',
  '',
];
const quote = (a) => (/^[\w@%+=:,./#-]+$/.test(a) ? a : `"${a.replace(/(["\\$`])/g, '\\$1')}"`);
for (const clip of CLIPS) {
  const args = [...common, ...clip.args, join(resolve(out), clip.name)];
  record.push(`# ${clip.name}: ${clip.what}`);
  record.push(['ffmpeg', ...common, ...clip.args, clip.name].map(quote).join(' '), '');
  const started = Date.now();
  const r = spawnSync(ffmpeg, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) {
    console.error(`ffmpeg failed on ${clip.name}`);
    process.exit(1);
  }
  console.log(`${clip.name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
}
writeFileSync(join(here, 'media-commands.txt'), record.join('\n'));
