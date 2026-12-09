type BoxGeometry = {
  x: number; y: number; z: number;
  width: number; depth: number; height: number;
};
type ProjectedBox = BoxGeometry & {
  id: string; fill: string; stroke?: string; warningStroke?: string;
};
type View = "top" | "side" | "end" | "fit" | "focus";
type Rect = { x: number; y: number; w: number; h: number };
const ns = "http://www.w3.org/2000/svg";

// The live fallback is a floor plan. The sheet also needs elevations, with the
// floor at the bottom and the nearest row drawn last. Work on detached nodes.
export function projectSvg(hold: readonly number[], boxes: readonly ProjectedBox[], view: View, selected: string | null, fullBounds: readonly BoxGeometry[] = boxes) {
  const svg = document.createElementNS(ns, "svg");
  const top = view !== "side" && view !== "end";
  const bounds = (b: BoxGeometry): Rect => ({
    x: view === "end" ? -(b.y + b.depth) : b.x, y: top ? b.y : -b.z - b.height,
    w: view === "end" ? b.depth : b.width, h: top ? b.depth : b.height,
  });
  const holdRect = { x: view === "end" ? -hold[1] : 0, y: top ? 0 : -hold[2], w: view === "end" ? hold[1] : hold[0], h: top ? hold[1] : hold[2] };
  const focused = view === "focus" ? boxes.find(b => b.id === selected) : null;
  const frame = focused ? [bounds(focused)] : fullBounds.map(bounds);
  // Every overview uses the full cargo frame, even when playback hides cargo.
  if (!frame.length) frame.push(holdRect);
  const left = Math.min(...frame.map(r => r.x)), upper = Math.min(...frame.map(r => r.y));
  const width = Math.max(1, Math.max(...frame.map(r => r.x + r.w)) - left);
  const height = Math.max(1, Math.max(...frame.map(r => r.y + r.h)) - upper);
  const pad = Math.max(width, height) * 0.065;
  svg.setAttribute("viewBox", [left - pad, upper - pad, width + 2 * pad, height + 2 * pad].join(" "));
  svg.setAttribute("width", "760"); svg.setAttribute("height", "390");
  function rect(r: Rect, fill: string, stroke: string, line: number) {
    const el = document.createElementNS(ns, "rect");
    for (const [key, val] of Object.entries({ x:r.x, y:r.y, width:r.w, height:r.h, fill, stroke, "stroke-width":line, "vector-effect":"non-scaling-stroke" }))
      el.setAttribute(key, String(val));
    svg.append(el);
    return el;
  }
  rect(holdRect, "#f2f5f1", "#527366", 1.5);
  const depth = (b: ProjectedBox) => top ? b.z : view === "end" ? b.x : b.y;
  const ordered = (focused ? [focused] : [...boxes]).sort((a, b) => depth(a) - depth(b));
  for (const box of ordered) {
    const r = bounds(box);
    rect(r, box.fill, box.stroke ?? "#44574f", box.stroke ? 2 : 0.8);
    if (box.warningStroke) {
      const warning = rect(r, "none", box.warningStroke, 2);
      warning.setAttribute("stroke-dasharray", "4 5");
    }
    if (box === focused) {
      const label = document.createElementNS(ns, "text");
      label.setAttribute("x", String(r.x + r.w / 2)); label.setAttribute("y", String(r.y + r.h / 2));
      label.setAttribute("text-anchor", "middle"); label.setAttribute("dominant-baseline", "central");
      label.setAttribute("font-size", String(Math.min(r.h * .28, r.w / Math.max(4, box.id.length))));
      label.setAttribute("fill", "white"); label.setAttribute("stroke", "#22372f");
      label.setAttribute("stroke-width", "2"); label.setAttribute("vector-effect", "non-scaling-stroke");
      label.setAttribute("paint-order", "stroke"); label.textContent = box.id;
      svg.append(label);
    }
  }
  return svg;
}
