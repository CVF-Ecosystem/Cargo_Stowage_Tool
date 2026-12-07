import { supportRelations } from "../../apps/frontend/src/viewer-3d/inspection";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { expect, test } from "../../apps/frontend/node_modules/@playwright/test";
import type { Page } from "../../apps/frontend/node_modules/@playwright/test";
import type { Plan } from "../../apps/frontend/src/features/model";

// LAW's synthetic case; Playwright's configured server uses its own temporary DB.
const plan = JSON.parse(readFileSync("../../tests/browser/fixtures/g5-plan.json", "utf8")) as Plan;
const bottom = ["B01", "P04", "B06", "P07", "B10", "B11", "P13", "B14"].sort();
const top = ["B03", "P05", "B06", "P09", "B10", "B12", "P13", "B15"].sort();
const noWebGL = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
    return kind.includes("webgl") ? null : Reflect.apply(original, this, [kind, ...args]);
  } as typeof original;
};
async function saveScreenshot(page: Page, path: string) {
  const target = page.locator('#cargo-scene').locator('..');
  if (await target.count()) await target.screenshot({ path });
  else await page.getByRole('region', { name: 'Mô hình chất xếp' }).screenshot({ path });
}
async function position(page: Page, selector: string, attr: string) {
  return JSON.parse((await page.locator(selector).getAttribute(attr))!);
}
function assertAxis(position: number[], target: number[], axis: number) {
  const delta = position.map((value, i) => Math.abs(value - target[i]));
  expect(delta[axis]).toBeGreaterThan(0.01);
  for (let i = 0; i < 3; i++) if (i !== axis) expect(delta[i] / delta[axis]).toBeLessThan(0.001);
}

test("G5 application and actual offline export preserve layer, support and camera behavior", async ({ browser, request }, testInfo) => {
  test.setTimeout(180_000);
  const response = await request.post("/api/snapshots", { data: { name: "G5 synthetic 15", plan } });
  expect(response.ok(), await response.text()).toBe(true);
  const { id } = await response.json();
  const online = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  online.setDefaultTimeout(15000);
  await online.goto("/?viewerDiagnostics=1");
  await online.getByRole("combobox", { name: "Phương án đã lưu" }).selectOption(id);
  await online.getByRole("button", { name: "Mở phương án", exact: true }).click();
  const viewer = online.getByRole("region", { name: "Mô hình chất xếp" });
  const filter = online.getByTestId("layer-filter");
  await expect(online.getByTestId("visible-count")).toContainText("15/15");
  await filter.selectOption("0");
  await expect(online.getByTestId("visible-count")).toContainText("8/15");
  await expect.poll(async () => {
    const meshes = await position(online, '[data-testid="three-canvas"]', "data-meshes");
    return meshes.map((mesh: { id: string }) => mesh.id).sort();
  }).toEqual(bottom);
  await filter.selectOption("all");
  for (const [id, relation, related] of [["P04", "bundles-above", "P05"], ["B03", "direct-supports", "B02"]]) {
    await online.getByTestId(`unit-${id}`).getByRole("button").click();
    await expect(online.getByTestId(relation)).toContainText(related);
    await expect.poll(async () => {
      const meshes = await position(online, '[data-testid="three-canvas"]', "data-meshes") as {id: string; relation?: string; color: string}[];
      return meshes.find(mesh => mesh.id === related)?.relation;
    }).toBe(relation === "bundles-above" ? "above" : "supports");
    const meshes = await position(online, '[data-testid="three-canvas"]', "data-meshes") as {id: string; color: string}[];
    expect(meshes.find(mesh => mesh.id === related)?.color).toBe(relation === "bundles-above" ? "#a43c00" : "#005ea8");
  }
  const appCanvas = '[data-testid="three-canvas"]';
  let last = await position(online, appCanvas, "data-camera-state");
  for (const label of ["Nhìn trên", "Nhìn mạn", "Nhìn đầu hầm"]) {
    await viewer.getByRole("button", { name: label, exact: true }).click();
    await expect.poll(async () => (await position(online, appCanvas, "data-camera-state")).position).not.toEqual(last.position);
    last = await position(online, appCanvas, "data-camera-state");
    assertAxis(last.position, last.target, label === "Nhìn trên" ? 1 : label === "Nhìn mạn" ? 2 : 0);
  }
  await viewer.getByRole("button", { name: "Vừa khung", exact: true }).click();
  await saveScreenshot(online, testInfo.outputPath("app-desktop.png"));
  await online.setViewportSize({ width: 390, height: 844 });
  await viewer.scrollIntoViewIfNeeded();
  await viewer.getByRole("button", { name: "Vừa khung", exact: true }).click();
  expect(await online.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await saveScreenshot(online, testInfo.outputPath("app-390.png"));
  await viewer.getByRole("button", { name: "Mặt bằng", exact: true }).click();
  const svg = viewer.getByRole("img", { name: "Mặt bằng hầm và ID từng bó" });
  const ids = () => svg.locator('g[role="button"]').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute("aria-label")!.replace("Chọn ", "")).sort());
  expect(await ids()).toEqual(top);
  await filter.selectOption("0");
  expect(await ids()).toEqual(bottom);
  const playback = online.getByTestId("sequence-panel");
  await playback.getByRole("button", { name: "Về đầu", exact: true }).click();
  await expect(online.getByTestId("visible-count")).toContainText("0/15");
  for (let i = 0; i < 9; i++) await playback.getByRole("button", { name: "Bước sau", exact: true }).click();
  await expect(online.getByTestId("visible-count")).toContainText("8/15");
  await filter.selectOption("all");
  await expect(online.getByTestId("visible-count")).toContainText("9/15");
  await expect(online.getByTestId("sequence-step")).toContainText("9/15");
  await online.goto(`/#/report/${id}`);
  const [file] = await Promise.all([online.waitForEvent("download"), online.getByRole("button", { name: "Tải HTML tương tác", exact: true }).click()]);
  const filePath = testInfo.outputPath("g5-real-download.html");
  await file.saveAs(filePath);
  expect(readFileSync(filePath).length).toBeLessThanOrEqual(5_000_000);
  await online.close();

  const fallbackContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fallback = await fallbackContext.newPage();
  await fallback.addInitScript(noWebGL);
  await fallback.goto("/");
  await fallback.getByRole("combobox", { name: "Phương án đã lưu" }).selectOption(id);
  await fallback.getByRole("button", { name: "Mở phương án", exact: true }).click();
  await expect(fallback.getByText("WebGL không khả dụng · đang dùng mặt bằng 2D")).toBeVisible();
  await expect(fallback.getByTestId("visible-count")).toContainText("15/15");
  await fallback.getByTestId("layer-filter").selectOption("0");
  await expect(fallback.getByTestId("visible-count")).toContainText("8/15");
  const fallbackIds = await fallback.getByRole("img", { name: "Mặt bằng hầm và ID từng bó" }).locator('g[role="button"]').evaluateAll(els => els.map(el => el.getAttribute("aria-label")!.replace("Chọn ", "")).sort());
  expect(fallbackIds).toEqual(bottom);
  expect(await fallback.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await saveScreenshot(fallback, testInfo.outputPath("app-fallback-390.png"));
  await fallbackContext.close();

  for (const webgl of [true, false]) {
    const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 1100 } });
    const page = await context.newPage();
    if (!webgl) await page.addInitScript(noWebGL);
    const requests: string[] = [];
    const errors: string[] = [];
    page.on("request", req => { if (/^https?:/i.test(req.url())) requests.push(req.url()); });
    page.on("pageerror", err => errors.push(err.message));
    await page.goto(pathToFileURL(filePath).href);
    page.setDefaultTimeout(15000);
    await expect(page.locator("html")).toHaveAttribute("data-renderer", webgl ? "webgl" : "svg");
    const layer = page.locator("#cargo-layer");
    await expect(page.locator("#cargo-visible-count")).toContainText("15/15");
    await layer.selectOption("0");
    await expect(page.locator("#cargo-visible-count")).toContainText("8/15");
    await layer.selectOption("");
    await page.locator("summary").filter({ hasText: /^Danh sách hàng/ }).click();
    for (const [id, rel, related] of [["P04", "#cargo-above", "P05"], ["B03", "#cargo-supports", "B02"]]) {
      await page.getByRole("button", { name: `Chọn bó ${id}`, exact: true }).click();
      await expect(page.locator(rel)).toContainText(related);
      if (webgl) {
        const highlights = await position(page, "#cargo-scene canvas", "data-highlight-colors");
        expect(highlights[related]).toBe(rel === "#cargo-above" ? "#a43c00" : "#005ea8");
      }
    }
    if (webgl) {
      let prev = await position(page, "#cargo-scene canvas", "data-camera-position");
      for (const view of ["top", "side", "end"]) {
        await page.locator(`[data-view="${view}"]`).click();
        await expect.poll(() => position(page, "#cargo-scene canvas", "data-camera-position")).not.toEqual(prev);
        prev = await position(page, "#cargo-scene canvas", "data-camera-position");
        const target = await position(page, "#cargo-scene canvas", "data-camera-target");
        assertAxis(prev, target, view === "top" ? 1 : view === "side" ? 2 : 0);
      }
    } else {
      const visible = () => page.locator('#cargo-scene g[data-unit]:visible').evaluateAll(els => els.map(el => el.getAttribute("data-unit")).sort());
      expect(await visible()).toEqual(top);
      await layer.selectOption("0");
      expect(await visible()).toEqual(bottom);
    }
    await page.locator('[data-view="fit"]').click();
    await saveScreenshot(page, testInfo.outputPath(`offline-${webgl ? "webgl" : "svg"}-desktop.png`));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-view="fit"]').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await saveScreenshot(page, testInfo.outputPath(`offline-${webgl ? "webgl" : "svg"}-390.png`));
    await layer.selectOption("0");
    await page.getByRole("button", { name: "Về đầu", exact: true }).click();
    await expect(page.locator("#cargo-visible-count")).toContainText("0/15");
    for (let i = 0; i < 9; i++) await page.getByRole("button", { name: "Bước sau", exact: true }).click();
    await expect(page.locator("#cargo-visible-count")).toContainText("8/15");
    await layer.selectOption("");
    await expect(page.locator("#cargo-visible-count")).toContainText("9/15");
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
    expect(await page.evaluate(async () => ({ local: localStorage.length, session: sessionStorage.length, db: (await indexedDB.databases()).length, cache: (await caches.keys()).length }))).toEqual({ local: 0, session: 0, db: 0, cache: 0 });
    await context.close();
  }
});

test("G5 support graph traverses transitive dependents and fails closed for malformed or warned inputs", async () => {
  const placements = structuredClone(plan.placements);
  const chain = supportRelations(placements, "B01");
  expect(chain.known).toBe(true);
  expect([...chain.above].sort()).toEqual(["B02", "B03"]);
  expect([...supportRelations(placements, "B03").supports]).toEqual(["B02"]);
  const broken = (change: (items: typeof placements) => void) => {
    const copy = structuredClone(placements); change(copy);
    const result = supportRelations(copy, "B01");
    expect(result.known).toBe(false);
    expect([...result.supports, ...result.above]).toEqual([]);
  };
  broken(items => { items.find(p => p.unit_id === "B01")!.supported_by = ["B03"]; });
  broken(items => { items.find(p => p.unit_id === "B02")!.supported_by = ["NONEXISTENT"]; });
  broken(items => { items.find(p => p.unit_id === "B02")!.supported_by = []; });
  expect(supportRelations(placements, "B01", [{ code: "SUPPORT_MISSING" }]).known).toBe(false);
  expect(supportRelations(placements, "NOT-PLACED").known).toBe(false);
});


test("G5 one placed layer has a count without a layer picker in both viewers", async ({ page, request }, testInfo) => {
  const single = structuredClone(plan);
  single.placements = single.placements.filter(p => p.layer === 0);
  const ground = new Set(single.placements.map(p => p.unit_id));
  single.units = single.units.filter(u => ground.has(u.id));
  const response = await request.post("/api/snapshots", { data: { name: "G5 single layer", plan: single } });
  expect(response.ok(), await response.text()).toBe(true);
  const { id } = await response.json();
  await page.goto("/");
  await page.getByRole("combobox", { name: "Phương án đã lưu" }).selectOption(id);
  await page.getByRole("button", { name: "Mở phương án", exact: true }).click();
  await expect(page.getByTestId("visible-count")).toHaveText("Đang hiện 8/8 bó");
  await expect(page.getByTestId("layer-filter")).toHaveCount(0);
  await page.goto(`/#/report/${id}`);
  const [download] = await Promise.all([page.waitForEvent("download"),
    page.getByRole("button", { name: "Tải HTML tương tác", exact: true }).click()]);
  const path = testInfo.outputPath("one-layer.html");
  await download.saveAs(path);
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(path).href);
  await expect(page.locator("#cargo-visible-count")).toHaveText("Đang hiện 8/8 bó");
  await expect(page.locator("#cargo-layer")).toHaveCount(0);
});
