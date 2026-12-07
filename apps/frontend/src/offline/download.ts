import type { PlanReport } from "../api/client";
import { isPlaced } from "./placed";
import { deriveSequence } from "../viewer-3d/sequence";

export async function downloadOfflineReport(report: PlanReport) {
  const { default: bundle } = await import("virtual:cargo-offline-bundle");
  const placements = report.units.filter(isPlaced).map(({ id, placement }) => ({
    ...placement, unit_id: id, supported_by: placement.supported_by ?? [],
  }));
  const sequence = deriveSequence({ placements }, report.issues.items, report.issues.issues_truncated);
  // Script elements are raw text, even with application/json. Escape markup
  // delimiters as JSON escapes so JSON.parse recovers the exact source labels.
  const json = JSON.stringify({ report, sequence })
    .replaceAll("<", "\\u003c").replaceAll(">", "\\u003e").replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
  const license = bundle.license.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const html = new Blob([`<!doctype html>
<html lang="vi"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${bundle.sha256}'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Báo cáo phương án xếp hàng · Cargo</title></head><body>
<main id="cargo-viewer"></main><noscript>Hãy bật JavaScript để xem bản minh họa tương tác.</noscript>
<footer><details><summary>Giấy phép three.js · MIT</summary><pre style="white-space:pre-wrap">${license}</pre></details></footer>
<script type="application/json" id="cargo-data">`, json, "</script>\n<script>", bundle.script,
    "</script></body></html>"], { type: "text/html;charset=utf-8" });
  if (html.size > 5_000_000) {
    throw new Error(`File có ${html.size.toLocaleString("vi-VN")} byte, vượt giới hạn 5.000.000 byte. Có thể tải XLSX của phương án này.`);
  }
  const url = URL.createObjectURL(html);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `cargo-${report.header.snapshot_id}.html`;
  try {
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
