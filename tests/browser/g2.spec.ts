import { createHash } from "node:crypto";
import { expect, test } from "../../apps/frontend/node_modules/@playwright/test";
import type { APIRequestContext, Page } from "../../apps/frontend/node_modules/@playwright/test";
import { deriveSequence } from "../../apps/frontend/src/viewer-3d/sequence";
import type { Evaluation, Plan } from "../../apps/frontend/src/features/model";

// The Playwright webServer owns an isolated SCST_DATA_DIR, never the user's DB.
// Each case creates its own immutable synthetic snapshot through the real API.
const makePlan = (): Plan => ({
  contract_version: "scst.m2a.v1", source: "SYNTHETIC", cargo_source: "SYNTHETIC", stacking: "COLUMNS_V1",
  hold: { id: "HOLD", name: "Synthetic hold", length_mm: 10000, width_mm: 6000, height_mm: 4000, shape: "BOX" },
  limits: { certificate_cargo_limit_g: 100000000, voyage_cargo_limit_g: 100000000, cargo_onboard_g: 0 },
  units: ["BASE", "TOP", "OTHER"].map(id => ({ id, name: id, kind: "BAR_BUNDLE" as const, requirement: "required" as const, length_mm: 2000, width_mm: 1000, height_mm: 500, mass_g: 1000000 })),
  // Deliberately put the child before its supporter in the stored input.
  placements: [
    { unit_id: "TOP", x_mm: 0, y_mm: 0, z_mm: 500, layer: 1, supported_by: ["BASE"], yaw_deg: 0 },
    { unit_id: "OTHER", x_mm: 3000, y_mm: 0, z_mm: 0, layer: 0, supported_by: [], yaw_deg: 0 },
    { unit_id: "BASE", x_mm: 0, y_mm: 0, z_mm: 0, layer: 0, supported_by: [], yaw_deg: 0 },
  ],
});
const hash = (order: string[]) => createHash("sha256").update(JSON.stringify(order)).digest("hex");
async function save(request: APIRequestContext, plan: Plan, name: string): Promise<string> {
  const response = await request.post("/api/snapshots", { data: { name, plan } });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).id as string;
}
async function read(request: APIRequestContext, id: string): Promise<Evaluation> {
  const response = await request.get(`/api/snapshots/${id}`);
  expect(response.ok(), await response.text()).toBe(true);
  return await response.json() as Evaluation;
}
async function open(page: Page, id: string, url = "/") {
  await page.goto(url);
  const select = page.getByRole("combobox", { name: "Phương án đã lưu" });
  await expect(select.locator(`option[value="${id}"]`)).toHaveCount(1);
  await select.selectOption(id);
  await page.getByRole("button", { name: "Mở phương án", exact: true }).click();
  await expect(page.getByTestId("sequence-panel")).toBeVisible();
}

test("G2 saved snapshot has deterministic support-first order and manual sequence", async ({ page, request }, testInfo) => {
  const plan = makePlan();
  const id = await save(request, plan, "G2 normal");
  const first = await read(request, id);
  const second = await read(request, id);
  expect(first.issues).toEqual([]);
  const a = deriveSequence(first.plan, first.issues, first.issues_truncated);
  const b = deriveSequence(second.plan, second.issues, second.issues_truncated);
  const shuffled = structuredClone(first.plan);
  shuffled.placements.reverse();
  const c = deriveSequence(shuffled, first.issues, first.issues_truncated);
  expect(a.problem).toBeNull();
  expect(a.order).toEqual(["BASE", "OTHER", "TOP"]);
  expect(new Set(a.order).size).toBe(3);
  expect(a.order.indexOf("BASE")).toBeLessThan(a.order.indexOf("TOP"));
  expect(hash(a.order)).toBe(hash(b.order));
  expect(hash(a.order)).toBe(hash(c.order));
  await open(page, id, "/?viewerDiagnostics=1");
  const panel = page.getByTestId("sequence-panel");
  const viewer = page.getByRole("region", { name: "Mô hình chất xếp" });
  await viewer.getByRole("button", { name: "Mặt bằng" }).click();
  await panel.getByRole("button", { name: "Về đầu", exact: true }).click();
  await expect(page.getByTestId("sequence-step")).toContainText("0/3");
  await expect(viewer.getByRole("button", { name: "Chọn BASE" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Bước sau", exact: true }).click();
  await expect(page.getByTestId("sequence-step")).toContainText(`1/3`);
  await expect(page.getByTestId("sequence-step")).toContainText(a.order[0]);
  await expect(viewer.getByRole("button", { name: "Chọn BASE" })).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Chọn OTHER" })).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: "Chọn TOP" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Bước trước", exact: true }).click();
  await expect(page.getByTestId("sequence-step")).toContainText("0/3");
  const speed = panel.getByRole("combobox", { name: "Tốc độ phát" });
  await expect(speed.locator("option")).toHaveCount(3);
  await speed.selectOption("2");
  await panel.getByRole("button", { name: "Phát", exact: true }).click();
  await expect(page.getByTestId("sequence-step")).toContainText("1/3", { timeout: 5000 });
  const motion = panel.getByRole("checkbox", { name: "Giảm chuyển động" });
  await expect(motion).not.toBeChecked();
  await motion.check();
  await expect(panel.getByRole("button", { name: "Phát", exact: true })).toBeDisabled();
  const stopped = await page.getByTestId("sequence-step").innerText();
  await page.waitForTimeout(800);
  await expect(page.getByTestId("sequence-step")).toHaveText(stopped);
  await motion.uncheck();
  await panel.getByRole("button", { name: "Phát", exact: true }).click();
  await panel.getByRole("button", { name: "Tạm dừng", exact: true }).click();
  const paused = await page.getByTestId("sequence-step").innerText();
  await page.waitForTimeout(800);
  await expect(page.getByTestId("sequence-step")).toHaveText(paused);
  await viewer.getByRole("button", { name: "3D", exact: true }).click();
  await panel.getByRole("button", { name: "Về đầu", exact: true }).click();
  const meshes = async () => {
    const raw = await page.getByTestId("three-canvas").getAttribute("data-meshes");
    return raw === null ? null : (JSON.parse(raw) as { id: string }[]).map(mesh => mesh.id).sort();
  };
  await expect.poll(meshes).toEqual([]);
  for (const expected of [["BASE"], ["BASE", "OTHER"], ["BASE", "OTHER", "TOP"]]) {
    await panel.getByRole("button", { name: "Bước sau", exact: true }).click();
    await expect.poll(meshes).toEqual(expected);
  }
  await viewer.evaluate(el => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: testInfo.outputPath("g2-desktop.png") });
  await panel.getByRole("button", { name: "Xem toàn bộ phương án", exact: true }).click();
  await expect(page.getByTestId("sequence-step")).toContainText("Toàn bộ");
});

test("G2 reduced motion disables autoplay but keeps manual steps", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const id = await save(request, makePlan(), "G2 reduced motion");
  await open(page, id);
  const panel = page.getByTestId("sequence-panel");
  await expect(panel.getByRole("checkbox", { name: "Giảm chuyển động" })).toBeChecked();
  await expect(panel.getByRole("button", { name: "Phát", exact: true })).toBeDisabled();
  await panel.getByRole("button", { name: "Về đầu", exact: true }).click();
  await panel.getByRole("button", { name: "Bước sau", exact: true }).click();
  await expect(page.getByTestId("sequence-step")).toContainText("1/3");
});

test("G2 invalid dependencies fail closed even without server warnings", async () => {
  const missing = makePlan();
  missing.placements[0].supported_by = ["MISSING"];
  expect(deriveSequence(missing, []).problem).not.toBeNull();
  const cycle = makePlan();
  cycle.placements[2].supported_by = ["TOP"];
  expect(deriveSequence(cycle, []).problem).not.toBeNull();
  expect(deriveSequence(makePlan(), [], true).problem).not.toBeNull();
});

for (const code of ["SUPPORT_MISSING", "LAYER_UNSUPPORTED", "OUT_OF_BOUNDS"] as const) {
  test(`G2 ${code} remains visible and blocks playback`, async ({ page, request }, testInfo) => {
    const plan = makePlan();
    if (code === "SUPPORT_MISSING") plan.placements[0].supported_by = ["MISSING"];
    if (code === "LAYER_UNSUPPORTED") plan.stacking = "SINGLE_LAYER";
    if (code === "OUT_OF_BOUNDS") plan.placements[1].x_mm = 9500;
    const id = await save(request, plan, `G2 ${code}`);
    const evaluation = await read(request, id);
    expect(evaluation.issues.map(issue => issue.code)).toContain(code);
    expect(deriveSequence(evaluation.plan, evaluation.issues, evaluation.issues_truncated).problem).not.toBeNull();
    if (code === "SUPPORT_MISSING") {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
          return type.includes("webgl") ? null : Reflect.apply(original, this, [type, ...args]);
        } as typeof original;
      });
    }
    await open(page, id);
    await expect(page.getByTestId("sequence-problem")).toBeVisible();
    await expect(page.getByTestId("sequence-issues")).toContainText(code);
    await expect(page.getByTestId("sequence-panel").getByRole("button", { name: "Phát", exact: true })).toHaveCount(0);
    if (code === "SUPPORT_MISSING") {
      await page.getByRole("button", { name: "Định vị TOP", exact: true }).click();
      await expect(page.getByRole("button", { name: "Chọn TOP", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
      await page.getByTestId("sequence-panel").evaluate(el => el.scrollIntoView({ block: "start" }));
      await page.screenshot({ path: testInfo.outputPath("g2-390-invalid.png") });
    }
  });
}
