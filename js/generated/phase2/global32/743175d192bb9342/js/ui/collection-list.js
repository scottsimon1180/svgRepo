/* The home screen and desktop sidebar: iOS-style grouped rows. All,
 * Favorites and History first, then one row per collection. */

import { $, formatCount, escapeHtml } from "../lib/dom.js";
import { getName, renderSvg, isTile, stylesOf, requestArtwork, onArtwork } from "../data/catalog.js";
import {
  ALL, FAVORITES, HISTORY, sections, membersOf, tileCountOf,
} from "../data/collections.js";
import { favoriteCount, onFavoritesChanged } from "../store/favorites.js";
import { historyCount, onHistoryChanged } from "../store/history.js";
import { goCategory } from "./router.js";
import { glyph } from "./glyphs.js";

let container = null;
let countCells = new Map();
let rowCells = new Map();
const badges = new Map();
/* The selection survives a repaint. The desktop sidebar marks the list the
   canvas is showing, and rebuilding the rows drops the attribute that carries
   it, so the list remembers which row it is and sets it again. */
let activeList = "";

const GLYPHS = { [ALL]: "grid", [FAVORITES]: "star-fill", [HISTORY]: "clock-history" };

/* A collection's row shows that collection's own heart, so the list doubles
   as a glance at each collection's drawing style. The outline style is
   preferred, so a collection whose default heart is filled does not stand out
   from the rest. Any tile will do if a collection has no heart. */
const SAMPLE_NAME = "heart";
const OUTLINE_STYLES = ["Outline", "Line", "Regular"];
function collectionGlyph(name) {
  const members = membersOf(name);
  let pick = -1;
  for (const i of members) {
    if (!isTile(i)) continue;
    const subject = getName(i).split(".")[0];
    if (subject === SAMPLE_NAME) { pick = i; break; }
    if (pick === -1) pick = i;
  }
  if (pick === -1) return "";
  const outline = stylesOf(pick).find((style) => OUTLINE_STYLES.includes(style.label));
  const index = outline ? outline.index : pick;
  badges.set(index, name);
  return renderSvg(index);
}

function glyphMarkup(name) {
  return GLYPHS[name] ? glyph(GLYPHS[name]) : collectionGlyph(name);
}

function countFor(name) {
  if (name === FAVORITES) return favoriteCount();
  if (name === HISTORY) return historyCount();
  return tileCountOf(name);
}

function paintRows() {
  countCells = new Map();
  rowCells = new Map();

  const chevron = glyph("chevron-right", "row__chevron");
  const parts = [];

  for (const section of sections()) {
    if (section.items.length === 0) continue;

    parts.push('<div class="group">');
    if (section.header) {
      parts.push('<h2 class="group__header">' + escapeHtml(section.header) + "</h2>");
    }
    parts.push('<div class="group__card">');

    for (const name of section.items) {
      const kind = name === FAVORITES ? " row__glyph--star"
        : GLYPHS[name] ? "" : " row__glyph--art";
      parts.push(
        '<button class="row" type="button" data-category="' +
          encodeURIComponent(name) + '">' +
          '<span class="row__glyph' + kind + '">' + glyphMarkup(name) + "</span>" +
          '<span class="row__label">' + escapeHtml(name) + "</span>" +
          '<span class="row__count" data-count-for="' + encodeURIComponent(name) + '">' +
            formatCount(countFor(name)) +
          "</span>" +
          chevron +
        "</button>"
      );
    }

    parts.push("</div></div>");
  }

  container.innerHTML = parts.join("");

  for (const cell of container.querySelectorAll("[data-count-for]")) {
    countCells.set(decodeURIComponent(cell.dataset.countFor), cell);
  }
  for (const row of container.querySelectorAll("[data-category]")) {
    rowCells.set(decodeURIComponent(row.dataset.category), row);
  }
  if (activeList) setActiveCategory(activeList);
}

export function renderCollectionList() {
  container = $("category-groups");
  paintRows();
  onArtwork((indices) => {
    for (const index of indices) {
      const row = rowCells.get(badges.get(index));
      if (row) row.querySelector(".row__glyph").innerHTML = renderSvg(index);
    }
  });
  requestArtwork([...badges.keys()], "sidebar");

  container.addEventListener("click", (event) => {
    const row = event.target.closest("[data-category]");
    if (!row) return;
    goCategory(decodeURIComponent(row.dataset.category));
  });

  // Favorites and History are the only counts that move while the app is open.
  onFavoritesChanged(() => {
    const cell = countCells.get(FAVORITES);
    if (cell) cell.textContent = formatCount(favoriteCount());
  });
  onHistoryChanged(() => {
    const cell = countCells.get(HISTORY);
    if (cell) cell.textContent = formatCount(historyCount());
  });

  $("home-subtitle").textContent = formatCount(tileCountOf(ALL)) + " icons";
}

/**
 * Mark which list the grid is showing. The desktop sidebar draws this as a
 * filled row; the phone list ignores it, since there the list is a screen you
 * have already left by the time a grid is on show.
 */
export function setActiveCategory(name) {
  activeList = name;
  for (const [list, row] of rowCells) {
    if (list === name) row.setAttribute("aria-current", "true");
    else row.removeAttribute("aria-current");
  }
}
