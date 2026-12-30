/* The inspector's Related list: the icons with most in common with the selected
 * one, most relevant first, from every collection.
 *
 * Search and Related share their scoring (relevance.js). Here both sides are
 * icons, so each is a set of weighted words and the score is how far the two
 * sets agree, from 0 to 1 (their cosine):
 *
 *   names     `battery.low` agrees fully with another `battery.low`, partly
 *             with `battery`. Aliases count too, so `house` agrees with `home`.
 *   keywords  the same, where the terms saying what is drawn weigh most.
 *
 * In both, a rare word weighs more than a common one: two icons that share
 * "github" have more in common than two that share "logo" or "circle".
 *
 * The current tile, its own style switch's siblings and supplied-weight
 * versions are left out: the inspector already offers those. */

import { count, getName, collectionOf, styleOf, stylesOf, isTile } from "../data/catalog.js";
import { tokensFor } from "../data/icon-model.js";
import { both, isStyle, placeWorth, plainness, rarity, shareOf } from "./relevance.js";
import { keywordListOf, keywordListCount, titlesAt, titleWords } from "./search-index.js";

const LIMIT = 60;

/* Keywords describe the drawing itself, so names only support them: `cart` is
 * closer to `shopping.cart` than `shopping.cart.minus` is. */
const NAME_SHARE = 0.3;
/* What each word in a name beyond the icon's own costs its keywords. More than
 * in Search, because a badge adds little to a whole list of keywords. */
const EXTRA_WORD = 0.2;

/* Less than this in common is coincidence, such as two unrelated icons that
 * both sit in a circle. */
const CLOSE = 0.3;

/* The same subject in another style comes right after its own style. */
const OTHER_STYLE = 0.95;

/* Near-equal scores are a tie, settled by collection and then by name. */
const STEPS = 50;

/* ------------------------------------------------------------------- names */

/* Comparing multiplies the weights of both sides, so each brings the square
 * root of the rarity for it to count once. */
const wordWeight = (word) =>
  shareOf(word) * Math.sqrt(rarity(titleWords.having(word).length, count()));

/** A title as weighted words: { weights: word -> weight, length, worth }. */
function weigh({ words, worth }) {
  const weights = new Map(words.map((word) => [word, wordWeight(word)]));
  return { weights, worth, length: Math.hypot(...weights.values()) };
}

/* A label such as "Fill" is a style the icon also goes by, not a name. */
const namesOf = (i) =>
  titlesAt(i).filter(({ words }, at) => at === 0 || !words.every(isStyle)).map(weigh);

/** Icon -> how far its best name agrees with one of the icon's own. */
function compareNames(index) {
  const own = namesOf(index);
  const candidates = new Set();
  for (const { weights } of own) {
    for (const word of weights.keys()) {
      if (!isStyle(word)) for (const i of titleWords.having(word)) candidates.add(i);
    }
  }
  const agreement = new Map();
  for (const i of candidates) {
    let best = 0;
    for (const theirs of namesOf(i)) {
      for (const mine of own) {
        let shared = 0;
        for (const [word, weight] of mine.weights) {
          if (theirs.weights.has(word)) shared += weight * weight;
        }
        best = Math.max(best,
          mine.worth * theirs.worth * shared / (mine.length * theirs.length));
      }
    }
    agreement.set(i, best);
  }
  return agreement;
}

/* ---------------------------------------------------------------- keywords */

const termWeight = (term, place) =>
  placeWorth(place) * Math.sqrt(rarity(term.lists.length, keywordListCount()));

const lengths = new WeakMap();
function lengthOf(list) {
  if (!lengths.has(list)) lengths.set(list, Math.hypot(...list.terms.map(termWeight)));
  return lengths.get(list);
}

/** Keyword list -> how far it agrees with the icon's own. */
function compareKeywords(index) {
  const agreement = new Map();
  const own = keywordListOf(index);
  if (!own) return agreement;
  own.terms.forEach((term, place) => {
    const weight = termWeight(term, place);
    term.lists.forEach((list, at) => {
      agreement.set(list, (agreement.get(list) || 0) + weight * termWeight(term, term.places[at]));
    });
  });
  for (const [list, shared] of agreement) {
    agreement.set(list, shared / (lengthOf(own) * lengthOf(list)));
  }
  return agreement;
}

/* -------------------------------------------------------------------- list */

/** Tile indices related to the active style, most relevant first. */
export function relatedTo(index, styleAnchor) {
  const names = compareNames(index);
  const keywords = compareKeywords(index);
  const skip = new Set(stylesOf(index, styleAnchor).map((style) => style.index));
  skip.add(index);

  const candidates = new Set(names.keys());
  for (const list of keywords.keys()) for (const i of list.icons) candidates.add(i);

  const home = collectionOf(index);
  const style = styleOf(index);
  const ownLength = tokensFor(index).reduce((sum, word) => sum + shareOf(word), 0);
  const related = [];
  for (const i of candidates) {
    if (skip.has(i) || !isTile(i)) continue;
    const score = both(NAME_SHARE * (names.get(i) || 0),
      plainness(tokensFor(i), ownLength, EXTRA_WORD) * (keywords.get(keywordListOf(i)) || 0)) *
      (styleOf(i) === style ? 1 : OTHER_STYLE);
    if (score < CLOSE) continue;
    related.push({
      index: i,
      name: getName(i),
      score: Math.round(STEPS * score),
      away: collectionOf(i) === home ? 0 : 1,
      parts: tokensFor(i).length,
    });
  }
  return related
    .sort((a, b) => b.score - a.score || a.away - b.away || a.parts - b.parts ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .slice(0, LIMIT)
    .map((found) => found.index);
}
