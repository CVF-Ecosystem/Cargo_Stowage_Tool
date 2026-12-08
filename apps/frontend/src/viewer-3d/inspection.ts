/** Coordinates and support IDs as stored, in millimetres. Both viewers use the full snapshot. */
export type InspectPlacement = {
  unit_id: string;
  x_mm: number;
  y_mm: number;
  z_mm: number;
  yaw_deg: number;
  layer: number;
  supported_by?: readonly string[] | null;
};

export const relationColors = { supports: "#0057d9", above: "#cf1680" } as const;
export const selectedColor = "#23212e";
export const mutedColor = "#b9c1c5";

export function layerLabel(layer: number): string {
  return layer === 0 ? "Tầng 1 (sàn)" : `Đến tầng ${layer + 1}`;
}

export function layerOptions(placements: readonly InspectPlacement[]): number[] {
  return [...new Set(placements.map(p => p.layer))].sort((a, b) => a - b);
}

export function visibleIds(
  placements: readonly InspectPlacement[],
  maxLayer: number | null,
  prefix?: ReadonlySet<string> | null,
): Set<string> {
  return new Set(placements
    .filter(p => (maxLayer === null || p.layer <= maxLayer) && (!prefix || prefix.has(p.unit_id)))
    .map(p => p.unit_id));
}

export function columnKey(p: InspectPlacement): string {
  return `${p.x_mm}|${p.y_mm}|${p.yaw_deg % 180}`;
}

export function columnTops<P extends InspectPlacement>(placements: readonly P[]): P[] {
  const columns = new Map<string, P>();
  for (const p of placements) {
    const column = columnKey(p);
    const top = columns.get(column);
    if (!top || p.z_mm > top.z_mm || (p.z_mm === top.z_mm && p.layer > top.layer))
      columns.set(column, p);
  }
  return [...columns.values()];
}

export function supportGraph(placements: readonly InspectPlacement[]) {
  const byId = new Map(placements.map(p => [p.unit_id, p]));
  if (byId.size !== placements.length) return { problem: "Phương án có mã bó được đặt nhiều lần." } as const;
  const children = new Map<string, string[]>();
  for (const p of placements) {
    const ids = p.supported_by ?? [];
    if ((p.layer > 0 || p.z_mm > 0) && !ids.length)
      return { problem: `Bó ${p.unit_id} thiếu thông tin bó đỡ.` } as const;
    if (new Set(ids).size !== ids.length)
      return { problem: `Bó ${p.unit_id} khai báo trùng bó đỡ.` } as const;
    for (const id of ids) {
      const base = byId.get(id);
      // A strictly descending layer on every edge also rules out a cycle.
      if (!base) return { problem: `Bó ${p.unit_id} dẫn tới bó đỡ chưa đặt ${id}.` } as const;
      if (base.layer >= p.layer)
        return { problem: `Quan hệ đỡ của ${p.unit_id} với ${id} tạo vòng hoặc sai thứ tự tầng.` } as const;
      const dependents = children.get(id);
      if (dependents) dependents.push(p.unit_id);
      else children.set(id, [p.unit_id]);
    }
  }
  return { problem: null, byId, children } as const;
}

export function supportRelations(
  placements: readonly InspectPlacement[],
  selected: string | null,
  issues: readonly { code: string }[] = [],
  truncated?: boolean | null,
) {
  const supports = new Set<string>();
  const above = new Set<string>();
  const unknown = { known: false, supports, above };
  if (!selected || truncated || issues.some(i => /^(SUPPORT_|LAYER_)/.test(i.code))) return unknown;
  const graph = supportGraph(placements);
  if (graph.problem !== null) return unknown;
  const { byId, children } = graph;
  const current = byId.get(selected);
  if (!current) return unknown;
  for (const id of current.supported_by ?? []) supports.add(id);
  const remaining = [...(children.get(selected) ?? [])];
  while (remaining.length) {
    const id = remaining.pop()!;
    if (above.has(id)) continue;
    above.add(id);
    remaining.push(...(children.get(id) ?? []));
  }
  return { known: true, supports, above };
}

export function relationFor(relations: ReturnType<typeof supportRelations>, id: string) {
  if (relations.supports.has(id)) return "supports";
  if (relations.above.has(id)) return "above";
}

export const inspectionColors = { ...relationColors, selected: selectedColor, muted: mutedColor };

export function highlightFor(id: string, selected: string | null, relations: ReturnType<typeof supportRelations>): keyof typeof inspectionColors | null {
  if (!selected) return null;
  if (id === selected) return "selected";
  if (!relations.known) return null;
  return relationFor(relations, id) ?? "muted";
}
