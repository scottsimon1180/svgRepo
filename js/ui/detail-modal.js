/* The icon detail view: a drag-dismissable sheet on the phone, the permanent
 * inspector pane on the desktop. Large preview, name and collection, the style
 * switch, weight controls, Copy SVG, Save and Favorite. The desktop also shows
 * the Related list, which related-list.js draws.
 *
 * Weight follows the approved rules: the grid always shows the default; the
 * preview, Copy SVG, Save and Quick Copy use the icon's session edit, which
 * store/weight-edits.js keeps per icon and style until the page reloads. */

import * as catalog from "../data/catalog.js";
import { $, escapeHtml } from "../lib/dom.js";
import {
  getName, getId, renderSvg, buildSvgFile, exportFileName, collectionNameOf,
  stylesOf, weightModeOf, suppliedWeightsOf, weightWarningOf, tileOf,
  hasArtwork, requestArtwork, onArtwork,
} from "../data/catalog.js";
import {
  PRESETS, MIN_WEIGHT, MAX_WEIGHT, DEFAULT_WEIGHT, WEIGHT_STEP,
  normalizeWeight, formatWeight,
} from "../data/weights.js";
import {
  editedWeight, setEditedWeight, chosenVersion, setChosenVersion,
} from "../store/weight-edits.js";
import { isFavorite, toggleFavorite } from "../store/favorites.js";
import { copyText } from "../lib/clipboard.js";
import { saveSvgFile } from "../lib/save-file.js";
import { isDesktop, onLayoutChange } from "./layout.js";
import { initRelated, renderRelated } from "./related-list.js";
import { openWords } from "./words-dialog.js";
import { setPopupBars, dragPopupBars } from "./system-bars.js";
import { setGlyph } from "./glyphs.js";

const CLOSE_MS = 260;           // must match the `sink` animation
const DISMISS_DISTANCE = 96;    // px dragged before release dismisses
const DISMISS_VELOCITY = 0.5;   // px/ms -- a quick flick dismisses sooner
const UPWARD_RESISTANCE = 4;    // dragging above the resting point is damped

let modal = null;
let panel = null;
let scrim = null;
let current = -1;               // the tile on show
let styleAnchor = -1;           // retain the starting design through shared styles
let hintTimer = 0;
let closeTimer = 0;
let copyTimer = 0;
let nameCopyTimer = 0;
let lastFocused = null;
let closing = false;
let desktopLayout = null;
let onSelectIcon = null;
let onSelectRelatedIcon = null;

let dragging = false;
let dragPointer = null;
let dragStartY = 0;
let dragStartedAt = 0;
let dragOffset = 0;

/* Two personalities behind one set of controls: a dismissible sheet on the
 * phone, a permanent inspector pane in the desktop window. Everything below
 * that differs between them branches on this. */
const isSheet = () => !isDesktop();
const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------- what is selected */

/** The weight the tile is shown, copied and saved at, for adjustable icons. */
export const weightOf = (tile) => editedWeight(tileOf(tile), DEFAULT_WEIGHT);

/** The drawing that is copied and saved: a chosen supplied version, or the tile. */
export const artworkOf = (tile) =>
  tileOf(tile) === tile ? chosenVersion(tile) : tile;

/** The SVG file for a tile exactly as the inspector would copy it. */
export function svgFileFor(tile) {
  return buildSvgFile(artworkOf(tile), weightOf(tile));
}

/** The weight to name in a confirmation, or "" when it is the default. */
export function weightLabelFor(tile) {
  const mode = weightModeOf(artworkOf(tile));
  if (mode === "stroke") {
    const weight = weightOf(tile);
    return weight === DEFAULT_WEIGHT ? "" : formatWeight(weight);
  }
  if (mode === "supplied") {
    const version = artworkOf(tile);
    if (version === tileOf(tile)) return "";
    const match = suppliedWeightsOf(tile).find((v) => v.index === version);
    return match ? match.label : "";
  }
  return "";
}

/* ------------------------------------------------------------- feedback */

/* The hint keeps its space at all times and only fades, so a message appearing
 * cannot resize the sheet. It is used for failures only. */
function setHint(message) {
  const hint = $("copy-hint");
  clearTimeout(hintTimer);
  if (!message) {
    hint.classList.remove("modal__hint--shown");
    hint.textContent = "";
    return;
  }
  hint.textContent = message;
  hint.classList.add("modal__hint--shown");
  hintTimer = setTimeout(() => hint.classList.remove("modal__hint--shown"), 3200);
}

/** Copy confirmation belongs only to the icon/action that produced it. */
function resetCopyFeedback() {
  clearTimeout(copyTimer);
  copyTimer = 0;
  $("btn-copy-label").textContent = "Copy SVG";
  $("btn-copy").classList.remove("btn--copied");
  resetNameCopyFeedback();
}

function resetNameCopyFeedback() {
  clearTimeout(nameCopyTimer);
  nameCopyTimer = 0;
  const button = $("btn-copy-name");
  if (!button.classList.contains("name-copy--copied")) return;
  button.classList.remove("name-copy--copied");
  button.setAttribute("aria-label", "Copy name");
  setGlyph(button.querySelector("svg"), "files");
}

function renderFavoriteButton() {
  const button = $("btn-favorite");
  const favorite = isFavorite(getId(current));
  button.setAttribute("aria-pressed", favorite ? "true" : "false");
  $("btn-favorite-label").textContent = favorite ? "Favorited" : "Favorite";
  setGlyph(button.querySelector(".btn__icon"), favorite ? "star-fill" : "star", "btn__icon");
}

/* --------------------------------------------------------------- styles */

/* Outline, Fill, Sharp...: one button per style of this design. Shown on both
   layouts, since the approved Related list leaves these out. */
function renderStyles() {
  const group = $("modal-styles");
  const styles = current === -1 ? [] : stylesOf(current, styleAnchor);
  if (styles.length < 2) {
    group.hidden = true;
    group.innerHTML = "";
    return;
  }
  group.hidden = false;
  group.innerHTML = styles.map(({ label, index }) =>
    '<button class="segmented__option" type="button" data-icon="' + index +
    '" aria-pressed="' + (index === current ? "true" : "false") + '">' +
    escapeHtml(label) + "</button>").join("");
}

/* --------------------------------------------------------------- weight */

function renderPreview() {
  const art = artworkOf(current);
  requestArtwork([art], "preview");
  $("btn-copy").disabled = $("btn-share").disabled = !hasArtwork(art);
  $("modal-preview").innerHTML = renderSvg(art, "", weightOf(current));
  // A supplied version has a name of its own; the tile's name otherwise.
  $("modal-name").textContent = getName(art);
}

function presetButtons(options, chosen) {
  return options.map(({ label, value }) =>
    '<button class="segmented__option" type="button" data-value="' + value +
    '" aria-pressed="' + (value === chosen ? "true" : "false") + '">' +
    escapeHtml(label) + "</button>").join("");
}

/* Everything the weight section shows follows from the tile's current edit,
   so every control calls this after changing it. `typing` leaves the field
   alone while the reader is still entering a number into it. */
function renderWeight({ typing = false } = {}) {
  const section = $("modal-weight");
  const mode = current === -1 ? "fixed" : weightModeOf(artworkOf(current));
  section.hidden = mode === "fixed";
  if (section.hidden) return;

  const presets = $("weight-presets");
  const custom = $("weight-custom");
  const note = $("weight-note");

  if (mode === "supplied") {
    const versions = suppliedWeightsOf(current);
    const chosen = chosenVersion(current);
    presets.innerHTML = presetButtons(
      versions.map((v) => ({ label: v.label, value: v.index })), chosen);
    presets.dataset.mode = "supplied";
    custom.hidden = true;
    $("weight-exact").hidden = true;
    note.textContent = "";
    return;
  }

  const weight = weightOf(current);
  presets.innerHTML = presetButtons(PRESETS, weight);
  presets.dataset.mode = "stroke";
  custom.hidden = false;
  $("weight-exact").hidden = false;

  const slider = $("weight-slider");
  slider.value = String(weight);
  paintSliderFill(slider);
  if (!typing) {
    const field = $("weight-field");
    field.value = formatWeight(weight);
    field.removeAttribute("aria-invalid");
  }
  $("weight-down").disabled = weight <= MIN_WEIGHT;
  $("weight-up").disabled = weight >= MAX_WEIGHT;
  $("weight-reset").disabled = weight === DEFAULT_WEIGHT;
  note.classList.remove("weight__note--error");
  note.textContent = weightWarningOf(artworkOf(current), weight);
}

function paintSliderFill(slider) {
  const ratio = (Number(slider.value) - MIN_WEIGHT) / (MAX_WEIGHT - MIN_WEIGHT);
  slider.style.setProperty("--weight-fill", (ratio * 100).toFixed(2) + "%");
}

/* A new weight for the tile on show: remembered for the session, drawn in the
   preview, used by every copy and save. The grid is left at its default. */
function setWeight(value, options) {
  if (current === -1) return;
  const weight = normalizeWeight(value);
  setEditedWeight(current, weight, weight === DEFAULT_WEIGHT);
  resetCopyFeedback();
  renderPreview();
  renderWeight(options);
}

function setVersion(version) {
  if (current === -1) return;
  setChosenVersion(current, version);
  resetCopyFeedback();
  renderPreview();
  renderWeight();
}

/* Accepts a decimal point or comma, up to two places, within the range. An
   invalid entry keeps the last valid preview, says why, and is put back when
   the field loses focus. */
function readField() {
  const field = $("weight-field");
  const text = field.value.trim().replace(",", ".");
  const value = Number(text);
  if (/^\d*\.?\d{0,2}$/.test(text) && text !== "" && text !== "." &&
      value >= MIN_WEIGHT && value <= MAX_WEIGHT) {
    setWeight(value, { typing: true });
    return true;
  }
  field.setAttribute("aria-invalid", "true");
  const note = $("weight-note");
  note.classList.add("weight__note--error");
  note.textContent = "Enter " + MIN_WEIGHT + " to " + MAX_WEIGHT + ", two decimals at most.";
  return false;
}

function wireWeight() {
  $("weight-presets").addEventListener("click", (event) => {
    const button = event.target.closest("[data-value]");
    if (!button) return;
    const value = Number(button.dataset.value);
    if (event.currentTarget.dataset.mode === "supplied") setVersion(value);
    else setWeight(value);
  });

  const slider = $("weight-slider");
  slider.min = String(MIN_WEIGHT);
  slider.max = String(MAX_WEIGHT);
  slider.step = "0.01";
  slider.addEventListener("input", () => setWeight(Number(slider.value)));
  slider.addEventListener("dblclick", () => setWeight(DEFAULT_WEIGHT));

  $("weight-down").addEventListener("click", () =>
    setWeight(weightOf(current) - WEIGHT_STEP));
  $("weight-up").addEventListener("click", () =>
    setWeight(weightOf(current) + WEIGHT_STEP));
  $("weight-reset").addEventListener("click", () => setWeight(DEFAULT_WEIGHT));

  const field = $("weight-field");
  field.addEventListener("input", readField);
  field.addEventListener("blur", () => renderWeight());
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      field.blur();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      setWeight(weightOf(current) + (event.key === "ArrowUp" ? WEIGHT_STEP : -WEIGHT_STEP));
    }
  });
}

/* --------------------------------------------------------------- render */

function render() {
  renderPreview();
  renderStyles();
  renderWeight();
  renderFavoriteButton();

  const collection = collectionNameOf(current);
  $("modal-collection").textContent = collection;
  renderRelated(current, styleAnchor);

  resetCopyFeedback();
  setHint("");
}

/** Clear anything the drag or a previous close left on the elements. */
function resetPanel() {
  modal.classList.remove("modal--closing");
  panel.style.transition = "";
  panel.style.transform = "";
  scrim.style.transition = "";
  scrim.style.opacity = "";
}

const ACTION_IDS = ["btn-copy", "btn-share", "btn-favorite", "btn-copy-name"];

/** The desktop inspector with nothing picked: the same pane, with an empty
    stage and Related well, and every action disabled. */
function setEmptyState(empty) {
  panel.classList.toggle("modal__panel--empty", empty);
  for (const id of ACTION_IDS) $(id).disabled = empty;
  if (!empty && current !== -1) {
    $("btn-copy").disabled = $("btn-share").disabled = !hasArtwork(artworkOf(current));
  }
  if (!empty) return;
  $("modal-preview").innerHTML = "";
  $("modal-name").textContent = "";
  $("modal-collection").textContent = "";
  renderStyles();
  renderWeight();
  const favorite = $("btn-favorite");
  favorite.setAttribute("aria-pressed", "false");
  $("btn-favorite-label").textContent = "Favorite";
  setGlyph(favorite.querySelector(".btn__icon"), "star", "btn__icon");
  renderRelated(-1);
  resetCopyFeedback();
  setHint("");
}

/* A pick from the Related list. Desktop only -- the list never shows on the
   phone -- and main.js promotes it to the app's global selection. */
function showRelated(index) {
  if (!isDesktop()) return;
  if (onSelectRelatedIcon) onSelectRelatedIcon(index);
  else if (onSelectIcon) onSelectIcon(index);
  else openIcon(index);
}

export function openIcon(index, anchor = tileOf(index)) {
  styleAnchor = anchor;
  clearTimeout(closeTimer);
  closing = false;
  releaseDrag();
  // An exact source opens on its tile, with that version chosen.
  const tile = tileOf(index);
  if (tile !== index) setChosenVersion(tile, index);
  current = tile;

  if (isDesktop()) {
    render();
    setEmptyState(false);
    modal.hidden = false;
    /* Deliberately no focus call: the inspector is not a dialog, and stealing
       focus here would take the arrow keys away from the grid mid-browse. */
    return;
  }

  const reopening = !modal.hidden;
  if (!reopening) lastFocused = document.activeElement;

  render();
  resetPanel();
  modal.hidden = false;
  // The iOS bars dim with the scrim, and the foot takes the sheet's fill.
  setPopupBars("detail", true, { scrim, sheet: panel });
  $("btn-copy").focus({ preventScroll: true });
}

/** Runs once the exit animation has finished (or immediately without one). */
function finishClose() {
  requestArtwork([], "preview");
  modal.hidden = true;
  resetPanel();
  current = -1;
  closing = false;
  resetCopyFeedback();
  setHint("");
  if (lastFocused && lastFocused.isConnected) lastFocused.focus({ preventScroll: true });
  lastFocused = null;
}

export function closeModal() {
  // The desktop pane never leaves; it goes back to its placeholder instead.
  if (isDesktop()) {
    requestArtwork([], "preview");
    current = -1;
    resetCopyFeedback();
    setHint("");
    setEmptyState(true);
    return;
  }

  if (modal.hidden || closing) return;
  closing = true;
  /* A route change can close the sheet while a pointer is still captured.
     Stop accepting drag moves, but keep the current transform so the close
     animation continues from the finger instead of snapping to rest. */
  releaseDrag();
  clearTimeout(closeTimer);

  if (prefersReducedMotion()) {
    finishClose();
    setPopupBars("detail", false);
    return;
  }

  /* The exit is a CSS animation with no `from` keyframe, so it picks up the
   * panel's current transform -- a sheet let go mid-drag carries on down from
   * the finger rather than snapping back first. */
  panel.style.transition = "";
  scrim.style.transition = "";
  modal.classList.add("modal--closing");
  setPopupBars("detail", false, { sheetMs: CLOSE_MS });
  closeTimer = setTimeout(finishClose, CLOSE_MS);
}

/* ------------------------------------------------------------ drag to dismiss */

function dragProgress() {
  const height = panel.offsetHeight || 1;
  return Math.min(1, Math.max(0, dragOffset / height));
}

function onPointerDown(event) {
  if (!isSheet() || closing || event.button > 0) return;
  // Let taps on controls be taps; the rest of the sheet is the drag surface.
  if (event.target.closest("button, input, select, a")) return;

  dragging = true;
  dragPointer = event.pointerId;
  dragStartY = event.clientY;
  dragStartedAt = performance.now();
  dragOffset = 0;

  panel.style.transition = "none";
  scrim.style.transition = "none";
  try {
    panel.setPointerCapture(event.pointerId);
  } catch (error) {
    /* Capture is a nicety; the document-level listeners still finish the drag. */
  }
}

function onPointerMove(event) {
  if (!dragging || event.pointerId !== dragPointer) return;
  const delta = event.clientY - dragStartY;
  // Pulling up past the resting position resists instead of lifting the sheet.
  dragOffset = delta < 0 ? delta / UPWARD_RESISTANCE : delta;
  panel.style.transform = "translateY(" + dragOffset.toFixed(2) + "px)";
  scrim.style.opacity = String((1 - dragProgress()).toFixed(3));
  dragPopupBars("detail", 1 - dragProgress());
}

function onPointerUp(event) {
  if (!dragging || event.pointerId !== dragPointer) return;
  releaseDrag();
  const elapsed = Math.max(performance.now() - dragStartedAt, 1);
  const velocity = dragOffset / elapsed;
  if (dragOffset > DISMISS_DISTANCE || velocity > DISMISS_VELOCITY) {
    closeModal();
    return;
  }
  springBack();
}

function springBack() {
  panel.style.transition = "transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)";
  scrim.style.transition = "opacity 0.3s ease";
  panel.style.transform = "";
  scrim.style.opacity = "";
  dragPopupBars("detail", 1, { ms: 300, easing: "ease" });
}

function releaseDrag() {
  const pointer = dragPointer;
  dragging = false;
  dragPointer = null;
  if (pointer !== null && panel?.hasPointerCapture(pointer)) {
    panel.releasePointerCapture(pointer);
  }
}

function cancelDrag() {
  if (!dragging) return;
  releaseDrag();
  dragOffset = 0;
  springBack();
}

/* -------------------------------------------------------------- actions */

async function handleCopy() {
  const button = $("btn-copy");
  const label = $("btn-copy-label");
  const copiedIcon = current;
  const source = artworkOf(current), weight = weightOf(current);
  const ok = await copyText(svgFileFor(copiedIcon));

  // The clipboard call may finish after the sheet closed or another icon was
  // selected. Never paint that stale result onto the new inspector state.
  if (current !== copiedIcon || closing || artworkOf(current) !== source || weightOf(current) !== weight) return;

  if (!ok) {
    setHint("Could not copy. The browser blocked clipboard access.");
    return;
  }

  // Confirmation is the label plus the button turning green -- nothing is
  // added to or removed from the layout.
  label.textContent = "Copied";
  button.classList.add("btn--copied");
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    if (current !== copiedIcon) return;
    resetCopyFeedback();
  }, 1500);
}

/* The desktop inspector's copy-name button. Copy Name returns only the
   display name. Icon only, so the confirmation is a green checkmark in place
   of the glyph -- the button never changes size. */
async function handleCopyName() {
  const button = $("btn-copy-name");
  const copiedIcon = current;
  const ok = await copyText(getName(artworkOf(copiedIcon)));

  if (current !== copiedIcon || closing) return;
  if (!ok) {
    setHint("Could not copy. The browser blocked clipboard access.");
    return;
  }

  button.classList.add("name-copy--copied");
  button.setAttribute("aria-label", "Copied");
  setGlyph(button.querySelector("svg"), "check-lg");
  clearTimeout(nameCopyTimer);
  nameCopyTimer = setTimeout(() => {
    if (current !== copiedIcon) return;
    resetNameCopyFeedback();
  }, 1500);
}

async function handleShare() {
  // The same file Copy SVG produces, under the approved descriptive filename.
  const savedIcon = current;
  const art = artworkOf(savedIcon);
  const filename = exportFileName(art, weightOf(savedIcon)).replace(/\.svg$/, "");
  const result = await saveSvgFile(filename, svgFileFor(savedIcon));
  if (current !== savedIcon || closing) return;
  if (result === "failed") setHint("Could not save the file.");
  // "canceled" is the user closing the dialog; say nothing.
}

function handleFavorite() {
  const id = getId(current);
  const before = isFavorite(id);
  const after = toggleFavorite(id);
  if (after === before) {
    setHint("Could not save favorites -- browser storage is unavailable.");
    return;
  }
  renderFavoriteButton();
  // The grid redraws itself: toggleFavorite notified the store's listeners.
}

/* The panel claims aria-modal, so focus has to actually stay inside it. */
function trapFocus(event) {
  const focusable = panel.querySelectorAll(
    'button:not([hidden]):not(:disabled), [href], input, select, [tabindex]:not([tabindex="-1"])'
  );
  const visible = Array.from(focusable).filter((el) => el.offsetParent !== null);
  if (visible.length === 0) return;
  const first = visible[0];
  const last = visible[visible.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function initModal(options = {}) {
  modal = $("modal");
  panel = $("modal-panel");
  scrim = $("modal-scrim");
  onSelectIcon = options.onSelectIcon || null;
  onSelectRelatedIcon = options.onSelectRelatedIcon || null;

  panel.addEventListener("pointerdown", onPointerDown);
  panel.addEventListener("pointermove", onPointerMove);
  panel.addEventListener("pointerup", onPointerUp);
  panel.addEventListener("pointercancel", cancelDrag);
  panel.addEventListener("lostpointercapture", cancelDrag);
  // A drag that leaves the panel without capture would otherwise never finish.
  window.addEventListener("pointerup", onPointerUp);

  syncLayout();
  onLayoutChange(syncLayout);
  window.addEventListener("resize", syncLayout);

  setGlyph($("modal-close").querySelector("svg"), "x-lg");
  setGlyph($("btn-copy").querySelector(".btn__icon"), "copy", "btn__icon");
  setGlyph($("btn-share").querySelector(".btn__icon"), "box-arrow-up", "btn__icon");
  setGlyph($("btn-copy-name").querySelector("svg"), "files");
  setGlyph($("weight-down").querySelector("svg"), "dash-lg");
  setGlyph($("weight-up").querySelector("svg"), "plus-lg");
  setGlyph($("weight-reset").querySelector("svg"), "arrow-counterclockwise");

  $("modal-close").addEventListener("click", closeModal);
  onArtwork((indices) => {
    if (current !== -1 && indices.includes(artworkOf(current))) renderPreview();
  });
  $("modal-scrim").addEventListener("click", closeModal);
  $("btn-copy").addEventListener("click", handleCopy);
  $("btn-copy-name").addEventListener("click", handleCopyName);
  $("btn-share").addEventListener("click", handleShare);
  $("btn-favorite").addEventListener("click", handleFavorite);

  $("modal-styles").addEventListener("click", (event) => {
    const button = event.target.closest("[data-icon]");
    if (!button) return;
    const target = Number(button.dataset.icon);
    if (target === current) return;
    if (onSelectIcon) onSelectIcon(target, { styleAnchor });
    else openIcon(target, styleAnchor);
  });

  wireWeight();
  initRelated({ onPick: showRelated });

  /* A hidden developer view: the icon's search words. Deliberately
     undiscoverable -- the caption gets no cursor, hover or pressed state. */
  $("related-title").addEventListener("dblclick", () => {
    if (isDesktop() && current !== -1) openWords(artworkOf(current));
  });

  document.addEventListener("keydown", (event) => {
    // Only the sheet traps keys. On desktop Escape belongs to the search field
    // and the grid, which main.js owns.
    if (!isSheet() || modal.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeModal();
    } else if (event.key === "Tab") {
      trapFocus(event);
    }
  });
}

/* Match the panel's role and visibility to the layout. Called at boot, on
 * ordinary resizes, and after any future explicit runtime layout switch. */
function syncLayout() {
  const desktop = isDesktop();
  const wasDesktop = desktopLayout;
  desktopLayout = desktop;

  if (desktop) {
    clearTimeout(closeTimer);
    closing = false;
    releaseDrag();
    resetPanel();
    modal.hidden = false;
    setPopupBars("detail", false);
    panel.setAttribute("role", "region");
    panel.removeAttribute("aria-labelledby");
    panel.setAttribute("aria-label", "Icon inspector");
    panel.removeAttribute("aria-modal");
    setEmptyState(current === -1);
    renderRelated(current, styleAnchor);
    lastFocused = null;
    return;
  }

  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "modal-name");
  panel.removeAttribute("aria-label");
  setEmptyState(false);
  renderRelated(-1);
  modal.hidden = current === -1;

  if (wasDesktop === true && current !== -1) {
    lastFocused = document.activeElement;
    resetPanel();
    setPopupBars("detail", true, { scrim, sheet: panel });
    $("btn-copy").focus({ preventScroll: true });
  }
}

export const isModalOpen = () => modal && !isDesktop() && !modal.hidden;

/** The tile the inspector is showing, or -1. */
export const shownIcon = () => current;
