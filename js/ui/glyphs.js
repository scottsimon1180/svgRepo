/* The app's own interface glyphs: back chevrons, the star, the gear.
 *
 * They live in js/ICONS_linked.js, the project's linked UI sheet, which turns
 * each block into a <symbol id="icon-NAME">. Glyphs carry no paint of their
 * own, so a rule's `fill` colors them exactly as it colored the sister app's.
 * Icons from the collections never come from here; see data/catalog.js. */

/** Markup for one UI glyph. */
export function glyph(name, className) {
  const cls = className ? ' class="' + className + '"' : "";
  return "<svg" + cls + ' viewBox="0 0 24 24" aria-hidden="true">' +
    '<use href="#icon-' + name + '"></use></svg>';
}

/** Swap a placeholder <svg> for a glyph, keeping `className` if given. */
export function setGlyph(el, name, className) {
  if (!el) return;
  el.outerHTML = glyph(name, className);
}
