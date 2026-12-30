/* Derived facts about icons: name tokens and search words. */

import { count, getName, aliasesOf } from "./catalog.js";

let tokensByIcon = null;

/* Names are dot-separated words: "arrow.square.down". ".filled" is its own
 * word and must not be mistaken for ".fill", so names are always compared by
 * whole components, never by substring. */
const tokenize = (name) => name.split(".").filter(Boolean);

export function buildModel() {
  const total = count();
  tokensByIcon = new Array(total);
  for (let i = 0; i < total; i++) tokensByIcon[i] = tokenize(getName(i));
}

export const tokensFor = (i) => tokensByIcon[i];

/** Every searchable word: name components, then each alias's components. */
export function searchWords(i) {
  const aliases = aliasesOf(i);
  if (!aliases.length) return tokensByIcon[i];
  return tokensByIcon[i].concat(...aliases.map(tokenize));
}

/** The same words grouped by source, each listed once, for the hidden view. */
export function searchWordSources(i) {
  const seen = new Set();
  const unseen = (words) => words.filter((word) => {
    if (seen.has(word)) return false;
    seen.add(word);
    return true;
  });
  return {
    name: unseen(tokensByIcon[i]),
    aliases: unseen(aliasesOf(i).flatMap(tokenize)),
  };
}
