/* The distinct words of an index, and how well each one answers a typed word.
 *
 * Every answer is a Map of word -> quality, from 1 for the word itself down to
 * a guess at what was meant. Words are also kept sorted, so a binary search
 * finds the whole run starting with a prefix whatever the library size. */

const PLURAL = 0.85;     // "dogs" for dog
const MISSPELT = 0.6;    // "calender" for calendar
const UNFINISHED = 0.5;  // "cale" for calendar, less for rarer words
const LONGER = 0.2;      // "dog" for dogecoin: already a word, so rarely meant
const INSIDE = 0.3;      // "shape" for squareshape

/* Words of their own, not several of something. */
const NOT_PLURAL = new Set(["news", "glasses", "shorts", "pants", "goods"]);

/** The singular forms "berries", "boxes" and "dogs" could have. */
function singulars(word) {
  if (word.length < 4 || !/[^s]s$/.test(word) || NOT_PLURAL.has(word)) return [];
  const forms = [word.slice(0, -1)];
  if (word.endsWith("ies")) forms.push(word.slice(0, -3) + "y");
  else if (word.endsWith("es")) forms.push(word.slice(0, -2));
  return forms;
}

/** Letters added, dropped, changed or swapped with a neighbor between two
 *  words. Stops counting once past `limit`. */
function typos(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    if (Math.min(...row) > limit) return limit + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

export function createVocabulary() {
  const postings = new Map();   // word -> what has it, ascending
  let sorted = [];

  /** First position in `sorted` at or after `target`. */
  function lowerBound(target) {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /* Among several candidates the word more icons have is the likelier one:
   * "cam" means camera before camel. */
  function share(words, quality) {
    const most = Math.log(1 + Math.max(...words.map((word) => postings.get(word).length)));
    return words.map((word) =>
      [word, quality * (0.5 + 0.5 * Math.log(1 + postings.get(word).length) / most)]);
  }

  return {
    add(word, n) {
      const list = postings.get(word);
      if (list === undefined) postings.set(word, [n]);
      // Words repeat within a name ("square.on.square"); store each once.
      else if (list[list.length - 1] !== n) list.push(n);
    },
    sort() {
      sorted = Array.from(postings.keys()).sort();
      return sorted.length;
    },
    having: (word) => postings.get(word) || [],

    /** Words that answer `typed`. An unfinished one also finds what it starts. */
    find(typed, unfinished) {
      const starts = [];
      if (unfinished) {
        for (let i = lowerBound(typed); i < sorted.length && sorted[i].startsWith(typed); i++) {
          if (sorted[i] !== typed) starts.push(sorted[i]);
        }
      }
      const found = new Map(share(starts, postings.has(typed) ? LONGER : UNFINISHED));
      for (const word of singulars(typed)) if (postings.has(word)) found.set(word, PLURAL);
      if (postings.has(typed)) found.set(typed, 1);
      return found;
    },
    /** Words with `typed` buried inside them. */
    around(typed) {
      if (typed.length < 3) return new Map();
      return new Map(share(sorted.filter((word) => word.includes(typed)), INSIDE));
    },
    /** The nearest spellings: one slip, or two in a long word that starts
     *  right. The first letter is seldom the wrong one. */
    near(typed) {
      if (typed.length < 4) return new Map();
      const near = (limit, words) => words.filter((word) =>
        word.length > 2 && typos(typed, word, limit) <= limit);
      const sameStart = sorted.filter((word) => word[0] === typed[0]);
      let close = near(1, sameStart);
      if (!close.length) close = near(1, sorted);
      if (!close.length && typed.length >= 8) close = near(2, sameStart);
      return new Map(share(close, MISSPELT));
    },
  };
}
