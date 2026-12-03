// SPDX-License-Identifier: GPL-3.0-or-later
// The site's "agent edits while you watch" recording (scripts/capture-app/README.md). The app is
// open on a project; a person has imported generated test media and put one clip on the timeline.
// Then a scripted MCP client, `cutweave mcp --attach` to the app's own engine (the transport an
// agent such as Claude Code uses, docs/reference/mcp-clients.md in the product repo), edits the
// same project with MCP tools while the window shows each change live: clips placed and trimmed,
// a picture in picture, a music bed, a title from the text engine (text.add), a marker, and the
// playhead moved to show the title. The person then plays it. Every MCP call and its time go to
// `<out>/agent-calls.json` for the captions.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { editorCall, expect, test } from "../fixtures.ts";
import {
  cliBin,
  createProject,
  dirtyDot,
  editorCaughtUp,
  hasCli,
  hasRealEngine,
  importWithButton,
  launchFlowApp,
  laneY,
  layout,
  mediaCard,
  sec,
  sequence,
  shortcut,
  timelineCanvas,
  timelineGeometry,
  timelineTools,
  viewSettled,
  xAt,
} from "../flows/helpers.ts";
import {
  beat,
  clickOn,
  DEMO,
  demoWorkspace,
  glide,
  OUT,
  raiseTimeline,
  Scenes,
  showPointer,
  still,
} from "./capture-kit.ts";

/** A minimal MCP client over stdio (newline-delimited JSON-RPC), as the site's capture-mcp-run.mjs. */
class McpAgent {
  private buf = "";
  private nextId = 0;
  private readonly waiting = new Map<number, (msg: Record<string, unknown>) => void>();
  readonly stderr: string[] = [];
  private constructor(private readonly child: ReturnType<typeof spawn>) {
    child.stdout?.on("data", (d: Buffer) => {
      this.buf += d.toString("utf8");
      for (let i = this.buf.indexOf("\n"); i >= 0; i = this.buf.indexOf("\n")) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (line === "") continue;
        const msg = JSON.parse(line) as Record<string, unknown>;
        const id = msg.id as number | undefined;
        if (id !== undefined) this.waiting.get(id)?.(msg);
      }
    });
    child.stderr?.on("data", (d: Buffer) => this.stderr.push(d.toString("utf8")));
  }
  static start(home: string, pid: number): McpAgent {
    const { CUTWEAVE_DEV_STUB_MEDIA: _stub, ...inherited } = process.env;
    const child = spawn(
      cliBin,
      ["mcp", "--attach", "--run-dir", path.join(home, ".cutweave", "run"), "--pid", String(pid)],
      { env: { ...inherited, HOME: home, USERPROFILE: home }, stdio: ["pipe", "pipe", "pipe"] },
    );
    return new McpAgent(child);
  }
  send(method: string, params?: unknown, notify = false): Promise<Record<string, unknown>> {
    const msg: Record<string, unknown> = { jsonrpc: "2.0", method };
    if (params !== undefined) msg.params = params;
    if (notify) {
      this.child.stdin?.write(`${JSON.stringify(msg)}\n`);
      return Promise.resolve({});
    }
    this.nextId += 1;
    msg.id = this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`MCP ${method} timed out; stderr: ${this.stderr.join("").slice(-800)}`)),
        60_000,
      );
      this.waiting.set(msg.id as number, (reply) => {
        clearTimeout(timer);
        resolve(reply);
      });
      this.child.stdin?.write(`${JSON.stringify(msg)}\n`);
    });
  }
  async call(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const reply = await this.send("tools/call", { name, arguments: args });
    const result = reply.result as { isError?: boolean; structuredContent?: unknown } | undefined;
    if (reply.error !== undefined || result?.isError === true) {
      throw new Error(`${name} failed: ${JSON.stringify(reply).slice(0, 1200)}`);
    }
    return reply;
  }
  async stop(): Promise<void> {
    this.child.stdin?.end();
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.child.kill();
        resolve();
      }, 10_000);
      this.child.on("close", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

const data = (reply: Record<string, unknown>): Record<string, unknown> =>
  ((reply.result as { structuredContent?: Record<string, unknown> } | undefined)?.structuredContent ??
    {}) as Record<string, unknown>;

/** Every object in a JSON value, depth first. */
function* objects(value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) for (const v of value) yield* objects(v);
  else if (value !== null && typeof value === "object") {
    yield value as Record<string, unknown>;
    for (const v of Object.values(value)) yield* objects(v);
  }
}

/** The id (`prefix_…`) of the first object whose string fields include `name`. */
function idNamed(value: unknown, prefix: string, name: string): string {
  for (const o of objects(value)) {
    const id = o.id;
    if (typeof id !== "string" || !id.startsWith(prefix)) continue;
    // Names from the document come wrapped as untrusted text: `{ untrusted: true, text }`.
    const named = (v: unknown) =>
      v === name || (v !== null && typeof v === "object" && (v as { text?: unknown }).text === name);
    if (Object.values(o).some(named)) return id;
  }
  throw new Error(`no ${prefix} named ${name} in ${JSON.stringify(value).slice(0, 800)}`);
}

/** The first id (`prefix_…`) in a JSON value. */
function firstId(value: unknown, prefix: string): string {
  for (const o of objects(value)) {
    if (typeof o.id === "string" && o.id.startsWith(prefix)) return o.id;
  }
  throw new Error(`no ${prefix} id in ${JSON.stringify(value).slice(0, 800)}`);
}

test("site capture: an agent edits while you watch", async () => {
  test.setTimeout(600_000);
  test.skip(!hasRealEngine, "cutweave-engine-serve is not built");
  test.skip(!hasCli, "the cutweave CLI is not built");
  const work = demoWorkspace();
  const scenes = new Scenes("agent-scenes.json");
  const calls: { at: number; tool: string; caption: string }[] = [];
  const started = Date.now();
  const { app, page, home, close } = await launchFlowApp(work, undefined, { realMedia: true });
  scenes.mark("launched");
  let agent: McpAgent | null = null;
  try {
    const caps = await editorCall<{ available?: boolean }>(page, "media.capabilities");
    expect(caps.available, "the engine needs --features ffmpeg").toBe(true);
    await showPointer(page);

    // ---- the person: a project, the media, one clip (cut from the video) ---------------------
    await createProject(app, page, "Agent demo", DEMO);
    await raiseTimeline(page, 455);
    const files = [
      "aurora_1080p30.mp4",
      "mandelbrot_720p25.mp4",
      "life_1080p30.mp4",
      "testsrc2_720p60.mp4",
      "music_bed_48k.wav",
    ];
    await importWithButton(app, page, files.map((f) => work.file(f)));
    const g0 = await timelineGeometry(page);
    await mediaCard(page, "aurora_1080p30.mp4").dragTo(timelineCanvas(page), {
      targetPosition: { x: xAt(g0, 0) + 4 - g0.box.x, y: laneY(g0, "V1") - g0.box.y },
    });
    await expect.poll(async () => (await layout(page))[0]?.clips.length ?? 0).toBe(1);
    await editorCaughtUp(page);
    for (let n = 0; n < 8; n += 1) {
      const g = await timelineGeometry(page);
      if (xAt(g, sec(34)) < g.box.x + g.box.width - 8) break;
      await timelineTools(page).getByRole("button", { name: "Zoom out", exact: true }).click();
      await viewSettled(page);
    }
    const notes = page.locator(".cw-toast");
    for (let n = await notes.count(); n > 0; n -= 1) {
      await notes.first().getByRole("button", { name: "Dismiss" }).click();
      await expect(notes).toHaveCount(n - 1);
    }
    await shortcut(app, "Control+S");
    await expect(dirtyDot(page)).toBeHidden();
    await glide(page, 1180, 120, 6);
    await still(page, "20-agent-before");

    // ---- the agent, over MCP, attached to this window's engine --------------------------------
    const pid = await app.evaluate(() => globalThis.__cutweaveTest?.enginePid() ?? null);
    if (pid === null) throw new Error("no engine is running");
    agent = McpAgent.start(home, pid);
    const mcp = agent;
    await mcp.send("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "site-capture-agent", version: "1" },
    });
    await mcp.send("notifications/initialized", undefined, true);
    await mcp.send("tools/list", {});
    scenes.mark("agent-start");

    const step = async (tool: string, args: Record<string, unknown>, caption: string, pause = 1300) => {
      calls.push({ at: (Date.now() - started) / 1000, tool, caption });
      const reply = await mcp.call(tool, args);
      await editorCaughtUp(page);
      await beat(page, pause);
      return reply;
    };

    const info = data(await step("project_info", {}, "project_info  reads the open project: Agent demo", 900));
    const seqId = firstId(info, "seq_");
    const media = data(await step("media_list", {}, "media_list  finds the five generated clips", 900));
    const mediaId = (name: string) => idNamed(media, "med_", name);
    const tl = data(await mcp.call("timeline_get", { sequence: seqId, depth: 2 }));
    const v1 = idNamed(tl, "trk_", "V1");

    const insert = async (name: string, track: string, at: number, caption: string) => {
      const out = data(await step("timeline_insert", { sequence: seqId, track, media: mediaId(name), at: sec(at) }, caption));
      const clip = (out.clips as string[] | undefined)?.[0];
      if (clip === undefined) throw new Error(`no clip from ${JSON.stringify(out)}`);
      return clip;
    };
    const fractal = await insert("mandelbrot_720p25.mp4", v1, 12, "timeline_insert  mandelbrot_720p25.mp4 on V1 at 12 s");
    await insert("life_1080p30.mp4", v1, 22, "timeline_insert  life_1080p30.mp4 on V1 at 22 s");
    await step("clip_trim", { item: fractal, edge: "end", to: sec(19) }, "clip_trim  the Mandelbrot clip ends at 19 s; the main track closes up");
    await step("track_add", { sequence: seqId, kind: "video" }, "track_add  a video track for a picture in picture", 900);
    const v2 = idNamed(data(await mcp.call("timeline_get", { sequence: seqId, depth: 1 })), "trk_", "V2");
    const pip = await insert("testsrc2_720p60.mp4", v2, 3, "timeline_insert  testsrc2_720p60.mp4 on V2 at 3 s");
    await step(
      "item_set_props",
      { item: pip, props: { transform: { scale: { x: 0.36, y: 0.36 }, position: { x: 0.29, y: -0.27 } } } },
      "item_set_props  scales it to 36% and moves it to the top right",
    );
    await step("track_add", { sequence: seqId, kind: "audio" }, "track_add  an audio track for the music", 900);
    const tracks = data(await mcp.call("timeline_get", { sequence: seqId, depth: 1 }));
    const a2 = idNamed(tracks, "trk_", "A2");
    await insert("music_bed_48k.wav", a2, 0, "timeline_insert  music_bed_48k.wav on A2 at 0 s");
    await step(
      "cutweave_execute",
      { steps: [{ cmd: "text.add", args: { sequence: seqId, text: "Edited live\nby an agent", at: "0.5s", duration: "6s", style_name: "title" } }] },
      "cutweave_execute  text.add: a title from the text engine, 0.5 to 6.5 s",
    );
    await step(
      "timeline_add_marker",
      { sequence: seqId, t: sec(19), label: "Agent: check this cut" },
      "timeline_add_marker  'Agent: check this cut' at 19 s",
    );
    // At this pin a paused frame in the app does not draw text yet (the title shows in playback),
    // so the caption does not promise it.
    await step("view_set", { patch: { playhead: "2.5s" } }, "view_set  moves your playhead to 2.5 s", 1600);
    await still(page, "21-agent-after");
    scenes.mark("agent-end");

    // ---- the person plays what the agent made ---------------------------------------------------
    await clickOn(page, page.getByRole("button", { name: "Play", exact: true }));
    await beat(page, 3300);
    await still(page, "22-agent-playing");
    await beat(page, 600);
    await clickOn(page, page.getByRole("button", { name: "Pause", exact: true }));
    await beat(page, 800);
    scenes.mark("end");
    writeFileSync(path.join(OUT, "agent-calls.json"), `${JSON.stringify({ calls }, null, 2)}\n`);
    expect((await sequence(page)).tracks.length).toBeGreaterThanOrEqual(5);
  } finally {
    writeFileSync(path.join(OUT, "agent-calls.json"), `${JSON.stringify({ calls }, null, 2)}\n`);
    await agent?.stop();
    await close();
  }
});
