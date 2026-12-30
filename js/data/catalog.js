/* Linked Sheets schema 1. Only stable IDs cross a page lifetime. */
import { DEFAULT_WEIGHT, presetFor } from "./weights.js";
import { restore, screen, weighted } from "./linked.js";
import { connectSheets, keywordFile, loadRelease } from "../store/offline.js";

const alternatives = new Map();
let notices;
export const sourceIdOf = i => icons[i].source;
export const sourcesOf = i => alternatives.get(tileOf(i)) || [];
const ids = new Map(), icons = [], switches = new Map(), listeners = new Set();
const versions = new Map(), labels = ["Outline", "Fill", "Sharp"];
let collections, sheets, aliases, sources, styleAliases;
let warnings;
let hasKeywords = false, keywordsReady;
export const count = () => icons.length;
export const isSample = () => false;
export const getName = i => icons[i].n;
export const getId = i => icons[i].id;
export const indexOfId = id => ids.get(id) ?? -1;
export const aliasesOf = i => icons[i].aliases || [];
/** Search terms written from the drawing. Icons drawn alike share one array. */
export const keywordsOf = i => icons[i].keywords || [];
export const collectionList = () => collections;
export const collectionOf = i => collections[icons[i].c].key;
export const collectionNameOf = i => collections[icons[i].c].name;
export const styleOf = i => icons[i].style;
export const tileOf = i => icons[i].tile;
export const isTile = i => tileOf(i) === i;
export const stylesOf = (i, anchor = i) =>
  switches.get(tileOf(anchor)) || [{ label: styleOf(i), index: tileOf(i) }];
export const suppliedWeightOf = i => icons[i].weight || "";
export const suppliedWeightsOf = i => versions.get(tileOf(i)) || [];
export const weightModeOf = i => icons[i].mode;
export const filenameIndex = (key, stem) => ids.get(key + "/" + stem) ?? -1;
export const sourceAliasesOf = i => aliases[i] || [];
export const styleAliasesOf = i => styleAliases[tileOf(i)] || [];

export async function loadCatalog() {
  const release = await loadRelease();
  const { index: data, meta, manifest } = release;
  warnings = data.warnings;
  collections = meta.collections;
  const sections = meta.notices.split(/\n={72}\n/);
  notices = collections.map(({ name }) => {
    const notice = sections.find(text => text.startsWith("\n" + name + "\n"));
    if (!notice) throw Error("Missing notices for " + name);
    return notice.trim().replaceAll("&", "&amp;").replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;").replaceAll("\n", "&#10;");
  });
  styleAliases = data.styles;
  aliases = [];
  sources = [];
  const stream = [];
  let next = data.rows.length;
  for (const [tile, [flags, n, ...stems]] of data.rows.entries()) {
    const c = flags & 15;
    if (!stems.length) stems.push(n);
    const choices = [];
    for (const [slot, stem] of stems.entries()) {
      const i = slot ? next++ : tile;
      const source = collections[c].key + "/" + stem;
      const id = !slot && data.stable[tile] || source;
      const stroke = slot ? data.groupedStroke[tile]?.includes(slot) : flags & 16;
      const supplied = (flags & 32) && slot < 2;
      const mode = supplied ? "supplied" : stroke ? "stroke" : "fixed";
      const weight = supplied ? (slot ? "Heavier" : "Regular") : "";
      const style = n.endsWith(".fill") ? "Fill" : n.endsWith(".sharp") ? "Sharp" : "Outline";
      icons[i] = { id, source, c, n, tile, mode, weight, style };
      if (ids.has(source) || ids.has(id)) throw Error("Duplicate ID " + id);
      ids.set(source, i);
      ids.set(id, i);
      stream.push(i);
      if (supplied && slot) {
        versions.set(tile, [{ label: "Regular", index: tile }, { label: weight, index: i }]);
      } else choices.push(i);
      if (stem !== n && !data.restricted[tile]?.includes(stem)) {
        (aliases[supplied && slot ? i : tile] ??= []).push(stem);
      }
    }
    // Historical source IDs still work for saved lists and exact filename lookup.
    for (const stem of data.redirects?.[tile] || []) {
      const legacy = collections[c].key + "/" + stem;
      if (ids.has(legacy)) throw Error("Ambiguous legacy ID " + legacy);
      ids.set(legacy, tile);
      if (stem !== n && !data.restricted[tile]?.includes(stem))
        (aliases[tile] ??= []).push(stem);
    }
    if (choices.length > 1) alternatives.set(tile, choices);
    if (aliases[tile] || data.synonyms[tile])
      icons[tile].aliases = (aliases[tile] || []).concat(data.synonyms[tile] || []);
  }
  data.switches.forEach(([anchor, ...refs], k) => {
    const choices = refs.map((index, n) => ({ index, label: labels[n] })).filter(x => x.index >= 0);
    for (const { index, label } of choices) {
      if (k < data.direct || index === anchor || !switches.has(index)) {
        switches.set(index, choices);
        icons[index].style = label;
      }
    }
  });
  for (let i = data.rows.length; i < icons.length; i++) {
    icons[i].style = icons[tileOf(i)].style;
    icons[i].aliases = aliases[i];
  }
  let offset = 0;
  for (const [, , length] of manifest.sheets) {
    const part = stream.slice(offset, offset + length);
    if (part.length !== length) throw Error("Missing source slots");
    offset += length;
    for (const i of part) icons[i].sheet = sources.length;
    sources.push(part);
  }
  if (offset !== stream.length) throw Error("Sheet directory mismatch");
  hasKeywords = keywordFile in manifest.files;
  sheets = connectSheets(release, (n, drawings) => {
    if (n === sources.length) return addKeywords(drawings);
    sources[n].forEach((i, slot) => {
      if (drawings) [icons[i].svg, icons[i].roles] = restore(drawings[slot], collections);
      else icons[i].svg = icons[i].roles = undefined;
    });
    if (drawings) for (const fn of listeners) fn(sources[n]);
  });
  performance.mark("catalog");
  return { count: icons.length, collections: collections.length, sorted: true };
}

function addKeywords({ schema, designs }) {
  if (schema !== 1) throw Error("Unknown keyword format");
  for (const { icons: sourceIds, keywords } of designs) {
    for (const id of sourceIds) icons[ids.get(id)].keywords = keywords;
  }
  keywordsReady();
}
/** Load the keywords after the first screen. Names and aliases work without
 *  them, so `ready` runs only if and when they arrive. */
export function requestKeywords(ready) {
  keywordsReady = ready;
  if (hasKeywords) sheets.request("keywords", [sources.length]);
}

export const hasArtwork = i => typeof icons[i].svg === "string";
export const onArtwork = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export function requestArtwork(indices, view = "grid", nearby = []) {
  const sheet = i => icons[i].sheet;
  return sheets.request(view, indices.map(sheet), nearby.map(sheet));
}
export function renderSvg(i, className, weight = DEFAULT_WEIGHT) {
  if (!hasArtwork(i)) return '<svg viewBox="0 0 24 24" aria-hidden="true"></svg>';
  return screen(drawing(i, weight), className);
}
function drawing(i, weight) {
  if (!hasArtwork(i)) throw Error("Missing artwork");
  return weighted(icons[i].svg, icons[i].roles, weight);
}
export function buildSvgFile(i, weight = DEFAULT_WEIGHT) {
  // Embed the collection's full notice even when only the SVG leaves the app.
  const svg = drawing(i, weight);
  return svg.replace(">\n", () => '\n    data-notice="' + notices[icons[i].c] + '">\n');
}
export function weightWarningOf(i, weight) {
  if (weightModeOf(i) !== "stroke") return "";
  if (weight === 2.5) return warnings[sourceIdOf(i)] || "";
  return weight < 1 ? "Thin lines can fade at 16 px." : "";
}
export function exportFileName(i, weight = DEFAULT_WEIGHT) {
  const parts = [getName(i), collectionOf(i)];
  if (weightModeOf(i) === "stroke") parts.push(presetFor(weight)?.label.toLowerCase() || "w" + weight);
  if (suppliedWeightOf(i)) parts.push(suppliedWeightOf(i).toLowerCase());
  return parts.join(".") + ".svg";
}
