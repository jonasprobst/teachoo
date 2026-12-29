// Match two line-ups against each other on duplicate deals (each deal is played twice
// with the seats swapped), or play full matches to 1000.
//   node tools/arena.js hard medium --rounds 2000
//   node tools/arena.js expert hard --games 200 --ms 60
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { newGame } from '../js/engine/game.js';
import { autoPlay } from '../js/engine/driver.js';
import { makeRng } from '../js/engine/cards.js';
import { act } from '../js/bots/bots.js';
import { PARAMS } from '../js/bots/policy.js';

// "hard:hold=0.3,tichu=2" is Hard with changed parameters (for tuning).
function variant(text) {
  const [level, extra] = text.split(':');
  if (!extra) return { level };
  const params = { ...PARAMS[level === 'medium' ? 'medium' : 'hard'] };
  for (const kv of extra.split(',')) { const [k, v] = kv.split('='); params[k] = Number(v); }
  return { level, params };
}

function playOne(levels, seed, opts, rounds, scores) {
  const rng = makeRng(seed ^ 0x5bd1e995);
  const v2 = levels.map(variant);
  const g = newGame(seed);
  if (scores) g.scores = scores;
  const calls = [0, 0, 0, 0]; // made/failed per team
  autoPlay(g, (v, what) => act(v, v2[v.seat % 2].level, what, rng, { ...opts, ...(v2[v.seat % 2].params && { params: v2[v.seat % 2].params }) }), { rounds });
  for (const r of g.log) r.called.forEach((c, s) => { if (c) calls[(s % 2) * 2 + (r.first === s ? 0 : 1)]++; });
  return { g, calls };
}

if (!isMainThread) {
  const { a, b, from, to, opts, games } = workerData;
  for (let i = from; i < to; i++) {
    const seed = 1000003 * (i + 1);
    const diffs = [];
    const calls = [0, 0, 0, 0];
    let wins = 0;
    for (const swap of [0, 1]) {
      const r = playOne(swap ? [b, a] : [a, b], seed, opts, games ? Infinity : 1);
      const d = r.g.scores[0] - r.g.scores[1];
      diffs.push(swap ? -d : d);
      if (games && (r.g.winner === (swap ? 1 : 0))) wins++;
      r.calls.forEach((c, k) => { calls[swap ? (k + 2) % 4 : k] += c; });
    }
    parentPort.postMessage({ d: (diffs[0] + diffs[1]) / 2, wins, calls });
  }
} else {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : Number(process.argv[i + 1]); };
  const [a, b] = process.argv.slice(2);
  const games = arg('games', 0), rounds = arg('rounds', games ? 0 : 1000);
  const pairs = Math.ceil((games || rounds) / 2);
  const opts = { ms: arg('ms', 0) || undefined, sims: arg('sims', 0) || undefined };
  const start = arg('from', 0), n = Math.min(arg('threads', cpus().length), pairs);
  let sum = 0, sq = 0, k = 0, wins = 0;
  const calls = [0, 0, 0, 0], t0 = Date.now();
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), {
      workerData: { a, b, opts, games: !!games, from: start + Math.floor((pairs * i) / n), to: start + Math.floor((pairs * (i + 1)) / n) },
    });
    w.on('message', (m) => { k++; sum += m.d; sq += m.d * m.d; wins += m.wins; m.calls.forEach((c, j) => { calls[j] += c; }); });
    w.on('error', no); w.on('exit', ok);
  })));
  const mean = sum / k, se = Math.sqrt((sq / k - mean * mean) / k);
  const out = [`${a} vs ${b}: ${k * 2} ${games ? 'games' : 'rounds'}, mean margin ${mean.toFixed(1)} +- ${(1.96 * se).toFixed(1)}`];
  if (games) {
    const p = wins / (k * 2), e = 1.96 * Math.sqrt((p * (1 - p)) / (k * 2));
    out.push(`won ${wins}/${k * 2} = ${(100 * p).toFixed(1)}% +- ${(100 * e).toFixed(1)}`);
  }
  out.push(`calls made/failed ${a} ${calls[0]}/${calls[1]}, ${b} ${calls[2]}/${calls[3]}`, `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(out.join(' | '));
}
