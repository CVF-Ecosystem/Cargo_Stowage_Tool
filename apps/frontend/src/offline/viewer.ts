import { isPlaced } from "./placed";
import {
  AmbientLight, Box3, BoxGeometry, Color, DirectionalLight, EdgesGeometry,
  InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, MeshLambertMaterial,
  PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { components } from "../api/generated/api";
import { frameCargo } from "../viewer-3d/cargoCamera";
import { cardRows, createPalette, modeLabels, packingWarningText, renderCard, type ColorMode } from "../viewer-3d/presentation";
import { projectSvg } from "../viewer-3d/reportProjection";
import { createReportSheet, panelLabels, saveSheet, sheetContextLine, sheetDisclaimer, svgImage } from "../viewer-3d/reportSheet";
import {
  columnTops, layerLabel, layerOptions, mutedColor, relationColors, highlightFor, inspectionColors, selectedColor,
  supportRelations, visibleIds,
  type InspectPlacement,
} from "../viewer-3d/inspection";

type Report = components["schemas"]["PlanReport"];
type Unit = Report["units"][number];
type OfflineData = { report: Report; sequence: { order: string[]; problem: string | null } };
type Box = { unit: Unit; placement: InspectPlacement; x: number; y: number; z: number; width: number; depth: number; height: number };
type Relations = ReturnType<typeof supportRelations>;
type Frame = "top" | "side" | "end" | "fit" | "focus";
type Palette = ReturnType<typeof createPalette>;
type Inspect = (id: string | null) => void;
type View = {
  kind: "webgl" | "svg";
  draw: (boxes: Box[], selected: string | null, relations: Relations, palette: Palette) => void;
  frame: (kind: Frame, boxes: Box[]) => void;
  capture?: (
    frames: readonly Frame[], focus: Box | undefined, selected: string | null, relations: Relations, palette: Palette,
  ) => HTMLCanvasElement[];
  destroy: () => void;
};

const css = `
:root { color-scheme: light; background: #eef3ee; color: #213a31; font: 15px/1.48 system-ui, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; }
#cargo-viewer { max-width: 1100px; margin: auto; padding: clamp(10px, 3vw, 24px); }
.cargo-card { background: #fbfdf9; border: 1px solid #cddad1; border-radius: 10px; margin-bottom: 14px; padding: clamp(12px, 2vw, 20px); min-width: 0; }
#cargo-viewer h1, #cargo-viewer h2, #cargo-viewer h3 { margin: 0 0 8px; line-height: 1.2; overflow-wrap: anywhere; }
#cargo-viewer h1 { font-size: clamp(23px, 4vw, 32px); }
#cargo-viewer h2 { font-size: 18px; }
#cargo-viewer h3 { font-size: 15px; }
#cargo-viewer p { margin: 6px 0; overflow-wrap: anywhere; }
.cargo-label { font-size: 13px; font-weight: 650; color: #426654; }
.cargo-legend, #cargo-color-legend { display: flex; flex-wrap: wrap; gap: 3px 12px; }
.cargo-legend span { display: inline-flex; align-items: center; gap: 5px; }
.cargo-legend span { max-width: 100%; overflow-wrap: anywhere; }
.cargo-swatch { flex: 0 0 11px; height: 11px; border: 1px solid #596861; border-radius: 2px; }
.cargo-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 8px 0; }
.cargo-actions label { display: inline-flex; align-items: center; gap: 5px; }
#cargo-viewer button, #cargo-viewer select { border: 1px solid #aabeb1; border-radius: 5px; background: #f1f6f0; color: #173f32; font: inherit; padding: 4px 8px; min-height: 33px; }
#cargo-viewer button { cursor: pointer; }
#cargo-viewer button:disabled { cursor: default; opacity: .53; }
#cargo-viewer button[aria-pressed=true], #cargo-play { background: #285b4a; color: #fff; }
#cargo-viewer :focus-visible { outline: 2px solid #0077ad; outline-offset: 2px; }
#cargo-scene { margin-top: 8px; }
.cargo-renderer-host { height: clamp(250px, 48vw, 520px); background: #e7eee9; border: 1px solid #c6d6cc; border-radius: 6px; overflow: hidden; }
#cargo-scene canvas, #cargo-scene svg { width: 100%; height: 100%; display: block; }
#cargo-scene canvas { touch-action: none; }
#cargo-scene g[role=button] { cursor: pointer; }
#cargo-scene g[role=button]:focus-visible rect:not([data-warning]) { stroke: #0077ad; stroke-width: 3px; vector-effect: non-scaling-stroke; }
#cargo-unit-card { width: 100%; margin-top: 6px; padding: 8px 12px; border: 1px solid #aabeb1; border-radius: 6px; background: #fbfdf9; font-size: 12px; overflow-wrap: anywhere; }
#cargo-unit-card dl, #cargo-unit-card dd { margin: 0; }
#cargo-unit-card dt { font-weight: 650; }
#cargo-unit-card p { margin: 2px 0; }
#cargo-renderer-status, #cargo-step { font-weight: 650; }
#cargo-sequence-problem { color: #8c361f; }
#cargo-supports { color: ${relationColors.supports}; }
#cargo-above { color: ${relationColors.above}; }
dl.cargo-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr)); gap: 7px 16px; margin: 8px 0 0; }
.cargo-fields dt { font-size: 12px; font-weight: 650; color: #426654; }
.cargo-fields dd { margin: 0; overflow-wrap: anywhere; }
#cargo-notices, #cargo-issues { padding-left: 20px; margin: 6px 0; }
#cargo-notices li, #cargo-issues li { margin: 5px 0; overflow-wrap: anywhere; }
.cargo-table { overflow-x: auto; }
#cargo-units { border-collapse: collapse; width: 100%; font-size: 13px; }
#cargo-units th, #cargo-units td { padding: 6px; border-bottom: 1px solid #d8e2dc; text-align: left; }
#cargo-units td { overflow-wrap: anywhere; }
summary { cursor: pointer; font-weight: 650; }
`;

const countFormat = new Intl.NumberFormat("vi-VN");
const decimalFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 });
const kilograms = (g: number) => `${decimalFormat.format(g / 1000)} kg (${g} g)`;
const metres = (mm: number) => decimalFormat.format(mm / 1000);
const unavailable = "WebGL không khả dụng · đang dùng mặt bằng 2D";
const warningColors = { issue: "#b9503e", envelope: "#b27a22" };
const kindColors = { bar: "#3e8471", pipe: "#927f59" };
const hoverIntervalMs = 80;
const captureWidth = 720;
const captureHeight = 420;
const svgNs = "http://www.w3.org/2000/svg";
const holdStatus: Record<Report["hold"]["status"], string> = {
  ESTIMATED: "ước tính", SOURCED: "lấy từ hồ sơ", MEASURED: "đã đo", UNCONFIRMED: "chưa xác nhận",
};
const unitStatus: Record<Unit["status"], string> = {
  PLACED: "Đã xếp", UNPLACED: "Chưa xếp", EXCLUDED: "Loại trừ",
};
const recheckStatus: Record<Report["cargo"]["recheck"]["status"], string> = {
  CURRENT: "Theo dữ liệu mới nhất", NEEDS_RECHECK: "Cần kiểm lại",
  NOT_APPLICABLE: "Không áp dụng", REVISION_UNAVAILABLE: "Không kiểm lại được",
};

function add<K extends keyof HTMLElementTagNameMap>(parent: Node, tag: K, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

function svgNode<K extends keyof SVGElementTagNameMap>(parent: Node, tag: K, attributes: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(svgNs, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  parent.appendChild(node);
  return node;
}

function button(parent: Node, text: string, action: () => void): HTMLButtonElement {
  const node = add(parent, "button", text);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function card(parent: Node, title: string): HTMLElement {
  const section = add(parent, "section");
  section.className = "cargo-card";
  add(section, "h2", title);
  return section;
}

type Field = [key: string, label: string, value: string, exact?: number | string];
function fields(parent: Node, id: string, rows: Field[]): void {
  const list = add(parent, "dl");
  list.id = id;
  list.className = "cargo-fields";
  for (const [key, label, value, exact] of rows) {
    const entry = add(list, "div");
    add(entry, "dt", label);
    const cell = add(entry, "dd", value);
    cell.dataset.field = key;
    if (exact !== undefined) cell.dataset.exact = String(exact);
  }
}

const massField = (key: string, label: string, grams: number): Field => [key, label, kilograms(grams), grams];
const countField = (key: string, label: string, count: number): Field => [key, label, countFormat.format(count), count];

function bundleBox(unit: Unit): Box[] {
  if (!isPlaced(unit)) return [];
  const p = unit.placement;
  let [width, depth, height] = unit.dimensions_um.map((value) => value / 1000);
  if (Math.abs(p.yaw_deg % 180) === 90) [width, depth] = [depth, width];
  return [{ unit, placement: { ...p, unit_id: unit.id }, x: p.x_mm, y: p.y_mm, z: p.z_mm, width, depth, height }];
}

function warningColorFor(unit: Unit, flagged: Set<string>): string | undefined {
  if (flagged.has(unit.id)) return warningColors.issue;
  if (unit.packing?.status === "ENVELOPE_ONLY") return warningColors.envelope;
}

function svgView(host: HTMLElement, hold: Report["hold"], boxes: Box[], flagged: Set<string>, select: (id: string) => void, inspect: Inspect): View {
  const svg = svgNode(host, "svg", { role: "group", "aria-label": "Mặt bằng hầm và ID từng bó" });
  const { length_mm: length, width_mm: width } = hold;
  svgNode(svg, "rect", { width: length, height: width, fill: "#f5faf5", stroke: "#517b66", "stroke-width": 2, "vector-effect": "non-scaling-stroke" });
  const drawOrder = [...boxes].sort((a, b) => a.z - b.z);
  const objects = drawOrder.map((box) => {
    const id = box.unit.id;
    const group = svgNode(svg, "g", { role: "button", tabindex: 0, "aria-label": `Chọn ${id}`, "aria-describedby": "cargo-unit-card", "data-unit": id });
    const warning = warningColorFor(box.unit, flagged);
    const rect = svgNode(group, "rect", { x: box.x, y: box.y, width: box.width, height: box.depth, stroke: warning ?? "#fff", "stroke-width": warning ? 2 : 1, "vector-effect": "non-scaling-stroke" });
    if (warning) rect.dataset.warning = warning;
    group.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") inspect(id); });
    group.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse" && !group.matches(":focus-visible")) inspect(null); });
    group.addEventListener("focus", () => inspect(id));
    group.addEventListener("blur", () => inspect(null));
    group.addEventListener("click", () => { select(id); inspect(id); });
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(id);
        inspect(id);
      }
    });
    return { group, rect, box, warning };
  });
  const outline = svgNode(svg, "rect", { fill: "none", stroke: selectedColor, "stroke-width": 3, "vector-effect": "non-scaling-stroke", "pointer-events": "none" });
  return {
    kind: "svg",
    frame(kind, current) {
      const left = current.length ? Math.min(...current.map((box) => box.x)) : 0;
      const top = current.length ? Math.min(...current.map((box) => box.y)) : 0;
      const right = current.length ? Math.max(...current.map((box) => box.x + box.width)) : length;
      const bottom = current.length ? Math.max(...current.map((box) => box.y + box.depth)) : width;
      const margin = Math.max(200, Math.min(right - left, bottom - top) * 0.06);
      svg.setAttribute("viewBox", `${left - margin} ${top - margin} ${right - left + 2 * margin} ${bottom - top + 2 * margin}`);
      svg.dataset.cameraView = kind;
    },
    draw(current, selected, relations, palette) {
      const tops = new Set(columnTops(current.map((box) => box.placement)).map((p) => p.unit_id));
      let selectedBox: Box | undefined;
      for (const { group, rect, box, warning } of objects) {
        const id = box.unit.id;
        const visible = tops.has(id);
        const highlight = visible ? highlightFor(id, selected, relations) : null;
        group.style.display = visible ? "" : "none";
        group.setAttribute("aria-pressed", String(highlight === "selected"));
        if (highlight) group.dataset.relation = highlight;
        else delete group.dataset.relation;
        rect.setAttribute("fill", highlight ? inspectionColors[highlight] : warning ?? palette.color(id));
        if (highlight === "selected" && !warning) selectedBox = box;
      }
      outline.style.display = selectedBox ? "" : "none";
      if (selectedBox) {
        outline.setAttribute("x", String(selectedBox.x));
        outline.setAttribute("y", String(selectedBox.y));
        outline.setAttribute("width", String(selectedBox.width));
        outline.setAttribute("height", String(selectedBox.depth));
      }
    },
    destroy() { svg.remove(); },
  };
}

function webglView(host: HTMLElement, hold: Report["hold"], boxes: Box[], flagged: Set<string>, select: (id: string) => void, inspect: Inspect, onLost: () => void): View {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!context) throw new Error(unavailable);
  const renderer = new WebGLRenderer({ canvas, context, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  canvas.setAttribute("aria-label", "Khối bao hàng trong hầm ở chế độ 3D");
  canvas.setAttribute("role", "img");
  host.append(canvas);

  const scene = new Scene();
  scene.background = new Color(0xe7eee9);
  scene.add(new AmbientLight(0xffffff, 1.8));
  const sun = new DirectionalLight(0xffffff, 2.1);
  sun.position.set(5, 9, 7);
  scene.add(sun);

  const length = hold.length_mm / 1000;
  const width = hold.width_mm / 1000;
  const height = hold.height_mm / 1000;
  const holdGeometry = new BoxGeometry(length, height, width);
  const holdEdges = new EdgesGeometry(holdGeometry);
  holdGeometry.dispose();
  const holdMaterial = new LineBasicMaterial({ color: 0x517b66 });
  const frame = new LineSegments(holdEdges, holdMaterial);
  frame.position.set(length / 2, height / 2, width / 2);
  scene.add(frame);

  const geometry = new BoxGeometry(1, 1, 1);
  const material = new MeshLambertMaterial();
  const cargo = new InstancedMesh(geometry, material, boxes.length);
  cargo.frustumCulled = false;
  scene.add(cargo);
  const selectionGeometry = new EdgesGeometry(geometry);
  const selectionMaterial = new LineBasicMaterial({ color: selectedColor });
  const selectionEdges = new LineSegments(selectionGeometry, selectionMaterial);
  selectionEdges.visible = false;
  scene.add(selectionEdges);
  const color = new Color();
  const holdBounds = new Box3(new Vector3(0, 0, 0), new Vector3(length, height, width));
  const boundsFor = (box: Box) => new Box3(
    new Vector3(box.x, box.z, box.y).multiplyScalar(0.001),
    new Vector3(box.x + box.width, box.z + box.height, box.y + box.depth).multiplyScalar(0.001),
  );
  const matrices = new Map<Box, Matrix4>();
  const cargoBounds = new Map<Box, Box3>();
  boxes.forEach((box, index) => {
    const bounds = boundsFor(box);
    cargoBounds.set(box, bounds);
    const centre = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const matrix = new Matrix4().makeScale(size.x, size.y, size.z).setPosition(centre);
    matrices.set(box, matrix);
    cargo.setMatrixAt(index, matrix);
  });
  // Build picking bounds once for every placement before compacting visible instances.
  cargo.computeBoundingSphere();
  cargo.count = 0;

  const camera = new PerspectiveCamera(44, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  const render = () => {
    canvas.dataset.cameraPosition = JSON.stringify(camera.position.toArray());
    canvas.dataset.cameraTarget = JSON.stringify(controls.target.toArray());
    renderer.render(scene, camera);
  };
  const boundsForBoxes = (current: Box[]) => {
    const bounds = current.length ? new Box3() : holdBounds;
    for (const box of current) bounds.union(cargoBounds.get(box)!);
    return bounds;
  };
  const reportBounds = boundsForBoxes(boxes);
  const frameView = (kind: Frame, current: Box[]) => {
    const { center } = frameCargo(camera, boundsForBoxes(current), kind);
    canvas.dataset.cameraView = kind;
    controls.target.copy(center);
    controls.update();
    render();
  };
  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  controls.addEventListener("change", render);

  const diagnostics = new URLSearchParams(location.search).get("viewerDiagnostics") === "1";
  const ray = new Raycaster();
  const pointer = new Vector2();
  const pointerStart = new Vector2();
  let shown: Box[] = [];
  let hoverTimer: number | undefined;
  let hoverPoint: { x: number; y: number } | undefined;
  let hoverRaycasts = 0;
  let hoverRaycastMaxMs = 0;
  const hitUnit = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(cargo, false)[0]?.instanceId;
    return hit === undefined ? null : shown[hit]?.unit.id ?? null;
  };
  const cancelHover = () => {
    window.clearTimeout(hoverTimer);
    hoverTimer = undefined;
    hoverPoint = undefined;
  };
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || event.buttons !== 0) return;
    hoverPoint = { x: event.clientX, y: event.clientY };
    if (hoverTimer !== undefined) return;
    hoverTimer = window.setTimeout(() => {
      hoverTimer = undefined;
      if (!hoverPoint) return;
      const start = diagnostics ? performance.now() : 0;
      const id = hitUnit(hoverPoint.x, hoverPoint.y);
      if (diagnostics) {
        hoverRaycastMaxMs = Math.max(hoverRaycastMaxMs, performance.now() - start);
        canvas.dataset.hoverRaycasts = String(++hoverRaycasts);
        canvas.dataset.hoverRaycastMaxMs = String(hoverRaycastMaxMs);
      }
      inspect(id);
    }, hoverIntervalMs);
  });
  canvas.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") {
      cancelHover();
      inspect(null);
    }
  });
  canvas.addEventListener("pointerdown", (event) => {
    pointerStart.set(event.clientX, event.clientY);
    cancelHover();
    inspect(null);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (Math.hypot(pointerStart.x - event.clientX, pointerStart.y - event.clientY) > 5) return;
    const id = hitUnit(event.clientX, event.clientY);
    if (id !== null) {
      select(id);
      inspect(id);
    }
  });
  const contextLost = (event: Event) => { event.preventDefault(); onLost(); };
  canvas.addEventListener("webglcontextlost", contextLost);

  return {
    kind: "webgl",
    frame: frameView,
    capture(frames, focus, selected, relations, palette) {
      const originalSize = renderer.getSize(new Vector2());
      const originalRatio = renderer.getPixelRatio();
      const sheetCamera = new PerspectiveCamera(camera.fov, captureWidth / captureHeight);
      const instanceColor = cargo.instanceColor;
      const originalColors = instanceColor?.array.slice();
      const restoreColors = () => {
        if (!instanceColor || !originalColors) return;
        instanceColor.array.set(originalColors);
        instanceColor.needsUpdate = true;
      };
      try {
        renderer.setPixelRatio(1);
        renderer.setSize(captureWidth, captureHeight, false);
        for (const [index, { unit }] of shown.entries()) {
          if (highlightFor(unit.id, selected, relations) === "muted" && !warningColorFor(unit, flagged)) {
            cargo.setColorAt(index, color.set(palette.color(unit.id)));
          }
        }
        if (instanceColor) instanceColor.needsUpdate = true;
        return frames.map((kind) => {
          if (kind === "focus") restoreColors();
          frameCargo(sheetCamera, kind === "focus" && focus ? cargoBounds.get(focus)! : reportBounds, kind);
          const panel = document.createElement("canvas");
          panel.width = captureWidth;
          panel.height = captureHeight;
          const ink = panel.getContext("2d");
          if (!ink) throw new Error("Không tạo được khung ảnh 3D.");
          renderer.render(scene, sheetCamera);
          ink.drawImage(canvas, 0, 0);
          return panel;
        });
      } finally {
        restoreColors();
        renderer.setSize(originalSize.x, originalSize.y, false);
        renderer.setPixelRatio(originalRatio);
        render();
      }
    },
    draw(current, selected, relations, palette) {
      shown = current;
      const unitColors = diagnostics ? new Map<string, string>() : null;
      let selectedBox: Box | undefined;
      for (const [index, box] of current.entries()) {
        cargo.setMatrixAt(index, matrices.get(box)!);
        const highlight = highlightFor(box.unit.id, selected, relations);
        if (highlight === "selected") selectedBox = box;
        const warning = warningColorFor(box.unit, flagged);
        // The fill carries warnings, while the selected box has its own edge marker.
        const fill = warning ?? (highlight ? inspectionColors[highlight] : palette.color(box.unit.id));
        cargo.setColorAt(index, color.set(fill));
        if (unitColors) {
          cargo.getColorAt(index, color);
          unitColors.set(box.unit.id, "#" + color.getHexString());
        }
      }
      cargo.instanceMatrix.needsUpdate = true;
      if (cargo.instanceColor) cargo.instanceColor.needsUpdate = true;
      cargo.count = current.length;
      if (unitColors) canvas.dataset.unitColors = JSON.stringify(Object.fromEntries(unitColors));
      selectionEdges.visible = selectedBox !== undefined;
      if (selectedBox) {
        const bounds = cargoBounds.get(selectedBox)!;
        bounds.getCenter(selectionEdges.position);
        bounds.getSize(selectionEdges.scale).multiplyScalar(1.004);
        selectionEdges.name = selectedBox.unit.id;
        canvas.dataset.selectedUnit = selectedBox.unit.id;
      } else {
        delete canvas.dataset.selectedUnit;
      }
      if (diagnostics && selectionEdges.visible) {
        canvas.dataset.selectedOutline = JSON.stringify({
          id: selectionEdges.name,
          color: "#" + selectionEdges.material.color.getHexString(),
        });
      } else {
        delete canvas.dataset.selectedOutline;
      }
      render();
    },
    destroy() {
      cancelHover();
      canvas.removeEventListener("webglcontextlost", contextLost);
      controls.dispose();
      observer.disconnect();
      cargo.dispose();
      geometry.dispose();
      material.dispose();
      selectionGeometry.dispose();
      selectionMaterial.dispose();
      holdEdges.dispose();
      holdMaterial.dispose();
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

function reportDetails(main: HTMLElement, report: Report, locate: (id: string) => void): void {
  const notes = card(main, "Cảnh báo và giới hạn");
  const notices = add(notes, "ul");
  notices.id = "cargo-notices";
  for (const notice of report.notices) add(notices, "li", notice.message).dataset.code = notice.code;
  const { issues } = report;
  add(notes, "p", `Kết quả kiểm: ${issues.status} · ${issues.total_issues} lỗi · Chưa đủ điều kiện vận hành.`);
  if (issues.issues_truncated) add(notes, "p", `Hiển thị ${issues.items.length} trong tổng ${issues.total_issues} lỗi.`);
  const issueList = add(notes, "ul");
  issueList.id = "cargo-issues";
  const unitsById = new Map(report.units.map((unit) => [unit.id, unit]));
  for (const issue of issues.items) {
    const row = add(issueList, "li");
    row.dataset.code = issue.code;
    add(row, "strong", issue.code);
    add(row, "span", ` ${issue.message}`);
    const actions = add(row, "div");
    actions.className = "cargo-actions";
    for (const id of new Set(issue.unit_ids)) {
      const unit = unitsById.get(id);
      if (unit) button(actions, `${unit.placement ? "Định vị" : "Chọn"} ${id}`, () => locate(id));
    }
  }
  add(notes, "h3", "Chưa kiểm");
  const unchecked = add(notes, "ul");
  for (const limit of issues.unchecked) add(unchecked, "li", limit);

  const { totals, limits, cargo, vessel } = report;
  const summary = card(main, "Tổng và giới hạn khối lượng");
  fields(summary, "cargo-totals", [
    countField("unit_count", "Tổng số bó", totals.unit_count),
    countField("placed_count", "Số bó đã xếp", totals.placed_count),
    countField("unplaced_count", "Số bó chưa xếp", totals.unplaced_count),
    countField("excluded_count", "Số bó loại trừ", totals.excluded_count),
    massField("manifest_mass_g", "Khối lượng danh sách", totals.manifest_mass_g),
    massField("placed_mass_g", "Khối lượng đã xếp", totals.placed_mass_g),
    massField("remaining_capacity_g", "Sức chở còn lại", totals.remaining_capacity_g),
    ["manifest_envelope_volume_mm3", "Thể tích khối bao danh sách", `${totals.manifest_envelope_volume_mm3_text} mm³`, totals.manifest_envelope_volume_mm3_text],
    ["placed_envelope_volume_mm3", "Thể tích khối bao đã xếp", `${totals.placed_envelope_volume_mm3_text} mm³`, totals.placed_envelope_volume_mm3_text],
  ]);
  if (report.stacking === "COLUMNS_V1") fields(summary, "cargo-stacking", [
    ["stacking", "Cách xếp", "Nhiều tầng theo cột (thử nghiệm)"],
    countField("layer_count", "Tổng số tầng", totals.layer_count ?? 0),
    countField("column_count", "Số cột", totals.column_count ?? 0),
  ]);
  fields(summary, "cargo-limits", [
    massField("certificate_cargo_limit_g", "Giới hạn theo chứng nhận", limits.certificate_cargo_limit_g),
    massField("voyage_cargo_limit_g", "Giới hạn chuyến đi", limits.voyage_cargo_limit_g),
    massField("cargo_onboard_g", "Hàng đang trên tàu", limits.cargo_onboard_g),
    massField("available_capacity_g", "Mức cho phép xếp thêm", limits.available_capacity_g),
  ]);

  const provenance = card(main, "Nguồn dữ liệu");
  const { recheck } = cargo;
  fields(provenance, "cargo-provenance", [
    ["plan_source", "Nguồn phương án", cargo.plan_source],
    ["cargo_source", "Nguồn hàng", cargo.cargo_source ?? "—"],
    ["dataset_id", "Bộ dữ liệu hàng", cargo.dataset_id ?? "—"],
    ["content_sha256", "SHA-256 nội dung", cargo.content_sha256 ?? "—"],
    ["recheck", "Kiểm lại", `${recheckStatus[recheck.status]} · thêm ${recheck.added}, bỏ ${recheck.removed}, đổi ${recheck.changed} bó · ${recheck.placed_affected} bó đã đặt bị ảnh hưởng`],
    ["latest_revision_id", "Revision mới nhất tại thời điểm xuất", recheck.latest_revision_id ?? "—"],
  ]);
  if (vessel) fields(provenance, "cargo-vessel", [
    ["vessel", "Tàu", `${vessel.name} · ${vessel.vessel_id}`],
    ["case_id", "Trường hợp tải", vessel.case_id],
    ["profile_version", "Phiên bản hồ sơ", String(vessel.profile_version ?? "—")],
    ["profile_sha256", "SHA-256 hồ sơ", vessel.profile_sha256 ?? "—"],
    ["field_status", "Trạng thái hồ sơ", `Kích thước ${holdStatus[vessel.field_status.dimensions_m]} · hầm ${holdStatus[vessel.field_status.hold]} · trường hợp tải ${holdStatus[vessel.field_status.cases]}`],
  ]);

  const details = add(main, "details");
  details.className = "cargo-card";
  add(details, "summary", `Danh sách hàng · ${countFormat.format(totals.unit_count)} bó`);
  const wrap = add(details, "div");
  wrap.className = "cargo-table";
  const table = add(wrap, "table");
  table.id = "cargo-units";
  const head = add(add(table, "thead"), "tr");
  for (const label of ["ID", "Tên bó", "Kích thước (cm) · Khối lượng", "Vị trí / Lý do", "Cảnh báo nguồn và cách xếp"]) add(head, "th", label).scope = "col";
  const body = add(table, "tbody");
  const reasons = new Map(report.unplaced.map((unit) => [unit.id, unit.reason]));
  for (const unit of report.units) {
    const row = add(body, "tr");
    row.dataset.unit = unit.id;
    const idCell = add(row, "th");
    idCell.scope = "row";
    const select = button(idCell, unit.id, () => locate(unit.id));
    select.setAttribute("aria-label", `Chọn bó ${unit.id}`);
    add(row, "td", unit.name);
    add(row, "td", `${unit.dimensions_um.map((um) => decimalFormat.format(um / 10000)).join(" × ")} · ${kilograms(unit.mass_g)}`);
    const p = unit.placement;
    const position = p ? `${p.x_mm}, ${p.y_mm}, ${p.z_mm} mm · ${p.yaw_deg}° · tầng ${p.layer + 1}`
      + (p.supported_by?.length ? ` · đỡ bởi ${p.supported_by.join(", ")}` : "") : reasons.get(unit.id) ?? unitStatus[unit.status];
    add(row, "td", position);
    const warnings: string[] = [];
    if (unit.dimension_warning) warnings.push("Kích thước cần xác minh");
    if (unit.packing?.status === "ENVELOPE_ONLY") warnings.push(`Chỉ khối bao${unit.packing.reason_codes.length ? ` · ${unit.packing.reason_codes.join(", ")}` : ""}`);
    add(row, "td", warnings.join(" · ") || "—");
  }
}

function saveSvgSheet(meta: Parameters<typeof createReportSheet>[0], panels: SVGSVGElement[], labels: string[], filename: string): void {
  const width = 1600;
  const legendTop = 1010;
  const legendRows = Math.ceil(meta.legend.length / 3);
  const height = legendTop + legendRows * 36 + 82;
  const svg = svgNode(document.createDocumentFragment(), "svg", { width, height, viewBox: `0 0 ${width} ${height}` });
  svgNode(svg, "rect", { width, height, fill: "#f4f6f2" });
  const line = (text: string, x: number, y: number, size: number, maxWidth = 1512) => {
    const node = svgNode(svg, "text", { x, y, "font-size": size, "font-family": "system-ui,sans-serif", fill: "#203b32" });
    if (text.length * size * 0.62 > maxWidth) {
      node.setAttribute("textLength", String(maxWidth));
      node.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    node.textContent = text;
  };
  const localTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });
  line(meta.name, 44, 57, 38);
  line(`Mã ảnh chụp: ${meta.snapshotId} · ${localTime.format(new Date())} (+07)`, 44, 94, 22);
  line(sheetContextLine(meta), 44, 127, 22);
  panels.forEach((panel, index) => {
    const x = 44 + index % 2 * 766;
    const y = 160 + Math.floor(index / 2) * 416;
    svgNode(svg, "rect", { x, y, width: 746, height: 396, fill: "#fff", stroke: "#bdcbc4" });
    line(labels[index], x + 15, y + 34, 23, 716);
    panel.setAttribute("x", String(x + 6));
    panel.setAttribute("y", String(y + 45));
    panel.setAttribute("width", "734");
    panel.setAttribute("height", "344");
    svg.appendChild(panel);
  });
  line(`Chú giải · ${modeLabels[meta.mode]}`, 44, legendTop, 22);
  meta.legend.forEach(({ color, label }, index) => {
    const x = 44 + index % 3 * 504;
    const y = legendTop + 36 + Math.floor(index / 3) * 36;
    svgNode(svg, "rect", { x, y: y - 17, width: 19, height: 19, fill: color, stroke: "#617167" });
    line(label, x + 28, y, 22, 464);
  });
  line(sheetDisclaimer, 44, height - 28, 21);
  const source = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
  const anchor = add(document.body, "a");
  anchor.href = url;
  anchor.download = filename;
  try { anchor.click(); } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

function mount(main: HTMLElement, { report, sequence }: OfflineData): void {
  add(document.head, "style", css);
  document.title = `${report.header.plan_name} · SCST`;
  const header = add(main, "header");
  header.className = "cargo-card";
  add(header, "p", "SCST · Báo cáo phương án lưu").className = "cargo-label";
  add(header, "h1", report.header.plan_name).id = "cargo-title";
  const { hold } = report;
  add(header, "p", `Hầm ${holdStatus[hold.status]} · ${hold.name} · ${[hold.length_mm, hold.width_mm, hold.height_mm].map(metres).join(" × ")} m`);
  fields(header, "cargo-metadata", [
    ["snapshot_id", "Mã ảnh chụp", report.header.snapshot_id],
    ["revision_id", "Revision hàng", report.cargo.revision_id ?? "Không áp dụng"],
    ["saved_utc", "Thời điểm lưu (UTC)", report.header.saved_utc],
    ["generated_utc", "Thời điểm tạo báo cáo (UTC)", report.header.generated_utc],
    ["contract_version", "Phiên bản hợp đồng", `${report.header.contract_version} · ${report.header.schema_version} · ${report.schema_version}`],
    ["plan_sha256", "SHA-256 phương án", report.header.plan_sha256],
    ["report_sha256", "SHA-256 báo cáo", report.report_sha256],
  ]);

  const panel = card(main, "Trình tự minh họa suy từ phương án");
  add(panel, "p", `Dựa trên vị trí cuối và quan hệ đỡ. ${sheetDisclaimer}`);
  const issuesByUnit = new Map<string, string[]>();
  for (const issue of report.issues.items) {
    for (const id of new Set(issue.unit_ids)) {
      const warnings = issuesByUnit.get(id) ?? [];
      warnings.push(`${issue.code} · ${issue.message}`);
      issuesByUnit.set(id, warnings);
    }
  }
  const flagged = new Set(issuesByUnit.keys());
  const units = new Map(report.units.map((unit) => [unit.id, unit]));
  const placedBoxes = report.units.flatMap(bundleBox);
  const placedUnits = placedBoxes.map((box) => box.unit);
  const byId = new Map(placedBoxes.map((box) => [box.unit.id, box]));
  const orderValid = sequence.order.length === placedBoxes.length && new Set(sequence.order).size === byId.size
    && placedBoxes.length === byId.size
    && sequence.order.every((id) => byId.has(id));
  const problem = sequence.problem ?? (!orderValid ? "Dữ liệu các bước không khớp các bó đã xếp." : null);
  const boxes = problem ? [...byId.values()] : sequence.order.map((id) => byId.get(id)!);
  const placements = placedBoxes.map((box) => box.placement);
  const layers = layerOptions(placements);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let motionOverride: boolean | null = null;
  let step: number | null = null;
  let maxLayer: number | null = null;
  let selected: string | null = null;
  let lastSelected: string | null = null;
  let relations = supportRelations(placements, null);
  let current = boxes;
  let playing = false;
  let speed = 1;
  let timer: number | undefined;
  let view: View | undefined;
  let ready = false;
  let colorMode: ColorMode = "kind";
  let palette = createPalette(colorMode, placedUnits, sequence.order, kindColors);
  let inspected: string | null = null;

  const viewActions = add(panel, "div");
  viewActions.className = "cargo-actions";
  const three = button(viewActions, "3D", () => useRenderer("webgl"));
  const plane = button(viewActions, "Mặt bằng", () => useRenderer("svg"));
  const cameraButton = (kind: Frame, name: string) => {
    const control = button(viewActions, name, () => view?.frame(kind, current));
    control.dataset.view = kind;
    return control;
  };
  cameraButton("top", "Nhìn trên");
  const side = cameraButton("side", "Nhìn mạn");
  const end = cameraButton("end", "Nhìn đầu hầm");
  cameraButton("fit", "Vừa khung");
  const clearSelection = button(viewActions, "Bỏ chọn", () => pick(null));
  if (layers.length > 1) {
    const label = add(viewActions, "label", "Lọc tầng");
    const layerPicker = add(label, "select");
    layerPicker.id = "cargo-layer";
    add(layerPicker, "option", "Tất cả").value = "";
    for (const layer of layers) add(layerPicker, "option", layerLabel(layer)).value = String(layer);
    layerPicker.addEventListener("change", () => {
      maxLayer = layerPicker.value === "" ? null : Number(layerPicker.value);
      draw();
    });
  }
  const colorLabel = add(viewActions, "label", "Tô theo");
  const colorPicker = add(colorLabel, "select");
  colorPicker.id = "cargo-color-mode";
  for (const mode of Object.keys(modeLabels) as ColorMode[]) {
    const option = add(colorPicker, "option", modeLabels[mode]);
    option.value = mode;
    if (mode === "sequence" && problem) option.disabled = true;
  }
  if (problem) colorPicker.setAttribute("aria-describedby", "cargo-sequence-problem");
  colorPicker.addEventListener("change", () => {
    colorMode = colorPicker.value as ColorMode;
    palette = createPalette(colorMode, placedUnits, sequence.order, kindColors);
    drawColorLegend();
    view?.draw(current, selected, relations, palette);
  });
  const download = button(viewActions, "Tải ảnh PNG", () => { void downloadMontage(); });
  download.id = "cargo-download-png";
  const imageStatus = add(panel, "p");
  imageStatus.id = "cargo-image-status";
  imageStatus.setAttribute("role", "status");
  const rendererStatus = add(panel, "p");
  rendererStatus.id = "cargo-renderer-status";
  rendererStatus.setAttribute("role", "status");
  const atStep = add(panel, "p");
  atStep.id = "cargo-step";
  atStep.setAttribute("aria-live", "polite");
  const visibleCount = add(panel, "p");
  visibleCount.id = "cargo-visible-count";
  const sequenceProblem = problem ? add(panel, "p") : null;
  if (sequenceProblem) sequenceProblem.id = "cargo-sequence-problem";
  const actions = add(panel, "div");
  actions.className = "cargo-actions";
  actions.hidden = !!problem || boxes.length === 0;
  if (actions.hidden) actions.style.display = "none";
  const play = button(actions, "Phát", () => {
    if (playing) stop();
    else {
      playing = true;
      if (step === null || step === boxes.length) step = 0;
      schedule();
    }
    draw();
  });
  play.id = "cargo-play";
  const first = button(actions, "Về đầu", () => seek(0));
  const previous = button(actions, "Bước trước", () => seek((step ?? 0) - 1));
  const next = button(actions, "Bước sau", () => seek((step ?? 0) + 1));
  const all = button(actions, "Xem toàn bộ phương án", () => seek(null));
  const speedLabel = add(actions, "label", "Tốc độ phát");
  const speedPicker = add(speedLabel, "select");
  for (const rate of [0.5, 1, 2]) add(speedPicker, "option", `${rate}×`).value = String(rate);
  speedPicker.value = "1";
  speedPicker.addEventListener("change", () => { speed = Number(speedPicker.value); if (playing) schedule(); });
  const motionLabel = add(actions, "label");
  const motionPicker = add(motionLabel, "input");
  motionPicker.type = "checkbox";
  motionLabel.append("Giảm chuyển động");
  motionPicker.addEventListener("change", () => {
    motionOverride = motionPicker.checked;
    if (motionOverride) stop();
    draw();
  });
  motion.addEventListener("change", () => {
    if (motionOverride ?? motion.matches) stop();
    draw();
  });

  const scene = add(panel, "div");
  scene.id = "cargo-scene";
  const rendererHost = add(scene, "div");
  rendererHost.className = "cargo-renderer-host";
  const unitCard = add(scene, "aside");
  unitCard.id = "cargo-unit-card";
  unitCard.setAttribute("role", "tooltip");
  unitCard.hidden = true;
  const legend = add(panel, "div");
  legend.className = "cargo-label cargo-legend";
  add(legend, "span", "Hình khối bao");
  const colorLegend = add(legend, "div");
  colorLegend.id = "cargo-color-legend";
  const selectionLegend = {
    selected: { label: "Bó đang chọn", color: selectedColor },
    supports: { label: "Bó đỡ trực tiếp", color: relationColors.supports },
    above: { label: "Bó phía trên cần nhấc trước", color: relationColors.above },
    muted: { label: "Bó khác khi có lựa chọn", color: mutedColor },
  };
  const warningLegend = [
    ["Lỗi Cargo", warningColors.issue],
    ["Cảnh báo chỉ khối bao", warningColors.envelope],
  ].map(([label, color]) => ({ label, color }));
  function addLegendEntry(parent: Node, { label, color }: Palette["legend"][number]): void {
    const entry = add(parent, "span");
    const swatch = add(entry, "i");
    swatch.className = "cargo-swatch";
    swatch.style.backgroundColor = color;
    swatch.setAttribute("aria-hidden", "true");
    add(entry, "b", label).style.fontWeight = "inherit";
  }
  function drawColorLegend(): void {
    colorLegend.replaceChildren();
    for (const entry of palette.legend) addLegendEntry(colorLegend, entry);
  }
  drawColorLegend();
  for (const entry of [...Object.values(selectionLegend), ...warningLegend]) addLegendEntry(legend, entry);
  const selection = add(panel, "p");
  selection.id = "cargo-selection";
  selection.setAttribute("aria-live", "polite");
  const relationStatus = add(panel, "p");
  relationStatus.id = "cargo-relations-status";
  relationStatus.setAttribute("aria-live", "polite");
  const supports = add(panel, "p");
  supports.id = "cargo-supports";
  const above = add(panel, "p");
  above.id = "cargo-above";

  function inspect(id: string | null): void {
    if (id === inspected) return;
    inspected = id;
    const unit = id === null ? undefined : units.get(id);
    unitCard.hidden = !unit;
    if (!unit) {
      unitCard.replaceChildren();
      delete unitCard.dataset.inspectedUnit;
      return;
    }
    unitCard.dataset.inspectedUnit = unit.id;
    const warnings = [
      ...(issuesByUnit.get(unit.id) ?? []),
      ...packingWarningText(unit.packing?.status === "ENVELOPE_ONLY", unit.packing?.reason_codes ?? [], Boolean(unit.dimension_warning)),
    ];
    renderCard(unitCard, cardRows(unit, unit.dimensions_um.map((um) => um / 1000), unit.placement, warnings));
  }

  async function downloadMontage(): Promise<void> {
    if (!view || download.disabled) return;
    const capturedView = view;
    const focus = selected === null ? undefined : byId.get(selected);
    const visibleFocus = focus && current.includes(focus) ? focus : undefined;
    const reportHighlights = new Set(current
      .filter(({ unit }) => capturedView.kind === "svg" || unit.id === selected || !warningColorFor(unit, flagged))
      .map(({ unit }) => highlightFor(unit.id, selected, relations)));
    const reportSelection = (["selected", "supports", "above", "muted"] as const)
      .filter((highlight) => reportHighlights.has(highlight) &&
        (highlight !== "muted" || (visibleFocus && capturedView.kind === "webgl")))
      .map((highlight) => selectionLegend[highlight]);
    const frames: Frame[] = ["top", "side", "end", visibleFocus ? "focus" : "fit"];
    const labels = panelLabels(visibleFocus?.unit.id ?? null);
    const metadata = {
      name: report.header.plan_name,
      snapshotId: report.header.snapshot_id,
      mode: colorMode,
      layer: maxLayer === null ? "Tất cả" : layerLabel(maxLayer),
      playback: step === null ? undefined : `Bước ${step}/${boxes.length}`,
      legend: [...palette.legend, ...reportSelection, ...warningLegend],
    };
    const filename = `cargo-${report.header.snapshot_id}`;
    let svgPanels: SVGSVGElement[] | undefined;
    download.disabled = true;
    imageStatus.textContent = "Đang tạo bộ ảnh…";
    try {
      let images: CanvasImageSource[];
      if (capturedView.capture) {
        images = capturedView.capture(frames, visibleFocus, selected, relations, palette);
      } else {
        const holdSize = [hold.length_mm, hold.width_mm, hold.height_mm];
        svgPanels = frames.map((frame) => {
          const shapes = current.map((box) => {
            const { id } = box.unit;
            const inspection = highlightFor(id, selected, relations);
            const highlight = frame !== "focus" && inspection === "muted" ? null : inspection;
            const warning = warningColorFor(box.unit, flagged);
            const fill = highlight ? inspectionColors[highlight] : warning ?? palette.color(id);
            const stroke = highlight === "selected" ? selectedColor : warning;
            return { ...box, id, fill, stroke, warningStroke: highlight === "selected" ? warning : undefined };
          });
          return projectSvg(holdSize, shapes, frame, visibleFocus?.unit.id ?? null, boxes);
        });
        images = await Promise.all(svgPanels.map(svgImage));
      }
      const sheet = createReportSheet(metadata, images.map((image, index) => ({ image, label: labels[index] })));
      await saveSheet(sheet, `${filename}.png`);
      imageStatus.textContent = "Đã tải bộ ảnh PNG.";
    } catch {
      imageStatus.textContent = "Không tạo được bộ ảnh PNG.";
      if (svgPanels) {
        try {
          saveSvgSheet(metadata, svgPanels, labels, `${filename}.svg`);
          imageStatus.textContent = "Không tạo được PNG từ mặt bằng trong trình duyệt này. Đã tải bộ ảnh SVG.";
        } catch {
          imageStatus.textContent = "Không xuất được bộ ảnh mặt bằng dưới dạng PNG hoặc SVG.";
        }
      }
    } finally {
      download.disabled = false;
    }
  }

  function stop(): void {
    window.clearTimeout(timer);
    playing = false;
  }

  function schedule(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (step === null || !playing) return;
      step++;
      if (step >= boxes.length) stop();
      else schedule();
      draw();
    }, 1000 / speed);
  }

  function seek(position: number | null): void {
    stop();
    step = position;
    draw();
  }

  function pick(id: string | null): void {
    stop();
    selected = id;
    inspect(null);
    draw();
  }

  function locate(id: string): void {
    selected = id;
    seek(null);
    const box = byId.get(id);
    if (box && current.includes(box)) {
      view?.frame("focus", [box]);
      inspect(id);
    } else {
      inspect(null);
    }
    scene.scrollIntoView({ block: "nearest" });
  }

  function draw(): void {
    const unit = selected !== null ? units.get(selected) : undefined;
    const prefix = step === null ? null : new Set(sequence.order.slice(0, step));
    const ids = visibleIds(placements, maxLayer, prefix);
    current = boxes.filter((box) => ids.has(box.unit.id));
    if (inspected !== null && !ids.has(inspected)) inspect(null);
    if (selected !== lastSelected) {
      lastSelected = selected;
      relations = supportRelations(placements, selected, report.issues.items, report.issues.issues_truncated);
    }
    const reducedMotion = motionOverride ?? motion.matches;
    motionPicker.checked = reducedMotion;
    speedPicker.disabled = reducedMotion;
    play.disabled = reducedMotion;
    play.textContent = playing ? "Tạm dừng" : "Phát";
    atStep.setAttribute("aria-live", playing ? "off" : "polite");
    atStep.textContent = step === null ? `Toàn bộ phương án · ${boxes.length} bó` : `Bước ${step}/${boxes.length}${step ? ` · ${boxes[step - 1].unit.id}` : ""}`;
    if (sequenceProblem) {
      sequenceProblem.textContent = `Không thể tô theo thứ tự xếp. ${problem} ${maxLayer === null ? "Đang hiển thị toàn bộ phương án." : "Đang hiển thị phương án theo bộ lọc tầng."}`;
    }
    first.disabled = step === 0;
    previous.disabled = step === null || step === 0;
    next.disabled = step === boxes.length;
    all.disabled = step === null;
    clearSelection.disabled = selected === null;
    selection.textContent = unit ? `${unit.id} · ${unit.name} · ${unitStatus[unit.status]}` : "";
    const placedSelected = selected !== null && byId.has(selected);
    relationStatus.hidden = !unit || relations.known;
    relationStatus.textContent = relationStatus.hidden ? "" : "Quan hệ đỡ chưa xác định được.";
    supports.hidden = above.hidden = !placedSelected || !relations.known;
    supports.textContent = supports.hidden ? "" : `Bó đỡ trực tiếp · ${[...relations.supports].join(", ") || "Không có"}`;
    above.textContent = above.hidden ? "" : `Bó phía trên cần nhấc trước · ${[...relations.above].join(", ") || "Không có"}`;
    scene.dataset.visibleCount = String(current.length);
    visibleCount.textContent = `Đang hiện ${current.length}/${boxes.length} bó`;
    view?.draw(current, selected, relations, palette);
  }

  function useRenderer(kind: View["kind"], message?: string): void {
    inspect(null);
    view?.destroy();
    view = undefined;
    if (kind === "webgl") {
      try {
        view = webglView(rendererHost, hold, boxes, flagged, pick, inspect, () => useRenderer("svg", unavailable));
      } catch {
        rendererHost.replaceChildren();
        message = unavailable;
      }
    }
    view ??= svgView(rendererHost, hold, boxes, flagged, pick, inspect);
    side.disabled = end.disabled = view.kind === "svg";
    three.setAttribute("aria-pressed", String(view.kind === "webgl"));
    plane.setAttribute("aria-pressed", String(view.kind === "svg"));
    rendererStatus.textContent = message ?? (view.kind === "webgl" ? "Kéo để xoay · Cuộn hoặc chụm để thu phóng" : "Mặt bằng 2D · Chọn bó để xem ID");
    draw();
    view.frame("fit", current);
    if (ready) document.documentElement.dataset.renderer = view.kind;
  }

  reportDetails(main, report, locate);
  useRenderer("webgl");
  // The second callback runs after the first frame opportunity, with the report
  // and controls already mounted. Later renderer switches leave this mark intact.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!view) return;
    performance.mark("cargo-renderer-ready");
    document.documentElement.dataset.renderer = view.kind;
    ready = true;
  }));
}

const main = document.getElementById("cargo-viewer");
if (main) {
  try {
    const data = document.getElementById("cargo-data")?.textContent;
    if (!data) throw new Error("missing report");
    mount(main, JSON.parse(data) as OfflineData);
  } catch {
    main.replaceChildren();
    add(main, "p", "Không đọc được phương án trong tệp HTML này.").setAttribute("role", "alert");
  }
}
