// Plays many complete bot-only games with random line-ups and checks every step.
//   node tools/soak.js --games 1000
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { newGame, legalFor, canPass, bombsFor } from '../js/engine/game.js';
import { autoPlay } from '../js/engine/driver.js';
import { makeRng } from '../js/engine/cards.js';
import { act, LEVELS } from '../js/bots/bots.js';

const patt = (cards) => cards.map((c) => (c < 52 ? c >> 2 : c)).sort((a, b) => a - b).join();

if (!isMainThread) {
  for (let i = workerData.from; i < workerData.to; i++) {
    const rng = makeRng(i * 7 + 1);
    const levels = [0, 1, 2, 3].map(() => LEVELS[Math.floor(rng() * 4)]);
    const stat = { rounds: 0, actions: 0, slowest: 0, error: null };
    try {
      const g = autoPlay(newGame(i + 1), (v, what) => {
        const t = performance.now();
        const a = act(v, levels[v.seat], what, rng);
        stat.slowest = Math.max(stat.slowest, performance.now() - t);
        return a;
      }, {
        onAction(g, a) {
          stat.actions++;
          // Second opinion next to the engine's own validation: is it on the list of legal plays?
          const ok = a.type === 'play'
            ? [...(g.turn === a.seat ? legalFor(g, a.seat) : []), ...bombsFor(g, a.seat)].some((p) => patt(p.cards) === patt(a.cards))
            : a.type !== 'pass' || canPass(g, a.seat);
          if (!ok) throw new Error('illegal ' + JSON.stringify(a));
          if (g.phase === 'play') {
            const seen = new Set([...g.hands.flat(), ...g.played]);
            if (seen.size !== 56 || g.hands.flat().length + g.played.length !== 56) throw new Error('cards lost');
          }
        },
      });
      stat.rounds = g.log.length;
      g.log.forEach((r, k) => {
        const calls = r.called.reduce((s, c, seat) => s + (r.first === seat ? c : -c), 0);
        if (r.total[0] + r.total[1] !== (r.double ? 200 : 100) + calls) throw new Error('bad score in round ' + (k + 1));
      });
      if (g.phase !== 'gameEnd' || Math.max(...g.scores) < 1000) throw new Error('no proper end');
    } catch (e) {
      stat.error = `game ${i} (${levels}): ${e.message}`;
    }
    parentPort.postMessage(stat);
  }
} else {
  const i = process.argv.indexOf('--games');
  const games = i < 0 ? 1000 : Number(process.argv[i + 1]);
  const n = Math.min(cpus().length, games), t0 = Date.now();
  let done = 0, rounds = 0, actions = 0, slowest = 0;
  const errors = [];
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { from: Math.floor((games * k) / n), to: Math.floor((games * (k + 1)) / n) } });
    w.on('message', (s) => { done++; rounds += s.rounds; actions += s.actions; slowest = Math.max(slowest, s.slowest); if (s.error) errors.push(s.error); });
    w.on('error', no); w.on('exit', ok);
  })));
  console.log(`${done} games, ${rounds} rounds, ${actions} actions, ${errors.length} errors, slowest decision ${slowest.toFixed(0)} ms, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  errors.slice(0, 10).forEach((e) => console.log(e));
  process.exitCode = errors.length ? 1 : 0;
}
