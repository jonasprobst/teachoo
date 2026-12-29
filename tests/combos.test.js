import test from 'node:test';
import assert from 'node:assert/strict';
import { identify, beats, generatePlays, findBombs } from '../js/engine/combos.js';
import { shuffle, makeRng, sumPoints } from '../js/engine/cards.js';
import { cs, patternOf } from './helpers.js';

const id = (t, top) => identify(cs(t), top && identify(cs(top)));
const is = (t, type, rank) => {
  const c = id(t);
  assert.ok(c, `${t} should be a ${type}`);
  assert.equal(c.type, type, t);
  if (rank !== undefined) assert.equal(c.rank, rank, t);
};
const not = (t) => assert.equal(id(t), null, `${t} should be nothing`);
const wins = (a, b) => assert.ok(beats(identify(cs(a), identify(cs(b))), identify(cs(b))), `${a} beats ${b}`);
const loses = (a, b) => assert.ok(!beats(identify(cs(a), identify(cs(b))), identify(cs(b))), `${a} does not beat ${b}`);

test('deck is worth 100 points', () => {
  assert.equal(sumPoints(Array.from({ length: 56 }, (_, i) => i)), 100);
});

test('singles', () => {
  is('7', 'single', 7);
  is('Mj', 'single', 1);
  is('Dr', 'single', 20);
  is('Dog', 'dog');
  wins('8', '7'); loses('7a', '7b'); loses('6', '7'); wins('2', 'Mj'); wins('T', '9'); wins('J', 'T');
  wins('Dr', 'A'); loses('Dr', '7a 7b');
});

test('Phoenix as a single is half a rank above the card below it', () => {
  is('Ph', 'single', 1.5);
  assert.equal(id('Ph', '8').rank, 8.5);
  assert.equal(id('Ph', 'A').rank, 14.5);
  assert.equal(id('Ph', 'Mj').rank, 1.5);
  wins('Ph', 'A'); loses('Ph', 'Dr'); wins('Ph', 'Mj'); wins('2', 'Ph'); loses('Mj', 'Ph');
  const over8 = id('Ph', '8');
  assert.ok(beats(id('9'), over8));
  assert.ok(!beats(id('8b'), over8));
  assert.ok(beats(id('Dr'), id('Ph', 'A')));
});

test('pairs', () => {
  is('9 9', 'pair', 9); is('9 Ph', 'pair', 9); is('A Ph', 'pair', 14);
  not('9 T'); not('Mj Ph'); not('Dr Ph'); not('Dog Ph'); not('Dog Mj');
  wins('T T', '9 9'); loses('9a 9b', '9c Ph'); loses('A', '9 9');
});

test('triples', () => {
  is('4 4 4', 'triple', 4); is('4 4 Ph', 'triple', 4);
  not('4 4 5'); not('4 5 Ph');
  wins('5 5 5', '4 4 4'); loses('5 5 5', '4 4');
});

test('full houses are ranked by the trio', () => {
  is('5 5 5 9 9', 'full', 5); is('9 9 9 5 5', 'full', 9);
  is('5 5 9 9 Ph', 'full', 9); // the higher reading
  is('5 5 5 9 Ph', 'full', 5); is('5 9 9 9 Ph', 'full', 9);
  not('5 5 5 5 Ph'); not('5 5 5 5 9'); not('5 5 5 Mj Ph'); not('5 5 5 Dr Ph'); not('5 5 5 9 T');
  wins('6 6 6 2 2', '5 5 5 A A'); loses('4 4 4 A A', '5 5 5 2 2');
});

test('sequences of pairs', () => {
  is('5 5 6 6', 'stairs', 6); is('J J Q Q K K', 'stairs', 13); is('5 5 6 Ph', 'stairs', 6);
  is('5 Ph 6 6 7 7', 'stairs', 7); is('2 2 3 3 4 4 5 5 6 6 7 7 8 8', 'stairs', 8);
  not('5 5 7 7'); not('5 5 6 7'); not('5 6 7 Ph'); not('5 5 7 Ph'); not('A A 2 2');
  wins('6 6 7 7', '5 5 6 6'); loses('6 6 7 7 8 8', '4 4 5 5'); loses('5 5 6 6', '7 7 8 8');
});

test('straights', () => {
  is('4a 5b 6 7 8 9', 'straight', 9); is('Mj 2 3 4 5', 'straight', 5); is('Ta J Q K Ab', 'straight', 14);
  is('Mj 2 3 4 5 6 7 8 9 T J Q K A', 'straight', 14);
  not('4 5 6 7'); not('4 5 6 7 9'); not('J Q K A 2'); not('Q K A Dr Ph'); not('Dog 2 3 4 5'); not('4 5 6 7 7');
  wins('5a 6b 7 8 9', '4a 5b 6 7 8'); loses('5a 6b 7 8 9 T', '4a 5b 6 7 8');
});

test('straights with the Phoenix', () => {
  is('4 5 Ph 7 8', 'straight', 8); is('4 5 6 7 Ph', 'straight', 8);
  is('J Q K A Ph', 'straight', 14); // becomes the 10
  is('Mj 2 3 4 Ph', 'straight', 5); is('Mj Ph 3 4 5', 'straight', 5);
  is('4a 5a 6a 7a Ph', 'straight', 8); // never a bomb
  is('Mj 2 3 4 5 6 7 8 9 T J Q K Ph', 'straight', 14);
  not('2 3 4 5 6 7 8 9 T J Q K A Ph'); // the Phoenix cannot be a 1
  not('4 5 8 9 Ph'); not('4 5 6 Ph');
});

test('bombs', () => {
  is('6 6 6 6', 'bomb4', 6); is('4a 5a 6a 7a 8a', 'bombs', 8); is('Tc Jc Qc Kc Ac', 'bombs', 14);
  not('6 6 6 Ph'); is('Mj 2a 3a 4a 5a', 'straight', 5);
  wins('2 2 2 2', 'Dr'); wins('2 2 2 2', 'A A A K K'); wins('2 2 2 2', 'Ta J Q K Ab'); wins('2 2 2 2', 'Ph');
  wins('3 3 3 3', '2 2 2 2'); loses('2 2 2 2', '3 3 3 3');
  wins('2a 3a 4a 5a 6a', 'A A A A'); loses('A A A A', '2a 3a 4a 5a 6a');
  wins('3a 4a 5a 6a 7a', '2b 3b 4b 5b 6b'); wins('2a 3a 4a 5a 6a 7a', 'Tb Jb Qb Kb Ab');
  loses('2 2 2 2', 'Dog');
  assert.equal(findBombs(cs('2a 3a 4a 5a 6a 7a 9 9 9 9')).length, 4); // 2 five-runs, 1 six-run, 1 four
});

test('generator finds exactly the legal plays (brute force, 400 hands)', () => {
  const rng = makeRng(42);
  const all = Array.from({ length: 56 }, (_, i) => i);
  const run = Array.from({ length: 16 }, (_, i) => i + 12).concat([52, 53, 54, 55]); // dense ranks
  for (let k = 0; k < 400; k++) {
    const pool = shuffle([...(k % 2 ? run : all)], rng);
    const hand = pool.slice(0, 10);
    if (k % 3 === 0 && !hand.includes(54)) hand[0] = 54;
    let top = null;
    if (k % 4) {
      const plays = generatePlays(shuffle([...all], rng).slice(0, 14), null).filter((p) => p.type !== 'dog');
      top = plays[Math.floor(rng() * plays.length)];
    }
    const expected = new Set();
    for (let m = 1; m < 1 << 10; m++) {
      const sub = hand.filter((_, i) => m & (1 << i));
      const c = identify(sub, top);
      if (c && (!top || beats(c, top))) expected.add((c.type.startsWith('bomb') ? 'b' : '') + patternOf(sub));
    }
    const got = new Set();
    for (const p of generatePlays(hand, top)) {
      const c = identify(p.cards, top);
      assert.deepEqual([c.type, c.rank, c.len], [p.type, p.rank, p.len]);
      got.add((c.type.startsWith('bomb') ? 'b' : '') + patternOf(p.cards));
    }
    assert.deepEqual([...got].sort(), [...expected].sort());
  }
});
