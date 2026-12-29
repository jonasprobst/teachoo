// A quick approximate playout of the rest of a round, used by Expert.
// Every hand is cut into combinations once and then played from that plan.
// The hands passed in are guesses; the real hidden cards are never available here.
import { DOG, PHOENIX, DRAGON, rankOf, pointsOf } from '../engine/cards.js';
import { isBomb } from '../engine/combos.js';
import { planHand, weightOf } from './plan.js';

const T = { single: 1, pair: 2, triple: 3, full: 4, stairs: 5, straight: 6, bomb4: 7, bombs: 8, dog: 9 };
const points = (cards) => { let s = 0; for (const c of cards) s += pointsOf(c); return s; };

export function pack(c, W) {
  return { t: T[c.type], k: c.rank, n: c.len, w: weightOf(W, c), p: points(c.cards), c: c.cards, sp: c.len === 1 && c.cards[0] >= 52 ? c.cards[0] : 0 };
}
export const planFor = (hand, W) => planHand(hand, W).combos.map((c) => pack(c, W));

const one = (c, W) => pack({ type: 'single', rank: rankOf(c), len: 1, cards: [c] }, W);
const two = (cs, W) => pack({ type: 'pair', rank: Math.max(rankOf(cs[0]), rankOf(cs[1])), len: 2, cards: cs }, W);

/**
 * st: { me, hands: combo[][], turn, top, topSeat, passes, pot, wish, out, won, calls, W }
 * Returns { diff, first }: round result for my team, and who went out first.
 */
export function rollout(st, rng) {
  const { me, W, calls } = st;
  const H = st.hands.map((h) => h.slice());
  const left = H.map((h) => { let n = 0; for (const c of h) n += c.n; return n; });
  const won = st.won.slice(), out = st.out.slice();
  let { turn, top, topSeat, passes, pot, wish } = st;
  const next = (s) => { for (let i = 1; i <= 4; i++) if (left[(s + i) & 3]) return (s + i) & 3; return s; };
  const live = () => (left[0] > 0) + (left[1] > 0) + (left[2] > 0) + (left[3] > 0);
  const over = () => out.length >= 3 || (out.length === 2 && ((out[0] ^ out[1]) & 1) === 0);

  const gather = () => {
    let to = topSeat;
    if (top.sp === DRAGON) {
      const a = (topSeat + 1) & 3, b = (topSeat + 3) & 3;
      to = left[a] >= left[b] ? a : b;
    }
    won[to] += pot;
    pot = 0;
    turn = left[topSeat] ? topSeat : next(topSeat);
    top = null;
    passes = 0;
  };

  for (let guard = 0; guard < 400; guard++) {
    if (over()) {
      if (top && out.length >= 3) gather();
      break;
    }
    if (top && passes >= live() - (left[topSeat] ? 1 : 0)) { gather(); continue; }
    const s = turn, hand = H[s], m = (s + 2) & 3, r = (s + 1) & 3, l = (s + 3) & 3;
    const oppMin = Math.min(left[r] || 99, left[l] || 99);
    const noOut = out.length === 0;
    let pick = -1;

    if (!top) {
      // --- lead ---
      let losers = 0, loser = -1, lv = 1e9, winner = -1, ww = -1, dog = -1, wished = -1;
      for (let i = 0; i < hand.length; i++) {
        const c = hand[i];
        if (wish && c.k === wish && c.t <= 3) wished = i;
        if (c.sp === DOG) { dog = i; losers++; continue; }
        if (c.t >= 7) { if (ww < 0.1) { ww = 0.1; winner = i; } continue; }
        if (c.w >= 0.9) { if (c.w - c.n * 0.001 > ww) { ww = c.w - c.n * 0.001; winner = i; } continue; }
        losers++;
        let v = c.k - 1.2 * c.n;
        if (c.n <= 2 && oppMin <= c.n) v += 14 * (1 - c.w);
        if (c.sp === PHOENIX) v += 16;
        if (v < lv) { lv = v; loser = i; }
      }
      if (wished >= 0) pick = wished;
      else if (dog >= 0 && left[m] && (losers > 2 || (calls[m] && noOut)) && !(calls[s] && noOut)) pick = dog;
      else if (losers <= 1 && winner >= 0) pick = winner;
      else if (loser >= 0) pick = loser;
      else pick = winner >= 0 ? winner : dog;
    } else {
      // --- follow ---
      const mateTop = topSeat === m;
      let low = -1, lk = 1e9, bomb = -1, losers = 0;
      for (let i = 0; i < hand.length; i++) {
        const c = hand[i];
        if (c.t >= 7) {
          if (top.t < 7 || c.n > top.n || (c.n === top.n && c.k > top.k)) bomb = i;
          continue;
        }
        if (c.w < 0.9) losers++;
        if (c.t !== top.t || c.n !== top.n) continue;
        const k = c.sp === PHOENIX ? (top.sp === DRAGON ? 0 : top.k + 0.5) : c.k;
        if (k > top.k) {
          const ord = c.sp === PHOENIX ? 14.4 : c.k;
          if (ord < lk) { lk = ord; low = i; }
        }
      }
      const callOn = noOut && (calls[r] || calls[l]);
      const danger = !mateTop && topSeat !== s && (callOn || oppMin <= 3);
      const mateCall = noOut && calls[m];
      if (low >= 0) {
        const c = hand[low];
        const wc = c.sp === PHOENIX ? W.single[Math.min(14, Math.floor(top.k))] : c.w;
        let go;
        if (hand.length === 1) go = true;
        else if (mateTop) go = !mateCall && top.k < 11 && top.w < 0.5 && wc < 0.75 && left[m] > 2;
        else if (danger) go = true;
        else if (wc < 0.5) go = true;
        else go = losers <= 2 || pot >= 10 || rng() < 0.55;
        if (wish && c.k === wish) go = true;
        if (go) pick = low;
      }
      if (pick < 0 && low < 0 && !mateTop && top.n <= 2) {
        // break something up for a high card or pair
        let src = -1, sk = 1e9;
        for (let i = 0; i < hand.length; i++) {
          const c = hand[i];
          if (top.t === 1 && (c.t === 2 || c.t === 3) && c.k > top.k && (c.k >= 13 || danger || c.k === wish) && c.c[0] < 52 && c.k < sk) { sk = c.k; src = i; }
          if (top.t === 2 && c.t === 4) {
            const pr = c.c.slice(3), pk = Math.max(rankOf(pr[0]), rankOf(pr[1]));
            if (pk > top.k && c.c[2] < 52 && pk < sk) { sk = pk; src = i; }
          }
        }
        if (src >= 0 && (danger || pot >= 10 || rng() < 0.4)) {
          const c = hand[src];
          hand.splice(src, 1);
          if (top.t === 1) {
            hand.push(one(c.c[0], W));
            const rest = c.c.slice(1);
            if (rest.length === 2) hand.push(two(rest, W));
            else hand.push(rest[0] === PHOENIX ? pack({ type: 'single', rank: 1.5, len: 1, cards: rest }, W) : one(rest[0], W));
            pick = hand.length - 2;
          } else {
            hand.push(pack({ type: 'triple', rank: c.k, len: 3, cards: c.c.slice(0, 3) }, W), two(c.c.slice(3), W));
            pick = hand.length - 1;
          }
        }
      }
      if (pick < 0 && bomb >= 0 && !mateTop && topSeat !== s &&
        (oppMin <= 2 || callOn || pot >= 20 || losers <= 1)) pick = bomb;
    }

    if (pick < 0) { passes++; turn = next(s); continue; }
    const c = hand[pick];
    hand[pick] = hand[hand.length - 1];
    hand.pop();
    left[s] -= c.n;
    if (wish) for (const x of c.c) if (x < 52 && (x >> 2) + 2 === wish) { wish = 0; break; }
    if (!left[s]) out.push(s);
    if (c.sp === DOG) { turn = left[m] ? m : next(m); continue; }
    if (c.sp === PHOENIX) top = { ...c, k: top ? top.k + 0.5 : 1.5, w: top ? W.single[Math.min(14, Math.floor(top.k))] : 0.05 };
    else top = c;
    pot += c.p;
    topSeat = s;
    passes = 0;
    turn = next(s);
  }

  const team = me & 1;
  let diff = 0;
  if (out.length === 2) diff = (out[0] & 1) === team ? 200 : -200;
  else {
    const last = [0, 1, 2, 3].find((s) => !out.includes(s));
    let mine = 0, theirs = 0;
    for (let s = 0; s < 4; s++) {
      const to = s === last ? out[0] : s;
      if ((to & 1) === team) mine += won[s]; else theirs += won[s];
    }
    let h = 0;
    for (const c of H[last] ?? []) h += c.p;
    if ((last & 1) === team) theirs += h; else mine += h;
    diff = mine - theirs;
  }
  for (let s = 0; s < 4; s++) if (calls[s]) diff += ((s & 1) === team ? 1 : -1) * (s === out[0] ? calls[s] : -calls[s]);
  return { diff, first: out[0] };
}
export { isBomb };
