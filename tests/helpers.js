import { MAHJONG, DOG, PHOENIX, DRAGON, card, sortCards, rankOf } from '../js/engine/cards.js';
import { newGame } from '../js/engine/game.js';

const RANKS = '23456789TJQKA';
const SUITS = 'abcd';
/** "7a Tb Mj Dog Ph Dr" -> card numbers. A bare rank ("7") takes the next free suit. */
export function cs(text) {
  const used = new Set();
  return text.trim().split(/\s+/).filter(Boolean).map((w) => {
    const special = { Mj: MAHJONG, Dog: DOG, Ph: PHOENIX, Dr: DRAGON }[w];
    let c = special;
    if (c === undefined) {
      const r = RANKS.indexOf(w[0]) + 2;
      if (r < 2) throw new Error('bad card ' + w);
      let s = SUITS.indexOf(w[1]);
      if (!w[1]) s = [0, 1, 2, 3].find((x) => !used.has(card(r, x)));
      c = card(r, s);
    }
    used.add(c);
    return c;
  });
}
export const patternOf = (cards) => cards.map((c) => (c === PHOENIX ? 99 : rankOf(c))).sort((a, b) => a - b).join();

/** A game in the play phase with the given hands and seat `turn` to lead. */
export function setup(hands, turn = 0, extra = {}) {
  const g = newGame(1);
  Object.assign(g, {
    phase: 'play', turn, stock: null, grandLeft: 0, scores: [0, 0],
    hands: hands.map((h) => sortCards(Array.isArray(h) ? h : cs(h))),
    push: [[], [], [], []], got: [[], [], [], []],
  }, extra);
  return g;
}
