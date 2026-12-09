import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus, platform, release } from "node:os";
import { pathToFileURL } from "node:url";
import { expect, test } from "../../apps/frontend/node_modules/@playwright/test";
import type { APIRequestContext, Browser, Locator, Page, TestInfo } from "../../apps/frontend/node_modules/@playwright/test";
import type { PlanReport } from "../../apps/frontend/src/api/client";
import type { Evaluation } from "../../apps/frontend/src/features/model";
import {
  affectedId, boundaryEvaluation, boundaryReport, detailId, groupIds, hostileIssue, hostileName,
  hostileNotice, makePlan, packingOverlay, planName, presentedEvaluation, presentedReport, warningCode,
} from "./fixtures/g6-presentation";

const desktop = { width: 1440, height: 1100 };
const mobile = { width: 390, height: 844 };
const modes = ["kind", "mass", "sequence", "group"] as const;
const reportModes = ["mass", "group"] as const;
type Mode = typeof modes[number];
type ReportMode = typeof reportModes[number];
type Surface = "app-webgl" | "app-svg" | "offline-webgl" | "offline-svg";
type Snapshot = { id: string; evaluation: Evaluation; report: PlanReport };

const fixtureBytes = readFileSync("../../tests/browser/fixtures/g6-presentation.ts");
const hash = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const fixtureSha256 = hash(fixtureBytes.toString("utf8").replace(/\r\n/g, "\n"));
const name = (surface: Surface, output: string) => surface + "-" + output;
const appViewer = (page: Page) => page.getByRole("region", { name: "Mô hình chất xếp" });
const viewer = (page: Page, surface: Surface) => surface.startsWith("app") ? appViewer(page) : page.locator("#cargo-scene").locator("..");
const appCanvas = (page: Page) => page.getByTestId("three-canvas");
const offlineCanvas = (page: Page) => page.locator("#cargo-scene canvas");
const appSvg = (page: Page) => page.getByRole("img", { name: "Mặt bằng hầm và ID từng bó" });
const modePicker = (page: Page) => page.getByRole("combobox", { name: "Tô theo", exact: true });
const svgBundle = (page: Page, surface: Surface, id: string) => surface.startsWith("app")
  ? appSvg(page).getByRole("button", { name: "Chọn " + id, exact: true })
  : page.locator("#cargo-scene g[data-unit=" + id + "]");
const bundleCard = (page: Page, surface: Surface) => surface.startsWith("app")
  ? page.getByTestId("bundle-card") : page.locator("#cargo-unit-card");
const layerPicker = (page: Page, surface: Surface) => viewer(page, surface).locator(
  surface.startsWith("app") ? '[data-testid="layer-filter"]' : "#cargo-layer",
);

function disableWebGL() {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
    return kind.includes("webgl") ? null : Reflect.apply(original, this, [kind, ...args]);
  } as typeof original;
}

async function saveSynthetic(request: APIRequestContext, options: { invalid?: boolean; boundary?: boolean; overweight?: boolean } = {}): Promise<Snapshot> {
  const { invalid = false, boundary = false, overweight = false } = options;
  const save = await request.post("/api/snapshots", {
    data: { name: boundary ? "G6 — Mẫu tổng hợp 2.000 bó" : planName, plan: makePlan(invalid, overweight) },
  });
  expect(save.ok(), await save.text()).toBe(true);
  const { id } = await save.json();
  const [evRes, reportRes] = await Promise.all([
    request.get("/api/snapshots/" + id), request.get("/api/snapshots/" + id + "/report"),
  ]);
  expect(evRes.ok(), await evRes.text()).toBe(true);
  expect(reportRes.ok(), await reportRes.text()).toBe(true);
  const evaluation: Evaluation = await evRes.json();
  const report: PlanReport = await reportRes.json();
  if (invalid) expect(evaluation.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: "OUT_OF_BOUNDS", unit_ids: [affectedId] }),
  ]));
  else if (overweight) {
    expect(evaluation.issues).toEqual([expect.objectContaining({ code: "OVERWEIGHT", unit_ids: [] })]);
    expect(report.issues.items).toEqual([expect.objectContaining({ code: "OVERWEIGHT", unit_ids: [] })]);
  } else expect(evaluation.issues).toEqual([]);
  if (boundary) {
    const expanded = boundaryReport(report);
    return { id, evaluation: boundaryEvaluation(evaluation, expanded), report: expanded };
  }
  return { id, evaluation: presentedEvaluation(evaluation, invalid, overweight), report: presentedReport(report, invalid, overweight) };
}

async function overlay(page: Page, snapshot: Snapshot) {
  // These routes represent the hypothetical source/packing/report values. The
  // runtime, UI interactions, image generation and file download are real.
  await page.route("**/api/snapshots/" + snapshot.id, (route) => route.fulfill({ json: snapshot.evaluation }));
  await page.route("**/api/snapshots/" + snapshot.id + "/report", (route) => route.fulfill({ json: snapshot.report }));
  await page.route("**/api/cargo-revisions/*/packing", (route) => route.fulfill({ json: packingOverlay }));
}

async function openWorkspace(page: Page, base: string, id: string) {
  await page.goto(base + "/?viewerDiagnostics=1");
  await page.getByRole("combobox", { name: "Phương án đã lưu" }).selectOption(id);
  await page.getByRole("button", { name: "Mở phương án", exact: true }).click();
}

async function getDownload(page: Page, button: Locator, destination: string) {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  await file.saveAs(destination);
  return readFileSync(destination);
}

async function getReportHtml(page: Page, base: string, id: string, destination: string) {
  await page.goto(base + "/?viewerDiagnostics=1#/report/" + id);
  const bytes = await getDownload(page, page.getByRole("button", { name: "Tải HTML tương tác", exact: true }), destination);
  expect(bytes.length).toBeLessThanOrEqual(5_000_000);
  expect(bytes.toString()).not.toMatch(/VINAFCO|Baltimore|BALTIMORE/);
  return bytes;
}

async function offlinePage(browser: Browser, htmlPath: string, useGL: boolean, touch = false) {
  const context = await browser.newContext({ offline: true, viewport: touch ? mobile : desktop, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  const attempts: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  cdp.on("Network.requestWillBeSent", (event) => {
    if (/^(https?|wss?):/i.test(event.request.url)) attempts.push(event.request.url);
  });
  cdp.on("Network.webSocketCreated", (event) => attempts.push(event.url));
  if (!useGL) await page.addInitScript(disableWebGL);
  await page.addInitScript(() => {
    const audit = { storage: [] as string[], csp: [] as string[], inner: 0, cookies: 0 };
    Object.assign(window, { __g6Audit: audit });
    document.addEventListener("securitypolicyviolation", event => audit.csp.push(event.violatedDirective));
    const hook = (target: object, key: string) => {
      const descriptor = Object.getOwnPropertyDescriptor(target, key);
      if (descriptor?.value) Object.defineProperty(target, key, {
        ...descriptor, value(...args: unknown[]) {
          audit.storage.push(key);
          return Reflect.apply(descriptor.value, this, args);
        },
      });
    };
    for (const key of ["setItem", "removeItem", "clear"]) hook(Storage.prototype, key);
    for (const key of ["open", "deleteDatabase"]) hook(IDBFactory.prototype, key);
    if (typeof CacheStorage !== "undefined") for (const key of ["open", "delete"]) hook(CacheStorage.prototype, key);
    for (const [target, key, counter] of [
      [Element.prototype, "innerHTML", "inner"], [Document.prototype, "cookie", "cookies"],
    ] as const) {
      const descriptor = Object.getOwnPropertyDescriptor(target, key);
      if (descriptor?.set) Object.defineProperty(target, key, {
        ...descriptor, set(value) { audit[counter]++; Reflect.apply(descriptor.set!, this, [value]); },
      });
    }
  });
  await page.goto(pathToFileURL(htmlPath).href + "?viewerDiagnostics=1");
  await expect(page.locator("html")).toHaveAttribute("data-renderer", useGL ? "webgl" : "svg", { timeout: 60_000 });
  return {
    page, close: () => context.close(),
    async verify() {
      expect(attempts).toEqual([]);
      expect(errors).toEqual([]);
      expect(await page.evaluate(async () => {
        const audit = (window as unknown as { __g6Audit: unknown }).__g6Audit;
        const storageSize = (type: "localStorage" | "sessionStorage") => { try { return window[type].length; } catch { return 0; } };
        return {
          audit, local: storageSize("localStorage"), session: storageSize("sessionStorage"),
          databases: (await indexedDB.databases().catch(() => [])).length,
          caches: (await window.caches?.keys().catch(() => []))?.length ?? 0,
        };
      })).toEqual({
        audit: { storage: [], csp: [], inner: 0, cookies: 0 },
        local: 0, session: 0, databases: 0, caches: 0,
      });
      expect(await context.cookies()).toEqual([]);
    },
  };
}

async function verifyOfflineSource(page: Page, html: Buffer) {
  const scripts = await page.locator("script:not([type='application/json'])").allTextContents();
  expect(scripts).toHaveLength(1);
  const digest = createHash("sha256").update(scripts[0]).digest("base64");
  const csp = page.locator("meta[http-equiv='Content-Security-Policy']");
  await expect(csp).toHaveAttribute("content",
    "default-src 'none'; script-src 'sha256-" + digest + "'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'");
  await expect(page.locator("footer pre")).toHaveJSProperty("textContent", readFileSync("node_modules/three/LICENSE", "utf8"));
  expect(html.toString()).not.toContain("innerHTML");
}

type Mesh = { id: string; color: string; outlineColor?: string; warningOutlineColor?: string | null };
async function canvasMetadata<T>(canvas: Locator, attr: string): Promise<T | null> {
  const raw = await canvas.getAttribute(attr);
  return raw ? JSON.parse(raw) as T : null;
}

async function paint(page: Page, surface: Surface, id: string) {
  if (surface === "app-webgl") {
    const mesh = (await canvasMetadata<Mesh[]>(appCanvas(page), "data-meshes"))?.find((entry) => entry.id === id);
    return { fill: mesh?.color, marks: [mesh?.outlineColor, mesh?.warningOutlineColor] };
  }
  if (surface === "offline-webgl") {
    const colors = await canvasMetadata<Record<string, string>>(offlineCanvas(page), "data-unit-colors");
    return { fill: colors?.[id], marks: [colors?.[id]] };
  }
  const rects = svgBundle(page, surface, id).locator("rect");
  return {
    fill: await rects.first().getAttribute("fill"),
    marks: await rects.evaluateAll(nodes => nodes.map((node) => node.getAttribute("stroke"))),
  };
}

async function selectUnit(page: Page, surface: Surface, id: string) {
  if (surface.startsWith("app")) {
    await page.getByTestId("unit-" + id).getByRole("button").click();
    await expect(page.getByTestId("unit-" + id)).toHaveAttribute("aria-selected", "true");
  } else {
    const button = page.getByRole("button", { name: "Chọn bó " + id, exact: true });
    if (!(await button.isVisible())) await page.locator("summary").filter({ hasText: /^Danh sách hàng/ }).click();
    await button.click();
    await expect(page.locator("#cargo-selection")).toContainText(id);
  }
}

function checkLegend(page: Page, surface: Surface, mode: Mode) {
  const legend = surface.startsWith("app") ? page.getByTestId("color-legend") : page.locator("#cargo-color-legend");
  if (mode === "kind") return expect(legend).toHaveText(/Bó thép thanh.*Bó thép ống/);
  if (mode === "mass") return expect(legend).toHaveText(/0,5 tấn.*2,88 tấn/);
  if (mode === "sequence") return expect(legend).toHaveText(/Bước 1.*Bước 20/);
  return expect(legend).toHaveText(new RegExp(groupIds.slice(0, 7).join(".*") + ".*Nhóm khác.*Không có nguồn Excel"));
}

const warningMark: Record<Surface, string> = {
  "app-webgl": "#e07a1f", "app-svg": "#e07a1f", "offline-webgl": "#b27a22", "offline-svg": "#b27a22",
};
const cargoMark: Record<Surface, string> = {
  "app-webgl": "#a62221", "app-svg": "#a62221", "offline-webgl": "#b9503e", "offline-svg": "#b9503e",
};

async function checkModes(page: Page, surface: Surface, info: TestInfo) {
  const control = modePicker(page);
  await expect(control).toHaveValue("kind");
  const sampleColors = new Set<string>();
  for (const mode of modes) {
    await control.selectOption(mode);
    await checkLegend(page, surface, mode);
    await expect.poll(async () => {
      const color = (await paint(page, surface, "U02")).fill;
      return color && !sampleColors.has(color) ? color : "";
    }).toMatch(/^#[0-9a-f]{6}$/i);
    sampleColors.add((await paint(page, surface, "U02")).fill!);
    await expect.poll(async () => (await paint(page, surface, detailId)).marks).toContain(warningMark[surface]);
    if (mode === "group") {
      await expect.poll(async () => (await paint(page, surface, "U02")).fill).toBe("#147d68");
      await expect.poll(async () => (await paint(page, surface, "U13")).fill).toBe("#39c9c4");
      await expect.poll(async () => (await paint(page, surface, "U18")).fill).toBe("#866782");
      await expect.poll(async () => (await paint(page, surface, affectedId)).fill).toBe("#858982");
      await expect.poll(async () => (await paint(page, surface, "U09")).fill).toBe("#e4e0d8");
    }
    if (surface.endsWith("webgl") || mode === "mass") {
      await viewer(page, surface).screenshot({ path: info.outputPath(name(surface, mode + "-desktop.png")) });
    }
  }
  if (surface.endsWith("webgl")) {
    await page.setViewportSize(mobile);
    for (const mode of modes) {
      await control.selectOption(mode);
      await checkLegend(page, surface, mode);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await viewer(page, surface).screenshot({ path: info.outputPath(name(surface, mode + "-390.png")) });
    }
    await page.setViewportSize(desktop);
  }
  await selectUnit(page, surface, detailId);
  if (surface !== "offline-webgl") {
    await expect.poll(async () => (await paint(page, surface, detailId)).fill).toBe("#23212e");
  } else {
    await expect(offlineCanvas(page)).toHaveAttribute("data-selected-unit", detailId);
    await expect.poll(() => canvasMetadata(offlineCanvas(page), "data-selected-outline")).toEqual({ id: detailId, color: "#23212e" });
  }
  for (const mode of modes) {
    await control.selectOption(mode);
    await expect.poll(async () => (await paint(page, surface, detailId)).marks).toContain(warningMark[surface]);
  }
  await selectUnit(page, surface, "U01");
  if (surface.endsWith("webgl")) {
    await expect.poll(async () => (await paint(page, surface, "U01")).fill).toBe("#23212e");
  }
  for (const mode of modes) {
    await control.selectOption(mode);
    const fill = surface === "offline-webgl" ? warningMark[surface] : "#cf1680";
    await expect.poll(async () => (await paint(page, surface, detailId))).toEqual(expect.objectContaining({
      fill, marks: expect.arrayContaining([warningMark[surface]]),
    }));
  }
}

async function checkCard(card: Locator) {
  await expect(card).toBeVisible();
  for (const [index, value] of [detailId, "Bó ống mẫu trên bệ", "Bó thép ống", "2,88 tấn",
    /300\s*×\s*90\s*×\s*60 cm/, "2", "U01", "DEMO-I", /ENVELOPE_ONLY · Chỉ khối bao · SOURCE_WARNING · Kích thước nguồn cần xác minh\./,
  ].entries()) {
    await expect(card.locator("dd").nth(index)).toHaveText(value);
  }
}

async function hoverAtCenter(page: Page, canvas: Locator, card: Locator, id: string) {
  await canvas.scrollIntoViewIfNeeded();
  await expect.poll(async () => {
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    return card.isVisible() ? await card.locator("dd").first().textContent() : null;
  }).toBe(id);
}

async function checkDesktopCard(page: Page, surface: Surface, info: TestInfo) {
  const canvas = await focusAndClearCard(page, surface);
  const card = bundleCard(page, surface);
  await hoverAtCenter(page, canvas, card, detailId);
  await checkCard(card);
  const warning = await card.locator("dd").last().innerText();
  await viewer(page, surface).screenshot({ path: info.outputPath(name(surface, "card-desktop.png")) });
  return warning;
}

// Leave the located camera on the bundle while clearing its selection and card.
async function focusAndClearCard(page: Page, surface: Surface) {
  await selectUnit(page, surface, detailId);
  const canvas = surface.startsWith("app") ? appCanvas(page) : offlineCanvas(page);
  const card = bundleCard(page, surface);
  if (surface.startsWith("app")) {
    const before = await canvas.getAttribute("data-camera-state");
    await appViewer(page).getByRole("button", { name: "Tập trung bó", exact: true }).click();
    await expect.poll(() => canvas.getAttribute("data-camera-state")).not.toBe(before);
    await selectUnit(page, surface, "U00");
  } else {
    await page.getByRole("button", { name: "Bỏ chọn", exact: true }).click();
  }
  await expect(card).toBeHidden();
  return canvas;
}

async function checkWebGLTouch(page: Page, surface: Surface) {
  const canvas = await focusAndClearCard(page, surface);
  await canvas.tap();
  await checkCard(bundleCard(page, surface));
  if (surface.startsWith("app")) {
    await expect(page.getByTestId("unit-" + detailId)).toHaveAttribute("aria-selected", "true");
  } else {
    await expect(page.locator("#cargo-selection")).toContainText(detailId);
  }
}

async function checkMobileCard(page: Page, surface: Surface, info: TestInfo) {
  const card = bundleCard(page, surface);
  const target = svgBundle(page, surface, detailId);
  // Tab from the previous SVG control instead of invoking the target's handler.
  const previous = target.locator("xpath=preceding-sibling::*[@role='button'][1]");
  await previous.focus();
  await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
  await checkCard(card);
  await expect(target).toHaveAccessibleDescription(/U20.*ENVELOPE_ONLY.*SOURCE_WARNING/s);
  await modePicker(page).focus();
  await expect(card).toBeHidden();
  await target.tap();
  await checkCard(card);
  await expect(target).toHaveAttribute("aria-pressed", "true");
  const cardBox = (await card.boundingBox())!;
  const controlBox = (await modePicker(page).boundingBox())!;
  expect(cardBox.x).toBeGreaterThanOrEqual(0);
  expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(390);
  const overlap = cardBox.x < controlBox.x + controlBox.width && cardBox.x + cardBox.width > controlBox.x
    && cardBox.y < controlBox.y + controlBox.height && cardBox.y + cardBox.height > controlBox.y;
  expect(overlap).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await viewer(page, surface).screenshot({ path: info.outputPath(name(surface, "card-390.png")) });
}

async function state(page: Page, surface: Surface) {
  const online = surface.startsWith("app");
  const view = viewer(page, surface);
  const playback = view.locator(online ? '[data-testid="sequence-step"]' : "#cargo-step");
  const camera = surface.endsWith("svg") ? await view.locator("svg[aria-label]").getAttribute("viewBox")
    : online ? await appCanvas(page).getAttribute("data-camera-state") : [
      await offlineCanvas(page).getAttribute("data-camera-position"),
      await offlineCanvas(page).getAttribute("data-camera-target"),
    ];
  const selection = view.locator(online ? '[data-testid="support-relations"] strong' : "#cargo-selection");
  return {
    layer: await layerPicker(page, surface).inputValue(),
    playback: await playback.textContent(),
    selected: await selection.count() ? await selection.textContent() : null,
    mode: await modePicker(page).inputValue(),
    camera,
  };
}

async function appearance(page: Page, surface: Surface) {
  if (surface.endsWith("svg")) {
    return viewer(page, surface).locator('svg g[role="button"] rect').evaluateAll((nodes) =>
      nodes.map((node) => [node.getAttribute("fill"), node.getAttribute("stroke")]));
  }
  return (surface === "app-webgl" ? appCanvas(page) : offlineCanvas(page)).evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    return [canvas.width, canvas.height, canvas.dataset.meshes ?? canvas.dataset.unitColors, canvas.dataset.selectedOutline];
  });
}

async function checkStatePreserved(page: Page, surface: Surface) {
  const view = viewer(page, surface);
  const online = surface.startsWith("app");
  await selectUnit(page, surface, "U01");
  await layerPicker(page, surface).selectOption({ label: "Tầng 1 (sàn)" });
  await view.getByRole("button", { name: "Về đầu", exact: true }).click();
  await view.getByRole("button", { name: "Bước sau", exact: true }).click();
  if (surface.endsWith("webgl")) {
    const camera = online ? appCanvas(page) : offlineCanvas(page);
    const attr = online ? "data-camera-state" : "data-camera-position";
    const old = await camera.getAttribute(attr);
    await view.getByRole("button", { name: "Nhìn đầu hầm", exact: true }).click();
    await expect.poll(() => camera.getAttribute(attr)).not.toBe(old);
  }
  const before = await state(page, surface);
  expect(before.camera).toBeTruthy();
  expect(before.playback).toMatch(/1\/20/);
  expect(before.selected).toContain("U01");
  for (const mode of modes) {
    await modePicker(page).selectOption(mode);
    await checkLegend(page, surface, mode);
    await expect.poll(() => state(page, surface)).toEqual({ ...before, mode });
  }
}

function assertPng(bytes: Buffer, composite: boolean) {
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  if (composite) {
    expect(bytes.readUInt32BE(16)).toBeGreaterThanOrEqual(800);
    expect(bytes.readUInt32BE(20)).toBeGreaterThanOrEqual(600);
    expect(bytes.length).toBeGreaterThan(10_000);
  }
}

async function checkPanelPixels(page: Page, bytes: Buffer, references: Buffer[] = []) {
  assertPng(bytes, true);
  const panels = await page.evaluate(async (images) => {
    const contexts = await Promise.all(images.map(async (base64) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))]));
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      image.close();
      return ctx;
    }));
    // Sample inside the four panel frames, below their labels and clear of the borders.
    return [210, 626].flatMap((top) => [64, 836].map((left) => {
      const [pixels, sameMode, otherMode] = contexts.map((ctx) => ctx.getImageData(left, top, 700, 325).data);
      const colors = new Set<number>();
      let modePixels = 0, retainedPixels = 0, selectionPixels = 0;
      const distance = (a: Uint8ClampedArray, b: Uint8ClampedArray, offset: number) => Math.max(
        Math.abs(a[offset] - b[offset]), Math.abs(a[offset + 1] - b[offset + 1]), Math.abs(a[offset + 2] - b[offset + 2]),
      );
      for (let i = 0; i < pixels.length; i += 4) {
        colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
        const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
        // #23212e and its lit variants, for the step-one fixture's selected U01.
        if (r < 67 && Math.abs(r - g) < 6 && b > g + 7 && b < g + 22) selectionPixels++;
        // Find actual cargo pixels changed by the palette in unselected
        // reference renders. Matching the selected render against its mode's
        // reference works with Three's lighting and ignores the sheet legend.
        if (sameMode && distance(sameMode, otherMode, i) > 36) {
          modePixels++;
          if (distance(pixels, sameMode, i) <= 6) retainedPixels++;
        }
      }
      return { distinct: colors.size, selectionPixels, modePixels, retainedPixels };
    }));
  }, [bytes, ...references].map((image) => image.toString("base64")));
  for (const panel of panels) expect(panel.distinct).toBeGreaterThan(10);
  return panels;
}

async function readSheetHeadings(page: Page) {
  await page.evaluate(() => {
    const lines: string[] = [];
    Object.assign(window, { g6SheetHeadings: lines });
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.width === 1600) lines.push(text);
      return maxWidth === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, maxWidth);
    };
  });
}

async function captureSheet(page: Page, surface: Surface, info: TestInfo, filename: string) {
  const before = await state(page, surface);
  const beforeAppearance = await appearance(page, surface);
  if (surface.startsWith("app")) {
    const image = page.getByTestId("report-sheet-image");
    const previous = await image.count() ? await image.getAttribute("src") : null;
    await page.getByRole("button", { name: "Chụp bộ ảnh", exact: true }).click();
    await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
    if (previous) await expect(image).not.toHaveAttribute("src", previous);
  }
  const png = await getDownload(page, page.getByRole("button", { name: "Tải ảnh PNG", exact: true }), info.outputPath(filename));
  await expect.poll(() => state(page, surface)).toEqual(before);
  await expect.poll(() => appearance(page, surface)).toEqual(beforeAppearance);
  return png;
}

async function checkCompositeReports(page: Page, surface: Surface, info: TestInfo) {
  const view = viewer(page, surface);
  const app = surface.startsWith("app");
  const all = view.getByRole("button", { name: "Xem toàn bộ phương án", exact: true });
  if (await all.isEnabled()) await all.click();
  await layerPicker(page, surface).selectOption({ label: "Tất cả" });
  if (!app) {
    const clear = view.getByRole("button", { name: "Bỏ chọn", exact: true });
    if (await clear.isEnabled()) await clear.click();
  }
  expect((await state(page, surface)).selected || null).toBeNull();
  const references = new Map<ReportMode, Buffer>();
  for (const mode of reportModes) {
    await modePicker(page).selectOption(mode);
    const png = await captureSheet(page, surface, info, name(surface, mode + "-report-normal.png"));
    await checkPanelPixels(page, png);
    references.set(mode, png);
  }

  if (surface === "app-webgl") await view.getByRole("button", { name: "Mặt bằng", exact: true }).click();
  if (app) await svgBundle(page, "app-svg", detailId).click();
  else await selectUnit(page, surface, detailId);
  if (surface === "app-webgl") await view.getByRole("button", { name: "3D", exact: true }).click();
  if (surface.endsWith("webgl")) {
    const canvas = app ? appCanvas(page) : offlineCanvas(page);
    const attr = app ? "data-camera-state" : "data-camera-position";
    const old = await canvas.getAttribute(attr);
    await view.getByRole("button", { name: "Nhìn mạn", exact: true }).click();
    await expect.poll(() => canvas.getAttribute(attr)).not.toBe(old);
  }
  expect((await state(page, surface)).selected).toContain(detailId);
  for (const mode of reportModes) {
    await modePicker(page).selectOption(mode);
    const other = mode === "mass" ? "group" : "mass";
    const legacyName = surface === "app-webgl" ? "app-report-composite.png" : name(surface, "report-composite.png");
    const filename = mode === (surface === "app-webgl" ? "mass" : "group") ? legacyName : name(surface, mode + "-report-selected.png");
    const png = await captureSheet(page, surface, info, filename);
    const panels = await checkPanelPixels(page, png, [references.get(mode)!, references.get(other)!]);
    for (const [index, panel] of panels.slice(0, 3).entries()) {
      const context = surface + " " + mode + " overview panel " + (index + 1);
      expect(panel.modePixels, context + " positive palette reference").toBeGreaterThan(300);
      expect(panel.retainedPixels, context + " attribute pixels retained with U20 selected").toBeGreaterThan(panel.modePixels * .20);
    }
  }

  if (surface === "app-webgl") await view.getByRole("button", { name: "Mặt bằng", exact: true }).click();
  await layerPicker(page, surface).selectOption({ label: "Tầng 1 (sàn)" });
  if (app) await svgBundle(page, "app-svg", "U01").click();
  else await selectUnit(page, surface, "U01");
  if (surface === "app-webgl") await view.getByRole("button", { name: "3D", exact: true }).click();
  await layerPicker(page, surface).selectOption({ label: "Tầng 1 (sàn)" });
  await view.getByRole("button", { name: "Về đầu", exact: true }).click();
  await view.getByRole("button", { name: "Bước sau", exact: true }).click();
  const before = await state(page, surface);
  expect(before.playback).toContain("1/20");
  expect(before.selected).toContain("U01");
  await readSheetHeadings(page);
  const partial = await captureSheet(page, surface, info, name(surface, "report-partial.png"));
  const headings = await page.evaluate(() => (window as unknown as {g6SheetHeadings: string[]}).g6SheetHeadings);
  expect(headings).toEqual(expect.arrayContaining([
    expect.stringMatching(/Lọc tầng:.*Bước 1\/20/), "Bó U01",
  ]));
  const panels = await checkPanelPixels(page, partial);
  for (const [index, panel] of panels.slice(0, 3).entries()) {
    const context = surface + " partial overview panel " + (index + 1);
    expect(panel.selectionPixels, context + " shows U01").toBeGreaterThan(20);
    expect(panel.selectionPixels, context + " frames the plan").toBeLessThan(700 * 325 * .05);
    expect(panels[3].selectionPixels, context + " is wider than the selected view").toBeGreaterThan(panel.selectionPixels * 2);
  }
}

async function measureHover(canvas: Locator) {
  await canvas.scrollIntoViewIfNeeded();
  const measurements = await canvas.evaluate(async (element) => {
    const node = element as HTMLCanvasElement;
    const area = node.getBoundingClientRect();
    const cardSelector = "#cargo-unit-card, [data-testid='bundle-card']";
    const targetId = () => {
      const card = document.querySelector<HTMLElement>(cardSelector);
      return card && !card.hidden ? card.querySelector("dd")?.textContent : null;
    };
    const send = (dx: number) => node.dispatchEvent(new PointerEvent("pointermove", {
      pointerType: "mouse", clientX: area.x + area.width / 2 + dx, clientY: area.y + area.height / 2, bubbles: true,
    }));
    const firstPaint = new Promise<number>((resolve) => {
      const start = performance.now();
      const observer = new MutationObserver(() => {
        if (!/^S\d{4}$/.test(targetId() ?? "")) return;
        window.clearTimeout(deadline);
        observer.disconnect();
        resolve(performance.now() - start);
      });
      // The application can mount the card with its first result. Observe its
      // stable section, or the offline scene that contains its existing card.
      const cardHost = node.closest("#cargo-scene, section") ?? document.body;
      observer.observe(cardHost, { subtree: true, childList: true, attributes: true, characterData: true });
      const deadline = window.setTimeout(() => { observer.disconnect(); resolve(-1); }, 3000);
      send(0);
    });
    const firstHoverMs = await firstPaint;
    const before = Number(node.dataset.hoverRaycasts ?? 0);
    const burstEvents = 150;
    const start = performance.now();
    for (let i = 0; i < burstEvents; i++) send((i % 11) - 5);
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    return {
      firstHoverMs, burstEvents, burstWindowMs: performance.now() - start,
      burstRaycasts: Number(node.dataset.hoverRaycasts ?? 0) - before,
      maxRaycastMs: Number(node.dataset.hoverRaycastMaxMs ?? -1),
      target: targetId(),
    };
  });
  expect(measurements.firstHoverMs).toBeGreaterThanOrEqual(0);
  expect(measurements.firstHoverMs).toBeLessThan(3_000);
  expect(measurements.burstRaycasts).toBeGreaterThan(0);
  expect(measurements.burstRaycasts).toBeLessThanOrEqual(10);
  expect(measurements.maxRaycastMs).toBeGreaterThanOrEqual(0);
  expect(measurements.target).toMatch(/^S\d{4}$/);
  return measurements;
}

test("G6 applies color and warning priority, inspects bundles and exports report images", async ({ browser, page, request, baseURL }, info) => {
  test.setTimeout(240_000);
  const snapshot = await saveSynthetic(request);
  writeFileSync(info.outputPath("synthetic-case.json"), JSON.stringify({ ...snapshot, fixtureSha256 }, null, 2) + "\n");
  const base = baseURL!;
  await overlay(page, snapshot);
  await openWorkspace(page, base, snapshot.id);
  await expect.poll(async () => (await paint(page, "app-webgl", detailId)).marks).toContain("#e07a1f");
  await checkModes(page, "app-webgl", info);
  const appWarning = await checkDesktopCard(page, "app-webgl", info);
  await checkStatePreserved(page, "app-webgl");

  const appMobile = await browser.newContext({ viewport: mobile, isMobile: true, hasTouch: true });
  try {
    const touch = await appMobile.newPage();
    await overlay(touch, snapshot);
    await openWorkspace(touch, base, snapshot.id);
    await checkWebGLTouch(touch, "app-webgl");
    await touch.close();
    const fallback = await appMobile.newPage();
    await fallback.addInitScript(disableWebGL);
    await overlay(fallback, snapshot);
    await openWorkspace(fallback, base, snapshot.id);
    await expect(fallback.getByText("WebGL không khả dụng · đang dùng mặt bằng 2D")).toBeVisible();
    await fallback.setViewportSize(desktop);
    await checkModes(fallback, "app-svg", info);
    await checkStatePreserved(fallback, "app-svg");
    // Reload to exercise focus and touch without an existing selected bundle.
    await fallback.setViewportSize(mobile);
    await openWorkspace(fallback, base, snapshot.id);
    await expect(appSvg(fallback)).toBeVisible();
    await checkMobileCard(fallback, "app-svg", info);
  } finally { await appMobile.close(); }

  const htmlPath = info.outputPath("g6-synthetic.html");
  const html = await getReportHtml(page, base, snapshot.id, htmlPath);
  const report = appViewer(page);
  await expect(appCanvas(page)).toBeVisible();
  await page.getByRole("button", { name: "Chụp ảnh 3D", exact: true }).click();
  await expect(page.getByTestId("report-3d-image")).toHaveAttribute("src", /^data:image\/png;base64,/);
  const singleSrc = await page.getByTestId("report-3d-image").getAttribute("src");
  assertPng(Buffer.from(singleSrc!.split(",")[1], "base64"), false);
  await report.getByRole("button", { name: "Mặt bằng", exact: true }).click();
  await svgBundle(page, "app-svg", detailId).click();
  await report.getByRole("button", { name: "3D", exact: true }).click();
  const fitCamera = await appCanvas(page).getAttribute("data-camera-state");
  await report.getByRole("button", { name: "Nhìn mạn", exact: true }).click();
  await expect.poll(() => appCanvas(page).getAttribute("data-camera-state")).not.toBe(fitCamera);
  await modePicker(page).selectOption("mass");
  const appBefore = await state(page, "app-webgl");
  expect(appBefore.selected).toContain(detailId);
  await page.getByRole("button", { name: "Chụp bộ ảnh", exact: true }).click();
  await expect(page.getByTestId("report-sheet-image")).toHaveAttribute("src", /^data:image\/png;base64,/);
  await checkPanelPixels(page, await getDownload(page, page.getByRole("button", { name: "Tải ảnh PNG", exact: true }), info.outputPath("app-report-composite.png")));
  await expect.poll(() => state(page, "app-webgl")).toEqual(appBefore);

  for (const surface of ["offline-webgl", "offline-svg"] as const) {
    const offline = await offlinePage(browser, htmlPath, surface.endsWith("webgl"), true);
    try {
      const filePage = offline.page;
      await expect(filePage).toHaveTitle(`${planName} · SCST`);
      await verifyOfflineSource(filePage, html);
      await filePage.setViewportSize(desktop);
      await checkModes(filePage, surface, info);
      if (surface.endsWith("webgl")) {
        expect(await checkDesktopCard(filePage, surface, info)).toBe(appWarning);
        await filePage.setViewportSize(mobile);
        await checkWebGLTouch(filePage, surface);
        await filePage.setViewportSize(desktop);
      }
      await checkStatePreserved(filePage, surface);
      if (surface.endsWith("svg")) {
        await filePage.setViewportSize(mobile);
        await filePage.getByRole("button", { name: "Bỏ chọn", exact: true }).click();
        await layerPicker(filePage, surface).selectOption({ label: "Tất cả" });
        await filePage.getByRole("button", { name: "Xem toàn bộ phương án", exact: true }).click();
        await checkMobileCard(filePage, surface, info);
      }
      const before = await state(filePage, surface);
      const png = await getDownload(filePage, filePage.getByRole("button", { name: "Tải ảnh PNG", exact: true }),
        info.outputPath(name(surface, "report-composite.png")));
      await checkPanelPixels(filePage, png);
      await expect.poll(() => state(filePage, surface)).toEqual(before);
      if (surface === "offline-svg") {
        // Simulate a browser whose canvas can't encode PNG after rendering the sheet.
        await filePage.evaluate(() => {
          HTMLCanvasElement.prototype.toBlob = (callback) => queueMicrotask(() => callback(null));
        });
        const svg = await getDownload(filePage, filePage.getByRole("button", { name: "Tải ảnh PNG", exact: true }),
          info.outputPath("offline-svg-encoding-fallback.svg"));
        await expect(filePage.locator("#cargo-image-status")).toContainText("Không tạo được PNG từ mặt bằng");
        const fallback = await filePage.evaluate((source) => {
          const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
          return { name: root.localName, panels: root.querySelectorAll(":scope > svg").length, text: root.textContent };
        }, svg.toString("utf8"));
        expect(fallback).toEqual({ name: "svg", panels: 4, text: expect.stringContaining(snapshot.id) });
        expect(fallback.text).toContain("(+07)");
        expect(fallback.text).toContain("Chưa kiểm thao tác xếp dỡ thực tế");
        await expect.poll(() => state(filePage, surface)).toEqual(before);
      }
      await offline.verify();
    } finally { await offline.close(); }
  }
  await report.getByRole("button", { name: "Mặt bằng", exact: true }).click();
  const svgBefore = await state(page, "app-svg");
  await page.getByRole("button", { name: "Chụp bộ ảnh", exact: true }).click();
  await checkPanelPixels(page, await getDownload(page, page.getByRole("button", { name: "Tải ảnh PNG", exact: true }),
    info.outputPath("app-svg-report-composite.png")));
  await expect.poll(() => state(page, "app-svg")).toEqual(svgBefore);
});

test("G6 renders hypothetical markup literally and blocks invalid sequence across four displays", async ({ browser, page, request, baseURL }, info) => {
  test.setTimeout(120_000);
  const snapshot = await saveSynthetic(request, { invalid: true });
  const base = baseURL!;
  await overlay(page, snapshot);
  await openWorkspace(page, base, snapshot.id);
  await expect(appCanvas(page)).toBeVisible();
  const verifyErrorColor = async (target: Page, surface: Surface) => {
    const sequence = modePicker(target).locator("option[value=sequence]");
    await expect(sequence).toHaveJSProperty("disabled", true);
    await expect(viewer(target, surface)).toContainText(/cảnh báo hình học OUT_OF_BOUNDS/);
    for (const mode of ["kind", "mass", "group"]) {
      await modePicker(target).selectOption(mode);
      await expect.poll(async () => (await paint(target, surface, affectedId)).marks).toContain(cargoMark[surface]);
    }
    await selectUnit(target, surface, affectedId);
    for (const mode of ["kind", "mass", "group"]) {
      await modePicker(target).selectOption(mode);
      await expect.poll(async () => (await paint(target, surface, affectedId)).marks).toContain(cargoMark[surface]);
    }
  };
  await verifyErrorColor(page, "app-webgl");
  await appViewer(page).getByRole("button", { name: "Mặt bằng", exact: true }).click();
  await verifyErrorColor(page, "app-svg");
  await svgBundle(page, "app-svg", affectedId).focus();
  await expect(bundleCard(page, "app-svg").locator("dd").nth(1)).toHaveJSProperty("textContent", hostileName);
  await expect(bundleCard(page, "app-svg")).toContainText(hostileIssue);
  await expect(page.locator("g6-marker")).toHaveCount(0);

  const path = info.outputPath("g6-literal-markup.html");
  const html = await getReportHtml(page, base, snapshot.id, path);
  await expect(page.getByTestId("notice-" + warningCode)).toContainText(hostileNotice);
  for (const surface of ["offline-webgl", "offline-svg"] as const) {
    const offline = await offlinePage(browser, path, surface.endsWith("webgl"));
    try {
      await verifyOfflineSource(offline.page, html);
      await verifyErrorColor(offline.page, surface);
      const card = bundleCard(offline.page, surface);
      if (surface.endsWith("svg")) await svgBundle(offline.page, surface, affectedId).focus();
      else {
        await offline.page.getByRole("button", { name: "Bỏ chọn", exact: true }).click();
        await expect(card).toBeHidden();
        await hoverAtCenter(offline.page, offlineCanvas(offline.page), card, affectedId);
      }
      await expect(card.locator("dd").nth(1)).toHaveJSProperty("textContent", hostileName);
      await expect(card).toContainText(hostileIssue);
      await expect(offline.page.locator("#cargo-notices [data-code=" + warningCode + "]")).toContainText(hostileNotice);
      await expect(offline.page.locator("g6-marker")).toHaveCount(0);
      await offline.verify();
    } finally { await offline.close(); }
  }
});

test("G6 measures hover response and renderer readiness with 2,000 synthetic bundles", async ({ browser, page, request, baseURL }, info) => {
  test.setTimeout(180_000);
  const snapshot = await saveSynthetic(request, { boundary: true });
  expect(snapshot.evaluation.plan.units).toHaveLength(2_000);
  expect(snapshot.report.units).toHaveLength(2_000);
  writeFileSync(info.outputPath("synthetic-2000-data.json"), JSON.stringify(snapshot));
  const base = baseURL!;
  await overlay(page, snapshot);
  await openWorkspace(page, base, snapshot.id);
  await expect(page.getByTestId("visible-count")).toHaveText(/2.000\/2.000/);
  await appViewer(page).getByRole("button", { name: "Nhìn trên", exact: true }).click();
  await expect.poll(async () => {
    const camera = await canvasMetadata<{ position: number[]; target: number[] }>(appCanvas(page), "data-camera-state");
    if (!camera) return false;
    return Math.abs(camera.position[1] - camera.target[1]) > 1 && Math.abs(camera.position[0] - camera.target[0]) < 0.1;
  }).toBe(true);
  const appHover = await measureHover(appCanvas(page));
  const path = info.outputPath("g6-2000.html");
  const html = await getReportHtml(page, base, snapshot.id, path);
  const offline = await offlinePage(browser, path, true);
  try {
    await expect(offline.page.locator("#cargo-scene")).toHaveAttribute("data-visible-count", "2000");
    const navigationToRendererReadyMs = await offline.page.evaluate(() => performance.getEntriesByName("cargo-renderer-ready")[0]?.startTime);
    expect(navigationToRendererReadyMs).toBeGreaterThan(0);
    await offline.page.getByRole("button", { name: "Nhìn trên", exact: true }).click();
    const offlineHover = await measureHover(offlineCanvas(offline.page));
    await offline.verify();
    writeFileSync(info.outputPath("g6-2000-metrics.json"), JSON.stringify({
      data: "synthetic browser API projection", fixtureSha256, units: 2_000, placed: 2_000,
      htmlBytes: html.length, navigationToRendererReadyMs,
      appHover, offlineHover, browser: browser.version(), platform: platform(), release: release(), cpu: cpus()[0]?.model,
    }, null, 2) + "\n");
  } finally { await offline.close(); }
});

test("G6 report overviews preserve attributes and full-plan scale on all four renderers", async ({ browser, page, request, baseURL }, info) => {
  test.setTimeout(180_000);
  const snapshot = await saveSynthetic(request);
  await overlay(page, snapshot);
  const file = info.outputPath("capture-fixture.html");
  await getReportHtml(page, baseURL!, snapshot.id, file);
  for (const surface of ["app-webgl", "app-svg"] as const) {
    await page.reload();
    await expect(appCanvas(page)).toBeVisible();
    if (surface === "app-svg") await appViewer(page).getByRole("button", { name: "Mặt bằng", exact: true }).click();
    await checkCompositeReports(page, surface, info);
  }
  for (const surface of ["offline-webgl", "offline-svg"] as const) {
    const session = await offlinePage(browser, file, surface.endsWith("webgl"));
    try { await checkCompositeReports(session.page, surface, info); await session.verify(); }
    finally { await session.close(); }
  }
});

test("G6 sequence palette preserves a nongeometric Cargo issue before and after selection", async ({ browser, page, request, baseURL }, info) => {
  const snapshot = await saveSynthetic(request, { overweight: true });
  await overlay(page, snapshot);
  const file = info.outputPath("overweight.html");
  await getReportHtml(page, baseURL!, snapshot.id, file);
  async function check(target: Page, surface: Surface) {
    await modePicker(target).selectOption("sequence");
    await checkLegend(target, surface, "sequence");
    await expect.poll(async () => (await paint(target, surface, affectedId)).marks).toContain(cargoMark[surface]);
    if (surface.startsWith("app")) {
      if (surface === "app-webgl") await appViewer(target).getByRole("button", { name: "Mặt bằng", exact: true }).click();
      await svgBundle(target, "app-svg", affectedId).click();
      if (surface === "app-webgl") await appViewer(target).getByRole("button", { name: "3D", exact: true }).click();
    } else await selectUnit(target, surface, affectedId);
    await expect.poll(async () => (await state(target, surface)).selected).toContain(affectedId);
    await expect.poll(async () => (await paint(target, surface, affectedId)).marks).toContain(cargoMark[surface]);
  }
  for (const surface of ["app-webgl", "app-svg"] as const) {
    await page.reload();
    await expect(appCanvas(page)).toBeVisible();
    if (surface === "app-svg") await appViewer(page).getByRole("button", { name: "Mặt bằng", exact: true }).click();
    await check(page, surface);
  }
  for (const surface of ["offline-webgl", "offline-svg"] as const) {
    const session = await offlinePage(browser, file, surface.endsWith("webgl"));
    try { await check(session.page, surface); await session.verify(); } finally { await session.close(); }
  }
});
