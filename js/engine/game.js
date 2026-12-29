// The rules of the game as a plain, serialisable state plus `apply(state, action)`.
// Seats run in playing order: 0 = human, 1 = to the right, 2 = partner, 3 = to the left.
import { MAHJONG, DOG, PHOENIX, DRAGON, makeRng, shuffle, sortCards, sumPoints } from './cards.js';
import { identify, beats, isBomb, fulfilsWish, wishBinds, legalPlays, findBombs } from './combos.js';

export const TARGET = 1000;
export const partnerOf = (s) => (s + 2) % 4;
export const teamOf = (s) => s & 1;

/** Thrown for any action the rules do not allow. `code` is a key in the strings file. */
export class RuleError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const need = (ok, code) => {
  if (!ok) throw new RuleError(code);
};

export function newGame(seed = (Math.random() * 2 ** 32) >>> 0) {
  const g = { v: 1, seed, round: 0, scores: [0, 0], log: [], phase: 'roundEnd', winner: null };
  startRound(g);
  return g;
}

function startRound(g, deck) {
  g.round++;
  deck ??= shuffle(Array.from({ length: 56 }, (_, i) => i), makeRng(g.seed + g.round * 7919));
  g.phase = 'grand';
  g.hands = [0, 1, 2, 3].map((s) => sortCards(deck.slice(s * 8, s * 8 + 8)));
  g.stock = [0, 1, 2, 3].map((s) => deck.slice(32 + s * 6, 38 + s * 6));
  g.turn = (g.round - 1) % 4; // who speaks first about Grand Tichu
  g.grandLeft = 4;
  g.calls = [0, 0, 0, 0];
  g.hasPlayed = [false, false, false, false];
  g.push = [null, null, null, null]; // cards given: [right, partner, left]
  g.got = [null, null, null, null]; // cards received, from: [right, partner, left]
  g.trick = null;
  g.wish = 0;
  g.won = [[], [], [], []];
  g.played = [];
  g.out = [];
  g.events = [];
  g.result = null;
}

/** Start a round from a fixed 56-card order. Used by tests. */
export function dealFixed(g, deck) {
  g.round--;
  startRound(g, deck);
  return g;
}

export const active = (g, s) => g.hands[s].length > 0;
export function nextActive(g, s) {
  for (let i = 1; i <= 4; i++) if (active(g, (s + i) % 4)) return (s + i) % 4;
  return -1;
}
const note = (g, e) => {
  g.events.push(e);
};

export const canCallTichu = (g, s) =>
  ['push', 'play', 'collect'].includes(g.phase) && !g.calls[s] && !g.hasPlayed[s] && active(g, s);

/** Bombs this seat could throw right now, on turn or not. */
export function bombsFor(g, s) {
  if ((g.phase !== 'play' && g.phase !== 'collect') || !g.trick) return [];
  return findBombs(g.hands[s]).filter((b) => beats(b, g.trick.top));
}

export function legalFor(g, s) {
  if (g.phase !== 'play' || g.turn !== s) return [];
  return legalPlays(g.hands[s], g.trick?.top ?? null, g.wish);
}
export const canPass = (g, s) =>
  g.phase === 'play' && g.turn === s && !!g.trick && !wishBinds(g.hands[s], g.trick.top, g.wish);

/**
 * Actions:
 *   {type:'grand', seat, call}          answer to "Grand Tichu?"
 *   {type:'tichu', seat}                call Tichu
 *   {type:'push', seat, cards:[r,p,l]}  one card each for right, partner, left
 *   {type:'play', seat, cards, wish?}   on turn, or a bomb out of turn
 *   {type:'pass', seat}
 *   {type:'collect'}                    everybody passed: gather the trick
 *   {type:'give', seat, to}             give the Dragon trick to an opponent
 *   {type:'next'}                       deal the next round
 */
export function apply(g, a) {
  const s = a.seat;
  switch (a.type) {
    case 'grand': {
      need(g.phase === 'grand' && g.turn === s, 'err.notYourTurn');
      if (a.call) {
        g.calls[s] = 200;
        note(g, { t: 'call', seat: s, value: 200 });
      }
      g.turn = (s + 1) % 4;
      if (--g.grandLeft === 0) {
        for (let i = 0; i < 4; i++) g.hands[i] = sortCards([...g.hands[i], ...g.stock[i]]);
        g.stock = null;
        g.phase = 'push';
        g.turn = -1;
      }
      break;
    }
    case 'tichu':
      need(canCallTichu(g, s), 'err.tichuLate');
      g.calls[s] = 100;
      note(g, { t: 'call', seat: s, value: 100 });
      break;
    case 'push': {
      need(g.phase === 'push' && !g.push[s], 'err.notNow');
      need(a.cards?.length === 3 && new Set(a.cards).size === 3, 'err.pushThree');
      need(a.cards.every((c) => g.hands[s].includes(c)), 'err.notYourCard');
      g.push[s] = [...a.cards];
      if (g.push.every(Boolean)) {
        for (let i = 0; i < 4; i++) {
          g.got[i] = [1, 2, 3].map((d) => g.push[(i + d) % 4][3 - d]);
        }
        for (let i = 0; i < 4; i++) {
          g.hands[i] = sortCards([...g.hands[i].filter((c) => !g.push[i].includes(c)), ...g.got[i]]);
        }
        g.phase = 'play';
        g.turn = g.hands.findIndex((h) => h.includes(MAHJONG));
      }
      break;
    }
    case 'play':
      play(g, a);
      break;
    case 'pass':
      need(g.phase === 'play' && g.turn === s, 'err.notYourTurn');
      need(g.trick, 'err.mustLead');
      need(!wishBinds(g.hands[s], g.trick.top, g.wish), 'err.wish');
      note(g, { t: 'pass', seat: s });
      g.trick.passes++;
      if (g.trick.passes >= others(g, g.trick.seat)) {
        g.phase = 'collect';
        g.turn = -1;
      } else g.turn = nextActive(g, s);
      break;
    case 'collect':
      need(g.phase === 'collect', 'err.notNow');
      settleTrick(g);
      break;
    case 'give': {
      need(g.phase === 'dragon' && g.turn === s, 'err.notNow');
      need(teamOf(a.to) !== teamOf(s) && a.to >= 0 && a.to < 4, 'err.dragonOpponent');
      note(g, { t: 'give', seat: s, to: a.to });
      takeTrick(g, a.to, s);
      break;
    }
    case 'next':
      need(g.phase === 'roundEnd', 'err.notNow');
      startRound(g);
      break;
    default:
      throw new RuleError('err.notNow');
  }
  return g;
}

const others = (g, seat) => {
  let n = 0;
  for (let i = 0; i < 4; i++) if (i !== seat && active(g, i)) n++;
  return n;
};

/** Returns the error code for a play, or null when it is allowed. */
export function checkPlay(g, s, cards) {
  if (g.phase !== 'play' && g.phase !== 'collect') return 'err.notNow';
  const hand = g.hands[s];
  if (new Set(cards).size !== cards.length || !cards.every((c) => hand.includes(c))) return 'err.notYourCard';
  const top = g.trick?.top ?? null;
  const combo = identify(cards, top);
  if (!combo) return 'err.noCombo';
  const bomb = isBomb(combo);
  if (g.turn !== s && !(bomb && top)) return g.turn === -1 || !bomb ? 'err.notYourTurn' : 'err.bombLead';
  if (top) {
    if (combo.type === 'dog') return 'err.dogLead';
    if (!beats(combo, top)) {
      const same = combo.type === top.type && combo.len === top.len;
      return same || (bomb && isBomb(top)) ? 'err.tooLow' : 'err.wrongType';
    }
  }
  if (bomb && top) return null;
  if (g.wish && !fulfilsWish(cards, g.wish) && wishBinds(hand, top, g.wish)) return 'err.wish';
  return null;
}

function play(g, a) {
  const s = a.seat;
  const err = checkPlay(g, s, a.cards);
  need(!err, err);
  const combo = identify([...a.cards], g.trick?.top ?? null);
  const hasMj = a.cards.includes(MAHJONG);
  need(!a.wish || (hasMj && Number.isInteger(a.wish) && a.wish >= 2 && a.wish <= 14), 'err.badWish');

  g.hands[s] = g.hands[s].filter((c) => !a.cards.includes(c));
  g.hasPlayed[s] = true;
  g.played.push(...a.cards);
  note(g, { t: 'play', seat: s, combo, interrupt: g.turn !== s });
  if (g.wish && fulfilsWish(a.cards, g.wish)) {
    note(g, { t: 'wishDone', seat: s, rank: g.wish });
    g.wish = 0;
  }
  if (hasMj && a.wish) {
    g.wish = a.wish;
    note(g, { t: 'wish', seat: s, rank: a.wish });
  }
  if (!active(g, s)) {
    g.out.push(s);
    note(g, { t: 'out', seat: s, place: g.out.length });
  }

  if (combo.type === 'dog') {
    const p = partnerOf(s);
    if (roundOver(g)) return finishRound(g);
    g.turn = active(g, p) ? p : nextActive(g, p);
    note(g, { t: 'dog', seat: s, to: g.turn });
    return;
  }
  g.trick ??= { plays: [], passes: 0 };
  g.trick.plays.push({ seat: s, combo });
  g.trick.top = combo;
  g.trick.seat = s;
  g.trick.passes = 0;
  g.phase = 'play';
  if (roundOver(g)) {
    if (isDouble(g)) finishRound(g);
    else settleTrick(g);
    return;
  }
  g.turn = nextActive(g, s);
}

const isDouble = (g) => g.out.length === 2 && teamOf(g.out[0]) === teamOf(g.out[1]);
const roundOver = (g) => g.out.length >= 3 || isDouble(g);

function settleTrick(g) {
  const { top, seat } = g.trick;
  if (top.cards[0] === DRAGON) {
    g.phase = 'dragon';
    g.turn = seat;
  } else takeTrick(g, seat, seat);
}

function takeTrick(g, receiver, winner) {
  for (const p of g.trick.plays) g.won[receiver].push(...p.combo.cards);
  note(g, { t: 'trick', seat: winner, to: receiver });
  g.trick = null;
  if (roundOver(g)) return finishRound(g);
  g.phase = 'play';
  g.turn = active(g, winner) ? winner : nextActive(g, winner);
}

function finishRound(g) {
  const first = g.out[0];
  const cards = [0, 0], calls = [0, 0];
  const double = isDouble(g);
  if (double) cards[teamOf(first)] = 200;
  else {
    const last = [0, 1, 2, 3].find((s) => !g.out.includes(s));
    for (let s = 0; s < 4; s++) cards[teamOf(s === last ? first : s)] += sumPoints(g.won[s]);
    cards[1 - teamOf(last)] += sumPoints(g.hands[last]);
  }
  for (let s = 0; s < 4; s++) if (g.calls[s]) calls[teamOf(s)] += s === first ? g.calls[s] : -g.calls[s];
  const total = [cards[0] + calls[0], cards[1] + calls[1]];
  g.scores = [g.scores[0] + total[0], g.scores[1] + total[1]];
  g.result = { double, cards, calls, total, out: [...g.out], scores: [...g.scores] };
  g.log.push({ total, double, scores: [...g.scores], called: [...g.calls], first });
  g.trick = null;
  g.turn = -1;
  const [x, y] = g.scores;
  if (Math.max(x, y) >= TARGET && x !== y) {
    g.phase = 'gameEnd';
    g.winner = x > y ? 0 : 1;
  } else g.phase = 'roundEnd';
}

/**
 * Everything one seat is allowed to know. Bots only ever receive this object,
 * so they have no way to look at another hand.
 */
export function viewFor(g, s) {
  return structuredClone({
    seat: s,
    phase: g.phase,
    round: g.round,
    scores: g.scores,
    hand: g.hands[s],
    counts: g.hands.map((h) => h.length),
    turn: g.turn,
    calls: g.calls,
    hasPlayed: g.hasPlayed,
    trick: g.trick,
    wish: g.wish,
    played: g.played,
    out: g.out,
    wonPoints: g.won.map(sumPoints), // tricks are taken face up, so this is public
    given: g.push[s],
    got: g.got[s],
    pushed: g.push.map(Boolean),
  });
}

export { PHOENIX, DRAGON, DOG, MAHJONG };
