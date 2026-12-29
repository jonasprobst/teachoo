// Decides who has to act next. Shared by the browser and the simulators.
import { apply, viewFor, bombsFor, canCallTichu } from './game.js';

/**
 * The next question to ask, in the order the official FAQ prescribes:
 * after every card played each player may bomb first (in playing order),
 * then the next player takes the ordinary turn.
 * `asked` = seats that already declined to bomb the present trick top.
 */
export function nextRequest(g, asked) {
  switch (g.phase) {
    case 'grand': return { what: 'grand', seat: g.turn };
    case 'push': {
      const s = g.push.findIndex((p) => !p);
      return { what: 'push', seat: s };
    }
    case 'dragon': return { what: 'give', seat: g.turn };
    case 'play':
    case 'collect': {
      if (g.trick) {
        for (let i = 1; i <= 4; i++) {
          const s = (g.trick.seat + i) % 4;
          if (s === g.turn || asked.has(s) || !bombsFor(g, s).length) continue;
          return { what: 'bomb', seat: s };
        }
      }
      return g.phase === 'collect' ? { what: 'collect' } : { what: 'turn', seat: g.turn };
    }
    case 'roundEnd': return { what: 'next' };
    default: return null;
  }
}

/** Key that changes whenever a fresh round of bomb offers is due. */
export const bombKey = (g) =>
  g.trick ? `${g.round}:${g.played.length}:${g.phase === 'collect' ? 'c' : 'p'}` : '';

/**
 * Play a whole game (or round) with bots only.
 * decide(view, what) must return an action, or null for "no" to bomb and tichu questions.
 */
export function autoPlay(g, decide, { rounds = Infinity, maxSteps = 200000, onAction } = {}) {
  let asked = new Set(), key = '', steps = 0;
  const startRound = g.round;
  const run = (a) => { onAction?.(g, a); apply(g, a); };
  let preTichu = -1;
  while (g.phase !== 'gameEnd') {
    if (++steps > maxSteps) throw new Error('game does not end');
    if (g.phase === 'roundEnd' && g.round - startRound + 1 >= rounds) break;
    if (g.phase === 'push' && preTichu !== g.round) {
      preTichu = g.round;
      for (let s = 0; s < 4; s++) askTichu(s);
    }
    const k = bombKey(g);
    if (k !== key) { key = k; asked = new Set(); }
    const q = nextRequest(g, asked);
    if (q.what === 'collect' || q.what === 'next') { run({ type: q.what }); continue; }
    if (q.what === 'turn') askTichu(q.seat);
    const a = decide(viewFor(g, q.seat), q.what);
    if (q.what === 'bomb') {
      asked.add(q.seat);
      if (!a) continue;
    }
    run(a);
  }
  return g;

  function askTichu(s) {
    if (!canCallTichu(g, s)) return;
    const a = decide(viewFor(g, s), 'tichu');
    if (a) run(a);
  }
}
