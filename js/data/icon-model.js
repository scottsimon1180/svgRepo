/* Derived facts about icons: name tokens and search words. */

import { count, getName, aliasesOf, keywordsOf, styleAliasesOf } from "./catalog.js";

let tokensByIcon = null;

/* "Counter clockwise" is one word however it is spelled. Left as two, a search
 * for "clockwise" would find the icons that turn the other way. */
const joinWords = (text) => text.replace(/\b(counter|anti)[\s./-]+clockwise\b/g, "$1clockwise");

/* Names are dot-separated words: "arrow.square.down". ".filled" is its own
 * word and must not be mistaken for ".fill", so names are always compared by
 * whole components, never by substring. */
const tokenize = (name) => joinWords(name).split(".").filter(Boolean);

/** The words of a search or a keyword: "t-shirt" and "T shirt" are the same. */
export const splitWords = (text) =>
  joinWords(text.toLowerCase().replace(/['\u2019]/g, "")).split(/[\s./-]+/).filter(Boolean);

export function buildModel() {
  const total = count();
  tokensByIcon = new Array(total);
  for (let i = 0; i < total; i++) tokensByIcon[i] = tokenize(getName(i));
}

export const tokensFor = (i) => tokensByIcon[i];

/** Everything an icon is called: its name, each alias, then the style labels it
 *  also goes by. `worth` is how much a match says next to the name itself. */
export function titlesOf(i) {
  const titles = [{ words: tokensByIcon[i], worth: 1 }];
  for (const alias of aliasesOf(i)) titles.push({ words: tokenize(alias), worth: 0.9 });
  for (const label of styleAliasesOf(i)) titles.push({ words: tokenize(label.toLowerCase()), worth: 0.5 });
  return titles;
}

/** Every searchable word grouped by source, each listed once, for the hidden view. */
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
    keywords: unseen(keywordsOf(i)),
  };
}
