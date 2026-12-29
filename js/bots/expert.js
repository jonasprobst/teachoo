// Expert: deals out the unseen cards many times at random (respecting everything that is
// publicly known), plays each option to the end of the round and keeps the best on average.
import { DOG, DRAGON, PHOENIX, rankOf, sumPoints } from '../engine/cards.js';
import { findBombs, beats, identify, isBomb } from '../engine/combos.js';
import { publicWeights } from './plan.js';
import { rate, actionFor, wantsTichu, giveDragon, PARAMS } from './policy.js';
import { rollout, planFor, pack } from './rollout.js';

export const TUNING = { ms: 700, sims: 400, options: 8, prior: 50, tichuAt: 0.56 };
const tuning = (opts) => ({ ...TUNING, ...opts.params, ...(opts.ms && { ms: opts.ms }), ...(opts.sims && { sims: opts.sims }) });
const now = () => performance.now();

/** Deal the unseen cards to the three other players. */
export function guessHands(view, rng) {
  const gone = new Uint8Array(56);
  for (const c of view.hand) gone[c] = 1;
  for (const c of view.played) gone[c] = 1;
  const hands = [[], [], [], []];
  hands[view.seat] = view.hand;
  // Cards we pushed ourselves are still where we sent them unless played.
  view.given?.forEach((c, i) => {
    if (gone[c]) return;
    hands[(view.seat + 1 + i) % 4].push(c);
    gone[c] = 1;
  });
  const pool = [];
  for (let c = 0; c < 56; c++) if (!gone[c]) pool.push(c);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (let d = 1; d < 4; d++) {
    const s = (view.seat + d) % 4;
    while (hands[s].length < view.counts[s]) hands[s].push(pool.pop());
  }
  // Whoever called Tichu probably has the strong cards.
  for (let d = 1; d < 4; d++) {
    const s = (view.seat + d) % 4;
    if (!view.calls[s] || view.out.length) continue;
    const from = hands[(view.seat + 1 + Math.floor(rng() * 3)) % 4];
    if (from === hands[s]) continue;
    const strong = from.findIndex((c) => (c === DRAGON || c === PHOENIX || (c < 52 && rankOf(c) === 14)) && !view.given?.includes(c));
    const weak = hands[s].findIndex((c) => c < 52 && rankOf(c) < 11 && !view.given?.includes(c));
    if (strong >= 0 && weak >= 0) [from[strong], hands[s][weak]] = [hands[s][weak], from[strong]];
  }
  return hands;
}

/** Points matter less than winning the match once somebody can reach 1000. */
function utility(view, diff) {
  const t = view.seat & 1;
  const lead = view.scores[t] - view.scores[1 - t] + diff;
  const high = Math.max(view.scores[0], view.scores[1]) + Math.max(0, Math.abs(diff) / 2);
  if (high >= 1000) return diff + (lead > 0 ? 120 : -120);
  return diff;
}

function baseState(view, W) {
  const trick = view.trick;
  return {
    me: view.seat, W, calls: view.calls, out: view.out, won: view.wonPoints, wish: view.wish,
    turn: view.turn, topSeat: trick ? trick.seat : -1, passes: trick ? trick.passes : 0,
    top: trick ? pack(trick.top, W) : null,
    pot: trick ? sumPoints(trick.plays.flatMap((p) => p.combo.cards)) : 0,
  };
}

/** The situation after `seat` lays `play` (or passes with null). */
function step(view, base, play) {
  const seat = view.seat, st = { ...base };
  const liveAfter = (s) => (s === seat && play ? view.counts[s] - play.len : view.counts[s]) > 0;
  const next = (s) => { for (let i = 1; i <= 4; i++) if (liveAfter((s + i) % 4)) return (s + i) % 4; return s; };
  if (!play) { st.passes++; st.turn = next(seat); return st; }
  if (!liveAfter(seat)) st.out = [...st.out, seat];
  if (st.wish && play.cards.some((c) => c < 52 && rankOf(c) === st.wish)) st.wish = 0;
  if (play.type === 'dog') { const m = (seat + 2) % 4; st.turn = liveAfter(m) ? m : next(m); return st; }
  st.top = pack(play, base.W);
  if (play.cards[0] === PHOENIX && play.len === 1) st.top.k = play.rank;
  st.pot += sumPoints(play.cards);
  st.topSeat = seat;
  st.passes = 0;
  st.turn = next(seat);
  return st;
}

const score = (o) => o.sum / Math.max(1, o.n) + o.bias;

/** Average result of every option over the same set of guessed deals. */
function compare(view, options, rng, opts) {
  const K = tuning(opts), t0 = now(), sims = K.sims;
  const W = publicWeights(view.hand, view.played), base = baseState(view, W);
  let live = options.map((o) => {
    const rest = o.play ? view.hand.filter((c) => !o.play.cards.includes(c)) : view.hand;
    return { ...o, st: o.wait ? base : step(view, base, o.play), plan: planFor(rest, W), bias: o.bias ?? 0, sum: 0, n: 0 };
  });
  for (let i = 0; i < sims; i++) {
    if (i % 4 === 0 && now() - t0 > K.ms) break;
    const guess = guessHands(view, rng);
    const plans = guess.map((h, s) => (s === view.seat ? null : planFor(h, W)));
    for (const o of live) {
      plans[view.seat] = o.plan;
      o.st.hands = plans;
      o.sum += utility(view, rollout(o.st, rng).diff);
      o.n++;
    }
    // drop hopeless options early
    if (i === 24 || i === 60) {
      const top = Math.max(...live.map(score));
      live = live.filter((o) => score(o) > top - (i === 24 ? 45 : 25));
      if (live.length === 1) break;
    }
  }
  return live.reduce((a, b) => (score(b) > score(a) ? b : a));
}

export function expertPlay(view, rng, opts = {}) {
  const rated = rate(view, PARAMS.hard);
  if (rated.length === 1 || rated[0].v > 50) return actionFor(view, rated[0].play, true);
  const K = tuning(opts), best = rated[0].v;
  // Hard's opinion counts for a few points, so near-ties are not decided by luck.
  const options = rated
    .filter((r, i) => i < K.options || !r.play)
    .map((r) => ({ play: r.play, bias: (r.v - best) * K.prior }));
  const pick = compare(view, options, rng, opts);
  return actionFor(view, pick.play, true);
}

export function expertBomb(view, rng, opts = {}) {
  if (!view.trick || view.trick.seat === view.seat) return null;
  const bombs = findBombs(view.hand).filter((b) => beats(b, view.trick.top));
  if (!bombs.length) return null;
  const pick = compare(view, [{ play: null, wait: true }, ...bombs.slice(0, 4).map((b) => ({ play: b }))], rng, opts);
  return pick.play ? { type: 'play', seat: view.seat, cards: pick.play.cards } : null;
}

/** Call Tichu when we go out first in most of the simulated rounds. */
export function expertTichu(view, rng, opts = {}) {
  const m = (view.seat + 2) % 4;
  if (view.calls[m] || view.out.length || view.phase !== 'play') return false;
  const rated = rate(view, PARAMS.hard);
  if (!rated[0].play) return false; // not playing a card yet: decide later
  const v = { ...view, calls: view.calls.map((c, s) => (s === view.seat ? 100 : c)) };
  const W = publicWeights(view.hand, view.played), st = step(v, baseState(v, W), rated[0].play);
  const mine = planFor(view.hand.filter((c) => !rated[0].play.cards.includes(c)), W);
  const K = tuning(opts), t0 = now(), limit = K.ms / 2;
  let first = 0, n = 0;
  const sims = Math.min(200, K.sims);
  for (; n < sims; n++) {
    if (n % 4 === 0 && now() - t0 > limit) break;
    const plans = guessHands(v, rng).map((h, s) => (s === view.seat ? mine : planFor(h, W)));
    st.hands = plans;
    if (rollout(st, rng).first === view.seat) first++;
  }
  return n > 10 && first / n >= K.tichuAt;
}
export { wantsTichu, giveDragon, identify, isBomb, DOG };
