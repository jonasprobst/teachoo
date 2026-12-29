// Asks the bots for a decision, in a worker when possible.
import { act } from '../bots/bots.js';

let worker = null, nextId = 1;
const waiting = new Map();
try {
  worker = new Worker(new URL('../bots/worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data); };
  worker.onerror = () => { worker = null; for (const f of [...waiting.values()]) f({ error: 'worker' }); };
} catch { worker = null; }

/** Always resolves with a legal action (or null): if the worker fails or hangs, Hard answers here. */
export function ask(view, level, what) {
  const here = () => act(view, level === 'expert' ? 'hard' : level, what);
  if (!worker) return Promise.resolve().then(() => act(view, level, what, Math.random, { ms: 250 }));
  return new Promise((ok) => {
    const id = nextId++;
    const done = (r) => {
      clearTimeout(timer);
      waiting.delete(id);
      ok(r.error ? here() : r.action);
    };
    const timer = setTimeout(() => done({ error: 'timeout' }), 1800);
    waiting.set(id, done);
    worker.postMessage({ id, view, level, what });
  });
}
