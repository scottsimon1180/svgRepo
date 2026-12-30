/* Stroke weights: the approved presets and range, and drawing an adjustable
 * icon at a given weight.
 *
 * A weight is the stroke width in the final 24-unit canvas. The masters often
 * carry transforms, so the width written in the file is not the width drawn:
 * Lucide's 2 inside a 0.909 scale draws at 1.82. Each adjustable icon is
 * measured once, in the page, and every stroke is then scaled by
 * `weight / main width`, so secondary strokes keep their ratio to the main one.
 *
 * This is a stand-in. The approved rule also refits the artwork once at
 * Regular so its longest painted side is 20 units, and the importer will bake
 * that into the catalog. Until then the masters are drawn where they are. */

export const MIN_WEIGHT = 0.5;
export const MAX_WEIGHT = 2.5;
export const DEFAULT_WEIGHT = 1.5;
export const WEIGHT_STEP = 0.1;

export const PRESETS = Object.freeze([
  { label: "Thin", value: 0.5 },
  { label: "Light", value: 1 },
  { label: "Regular", value: 1.5 },
  { label: "Medium", value: 2 },
  { label: "Bold", value: 2.5 },
]);

/** The preset at exactly this weight, or null for a custom one. */
export const presetFor = (weight) =>
  PRESETS.find((preset) => preset.value === weight) || null;

/** Clamp to the range and round to two decimal places. */
export function normalizeWeight(value) {
  const clamped = Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, value));
  return Math.round(clamped * 100) / 100;
}

/** "1.5", "1.75": how a weight reads in labels and confirmations. */
export const formatWeight = (weight) => String(normalizeWeight(weight));

const SHAPES = "path, line, polyline, polygon, rect, circle, ellipse";
const measured = new Map();   // icon id -> { template, strokes, main }
const drawn = new Map();      // icon id + weight -> screen markup
// The grid recycles its cells. Keep its derived SVGs and detached DOM nodes
// bounded too, even when the underlying artwork provider evicts old sheets.
function remember(cache, key, value) {
  if (cache.size >= 256) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}
let measureBox = null;

function box() {
  if (measureBox) return measureBox;
  measureBox = document.createElement("div");
  measureBox.setAttribute("aria-hidden", "true");
  measureBox.style.cssText =
    "position:absolute;left:-9999px;top:0;width:24px;height:24px;" +
    "visibility:hidden;pointer-events:none;contain:strict";
  document.body.appendChild(measureBox);
  return measureBox;
}

/* Effective width = written width x the scale of every transform above it.
   Measured with the outer <svg>'s own screen transform removed, so the page's
   size and zoom cannot leak into the number. */
function measure(icon) {
  let entry = measured.get(icon.id);
  if (entry) return entry;

  const holder = box();
  holder.innerHTML = icon.svg;
  const svg = holder.querySelector("svg");
  svg.setAttribute("width", "24");
  svg.setAttribute("height", "24");
  const rootInverse = svg.getScreenCTM()?.inverse();
  const strokes = [];
  svg.querySelectorAll(SHAPES).forEach((shape, index) => {
    const paint = getComputedStyle(shape);
    if (paint.stroke === "none" || !rootInverse) return;
    const local = parseFloat(paint.strokeWidth);
    const ctm = shape.getScreenCTM();
    if (!ctm || !(local > 0)) return;
    const matrix = rootInverse.multiply(ctm);
    strokes.push({ index, local, effective: local * Math.hypot(matrix.a, matrix.b) });
  });
  svg.remove();
  holder.innerHTML = "";

  entry = { template: svg, strokes, main: strokes[0] ? strokes[0].effective : 0 };
  remember(measured, icon.id, entry);
  return entry;
}

/* A fixed drawing needs no measuring, only parsing. */
const parsed = new Map();
function parse(icon) {
  let svg = parsed.get(icon.id);
  if (!svg) {
    const template = document.createElement("template");
    template.innerHTML = icon.svg;
    svg = template.content.querySelector("svg");
    remember(parsed, icon.id, svg);
  }
  return svg;
}

function draw(icon, weight) {
  if (weight == null) return parse(icon).cloneNode(true);
  const { template, strokes, main } = measure(icon);
  const copy = template.cloneNode(true);
  if (main > 0) {
    const shapes = copy.querySelectorAll(SHAPES);
    const factor = weight / main;
    for (const { index, local } of strokes) {
      if (icon.fixedBullets && shapes[index].localName === "circle") continue;
      const width = Math.round(local * factor * 10000) / 10000;
      shapes[index].style.strokeWidth = width + "px";
    }
    if (icon.interpolateDots) {
      const sourceWidth = strokes[0].local * factor;
      const radius = Math.min(31, Math.max(26, 26 + (sourceWidth - 32) / 2));
      for (const dot of copy.querySelectorAll("circle")) dot.setAttribute("r", radius);
    }
  }
  return copy;
}

/**
 * The icon's markup at `weight` (null leaves strokes as supplied). For the
 * screen: no size, aria-hidden, an optional class. Otherwise a self-contained
 * file with its namespace and a 24 x 24 default size.
 */
export function applyWeight(icon, weight, { className = "", forScreen = false } = {}) {
  if (!forScreen) {
    const svg = draw(icon, weight);
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svg.setAttribute("width", "24");
    svg.setAttribute("height", "24");
    svg.setAttribute("viewBox", "0 0 24 24");
    return svg.outerHTML;
  }

  const key = icon.id + "@" + weight + "@" + className;
  let markup = drawn.get(key);
  if (markup) return markup;

  const svg = draw(icon, weight);
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.removeAttribute("xmlns");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  markup = svg.outerHTML;
  // Only the default weight is drawn repeatedly; custom ones are one-offs.
  if (weight == null || weight === DEFAULT_WEIGHT) remember(drawn, key, markup);
  return markup;
}
