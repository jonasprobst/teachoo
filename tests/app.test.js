import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { strings } from '../js/strings.js';
import { TARGET, RuleError } from '../js/engine/game.js';

const root = new URL('../', import.meta.url).pathname;
const read = (f) => readFileSync(root + f, 'utf8');
const walk = (d) => readdirSync(root + d).flatMap((f) => (statSync(`${root}${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
const sources = walk('js');

test('service worker stores every file of the app, and all of them exist', () => {
  const listed = [...read('sw.js').match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
  for (const f of listed) assert.ok(existsSync(root + f), f);
  for (const f of [...sources, ...walk('css'), ...walk('icons')]) assert.ok(listed.includes(f), f + ' is not in sw.js');
});

test('manifest is complete and uses relative paths', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, './');
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(existsSync(root + i.src), i.src);
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.ok(!/(src|href)="\//.test(read('index.html')));
});

test('every text key used in the code exists', () => {
  const missing = [];
  for (const f of sources) {
    for (const m of read(f).matchAll(/'((?:err|btn|status|act|hint|table|combo|group|round|game|score|set|home|grand|tichu|push|got|wish|give|bomb|moves|badge|cards|card|rules|app)\.[\w.]+)'/g)) {
      if (!Object.keys(strings).some((k) => k.startsWith(m[1]))) // some keys get a number appended
        missing.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
  assert.equal(TARGET, 1000);
  assert.ok(new RuleError('err.wish').code in strings);
});
