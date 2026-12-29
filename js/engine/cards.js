// Cards are plain integers 0..55.
//   0..51  normal cards: rank 2..14 (Ace), suit 0..3  ->  (rank - 2) * 4 + suit
//   52 Mah Jong (rank 1), 53 Dog, 54 Phoenix, 55 Dragon
export const MAHJONG = 52, DOG = 53, PHOENIX = 54, DRAGON = 55;
export const DRAGON_RANK = 20;

export const card = (rank, suit) => (rank - 2) * 4 + suit;
export const isNormal = (c) => c < 52;
export const suitOf = (c) => (c < 52 ? c & 3 : -1);
/** Rank used inside combinations. Dog and Phoenix have no rank of their own (0). */
export const rankOf = (c) =>
  c < 52 ? (c >> 2) + 2 : c === MAHJONG ? 1 : c === DRAGON ? DRAGON_RANK : 0;

export function pointsOf(c) {
  if (c < 52) {
    const r = (c >> 2) + 2;
    return r === 5 ? 5 : r === 10 || r === 13 ? 10 : 0;
  }
  return c === DRAGON ? 25 : c === PHOENIX ? -25 : 0;
}
export const sumPoints = (cards) => {
  let s = 0;
  for (const c of cards) s += pointsOf(c);
  return s;
};

const sortKey = (c) =>
  c === DOG ? -2 : c === MAHJONG ? -1 : c === PHOENIX ? 98 : c === DRAGON ? 99 : c;
export const sortCards = (cards) => [...cards].sort((a, b) => sortKey(a) - sortKey(b));

/** Small seedable random generator (mulberry32). */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}
