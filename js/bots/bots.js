// Entry point for all bots: act(view, level, what, rng) -> action or null.
import { MAHJONG, makeRng } from '../engine/cards.js';
import * as P from './policy.js';
import { expertPlay, expertBomb, expertTichu } from './expert.js';

export const LEVELS = ['easy', 'medium', 'hard', 'expert'];

/**
 * what: 'grand' | 'tichu' | 'push' | 'turn' | 'bomb' | 'give'
 * For 'tichu' and 'bomb' null means "no thanks". `opts.ms` caps Expert's thinking time.
 */
export function act(view, level, what, rng = Math.random, opts = {}) {
  const seat = view.seat;
  const p = opts.params ?? (level === 'medium' ? P.PARAMS.medium : P.PARAMS.hard);
  const easy = level === 'easy';
  switch (what) {
    case 'grand':
      return { type: 'grand', seat, call: !easy && P.wantsGrand(view, p) };
    case 'tichu':
      if (easy || view.hasPlayed[seat] || view.calls[seat]) return null;
      if (level === 'expert' && view.phase !== 'push') return expertTichu(view, rng, opts) ? { type: 'tichu', seat } : null;
      return P.wantsTichu(view, p) ? { type: 'tichu', seat } : null;
    case 'push':
      return { type: 'push', seat, cards: easy ? P.pushEasy(view) : P.pushSmart(view, p) };
    case 'turn':
      if (easy) return P.playEasy(view, rng);
      return level === 'expert' ? expertPlay(view, rng, opts) : P.playSmart(view, p);
    case 'bomb':
      if (easy) return null;
      return level === 'expert' ? expertBomb(view, rng, opts) : P.bombSmart(view, p);
    case 'give':
      return P.giveDragon(view, !easy, rng);
    default:
      throw new Error('unknown request ' + what);
  }
}
export { MAHJONG, makeRng };
