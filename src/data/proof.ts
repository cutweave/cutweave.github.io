// SPDX-License-Identifier: GPL-3.0-or-later
// Measured results, in three groups with three honesty labels.
//   Updated for product origin/main c3262d17 (2026-12-03): the formal M2 run on the reference machine added; work-package
//   numbers it replaces (export speed, edit round trip, proxy scrub) removed from the work-package group.
//   Reference machine: docs/content-inventory.md section 9 "Formal run on the reference machine" (docs/reviews/m2-exit.md
//   section 2). Label "Measured on the reference machine": one interim Windows machine with an AMD integrated GPU.
//   Spikes (Phase 0 prototypes): docs/content-inventory.md section 9 "Benchmark numbers from spikes" (M0 and each
//   spike README). Label "Measured in a spike", one Windows laptop.
//   Work packages (the real code, since Phase 0): docs/content-inventory.md section 9 "Numbers measured in
//   work-package tests". Label "Measured in a work package test", one dev machine. Sources are merge and commit
//   messages in the product repo; each item carries its WP id.
// GAP-09 (partly closed): the M2 numbers are formal, on one Windows reference machine. macOS and Linux reference runs are
// waived until those machines exist. Replace with the budget dashboard when WP-7D lands.

export interface ProofItem {
  id: string;
  /** The big number, as text. */
  value: string;
  /** Short unit or qualifier shown beside the number. */
  unit?: string;
  /** What was measured. */
  label: string;
  /** One line on what it means. */
  meaning: string;
  /** Work package, for numbers measured in the real code. */
  source?: string;
  /** Included in the short landing-page variant of its group. */
  featured?: boolean;
  /** Against its architecture §19 budget, for the reference-machine group. Misses are shown as plainly as passes. */
  verdict?: 'pass' | 'miss';
}

/** The formal M2 run on the reference machine (docs/reviews/m2-exit.md section 2), release build, quiet machine. */
export const PROOF_REF: ProofItem[] = [
  { id: 'ref-timeline', value: '60', unit: 'fps', label: 'Timeline, 5,000 items', verdict: 'pass', featured: true,
    meaning: 'Panning and zooming, frame p95 16.8 ms. Budget 55 fps.' },
  { id: 'ref-rtt', value: '12.7', unit: 'ms', label: 'Edit round trip in the app, p95', verdict: 'pass', featured: true,
    meaning: 'From the editor to the engine and back on screen. 0.9 ms of it in the engine. Budget 16 ms.' },
  { id: 'ref-open', value: '0.20', unit: 's', label: 'Open a 1-hour project', verdict: 'pass',
    meaning: '27 ms of it in the engine. Budget 2 s.' },
  { id: 'ref-scrub', value: '21.7', unit: 'ms', label: 'Scrub, proxy or intra-frame, p95', verdict: 'pass', featured: true,
    meaning: 'Budget 80 ms.' },
  { id: 'ref-scrub4k', value: '182', unit: 'ms', label: 'Scrub, 4K long-GOP, p95', verdict: 'miss', featured: true,
    meaning: 'Misses the 150 ms budget on 1-second GOPs. Converting the whole 4K frame on the GPU costs 35 to 55 ms per seek. 8-second GOPs take 730 ms and scrub through proxies. Waived until M3 (#311).' },
  { id: 'ref-1080p60', value: '1,350', unit: 'dropped frames', label: '1080p60 playback, 60 s', verdict: 'miss', featured: true,
    meaning: 'Misses the budget of none: median of three runs, 1,598 in the worst. Three 1080p layers with blends and a caption take about 25 ms a frame on this GPU, against 16.7 ms. Waived until M3 (#311).' },
  { id: 'ref-av', value: '1.2', unit: 'ms', label: 'A/V offset, p95', verdict: 'pass',
    meaning: 'Worst 10.4 ms in three runs. A 30-minute soak had no drift. Budget 40 ms.' },
  { id: 'ref-export', value: '2.98×', unit: 'real time', label: '1080p export', verdict: 'pass', featured: true,
    meaning: 'Budget 2×.' },
  { id: 'ref-start', value: '1.19', unit: 's', label: 'App start', verdict: 'pass',
    meaning: 'Budget 2.5 s.' },
  { id: 'ref-memory', value: '644', unit: 'MB', label: 'Idle memory', verdict: 'pass',
    meaning: 'Budget 1.5 GB.' },
];

/** Phase 0 spikes. Throwaway prototypes, not product code. */
export const PROOF: ProofItem[] = [
  { id: 'scrub', value: '49.5', unit: 'ms', label: 'Scrub, p95', featured: true,
    meaning: 'From scrub to pixel on the preview path, against an 80 ms budget.' },
  { id: 'clips', value: '5,000', unit: 'clips', label: 'Timeline at 60 fps', featured: true,
    meaning: 'A Canvas2D timeline stays smooth with 5,000 clips and hit-tests in under 0.1 ms.' },
  { id: 'audio', value: '0', unit: 'underruns', label: 'Audio, 10-minute soak',
    meaning: 'No dropped audio and no real-time allocations, with drift of +11 ppm.' },
  { id: 'sandbox', value: '35/35', label: 'Sandbox escapes contained', featured: true,
    meaning: 'Compositions run in a sandbox, and every attempt to break out was stopped.' },
  { id: 'agent', value: '3/3', label: 'Agent runs, no screenshots', featured: true,
    meaning: 'Claude Code imported, cut and rendered a frame over MCP, three times out of three.' },
  { id: 's3', value: '102–129', unit: 'ms', label: '4K seek, hardware decode, p95', featured: false,
    meaning: 'Cold seek in a 4K clip with a 1 s GOP on NVDEC and D3D11VA, against 195 ms on the CPU and a 150 ms budget. With 8 s GOPs it is 518 to 768 ms, so those files scrub through proxies.' },
  { id: 'gpu', value: '≤ 1', unit: 'code value', label: 'Difference between GPU vendors',
    meaning: 'The same frame on NVIDIA and AMD differs by at most one code value.' },
];

/** The real code, measured in work-package tests since Phase 0. */
export const PROOF_WP: ProofItem[] = [
  { id: 'm1-crash', value: '40', unit: 'crash trials', label: 'M1: 0 lost, 0 doubled commands', source: 'WP-1O.04', featured: true,
    meaning: '20 engine kills and 20 whole-app kills in a 30-command edit. The editor came back 0.9 to 1.9 s after an engine kill, and every restored document matched an uninterrupted run.' },
  { id: 'm1-bytes', value: '5,907,413', unit: 'bytes', label: 'UI export equals agent export', source: 'WP-1O.04', featured: true,
    meaning: 'The same cut made by hand in the editor and by a scripted agent over MCP exports a byte-identical 12 s 1080p MP4.' },
  { id: 'seek', value: '500/500', label: 'Frame-exact seeks, every test file', source: 'WP-1D.03', featured: true,
    meaning: '4K long-GOP H.264, HEVC 10-bit, ProRes, variable frame rate and open GOP, on generated media.' },
  { id: 'psnr', value: '47.7–48.9', unit: 'dB', label: 'Exported frame against rendered frame', source: 'WP-1O.04',
    meaning: 'Frames 30, 150 and 255 of the M1 export, decoded and compared with the same frames from cutweave render, in the export’s own BT.709 4:2:0 color space. Converted back to RGB it is 35.3 to 37.5 dB, which is chroma subsampling on saturated test bars.' },
  { id: 'golden18', value: '18/18', label: 'Golden frames bit-identical', source: 'WP-1O.04', featured: true,
    meaning: 'Six projects rendered on the software adapter, each identical to its reference, and identical again through the export readback. CLI, MCP and RPC saved documents match in 8 of 8 parity tests.' },
  { id: 'proxy', value: '2.0–3.3×', unit: 'realtime', label: 'Proxy generation for 4K', source: 'WP-2F.01',
    meaning: 'Background proxies for 4K sources, resuming after a hard kill, with 502 of 502 variable-frame-rate frames mapped.' },
  { id: 'rtt', value: '26', unit: 'µs', label: 'No-op command, p95', source: 'WP-1B.03',
    meaning: 'A do-nothing command through the single-writer document actor. The budget for a full edit round trip is 16 ms.' },
  { id: 'kill', value: '20', unit: 'random kills', label: 'Crash recovery', source: 'WP-1C.02',
    meaning: 'A 500-operation session was killed at 20 random points. Each time, recovery matched the uninterrupted run.' },
  { id: 'audio-wp', value: '0', unit: 'underruns', label: 'Real audio device, 10 minutes', source: 'WP-1G.02',
    meaning: 'An eight-source mix through WASAPI: no xruns, no heap use in the callback, and a clock that never went backwards.' },
  { id: 'frame', value: '8.2–8.6', unit: 'ms', label: 'Frame for an agent, p50', source: 'WP-1F.03',
    meaning: 'A 1080p frame rendered, read back and encoded to a 768 px JPEG on an RTX 3080 laptop GPU. Budget 150 ms.' },
  { id: 'present', value: '60', unit: 'fps', label: 'Preview into Electron', source: 'WP-1H.03',
    meaning: 'No gaps, and about 0.7 to 0.9 ms to copy a 1080p frame out of shared memory.' },
  { id: 'mcp', value: '3.6k', unit: 'tokens', label: 'MCP tool list, 18 tools', source: 'WP-1J.01',
    meaning: 'The standard profile. The minimal profile is 9 tools in about 1.2k tokens.' },
  { id: 'goldens', value: '≤ 1', unit: 'code value', label: 'GPU against software', source: 'WP-1F.02',
    meaning: 'Each GPU reproduces its own golden frames bit for bit, and every set is within one 8-bit code of the software renderer.' },
];

export const PROOF_REF_LABEL = 'Measured on the reference machine';
export const PROOF_REF_FOOTNOTE =
  'Formal run for the M2 exit, 3 December 2026: ref-win-igpu, an interim reference machine (a Windows laptop with an AMD Radeon integrated GPU), release build, nothing else running. macOS and Linux not measured.';
export const PROOF_LABEL = 'Measured in a spike';
export const PROOF_FOOTNOTE = 'Informal, one Windows laptop. Formal runs pending.';
export const PROOF_WP_LABEL = 'Measured in a work package test';
export const PROOF_WP_FOOTNOTE = 'Informal, one dev machine. Formal runs pending.';
export const PROOF_BLOCKED =
  'Not measured yet: the budgets on macOS and Linux (waived until reference machines exist), and crashes inside export and proxy jobs on real media (#424). Two Windows budgets miss and are due at M3 exit (#311).';
