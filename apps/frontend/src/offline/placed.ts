import type { PlanReport } from "../api/client";

type Unit = PlanReport["units"][number];

export function isPlaced(unit: Unit): unit is Unit & { placement: NonNullable<Unit["placement"]> } {
  return unit.status === "PLACED" && unit.placement !== null;
}
