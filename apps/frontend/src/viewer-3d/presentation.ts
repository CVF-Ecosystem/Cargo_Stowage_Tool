import { formatCm, tonnes } from "../features/model";

export type ColorMode = "kind" | "mass" | "sequence" | "group";
export const modeLabels: Record<ColorMode, string> = {
  kind: "Loại hàng", mass: "Khối lượng", sequence: "Thứ tự xếp", group: "Nhóm nguồn Excel",
};
export type LegendEntry = { color: string; label: string };
type Unit = {
  id: string; kind: string; mass_g: number;
  group_id?: string | null; source_ref?: { group_id: string } | null;
};
const groupColors = ["#147d68", "#8172ad", "#99b14e", "#537c99", "#a58252", "#658850", "#866782"];
const otherColor = "#858982";
const noSourceColor = "#e4e0d8";
const groupId = (unit: Unit) => unit.group_id ?? unit.source_ref?.group_id ?? null;
const kindLabel = (kind: string) => kind === "BAR_BUNDLE" ? "Bó thép thanh" : "Bó thép ống";

function scale(start: number, end: number, fraction: number) {
  const channel = (shift: number) => {
    const a = (start >> shift) & 255, b = (end >> shift) & 255;
    return Math.round(a + (b - a) * fraction).toString(16).padStart(2, "0");
  };
  return "#" + channel(16) + channel(8) + channel(0);
}

export function createPalette(
  mode: ColorMode, units: readonly Unit[], order: readonly string[],
  kindColors = { bar: "#3a887c", pipe: "#c69b56" },
): { color: (id: string) => string; legend: LegendEntry[] } {
  const colors = new Map<string, string>();
  const legend: LegendEntry[] = [];
  if (mode === "kind") {
    legend.push({ label: kindLabel("BAR_BUNDLE"), color: kindColors.bar }, { label: kindLabel("PIPE_BUNDLE"), color: kindColors.pipe });
    for (const u of units) colors.set(u.id, u.kind === "BAR_BUNDLE" ? kindColors.bar : kindColors.pipe);
  } else if (mode === "group") {
    const counts = new Map<string, number>();
    let missing = false;
    for (const u of units) {
      const id = groupId(u);
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
      else missing = true;
    }
    const ranked = [...counts].sort(([a, na], [b, nb]) => nb - na || (a < b ? -1 : a > b ? 1 : 0));
    const groups = new Map<string, string>();
    ranked.slice(0, 7).forEach(([id], i) => {
      groups.set(id, groupColors[i]);
      legend.push({ label: id, color: groupColors[i] });
    });
    if (ranked.length > 7) legend.push({ label: "Nhóm khác", color: otherColor });
    if (missing) legend.push({ label: "Không có nguồn Excel", color: noSourceColor });
    for (const u of units) {
      const id = groupId(u);
      colors.set(u.id, id ? (groups.get(id) ?? otherColor) : noSourceColor);
    }
  } else if (mode === "sequence") {
    order.forEach((id, i) => colors.set(id, scale(0xeee5fa, 0x593b79, i / Math.max(1, order.length - 1))));
    if (order.length) {
      legend.push({ label: "Bước 1", color: colors.get(order[0])! });
      if (order.length > 1) legend.push({ label: "Bước " + order.length, color: colors.get(order[order.length - 1])! });
    }
  } else if (units.length) {
    let low = Infinity, high = -Infinity;
    for (const u of units) { low = Math.min(low, u.mass_g); high = Math.max(high, u.mass_g); }
    const tint = (g: number) => scale(0xd6f4d2, 0x17613c, high === low ? 0.5 : (g - low) / (high - low));
    for (const u of units) colors.set(u.id, tint(u.mass_g));
    legend.push({ label: tonnes(low) + " tấn", color: tint(low) });
    if (low !== high) legend.push({ label: tonnes(high) + " tấn", color: tint(high) });
  }
  return { color: id => colors.get(id) ?? noSourceColor, legend };
}

export function cardRows(
  unit: Unit & { name: string }, dimensionsMm: readonly number[],
  placement: { layer?: number | null; supported_by?: readonly string[] | null } | null,
  warnings: readonly string[],
) {
  const rows = [
    { label: "Mã bó", value: unit.id }, { label: "Tên", value: unit.name },
    { label: "Loại hàng", value: kindLabel(unit.kind) }, { label: "Khối lượng", value: tonnes(unit.mass_g) + " tấn" },
    { label: "Dài × rộng × cao", value: dimensionsMm.map(formatCm).join(" × ") + " cm" },
    { label: "Tầng", value: placement?.layer == null ? "—" : String(placement.layer + 1) },
    { label: "Bó đỡ trực tiếp", value: placement?.supported_by?.join(", ") || (placement?.layer === 0 ? "Sàn" : "Chưa xác định được") },
  ];
  const group = groupId(unit);
  if (group) rows.push({ label: "Nhóm nguồn Excel", value: group });
  if (warnings.length) rows.push({ label: "Cảnh báo", value: warnings.join(" · ") });
  return rows;
}

export function renderCard(element: HTMLElement, rows: ReturnType<typeof cardRows>) {
  const list = document.createElement("dl");
  list.style.cssText = "display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 12px;margin:0;overflow-wrap:anywhere";
  for (const row of rows) {
    const key = document.createElement("dt"), value = document.createElement("dd");
    key.textContent = row.label;
    value.textContent = row.value;
    key.style.fontWeight = "600";
    value.style.margin = "0";
    list.append(key, value);
  }
  element.replaceChildren(list);
}
