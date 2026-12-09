import type { Evaluation, Plan } from "../../../apps/frontend/src/features/model";
import type { PlanReport } from "../../../apps/frontend/src/api/client";
import type { PackingCore, RevisionPacking } from "../../../apps/frontend/src/features/packing";

// Wholly synthetic. The legacy snapshot contract cannot store hypothetical
// Excel source refs or 2,000 rows. Add those at the browser API boundary.
export const planName = "G6 — Hầm hàng minh họa";
export const detailId = "U20";
export const affectedId = "U19";
export const warningCode = "SOURCE_WARNING";
export const groupIds = ["DEMO-A", "DEMO-B", "DEMO-C", "DEMO-D", "DEMO-E", "DEMO-F", "DEMO-G", "DEMO-H", "DEMO-I"];
export const hostileName = 'Bó </script><g6-marker>tên</g6-marker> &amp; "';
export const hostileIssue = 'Lỗi </script><g6-marker>lỗi</g6-marker> &amp; "';
export const hostileNotice = 'Chú ý </script><g6-marker>chú ý</g6-marker> &amp; "';

type Unit = Plan["units"][number];
type Placement = Plan["placements"][number];

const idFor = (i: number) => `U${String(i + 1).padStart(2, "0")}`;
const groups = groupIds.flatMap((id, i) => Array<string>([3, 3, 2, 2, 2, 2, 2, 1, 1][i]).fill(id));
const limits = {
  certificate_cargo_limit_g: 8_000_000_000,
  voyage_cargo_limit_g: 8_000_000_000,
  cargo_onboard_g: 0,
};
const labels = Array.from({ length: 20 }, (_, i): Unit => ({
  id: idFor(i),
  name: i === 19 ? "Bó ống mẫu trên bệ" : `Bó hàng mẫu ${i + 1}`,
  kind: i === 0 || i === 8 ? "BAR_BUNDLE" : "PIPE_BUNDLE",
  requirement: "required",
  length_mm: 3_000,
  width_mm: 900,
  height_mm: 600,
  mass_g: 500_000 + i * 125_000,
}));
const locations = labels.map((unit, i): Placement => ({
  unit_id: unit.id,
  x_mm: i === 19 ? 0 : (i % 4) * 3_400,
  y_mm: i === 19 ? 0 : Math.floor(i / 4) * 1_150,
  z_mm: i === 19 ? 600 : 0,
  layer: i === 19 ? 1 : 0,
  supported_by: i === 19 ? ["U01"] : [],
  yaw_deg: 0,
}));

export const makePlan = (invalid = false, overweight = false): Plan => ({
  contract_version: "scst.m2a.v1",
  source: "SYNTHETIC",
  cargo_source: "SYNTHETIC",
  stacking: "COLUMNS_V1",
  hold: { id: "G6-DEMO", name: "Hầm 3D mẫu", length_mm: 14_000, width_mm: 6_000, height_mm: 3_000, shape: "BOX" },
  limits: overweight ? { ...limits, voyage_cargo_limit_g: 30_000_000 } : limits,
  // The workspace initially selects the first row. Starting with the excluded
  // specimen leaves the placed scene free of relationship colors.
  units: [{ ...labels[0], id: "U00", requirement: "excluded", mass_g: 1_000_000 }, ...labels],
  placements: locations.map((placement) => invalid && placement.unit_id === affectedId
    ? { ...placement, y_mm: 5_450 }
    : placement),
});

const groupById = new Map(labels.filter((unit) => unit.kind === "PIPE_BUNDLE")
  .map((unit, i) => [unit.id, groups[i]]));

const revisionId = "G6-DEMO@R9999";
const contentHash = "0".repeat(64);

// Use an isolated fictional revision so the real packing endpoint is never
// queried for these group labels.
const usablePacking: PackingCore = {
  status: "DETAILED", basis: "DERIVED", layout: "RECT", columns: 4, rows: 3,
  od_um: 100_000, wall_thickness_um: 5_000, length_um: 3_000_000,
  section_um: [900_000, 600_000], pieces_source: 12, pieces_placed: 12,
  max_fit: 12, pipe_centres_um: [[50_000, 50_000]], slack_um: null,
  checks: { count: true, od_fit: true, envelope_fit: true, slack_loose: false }, reasons: [],
};
export const packingOverlay: RevisionPacking = {
  dataset_id: "BALTIMORE-PIPE-V1-1",
  revision_id: revisionId,
  content_sha256: contentHash,
  basis: "DERIVED",
  groups: groupIds.map((group_id, i) => ({
    ...usablePacking,
    group_id,
    bundle_count: groups.filter((id) => id === group_id).length,
    bundle_packings: [],
    ...(i === 8 ? {
      status: "ENVELOPE_ONLY", layout: null, pieces_placed: 0, pipe_centres_um: [],
      reasons: [{ code: "SOURCE_WARNING", message: "Kích thước bó mẫu cần xác minh." }],
    } : {}),
  })),
  stats: {
    group_count: 9, groups_by_status: { DETAILED: 8, ENVELOPE_ONLY: 1 },
    bundle_count: 18, bundles_by_status: { DETAILED: 17, ENVELOPE_ONLY: 1 },
    derived_pieces: 204, source_pieces: 216,
  },
};

function sourceFor(unit: Unit): Unit["source_ref"] {
  const group = groupById.get(unit.id);
  return group ? {
    // Identifier is a schema enum. The workbook hash, sheet, groups and rows here
    // are fictional and have no relationship to the production dataset.
    dataset_id: "BALTIMORE-PIPE-V1-1",
    workbook_sha256: "0".repeat(64),
    sheet: "DEMO-ONLY",
    group_id: group,
    source_row: groupIds.indexOf(group) + 1,
    bundle_index: Number(unit.id.slice(1)),
    pieces: 12,
    dimension_warning: unit.id === detailId,
    revision_id: revisionId,
    confirmation: "UNVERIFIED",
  } : null;
}

export function presentedEvaluation(evaluation: Evaluation, hostile = false, overweight = false): Evaluation {
  return {
    ...evaluation,
    issues: evaluation.issues.map((issue) => ({
      ...issue,
      ...(hostile ? { message: hostileIssue } : {}),
      // The service reports the weight excess plan-wide. Attribute it to a
      // placed synthetic bundle here to exercise each renderer's issue mark.
      ...(overweight && issue.code === "OVERWEIGHT" ? { unit_ids: [affectedId] } : {}),
    })),
    plan: {
      ...evaluation.plan,
      contract_version: "scst.pipe-list.v2",
      cargo_source: "DOCUMENT_CALCULATED",
      cargo_dataset: "BALTIMORE-PIPE-V1-1",
      cargo_revision: { dataset_id: "BALTIMORE-PIPE-V1-1", revision_id: revisionId, content_sha256: contentHash },
      units: evaluation.plan.units.map((unit) => ({
        ...unit,
        name: hostile && unit.id === affectedId ? hostileName : unit.name,
        source_ref: sourceFor(unit),
      })),
    },
  };
}

export function presentedReport(report: PlanReport, hostile = false, overweight = false): PlanReport {
  return {
    ...report,
    notices: hostile ? [...report.notices, { code: warningCode, message: hostileNotice }] : report.notices,
    issues: {
      ...report.issues,
      items: report.issues.items.map((issue) => ({
        ...issue,
        ...(hostile ? { message: hostileIssue } : {}),
        ...(overweight && issue.code === "OVERWEIGHT" ? { unit_ids: [affectedId] } : {}),
      })),
    },
    units: report.units.map((unit) => {
      const warned = unit.id === detailId;
      return {
        ...unit,
        name: hostile && unit.id === affectedId ? hostileName : unit.name,
        group_id: groupById.get(unit.id) ?? null,
        dimension_warning: warned,
        packing: warned ? {
          status: "ENVELOPE_ONLY", layout: null, columns: null, rows: null,
          pieces_placed: 0, pieces_source: 12, reason_codes: ["SOURCE_WARNING"],
        } : null,
      };
    }),
  };
}

/** Flat grid makes the target under the middle of a top-view canvas repeatable. */
export function boundaryReport(report: PlanReport): PlanReport {
  const prototype = report.units.find((unit) => unit.id === "U01")!;
  const units = Array.from({ length: 2_000 }, (_, i): PlanReport["units"][number] => ({
    ...prototype,
    id: `S${String(i + 1).padStart(4, "0")}`,
    name: `Bó tổng hợp ${i + 1}`,
    mass_g: 500_000 + i * 1_000,
    status: "PLACED",
    placement: {
      x_mm: (i % 50) * prototype.length_mm,
      y_mm: Math.floor(i / 50) * prototype.width_mm,
      z_mm: 0, layer: 0, yaw_deg: 0, supported_by: [],
    },
  }));
  const mass = units.reduce((sum, unit) => sum + unit.mass_g, 0);
  const volume = units.length * prototype.length_mm * prototype.width_mm * prototype.height_mm;
  return {
    ...report,
    units,
    unplaced: [],
    stacking: "SINGLE_LAYER",
    hold: { ...report.hold, length_mm: 50 * prototype.length_mm, width_mm: 40 * prototype.width_mm },
    totals: {
      ...report.totals, unit_count: 2_000, placed_count: 2_000, unplaced_count: 0, excluded_count: 0,
      manifest_mass_g: mass, placed_mass_g: mass, remaining_capacity_g: limits.voyage_cargo_limit_g - mass,
      manifest_envelope_volume_mm3: volume, manifest_envelope_volume_mm3_text: String(volume),
      placed_envelope_volume_mm3: volume, placed_envelope_volume_mm3_text: String(volume),
    },
  };
}

export function boundaryEvaluation(evaluation: Evaluation, report: PlanReport): Evaluation {
  const prototype = evaluation.plan.units.find((unit) => unit.id === "U01")!;
  return {
    ...evaluation,
    plan: {
      ...evaluation.plan,
      stacking: "SINGLE_LAYER",
      hold: { ...evaluation.plan.hold, length_mm: report.hold.length_mm, width_mm: report.hold.width_mm },
      units: report.units.map((unit) => ({ ...prototype, id: unit.id, name: unit.name, mass_g: unit.mass_g })),
      placements: report.units.map((unit) => ({ ...unit.placement!, unit_id: unit.id })),
    },
    summary: {
      ...evaluation.summary,
      unit_count: report.totals.unit_count,
      placed_count: report.totals.placed_count,
      unplaced_count: 0,
      manifest_mass_g: report.totals.manifest_mass_g,
      placed_mass_g: report.totals.placed_mass_g,
      remaining_capacity_g: report.totals.remaining_capacity_g,
    },
  };
}
