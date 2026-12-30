/* Favorites, persisted in localStorage.
 *
 * Icons are stored by stable ID, never by catalog position. Positions
 * silently point at the wrong icon the moment the catalog is rebuilt in a
 * different order -- and losing favorites is the one thing this must never
 * do. One entry per collection, icon and style; a weight edit is never stored.
 *
 * Storage is one newline-joined string. IDs contain no newlines, so no
 * escaping or JSON overhead is needed. */

const KEY = "svgRepo.favorites.v1";
const SEP = "\n";

let canonical = id => id;
let members = new Set();
let writable = true;
const listeners = new Set();

function readRaw() {
  try {
    return window.localStorage.getItem(KEY);
  } catch (error) {
    // Private browsing and blocked site-data both throw on access.
    writable = false;
    return null;
  }
}

function parse(raw) {
  const set = new Set();
  if (!raw) return set;
  for (const name of raw.split(SEP)) {
    if (name) set.add(canonical(name));
  }
  return set;
}

/** Write immediately -- a debounce would lose favorites if the tab closes. */
function persist() {
  if (!writable) return false;
  const payload = Array.from(members).join(SEP);
  try {
    window.localStorage.setItem(KEY, payload);
    return true;
  } catch (error) {
    // Quota exhausted, or site data revoked mid-session.
    writable = false;
    return false;
  }
}

function notify(detail) {
  for (const listener of listeners) listener(detail);
}

export function initFavorites(resolve) {
  if (resolve) canonical = resolve;
  members = parse(readRaw());

  // Keep multiple tabs of the app in step.
  window.addEventListener("storage", (event) => {
    // localStorage.clear() reports a null key and must clear this tab too.
    if (event.key !== KEY && event.key !== null) return;
    members = parse(event.newValue);
    notify({ type: "external" });
  });

  return { count: members.size, writable };
}

export const isFavorite = (name) => members.has(name);
export const favoriteCount = () => members.size;
export const favoriteNames = () => Array.from(members);

/** Add or remove a favorite. Returns the new state. */
export function toggleFavorite(name) {
  const nowFavorite = !members.has(name);
  if (nowFavorite) members.add(name);
  else members.delete(name);

  if (!persist()) {
    // Undo, so the star the user sees matches what survives a reload.
    if (nowFavorite) members.delete(name);
    else members.add(name);
    notify({ type: "error", name });
    return members.has(name);
  }

  notify({ type: "toggle", name, favorite: nowFavorite });
  return nowFavorite;
}

export function onFavoritesChanged(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
