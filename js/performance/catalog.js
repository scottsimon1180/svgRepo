/* Test server's js/data/catalog.js. Only this adapter reads the temporary index.
 * All positions are load-local. Nothing outside this module stores row numbers. */
import { applyWeight, DEFAULT_WEIGHT, presetFor } from "./weights.js";
import { connectSheets } from "../store/offline.js";

const ids = new Map(), icons = [], switches = new Map(), listeners = new Set();
const versions = new Map(), labels = ["Outline", "Fill", "Sharp"];
let collections, sheets, aliases, sources, styleAliases;
let codec, warnings;
export const count = () => icons.length;
export const isSample = () => false;
export const getName = i => icons[i].n;
export const getId = i => icons[i].id;
export const indexOfId = id => ids.get(id) ?? -1;
export const aliasesOf = i => icons[i].aliases || [];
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
  if (document.querySelector("meta[name=linked]")) codec = await import("./linked.js");
  const data = codec ? await codec.linkedIndex() : await (await fetch("index.json")).json();
  warnings = data.warnings;
  collections = data.collections;
  styleAliases = data.styles;
  aliases = [];
  sources = [];
  const groups = Array.from({ length: data.local ? collections.length : 1 }, () => []);
  const heavier = [];
  function register(i, c, name, stem, tile, mode, weight) {
    const id = data.stable?.[i] || collections[c].key + "/" + stem;
    icons[i] = { id, c, n: name, tile, mode, weight, sheet: -1, slot: -1,
      style: name.endsWith(".fill") ? "Fill" : name.endsWith(".sharp") ? "Sharp" : "Outline",
      fixedBullets: id === "ionicons/list.outline",
      interpolateDots: id === "ionicons/code.working.outline" };
    ids.set(id, i);
  }
  // Every master owns a slot, including redundant source copies. Only Regular
  // and the 240 supplied Heavier versions have independent drawing indices.
  for (const [i, row] of data.rows.entries()) {
    const [flags, name, ...stems] = row;
    const c = flags & 15, group = groups[data.local ? c : 0];
    if (!stems.length) stems.push(name);
    const mode = flags & 32 ? "supplied" : flags & 16 ? "stroke" : "fixed";
    register(i, c, name, stems[0], i, mode, flags & 32 ? "Regular" : "");
    const extra = [];
    for (const [slot, stem] of stems.entries()) {
      const version = slot === 1 && (flags & 32);
      const index = version ? data.rows.length + heavier.length : i;
      ids.set(collections[c].key + "/" + stem, index);
      if (version) heavier.push({ i, index, c, name, stem });
      if (!version && stem !== name && !data.restricted[i]?.includes(stem)) extra.push(stem);
      group.push(slot === 0 || version ? index : -1);
    }
    if (extra.length) aliases[i] = extra;
    if (extra.length || data.synonyms[i]) icons[i].aliases = extra.concat(data.synonyms[i] || []);
  }
  for (const { i, index, c, name, stem } of heavier) {
    register(index, c, name, stem, i, "supplied", "Heavier");
    icons[index].aliases = aliases[index] = [stem];
    versions.set(i, [{ label: "Regular", index: i }, { label: "Heavier", index }]);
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
  for (const { index, i } of heavier) icons[index].style = icons[i].style;
  for (const group of groups) {
    for (let start = 0; start < group.length;) {
      const size = data.lengths?.[sources.length] ?? (data.batch || group.length);
      if (size <= 0 || start + size > group.length && codec) throw Error("Invalid batch size");
      const part = group.slice(start, start + size);
      start += size;
      part.forEach((i, slot) => {
        if (i < 0) return;
        icons[i].sheet = sources.length;
        icons[i].slot = slot;
      });
      sources.push(part);
    }
  }
  if (sources.length !== data.sheets.length) throw Error("Sheet directory mismatch");
  sheets = connectSheets(data.sheets, data.text, sources.map(s => s.length), (n, drawings) => {
    const arrived = [];
    sources[n].forEach((i, slot) => {
      if (i < 0) return;
      if (codec && drawings) [icons[i].svg, icons[i].roles] = codec.restore(drawings[slot], collections);
      else {
        icons[i].svg = drawings?.[slot];
        icons[i].roles = undefined;
      }
      if (drawings) arrived.push(i);
    });
    if (arrived.length) for (const fn of listeners) fn(arrived);
  }, !!codec, data.folders);
  performance.mark("catalog");
  // Tiles are sorted at build time. Merge the appended weight versions into
  // their proper positions when filtering search results by name.
  return { count: icons.length, collections: collections.length, sorted: true };
}

export const hasArtwork = i => typeof icons[i].svg === "string";
export const onArtwork = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export function requestArtwork(indices, view = "grid", nearby = []) {
  const sheet = i => icons[i].sheet;
  return sheets.request(view, indices.map(sheet), nearby.map(sheet));
}
export function renderSvg(i, className, weight = DEFAULT_WEIGHT) {
  if (!hasArtwork(i)) return '<svg viewBox="0 0 24 24" aria-hidden="true"></svg>';
  if (codec) return codec.screen(buildSvgFile(i, weight), className);
  return applyWeight(icons[i], weightModeOf(i) === "stroke" ? weight : null,
    { forScreen: true, className });
}
export function buildSvgFile(i, weight = DEFAULT_WEIGHT) {
  if (!hasArtwork(i)) throw Error("Missing artwork");
  if (codec) return codec.weighted(icons[i].svg, icons[i].roles, weight);
  return applyWeight(icons[i], weightModeOf(i) === "stroke" ? weight : null);
}
export function weightWarningOf(i, weight) {
  if (weightModeOf(i) !== "stroke") return "";
  if (warnings && weight === 2.5) return warnings[getId(i)] || "";
  if (weight === 2.5 && ["ionicons/code.slash.outline", "ionicons/text.outline"].includes(getId(i))) {
    return "Fine details may touch at Bold.";
  }
  return weight < 1 ? "Thin lines can fade at 16 px." : "";
}
export function exportFileName(i, weight = DEFAULT_WEIGHT) {
  const parts = [getName(i), collectionOf(i)];
  if (weightModeOf(i) === "stroke") parts.push(presetFor(weight)?.label.toLowerCase() || "w" + weight);
  if (suppliedWeightOf(i)) parts.push(suppliedWeightOf(i).toLowerCase());
  return parts.join(".") + ".svg";
}
