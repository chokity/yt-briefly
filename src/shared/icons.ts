/** Custom, simple line icons (24×24, stroke width 2), built via DOM – no innerHTML. */
const SVG_NS: string = "http://www.w3.org/2000/svg";

type Shape =
  | { tag: "path"; d: string }
  | { tag: "rect"; x: number; y: number; width: number; height: number; rx: number }
  | { tag: "circle"; cx: number; cy: number; r: number };

export type IconName = "copy" | "markdown" | "regenerate" | "history" | "close" | "settings" | "check" | "alert" | "trash";

const ICONS: Record<IconName, Shape[]> = {
  // Two overlapping sheets
  copy: [
    { tag: "rect", x: 9, y: 9, width: 12, height: 12, rx: 2 },
    { tag: "path", d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" },
  ],
  // Markdown mark: frame, "M" and down arrow
  markdown: [
    { tag: "rect", x: 2, y: 5, width: 20, height: 14, rx: 2 },
    { tag: "path", d: "M6 15V9l3 3 3-3v6" },
    { tag: "path", d: "M17 9v6M14.5 12.5 17 15l2.5-2.5" },
  ],
  // Circular arrow
  regenerate: [
    { tag: "path", d: "M20 12a8 8 0 1 1-2.34-5.66" },
    { tag: "path", d: "M20 4v5h-5" },
  ],
  // Clock
  history: [
    { tag: "circle", cx: 12, cy: 12, r: 9 },
    { tag: "path", d: "M12 7v5l3 2" },
  ],
  close: [{ tag: "path", d: "M6 6l12 12M18 6 6 18" }],
  // Sliders
  settings: [
    { tag: "path", d: "M4 7h9M17 7h3M4 17h3M11 17h9" },
    { tag: "circle", cx: 15, cy: 7, r: 2 },
    { tag: "circle", cx: 9, cy: 17, r: 2 },
  ],
  check: [{ tag: "path", d: "M5 12.5 10 17 19 7" }],
  // Trash can
  trash: [
    { tag: "path", d: "M4 7h16M10 4h4M6 7l1 13h10l1-13" },
    { tag: "path", d: "M10 11v5M14 11v5" },
  ],
  alert: [
    { tag: "circle", cx: 12, cy: 12, r: 9 },
    { tag: "path", d: "M12 7.5v5.5M12 16.5v.01" },
  ],
};

export function createIcon(name: IconName): SVGSVGElement {
  const svg: SVGSVGElement = document.createElementNS(SVG_NS, "svg") as SVGSVGElement;
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const shape of ICONS[name]) {
    const node: SVGElement = document.createElementNS(SVG_NS, shape.tag) as SVGElement;
    for (const [key, value] of Object.entries(shape)) {
      if (key !== "tag") {
        node.setAttribute(key, String(value));
      }
    }
    svg.append(node);
  }
  return svg;
}
