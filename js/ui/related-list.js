/* The inspector's Related list. Desktop only: the phone sheet has no room for
 * it and nothing inside it may change its height.
 *
 * One list across every collection, whatever the main grid is showing, most
 * relevant first. js/search/related.js decides the order and where it ends.
 *
 * Picking a symbol here delegates to main.js, which makes it the app-wide
 * selection and synchronizes the category, grid and inspector panes. */

import { $, escapeHtml } from "../lib/dom.js";
import { getName, collectionNameOf, renderSvg, requestArtwork, onArtwork } from "../data/catalog.js";
import { relatedTo } from "../search/related.js";
import { isDesktop } from "./layout.js";
import { autohideScrollbar } from "./overlay-scrollbar.js";

function tiles(indices) {
  return indices.map((index) => {
    // Tiles from several collections look alike; the tooltip says whose.
    const name = escapeHtml(getName(index) + " · " + collectionNameOf(index));
    return (
      '<button class="related__tile" type="button" data-icon="' + index +
      '" aria-label="' + name + '" title="' + name + '">' +
      renderSvg(index) + "</button>"
    );
  }).join("");
}

/* What the list is currently showing. `relatedTo` is a pure function of the
   icon, so the same icon at the same width always yields the same tiles: a
   caller that asks for them again -- syncLayout runs on every resize event --
   would rebuild hundreds of inline SVGs, throw away the reader's scroll
   position, and drop focus, all to redraw what is already there. */
let drawnFor = -1;
let drawnDesktop = null;
let drawnAnchor;

/** Show the list for `index`, an empty well for -1, and nothing on the phone. */
export function renderRelated(index, styleAnchor) {
  const desktop = isDesktop();
  if (index === drawnFor && desktop === drawnDesktop && styleAnchor === drawnAnchor) return;
  drawnAnchor = styleAnchor;
  drawnFor = index;
  drawnDesktop = desktop;

  const section = $("modal-related");
  if (!desktop || index === -1) requestArtwork([], "related");
  if (!desktop) {
    section.hidden = true;
    return;
  }
  if (index === -1) {
    $("related-list").innerHTML = "";
    $("related-count").textContent = "";
    section.hidden = false;
    return;
  }

  // Checked before the tiles are replaced, while the one pressed still has it.
  const hadFocus = section.contains(document.activeElement);
  const shown = relatedTo(index, styleAnchor);

  $("related-list").innerHTML = tiles(shown);
  requestArtwork(shown, "related");
  $("related-count").textContent = shown.length.toLocaleString();
  section.hidden = shown.length === 0;
  $("related-scroll").scrollTop = 0;

  /* A tile picked from the keyboard is replaced along with the rest, which
     would drop focus back to the top of the document. Keep it in the list. */
  if (hadFocus && !section.hidden) {
    section.querySelector(".related__tile").focus({ preventScroll: true });
  }
}

/** The keywords arrived after the list was drawn, so work it out again. */
export function refreshRelated() {
  if (drawnFor === -1 || !drawnDesktop) return;
  const index = drawnFor;
  drawnFor = -1;
  renderRelated(index, drawnAnchor);
}

export function initRelated({ onPick }) {
  onArtwork((indices) => {
    if (drawnFor === -1 || !drawnDesktop) return;
    const arrived = new Set(indices);
    for (const tile of $("related-list").children) {
      const i = Number(tile.dataset.icon);
      if (arrived.has(i)) tile.innerHTML = renderSvg(i);
    }
  });
  const section = $("modal-related");
  autohideScrollbar($("related-scroll"));
  section.addEventListener("click", (event) => {
    const tile = event.target.closest(".related__tile");
    if (tile) onPick(Number(tile.dataset.icon));
  });
}
