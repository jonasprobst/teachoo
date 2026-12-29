// Rule-of-thumb play for Easy, Medium and Hard. Expert uses Hard's opinion as a starting point.
// Everything here works on a `view` (see viewFor in game.js) and never on the real game state.
import { MAHJONG, DOG, PHOENIX, DRAGON, rankOf, sumPoints } from '../engine/cards.js';
import { legalPlays, findBombs, beats, isBomb, wishBinds, fulfilsWish, identify } from '../engine/combos.js';
import { planHand, publicWeights, makeWeights, weightOf } from './plan.js';

const mate = (s) => (s + 2) % 4;
const without = (hand, cards) => hand.filter((c) => !cards.includes(c));

const STATIC = makeWeights(new Uint8Array([0, 1, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]), 1, 1);
/** Medium judges cards by a fixed table, Hard recounts what is still out. */
export const weightsFor = (view, counting) =>
  counting ? publicWeights(view.hand, view.trick || view.played.length ? view.played : []) : STATIC;

export const PARAMS = {
  medium: { counting: false, hold: 0.55, mateTop: 0.8, points: 0.01, threat: 0.35, tichu: 1.75, grand: 3.1, bombAt: 2, wishSmart: false },
  hard: { counting: true, hold: 0.55, mateTop: 0.8, points: 0.012, threat: 0.35, tichu: 2.05, grand: 2.6, bombAt: 3, wishSmart: true },
};

function situation(view) {
  const me = view.seat, m = mate(me), opp = [(me + 1) % 4, (me + 3) % 4];
  const live = opp.filter((o) => view.counts[o] > 0);
  return {
    me, m, live,
    oppMin: Math.min(14, ...live.map((o) => view.counts[o])),
    nextOpp: view.counts[(me + 1) % 4],
    oppCall: live.some((o) => view.calls[o]) && view.out.length === 0,
    mateCall: view.calls[m] > 0 && view.out.length === 0,
    myCall: view.calls[me] > 0 && view.out.length === 0,
    mateIn: view.counts[m] > 0,
    // partner is already out first: getting out second is worth 200
    chase: view.out.length === 1 && view.out[0] === m,
  };
}

/** Score every legal option (null = pass). Higher is better. */
export function rate(view, p) {
  const S = situation(view);
  const W = weightsFor(view, p.counting);
  const top = view.trick?.top ?? null;
  const hand = view.hand;
  let plays = legalPlays(hand, top, view.wish);
  const all = planHand(hand, W);
  const out = [];
  const pot = view.trick ? sumPoints(view.trick.plays.flatMap((x) => x.combo.cards)) : 0;

  if (!top) {
    // Leading. First look at the plan as a whole.
    const losers = all.combos.filter((c) => !isBomb(c) && weightOf(W, c) < 0.93);
    const finish = losers.length <= 1;
    for (const c of plays) {
      const w = weightOf(W, c), rest = without(hand, c.cards);
      let v = -planHand(rest, W).cost;
      if (!rest.length) v += 100;
      if (isBomb(c)) v -= finish ? 0 : 1;
      else if (c.type === 'dog') {
        v += 0.05;
        if (S.mateCall) v += 3;
        if (S.myCall) v -= 0.8;
        if (S.mateIn && view.counts[S.m] < S.oppMin) v += 0.3;
        if (!S.mateIn) v -= 0.7;
        if (S.oppMin <= 2) v -= 0.3;
        if (finish && rest.length) v -= 1.5;
      } else {
        // Count the lead we keep, but do not burn winners while losers remain.
        v += w - (finish ? -0.6 * w : p.hold * w);
        v += 0.03 * c.len - 0.012 * Math.min(c.rank, 15);
        if (c.len <= 2 && S.oppMin <= c.len) v -= (1 - w) * 0.9;
        if (S.mateCall && c.type === 'single' && c.rank < 10) v += 0.25;
        if (c.cards[0] === MAHJONG) v += 0.1;
        if (c.cards.includes(PHOENIX) && c.len === 1 && rest.length) v -= 0.7;
        if (S.mateIn && view.counts[S.m] === 1 && c.type === 'single' && c.rank < 9 && !S.myCall) v += 0.5;
      }
      out.push({ play: c, v });
    }
  } else {
    const mateTop = view.trick.seat === S.m, mineTop = view.trick.seat === S.me;
    const wTop = weightOf(W, top);
    const danger = !mateTop && (S.oppCall || S.oppMin <= 3);
    if (!wishBinds(hand, top, view.wish)) {
      let v = -all.cost;
      if (mateTop) v += p.mateTop * wTop + (S.mateCall ? 1.5 : 0);
      if (mineTop) v += 5;
      out.push({ play: null, v });
    }
    for (const c of plays) {
      const w = weightOf(W, c), rest = without(hand, c.cards);
      const after = planHand(rest, W);
      let v = -after.cost;
      if (!rest.length) v += 100;
      if (isBomb(c)) {
        if (mineTop) v -= 5;
        // Bombs: only against opponents, and only when it matters.
        const good = !mateTop && (S.oppMin <= p.bombAt || S.oppCall || after.cost < 0.6 || pot >= 25);
        v += good ? 0.9 + 0.5 * (danger ? 1 : 0) + pot * 0.012 : -1.5;
        if (p.counting && mateTop) v -= 1;
        if (S.chase && !mateTop) v += 0.4;
      } else {
        v += w;
        // keep strong cards for when the lead is worth something
        const tempo = Math.min(1, after.cost / 3.2);
        v -= p.hold * w * tempo * (danger ? 0.3 : 1) * (pot >= 15 ? 0.6 : 1);
        v += p.points * pot * w + (danger ? p.threat * w : 0);
        if (c.cards[0] === DRAGON && c.len === 1) v -= 0.008 * (pot + 25) + (after.cost > 1.5 && pot > 5 ? 0.1 : 0);
        if (mateTop) {
          v -= 0.25 + (S.mateCall ? 2.5 : 0);
          if (c.rank >= 11 && !S.myCall) v -= 0.45;
          if (view.counts[S.m] <= 2 && !S.myCall) v -= 0.6;
        }
        v -= 0.01 * Math.min(c.rank, 15);
      }
      out.push({ play: c, v });
    }
  }
  return out.sort((a, b) => b.v - a.v);
}

/** Which rank to ask for with the Mah Jong. 0 = no wish. */
export function chooseWish(view, cards, smart) {
  const rest = without(view.hand, cards);
  const left = new Uint8Array(15).fill(4);
  for (const c of view.hand.concat(view.played)) if (c < 52) left[rankOf(c)]--;
  if (!smart) return left[14] ? 14 : left[13] ? 13 : 0;
  // Ask for the rank we pushed to the opponent on the right: they usually hold it alone.
  const mateCard = view.given && view.given[1] < 52 ? rankOf(view.given[1]) : 0;
  const oppCall = view.calls[(view.seat + 1) % 4] || view.calls[(view.seat + 3) % 4];
  if (oppCall && left[14] && mateCard !== 14) return 14;
  if (view.given && view.given[0] < 52) {
    const r = rankOf(view.given[0]);
    if (r !== mateCard && r !== cards.length) return r;
  }
  let bestR = 0, bestV = -1;
  for (let r = 2; r <= 14; r++) {
    if (!left[r] || r === mateCard) continue;
    const mine = rest.filter((c) => c < 52 && rankOf(c) === r).length;
    const v = r - mine * 2;
    if (v > bestV) { bestV = v; bestR = r; }
  }
  return bestR;
}

const toAction = (view, play, wish) => {
  if (!play) return { type: 'pass', seat: view.seat };
  const a = { type: 'play', seat: view.seat, cards: play.cards };
  if (play.cards.includes(MAHJONG) && wish) a.wish = wish;
  return a;
};

export function playEasy(view, rng) {
  const top = view.trick?.top ?? null;
  const mustPlay = !top || wishBinds(view.hand, top, view.wish);
  const plays = legalPlays(view.hand, top, view.wish).filter((c) => !isBomb(c) || c.len === view.hand.length);
  let pick = null;
  if (!plays.length) {
    pick = mustPlay ? legalPlays(view.hand, top, view.wish)[0] : null;
  } else if (!top) {
    const real = plays.filter((c) => !c.cards.includes(PHOENIX) || c.len > 2);
    const pool = real.length ? real : plays;
    // lowest first, usually the longest combination with that card
    const low = [...pool].sort((a, b) => a.rank - b.rank || b.len - a.len);
    pick = low[Math.floor(rng() * Math.min(3, low.length))];
  } else {
    const mateTop = view.trick.seat === mate(view.seat);
    const low = [...plays].sort((a, b) => a.rank - b.rank);
    if (mustPlay || (rng() > (mateTop ? 0.7 : 0.25))) pick = low[0];
  }
  return toAction(view, pick, view.hand.includes(MAHJONG) ? 2 + Math.floor(rng() * 13) : 0);
}

export function playSmart(view, p) {
  const best = rate(view, p)[0].play;
  return toAction(view, best, best && best.cards.includes(MAHJONG) ? chooseWish(view, best.cards, p.wishSmart) : 0);
}
export const actionFor = (view, play, smart) =>
  toAction(view, play, play && play.cards.includes(MAHJONG) ? chooseWish(view, play.cards, smart) : 0);

/** A bomb out of turn, or null. */
export function bombSmart(view, p) {
  if (!view.trick || view.trick.seat === view.seat) return null;
  const bombs = findBombs(view.hand).filter((b) => beats(b, view.trick.top));
  if (!bombs.length) return null;
  const S = situation(view), W = weightsFor(view, p.counting);
  if (view.trick.seat === S.m) return null;
  const top = view.trick.top;
  const pot = sumPoints(view.trick.plays.flatMap((x) => x.combo.cards));
  const now = planHand(view.hand, W).cost;
  let best = null;
  for (const b of bombs) {
    const after = planHand(without(view.hand, b.cards), W).cost;
    let v = now - after; // bomb is worth 0.8 in hand
    v += 0.35 + pot * 0.012;
    if (after < 0.6) v += 1;
    if (S.oppMin <= p.bombAt) v += 0.8;
    if (S.oppCall && weightOf(W, top) > 0.5) v += 0.6;
    if (view.phase !== 'collect' && !S.oppCall && S.oppMin > 1) v -= p.counting ? 0.35 : 0.2; // others may still beat it
    if (S.mateCall && !S.oppCall) v -= 0.3;
    if (v > 0 && (!best || v > best.v)) best = { b, v };
  }
  return best && { type: 'play', seat: view.seat, cards: best.b.cards };
}

/** Dragon trick: to the opponent who is least likely to profit from it. */
export function giveDragon(view, smart, rng) {
  const a = (view.seat + 1) % 4, b = (view.seat + 3) % 4;
  let to = rng() < 0.5 ? a : b;
  // The last player loses all tricks, so prefer whoever holds more cards.
  if (smart && view.counts[a] !== view.counts[b]) to = view.counts[a] > view.counts[b] ? a : b;
  return { type: 'give', seat: view.seat, to };
}

// --- calls ------------------------------------------------------------------
/** How promising is a full hand? Falls with the number of times we need help. */
export function handStrength(hand, W) {
  const plan = planHand(hand, W);
  let v = 5 - plan.cost;
  if (hand.includes(DRAGON)) v += 0.35;
  if (hand.includes(PHOENIX)) v += 0.35;
  if (hand.includes(DOG)) v -= 0.1;
  v += 0.12 * hand.filter((c) => c < 52 && rankOf(c) === 14).length;
  return v;
}
export function wantsTichu(view, p) {
  const m = mate(view.seat);
  if (view.calls[m] || view.out.length || view.hand.length < 14) return false;
  const S = situation(view);
  if (S.oppCall && !p.counting) return false;
  let need = p.tichu + (S.oppCall ? 0.5 : 0);
  need += Math.min(0.5, (14 - S.oppMin) * 0.08);
  if (view.phase === 'push') need += 0.35;
  return handStrength(view.hand, publicWeights(view.hand, view.played)) >= need;
}
export function grandScore(hand) {
  let v = 0;
  if (hand.includes(DRAGON)) v += 1.3;
  if (hand.includes(PHOENIX)) v += 1.3;
  if (hand.includes(DOG)) v -= 0.4;
  const n = new Uint8Array(15);
  for (const c of hand) if (c < 52) n[rankOf(c)]++;
  v += [0, 0.7, 1.5, 2.3, 3.2][n[14]] + [0, 0.2, 0.55, 1, 2.2][n[13]];
  for (let r = 2; r < 13; r++) if (n[r] >= 3) v += n[r] === 4 ? 1.6 : 0.35;
  if (findBombs(hand).some((b) => b.type === 'bombs')) v += 1.6;
  return v;
}
export const wantsGrand = (view, p) => !view.calls[mate(view.seat)] && grandScore(view.hand) >= p.grand;

// --- pushing ----------------------------------------------------------------
export function pushEasy(view) {
  const normal = view.hand.filter((c) => c < 52);
  return [normal[0], normal[2], normal[1]];
}
export function pushSmart(view, p) {
  const { hand, calls, seat } = view;
  const W = weightsFor(view, p.counting);
  const m = mate(seat);
  const costOf = (gone) => planHand(without(hand, gone), W).cost;
  const mine = calls[seat] > 0, mateCall = calls[m] > 0;
  const strong = 5 - planHand(hand, W).cost;

  // partner first
  let forMate = null, bestV = -Infinity;
  for (const c of hand) {
    const r = c === DRAGON ? 16 : c === PHOENIX ? 17 : c === DOG ? 0 : rankOf(c);
    let v = -costOf([c]);
    if (mateCall) v += c === DOG ? -9 : r * 0.35;
    else if (mine) v += (c === DRAGON || c === PHOENIX ? -3 : 0) + (r > 2 ? r * 0.012 : 0);
    else if (c === DOG) v -= 0.6;
    else if (c === PHOENIX) v -= 0.8;
    else v += r * (strong > 2.2 ? 0.02 : 0.055);
    if (c === MAHJONG) v -= 0.4;
    if (v > bestV) { bestV = v; forMate = c; }
  }
  // then a harmless card for each opponent
  const rest = hand.filter((c) => c !== forMate);
  const oppCalls = calls[(seat + 1) % 4] || calls[(seat + 3) % 4];
  let pick = null;
  bestV = -Infinity;
  for (const a of rest) {
    for (const b of rest) {
      if (a === b) continue;
      let v = -costOf([forMate, a, b]);
      for (const [c, side] of [[a, 0], [b, 1]]) {
        const r = rankOf(c);
        if (c === DRAGON || c === PHOENIX) v -= 4;
        else if (c === MAHJONG) v -= 0.7;
        else if (c === DOG) v += oppCalls ? 1.5 : mateCall ? -0.8 : 0.35;
        else {
          v -= r * 0.05 + (r === 14 ? 0.8 : 0) + (r === 10 || r === 13 || r === 5 ? 0.03 : 0);
          // odd to the right, even to the left: avoids handing out pairs and bombs
          if (r % 2 === side) v -= 0.06;
        }
      }
      if (a < 52 && b < 52 && rankOf(a) === rankOf(b)) v -= 0.05;
      if (v > bestV) { bestV = v; pick = [a, b]; }
    }
  }
  return [pick[0], forMate, pick[1]];
}
export { situation, without, identify, fulfilsWish };
