// SPDX-License-Identifier: GPL-3.0-or-later
// Shared pieces of the site's app captures (scripts/capture-app/README.md). Copied into the product
// worktree's apps/desktop/e2e/capture/ to run; never committed to the product repo.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import type { Workspace } from "../flows/helpers.ts";

/** The capture's folders: generated media in `<demo>/media`, projects beside it, output in `CAPTURE_OUT`. */
export const DEMO = process.env.CAPTURE_DEMO ?? "";
export const OUT = process.env.CAPTURE_OUT ?? "";
if (DEMO === "" || OUT === "") throw new Error("set CAPTURE_DEMO and CAPTURE_OUT");
mkdirSync(path.join(OUT, "stills"), { recursive: true });

/** The demo folder as a flow workspace (the engine may read it); nothing is removed afterwards. */
export const demoWorkspace = (): Workspace => ({
  dir: DEMO,
  media: path.join(DEMO, "media"),
  file: (name: string) => path.join(DEMO, "media", name),
  remove: () => {},
});

/**
 * Playwright's video has no mouse pointer, so the capture draws one where the page's own pointer
 * events say it is (pointer-events: none, so it never takes a click), plus a ring on each press.
 * It only shows input the test sends; nothing in the app changes.
 */
export async function showPointer(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.getElementById("capture-pointer") !== null) return;
    const el = document.createElement("div");
    el.id = "capture-pointer";
    el.setAttribute("aria-hidden", "true");
    Object.assign(el.style, {
      position: "fixed",
      left: "0",
      top: "0",
      width: "20px",
      height: "24px",
      pointerEvents: "none",
      zIndex: "2147483647",
      transform: "translate(-200px, -200px)",
    });
    el.innerHTML =
      '<svg width="20" height="24" viewBox="0 0 20 24" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M1.5 1.5 L1.5 18.5 L6 14.2 L9.2 21.5 L12.4 20.1 L9.3 13 L15.5 13 Z" fill="#ffffff" stroke="#111111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    const ring = document.createElement("div");
    Object.assign(ring.style, {
      position: "fixed",
      left: "0",
      top: "0",
      width: "28px",
      height: "28px",
      marginLeft: "-14px",
      marginTop: "-14px",
      borderRadius: "50%",
      border: "2px solid rgba(255,255,255,0.9)",
      boxShadow: "0 0 0 1px rgba(0,0,0,0.5)",
      pointerEvents: "none",
      zIndex: "2147483646",
      opacity: "0",
      transition: "opacity 300ms ease-out",
    });
    document.documentElement.append(ring, el);
    const move = (e: MouseEvent) => {
      el.style.transform = `translate(${e.clientX - 1.5}px, ${e.clientY - 1.5}px)`;
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
    };
    for (const type of ["mousemove", "pointermove", "pointerdown", "dragover", "drag"]) {
      window.addEventListener(type, move as EventListener, true);
    }
    window.addEventListener(
      "pointerdown",
      () => {
        ring.style.transition = "none";
        ring.style.opacity = "1";
        requestAnimationFrame(() => {
          ring.style.transition = "opacity 350ms ease-out";
          ring.style.opacity = "0";
        });
      },
      true,
    );
  });
}

/** Where the pointer is, so moves glide from there. */
const pointer = new WeakMap<Page, { x: number; y: number }>();

/** Moves the mouse to (x, y) in small steps, like a hand. */
export async function glide(page: Page, x: number, y: number, steps = 14): Promise<void> {
  const from = pointer.get(page) ?? { x: 700, y: 450 };
  for (let i = 1; i <= steps; i += 1) {
    const k = i / steps;
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await page.waitForTimeout(12);
  }
  pointer.set(page, { x, y });
}

/** Glides to a point and clicks it. */
export async function clickAt(
  page: Page,
  x: number,
  y: number,
  options: { button?: "left" | "right"; clickCount?: number } = {},
): Promise<void> {
  await glide(page, x, y);
  await page.mouse.click(x, y, options);
}

/** Glides to the middle of an element and clicks it. */
export async function clickOn(
  page: Page,
  target: Locator,
  options: { button?: "left" | "right"; clickCount?: number } = {},
): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (box === null) throw new Error("nothing to click");
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2, options);
}

/** A drag with the left button, gliding there and over, then letting go. */
export async function dragAlong(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  steps = 24,
): Promise<void> {
  await glide(page, from.x, from.y);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await glide(page, to.x, to.y, steps);
  await page.waitForTimeout(60);
  await page.mouse.up();
}

/**
 * Makes the timeline panel taller: drags the edge above it up to `toY` (a person's drag on the
 * dock's sash), so more tracks show.
 */
export async function raiseTimeline(page: Page, toY: number): Promise<void> {
  const group = page
    .getByRole("application", { name: "Timeline" })
    .locator("xpath=ancestor::div[contains(@class,'dv-groupview')][1]");
  const box = await group.boundingBox();
  if (box === null) throw new Error("no timeline group");
  const x = box.x + box.width * 0.6;
  const y = box.y - 2;
  await dragAlong(page, { x, y }, { x, y: toY }, 18);
}

/** A pause for whoever watches the video. */
export const beat = (page: Page, ms = 600): Promise<void> => page.waitForTimeout(ms);

/** Scene marks: seconds since `start`, written to `<out>/<name>-scenes.json`. */
export class Scenes {
  private readonly started = Date.now();
  private readonly marks: { name: string; at: number }[] = [];
  private readonly boxes: { name: string; at: number; box: unknown }[] = [];
  constructor(private readonly file: string) {}
  mark(name: string): void {
    this.marks.push({ name, at: (Date.now() - this.started) / 1000 });
    this.save();
  }
  box(name: string, box: unknown): void {
    this.boxes.push({ name, at: (Date.now() - this.started) / 1000, box });
    this.save();
  }
  private save(): void {
    writeFileSync(
      path.join(OUT, this.file),
      `${JSON.stringify({ marks: this.marks, boxes: this.boxes }, null, 2)}\n`,
    );
  }
}

/** A still of the window as PNG under `<out>/stills/`, with `mask` painted over (paths). */
export async function still(page: Page, name: string, mask: Locator[] = []): Promise<void> {
  await page.screenshot({
    path: path.join(OUT, "stills", `${name}.png`),
    mask,
    maskColor: "#1d1d20",
    animations: "allow",
  });
}
