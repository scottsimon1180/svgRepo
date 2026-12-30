/* The sidebar's lists: All, Favorites and History, then one row per
 * collection. Replaces the sister app's categories. The catalog stays the
 * single source of truth for which icons belong where. */

import {
  count, getName, collectionList, collectionOf, isTile,
} from "./catalog.js";

export const ALL = "All";
export const FAVORITES = "Favorites";
export const HISTORY = "History";

let byName = null;          // collection display name -> key
let order = null;           // every icon, in display order
let rankByIndex = null;
let membersCache = null;    // list name -> indices in display order

/* Dot-separated names sort word by word, with numbers in numeric order:
   home.2 before home.10, heart before heart.fill. */
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
function compareNames(a, b) {
  const left = a.split(".");
  const right = b.split(".");
  for (let k = 0; k < Math.min(left.length, right.length); k++) {
    const result = collator.compare(left[k], right[k]);
    if (result !== 0) return result;
  }
  return left.length - right.length;
}

export function buildCollections({ sorted = false } = {}) {
  byName = new Map(collectionList().map((c) => [c.name, c.key]));
  const position = new Map(collectionList().map((c, i) => [c.key, i]));

  const total = count();
  order = Array.from({ length: total }, (_, i) => i);
  if (!sorted) order.sort((a, b) =>
    compareNames(getName(a), getName(b)) ||
    position.get(collectionOf(a)) - position.get(collectionOf(b)));

  rankByIndex = new Int32Array(total);
  order.forEach((index, rank) => { rankByIndex[index] = rank; });
  membersCache = new Map();
}

/**
 * Every icon in a list, in display order. Supplied-weight versions are
 * included: search may surface them, and the filter pipeline drops them from
 * an unfiltered grid (see tilesOnly in main.js).
 */
export function membersOf(name) {
  const cached = membersCache.get(name);
  if (cached) return cached;
  let result;
  if (name === ALL) {
    result = Int32Array.from(order);
  } else {
    const key = byName.get(name);
    result = Int32Array.from(order.filter((i) => collectionOf(i) === key));
  }
  membersCache.set(name, result);
  return result;
}

/** How many tiles a list shows when nothing is searched. */
export function tileCountOf(name) {
  let n = 0;
  for (const i of membersOf(name)) if (isTile(i)) n++;
  return n;
}

/** Comparator for app-owned lists, such as Favorites, that hold indices. */
export const compareDisplayOrder = (a, b) => rankByIndex[a] - rankByIndex[b];

/** The collection key behind a sidebar name, or null for All and the rest. */
export const collectionKeyOf = (name) => byName.get(name) || null;

export function isRealList(name) {
  return name === ALL || name === FAVORITES || name === HISTORY || byName.has(name);
}

/** The home screen's sections, in display order. */
export function sections() {
  return [
    { header: "", items: [ALL, FAVORITES, HISTORY] },
    { header: "Collections", items: collectionList().map((c) => c.name) },
  ];
}
