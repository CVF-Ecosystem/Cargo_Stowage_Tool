import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus, platform, release, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";
import { expect, test } from "../../apps/frontend/node_modules/@playwright/test";
import type { APIRequestContext, Browser, Page } from "../../apps/frontend/node_modules/@playwright/test";
import type { Plan } from "../../apps/frontend/src/features/model";

type Report = {
  header: { plan_name: string; snapshot_id: string; generated_utc: string };
  cargo: { revision_id: string | null }; totals: Record<string, number | string | null>;
  units: { id: string; name: string; group_id: string | null; revision_id: string | null }[];
  notices: { code: string; message: string }[];
  issues: { items: { code: string; unit_ids: string[]; message: string }[]; total_issues: number };
  [key: string]: unknown;
};
type Payload = { report: Report; sequence: { order: string[]; problem: string | null } };
const python = () => process.env.SCST_TEST_PYTHON ?? (process.platform === "win32" ? "..\\..\\.venv\\Scripts\\python.exe" : "python");

async function privateServer() {
  const dir = mkdtempSync(join(tmpdir(), "scst-g3-"));
  const child: ChildProcess = spawn(python(), ["-m", "uvicorn", "app.main:app", "--app-dir", "../../services/backend", "--host", "127.0.0.1", "--port", "0", "--no-use-colors"], { env: { ...process.env, SCST_DATA_DIR: dir }, stdio: ["ignore", "ignore", "pipe"] });
  let serverLog = "";
  child.stderr!.on("data", (chunk: Buffer) => { serverLog += chunk.toString(); });
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise<void>(resolve => child.once("exit", () => resolve()));
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      else child.kill();
      await exited;
    }
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows process cleanup */ }
  };
  for (let i = 0; i < 150; i++) {
    const port = /Uvicorn running on http:\/\/127\.0\.0\.1:(\d+)/.exec(serverLog)?.[1];
    try { if (port && (await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return { stop, base: `http://127.0.0.1:${port}` }; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  await stop(); throw new Error(`isolated G3 server did not start: ${serverLog}`);
}
async function json<T>(response: import("../../apps/frontend/node_modules/@playwright/test").APIResponse): Promise<T> {
  expect(response.ok(), await response.text()).toBe(true);
  return await response.json() as T;
}
async function save(request: APIRequestContext, name: string, plan: Plan) {
  return json<{ id: string }>(await request.post("/api/snapshots", { data: { name, plan } }));
}
// The backend writes a seekable stdlib ZIP; extract its worksheet XML without
// a new dependency and compare the actual XLSX with the same report model.
function xlsxSheets(bytes: Buffer): Map<number, string> {
  let pos = 0;
  const sheets = new Map<number, string>();
  while (pos + 30 <= bytes.length && bytes.readUInt32LE(pos) === 0x04034b50) {
    const flags = bytes.readUInt16LE(pos + 6), method = bytes.readUInt16LE(pos + 8);
    expect(flags & 8, "XLSX local headers contain sizes").toBe(0);
    const size = bytes.readUInt32LE(pos + 18), nameLen = bytes.readUInt16LE(pos + 26), extraLen = bytes.readUInt16LE(pos + 28);
    const name = bytes.subarray(pos + 30, pos + 30 + nameLen).toString();
    const start = pos + 30 + nameLen + extraLen;
    const sheet = /^xl\/worksheets\/sheet(\d+)\.xml$/.exec(name);
    if (sheet) {
      const data = bytes.subarray(start, start + size);
      sheets.set(Number(sheet[1]), (method === 8 ? inflateRawSync(data) : data).toString("utf8"));
    }
    pos = start + size;
  }
  expect([...sheets.keys()]).toEqual([1, 2, 3, 4]);
  return sheets;
}
function xlsxRows(xml: string) {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#13": "\r" };
  return Array.from(xml.matchAll(/<row r="\d+">([\s\S]*?)<\/row>/g), ([, row]) => {
    const cells = Array.from(row.matchAll(/<c r="([A-Z]+)\d+"[^>]*>(?:<is><t[^>]*>([\s\S]*?)<\/t><\/is>|<v>([^<]*)<\/v>)<\/c>/g),
      ([, column, inline, numeric]) => [column, inline?.replace(/&(amp|lt|gt|quot|apos|#13);/g, (_, name: string) => entities[name]) ?? numeric] as const);
    return Object.fromEntries(cells);
  });
}
async function checkXlsx(request: APIRequestContext, id: string, report: Report) {
  const response = await request.get(`/api/snapshots/${id}/report.xlsx`);
  expect(response.ok()).toBe(true);
  const sheets = xlsxSheets(await response.body());
  const [overviewHeader, ...overview] = xlsxRows(sheets.get(1)!);
  expect(overviewHeader).toEqual({ A: "Mục", B: "Giá trị", C: "Chính xác" });
  const field = (label: string, value: string | null, exact?: string | null) => {
    const rows = overview.filter(row => row.A === label);
    expect(rows.map(row => [row.B ?? null, row.C ?? null]), `XLSX overview row ${label}`).toEqual([[value, exact ?? null]]);
  };
  field("Tên phương án", report.header.plan_name);
  field("Mã snapshot", report.header.snapshot_id);
  field("Revision hàng", report.cargo.revision_id);
  for (const [label, key] of [
    ["Tổng số bó", "unit_count"], ["Số bó đã xếp", "placed_count"],
    ["Số bó chưa xếp", "unplaced_count"], ["Số bó loại trừ", "excluded_count"],
  ]) {
    field(label, String(report.totals[key]));
  }
  for (const [label, key] of [["Tổng số tầng", "layer_count"], ["Số cột", "column_count"]]) {
    const total = report.totals[key];
    if (total != null) field(label, String(total));
    else expect(overview.find(row => row.A === label), `XLSX overview row ${label}`).toBeUndefined();
  }
  for (const [label, key] of [
    ["Khối lượng bảng kê", "manifest_mass_g"], ["Khối lượng đã xếp", "placed_mass_g"],
    ["Sức chứa còn lại (tổng)", "remaining_capacity_g"],
  ]) {
    const grams = report.totals[key];
    field(`${label} (kg | g chính xác)`, String(Number(grams) / 1000), String(grams));
  }
  for (const [label, key] of [
    ["Thể tích khối bao bảng kê", "manifest_envelope_volume_mm3"],
    ["Thể tích khối bao đã xếp", "placed_envelope_volume_mm3"],
  ]) {
    const exact = report.totals[key];
    field(`${label} (mm³ | mm³ chính xác nếu là số nguyên)`, String(report.totals[`${key}_text`]), exact == null ? null : String(exact));
  }
  expect(overview.filter(row => row.A?.startsWith("Cảnh báo ")).map(row => [row.A, row.B])).toEqual(
    report.notices.map(notice => [`Cảnh báo ${notice.code}`, notice.message]),
  );

  const [unitHeader, ...units] = xlsxRows(sheets.get(2)!);
  expect([unitHeader.A, unitHeader.E, unitHeader.F]).toEqual(["ID", "Nhóm", "Revision"]);
  expect(units.map(row => [row.A, row.E ?? null, row.F ?? null])).toEqual(
    report.units.map(unit => [unit.id, unit.group_id, unit.revision_id]),
  );

  const [issueHeader, ...issueRows] = xlsxRows(sheets.get(4)!);
  expect(issueHeader).toEqual({ A: "Mã", B: "Bó liên quan", C: "Nội dung" });
  const issueCountRow = issueRows.findIndex(row => row.A === "Tổng số vấn đề");
  expect(issueCountRow).toBe(report.issues.items.length);
  expect(issueRows[issueCountRow].B).toBe(String(report.issues.total_issues));
  expect(issueRows.slice(0, issueCountRow).map(row => [row.A, row.B ?? null, row.C])).toEqual(
    report.issues.items.map(issue => [issue.code, issue.unit_ids.join(", ") || null, issue.message]),
  );
}
async function download(page: Page, base: string, id: string, destination: string) {
  await page.goto(`${base}/#/report/${id}`);
  await expect(page.getByTestId("report-plan-name")).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("button", { name: "Tải HTML tương tác", exact: true }).click(),
  ]);
  await file.saveAs(destination);
  return readFileSync(destination);
}

// CDP sees requests even when Chromium later blocks them. CSP violations can
// occur before a network event, so collect both and require neither to occur.
async function openOffline(browser: Browser, filePath: string, webgl: boolean, viewport: {width: number; height: number}, bypassCSP = false) {
  const context = await browser.newContext({ offline: true, viewport, reducedMotion: "no-preference", bypassCSP });
  const page = await context.newPage();
  const attempts: string[] = [];
  const errors: string[] = [];
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  cdp.on("Network.requestWillBeSent", event => { if (/^(https?|wss?):/i.test(event.request.url)) attempts.push(event.request.url); });
  cdp.on("Network.webSocketCreated", event => attempts.push(event.url));
  page.on("pageerror", error => errors.push(String(error)));
  await page.addInitScript(({ forceFallback }) => {
    const w = window as unknown as { __g3: { violations: string[]; storage: string[]; start: number; ready?: number } };
    w.__g3 = { violations: [], storage: [], start: performance.now() };
    document.addEventListener("securitypolicyviolation", event => w.__g3.violations.push(`${event.violatedDirective}:${event.blockedURI}`));
    for (const method of ["setItem", "removeItem", "clear"] as const) {
      const original = Storage.prototype[method];
      (Storage.prototype as unknown as Record<string, unknown>)[method] = function (...args: unknown[]) {
        w.__g3.storage.push(`Storage.${method}`); return Reflect.apply(original, this, args);
      };
    }
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = ((...args: Parameters<IDBFactory["open"]>) => { w.__g3.storage.push("indexedDB.open"); return open(...args); }) as IDBFactory["open"];
    const deleteDb = indexedDB.deleteDatabase.bind(indexedDB);
    indexedDB.deleteDatabase = ((name: string) => { w.__g3.storage.push("indexedDB.deleteDatabase"); return deleteDb(name); }) as IDBFactory["deleteDatabase"];
    if (window.caches) {
      const cacheOpen = caches.open.bind(caches);
      caches.open = (name: string) => { w.__g3.storage.push("caches.open"); return cacheOpen(name); };
    }
    if (forceFallback) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type.includes("webgl")) return null;
        return Reflect.apply(original, this, [type, ...args]);
      } as typeof original;
    }
  }, { forceFallback: !webgl });
  await page.goto(pathToFileURL(filePath).href);
  await expect(page.locator("html")).toHaveAttribute("data-renderer", webgl ? "webgl" : "svg", { timeout: 60000 });
  const readyMs = await page.evaluate(() => performance.getEntriesByName("cargo-renderer-ready")[0]?.startTime);
  expect(readyMs).toBeDefined();
  return { page, context, attempts, errors, readyMs };
}
async function assertOffline(session: Awaited<ReturnType<typeof openOffline>>) {
  const proof = await session.page.evaluate(() => (window as unknown as { __g3: { violations: string[]; storage: string[] } }).__g3);
  expect(session.attempts).toEqual([]);
  expect(proof.violations).toEqual([]);
  expect(proof.storage).toEqual([]);
  expect(session.errors).toEqual([]);
  const state = await session.page.evaluate(async () => {
    const read = (storage: Storage) => { try { return storage.length; } catch { return 0; } };
    const databases = await indexedDB.databases().catch(() => []);
    const cachesList = window.caches ? await caches.keys().catch(() => []) : [];
    return { local: read(localStorage), session: read(sessionStorage), databases: databases.length, caches: cachesList.length };
  });
  expect(state).toEqual({ local: 0, session: 0, databases: 0, caches: 0 });
  expect(await session.context.cookies()).toEqual([]);
}
function withoutGenerated(report: Report) {
  const copy = structuredClone(report);
  delete (copy.header as Partial<Report["header"]>).generated_utc;
  return copy;
}
async function checkReport(page: Page, expected: Report) {
  const payload = await page.locator("#cargo-data").evaluate(el => JSON.parse(el.textContent || "null") as Payload);
  expect(withoutGenerated(payload.report)).toEqual(withoutGenerated(expected));
  await expect(page.locator("#cargo-title")).toHaveJSProperty("textContent", expected.header.plan_name);
  await expect(page.locator("#cargo-metadata [data-field=snapshot_id]")).toHaveText(expected.header.snapshot_id);
  if (expected.cargo.revision_id) await expect(page.locator("#cargo-metadata [data-field=revision_id]")).toHaveText(expected.cargo.revision_id);
  expect(await page.locator("#cargo-units tr[data-unit]").evaluateAll(rows => rows.map(row => row.getAttribute("data-unit")))).toEqual(expected.units.map(unit => unit.id));
  for (const key of ["unit_count", "placed_count", "unplaced_count", "excluded_count", "manifest_mass_g", "placed_mass_g", "remaining_capacity_g"]) {
    await expect(page.locator(`#cargo-totals [data-field="${key}"]`)).toHaveAttribute("data-exact", String(expected.totals[key]));
  }
  for (const notice of expected.notices) await expect(page.locator(`#cargo-notices [data-code="${notice.code}"]`)).toContainText(notice.message);
  for (const issue of expected.issues.items) await expect(page.locator(`#cargo-issues [data-code="${issue.code}"]`).first()).toContainText(issue.message);
}

async function checkBundleLabel(page: Page, report: Report, id: string, name: string) {
  const index = report.units.findIndex(unit => unit.id === id);
  expect(index).toBeGreaterThanOrEqual(0);
  expect(report.units[index].name).toBe(name);
  const row = page.locator("#cargo-units tr[data-unit]").nth(index);
  await expect(row).toHaveAttribute("data-unit", id);
  await expect(row.locator("th button")).toHaveJSProperty("textContent", id);
  await expect(row.locator("th button")).toHaveAttribute("aria-label", `Chọn bó ${id}`);
  await expect(row.locator("td").first()).toHaveJSProperty("textContent", name);
  await expect(page.locator("g3-probe")).toHaveCount(0);
}

test("G3 real HTML downloads are offline, safe and match M2d through both renderers", async ({ browser, playwright }, testInfo) => {
  test.setTimeout(240000);
  const server = await privateServer();
  const request = await playwright.request.newContext({ baseURL: server.base });
  const online = await browser.newPage();
  const sessions: Awaited<ReturnType<typeof openOffline>>[] = [];
  try {
    const demo = await json<{ plan: Plan }>(await request.get("/api/demo"));
    const invalid = structuredClone(demo.plan);
    invalid.placements[0].x_mm = -1; // Real OUT_OF_BOUNDS warning for report parity.
    const name = 'G3 plan </script><g3-probe>title</g3-probe> " &amp;';
    const bundleName = 'G3 bundle </script><g3-probe>name</g3-probe> " &amp;';
    const bundleId = invalid.placements[0].unit_id;
    const bundleIndex = invalid.units.findIndex(unit => unit.id === bundleId);
    invalid.units[bundleIndex].name = bundleName;
    const invalidSnapshot = await save(request, name, invalid);
    const invalidReport = await json<Report>(await request.get(`/api/snapshots/${invalidSnapshot.id}/report`));
    expect(invalidReport.issues.items.map(issue => issue.code)).toContain("OUT_OF_BOUNDS");
    await checkXlsx(request, invalidSnapshot.id, invalidReport);
    const invalidPath = testInfo.outputPath("g3-warning.html");
    await download(online, server.base, invalidSnapshot.id, invalidPath);
    const warning = await openOffline(browser, invalidPath, false, { width: 390, height: 844 }); sessions.push(warning);
    await checkReport(warning.page, invalidReport);
    await checkBundleLabel(warning.page, invalidReport, bundleId, bundleName);
    await assertOffline(warning);

    // The saved-plan model restricts IDs to [A-Z0-9][A-Z0-9_-]{0,39}.
    const markupId = 'ID-"&<g3-probe>id</g3-probe>';
    const rejectedPlan = structuredClone(invalid);
    rejectedPlan.units[bundleIndex].id = markupId;
    rejectedPlan.placements[0].unit_id = markupId;
    const rejection = await request.post("/api/snapshots", { data: { name, plan: rejectedPlan } });
    expect(rejection.status()).toBe(422);
    expect((await rejection.json()).detail).toContainEqual(expect.objectContaining({
      loc: ["body", "plan", "units", bundleIndex, "id"], type: "string_pattern_mismatch",
    }));

    // The server constructs warning messages. Supply an inert ID and warning only
    // in the browser's report response to exercise the real exporter and viewer.
    const fixture = structuredClone(invalidReport);
    fixture.units[bundleIndex].id = markupId;
    for (const item of fixture.issues.items) {
      item.unit_ids = item.unit_ids.map(id => id === bundleId ? markupId : id);
    }
    const issue = fixture.issues.items.find(item => item.code === "OUT_OF_BOUNDS")!;
    issue.message = 'G3 warning </script><g3-probe>warning</g3-probe> " &amp;';
    const fixturePath = testInfo.outputPath("g3-rendering-probe.html");
    const fixtureSource = await browser.newPage();
    try {
      await fixtureSource.route(`**/api/snapshots/${invalidSnapshot.id}/report`, route => route.fulfill({ json: fixture }));
      await download(fixtureSource, server.base, invalidSnapshot.id, fixturePath);
    } finally {
      await fixtureSource.close();
    }
    // The offline file opens in its own context with CSP bypassed. The exact
    // text and absence of probe elements depend on the viewer's DOM handling.
    const probe = await openOffline(browser, fixturePath, false, { width: 390, height: 844 }, true); sessions.push(probe);
    await checkReport(probe.page, fixture);
    await checkBundleLabel(probe.page, fixture, markupId, bundleName);
    await expect(probe.page.locator('#cargo-issues [data-code="OUT_OF_BOUNDS"]').first())
      .toHaveJSProperty("textContent", `OUT_OF_BOUNDS ${issue.message}Định vị ${markupId}`);
    await assertOffline(probe);

    const small = await save(request, name, demo.plan);
    const report = await json<Report>(await request.get(`/api/snapshots/${small.id}/report`));
    const smallPath = testInfo.outputPath("g3-small.html");
    const html = await download(online, server.base, small.id, smallPath);
    expect(html.byteLength).toBeLessThanOrEqual(5_000_000);
    const desktop = await openOffline(browser, smallPath, true, { width: 1440, height: 1000 }); sessions.push(desktop);
    await checkReport(desktop.page, report);
    await expect(desktop.page.locator("footer pre")).toHaveText(readFileSync("node_modules/three/LICENSE", "utf8").trim());
    await desktop.page.getByRole("button", { name: "Về đầu", exact: true }).click();
    await desktop.page.getByRole("button", { name: "Bước sau", exact: true }).click();
    await expect(desktop.page.locator("#cargo-scene")).toHaveAttribute("data-visible-count", "1");
    await desktop.page.getByRole("button", { name: "Phát", exact: true }).click();
    await expect.poll(async () => Number(await desktop.page.locator("#cargo-scene").getAttribute("data-visible-count")), { timeout: 5000 }).toBeGreaterThan(1);
    await desktop.page.getByRole("button", { name: "Tạm dừng", exact: true }).click();
    await desktop.page.screenshot({ path: testInfo.outputPath("g3-desktop.png"), fullPage: false });
    await assertOffline(desktop);
    const mobile = await openOffline(browser, smallPath, false, { width: 390, height: 844 }); sessions.push(mobile);
    await checkReport(mobile.page, report);
    await mobile.page.getByRole("button", { name: "Về đầu", exact: true }).click();
    await mobile.page.getByRole("button", { name: "Bước sau", exact: true }).click();
    await expect(mobile.page.locator("#cargo-scene [data-unit]:visible")).toHaveCount(1);
    expect(await mobile.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await mobile.page.screenshot({ path: testInfo.outputPath("g3-390.png"), fullPage: false });
    await assertOffline(mobile);
  } finally {
    for (const session of sessions) await session.context.close();
    await online.close(); await request.dispose(); await server.stop();
  }
});

test("G3 measures the 2000-bundle revision-backed boundary on a real download", async ({ browser, playwright }, testInfo) => {
  test.setTimeout(300000);
  const server = await privateServer();
  const request = await playwright.request.newContext({ baseURL: server.base });
  const online = await browser.newPage();
  let session: Awaited<ReturnType<typeof openOffline>> | undefined;
  try {
    const list = await json<{ latest_revision_id: string }>(await request.get("/api/cargo-revisions"));
    const revision = await json<{ revision_id: string }>(await request.post("/api/cargo-revisions", { data: {
      parent_revision_id: list.latest_revision_id, source: { kind: "FACTORY", reference: "G3 synthetic boundary", received_date: "2026-12-07", note: "temporary test only" },
      changes: [{ type: "ADD_GROUP", confirmation: "UNVERIFIED", group: { bundle_count: 924, pieces_per_bundle: 10, dimensions_um: [6000000, 300000, 300000], mass_g: 500000, outside_diameter_mm: "60.3", wall_thickness_mm: "3.91", dimension_warning: false } }],
    } }));
    const demo = await json<{ plan: Plan }>(await request.get("/api/demo"));
    demo.plan.hold = { ...demo.plan.hold, length_mm: 1_000_000, width_mm: 100_000, height_mm: 4000 };
    demo.plan.limits = { certificate_cargo_limit_g: 1_000_000_000_000, voyage_cargo_limit_g: 1_000_000_000_000, cargo_onboard_g: 0 };
    const preview = await json<{ plan: Plan }>(await request.post(`/api/cargo-revisions/${encodeURIComponent(revision.revision_id)}/plan-preview`, { data: demo.plan }));
    expect(preview.plan.units).toHaveLength(2000);
    preview.plan.placements = preview.plan.units.map((u, i) => ({ unit_id: u.id, x_mm: (i % 100) * 9000, y_mm: Math.floor(i / 100) * 4000, z_mm: 0, layer: 0, supported_by: [], yaw_deg: 0 }));
    const snapshot = await save(request, "G3 2000 temporary revision", preview.plan);
    const report = await json<Report>(await request.get(`/api/snapshots/${snapshot.id}/report`));
    expect(report.units).toHaveLength(2000);
    expect(report.totals.placed_count).toBe(2000);
    await checkXlsx(request, snapshot.id, report);
    const path = testInfo.outputPath("g3-2000.html");
    const html = await download(online, server.base, snapshot.id, path);
    expect(html.byteLength).toBeLessThanOrEqual(5_000_000);
    session = await openOffline(browser, path, true, { width: 1440, height: 1000 });
    await checkReport(session.page, report);
    await assertOffline(session);
    writeFileSync(testInfo.outputPath("g3-2000-metrics.json"), JSON.stringify({ fixture: "1076 base bundles plus 924 temporary revision bundles", units: 2000, placements: 2000, bytes: html.byteLength, navigationToRendererReadyMs: session.readyMs, browser: browser.version(), platform: platform(), release: release(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, memoryBytes: totalmem() }, null, 2));
  } finally {
    await session?.context.close(); await online.close(); await request.dispose(); await server.stop();
  }
});
