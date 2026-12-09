import { modeLabels, type ColorMode, type LegendEntry } from "./presentation";

export const sheetDisclaimer = "Chưa kiểm thao tác xếp dỡ thực tế, tải sàn, tải chồng, chằng buộc, ổn định và sức bền.";
export const panelLabels = (selected: string | null) => ["Nhìn trên", "Nhìn mạn", "Nhìn đầu hầm", selected ? "Bó " + selected : "Vừa khung"];
type SheetMeta = { name: string; snapshotId: string; mode: ColorMode; layer: string; playback?: string; legend: LegendEntry[] };
type Panel = { label: string; image: CanvasImageSource };
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh",
});

export function sheetContextLine(meta: SheetMeta) {
  return ["Tô theo: " + modeLabels[meta.mode], "Lọc tầng: " + meta.layer, meta.playback].filter(Boolean).join("   ·   ");
}

export async function svgImage(svg: SVGSVGElement) {
  const image = new Image();
  const source = new XMLSerializer().serializeToString(svg);
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source);
  await image.decode();
  return image;
}

export function createReportSheet(meta: SheetMeta, panels: readonly Panel[]) {
  if (panels.length !== 4) throw new Error("Bộ ảnh cần đủ bốn góc nhìn.");
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ tạo ảnh PNG.");
  const width = canvas.width, margin = 44, gap = 20;
  const panelW = (width - 2 * margin - gap) / 2, panelH = 396;
  const firstY = 160, footerY = firstY + 2 * panelH + gap + 32;
  const legendFont = "22px system-ui, sans-serif";
  ctx.font = legendFont;
  const legends: { entry: LegendEntry; x: number; y: number; w: number }[] = [];
  let x = margin, y = footerY + 38;
  for (const entry of meta.legend) {
    const w = Math.min(width - 2 * margin, Math.ceil(ctx.measureText(entry.label).width) + 56);
    if (x !== margin && x + w > width - margin) { x = margin; y += 36; }
    legends.push({ entry, x, y, w }); x += w;
  }
  canvas.height = y + 88;
  const line = (s: string, x: number, y: number, size: number, color = "#203b32", bold = false, maxWidth = width - 2 * margin) => {
    ctx.font = (bold ? "600 " : "") + size + "px system-ui, sans-serif";
    ctx.fillStyle = color;
    ctx.fillText(s, x, y, maxWidth);
  };
  ctx.fillStyle = "#f4f6f2"; ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = "#214b3c"; ctx.fillRect(0, 0, 12, 128);
  line(meta.name, margin, 57, 38, "#17392e", true);
  line("Mã ảnh chụp: " + meta.snapshotId + "   ·   " + timeFormat.format(new Date()) + " (+07)", margin, 94, 21);
  line(sheetContextLine(meta), margin, 127, 22);
  panels.forEach(({ label, image }, i) => {
    const x = margin + (i % 2) * (panelW + gap), y = firstY + Math.floor(i / 2) * (panelH + gap);
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, panelW, panelH);
    ctx.strokeStyle = "#bdcbc4"; ctx.strokeRect(x + .5, y + .5, panelW - 1, panelH - 1);
    line(label, x + 15, y + 34, 23, "#17392e", true, panelW - 30);
    const iw = "naturalWidth" in image ? image.naturalWidth : "width" in image ? Number(image.width) : 0;
    const ih = "naturalHeight" in image ? image.naturalHeight : "height" in image ? Number(image.height) : 0;
    if (!(iw > 0 && ih > 0)) throw new Error("Góc nhìn chưa sẵn sàng để chụp.");
    const areaH = panelH - 51, areaW = panelW - 12;
    const factor = Math.min(areaW / iw, areaH / ih);
    ctx.drawImage(image, x + (panelW - iw * factor) / 2, y + 45 + (areaH - ih * factor) / 2, iw * factor, ih * factor);
  });
  line("Chú giải · " + modeLabels[meta.mode], margin, footerY, 22, "#17392e", true);
  for (const { entry, x, y, w } of legends) {
    ctx.fillStyle = entry.color; ctx.fillRect(x, y - 18, 20, 20);
    ctx.strokeStyle = "#617167"; ctx.strokeRect(x + .5, y - 17.5, 19, 19);
    line(entry.label, x + 29, y, 22, "#273e32", false, w - 35);
  }
  line(sheetDisclaimer, margin, y + 52, 21);
  return canvas;
}

export async function saveSheet(canvas: HTMLCanvasElement, filename: string) {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result =>
    result ? resolve(result) : reject(new Error("Không thể mã hóa ảnh PNG.")), "image/png"));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.append(a);
  try { a.click(); } finally { a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 30_000); }
}
