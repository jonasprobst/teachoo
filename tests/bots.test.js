import test from 'node:test';
import assert from 'node:assert/strict';
import { act, LEVELS } from '../js/bots/bots.js';
import { newGame, apply, viewFor } from '../js/engine/game.js';
import { autoPlay } from '../js/engine/driver.js';
import { guessHands } from '../js/bots/expert.js';
import { planHand, publicWeights } from '../js/bots/plan.js';
import { identify } from '../js/engine/combos.js';
import { makeRng, shuffle } from '../js/engine/cards.js';
import { cs, setup } from './helpers.js';

const turn = (g, level, seed = 1) => act(viewFor(g, g.turn), level, 'turn', makeRng(seed));

for (const level of LEVELS) {
  test(`${level}: plays whole games legally and in time`, () => {
    const rng = makeRng(11);
    let slow = 0;
    for (let i = 0; i < (level === 'expert' ? 1 : 5); i++) {
      const g = autoPlay(newGame(900 + i), (v, what) => {
        const t = performance.now(), a = act(v, level, what, rng);
        slow = Math.max(slow, performance.now() - t);
        return a;
      });
      assert.equal(g.phase, 'gameEnd');
    }
    assert.ok(slow < 2000, `${slow} ms`);
  });

  test(`${level}: obeys the wish`, () => {
    const g = setup(['3 4', '8 9 K A A', 'Q J', '7 T'], 1, { wish: 8 });
    g.trick = { plays: [{ seat: 0, combo: identify(cs('5')) }], top: identify(cs('5')), seat: 0, passes: 0 };
    assert.deepEqual(turn(g, level).cards, cs('8'));
  });

  test(`${level}: gives the Dragon trick to an opponent`, () => {
    const g = setup(['Dr 2', 'K 3', '8 9', '4 5'], 0);
    apply(g, { type: 'play', seat: 0, cards: cs('Dr') });
    for (const seat of [1, 2, 3]) apply(g, { type: 'pass', seat });
    apply(g, { type: 'collect' });
    assert.ok([1, 3].includes(act(viewFor(g, 0), level, 'give', makeRng(1)).to));
  });
}

test('medium and up go out when they can', () => {
  for (const level of ['medium', 'hard', 'expert']) {
    const g = setup(['3 3 3 5 5', '8 9 K A A', 'Q J 4', '7 T 2'], 0);
    assert.equal(turn(g, level).cards.length, 5, level);
  }
});

test('medium and up do not overtake a partner who called Tichu', () => {
  for (const level of ['medium', 'hard', 'expert']) {
    const g = setup(['Q 3 4 6', '8 9 2 2', 'K A 5 7 7', '7 T 2'], 0, { calls: [100, 0, 0, 0], hasPlayed: [true, true, true, true] });
    apply(g, { type: 'play', seat: 0, cards: cs('Q') });
    apply(g, { type: 'pass', seat: 1 });
    assert.equal(turn(g, level).type, 'pass', level);
  }
});

test('hard and expert bomb to stop an opponent about to go out', () => {
  for (const level of ['hard', 'expert']) {
    const g = setup(['A 9', '6 6 6 6 T', '8 4 3', '7 2 2'], 0, { played: cs('Dr Ph Ab Ac Ad') });
    apply(g, { type: 'play', seat: 0, cards: cs('A') });
    const a = turn(g, level);
    assert.equal(a.cards?.length, 4, level);
  }
});

test('calls: great hands call, bad hands do not', () => {
  const g = newGame(1);
  for (const level of ['medium', 'hard', 'expert']) {
    g.hands[0] = cs('Dr Ph Aa Ab Ac Kb 3 4');
    assert.equal(act(viewFor(g, 0), level, 'grand').call, true);
    g.hands[0] = cs('Dog 2 3 5 7 8 9 J');
    assert.equal(act(viewFor(g, 0), level, 'grand').call, false);
  }
  for (const level of ['medium', 'hard', 'expert']) {
    const strong = setup(['Dr Ph Aa Ab Ac K K K 5a 6b 7 8 9 T', cs('2 2 3 4'), cs('2c 3b 4b 4c'), cs('3c 3d 4d 5b')], 0);
    assert.ok(act(viewFor(strong, 0), level, 'tichu', makeRng(1)), level);
    const weak = setup(['2 2 3 4 6 6 8 9 J J Q 5 5 Dog', 'A 2c', 'Dr 3b', 'Ph 4b'], 0);
    weak.hands[1].push(...cs('Ab Kb Kc Kd 7a 7b 7c 9b 9c Tb Tc Td'));
    weak.hands[2].push(...cs('Ac Ka Qb Qc 8b 8c 6c 6d 5c 5d 4c 3c'));
    weak.hands[3].push(...cs('Ad Qd Jc Jd Ta 9d 8d 7d 4d 3d 2d Mj'));
    assert.equal(act(viewFor(weak, 0), level, 'tichu', makeRng(1)), null, level);
  }
});

test('expert guesses use only public information', () => {
  const rng = makeRng(4);
  const g = autoPlay(newGame(31), (v, what) => act(v, 'medium', what, rng), { rounds: 1, onAction(g) {
    if (g.phase !== 'play' || g.played.length % 9) return;
    const v = viewFor(g, 0), h = guessHands(v, rng);
    assert.deepEqual(h.map((x) => x.length), v.counts);
    assert.equal(new Set([...h.flat(), ...v.played]).size, 56);
    v.given.forEach((c, i) => { if (!v.played.includes(c)) assert.ok(h.some((x, s) => s !== 0 && x.includes(c)), 'card ' + i); });
  } });
  assert.ok(g);
});

test('hand plans use every card once and only real combinations', () => {
  const rng = makeRng(8);
  for (let i = 0; i < 2000; i++) {
    const hand = shuffle(Array.from({ length: 56 }, (_, k) => k), rng).slice(0, 1 + (i % 14));
    const { combos } = planHand(hand, publicWeights(hand, []));
    assert.deepEqual(combos.flatMap((c) => c.cards).sort((a, b) => a - b), [...hand].sort((a, b) => a - b));
    for (const c of combos) assert.equal(identify(c.cards)?.type, c.type);
  }
});
