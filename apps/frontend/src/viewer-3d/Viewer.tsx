import { useCallback, useMemo, useRef, useState } from "react";
import type { ProfileDetail } from "../api/client";
import { footprint, formatMetres, type Evaluation, type Plan } from "../features/model";
import type { PackingIndex } from "../features/packing";
import Scene from "./Scene";
import SequencePlayback, { type OpenedSnapshot } from "./SequencePlayback";
import { deriveSequence } from "./sequence";
import { columnKey, columnTops, layerLabel, layerOptions, highlightFor, inspectionColors, mutedColor, relationColors, relationFor, selectedColor, supportRelations, visibleIds } from "./inspection";
import {
  isWarnUnit,
  PIPE_BUDGET,
  RING_BUDGET,
  type CargoView,
  type PackingInfo,
} from "./packingMeshes";

const count = new Intl.NumberFormat("vi-VN");
const n = (v: number) => count.format(v);

// Status line for the cargo view. Counts come from the scene's last build (derived geometry, not measurements).
function packingStatus(
  view: CargoView,
  info: PackingInfo | null,
  hasPacking: boolean,
): string {
  if (view === "ENVELOPE")
    return "Khối bao: mỗi bó là một khối chữ nhật bao quanh; chưa hiện từng ống.";
  if (!hasPacking)
    return "Chưa có dữ liệu xếp ống dẫn xuất; đang hiện khối bao.";
  if (!info || info.view !== view) return "Đang dựng cách nhìn hàng…";
  const warn = info.envelopeOnlyBundles
    ? ` · ${n(info.envelopeOnlyBundles)} bó chỉ khối bao (cảnh báo)`
    : "";
  if (view === "DETAILED") {
    if (info.capped && info.detailedBundles < info.candidateBundles)
      return `Vượt hạn mức ${n(PIPE_BUDGET)} ống: chỉ hiện chi tiết ${n(info.detailedBundles)} bó (bó đang chọn và bó trong khung nhìn); ${n(info.candidateBundles - info.detailedBundles)} bó còn lại giữ bó giản lược.${warn}`;
    return `Chi tiết ống (dẫn xuất, không phải số đo): ${n(info.detailedBundles)}/${n(info.candidateBundles)} bó hiện chi tiết${warn}`;
  }
  if (info.capped)
    return `Vượt hạn mức ${n(RING_BUDGET)} vòng đầu ống: chỉ hiện vòng ống cho ${n(info.simplifiedBundles)} bó; ${n(info.budgetBoxBundles)} bó còn lại giữ khối bao mờ.${warn}`;
  return `Bó giản lược (dẫn xuất, không phải số đo): ${n(info.simplifiedBundles)}/${n(info.candidateBundles)} bó hiện vòng ống hai đầu${warn}`;
}

type Props = {
  plan: Plan;
  profile: ProfileDetail | null;
  selected: string;
  onSelect: (id: string) => void;
  issueIds: Set<string>;
  issues?: Evaluation["issues"];
  issuesTruncated?: Evaluation["issues_truncated"];
  packing?: PackingIndex | null;
  snapshot?: OpenedSnapshot | null;
  captureSerial?: number;
  onCapture?: (dataUrl: string) => void;
  onWebglUnavailable?: () => void;
};

export default function Viewer(props: Props) {
  const [view, setView] = useState<"3d" | "2d">("3d");
  const [failed, setFailed] = useState(false);
  const [cameraCommand, setCameraCommand] = useState({
    kind: "fit",
    serial: 0,
  });
  const [ghost, setGhost] = useState(true);
  const [shipVisible, setShipVisible] = useState(true);
  const [assetStatus, setAssetStatus] = useState("");
  const [cargoView, setCargoView] = useState<CargoView>("ENVELOPE");
  const [packingInfo, setPackingInfo] = useState<PackingInfo | null>(null);
  const packingInfoRef = useRef((info: PackingInfo) =>
    setPackingInfo((prev) =>
      prev && JSON.stringify({ ...prev, buildMs: 0 }) === JSON.stringify({ ...info, buildMs: 0 })
        ? prev
        : info,
    ),
  );
  const failureRef = useRef(() => {
    setFailed(true);
    setView("2d");
    props.onWebglUnavailable?.();
  });
  const { plan, selected, onSelect, issueIds } = props;
  const snapshot = props.snapshot && props.snapshot.evaluation.plan === plan ? props.snapshot : null;
  const openSerial = snapshot?.openSerial;
  const [playback, setPlayback] = useState<{ openSerial: number; step: number } | null>(null);
  const sequence = useMemo(() => snapshot ? deriveSequence(
    plan, snapshot.evaluation.issues, snapshot.evaluation.issues_truncated,
  ) : null, [plan, snapshot]);
  const step = playback && playback.openSerial === openSerial && !sequence?.problem ? playback.step : null;
  const [maxLayer, setMaxLayer] = useState<number | null>(null);
  const layers = useMemo(() => layerOptions(plan.placements), [plan.placements]);
  const layerLimit = layers.length > 1 && maxLayer !== null && layers.includes(maxLayer) ? maxLayer : null;
  const prefix = useMemo(
    () => sequence && step !== null ? new Set(sequence.order.slice(0, step)) : null,
    [sequence, step],
  );
  const visible = useMemo(
    () => visibleIds(plan.placements, layerLimit, prefix),
    [plan.placements, layerLimit, prefix],
  );
  const displayPlan = useMemo(
    () => layerLimit === null && prefix === null
      ? plan
      : { ...plan, placements: plan.placements.filter((p) => visible.has(p.unit_id)) },
    [plan, layerLimit, prefix, visible],
  );
  const issues = props.issues ?? snapshot?.evaluation.issues;
  const truncated = props.issuesTruncated ?? snapshot?.evaluation.issues_truncated;
  const relations = useMemo(
    () => supportRelations(plan.placements, selected || null, issues, truncated),
    [plan.placements, selected, issues, truncated],
  );
  const seek = useCallback((next: number | null) => {
    setPlayback(openSerial !== undefined && next !== null ? { openSerial, step: next } : null);
  }, [openSerial]);
  const packing = props.packing ?? null;
  const pipePlan = plan.units.some((u) => u.source_ref?.group_id);
  const warnIds = new Set(
    plan.units.filter((u) => isWarnUnit(packing, u)).map((u) => u.id),
  );
  const margin = 1100;
  const unitMap = new Map(plan.units.map((u) => [u.id, u]));
  const locatedPlacement = sequence?.problem ? displayPlan.placements.find((p) => p.unit_id === selected) : undefined;
  const locatedUnit = locatedPlacement && unitMap.get(locatedPlacement.unit_id);
  let viewLeft = -margin, viewTop = -margin;
  let viewRight = plan.hold.length_mm + margin, viewBottom = plan.hold.width_mm + margin;
  if (locatedPlacement && locatedUnit) {
    const [w, h] = footprint(locatedUnit, locatedPlacement);
    viewLeft = Math.min(viewLeft, locatedPlacement.x_mm - margin);
    viewTop = Math.min(viewTop, locatedPlacement.y_mm - margin);
    viewRight = Math.max(viewRight, locatedPlacement.x_mm + w + margin);
    viewBottom = Math.max(viewBottom, locatedPlacement.y_mm + h + margin);
  }
  const columnSizes = new Map<string, number>();
  for (const p of displayPlan.placements) {
    const key = columnKey(p);
    columnSizes.set(key, (columnSizes.get(key) ?? 0) + 1);
  }
  const drawOrder = columnTops(displayPlan.placements).sort((a, b) => {
    return Number(a === locatedPlacement) - Number(b === locatedPlacement) || a.z_mm - b.z_mm;
  });
  return (
    <section className="viewer-card" aria-label="Mô hình chất xếp">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">PHƯƠNG ÁN / 01</span>
          <h2>Không gian chất xếp</h2>
        </div>
        <div className="view-toggle" aria-label="Chế độ xem">
          <button
            className={view === "3d" ? "active" : ""}
            onClick={() => {
              setFailed(false);
              setView("3d");
            }}
            aria-pressed={view === "3d"}
          >
            3D
          </button>
          <button
            className={view === "2d" ? "active" : ""}
            onClick={() => setView("2d")}
            aria-pressed={view === "2d"}
          >
            Mặt bằng
          </button>
        </div>
      </div>
      {snapshot && sequence && (
        <SequencePlayback
          key={snapshot.openSerial}
          snapshot={snapshot}
          order={sequence.order}
          problem={sequence.problem}
          step={step}
          onStep={seek}
          onLocate={(id) => {
            onSelect(id);
            if (view === "3d" && visible.has(id)) {
              setCameraCommand((c) => ({ kind: "focus", serial: c.serial + 1 }));
            }
          }}
        />
      )}
      <div className="viewport">
        <div className="viewport-label">
          <span className="dot" />
          BOX · {plan.stacking === "COLUMNS_V1" ? "NHIỀU TẦNG" : "MỘT LỚP"} <span className="muted">/</span> {plan.hold.name}
        </div>
        {view === "3d" ? (
          <Scene
            {...props}
            plan={displayPlan}
            onFailure={failureRef.current}
            cameraCommand={cameraCommand}
            shipVisible={shipVisible}
            ghost={ghost}
            onAssetStatus={setAssetStatus}
            cargoView={cargoView}
            relations={relations}
            packing={packing}
            onPackingInfo={packingInfoRef.current}
          />
        ) : (
          <svg
            className="plan-svg"
            viewBox={`${viewLeft} ${viewTop} ${viewRight - viewLeft} ${viewBottom - viewTop}`}
            role="img"
            aria-label="Mặt bằng hầm và ID từng bó"
          >
            <defs>
              <pattern
                id="floor-grid"
                width="1000"
                height="1000"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 1000 0 L 0 0 0 1000"
                  fill="none"
                  stroke="#ccd8cf"
                  strokeWidth="20"
                />
              </pattern>
            </defs>
            <rect
              width={plan.hold.length_mm}
              height={plan.hold.width_mm}
              fill="url(#floor-grid)"
              stroke="#7f9a8a"
              strokeWidth="50"
            />
            {drawOrder.map((p) => {
              const u = unitMap.get(p.unit_id);
              if (!u) return null;
              const [w, h] = footprint(u, p);
              const stackSize = columnSizes.get(columnKey(p)) ?? 1;
              const relation = relationFor(relations, u.id);
              const highlight = highlightFor(u.id, selected, relations);
              const muted = highlight === "muted";
              const hasIssue = issueIds.has(u.id);
              const packingWarning = warnIds.has(u.id);
              const labelColor = muted ? selectedColor : "#fff";
              return (
                <g
                  key={u.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Chọn ${u.id}`}
                  aria-pressed={selected === u.id}
                  data-support-relation={relation}
                  onClick={() => onSelect(u.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(u.id);
                    }
                  }}
                  className="svg-unit"
                >
                  <rect
                    x={p.x_mm}
                    y={p.y_mm}
                    width={w}
                    height={h}
                    rx="60"
                    fill={
                      highlight ? inspectionColors[highlight] : hasIssue
                        ? "#cf8275"
                        : u.kind === "BAR_BUNDLE"
                          ? "#388778"
                          : "#c69b56"
                    }
                    stroke={
                      hasIssue ? "#a62221" : packingWarning ? "#e07a1f" : "#fff"
                    }
                    strokeWidth={hasIssue || packingWarning ? 65 : 20}
                    strokeDasharray={packingWarning && !hasIssue ? "120 70" : undefined}
                  />
                  {packingWarning && hasIssue && w > 90 && h > 90 && (
                    <rect
                      x={p.x_mm + 45}
                      y={p.y_mm + 45}
                      width={w - 90}
                      height={h - 90}
                      rx="40"
                      fill="none"
                      stroke="#e07a1f"
                      strokeWidth="40"
                      strokeDasharray="120 70"
                      pointerEvents="none"
                    />
                  )}
                  <text
                    x={p.x_mm + w / 2}
                    y={p.y_mm + h / 2 + 75}
                    textAnchor="middle"
                    fontSize="240"
                    fill={labelColor}
                  >
                    {u.id}
                  </text>
                  {stackSize > 1 && (
                    <text
                      data-testid="plan2d-stack-label"
                      x={p.x_mm + w / 2}
                      y={p.y_mm + h / 2 - 130}
                      textAnchor="middle"
                      fontSize="200"
                      fill={labelColor}
                      pointerEvents="none"
                    >
                      {`×${stackSize}`}
                    </text>
                  )}
                </g>
              );
            })}
            <text
              x={plan.hold.length_mm / 2}
              y={plan.hold.width_mm + 650}
              textAnchor="middle"
              fontSize="300"
              fill="#587064"
            >
              X · {formatMetres(plan.hold.length_mm)} m
            </text>
            <text x="0" y="-400" fontSize="260" fill="#587064">
              Gốc (0, 0) · Y theo chiều rộng
            </text>
          </svg>
        )}
        <div className="viewport-bottom">
          <span>
            {failed
              ? "WebGL không khả dụng · đang dùng mặt bằng 2D"
              : view === "3d"
                ? "Kéo để xoay · Cuộn để zoom · Bấm bó để chọn"
                : "Bấm bó hoặc dùng Tab + Enter để chọn"}
          </span>
          {view === "3d" && (
            <button
              className="icon-button"
              onClick={() =>
                setCameraCommand((c) => ({ kind: "initial", serial: c.serial + 1 }))
              }
              aria-label="Đặt lại góc nhìn"
            >
              ↺
            </button>
          )}
        </div>
      </div>
      <div className="viewer-controls" aria-label="Bộ lọc và góc nhìn">
        <div className="viewer-layer">
          {layers.length > 1 && (
            <label>
              <span>Lọc tầng</span>
              <select
                data-testid="layer-filter"
                value={layerLimit ?? "all"}
                onChange={(e) => setMaxLayer(e.target.value === "all" ? null : Number(e.target.value))}
              >
                <option value="all">Tất cả</option>
                {layers.map((layer) => <option key={layer} value={layer}>{layerLabel(layer)}</option>)}
              </select>
            </label>
          )}
          <span data-testid="visible-count" role="status">
            Đang hiện {n(displayPlan.placements.length)}/{n(plan.placements.length)} bó
          </span>
        </div>
        {view === "3d" && [
            ["fit", "Vừa khung"],
            ["top", "Nhìn trên"],
            ["side", "Nhìn mạn"],
            ["end", "Nhìn đầu hầm"],
            ["focus", "Tập trung bó"],
          ].map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              className="button secondary"
              disabled={
                kind === "focus" &&
                !visible.has(selected)
              }
              onClick={() =>
                setCameraCommand((c) => ({ kind, serial: c.serial + 1 }))
              }
            >
              {label}
            </button>
          ))}
      </div>
      {selected && (
        <div className="viewer-relations" data-testid="support-relations" role="status">
          <strong>Quan hệ đỡ của {selected}</strong>
          {relations.known ? (
            <>
              <span>
                <i className="swatch" style={{ backgroundColor: relationColors.supports }} aria-hidden="true" />
                Bó đỡ trực tiếp · <span data-testid="direct-supports">{[...relations.supports].join(", ") || "Không có"}</span>
              </span>
              <span>
                <i className="swatch" style={{ backgroundColor: relationColors.above }} aria-hidden="true" />
                Bó phía trên cần nhấc trước · <span data-testid="bundles-above">{[...relations.above].join(", ") || "Không có"}</span>
              </span>
            </>
          ) : <span>Chưa xác định được.</span>}
        </div>
      )}
      {view === "3d" && (pipePlan || packing) && (
        <div className="cargo-view">
          <label className="cargo-view-label">
            <span>Cách nhìn hàng</span>
            <select
              aria-label="Cách nhìn hàng"
              value={cargoView}
              disabled={!packing}
              onChange={(e) => setCargoView(e.target.value as CargoView)}
            >
              <option value="ENVELOPE">Khối bao</option>
              <option value="SIMPLIFIED">Bó giản lược</option>
              <option value="DETAILED">Chi tiết ống</option>
            </select>
          </label>
          <p
            className="cargo-view-status"
            data-testid="packing-view-status"
            role="status"
          >
            {packingStatus(cargoView, packingInfo, !!packing)}
          </p>
        </div>
      )}
      {plan.placements.length === 0 && (
        <p className="scope-note" role="status">
          Chưa có bó nào được đặt. Chọn Xếp thử tự động → Áp dụng xếp thử, hoặc
          đặt từng bó bằng tay.
        </p>
      )}
      {plan.source === "MIXED_REFERENCE" && (
        <div className="scope-note">
          <button
            className="button secondary"
            onClick={() => setShipVisible((v) => !v)}
            aria-pressed={shipVisible}
          >
            {shipVisible ? "Ẩn tàu" : "Hiện tàu"}
          </button>
          <button
            className="button secondary"
            onClick={() => setGhost((v) => !v)}
          >
            {ghost ? "Vật liệu gốc" : "Thân mờ"}
          </button>
          <p role="status">
            {assetStatus} Màu thân GLB cố định theo mớn 4,85 m; khung xanh biểu
            thị mớn tham chiếu đã chọn.
          </p>
        </div>
      )}
      <div className="viewer-legend">
        {selected ? (
          <>
            <span><i className="swatch" style={{ backgroundColor: selectedColor }} aria-hidden="true" />Bó đang chọn</span>
            <span><i className="swatch" style={{ backgroundColor: mutedColor }} aria-hidden="true" />Bó khác</span>
          </>
        ) : (
          <>
            <span><i className="swatch steel" aria-hidden="true" />Thép thanh</span>
            <span><i className="swatch pipe" aria-hidden="true" />Thép ống</span>
          </>
        )}
        {cargoView !== "ENVELOPE" && view === "3d" && packing && (
          <span>
            {!selected && <i className="swatch derived-pipe" aria-hidden="true" />}
            Ống dẫn xuất (không phải số đo)
          </span>
        )}
        {warnIds.size > 0 && (
          <span>
            <i className="swatch warn-outline" />
            Chỉ khối bao (cảnh báo)
          </span>
        )}
        {issueIds.size > 0 && (
          <span>
            <i className="swatch issue-outline" aria-hidden="true" />
            Có lỗi kiểm tra
          </span>
        )}
        <span className="legend-end">Khối bao bó hàng · cm</span>
      </div>
    </section>
  );
}
