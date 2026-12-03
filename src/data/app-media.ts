// SPDX-License-Identifier: GPL-3.0-or-later
// The real app on the site: the editor recording, the "agent edits while you watch" recording and the stills.
// All of it was captured from the real Cutweave app built from the product repo at origin/main 46d43178 on
// 3 December 2026 (Windows 11, debug build, the engine with FFmpeg), driven by the Playwright scripts in
// scripts/capture-app/. Every clip on screen is generated test media (scripts/capture-app/media-commands.txt).
// Sources and how each file was made: src/assets/README.md. GAP-01 and GAP-02 in docs/content-gaps.md.
import type { ImageMetadata } from 'astro';
import keyframeLanes from '../assets/app/keyframe-lanes.webp';
import graphEditor from '../assets/app/graph-editor.webp';
import mixer from '../assets/app/mixer.webp';
import exportDialog from '../assets/app/export-dialog.webp';
import exportQueue from '../assets/app/export-queue.webp';
import busyTimeline from '../assets/app/busy-timeline.webp';
import settings from '../assets/app/settings.webp';
import verticalFill from '../assets/app/vertical-blurred-fill.webp';
import compoundClip from '../assets/app/compound-clip.webp';
import agentTitle from '../assets/app/agent-title.webp';

/** The label every recording and still carries. */
export const REAL_APP_LABEL = 'Real app, recorded 3 December 2026, pre-alpha, Windows. Footage: generated test media.';

export interface Still {
  img: ImageMetadata;
  alt: string;
  cap: string;
}

export const EDITOR_VIDEO = {
  src: '/media/editor-demo.webm',
  poster: '/media/editor-demo-poster.webp',
  width: 1280,
  height: 800,
  seconds: 30,
  description:
    'A 30-second silent screen recording of the Cutweave editor on Windows, cut together from one scripted run. A project of generated clips sits on two video and two audio tracks. It plays. A ripple trim shortens the first clip, and everything after it moves up. A test pattern on the upper track is scaled to 45% in the Inspector and its position is keyed at three times; the graph editor shows the curve, and its middle key is made a bezier and dragged. The mixer’s meters move while the picture in picture slides across. Then the export dialog starts a 1080p MP4, its progress moves to the Exports panel, and the app reports 870 frames exported.',
  foot:
    'The clips are generated with FFmpeg (a Mandelbrot zoom, gradients, the Game of Life, test patterns and a sine-wave music bed), not filmed. The pointer is drawn by the capture script, because the recorder does not show one. The waits between steps are cut out, and the export dialog’s file path is covered. It is a test recording, not a sample project, and there is no download yet.',
};

export const AGENT_VIDEO = {
  src: '/media/agent-live.webm',
  poster: '/media/agent-live-poster.webp',
  width: 1280,
  height: 864,
  seconds: 23,
  description:
    'A 23-second silent recording of the Cutweave editor on Windows with a project open: one generated clip on the timeline. A scripted MCP client connects to the same engine with cutweave mcp --attach, and the app says an agent is connected. The client places two more clips, trims one (the main track closes up), adds a video track and puts a test pattern on it as a picture in picture, adds an audio track with a music bed, adds a title with text.add, drops a marker and moves the playhead. Each change shows on the timeline as it is made. Then the person presses Play, and the title, the picture in picture and the clips play. At this version a paused frame does not draw the title yet; playback does.',
  foot:
    'The band under the window names each MCP call when the client sent it. It was added afterwards from the client’s own log; the window above it is unchanged. The client is a short script, not a language model. The clips are generated test media.',
};

/** Stills of the editor, shown under the recording on /roadmap/. */
export const EDITOR_STILLS: Still[] = [
  {
    img: graphEditor,
    alt: 'The editor with the graph editor open under the preview: a blue curve for the X position rising from about -0.3 to 0.3 and falling back to 0, an orange flat line for Y, the middle key selected with its time and value in fields above. The preview shows a colour-bar picture in picture over a violet Mandelbrot frame.',
    cap: 'The graph editor: the position curve of a picture in picture, its middle key selected.',
  },
  {
    img: keyframeLanes,
    alt: 'The timeline with a keyframe lane open under a test-pattern clip, showing Position keys as diamonds. The Inspector on the right shows Position, Rotation and Scale with keyframe diamonds; scale is 45 percent.',
    cap: 'Keyframe lanes under the clip, and the Inspector’s keyed position and 45% scale.',
  },
  {
    img: mixer,
    alt: 'The mixer beside the preview: strips for A1 and A2 and the master with faders, pan knobs, mute, solo and record buttons, green level meters, and a limiter with momentary, short-term and integrated loudness readouts.',
    cap: 'The mixer while it plays: level meters, pan, mute and solo, and the master’s loudness.',
  },
  {
    img: exportDialog,
    alt: 'The Export video dialog: preset H.264 MP4 1080p, a summary of 1920 by 1080, 30 fps, H.264 plus AAC, length 29 seconds, up to about 25 MB, the range choices Whole sequence, In to out, Custom and Markers, and the Export and Add to queue buttons. The Save to field is covered.',
    cap: 'The export dialog: a preset, the range, and Export or Add to queue. The file path is covered.',
  },
  {
    img: exportQueue,
    alt: 'The Exports panel beside the preview listing Demo reel.mp4 at 79 percent, 1920 by 1080, 29 seconds, 107.2 frames per second, about 2 seconds left, and the top bar reading Exporting 79%.',
    cap: 'The Exports panel: the export runs in the background while you keep editing.',
  },
  {
    img: busyTimeline,
    alt: 'A timeline with three video tracks and two audio tracks: gradient, Mandelbrot, colour-field and Game of Life clips with thumbnails on V1, test patterns on V2, their sound and a music bed below with waveforms. The preview shows SMPTE colour bars, selected, with transform handles.',
    cap: 'A fuller timeline: generated clips with filmstrips and waveforms, the bin marking used media.',
  },
  {
    img: verticalFill,
    alt: 'A 9:16 sequence in the preview: a landscape gradient clip across the middle with a blurred, dimmed copy of it filling the bars above and below, and the Sequence section of the Inspector showing 1080 by 1920 and Fill set to Blurred picture.',
    cap: 'A 9:16 sequence: a landscape clip with a blurred copy of the picture filling the bars.',
  },
  {
    img: compoundClip,
    alt: 'The timeline after making a compound clip: one clip named Compound 2 on the video and audio tracks of a 9:16 sequence, a tab for it beside Sequence 1, and a Compound 2 card in the media bin.',
    cap: 'A compound clip: two clips made into one, with a tab to open it.',
  },
  {
    img: settings,
    alt: 'The Settings dialog on the Appearance page: theme Dark, Light or Match system; interface scale from 90 to 150 percent; density Standard or Comfortable; reduce motion. A list of pages on the left from General to Notifications.',
    cap: 'Settings: one dialog with pages, here Appearance.',
  },
];

/** The title an agent added, drawn by the text engine in the preview (on /how-it-works/). */
export const TITLE_STILL: Still = {
  img: agentTitle,
  alt: 'The editor playing the agent’s edit: the preview shows the title “Edited live by an agent” in white over a gradient, with a small colour-bar test pattern in the top right corner, and the timeline has a title track T1 above two video tracks and two audio tracks.',
  cap: 'A title from the text engine, added by an agent with text.add, drawn by the compositor while the project plays.',
};

export const VERTICAL_STILL: Still = EDITOR_STILLS[6] as Still;
