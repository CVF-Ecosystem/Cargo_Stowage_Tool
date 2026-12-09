import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ProfileDetail } from "../api/client";
import { dimensions, footprint, formatMetres, type Evaluation, type Plan } from "../features/model";
import { packingFor, type PackingIndex } from "../features/packing";
import Scene, { type CapturePanel } from "./Scene";
import { cardRows, createPalette, modeLabels, packingWarningText, renderCard, type ColorMode } from "./presentation";
import { projectSvg } from "./reportProjection";
import { createReportSheet, panelLabels, svgImage } from "./reportSheet";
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
const noIssues: Evaluation["issues"] = [];
const svgKindColors = { bar: "#388778", pipe: "#c69b56" };

function svgLabelColor(fill: string) {
  const channel = (start: number) => {
    const value = parseInt(fill.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) > 0.25 ? selectedColor : "#fff";
}

function BundleCard({ contentId, rows }: { contentId: string; rows: ReturnType<typeof cardRows> | null }) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (rows && content.current) renderCard(content.current, rows);
  }, [rows]);
  return (
    <aside className="bundle-card" data-testid="bundle-card" aria-label="Thông tin bó hàng" hidden={!rows}>
      <div id={contentId} ref={content} />
    </aside>
  );
}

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
  reportEnvelopeWarnings?: ReadonlyMap<string, string[]>;
  snapshot?: OpenedSnapshot | null;
  captureSerial?: number;
  onCapture?: (dataUrl: string) => void;
  onWebglUnavailable?: () => void;
  prefer2d?: boolean;
  sheetCaptureSerial?: number;
  onSheetCapture?: (canvas: HTMLCanvasElement) => void;
  onSheetError?: (error: unknown) => void;
};

export default function Viewer(props: Props) {
  const [view, setView] = useState<"3d" | "2d">(props.prefer2d ? "2d" : "3d");
  const [failed, setFailed] = useState(Boolean(props.prefer2d));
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
  const [colorMode, setColorMode] = useState<ColorMode>("kind");
  const [pointed, setPointed] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const cardContentId = useId();
  const sceneCapture = useRef<(() => CapturePanel[]) | null>(null);
  const handledCapture = useRef(0);
  const onFailure = useCallback(() => {
    setFailed(true);
    setView("2d");
    props.onWebglUnavailable?.();
  }, [props.onWebglUnavailable]);
  const { plan, selected, onSelect, issueIds } = props;
  const snapshot = props.snapshot && props.snapshot.evaluation.plan === plan ? props.snapshot : null;
  const openSerial = snapshot?.openSerial;
  const [playback, setPlayback] = useState<{ openSerial: number; step: number } | null>(null);
  const issues = props.issues ?? snapshot?.evaluation.issues ?? noIssues;
  const truncated = props.issuesTruncated ?? snapshot?.evaluation.issues_truncated;
  const sequence = useMemo(() => deriveSequence(plan, issues, truncated), [plan, issues, truncated]);
  const sequenceProblem = sequence.problem ?? (sequence.order.length ? null : "Chưa có bó nào trong trình tự xếp.");
  const mode = colorMode === "sequence" && sequenceProblem ? "kind" : colorMode;
  const step = playback && playback.openSerial === openSerial && !sequence.problem ? playback.step : null;
  const [maxLayer, setMaxLayer] = useState<number | null>(null);
  const layers = useMemo(() => layerOptions(plan.placements), [plan.placements]);
  const layerLimit = layers.length > 1 && maxLayer !== null && layers.includes(maxLayer) ? maxLayer : null;
  const prefix = useMemo(
    () => step !== null ? new Set(sequence.order.slice(0, step)) : null,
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
  const relations = useMemo(
    () => supportRelations(plan.placements, selected || null, issues, truncated),
    [plan.placements, selected, issues, truncated],
  );
  const seek = useCallback((next: number | null) => {
    setPlayback(openSerial !== undefined && next !== null ? { openSerial, step: next } : null);
  }, [openSerial]);
  const packing = props.packing ?? null;
  const pipePlan = useMemo(() => plan.units.some((u) => u.source_ref?.group_id), [plan.units]);
  const { reportEnvelopeWarnings } = props;
  const warnIds = useMemo(() => new Set(
    plan.units.filter((u) => reportEnvelopeWarnings?.has(u.id) || isWarnUnit(packing, u)).map((u) => u.id),
  ), [plan.units, packing, reportEnvelopeWarnings]);
  const unitMap = useMemo(() => new Map(plan.units.map((u) => [u.id, u])), [plan.units]);
  const placementMap = useMemo(() => new Map(plan.placements.map((p) => [p.unit_id, p])), [plan.placements]);
  const placedUnits = useMemo(() => plan.units.filter((u) => placementMap.has(u.id)), [plan.units, placementMap]);
  const palette = useMemo(
    () => createPalette(mode, placedUnits, sequence.order, view === "2d" ? svgKindColors : undefined),
    [mode, placedUnits, sequence.order, view],
  );
  const fillFor = useCallback((id: string, overview = false) => {
    const highlight = highlightFor(id, selected, relations);
    if (highlight && (!overview || highlight !== "muted")) return inspectionColors[highlight];
    return issueIds.has(id) ? "#cf8275" : palette.color(id);
  }, [selected, relations, issueIds, palette]);
  const selectAndOpen = useCallback((id: string) => {
    setPointed(null);
    setFocused(null);
    onSelect(id);
    setOpened(id);
  }, [onSelect]);
  const changeView = (next: "3d" | "2d") => {
    setPointed(null);
    setFocused(null);
    setView(next);
  };

  const cardId = focused ?? pointed ?? (opened === selected ? opened : null);
  const cardUnit = cardId && visible.has(cardId) ? unitMap.get(cardId) : undefined;
  const card = useMemo(() => {
    if (!cardUnit) return null;
    const warnings = issues.filter((i) => i.unit_ids.includes(cardUnit.id)).map((i) => `${i.code} · ${i.message}`);
    if (!warnings.length && issueIds.has(cardUnit.id))
      warnings.push("Danh sách lỗi bị rút gọn. Bó này có lỗi kiểm tra.");
    const packingReasons = packing ? packingFor(packing, cardUnit)?.reasons ?? [] : [];
    const reasonCodes = reportEnvelopeWarnings?.get(cardUnit.id) ?? packingReasons.map((reason) => reason.code);
    warnings.push(...packingWarningText(warnIds.has(cardUnit.id), reasonCodes, Boolean(cardUnit.source_ref?.dimension_warning)));
    return cardRows(cardUnit, dimensions(cardUnit), placementMap.get(cardUnit.id) ?? null, warnings);
  }, [cardUnit, issues, issueIds, packing, warnIds, placementMap, reportEnvelopeWarnings]);

  const margin = 1100;
  const locatedPlacement = sequence.problem && snapshot && visible.has(selected) ? placementMap.get(selected) : undefined;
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
  const columnSizes = useMemo(() => {
    const sizes = new Map<string, number>();
    for (const p of displayPlan.placements) {
      const key = columnKey(p);
      sizes.set(key, (sizes.get(key) ?? 0) + 1);
    }
    return sizes;
  }, [displayPlan.placements]);
  const drawOrder = useMemo(() => columnTops(displayPlan.placements).sort((a, b) =>
    Number(a === locatedPlacement) - Number(b === locatedPlacement) || a.z_mm - b.z_mm,
  ), [displayPlan.placements, locatedPlacement]);
  const legend = useMemo(() => {
    const entries = [...palette.legend];
    if (selected) {
      entries.push({ label: "Bó đang chọn", color: selectedColor });
      if (relations.known) entries.push(
        { label: "Bó đỡ trực tiếp", color: relationColors.supports },
        { label: "Bó phía trên cần nhấc trước", color: relationColors.above },
        { label: "Bó khác", color: mutedColor },
      );
    }
    if (issueIds.size) entries.push({ label: "Có lỗi kiểm tra", color: "#a62221" });
    if (warnIds.size) entries.push({ label: "Chỉ khối bao (cảnh báo)", color: "#e07a1f" });
    return entries;
  }, [palette, selected, relations.known, issueIds, warnIds]);

  const { sheetCaptureSerial, onSheetCapture, onSheetError } = props;
  useEffect(() => {
    if (!sheetCaptureSerial || handledCapture.current === sheetCaptureSerial || !snapshot) return;
    handledCapture.current = sheetCaptureSerial;
    const capture = async () => {
      const focus = visible.has(selected) ? selected : null;
      const labels = panelLabels(focus);
      const live = sceneCapture.current;
      let panels: { label: string; image: CanvasImageSource }[];
      if (view === "3d") {
        if (!live) throw new Error("Hình 3D chưa sẵn sàng để chụp.");
        panels = live();
      } else {
        const hold = [plan.hold.length_mm, plan.hold.width_mm, plan.hold.height_mm];
        const fullBounds = plan.placements.flatMap((p) => {
          const unit = unitMap.get(p.unit_id);
          if (!unit) return [];
          const [width, depth] = footprint(unit, p);
          return [{
            id: unit.id, x: p.x_mm, y: p.y_mm, z: p.z_mm,
            width, depth, height: dimensions(unit)[2],
          }];
        });
        const visibleBoxes = fullBounds.filter(({ id }) => visible.has(id)).map((box) => {
          const issue = issueIds.has(box.id);
          const warning = warnIds.has(box.id);
          return {
            ...box,
            fill: fillFor(box.id, true),
            stroke: issue ? "#a62221" : warning ? "#e07a1f" : undefined,
            warningStroke: issue && warning ? "#e07a1f" : undefined,
          };
        });
        const angles = ["top", "side", "end", focus ? "focus" : "fit"] as const;
        panels = await Promise.all(angles.map(async (angle, i) => ({
          label: labels[i],
          image: await svgImage(projectSvg(hold, visibleBoxes, angle, focus, fullBounds)),
        })));
      }
      return createReportSheet({
        name: snapshot.name, snapshotId: snapshot.id, mode,
        layer: layerLimit === null ? "Tất cả" : layerLabel(layerLimit),
        playback: step === null ? undefined : `Bước ${step}/${sequence.order.length}`, legend,
      }, panels);
    };
    void capture().then(onSheetCapture).catch(onSheetError);
  }, [
    sheetCaptureSerial, snapshot, selected, visible, view, plan.hold, plan.placements,
    unitMap, fillFor, issueIds, warnIds, mode, layerLimit, step, sequence.order.length, legend, onSheetCapture, onSheetError,
  ]);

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
              changeView("3d");
            }}
            aria-pressed={view === "3d"}
          >
            3D
          </button>
          <button
            className={view === "2d" ? "active" : ""}
            onClick={() => changeView("2d")}
            aria-pressed={view === "2d"}
          >
            Mặt bằng
          </button>
        </div>
      </div>
      {snapshot && (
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
            reportPlan={plan}
            onFailure={onFailure}
            onSelect={selectAndOpen}
            onPoint={setPointed}
            palette={mode === "kind" ? undefined : palette}
            warnIds={warnIds}
            captureViewsRef={sceneCapture}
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
              const fill = fillFor(u.id);
              const hasIssue = issueIds.has(u.id);
              const packingWarning = warnIds.has(u.id);
              const labelColor = svgLabelColor(fill);
              return (
                <g
                  key={u.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Chọn ${u.id}`}
                  aria-describedby={cardUnit?.id === u.id ? cardContentId : undefined}
                  aria-pressed={selected === u.id}
                  data-support-relation={relation}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") setPointed(u.id);
                  }}
                  onPointerLeave={() => setPointed(null)}
                  onFocus={() => { setPointed(null); setFocused(u.id); }}
                  onBlur={() => setFocused(null)}
                  onClick={() => selectAndOpen(u.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectAndOpen(u.id);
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
                    fill={fill}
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
          <label>
            <span>Tô theo</span>
            <select
              aria-label="Tô theo"
              data-testid="color-mode"
              value={mode}
              onChange={(e) => setColorMode(e.target.value as ColorMode)}
              aria-describedby={sequenceProblem ? "color-sequence-problem" : undefined}
            >
              {(Object.keys(modeLabels) as ColorMode[]).map((option) => (
                <option key={option} value={option} disabled={option === "sequence" && Boolean(sequenceProblem)}>
                  {modeLabels[option]}
                </option>
              ))}
            </select>
          </label>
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
      {sequenceProblem && (
        <p id="color-sequence-problem" data-testid="color-sequence-problem" className="color-sequence-problem">
          Chưa thể tô theo thứ tự xếp. {sequenceProblem}
        </p>
      )}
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
      <div className="viewer-legend" role="group" aria-label={`Chú giải màu · ${modeLabels[mode]}`}>
        <div className="color-legend" data-testid="color-legend">
          {palette.legend.map(({ label, color }) => (
            <span key={label}><i className="swatch" style={{ backgroundColor: color }} aria-hidden="true" />{label}</span>
          ))}
          {!palette.legend.length && <span>Chưa có bó đã xếp.</span>}
        </div>
        {selected && (
          <>
            <span><i className="swatch" style={{ backgroundColor: selectedColor }} aria-hidden="true" />Bó đang chọn</span>
            {relations.known && <span><i className="swatch" style={{ backgroundColor: mutedColor }} aria-hidden="true" />Bó khác</span>}
          </>
        )}
        {cargoView !== "ENVELOPE" && view === "3d" && packing && (
          <span>
            {!selected && mode === "kind" && <i className="swatch derived-pipe" aria-hidden="true" />}
            Ống dẫn xuất (không phải số đo)
          </span>
        )}
        {warnIds.size > 0 && (
          <span><i className="swatch warn-outline" aria-hidden="true" />Chỉ khối bao (cảnh báo)</span>
        )}
        {issueIds.size > 0 && (
          <span><i className="swatch issue-outline" aria-hidden="true" />Có lỗi kiểm tra</span>
        )}
        <span className="legend-end">Khối bao bó hàng · cm</span>
      </div>
      <BundleCard contentId={cardContentId} rows={card} />
    </section>
  );
}
