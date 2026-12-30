/* Recently viewed icons and the desktop inspector's Back/Forward trail.
 *
 * The persistent list is a deduplicated most-recently-viewed list of stable
 * icon IDs, never indexes. It has no time limit and no setting: it keeps the
 * 2,000 most recently viewed icons, and viewing a new one beyond that drops
 * only the least recently viewed. Reopening an icon moves it to the front.
 *
 * The navigation trail is separate and session-only, so Back and Forward can
 * revisit the same icon more than once without duplicating History rows.
 * Clearing History resets the trail too, so Forward cannot bring back an icon
 * the reader has just cleared. Neither ever touches Favorites. */

export const HISTORY_LIMIT = 2000;
const HISTORY_KEY = "svgRepo.history.v1";

let entries = [];        // icon IDs, most recent first
let writable = true;
let canonical = id => id;
let validateId = () => true;

let navigation = [];
let navigationIndex = -1;

const historyListeners = new Set();
const navigationListeners = new Set();

function parse(raw) {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const result = [];
    for (const saved of list) {
      const id = canonical(saved);
      if (typeof id !== "string" || !id || seen.has(id) || !validateId(id)) continue;
      seen.add(id);
      result.push(id);
      if (result.length === HISTORY_LIMIT) break;
    }
    return result;
  } catch {
    return [];
  }
}

function read() {
  try {
    return window.localStorage.getItem(HISTORY_KEY);
  } catch {
    writable = false;
    return null;
  }
}

function persist() {
  if (!writable) return false;
  try {
    if (entries.length) window.localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
    else window.localStorage.removeItem(HISTORY_KEY);
    return true;
  } catch {
    writable = false;
    return false;
  }
}

function notifyHistory(detail) {
  for (const listener of historyListeners) listener(detail);
}

function navigationState() {
  return {
    canGoBack: navigationIndex > 0,
    canGoForward: navigationIndex >= 0 && navigationIndex < navigation.length - 1,
  };
}

function notifyNavigation() {
  const state = navigationState();
  for (const listener of navigationListeners) listener(state);
}

function resetNavigation() {
  navigation = [];
  navigationIndex = -1;
  notifyNavigation();
}

export function initHistory(options = {}) {
  if (options.canonical) canonical = options.canonical;
  if (typeof options.validateId === "function") validateId = options.validateId;
  entries = parse(read());

  // Keep open tabs in step. A clear elsewhere also resets this tab's trail.
  window.addEventListener("storage", (event) => {
    if (event.key !== HISTORY_KEY && event.key !== null) return;
    entries = parse(event.newValue);
    if (!entries.length) resetNavigation();
    notifyHistory({ type: "external" });
  });

  return { count: entries.length, writable };
}

export const historyIds = () => entries.slice();
export const historyCount = () => entries.length;

/** Record a view: front of History, and a step on the session trail. */
export function visitIcon(id) {
  const at = entries.indexOf(id);
  if (at !== 0) {
    if (at > 0) entries.splice(at, 1);
    entries.unshift(id);
    if (entries.length > HISTORY_LIMIT) entries.length = HISTORY_LIMIT;
    persist();
    notifyHistory({ type: "visit", id });
  }

  if (navigation[navigationIndex] !== id) {
    navigation = navigation.slice(0, navigationIndex + 1);
    navigation.push(id);
    navigationIndex = navigation.length - 1;
    notifyNavigation();
  }
}

function moveNavigation(step) {
  const next = navigationIndex + step;
  if (next < 0 || next >= navigation.length) return null;
  navigationIndex = next;
  notifyNavigation();
  return navigation[navigationIndex];
}

export const goBackInHistory = () => moveNavigation(-1);
export const goForwardInHistory = () => moveNavigation(1);

/** Clear the persistent list and the trail. Favorites are untouched. */
export function clearHistory() {
  entries = [];
  const ok = persist();
  resetNavigation();
  notifyHistory({ type: "clear" });
  return ok;
}

export function onHistoryChanged(listener) {
  historyListeners.add(listener);
  return () => historyListeners.delete(listener);
}

export function onHistoryNavigationChanged(listener) {
  navigationListeners.add(listener);
  listener(navigationState());
  return () => navigationListeners.delete(listener);
}
