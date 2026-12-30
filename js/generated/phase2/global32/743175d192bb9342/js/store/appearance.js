/* Light or Dark, chosen in Settings. Light is the default.
 *
 * js/theme/bootstrap.js applies the saved choice before the page paints, so
 * it reads the same storage key and values directly; keep the two in step. */

import { refreshAppearance } from "../ui/system-bars.js";

const KEY = "svgPerf.appearance.v1";

export const APPEARANCES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

const listeners = new Set();

export function currentAppearance() {
  const root = document.documentElement;
  return root.dataset.colorMode === "dark" ? "dark" : "light";
}

export function setAppearance(id) {
  const choice = id === "dark" ? "dark" : "light";
  if (choice === currentAppearance()) return;
  const root = document.documentElement;
  root.dataset.appearance = choice;
  root.dataset.colorMode = choice;
  root.style.colorScheme = choice;
  try {
    localStorage.setItem(KEY, choice);
  } catch (error) {
    /* Private browsing: the choice lasts for this page load only. */
  }
  // The iOS bands and the browser's theme color follow the new palette.
  refreshAppearance();
  for (const fn of listeners) fn(choice);
}

export function onAppearanceChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
