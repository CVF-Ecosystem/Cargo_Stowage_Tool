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
  // Look toward the exposed side of the B01–B03 column, so adjacent columns
  // do not hide the selected bundle and its direct support in the evidence.
  const canvas = page.locator('#cargo-scene canvas, [data-testid="three-canvas"]').first();
  if (await canvas.isVisible()) {
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const x = box.x + box.width * 0.8;
    const y = box.y + box.height * 0.5;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - box.height * 0.47, y, { steps: 12 });
    await page.mouse.up();
  }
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
  await filter.selectOption({ label: "Tầng 1 (sàn)" });
  await expect(online.getByTestId("visible-count")).toContainText("8/15");
  await expect(filter.locator("option")).toContainText(["Tất cả", "Tầng 1 (sàn)", "Đến tầng 2", "Đến tầng 3"]);
  await expect.poll(async () => {
    const meshes = await position(online, '[data-testid="three-canvas"]', "data-meshes");
    return meshes.map((mesh: { id: string }) => mesh.id).sort();
  }).toEqual(bottom);
  await filter.selectOption({ label: "Tất cả" });
  for (const [id, relation, related] of [["P04", "bundles-above", "P05"], ["B03", "direct-supports", "B02"]]) {
    await online.getByTestId(`unit-${id}`).getByRole("button").click();
    await expect(online.getByTestId(relation)).toContainText(related);
    await expect.poll(async () => {
      const meshes = await position(online, '[data-testid="three-canvas"]', "data-meshes") as {id: string; relation?: string; color: string}[];
      return meshes.find(mesh => mesh.id === related)?.relation;
    }).toBe(relation === "bundles-above" ? "above" : "supports");
    const meshes = await position(online, '[data-testid="three-canvas"]', "data-meshes") as {id: string; color: string}[];
    expect(meshes.find(mesh => mesh.id === related)?.color).toBe(relation === "bundles-above" ? "#cf1680" : "#0057d9");
  }
  await online.getByTestId("unit-B02").getByRole("button").click();
  await expect(online.getByTestId("direct-supports")).toContainText("B01");
  await expect(online.getByTestId("bundles-above")).toContainText("B03");
  await expect.poll(async () => {
    const meshes = await position(online, '[data-testid="three-canvas"]', "data-meshes") as { id: string; color: string }[];
    return ["B02", "B01", "B03", "B10"].map(id => meshes.find(m => m.id === id)?.color);
  }).toEqual(["#23212e", "#0057d9", "#cf1680", "#b9c1c5"]);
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
  await expect.poll(ids).toEqual(top);
  await expect(svg.getByRole("button", { name: "Chọn B03" }).locator("rect")).toHaveAttribute("fill", "#cf1680");
  await expect(svg.getByRole("button", { name: "Chọn B10" }).locator("rect")).toHaveAttribute("fill", "#b9c1c5");
  await filter.selectOption({ label: "Đến tầng 2" });
  await expect(svg.getByRole("button", { name: "Chọn B02" }).locator("rect")).toHaveAttribute("fill", "#23212e");
  await filter.selectOption({ label: "Tầng 1 (sàn)" });
  await expect(svg.getByRole("button", { name: "Chọn B01" }).locator("rect")).toHaveAttribute("fill", "#0057d9");
  await expect.poll(ids).toEqual(bottom);
  const playback = online.getByTestId("sequence-panel");
  await playback.getByRole("button", { name: "Về đầu", exact: true }).click();
  await expect(online.getByTestId("visible-count")).toContainText("0/15");
  await viewer.getByRole("button", { name: "3D", exact: true }).click();
  await viewer.getByRole("button", { name: "Nhìn đầu hầm", exact: true }).click();
  await expect.poll(async () => {
    const camera = await position(online, appCanvas, "data-camera-state");
    return camera.position.every(Number.isFinite) && camera.target.every(Number.isFinite);
  }).toBe(true);
  for (let i = 0; i < 9; i++) await playback.getByRole("button", { name: "Bước sau", exact: true }).click();
  await expect(online.getByTestId("visible-count")).toContainText("8/15");
  await filter.selectOption({ label: "Tất cả" });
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
  await fallback.getByTestId("layer-filter").selectOption({ label: "Tầng 1 (sàn)" });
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
    await page.goto(`${pathToFileURL(filePath).href}?viewerDiagnostics=1`);
    page.setDefaultTimeout(15000);
    await expect(page.locator("html")).toHaveAttribute("data-renderer", webgl ? "webgl" : "svg");
    const layer = page.locator("#cargo-layer");
    await expect(page.locator("#cargo-visible-count")).toContainText("15/15");
    await layer.selectOption({ label: "Tầng 1 (sàn)" });
    await expect(page.locator("#cargo-visible-count")).toContainText("8/15");
    await expect(layer.locator("option")).toContainText(["Tất cả", "Tầng 1 (sàn)", "Đến tầng 2", "Đến tầng 3"]);
    await layer.selectOption({ label: "Tất cả" });
    await page.locator("summary").filter({ hasText: /^Danh sách hàng/ }).click();
    for (const [id, rel, related] of [["P04", "#cargo-above", "P05"], ["B03", "#cargo-supports", "B02"]]) {
      await page.getByRole("button", { name: `Chọn bó ${id}`, exact: true }).click();
      await expect(page.locator(rel)).toContainText(related);
      if (webgl) {
        const highlights = await position(page, "#cargo-scene canvas", "data-unit-colors");
        expect(highlights[related]).toBe(rel === "#cargo-above" ? "#cf1680" : "#0057d9");
      }
    }
    await page.getByRole("button", { name: "Chọn bó B02", exact: true }).click();
    await expect(page.locator("#cargo-supports")).toContainText("B01");
    await expect(page.locator("#cargo-above")).toContainText("B03");
    if (webgl) {
      await expect.poll(async () => {
        const colors = await position(page, "#cargo-scene canvas", "data-unit-colors");
        return [colors.B02, colors.B01, colors.B03, colors.B10];
      }).toEqual(["#23212e", "#0057d9", "#cf1680", "#b9c1c5"]);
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
      await expect.poll(visible).toEqual(top);
      await expect(page.locator('#cargo-scene g[data-unit="B03"] rect')).toHaveAttribute("fill", "#cf1680");
      await expect(page.locator('#cargo-scene g[data-unit="B10"] rect')).toHaveAttribute("fill", "#b9c1c5");
      await layer.selectOption({ label: "Đến tầng 2" });
      await expect(page.locator('#cargo-scene g[data-unit="B02"] rect')).toHaveAttribute("fill", "#23212e");
      await layer.selectOption({ label: "Tầng 1 (sàn)" });
      await expect.poll(visible).toEqual(bottom);
      await expect(page.locator('#cargo-scene g[data-unit="B01"] rect')).toHaveAttribute("fill", "#0057d9");
    }
    await page.locator('[data-view="fit"]').click();
    await saveScreenshot(page, testInfo.outputPath(`offline-${webgl ? "webgl" : "svg"}-desktop.png`));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-view="fit"]').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await saveScreenshot(page, testInfo.outputPath(`offline-${webgl ? "webgl" : "svg"}-390.png`));
    await layer.selectOption({ label: "Tầng 1 (sàn)" });
    await page.getByRole("button", { name: "Về đầu", exact: true }).click();
    await expect(page.locator("#cargo-visible-count")).toContainText("0/15");
    await page.locator('[data-view="top"]').click();
    if (webgl) {
      const eye = await position(page, "#cargo-scene canvas", "data-camera-position");
      const target = await position(page, "#cargo-scene canvas", "data-camera-target");
      assertAxis(eye, target, 1);
    } else {
      const viewBox = await page.locator("#cargo-scene svg").getAttribute("viewBox");
      expect(viewBox!.split(" ").map(Number).every(Number.isFinite)).toBe(true);
    }
    for (let i = 0; i < 9; i++) await page.getByRole("button", { name: "Bước sau", exact: true }).click();
    await expect(page.locator("#cargo-visible-count")).toContainText("8/15");
    await layer.selectOption({ label: "Tất cả" });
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
  const multiple = structuredClone(placements);
  multiple.find(p => p.unit_id === "B03")!.supported_by = ["B02", "B01"];
  expect([...supportRelations(multiple, "B03").supports].sort()).toEqual(["B01", "B02"]);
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


test("G5 real missing support suppresses relationship colors in app and downloaded viewers", async ({ page, browser, request }, testInfo) => {
  test.setTimeout(120_000);
  const broken = structuredClone(plan);
  broken.placements.find(p => p.unit_id === "B02")!.supported_by = ["MISSING"];
  const response = await request.post("/api/snapshots", { data: { name: "G5 invalid support", plan: broken } });
  expect(response.ok(), await response.text()).toBe(true);
  const { id } = await response.json();
  const saved = await request.get(`/api/snapshots/${id}`);
  expect((await saved.json()).issues.map((i: {code: string}) => i.code)).toContain("SUPPORT_MISSING");
  await page.goto("/?viewerDiagnostics=1");
  await page.getByRole("combobox", { name: "Phương án đã lưu" }).selectOption(id);
  await page.getByRole("button", { name: "Mở phương án", exact: true }).click();
  await page.getByTestId("unit-B02").getByRole("button").click();
  await expect(page.getByTestId("support-relations")).toContainText(/chưa xác định được/i);
  await expect.poll(async () => (await position(page, '[data-testid="three-canvas"]', "data-meshes") as {id: string; color: string}[]).find(m => m.id === "B02")?.color).toBe("#23212e");
  await expect.poll(async () => (await position(page, '[data-testid="three-canvas"]', "data-meshes") as { color: string }[]).some(m => ["#0057d9", "#cf1680"].includes(m.color))).toBe(false);
  await page.getByTestId("unit-B01").getByRole("button").click();
  await expect.poll(async () => {
    const meshes = await position(page, '[data-testid="three-canvas"]', "data-meshes") as {id: string; color: string}[];
    return ["B01", "B02", "B10", "P05"].map(id => meshes.find(m => m.id === id)?.color);
  }).toEqual(["#23212e", "#c76b5a", "#3a887c", "#c69b56"]);
  await page.getByRole("region", { name: "Mô hình chất xếp" }).getByRole("button", { name: "Mặt bằng" }).click();
  const appSvg = page.getByRole("img", { name: "Mặt bằng hầm và ID từng bó" });
  await page.getByTestId("layer-filter").selectOption({label: "Đến tầng 2"});
  await expect(appSvg.getByRole("button", {name: "Chọn B02"}).locator("rect").first()).toHaveAttribute("fill", "#cf8275");
  await expect(appSvg.getByRole("button", {name: "Chọn B10"}).locator("rect").first()).toHaveAttribute("fill", "#388778");
  await expect(appSvg.getByRole("button", {name: "Chọn P05"}).locator("rect").first()).toHaveAttribute("fill", "#c69b56");
  await expect(appSvg.locator('[data-support-relation]')).toHaveCount(0);
  expect(await appSvg.locator('g[role="button"] rect').evaluateAll(els => els.map(el => el.getAttribute("fill")))).not.toEqual(expect.arrayContaining(["#0057d9"]));
  expect(await appSvg.locator('g[role="button"] rect').evaluateAll(els => els.map(el => el.getAttribute("fill")))).not.toEqual(expect.arrayContaining(["#cf1680"]));
  await page.goto(`/#/report/${id}`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Tải HTML tương tác", exact: true }).click()]);
  const path = testInfo.outputPath("invalid-support.html");
  await download.saveAs(path);
  for (const webgl of [true, false]) {
    const context = await browser.newContext({ offline: true });
    const offline = await context.newPage();
    if (!webgl) await offline.addInitScript(noWebGL);
    await offline.goto(`${pathToFileURL(path).href}?viewerDiagnostics=1`);
    await expect(offline.locator("html")).toHaveAttribute("data-renderer", webgl ? "webgl" : "svg");
    await offline.locator("summary").filter({ hasText: /^Danh sách hàng/ }).click();
    await offline.getByRole("button", { name: "Định vị B02", exact: true }).first().click();
    await expect(offline.locator("#cargo-relations-status")).toContainText(/chưa xác định được/i);
    if (webgl) {
      const canvas = offline.locator("#cargo-scene canvas");
      // The selected edge and the Cargo issue fill convey different information.
      await expect.poll(async () => (await position(offline, "#cargo-scene canvas", "data-unit-colors")).B02).toBe("#b9503e");
      await expect.poll(() => position(offline, "#cargo-scene canvas", "data-selected-outline")).toEqual({ id: "B02", color: "#23212e" });
      await expect.poll(async () => Object.values(await position(offline, "#cargo-scene canvas", "data-unit-colors")).some(c => ["#0057d9", "#cf1680"].includes(String(c)))).toBe(false);
      await offline.getByRole("button", { name: "Bỏ chọn", exact: true }).click();
      await expect(canvas).not.toHaveAttribute("data-selected-outline");
      await expect.poll(async () => (await position(offline, "#cargo-scene canvas", "data-unit-colors")).B02).toBe("#b9503e");
    }
    await offline.getByRole("button", { name: "Chọn bó B01", exact: true }).click();
    if (webgl) {
      await expect.poll(async () => {
        const colors = await position(offline, "#cargo-scene canvas", "data-unit-colors");
        return [colors.B01, colors.B02, colors.B10, colors.P05];
      }).toEqual(["#23212e", "#b9503e", "#3e8471", "#927f59"]);
    } else {
      await offline.locator("#cargo-layer").selectOption({label: "Đến tầng 2"});
      await expect(offline.locator('#cargo-scene g[data-unit="B02"] rect')).toHaveAttribute("fill", "#b9503e");
      await expect(offline.locator('#cargo-scene g[data-unit="B10"] rect')).toHaveAttribute("fill", "#3e8471");
      await expect(offline.locator('#cargo-scene g[data-unit="P05"] rect')).toHaveAttribute("fill", "#927f59");
      await expect(offline.locator('#cargo-scene [data-relation="supports"], #cargo-scene [data-relation="above"]')).toHaveCount(0);
      const fills = await offline.locator('#cargo-scene g[data-unit] rect').evaluateAll(els => els.map(el => el.getAttribute("fill")));
      expect(fills).not.toContain("#0057d9");
      expect(fills).not.toContain("#cf1680");
    }
    await context.close();
  }
});

test("G5 offline keeps unrelated out-of-bounds warning and restores every color on clear", async ({ page, browser, request }, testInfo) => {
  test.setTimeout(120_000);
  const warned = structuredClone(plan);
  warned.placements.find(p => p.unit_id === "B10")!.x_mm = 7000;
  const response = await request.post("/api/snapshots", { data: { name: "G5 unrelated warning", plan: warned } });
  expect(response.ok(), await response.text()).toBe(true);
  const { id } = await response.json();
  const evaluation = await (await request.get(`/api/snapshots/${id}`)).json();
  expect(evaluation.issues.some((issue: {code: string; unit_ids: string[]}) => issue.code === "OUT_OF_BOUNDS" && issue.unit_ids.includes("B10"))).toBe(true);
  const relation = supportRelations(evaluation.plan.placements, "B02", evaluation.issues, evaluation.issues_truncated);
  expect(relation.known).toBe(true);
  expect([...relation.supports]).toEqual(["B01"]);
  expect([...relation.above]).toEqual(["B03"]);
  await page.goto(`/#/report/${id}`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Tải HTML tương tác", exact: true }).click()]);
  const path = testInfo.outputPath("unrelated-warning.html");
  await download.saveAs(path);
  const context = await browser.newContext({ offline: true });
  const offline = await context.newPage();
  await offline.goto(`${pathToFileURL(path).href}?viewerDiagnostics=1`);
  await expect(offline.locator("html")).toHaveAttribute("data-renderer", "webgl");
  const canvas = "#cargo-scene canvas";
  await expect.poll(async () => (await position(offline, canvas, "data-unit-colors")).B10).toBe("#b9503e");
  const before = await position(offline, canvas, "data-unit-colors");
  expect(Object.keys(before)).toHaveLength(15);
  const clear = offline.getByRole("button", { name: "Bỏ chọn", exact: true });
  await expect(clear).toBeDisabled();
  await offline.locator("summary").filter({ hasText: /^Danh sách hàng/ }).click();
  await offline.getByRole("button", { name: "Chọn bó B02", exact: true }).click();
  await expect(offline.locator("#cargo-supports")).toContainText("B01");
  await expect(offline.locator("#cargo-above")).toContainText("B03");
  await expect.poll(async () => {
    const colors = await position(offline, canvas, "data-unit-colors");
    return [colors.B02, colors.B01, colors.B03, colors.B10, colors.B06];
  }).toEqual(["#23212e", "#0057d9", "#cf1680", "#b9503e", "#b9c1c5"]);
  await expect(clear).toBeEnabled();
  await clear.click();
  await expect(clear).toBeDisabled();
  await expect.poll(() => position(offline, canvas, "data-unit-colors")).toEqual(before);
  await expect(offline.locator("#cargo-selection")).toBeEmpty();
  await expect(offline.locator("#cargo-supports")).toBeHidden();
  await expect(offline.locator("#cargo-above")).toBeHidden();
  await expect(offline.locator("#cargo-relations-status")).toBeHidden();
  await context.close();
});
