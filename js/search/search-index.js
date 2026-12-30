/* What search looks things up in.
 *
 * Titles are an icon's name and aliases, ready at startup. Keywords are the
 * terms written from the drawings, added once their file has arrived. */

import { count, keywordsOf } from "../data/catalog.js";
import { splitWords, titlesOf } from "../data/icon-model.js";
import { createVocabulary } from "./vocabulary.js";

/** Name and alias words -> the icons having them. */
export let titleWords = null;
let titles = [];

export function buildIndex() {
  titleWords = createVocabulary();
  titles = Array.from({ length: count() }, (_, i) => titlesOf(i));
  titles.forEach((list, i) => {
    for (const title of list) for (const word of title.words) titleWords.add(word, i);
  });
  return { words: titleWords.sort() };
}

export const titlesAt = (i) => titles[i];

/* ----------------------------------------------------------------- keywords */

/* Icons drawn alike share one keyword list and the same terms recur across
 * lists, so words point at terms, terms at lists and lists at icons. For
 * 36,000 icons that is about 22,000 terms in 17,000 lists.
 *
 *   term  { text, words, lists, places }   its place in lists[k] is places[k]
 *   list  { terms, icons } */
let lists = [];
let terms = [];
let termByText = new Map();   // "t shirt" -> term
let listByIcon = new Map();

/** Keyword words -> the numbers of the terms having them. */
export let keywordWords = createVocabulary();

export function buildKeywordIndex() {
  lists = [];
  terms = [];
  termByText = new Map();
  listByIcon = new Map();
  keywordWords = createVocabulary();

  const termByKeyword = new Map();  // as written: "t-shirt"
  const termFor = (keyword) => {
    let term = termByKeyword.get(keyword);
    if (term) return term;
    const words = splitWords(keyword);
    const text = words.join(" ");
    term = termByText.get(text);
    if (!term) {
      term = { text, words, lists: [], places: [] };
      termByText.set(text, term);
      const n = terms.push(term) - 1;
      for (const word of words) keywordWords.add(word, n);
    }
    termByKeyword.set(keyword, term);
    return term;
  };

  const listByKeywords = new Map();
  const total = count();
  for (let i = 0; i < total; i++) {
    const keywords = keywordsOf(i);
    if (!keywords.length) continue;
    let list = listByKeywords.get(keywords);
    if (!list) {
      list = { terms: [...new Set(keywords.map(termFor))], icons: [] };
      list.terms.forEach((term, place) => {
        term.lists.push(list);
        term.places.push(place);
      });
      listByKeywords.set(keywords, list);
      lists.push(list);
    }
    list.icons.push(i);
    listByIcon.set(i, list);
  }
  return { words: keywordWords.sort(), terms: terms.length, lists: lists.length };
}

export const termAt = (n) => terms[n];
export const isTerm = (text) => termByText.has(text);

/** The icon's keyword list, shared by icons drawn alike. */
export const keywordListOf = (i) => listByIcon.get(i);
export const keywordListCount = () => lists.length;
