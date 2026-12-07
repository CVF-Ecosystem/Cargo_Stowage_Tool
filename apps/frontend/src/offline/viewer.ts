import { isPlaced } from "./placed";
import {
  AmbientLight, Box3, BoxGeometry, Color, DirectionalLight, EdgesGeometry,
  InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, MeshLambertMaterial,
  PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { components } from "../api/generated/api";

type Report = components["schemas"]["PlanReport"];
type Unit = Report["units"][number];
type OfflineData = { report: Report; sequence: { order: string[]; problem: string | null } };
type Box = { unit: Unit; x: number; y: number; z: number; width: number; depth: number; height: number };
type View = {
  kind: "webgl" | "svg";
  draw: (count: number, selected: string | null) => void;
  fit: (box?: Box) => void;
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
.cargo-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 8px 0; }
.cargo-actions label { display: inline-flex; align-items: center; gap: 5px; }
#cargo-viewer button, #cargo-viewer select { border: 1px solid #aabeb1; border-radius: 5px; background: #f1f6f0; color: #173f32; font: inherit; padding: 4px 8px; min-height: 33px; }
#cargo-viewer button { cursor: pointer; }
#cargo-viewer button:disabled { cursor: default; opacity: .53; }
#cargo-viewer button[aria-pressed=true], #cargo-play { background: #285b4a; color: #fff; }
#cargo-viewer :focus-visible { outline: 2px solid #0077ad; outline-offset: 2px; }
#cargo-scene { height: clamp(250px, 48vw, 520px); margin-top: 8px; background: #e7eee9; border: 1px solid #c6d6cc; border-radius: 6px; overflow: hidden; }
#cargo-scene canvas, #cargo-scene svg { width: 100%; height: 100%; display: block; }
#cargo-scene canvas { touch-action: none; }
#cargo-scene g[role=button] { cursor: pointer; }
#cargo-scene g[role=button]:focus-visible rect { stroke: #0077ad; stroke-width: 3px; vector-effect: non-scaling-stroke; }
#cargo-renderer-status, #cargo-step { font-weight: 650; }
#cargo-sequence-problem { color: #8c361f; }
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
const selectColor = 0x2378ad;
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
  return [{ unit, x: p.x_mm, y: p.y_mm, z: p.z_mm, width, depth, height }];
}

function colorFor(unit: Unit, flagged: Set<string>): number {
  if (flagged.has(unit.id)) return 0xb9503e;
  if (unit.packing?.status === "ENVELOPE_ONLY") return 0xb27a22;
  return unit.kind === "BAR_BUNDLE" ? 0x3e8471 : 0x927f59;
}

function svgView(host: HTMLElement, hold: Report["hold"], boxes: Box[], flagged: Set<string>, select: (id: string) => void): View {
  const svg = svgNode(host, "svg", { role: "group", "aria-label": "Mặt bằng hầm và ID từng bó" });
  const { length_mm: length, width_mm: width } = hold;
  const margin = Math.max(200, Math.min(length, width) * 0.06);
  svgNode(svg, "rect", { width: length, height: width, fill: "#f5faf5", stroke: "#517b66", "stroke-width": 2, "vector-effect": "non-scaling-stroke" });
  const drawOrder = boxes.map((box, index) => ({ box, index })).sort((a, b) => a.box.z - b.box.z);
  const objects = drawOrder.map(({ box, index }) => {
    const id = box.unit.id;
    const group = svgNode(svg, "g", { role: "button", tabindex: 0, "aria-label": `Chọn ${id}`, "data-unit": id });
    svgNode(group, "rect", { x: box.x, y: box.y, width: box.width, height: box.depth, fill: `#${colorFor(box.unit, flagged).toString(16)}`, stroke: "#fff", "vector-effect": "non-scaling-stroke" });
    svgNode(group, "title").textContent = `${id} · ${box.unit.name}`;
    group.addEventListener("click", () => select(id));
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(id);
      }
    });
    return { group, box, index };
  });
  const outline = svgNode(svg, "rect", { fill: "none", stroke: "#2378ad", "stroke-width": 3, "vector-effect": "non-scaling-stroke", "pointer-events": "none" });
  const fit = (box?: Box) => {
    const left = Math.min(0, box?.x ?? 0) - margin;
    const top = Math.min(0, box?.y ?? 0) - margin;
    const right = Math.max(length, box ? box.x + box.width : length) + margin;
    const bottom = Math.max(width, box ? box.y + box.depth : width) + margin;
    svg.setAttribute("viewBox", `${left} ${top} ${right - left} ${bottom - top}`);
  };
  fit();
  return {
    kind: "svg", fit,
    draw(count, selected) {
      let selectedBox: Box | undefined;
      for (const { group, box, index } of objects) {
        const isSelected = box.unit.id === selected;
        group.style.display = index < count ? "" : "none";
        if (isSelected && index < count) selectedBox = box;
        group.setAttribute("aria-pressed", String(isSelected));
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

function webglView(host: HTMLElement, hold: Report["hold"], boxes: Box[], flagged: Set<string>, select: (id: string) => void, onLost: () => void): View {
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
  const color = new Color();
  const matrix = new Matrix4();
  const boxIndices = new Map<string, number>();
  const holdBounds = new Box3(new Vector3(0, 0, 0), new Vector3(length, height, width));
  const allBounds = holdBounds.clone();
  const boundsFor = (box: Box) => new Box3(
    new Vector3(box.x, box.z, box.y).multiplyScalar(0.001),
    new Vector3(box.x + box.width, box.z + box.height, box.y + box.depth).multiplyScalar(0.001),
  );
  boxes.forEach((box, index) => {
    const bounds = boundsFor(box);
    allBounds.union(bounds);
    const centre = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    matrix.makeScale(size.x, size.y, size.z).setPosition(centre);
    cargo.setMatrixAt(index, matrix);
    cargo.setColorAt(index, color.setHex(colorFor(box.unit, flagged)));
    boxIndices.set(box.unit.id, index);
  });
  cargo.instanceMatrix.needsUpdate = true;
  if (cargo.instanceColor) cargo.instanceColor.needsUpdate = true;
  // Keep picking bounds valid while playback changes the rendered instance count.
  cargo.computeBoundingSphere();

  const camera = new PerspectiveCamera(44, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  const render = () => renderer.render(scene, camera);
  const fit = (box?: Box) => {
    const bounds = box ? boundsFor(box) : allBounds;
    const centre = bounds.getCenter(new Vector3());
    const radius = Math.max(0.1, bounds.getSize(new Vector3()).length() / 2);
    const vertical = Math.tan(camera.fov * Math.PI / 360);
    const distance = 1.15 * radius / (vertical * Math.min(1, camera.aspect));
    camera.position.copy(centre).addScaledVector(new Vector3(1, 0.85, 1.15).normalize(), distance);
    camera.near = Math.max(0.001, distance / 10000);
    camera.far = Math.max(100, distance + allBounds.getSize(new Vector3()).length() * 6);
    camera.updateProjectionMatrix();
    controls.target.copy(centre);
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
  fit();
  controls.addEventListener("change", render);

  const ray = new Raycaster();
  let pointerStart = new Vector2();
  canvas.addEventListener("pointerdown", (event) => { pointerStart = new Vector2(event.clientX, event.clientY); });
  canvas.addEventListener("pointerup", (event) => {
    if (pointerStart.distanceTo(new Vector2(event.clientX, event.clientY)) > 5) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2), camera);
    const hit = ray.intersectObject(cargo, false)[0]?.instanceId;
    if (hit !== undefined) select(boxes[hit].unit.id);
  });
  const contextLost = (event: Event) => { event.preventDefault(); onLost(); };
  canvas.addEventListener("webglcontextlost", contextLost);

  let previous: number | undefined;
  return {
    kind: "webgl", fit,
    draw(count, selected) {
      if (previous !== undefined) cargo.setColorAt(previous, color.setHex(colorFor(boxes[previous].unit, flagged)));
      previous = selected === null ? undefined : boxIndices.get(selected);
      if (previous !== undefined) cargo.setColorAt(previous, color.setHex(selectColor));
      if (cargo.instanceColor) cargo.instanceColor.needsUpdate = true;
      cargo.count = count;
      render();
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", contextLost);
      controls.dispose();
      observer.disconnect();
      cargo.dispose();
      geometry.dispose();
      material.dispose();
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
    row.append(` ${issue.message}`);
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
  add(panel, "p", "Dựa trên vị trí cuối và quan hệ đỡ. Chưa kiểm thao tác xếp dỡ thực tế, tải sàn, tải chồng, chằng buộc, ổn định và sức bền.");
  const flagged = new Set(report.issues.items.flatMap((issue) => issue.unit_ids));
  const units = new Map(report.units.map((unit) => [unit.id, unit]));
  const byId = new Map(report.units.flatMap(bundleBox).map((box) => [box.unit.id, box]));
  const orderValid = sequence.order.length === byId.size && new Set(sequence.order).size === byId.size
    && sequence.order.every((id) => byId.has(id));
  const problem = sequence.problem ?? (!orderValid ? "Dữ liệu các bước không khớp các bó đã xếp." : null);
  const boxes = problem ? [...byId.values()] : sequence.order.map((id) => byId.get(id)!);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let motionOverride: boolean | null = null;
  let step: number | null = null;
  let selected: string | null = null;
  let playing = false;
  let speed = 1;
  let timer: number | undefined;
  let view: View | undefined;
  let ready = false;

  const viewActions = add(panel, "div");
  viewActions.className = "cargo-actions";
  const three = button(viewActions, "3D", () => useRenderer("webgl"));
  const plane = button(viewActions, "Mặt bằng", () => useRenderer("svg"));
  button(viewActions, "Vừa khung", () => view?.fit());
  const rendererStatus = add(panel, "p");
  rendererStatus.id = "cargo-renderer-status";
  rendererStatus.setAttribute("role", "status");
  const atStep = add(panel, "p");
  atStep.id = "cargo-step";
  atStep.setAttribute("aria-live", "polite");
  if (problem) add(panel, "p", `${problem} Đang hiển thị toàn bộ phương án.`).id = "cargo-sequence-problem";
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
  const legend = add(panel, "p", "Hình khối bao · Đỏ: lỗi Cargo · Vàng: cảnh báo chỉ khối bao · Xanh dương: bó đang chọn");
  legend.className = "cargo-label";
  const selection = add(panel, "p");
  selection.id = "cargo-selection";
  selection.setAttribute("aria-live", "polite");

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

  function pick(id: string): void {
    stop();
    selected = id;
    draw();
  }

  function locate(id: string): void {
    selected = id;
    seek(null);
    const box = byId.get(id);
    if (box) view?.fit(box);
    scene.scrollIntoView({ block: "nearest" });
  }

  function draw(): void {
    const count = step ?? boxes.length;
    const unit = selected !== null ? units.get(selected) : undefined;
    const reducedMotion = motionOverride ?? motion.matches;
    motionPicker.checked = reducedMotion;
    speedPicker.disabled = reducedMotion;
    play.disabled = reducedMotion;
    play.textContent = playing ? "Tạm dừng" : "Phát";
    atStep.setAttribute("aria-live", playing ? "off" : "polite");
    atStep.textContent = step === null ? `Toàn bộ phương án · ${boxes.length} bó` : `Bước ${step}/${boxes.length}${step ? ` · ${boxes[step - 1].unit.id}` : ""}`;
    first.disabled = step === 0;
    previous.disabled = step === null || step === 0;
    next.disabled = step === boxes.length;
    all.disabled = step === null;
    selection.textContent = unit ? `${unit.id} · ${unit.name} · ${unitStatus[unit.status]}` : "";
    scene.dataset.visibleCount = String(count);
    view?.draw(count, selected);
  }

  function useRenderer(kind: View["kind"], message?: string): void {
    view?.destroy();
    view = undefined;
    if (kind === "webgl") {
      try {
        view = webglView(scene, hold, boxes, flagged, pick, () => useRenderer("svg", unavailable));
      } catch {
        scene.replaceChildren();
        message = unavailable;
      }
    }
    view ??= svgView(scene, hold, boxes, flagged, pick);
    if (selected !== null && byId.has(selected)) view.fit(byId.get(selected));
    three.setAttribute("aria-pressed", String(view.kind === "webgl"));
    plane.setAttribute("aria-pressed", String(view.kind === "svg"));
    rendererStatus.textContent = message ?? (view.kind === "webgl" ? "Kéo để xoay · Cuộn hoặc chụm để thu phóng" : "Mặt bằng 2D · Chọn bó để xem ID");
    draw();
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
