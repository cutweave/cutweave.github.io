// SPDX-License-Identifier: GPL-3.0-or-later
// The site's editor recording and stills (scripts/capture-app/README.md): the real app, the real
// engine with FFmpeg, generated test media only. A multi-track project; then, recorded: playback,
// a ripple trim, a position animation keyed in the Inspector and edited in the graph editor, the
// mixer's meters while it plays, and an export with its queue. Then more stills: a busy timeline,
// Settings, a 9:16 sequence with a blurred fill, a compound clip. Driven like a person (clicks,
// drags, keys, the app's own dialogs); only the OS file picker is stubbed. Not a regression flow:
// it paces itself for the viewer and keeps going when an optional still fails.
import type { Locator, Page } from "@playwright/test";
import { editorCall, expect, test } from "../fixtures.ts";
import {
  clipAt,
  clipBox,
  createProject,
  dirtyDot,
  editorCaughtUp,
  hasRealEngine,
  importWithButton,
  inspector,
  launchFlowApp,
  laneY,
  layout,
  mediaCard,
  rulerY,
  sec,
  sequence,
  shortcut,
  timelineCanvas,
  timelineGeometry,
  timelineTools,
  viewSettled,
  xAt,
} from "../flows/helpers.ts";
import { chooseOption } from "../flows/select.ts";
import {
  beat,
  clickAt,
  clickOn,
  DEMO,
  demoWorkspace,
  dragAlong,
  glide,
  raiseTimeline,
  Scenes,
  showPointer,
  still,
} from "./capture-kit.ts";

const BOUND = { timeout: 30_000 };

/** The middle of an element. */
async function centreOf(target: Locator): Promise<{ x: number; y: number }> {
  const box = await target.boundingBox();
  if (box === null) throw new Error("not on screen");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * View > Panels > `name` (it toggles). The pointer moves as a hand does in a menu: down the open
 * menu first, then across into the submenu, so it never crosses another menu's title (the menu
 * bar switches menus on hover).
 */
async function togglePanel(page: Page, name: string): Promise<void> {
  const view = await centreOf(
    page
      .getByRole("menubar", { name: "Application menu" })
      .getByRole("menuitem", { name: "View", exact: true }),
  );
  await clickAt(page, view.x, view.y);
  const panelsItem = page.getByRole("menu", { name: "View" }).getByRole("menuitem", { name: "Panels" });
  await expect(panelsItem).toBeVisible();
  const panels = await centreOf(panelsItem);
  await glide(page, view.x, panels.y);
  await glide(page, panels.x, panels.y, 8);
  const list = page.getByRole("menu", { name: "Panels" });
  await expect(list)
    .toBeVisible({ timeout: 1500 })
    .catch(() => page.mouse.click(panels.x, panels.y));
  await expect(list).toBeVisible();
  const item = await centreOf(list.getByRole("menuitemcheckbox", { name, exact: true }));
  const listBox = await list.boundingBox();
  if (listBox === null) throw new Error("no Panels menu");
  await glide(page, listBox.x + 12, panels.y, 8);
  await glide(page, listBox.x + 12, item.y, 8);
  await clickAt(page, item.x, item.y);
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Closes the notes in the corner ("Import finished"), which lie over the bottom right. */
async function dismissNotes(page: Page): Promise<void> {
  const notes = page.locator(".cw-toast");
  for (let n = await notes.count(); n > 0; n -= 1) {
    await notes.first().getByRole("button", { name: "Dismiss" }).click();
    await expect(notes).toHaveCount(n - 1);
  }
}

/** Drags a bin card onto a track at `atSec` (HTML drag and drop, as F4 does), pointer drawn there. */
async function dropAt(page: Page, name: string, track: string, atSec: number): Promise<void> {
  const g = await timelineGeometry(page);
  const card = mediaCard(page, name);
  const box = await card.boundingBox();
  if (box !== null) await glide(page, box.x + box.width / 2, box.y + box.height / 2, 6);
  await card.dragTo(timelineCanvas(page), {
    targetPosition: { x: xAt(g, sec(atSec)) - g.box.x, y: laneY(g, track) - g.box.y },
  });
  await glide(page, xAt(g, sec(atSec)) + 20, laneY(g, track), 4);
}

/** Clicks the ruler at `seconds` and waits for the playhead. */
async function playheadTo(page: Page, seconds: number): Promise<void> {
  const g = await timelineGeometry(page);
  await clickAt(page, xAt(g, sec(seconds)) + 0.5, rulerY(g));
  // Within a couple of frames: at this zoom a pixel is more than a frame.
  await expect
    .poll(async () =>
      Math.abs((await editorCall<{ playhead: number }>(page, "view.get")).playhead - sec(seconds)),
    )
    .toBeLessThanOrEqual(sec(0.1));
}

/** Types a number into an Inspector spin field (double-click edits it), then Enter. */
async function typeInto(page: Page, field: Locator, value: string): Promise<void> {
  await field.scrollIntoViewIfNeeded();
  const box = await field.boundingBox();
  if (box === null) throw new Error("no field");
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2, { clickCount: 2 });
  await page.keyboard.type(value, { delay: 40 });
  await page.keyboard.press("Enter");
}

/** Adds a track from the "Add track" button. */
async function addTrack(page: Page, kind: "Video track" | "Audio track"): Promise<void> {
  const before = (await sequence(page)).tracks.length;
  await clickOn(page, page.getByRole("button", { name: "Add track", exact: true }));
  await clickOn(page, page.getByRole("menuitem", { name: kind }));
  await expect.poll(async () => (await sequence(page)).tracks.length).toBe(before + 1);
  await editorCaughtUp(page);
}

/** The graph editor's canvas: the time and value window it shows (`data-viewport`). */
async function graph(page: Page) {
  const canvas = page.getByRole("application", { name: "Graph editor" });
  await expect(canvas).toHaveAttribute("data-viewport", /\S/);
  return canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const [t0, t1, v0, v1, left, top, width, height] = (el.getAttribute("data-viewport") ?? "")
      .split(" ")
      .map(Number) as [number, number, number, number, number, number, number, number];
    return { x: r.x, y: r.y, t0, t1, v0, v1, left, top, width, height };
  });
}
const graphAt = (g: Awaited<ReturnType<typeof graph>>, seconds: number, v: number) => ({
  x: Math.round(g.x + g.left + ((sec(seconds) - g.t0) / (g.t1 - g.t0)) * g.width),
  y: Math.round(g.y + g.top + ((g.v1 - v) / (g.v1 - g.v0)) * g.height),
});

/** Runs an optional step; a failure is logged and the capture goes on. */
async function optional(name: string, step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch (error) {
    console.warn(`[capture] optional step "${name}" failed: ${String(error).slice(0, 400)}`);
  }
}

test("site capture: the editor", async () => {
  test.setTimeout(900_000);
  test.skip(!hasRealEngine, "cutweave-engine-serve is not built");
  const work = demoWorkspace();
  const scenes = new Scenes("editor-scenes.json");
  const { app, page, close } = await launchFlowApp(work, undefined, { realMedia: true });
  scenes.mark("launched");
  try {
    const caps = await editorCall<{ available?: boolean }>(page, "media.capabilities");
    expect(caps.available, "the engine needs --features ffmpeg").toBe(true);
    await showPointer(page);

    // ---- set-up (cut from the video) -------------------------------------------------------
    await createProject(app, page, "Demo reel", DEMO);
    await raiseTimeline(page, 455);
    const files = [
      "aurora_1080p30.mp4",
      "mandelbrot_720p25.mp4",
      "life_1080p30.mp4",
      "testsrc2_720p60.mp4",
      "colourfield_1080p24.mp4",
      "cellauto_vertical_1080x1920.mp4",
      "smptehdbars_1080p25.mp4",
      "music_bed_48k.wav",
    ];
    await importWithButton(app, page, files.map((f) => work.file(f)));
    await dropAt(page, "aurora_1080p30.mp4", "V1", 0);
    await expect.poll(async () => (await layout(page))[0]?.clips.length ?? 0, BOUND).toBe(1);
    await editorCaughtUp(page);
    await clickOn(page, timelineTools(page).getByRole("button", { name: "Zoom to fit", exact: true }));
    await viewSettled(page);
    // Zoom out so 40 s show.
    for (let n = 0; n < 8; n += 1) {
      const g = await timelineGeometry(page);
      if (xAt(g, sec(40)) < g.box.x + g.box.width - 8) break;
      await timelineTools(page).getByRole("button", { name: "Zoom out", exact: true }).click();
      await viewSettled(page);
    }
    await dropAt(page, "mandelbrot_720p25.mp4", "V1", 12);
    await expect.poll(async () => (await layout(page))[0]?.clips.length ?? 0, BOUND).toBe(2);
    await editorCaughtUp(page);
    await dropAt(page, "life_1080p30.mp4", "V1", 22);
    await expect.poll(async () => (await layout(page))[0]?.clips.length ?? 0, BOUND).toBe(3);
    await editorCaughtUp(page);
    await addTrack(page, "Video track");
    const overlay = (await sequence(page)).tracks.find((t) => t.kind === "video" && t.name !== "V1")
      ?.name;
    if (overlay === undefined) throw new Error("no overlay track");
    await dropAt(page, "testsrc2_720p60.mp4", overlay, 3);
    await expect
      .poll(async () => (await layout(page)).find((t) => t.track === overlay)?.clips.length ?? 0, BOUND)
      .toBe(1);
    await editorCaughtUp(page);
    await addTrack(page, "Audio track");
    const music = (await sequence(page)).tracks.filter((t) => t.kind === "audio").at(-1)?.name;
    if (music === undefined) throw new Error("no music track");
    await dropAt(page, "music_bed_48k.wav", music, 0);
    await expect
      .poll(async () => (await layout(page)).find((t) => t.track === music)?.clips.length ?? 0, BOUND)
      .toBe(1);
    await editorCaughtUp(page);
    await dismissNotes(page);
    await shortcut(app, "Control+S");
    await expect(dirtyDot(page)).toBeHidden();
    await playheadTo(page, 1);
    await beat(page, 1500);
    await still(page, "01-project");

    // ---- 1. playback -------------------------------------------------------------------------
    scenes.mark("play");
    await clickOn(page, page.getByRole("button", { name: "Play", exact: true }));
    await beat(page, 2600);
    await still(page, "02-playing");
    await beat(page, 1800);
    await clickOn(page, page.getByRole("button", { name: "Pause", exact: true }));
    await beat(page, 500);
    scenes.mark("play-end");

    // ---- 2. a ripple trim: the aurora's end 3 s earlier, what follows moves up ----------------
    scenes.mark("ripple");
    await timelineCanvas(page).locator("canvas").focus();
    await page.keyboard.press("b");
    await expect(timelineTools(page).getByRole("button", { name: "Ripple", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    let g = await timelineGeometry(page);
    const v1y = laneY(g, "V1");
    const edge = xAt(g, sec(12)) - 3;
    await dragAlong(page, { x: edge, y: v1y }, { x: edge - 3 * g.pxPerSec, y: v1y }, 30);
    await expect
      .poll(async () => (await layout(page)).find((t) => t.track === "V1")?.clips[0])
      .toEqual([0, 9]);
    await editorCaughtUp(page);
    await beat(page, 900);
    await page.keyboard.press("v");
    scenes.mark("ripple-end");

    // ---- 3. keyframes: the test pattern as a picture in picture that slides across ------------
    scenes.mark("keys");
    g = await timelineGeometry(page);
    const pip = clipAt(g, overlay, 3).id;
    const pipBox = clipBox(g, pip);
    await clickAt(page, pipBox.x + pipBox.w / 2, pipBox.y);
    const f = inspector(page);
    await expect(f.panel).toBeVisible();
    await typeInto(page, f.scale, "45");
    await expect.poll(async () => (await editorCall<{ visual: { transform: { scale: { x: number } } } }>(page, "item.get", { item: pip })).visual.transform.scale.x).toBeCloseTo(0.45, 3);
    await playheadTo(page, 3.5);
    await typeInto(page, f.positionX, "-560");
    await clickOn(
      page,
      f.panel
        .getByRole("group", { name: "Keyframes for Position" })
        .getByRole("button", { name: "Add keyframe for Position" }),
    );
    await playheadTo(page, 7);
    await typeInto(page, f.positionX, "560");
    await playheadTo(page, 10);
    await typeInto(page, f.positionX, "0");
    await editorCaughtUp(page);
    await beat(page, 400);
    // The keyframe lanes under the clip.
    const lanes = timelineTools(page).getByRole("button", { name: /^Keyframe lanes/ });
    await optional("keyframe lanes", async () => {
      await expect(lanes).toBeEnabled();
      await clickOn(page, lanes);
      await expect(lanes).toHaveAttribute("aria-pressed", "true");
      await beat(page, 1200);
      await still(page, "03-keyframe-lanes");
    });
    // The graph editor: the X curve, its middle key made a bezier and pulled up.
    await togglePanel(page, "Graph editor");
    await dismissNotes(page);
    const gpanel = page.locator(".cw-graph-panel");
    await expect(gpanel).toBeVisible();
    await beat(page, 800);
    await optional("graph edit", async () => {
      let gr = await graph(page);
      const x7 = 560 / 1920;
      const key = graphAt(gr, 7, x7);
      await clickAt(page, key.x, key.y);
      await expect(gpanel.getByRole("textbox", { name: "Time" })).toHaveValue(/^00:00:07:0/);
      await beat(page, 300);
      await clickOn(page, gpanel.getByRole("button", { name: "Bezier", exact: true }));
      await beat(page, 500);
      gr = await graph(page);
      const from = graphAt(gr, 7, x7);
      await dragAlong(page, from, { x: from.x + 18, y: from.y - 40 }, 26);
      await beat(page, 900);
    });
    await still(page, "04-graph-editor");
    scenes.mark("keys-end");

    // ---- 4. the mixer, its meters moving while it plays --------------------------------------
    scenes.mark("mixer");
    await togglePanel(page, "Graph editor");
    await togglePanel(page, "Mixer");
    await expect(page.getByRole("group", { name: "A1", exact: true })).toBeVisible(BOUND);
    await playheadTo(page, 4);
    await clickOn(page, page.getByRole("button", { name: "Play", exact: true }));
    await beat(page, 2200);
    await still(page, "05-mixer");
    await beat(page, 1800);
    await clickOn(page, page.getByRole("button", { name: "Pause", exact: true }));
    await beat(page, 400);
    scenes.mark("mixer-end");

    // ---- 5. export, and the queue ------------------------------------------------------------
    scenes.mark("export");
    await shortcut(app, "Control+M");
    const dialog = page.getByRole("dialog", { name: "Export video" });
    await expect(dialog).toBeVisible();
    const saveTo = dialog.getByLabel("Save to");
    scenes.box("save-to", await saveTo.boundingBox());
    await beat(page, 1400);
    await still(page, "06-export-dialog", [saveTo]);
    await clickOn(page, dialog.getByRole("button", { name: "Export", exact: true }));
    scenes.box("save-to-closed", null);
    const progress = page.getByRole("dialog", { name: /^Exporting / });
    await optional("progress and queue", async () => {
      await expect(progress).toBeVisible(BOUND);
      await beat(page, 1800);
      await clickOn(page, progress.getByRole("button", { name: "Hide" }));
      await togglePanel(page, "Exports");
      const queue = page.getByTestId("export-queue");
      await expect(queue).toBeVisible();
      await beat(page, 1500);
      await still(page, "07-export-queue");
      await expect(queue.getByRole("listitem", { name: /Done$/ })).toBeVisible({ timeout: 120_000 });
      await beat(page, 1500);
      await still(page, "08-export-done");
    });
    scenes.mark("export-end");

    // ---- more stills (cut from the video) ----------------------------------------------------
    await optional("busy timeline", async () => {
      await togglePanel(page, "Mixer");
      await dismissNotes(page);
      await addTrack(page, "Video track");
      const v3 = (await sequence(page)).tracks.filter((t) => t.kind === "video").at(-1)?.name ?? "V3";
      await dropAt(page, "colourfield_1080p24.mp4", v3, 18);
      await editorCaughtUp(page);
      await dropAt(page, "smptehdbars_1080p25.mp4", overlay, 14);
      await editorCaughtUp(page);
      await clickOn(page, timelineTools(page).getByRole("button", { name: "Zoom to fit", exact: true }));
      await viewSettled(page);
      await playheadTo(page, 19);
      await dismissNotes(page);
      await beat(page, 1500);
      await still(page, "09-busy-timeline");
    });

    await optional("settings", async () => {
      await shortcut(app, "Control+,");
      const settings = page.getByRole("dialog", { name: "Settings" });
      await expect(settings).toBeVisible();
      await settings.getByRole("tab", { name: "Appearance" }).click();
      await beat(page, 800);
      await still(page, "10-settings");
      await settings.getByRole("button", { name: "Done" }).click();
      await expect(settings).toBeHidden();
    });

    // A second project for the vertical stills (the helpers read a project's first sequence).
    await shortcut(app, "Control+S");
    await expect(dirtyDot(page)).toBeHidden();
    await optional("vertical sequence", async () => {
      await createProject(app, page, "Vertical short", DEMO);
      await importWithButton(app, page, [
        work.file("aurora_1080p30.mp4"),
        work.file("cellauto_vertical_1080x1920.mp4"),
      ]);
      await dropAt(page, "aurora_1080p30.mp4", "V1", 0);
      await expect.poll(async () => (await layout(page))[0]?.clips.length ?? 0, BOUND).toBe(1);
      await editorCaughtUp(page);
      await dropAt(page, "cellauto_vertical_1080x1920.mp4", "V1", 12);
      await expect.poll(async () => (await layout(page))[0]?.clips.length ?? 0, BOUND).toBe(2);
      await editorCaughtUp(page);
      await clickOn(page, timelineTools(page).getByRole("button", { name: "Zoom to fit", exact: true }));
      await viewSettled(page);
      await playheadTo(page, 5);
      // Nothing selected: the Sequence section. 1080 x 1920, then a blurred copy of the picture
      // fills the bars.
      const vg = await timelineGeometry(page);
      await dismissNotes(page);
      // The right-hand group shows the Exports tab since the export: bring the Inspector back.
      await clickOn(page, page.getByRole("tab", { name: "Inspector", exact: true }));
      await clickAt(page, vg.box.x + vg.box.width / 2, vg.box.y + vg.box.height - 24);
      const panel = page.getByTestId("sequence-inspector");
      await expect(panel).toBeVisible(BOUND);
      await typeInto(page, panel.getByRole("spinbutton", { name: "Width" }), "1080");
      await editorCaughtUp(page);
      await typeInto(page, panel.getByRole("spinbutton", { name: "Height" }), "1920");
      await editorCaughtUp(page);
      await beat(page, 800);
      await chooseOption(panel, "Fill", "Blurred picture");
      await beat(page, 2500);
      await dismissNotes(page);
      await still(page, "11-vertical-blurred-fill");
    });

    await optional("compound clip", async () => {
      const cg = await timelineGeometry(page);
      const first = cg.tracks.find((t) => t.name === "V1")?.items[0];
      if (first === undefined) throw new Error("no clip");
      const at = clipBox(cg, first.id);
      await clickAt(page, at.x + 40, at.y);
      await page.keyboard.press("Control+a");
      await clickAt(page, at.x + 40, at.y, { button: "right" });
      const menu = page.getByRole("menu", { name: /^Clip actions/ });
      await expect(menu).toBeVisible();
      await clickOn(page, menu.getByRole("menuitem", { name: "Compound clip" }));
      await expect
        .poll(async () => (await layout(page)).find((t) => t.track === "V1")?.clips.length ?? 0, BOUND)
        .toBe(1);
      await editorCaughtUp(page);
      await dismissNotes(page);
      await beat(page, 1500);
      await still(page, "12-compound-clip");
    });

    await shortcut(app, "Control+S");
    await expect(dirtyDot(page)).toBeHidden();
    scenes.mark("end");
  } finally {
    await close();
  }
});

