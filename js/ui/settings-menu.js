/* The settings menu: Appearance, Offline and History.
 *
 * The same dialog is a toolbar popover in the desktop layout and a bottom
 * sheet from the phone home screen. Each layout has one theme, in Light or
 * Dark; there is no theme choice. History has no retention setting; it keeps
 * the 2,000 most recent icons, and Clear History leaves Favorites alone. */

import { $, formatCount, escapeHtml } from "../lib/dom.js";
import { APPEARANCES, currentAppearance, setAppearance } from "../store/appearance.js";
import { clearHistory } from "../store/history.js";
import {
  isStandalone, offlineState, startOfflineDownload, onOfflineChange,
} from "../store/offline.js";
import { isDesktop, onLayoutChange } from "./layout.js";
import { setPopupBars } from "./system-bars.js";
import { glyph, setGlyph } from "./glyphs.js";

const GAP = 8;

let menu = null;
let scrim = null;
let buttons = [];
let activeButton = null;
let historyFeedbackTimer = 0;

/* ------------------------------------------------------------ appearance */

function renderAppearance() {
  const chosen = currentAppearance();
  $("settings-appearances").innerHTML = APPEARANCES.map(({ id, label }) =>
    '<button class="settings__appearance" type="button" data-appearance="' + id +
    '" aria-pressed="' + (id === chosen) + '"><span>' + escapeHtml(label) +
    "</span></button>").join("");
}

/* --------------------------------------------------------------- offline */

/* A browser tab offers the download; a standalone app does it by itself and
   only reports how far it has got. */
function syncOffline() {
  const state = offlineState();
  const button = $("settings-offline");
  const status = $("settings-offline-status");
  const standalone = isStandalone();

  button.hidden = (standalone && state.status !== "paused") || state.status === "ready";
  button.disabled = state.status === "downloading" || state.status === "unavailable";

  if (state.status === "ready") {
    status.textContent = "All icons are available offline.";
  } else if (state.status === "downloading") {
    status.textContent = "Downloading " + formatCount(state.done) + " of " +
      formatCount(state.total) + "...";
  } else if (state.status === "paused") {
    status.textContent = "Download interrupted. Reconnect or retry.";
  } else if (state.status === "unavailable") {
    status.textContent = state.reason;
  } else {
    status.textContent = standalone
      ? "Icons download automatically in the installed app."
      : "Icons you view are kept for offline use.";
  }
}

/* --------------------------------------------------------------- history */

function resetHistoryFeedback() {
  clearTimeout(historyFeedbackTimer);
  historyFeedbackTimer = 0;
  const button = $("settings-clear-history");
  if (!button) return;
  button.classList.remove("settings__history-clear--cleared");
  $("settings-clear-history-label").textContent = "Clear History";
  setGlyph(button.querySelector("svg"), "trash");
}

function showHistoryCleared() {
  resetHistoryFeedback();
  $("settings-clear-history").classList.add("settings__history-clear--cleared");
  $("settings-clear-history-label").textContent = "Cleared";
  setGlyph($("settings-clear-history").querySelector("svg"), "check-lg");
  historyFeedbackTimer = setTimeout(resetHistoryFeedback, 1500);
}

/* ------------------------------------------------------------------ menu */

function setExpanded(expanded) {
  for (const opener of buttons) {
    opener.setAttribute("aria-expanded", String(expanded && opener === activeButton));
  }
}

function place() {
  if (!isDesktop() || !activeButton) {
    menu.style.top = "";
    menu.style.right = "";
    return;
  }
  const rect = activeButton.getBoundingClientRect();
  menu.style.top = Math.round(rect.bottom + GAP) + "px";
  menu.style.right =
    Math.max(8, Math.round(document.documentElement.clientWidth - rect.right)) + "px";
}

function openMenu(opener) {
  if (!menu.hidden) return;
  activeButton = opener;
  renderAppearance();
  syncOffline();
  place();
  menu.hidden = false;
  scrim.hidden = isDesktop();
  // The desktop popover dims nothing, so only the phone sheet touches the bars.
  if (!isDesktop()) setPopupBars("settings", true, { scrim });
  menu.setAttribute("aria-modal", String(!isDesktop()));
  setExpanded(true);

  const first = menu.querySelector('[data-appearance][aria-pressed="true"]') ||
    menu.querySelector("button:not(:disabled):not([hidden])");
  if (first) first.focus({ preventScroll: true });
}

function closeMenu(restoreFocus = false) {
  if (menu.hidden) return;
  menu.hidden = true;
  scrim.hidden = true;
  setPopupBars("settings", false);
  menu.removeAttribute("aria-modal");
  resetHistoryFeedback();
  setExpanded(false);
  if (restoreFocus && activeButton?.isConnected) {
    activeButton.focus({ preventScroll: true });
  }
  activeButton = null;
}

function trapFocus(event) {
  const focusable = Array.from(menu.querySelectorAll("button:not(:disabled)"))
    .filter((element) => element.offsetParent !== null);
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** While the menu is up, the grid's keys stand down. */
export const isSettingsOpen = () => menu !== null && !menu.hidden;

export function initSettingsMenu() {
  menu = $("settings");
  scrim = $("settings-scrim");
  buttons = [$("settings-open"), $("mobile-settings-open")].filter(Boolean);

  for (const opener of buttons) {
    setGlyph(opener.querySelector("svg"), "gear");
    opener.addEventListener("click", () => {
      if (menu.hidden) openMenu(opener);
      else closeMenu();
    });
  }

  renderAppearance();
  $("settings-appearances").addEventListener("click", (event) => {
    const option = event.target.closest("[data-appearance]");
    if (!option) return;
    setAppearance(option.dataset.appearance);
    renderAppearance();
    menu.querySelector('[data-appearance][aria-pressed="true"]')
      ?.focus({ preventScroll: true });
  });

  $("settings-offline").insertAdjacentHTML("afterbegin", glyph("cloud-arrow-down"));
  $("settings-offline").addEventListener("click", startOfflineDownload);
  onOfflineChange(() => { if (!menu.hidden) syncOffline(); });
  syncOffline();

  resetHistoryFeedback();
  $("settings-clear-history").addEventListener("click", () => {
    clearHistory();
    showHistoryCleared();
  });

  scrim.addEventListener("click", () => closeMenu(true));
  $("settings-close").addEventListener("click", () => closeMenu(true));

  document.addEventListener("pointerdown", (event) => {
    if (menu.hidden || !isDesktop()) return;
    if (menu.contains(event.target) || buttons.some((item) => item.contains(event.target))) {
      return;
    }
    closeMenu();
  }, true);

  document.addEventListener("keydown", (event) => {
    if (menu.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
    } else if (event.key === "Tab" && !isDesktop()) {
      trapFocus(event);
    }
  }, true);

  menu.addEventListener("focusout", (event) => {
    if (!isDesktop()) return;
    const next = event.relatedTarget;
    if (next && !menu.contains(next) && !buttons.includes(next)) closeMenu();
  });

  window.addEventListener("resize", () => {
    if (!menu.hidden) place();
  });

  onLayoutChange(() => closeMenu());
}
