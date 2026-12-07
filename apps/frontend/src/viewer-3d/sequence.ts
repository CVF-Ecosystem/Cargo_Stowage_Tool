import { supportGraph } from "./inspection";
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

  const graph = supportGraph(plan.placements);
  if (graph.problem !== null) return unavailable(graph.problem);
  return { order: [...plan.placements].sort(placementOrder).map(p => p.unit_id), problem: null };
}
