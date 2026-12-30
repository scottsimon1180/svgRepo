/* The inspector's Related list, in the approved order:
 *
 *   1. The same subject and style from other collections, one per collection
 *      first. For a Lucide heart: plain outline hearts from everywhere else.
 *   2. Other styles of that subject: filled hearts, sharp hearts.
 *   3. Related designs: heart.plus, heart.off, heart.pulse.
 *
 * The current tile, its own style switch's siblings and supplied-weight
 * versions are left out: the inspector already offers those. Equally relevant
 * results from the selected icon's collection come first.
 *
 * This is a stand-in built on names only. The approved version ranks reviewed
 * names, aliases and family links, which the importer has yet to produce. */

import {
  count, getName, collectionOf, styleOf, stylesOf, isTile,
} from "../data/catalog.js";
import { tokensFor } from "../data/icon-model.js";

const LIMIT = 60;

/* Words that say how something is drawn rather than what it is. */
const STYLE_WORDS = new Set([
  "fill", "filled", "outline", "line", "sharp", "solid", "regular",
  "bold", "thin", "light", "duotone", "twotone", "round", "rounded",
]);

const subjectWords = (i) => tokensFor(i).filter((word) =>
  !STYLE_WORDS.has(word) && !/^\d+$/.test(word));

const looksFilled = (i) => /fill|solid|sharp|default/i.test(styleOf(i)) ||
  tokensFor(i).some((word) => word === "fill" || word === "filled");

let bySubject = null;   // first subject word -> tile indices

function buildSubjects() {
  bySubject = new Map();
  for (let i = 0; i < count(); i++) {
    if (!isTile(i)) continue;
    const words = subjectWords(i);
    if (!words.length) continue;
    let list = bySubject.get(words[0]);
    if (!list) bySubject.set(words[0], (list = []));
    list.push(i);
  }
}

/** Tile indices related to `index`, best first. */
export function relatedTo(index, styleAnchor) {
  if (!bySubject) buildSubjects();
  const subject = subjectWords(index);
  if (!subject.length) return [];
  const key = subject.join(".");
  const home = collectionOf(index);
  const filled = looksFilled(index);
  const skip = new Set(stylesOf(index, styleAnchor).map((style) => style.index));
  skip.add(index);

  const same = [];
  const otherStyle = [];
  const related = [];
  for (const i of bySubject.get(subject[0]) || []) {
    if (skip.has(i)) continue;
    if (subjectWords(i).join(".") === key) {
      (looksFilled(i) === filled ? same : otherStyle).push(i);
    } else {
      related.push(i);
    }
  }

  /* One per collection leads, so the first row compares collections. */
  const firstPerCollection = (list) => {
    const seen = new Set();
    const lead = [];
    const rest = [];
    for (const i of list) {
      const c = collectionOf(i);
      (seen.has(c) ? rest : lead).push(i);
      seen.add(c);
    }
    return lead.concat(rest);
  };

  const homeFirst = (a, b) =>
    (collectionOf(a) === home ? 0 : 1) - (collectionOf(b) === home ? 0 : 1) ||
    tokensFor(a).length - tokensFor(b).length ||
    (getName(a) < getName(b) ? -1 : getName(a) > getName(b) ? 1 : 0);

  return firstPerCollection(same)
    .concat(firstPerCollection(otherStyle))
    .concat(related.sort(homeFirst))
    .slice(0, LIMIT);
}
