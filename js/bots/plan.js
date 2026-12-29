// Splits a hand into the set of combinations that is cheapest to get rid of.
// Cost of a combination = 1 - (chance that it wins a trick), so the total is
// roughly the number of times somebody else has to give us the lead.
import { MAHJONG, DOG, PHOENIX, DRAGON, DRAGON_RANK, rankOf } from '../engine/cards.js';
import { findBombs, isBomb } from '../engine/combos.js';

export const BOMB_COST = -0.8;

/**
 * Chances of winning a trick, from the cards nobody has shown yet.
 * `unseen[r]` = number of unseen cards per rank 1..14, plus flags for Phoenix and Dragon.
 */
export function makeWeights(unseen, ph, dr, decay = DECAY) {
  const W = { single: new Float64Array(16), pair: new Float64Array(16), triple: new Float64Array(16), full: new Float64Array(16), run: [], stairs: [] };
  let s = ph + dr, p = 0, t = 0;
  for (let r = 14; r >= 1; r--) {
    W.single[r] = decay.single ** s;
    W.pair[r] = decay.pair ** p;
    W.triple[r] = decay.triple ** t;
    W.full[r] = decay.full ** t;
    s += unseen[r];
    if (r > 1) {
      p += unseen[r] >= 2 ? 1 : unseen[r] === 1 && ph ? 0.5 : 0;
      t += unseen[r] >= 3 ? 1 : unseen[r] === 2 && ph ? 0.5 : 0;
    }
  }
  W.phoenix = dr ? 0.62 : 0.72;
  for (let len = 5; len <= 14; len++) {
    const w = new Float64Array(16);
    let n = 0;
    for (let hi = 14; hi >= len; hi--) {
      w[hi] = decay.run ** n;
      let miss = 0;
      for (let r = hi - len + 1; r <= hi; r++) if (!unseen[r]) miss++;
      if (miss === 0) n += 1;
      else if (miss === 1 && ph) n += 0.5;
    }
    W.run[len] = w;
  }
  for (let k = 2; k <= 7; k++) {
    const w = new Float64Array(16);
    let n = 0;
    for (let hi = 14; hi >= k + 1; hi--) {
      w[hi] = decay.stairs ** n;
      let miss = 0;
      for (let r = hi - k + 1; r <= hi; r++) if (unseen[r] < 2) miss += unseen[r] === 1 ? 1 : 2;
      if (miss === 0) n += 1;
      else if (miss === 1 && ph) n += 0.5;
    }
    W.stairs[k] = w;
  }
  return W;
}
export const DECAY = { single: 0.8, pair: 0.78, triple: 0.9, full: 0.85, run: 0.8, stairs: 0.9 };

export function weightOf(W, c) {
  switch (c.type) {
    case 'single': return c.cards[0] === DRAGON ? 1 : c.cards[0] === PHOENIX ? (c.rank < 2 ? 0.05 : W.single[Math.floor(c.rank)]) : W.single[c.rank];
    case 'pair': return W.pair[c.rank];
    case 'triple': return W.triple[c.rank];
    case 'full': return W.full[c.rank];
    case 'straight': return W.run[c.len][c.rank];
    case 'stairs': return W.stairs[c.len / 2][c.rank];
    case 'dog': return 0;
    default: return 1;
  }
}

export function publicWeights(hand, played) {
  const unseen = new Uint8Array(15).fill(4);
  unseen[0] = 0;
  unseen[1] = 1;
  let ph = 1, dr = 1;
  for (const list of [hand, played]) {
    for (const c of list) {
      if (c < 52) unseen[(c >> 2) + 2]--;
      else if (c === MAHJONG) unseen[1] = 0;
      else if (c === PHOENIX) ph = 0;
      else if (c === DRAGON) dr = 0;
    }
  }
  return makeWeights(unseen, ph, dr);
}

// --- search -----------------------------------------------------------------
const cnt = new Int8Array(17);
let W, best, bestSeqs, bestGroups, seqs, hasPh, nodes;

function leaf(seqCost, ph, groups) {
  // groups: Int8 per rank -> size 0..4 of what is left as single/pair/triple/bomb
  let cost = seqCost;
  const singles = [], pairs = [], triples = [];
  for (let r = 1; r <= 14; r++) {
    const g = groups[r];
    if (g === 1) { singles.push(r); cost += 1 - W.single[r]; }
    else if (g === 2) { pairs.push(r); cost += 1 - W.pair[r]; }
    else if (g === 3) { triples.push(r); cost += 1 - W.triple[r]; }
    else if (g === 4) cost += BOMB_COST;
  }
  const out = [];
  if (ph) {
    let d = 1 - W.phoenix, pick = { k: 'single', r: 0 };
    const lowSingle = singles.find((r) => r > 1);
    for (const r of singles) {
      if (r < 2) continue;
      const x = W.single[r] - W.pair[r];
      if (x < d) { d = x; pick = { k: 'pair', r }; }
    }
    for (const r of pairs) {
      const x = W.pair[r] - W.triple[r];
      if (x < d) { d = x; pick = { k: 'triple', r }; }
    }
    if (lowSingle && triples.length) {
      const t = triples[0];
      const x = 1 - W.full[t] - (1 - W.triple[t]) - (1 - W.single[lowSingle]);
      if (x < d) { d = x; pick = { k: 'full3', r: t, p: lowSingle }; }
    }
    if (pairs.length >= 2) {
      const hi = pairs[pairs.length - 1], lo = pairs[0];
      for (const t of hi === pairs[1] ? [hi] : [hi, pairs[1]]) {
        const x = 1 - W.full[t] - (1 - W.pair[t]) - (1 - W.pair[lo]);
        if (x < d) { d = x; pick = { k: 'full2', r: t, p: lo }; }
      }
    }
    cost += d;
    out.push(pick);
    const drop = (a, r) => a.splice(a.indexOf(r), 1);
    if (pick.k === 'pair') { drop(singles, pick.r); pairs.push(pick.r); pairs.sort((a, b) => a - b); }
    if (pick.k === 'triple') { drop(pairs, pick.r); triples.push(pick.r); }
    if (pick.k === 'full3') { drop(triples, pick.r); drop(singles, pick.p); }
    if (pick.k === 'full2') { drop(pairs, pick.r); drop(pairs, pick.p); }
  }
  const fulls = [];
  while (triples.length && pairs.length) {
    const t = triples[0], p = pairs[0];
    const x = 1 - W.full[t] - (1 - W.triple[t]) - (1 - W.pair[p]);
    if (x >= 0) break;
    cost += x;
    fulls.push([triples.shift(), pairs.shift()]);
  }
  if (cost < best - 1e-9) {
    best = cost;
    bestSeqs = seqs.slice();
    bestGroups = { singles, pairs, triples, fulls, bombs: [], ph: ph ? out[0] : null };
    for (let r = 2; r <= 14; r++) if (groups[r] === 4) bestGroups.bombs.push(r);
  }
}

const groups = new Int8Array(17);
function rec(r, cost, ph) {
  while (r <= 14 && cnt[r] === 0) { groups[r] = 0; r++; }
  if (cost - 1.6 >= best || ++nodes > 4000) return;
  if (r > 14) return leaf(cost, ph, groups);

  // straights starting here
  if (r <= 10) {
    let gap = 0, len = 0, k = r;
    for (; k <= 14; k++) {
      if (cnt[k] > 0) len++;
      else if (ph && !gap && k > 1) { gap = k; len++; }
      else break;
    }
    for (let L = len; L >= 5; L--) {
      const hi = r + L - 1, usesPh = gap && gap <= hi;
      if (usesPh && gap === hi && L > 5 && hi < 14 && cnt[hi + 1] > 0) continue;
      for (let i = r; i <= hi; i++) if (i !== gap) cnt[i]--;
      seqs.push(['straight', r, L, usesPh ? gap : 0]);
      rec(r, cost + 1 - W.run[L][hi], ph && !usesPh);
      seqs.pop();
      for (let i = r; i <= hi; i++) if (i !== gap) cnt[i]++;
    }
  }
  // consecutive pairs starting here
  if (r >= 2 && r <= 13) {
    let gap = 0, k = r;
    for (; k <= 14; k++) {
      if (cnt[k] >= 2) continue;
      if (ph && !gap && cnt[k] === 1) { gap = k; continue; }
      break;
    }
    for (let n = Math.min(k - r, 7); n >= 2; n--) {
      const hi = r + n - 1, usesPh = gap && gap <= hi;
      for (let i = r; i <= hi; i++) cnt[i] -= i === gap ? 1 : 2;
      seqs.push(['stairs', r, n, usesPh ? gap : 0]);
      rec(r, cost + 1 - W.stairs[n][hi], ph && !usesPh);
      seqs.pop();
      for (let i = r; i <= hi; i++) cnt[i] += i === gap ? 1 : 2;
    }
  }
  const c = cnt[r];
  groups[r] = c;
  rec(r + 1, cost, ph);
}

const mk = (type, rank, cards) => ({ type, rank, len: cards.length, cards });

function solve(hand) {
  cnt.fill(0);
  hasPh = false;
  let base = 0;
  const by = Array.from({ length: 15 }, () => []);
  const combos = [];
  for (const c of hand) {
    if (c === PHOENIX) hasPh = true;
    else if (c === DRAGON) combos.push(mk('single', DRAGON_RANK, [c]));
    else if (c === DOG) { combos.push(mk('dog', 0, [c])); base += 0.9; }
    else { const r = rankOf(c); cnt[r]++; by[r].push(c); }
  }
  best = Infinity;
  seqs = [];
  nodes = 0;
  rec(1, 0, hasPh);
  const cost = best + base;
  const take = (r, n) => by[r].splice(0, n);
  for (const [t, lo, n, gap] of bestSeqs) {
    const cards = [];
    for (let r = lo; r < lo + n; r++) {
      if (t === 'straight') cards.push(...(r === gap ? [PHOENIX] : take(r, 1)));
      else cards.push(...(r === gap ? [...take(r, 1), PHOENIX] : take(r, 2)));
    }
    const flush = t === 'straight' && !gap && lo > 1 && cards.every((c) => (c & 3) === (cards[0] & 3));
    combos.push(mk(flush ? 'bombs' : t, lo + n - 1, cards));
  }
  const g = bestGroups, p = g.ph;
  for (const r of g.bombs) combos.push(mk('bomb4', r, take(r, 4)));
  if (p?.k === 'single') combos.push(mk('single', 1.5, [PHOENIX]));
  if (p?.k === 'full3') combos.push(mk('full', p.r, [...take(p.r, 3), ...take(p.p, 1), PHOENIX]));
  if (p?.k === 'full2') combos.push(mk('full', p.r, [...take(p.r, 2), PHOENIX, ...take(p.p, 2)]));
  const phFor = (k, r) => (p && p.k === k && p.r === r ? [PHOENIX] : []);
  const group = (k, r, n) => {
    const x = phFor(k, r);
    return [...take(r, n - x.length), ...x];
  };
  for (const [t, q] of g.fulls) combos.push(mk('full', t, [...group('triple', t, 3), ...group('pair', q, 2)]));
  for (const r of g.triples) combos.push(mk('triple', r, group('triple', r, 3)));
  for (const r of g.pairs) combos.push(mk('pair', r, group('pair', r, 2)));
  for (const r of g.singles) combos.push(mk('single', r, take(r, 1)));
  return { cost, combos };
}

export function planHand(hand, weights) {
  if (!hand.length) return { cost: 0, combos: [] };
  W = weights;
  let res = solve(hand);
  if (hand.length >= 5) {
    for (const b of findBombs(hand)) {
      if (b.type !== 'bombs') continue;
      const alt = solve(hand.filter((c) => !b.cards.includes(c)));
      if (alt.cost + BOMB_COST < res.cost) res = { cost: alt.cost + BOMB_COST, combos: [...alt.combos, b] };
    }
  }
  return res;
}
export { isBomb };
