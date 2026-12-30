/* Finding icons and ordering them by relevance.
 *
 * Every word typed has to be answered by the icon's titles (its name and
 * aliases) or by its keywords. Each answer is scored from 0 to 1:
 *
 *   title    how much of the title the search covers. "heart" is all of
 *            `heart`, half of `heart.plus` and a third of `user.love.heart`.
 *   keyword  the same for a keyword, times how early it stands in the list.
 *            The first terms say what the drawing is, later ones what it could
 *            be used for. Short lists count for more: a plain drawing has few
 *            things to say, one with badges has many.
 *
 * Both together beat either alone, so `heart` leads for "heart", and `heart`
 * still comes before `calendar.favorite` for "favorite". An icon scores the
 * average over the words typed, where rare words weigh more than common ones.
 *
 * "Trash can" and "trashcan" are one search. Words like "the" and "icon" are
 * left out. A search that finds nothing is tried once more, reading each word
 * loosely: misspelt, or buried in a longer one. Words no icon has are then
 * left out too.
 *
 * A supplied-weight version (Material's check.bold) shares its tile with the
 * Regular drawing. It appears only when the search names it: "check" finds the
 * tile, "check bold" finds the version. */

import { count, getName, isTile, tileOf, indexOfId } from "../data/catalog.js";
import { splitWords, tokensFor } from "../data/icon-model.js";
import { both, placeWorth, plainness, rarity, shareOf } from "./relevance.js";
import {
  isTerm, keywordListOf, keywordWords, termAt, titlesAt, titleWords,
} from "./search-index.js";

/* A list this much longer than the plainest ones is worth half as much. */
const PLAIN_LIST = 9;
const HALF_LENGTH = 20;

/* Half a name or keyword is worth more than half a match: a shopping cart is
 * still a cart. 1 would be in proportion, 0 would ignore the other half. */
const COVERAGE = 0.65;
/* What each word in a name beyond those typed costs its keywords. */
const EXTRA_WORD = 0.1;

/* Only the last word can be half typed, so the others have to be a keyword's
 * whole word. One or two letters alone start far too many keywords to mean
 * anything, so a search that short has to be a whole word too: "ai", "tv". */
const KEYWORD_PREFIX = 3;

/* Said around a subject, never the subject itself. */
const FILLER = new Set(["an", "the", "of", "with", "for", "and", "icon", "icons"]);

/* Near-equal scores are a tie, so that one design's drawings from different
 * collections stay together and the plainer name goes first. */
const STEPS = 40;

/** The words answering each typed word: { titles, keywords }, word -> quality. */
function answersTo(typed) {
  return typed.map((word, at) => ({
    titles: titleWords.find(word, true),
    keywords: keywordWords.find(word,
      at === typed.length - 1 && (at > 0 || word.length >= KEYWORD_PREFIX)),
  }));
}

const known = (word) => titleWords.having(word).length || keywordWords.having(word).length;

/** The search as typed, then with words joined or split where people write it
 *  both ways: "check mark" and "checkmark", "heading 2" and "heading2". */
function spellings(typed) {
  const found = [typed];
  typed.forEach((word, at) => {
    const next = typed[at + 1];
    if (next && known(word + next)) found.push(typed.toSpliced(at, 2, word + next));
    for (let cut = 2; cut <= word.length - 2; cut++) {
      const halves = [word.slice(0, cut), word.slice(cut)];
      if (isTerm(halves.join(" "))) found.push(typed.toSpliced(at, 1, ...halves));
    }
    const numbered = word.match(/^([a-z]{3,})(\d+)$/);
    if (numbered) found.push(typed.toSpliced(at, 1, numbered[1], numbered[2]));
  });
  return found;
}

/** The answers with every word read loosely, leaving out words no icon has. */
function looseAnswersTo(typed) {
  return answersTo(typed).map(({ titles, keywords }, at) => {
    const word = typed[at];
    const loose = {
      titles: new Map([...titleWords.around(word), ...titles]),
      keywords: new Map([...keywordWords.around(word), ...keywords]),
    };
    if (loose.titles.size || loose.keywords.size) return loose;
    return { titles: titleWords.near(word), keywords: keywordWords.near(word) };
  }).filter(({ titles, keywords }) => titles.size || keywords.size);
}

/** For each typed word, the keyword lists answering it: list -> score. */
function scoreKeywords(answers) {
  const byTerm = new Map();   // term number -> the quality of each typed word
  answers.forEach(({ keywords }, k) => {
    for (const [word, quality] of keywords) {
      for (const n of keywordWords.having(word)) {
        let qualities = byTerm.get(n);
        if (!qualities) byTerm.set(n, qualities = new Array(answers.length).fill(0));
        if (quality > qualities[k]) qualities[k] = quality;
      }
    }
  });

  const scores = answers.map(() => new Map());
  for (const [n, qualities] of byTerm) {
    const { words, lists, places } = termAt(n);
    const covered = Math.min(1, qualities.filter(Boolean).length / words.length) ** COVERAGE;
    lists.forEach((list, at) => {
      const length = HALF_LENGTH / (HALF_LENGTH + Math.max(0, list.terms.length - PLAIN_LIST));
      const worth = covered * placeWorth(places[at]) * length;
      qualities.forEach((quality, k) => {
        if (quality * worth > (scores[k].get(list) || 0)) scores[k].set(list, quality * worth);
      });
    });
  }
  return scores;
}

/** For each typed word, how well the icon's best title answers it. Fills
 *  `best`; both arrays are the caller's, as this runs for every match. */
function scoreTitles(index, answers, best, qualities) {
  best.fill(0);
  for (const { words, worth } of titlesAt(index)) {
    qualities.fill(0);
    let covered = 0;
    let whole = 0;
    for (let at = 0; at < words.length; at++) {
      const word = words[at];
      let answered = false;
      // "picture.in.picture" is not all about pictures: count a word once.
      if (words.indexOf(word) === at) {
        for (let k = 0; k < answers.length; k++) {
          const quality = answers[k].titles.get(word);
          if (!quality) continue;
          answered = true;
          if (quality > qualities[k]) qualities[k] = quality;
        }
      }
      // A number or style that was typed matters as much as any word.
      whole += answered ? 1 : shareOf(word);
      if (answered) covered++;
    }
    if (!covered) continue;
    const coverage = worth * (covered / whole) ** COVERAGE;
    for (let k = 0; k < best.length; k++) best[k] = Math.max(best[k], qualities[k] * coverage);
  }
}

/** Score every icon in `allowed` that answers all the typed words. */
function match(answers, allowed) {
  if (!answers.length) return [];
  const keywordScores = scoreKeywords(answers);

  // Look no further than the icons having the rarest word.
  const holders = answers.map(({ titles }, k) => {
    const icons = new Set();
    for (const word of titles.keys()) for (const i of titleWords.having(word)) icons.add(i);
    for (const list of keywordScores[k].keys()) for (const i of list.icons) icons.add(i);
    return icons;
  });
  const weights = holders.map((icons) => rarity(icons.size, count()));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const rarest = holders.reduce((a, b) => (b.size < a.size ? b : a));

  const matches = [];
  const titles = new Float64Array(answers.length);
  const spare = new Float64Array(answers.length);
  for (const index of rarest) {
    if (!allowed.has(tileOf(index)) || !holders.every((icons) => icons.has(index))) continue;
    const list = keywordListOf(index);
    scoreTitles(index, answers, titles, spare);
    const parts = tokensFor(index);
    const plain = plainness(parts, answers.length, EXTRA_WORD);
    let score = 0;
    for (let k = 0; k < answers.length; k++) {
      const keywords = plain * (keywordScores[k].get(list) || 0);
      score += weights[k] * Math.log(both(titles[k], keywords));
    }
    matches.push({
      index,
      name: getName(index),
      score: Math.round(STEPS * Math.exp(score / total)),
      parts: parts.length,
    });
  }
  return matches;
}

/** Most relevant first, then the plainest names. */
function compare(a, b) {
  return b.score - a.score || a.parts - b.parts || a.name.length - b.name.length ||
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

/**
 * Filter `pool` (icon indices) by `raw`, most relevant first.
 * Returns { results, usedFallback }.
 */
export function search(raw, pool) {
  const allowed = pool instanceof Set ? pool : new Set(pool);

  // Only an explicit collection/stem.svg lookup can use a filename-only
  // exception. It must still respect the current collection or list.
  const file = String(raw).trim().toLowerCase().match(/^([\w-]+\/[\w.]+)\.svg$/);
  if (file) {
    const i = indexOfId(file[1]);
    return { results: i >= 0 && allowed.has(tileOf(i)) ? [i] : [], usedFallback: false };
  }
  const words = splitWords(String(raw || ""));
  if (words.length === 0) return { results: Array.from(pool).filter(isTile), usedFallback: false };
  const subject = words.filter((word) => !FILLER.has(word));
  const typed = subject.length ? subject : words;

  const best = new Map();
  for (const spelling of spellings(typed)) {
    for (const found of match(answersTo(spelling), allowed)) {
      if (found.score > (best.get(found.index)?.score ?? -1)) best.set(found.index, found);
    }
  }
  let matches = [...best.values()];
  let usedFallback = false;
  if (matches.length === 0) {
    matches = match(looseAnswersTo(typed), allowed);
    usedFallback = matches.length > 0;
  }

  /* A version whose tile matched too adds nothing the tile does not show. */
  const matched = new Set(matches.map((found) => found.index));
  const results = matches
    .filter(({ index }) => isTile(index) || !matched.has(tileOf(index)))
    .sort(compare)
    .map((found) => found.index);
  return { results, usedFallback };
}
