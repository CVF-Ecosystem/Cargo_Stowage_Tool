import type { Placement, Plan } from "../features/model";

type Sequence = { order: string[]; problem: string | null };
const unavailable = (problem: string): Sequence => ({ order: [], problem });

function placementOrder(a: Placement, b: Placement): number {
  return a.layer - b.layer || a.z_mm - b.z_mm || a.y_mm - b.y_mm ||
    a.x_mm - b.x_mm || (a.unit_id < b.unit_id ? -1 : a.unit_id > b.unit_id ? 1 : 0);
}

// Cargo requires the layer of a supported bundle to exceed every supporter's
// layer. Sorting by layer therefore yields a topological order for a valid
// snapshot. Verify each edge before exposing any steps, including old snapshots.
export function deriveSequence(
  plan: Pick<Plan, "placements">,
  issues: ReadonlyArray<{ code: string }>,
  truncated?: boolean | null,
): Sequence {
  if (truncated) return unavailable("Danh sách cảnh báo chưa đầy đủ. Hãy xem toàn bộ phương án.");
  const geometry = issues.find(({ code }) => code.startsWith("SUPPORT_") ||
    code.startsWith("LAYER_") || code === "OUT_OF_BOUNDS" || code === "OVERLAP");
  if (geometry) return unavailable(`Phương án có cảnh báo hình học ${geometry.code}. Xem các bó liên quan trên mặt bằng.`);

  const ordered = [...plan.placements].sort(placementOrder);
  const placed = new Set(ordered.map(p => p.unit_id));
  if (placed.size !== ordered.length) return unavailable("Phương án có mã bó được đặt nhiều lần.");
  const seen = new Set<string>();
  for (const p of ordered) {
    const supports = p.supported_by ?? [];
    if ((p.z_mm > 0 || p.layer > 0) && !supports.length)
      return unavailable(`Bó ${p.unit_id} thiếu thông tin bó đỡ.`);
    if (new Set(supports).size !== supports.length)
      return unavailable(`Bó ${p.unit_id} khai báo trùng bó đỡ.`);
    for (const id of supports) {
      if (!placed.has(id)) return unavailable(`Bó ${p.unit_id} dẫn tới bó đỡ chưa đặt ${id}.`);
      if (!seen.has(id)) return unavailable(`Quan hệ đỡ của ${p.unit_id} với ${id} tạo vòng hoặc sai thứ tự tầng.`);
    }
    seen.add(p.unit_id);
  }
  return { order: [...seen], problem: null };
}
