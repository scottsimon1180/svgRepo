/* Weight edits, remembered per icon and style until the page reloads.
 *
 * Approved behavior: the grid always shows the default; the inspector, Copy
 * SVG, Save, Share and desktop Quick Copy use the icon's current edit. Nothing
 * here is persisted, so a reload brings every icon back to its default, and
 * Favorites and History never hold a weight.
 *
 * An adjustable icon's edit is a number. A supplied-weight design's edit is
 * which version is chosen, as a catalog index. Keyed by stable ID, so it
 * follows the icon wherever it is reopened from. */

import { getId } from "../data/catalog.js";

const weights = new Map();   // icon id -> custom stroke weight
const versions = new Map();  // tile id -> chosen version index
const listeners = new Set();

const notify = (index) => { for (const fn of listeners) fn(index); };

/** The icon's session weight, or `fallback` when untouched. */
export const editedWeight = (index, fallback) =>
  weights.has(getId(index)) ? weights.get(getId(index)) : fallback;

export function setEditedWeight(index, weight, isDefault) {
  if (isDefault) weights.delete(getId(index));
  else weights.set(getId(index), weight);
  notify(index);
}

/** The chosen supplied version for a tile, or the tile itself. */
export const chosenVersion = (tile) =>
  versions.has(getId(tile)) ? versions.get(getId(tile)) : tile;

export function setChosenVersion(tile, version) {
  if (version === tile) versions.delete(getId(tile));
  else versions.set(getId(tile), version);
  notify(tile);
}

export function onWeightEdit(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
