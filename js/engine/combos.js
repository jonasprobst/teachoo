// Recognising, comparing and generating card combinations.
import { MAHJONG, DOG, PHOENIX, DRAGON, DRAGON_RANK, rankOf, suitOf } from './cards.js';

/**
 * A combination: { type, rank, len, cards }
 *   type  dog | single | pair | triple | full | stairs | straight | bomb4 | bombs
 *   rank  what decides which one is higher (trio rank for a full house, top rank for runs)
 *   len   number of cards
 */
export const isBomb = (combo) => combo.type === 'bomb4' || combo.type === 'bombs';

const mk = (type, rank, cards) => ({ type, rank, len: cards.length, cards });

/**
 * Work out what a set of cards is, or null if it is not a combination.
 * `top` is the combination on the table: only a single Phoenix depends on it.
 * When the Phoenix could be read two ways the higher reading is used.
 */
export function identify(cards, top = null) {
  const n = cards.length;
  if (n === 0) return null;
  if (n === 1) {
    const c = cards[0];
    if (c === DOG) return mk('dog', 0, cards);
    if (c === PHOENIX) {
      const onSingle = top && top.type === 'single';
      if (onSingle && top.rank === DRAGON_RANK) return mk('single', 1.5, cards);
      return mk('single', onSingle ? top.rank + 0.5 : 1.5, cards);
    }
    return mk('single', rankOf(c), cards);
  }
  const counts = new Uint8Array(15);
  let ph = 0, suit = -2, distinct = 0, lo = 99, hi = 0, max = 0;
  for (const c of cards) {
    if (c === DOG || c === DRAGON) return null;
    if (c === PHOENIX) { ph = 1; continue; }
    const r = rankOf(c), s = suitOf(c);
    if (counts[r]++ === 0) distinct++;
    if (counts[r] > max) max = counts[r];
    if (r < lo) lo = r;
    if (r > hi) hi = r;
    suit = suit === -2 ? s : suit === s ? s : -1;
  }
  const mj = counts[1] > 0;

  if (n === 2) return distinct === 1 && !mj ? mk('pair', hi, cards) : null;
  if (n === 3 && distinct === 1) return mk('triple', hi, cards);
  if (n === 4 && distinct === 1) return ph ? null : mk('bomb4', hi, cards);
  if (n === 5 && distinct === 2 && !mj) {
    const a = counts[lo], b = counts[hi];
    if (!ph && a + b === 5 && max === 3) return mk('full', a === 3 ? lo : hi, cards);
    if (ph && a === 2 && b === 2) return mk('full', hi, cards);
    if (ph && max === 3) return mk('full', a === 3 ? lo : hi, cards);
    return null;
  }
  // Consecutive pairs
  if (n >= 4 && n % 2 === 0 && !mj && max === 2 && distinct === n / 2 && hi - lo === distinct - 1) {
    return mk('stairs', hi, cards);
  }
  // Straights and straight-flush bombs
  if (n >= 5 && max === 1) {
    if (!ph) {
      if (hi - lo !== n - 1) return null;
      return mk(suit >= 0 ? 'bombs' : 'straight', hi, cards);
    }
    if (hi - lo === n - 1) return mk('straight', hi, cards); // fills a gap
    if (hi - lo === n - 2) {
      // extends an end: above if possible, otherwise below (never as a 1)
      if (hi < 14) return mk('straight', hi + 1, cards);
      return lo > 2 ? mk('straight', hi, cards) : null;
    }
  }
  return null;
}

/** Does combination `a` beat combination `b`? */
export function beats(a, b) {
  if (a.type === 'dog' || b.type === 'dog') return false;
  if (isBomb(a)) {
    if (!isBomb(b)) return true;
    return a.len !== b.len ? a.len > b.len : a.rank > b.rank;
  }
  return a.type === b.type && a.len === b.len && a.rank > b.rank;
}

function group(hand) {
  const by = Array.from({ length: 15 }, () => []);
  let ph = false;
  for (const c of hand) {
    if (c === PHOENIX) ph = true;
    else if (c < 52 || c === MAHJONG) by[rankOf(c)].push(c);
  }
  return { by, ph };
}

/** Every bomb in a hand. */
export function findBombs(hand) {
  const { by } = group(hand);
  const out = [];
  for (let r = 2; r <= 14; r++) if (by[r].length === 4) out.push(mk('bomb4', r, by[r].slice()));
  const has = new Uint8Array(56);
  for (const c of hand) has[c] = 1;
  for (let s = 0; s < 4; s++) {
    for (let lo = 2; lo <= 10; lo++) {
      const run = [];
      for (let r = lo; r <= 14 && has[(r - 2) * 4 + s]; r++) {
        run.push((r - 2) * 4 + s);
        if (run.length >= 5) out.push(mk('bombs', r, run.slice()));
      }
    }
  }
  return out;
}

/**
 * All combinations that may be laid on `top` (null = leading), ignoring the wish.
 * Plays that differ only in which suits are used are listed once, except bombs.
 */
export function generatePlays(hand, top = null) {
  const { by, ph } = group(hand);
  const out = [];
  const want = (type) => !top || top.type === type;
  const minRank = top ? top.rank : 0;

  if (want('single')) {
    for (let r = 1; r <= 14; r++) if (by[r].length && r > minRank) out.push(mk('single', r, [by[r][0]]));
    if (ph && minRank < DRAGON_RANK) out.push(mk('single', top ? minRank + 0.5 : 1.5, [PHOENIX]));
    if (hand.includes(DRAGON) && minRank < DRAGON_RANK) out.push(mk('single', DRAGON_RANK, [DRAGON]));
    if (!top && hand.includes(DOG)) out.push(mk('dog', 0, [DOG]));
  }
  if (want('pair')) {
    for (let r = 2; r <= 14; r++) {
      if (r <= minRank) continue;
      if (by[r].length >= 2) out.push(mk('pair', r, by[r].slice(0, 2)));
      if (ph && by[r].length >= 1) out.push(mk('pair', r, [by[r][0], PHOENIX]));
    }
  }
  if (want('triple')) {
    for (let r = 2; r <= 14; r++) {
      if (r <= minRank) continue;
      if (by[r].length >= 3) out.push(mk('triple', r, by[r].slice(0, 3)));
      if (ph && by[r].length >= 2) out.push(mk('triple', r, [...by[r].slice(0, 2), PHOENIX]));
    }
  }
  if (want('full')) {
    for (let t = 2; t <= 14; t++) {
      if (t <= minRank || by[t].length < 2) continue;
      for (let p = 2; p <= 14; p++) {
        if (p === t || !by[p].length) continue;
        if (by[t].length >= 3) {
          const trio = by[t].slice(0, 3);
          if (by[p].length >= 2) out.push(mk('full', t, [...trio, ...by[p].slice(0, 2)]));
          if (ph) out.push(mk('full', t, [...trio, by[p][0], PHOENIX]));
        }
        // two pairs + Phoenix always counts as the higher trio
        if (ph && by[p].length >= 2 && t > p) {
          out.push(mk('full', t, [...by[t].slice(0, 2), PHOENIX, ...by[p].slice(0, 2)]));
        }
      }
    }
  }
  if (want('stairs')) {
    for (let lo = 2; lo <= 13; lo++) {
      // phase 0: natural pairs only; otherwise the Phoenix completes rank `gap`
      const walk = (r, cards, usedPh) => {
        const pairs = r - lo;
        if (pairs >= 2) {
          const hi = r - 1, n = cards.length;
          if (!top || (n === top.len && hi > minRank)) out.push(mk('stairs', hi, cards.slice()));
          if (top && n >= top.len) return;
        }
        if (r > 14) return;
        if (by[r].length >= 2) walk(r + 1, [...cards, by[r][0], by[r][1]], usedPh);
        if (ph && !usedPh && by[r].length >= 1) walk(r + 1, [...cards, by[r][0], PHOENIX], true);
      };
      walk(lo, [], false);
    }
  }
  if (want('straight')) {
    const seen = new Set();
    const add = (cards) => {
      let combo = identify(cards);
      if (combo && combo.type === 'bombs') {
        // the first suit choice happened to be a straight flush: vary one card
        combo = null;
        for (let i = 0; i < cards.length && !combo; i++) {
          const alt = by[rankOf(cards[i])];
          if (alt.length > 1) {
            const copy = cards.slice();
            copy[i] = alt.find((c) => c !== cards[i]);
            combo = identify(copy);
          }
        }
      }
      if (!combo || combo.type !== 'straight') return;
      if (top && !beats(combo, top)) return;
      let key = combo.rank + ':';
      for (const c of combo.cards) key += (c === PHOENIX ? 'p' : rankOf(c)) + ',';
      if (seen.has(key)) return;
      seen.add(key);
      out.push(combo);
    };
    for (let lo = 1; lo <= 10; lo++) {
      const walk = (r, cards, usedPh) => {
        const n = cards.length;
        if (n >= 5 && (!top || n === top.len)) add(cards);
        if (r > 14 || (top && n >= top.len)) return;
        if (by[r].length) walk(r + 1, [...cards, by[r][0]], usedPh);
        if (ph && !usedPh && r >= 2) walk(r + 1, [...cards, PHOENIX], true);
      };
      walk(lo, [], false);
    }
  }
  if (!top || top.type !== 'dog') {
    for (const b of findBombs(hand)) if (!top || beats(b, top)) out.push(b);
  }
  return out;
}

/** Does this play contain a real card of the wished rank? The Phoenix never counts. */
export const fulfilsWish = (cards, wish) => {
  for (const c of cards) if (c < 52 && (c >> 2) + 2 === wish) return true;
  return false;
};

/** Must a player with this hand, on turn, obey the wish? */
export function wishBinds(hand, top, wish) {
  if (!wish || !fulfilsWish(hand, wish)) return false;
  if (!top) return true; // leading: the single card is always playable
  return generatePlays(hand, top).some((p) => fulfilsWish(p.cards, wish));
}

/**
 * The plays allowed for the player whose turn it is.
 * A bomb on a trick is also allowed "just before" one's turn, so (as the official
 * FAQ explains) it never has to fulfil the wish. A bomb that is led does.
 */
export function legalPlays(hand, top, wish) {
  const all = generatePlays(hand, top);
  if (!wish || !fulfilsWish(hand, wish)) return all;
  const good = all.filter((p) => fulfilsWish(p.cards, wish));
  if (!good.length) return all;
  return top ? all.filter((p) => isBomb(p) || fulfilsWish(p.cards, wish)) : good;
}
