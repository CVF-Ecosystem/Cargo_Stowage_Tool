import { useEffect, useState } from "react";
import type { Evaluation } from "../features/model";

export type OpenedSnapshot = {
  id: string;
  name: string;
  schemaVersion: string;
  cargoRevision: string | null;
  holdEstimated: boolean;
  evaluation: Evaluation;
  openSerial: number;
};

type Props = {
  snapshot: OpenedSnapshot;
  order: string[];
  problem: string | null;
  step: number | null;
  onStep: (step: number | null) => void;
  onLocate: (id: string) => void;
};

export default function SequencePlayback({ snapshot, order, problem, step, onStep, onLocate }: Props) {
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [systemReducedMotion, setSystemReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [reducedMotionOverride, setReducedMotionOverride] = useState<boolean | null>(null);
  const reducedMotion = reducedMotionOverride ?? systemReducedMotion;
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setSystemReducedMotion(preference.matches);
      if (preference.matches) setPlaying(false);
    };
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  const total = order.length;
  useEffect(() => {
    if (!playing || reducedMotion || problem || step === null || step >= total) return;
    const timeout = window.setTimeout(() => {
      onStep(step + 1);
      if (step + 1 === total) setPlaying(false);
    }, 1000 / speed);
    return () => window.clearTimeout(timeout);
  }, [playing, reducedMotion, problem, step, total, speed, onStep]);

  const seek = (position: number | null) => {
    setPlaying(false);
    onStep(position);
  };
  const togglePlay = () => {
    if (playing) setPlaying(false);
    else {
      if (step === null || step === total) onStep(0);
      setPlaying(true);
    }
  };
  const { plan, issues, issues_truncated: truncated } = snapshot.evaluation;
  const placedIds = new Set(plan.placements.map((placement) => placement.unit_id));
  const unitIds = new Set(plan.units.map((unit) => unit.id));
  const activeUnit = step !== null && step > 0 ? order[step - 1] : null;

  return (
    <section className="sequence-panel" id="snapshot-sequence" aria-labelledby="snapshot-sequence-title" data-testid="sequence-panel">
      <h3 id="snapshot-sequence-title">Trình tự minh họa suy từ phương án</h3>
      <p className="sequence-snapshot" data-testid="sequence-snapshot">
        <strong>{snapshot.name}</strong> · Mã ảnh chụp {snapshot.id} · {plan.contract_version} / {snapshot.schemaVersion}
        {snapshot.cargoRevision && <> · Revision hàng {snapshot.cargoRevision}</>}
        {snapshot.holdEstimated && <> · Hầm ước tính</>}
      </p>
      <p>Dựa trên vị trí cuối và quan hệ đỡ. Chưa kiểm thao tác xếp dỡ thực tế, tải sàn, tải chồng, chằng buộc, ổn định và sức bền.</p>
      {problem ? (
        <p className="sequence-problem" data-testid="sequence-problem" role="status">{problem} Đang hiển thị toàn bộ phương án.</p>
      ) : total > 0 ? (
        <>
          <p className="sequence-step" data-testid="sequence-step" aria-live={playing ? "off" : "polite"}>
            {step === null ? `Toàn bộ phương án · ${total} bó` : `Bước ${step}/${total}${activeUnit ? ` · ${activeUnit}` : ""}`}
          </p>
          <div className="sequence-actions">
            <button type="button" className="button primary" disabled={reducedMotion} onClick={togglePlay}>{playing ? "Tạm dừng" : "Phát"}</button>
            <button type="button" className="button secondary" disabled={step === 0} onClick={() => seek(0)}>Về đầu</button>
            <button type="button" className="button secondary" disabled={step === null || step === 0} onClick={() => seek((step ?? 0) - 1)}>Bước trước</button>
            <button type="button" className="button secondary" disabled={step === total} onClick={() => seek((step ?? 0) + 1)}>Bước sau</button>
            <button type="button" className="button secondary" disabled={step === null} onClick={() => seek(null)}>Xem toàn bộ phương án</button>
            <label className="sequence-speed">
              Tốc độ phát
              <select disabled={reducedMotion} value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
              </select>
            </label>
            <label className="sequence-motion">
              <input type="checkbox" checked={reducedMotion} onChange={(event) => {
                setReducedMotionOverride(event.target.checked);
                if (event.target.checked) setPlaying(false);
              }} />
              Giảm chuyển động
            </label>
          </div>
          {reducedMotion && <p>Đang giảm chuyển động. Dùng các nút để xem từng bước.</p>}
        </>
      ) : (
        <p data-testid="sequence-step">Chưa có bó được đặt trong ảnh chụp này.</p>
      )}
      {truncated && <p>Chỉ hiển thị {issues.length} trong tổng {snapshot.evaluation.total_issues} lỗi. Các bó bị ảnh hưởng vẫn được đánh dấu.</p>}
      {issues.length > 0 && (
        <ul className="sequence-issues" data-testid="sequence-issues" aria-label="Kết quả kiểm Cargo">
          {issues.map((issue, index) => (
            <li key={index}>
              <strong>{issue.code}</strong> {issue.message}
              <div className="sequence-issue-actions">
                {[...new Set(issue.unit_ids)].map((id) => unitIds.has(id) && (
                  <button key={id} type="button" className="text-button" onClick={() => {
                    seek(null);
                    onLocate(id);
                  }}>
                    {placedIds.has(id) ? "Định vị" : "Chọn"} {id}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
