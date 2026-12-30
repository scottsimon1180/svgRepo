/* What Search and Related agree makes a match a good one.
 *
 * Both score names and keywords from 0 to 1 and put the highest first. Search
 * asks how well an icon answers the words typed; Related asks how much two
 * icons have in common. */

/* How sure a perfect name or a perfect keyword match is. Short of 1, so that
 * having both still counts for more. */
const SURE = 0.9;
export const both = (names, keywords) => 1 - (1 - SURE * names) * (1 - SURE * keywords);

/* Keywords are written most defining first: this far down a list, one is worth
 * half the first. */
const HALF_PLACE = 12;
export const placeWorth = (place) => HALF_PLACE / (HALF_PLACE + place);

/* Numbers and styles tell versions of one drawing apart, and some collections
 * put "brand" or "logo" before a name. They hardly make it longer: `home.2.fill`
 * is nearly as plain a home as `home`. */
const STYLE = /^(\d+|fill|filled|outline|sharp|r|s|brand|logo)$/;
const STYLE_SHARE = 0.15;
export const isStyle = (word) => STYLE.test(word);
export const shareOf = (word) => (isStyle(word) ? STYLE_SHARE : 1);

/** What a name's keywords are worth when it has more words than the `asked`
 *  number, since they also describe the badges and frames it spells out. Each
 *  further word costs `cost`. */
export function plainness(name, asked, cost) {
  let extra = -asked;
  for (const word of name) extra += shareOf(word);
  return 1 / (1 + cost * Math.max(0, extra));
}

/** Something few have says more than something thousands have. */
export const rarity = (having, total) => Math.log(1 + total / (1 + having));
