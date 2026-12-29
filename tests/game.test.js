import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, apply, viewFor, bombsFor, legalFor, canPass, canCallTichu, RuleError } from '../js/engine/game.js';
import { MAHJONG } from '../js/engine/cards.js';
import { cs, setup } from './helpers.js';

const play = (g, seat, t, wish) => apply(g, { type: 'play', seat, cards: cs(t), wish });
const pass = (g, ...seats) => seats.forEach((seat) => apply(g, { type: 'pass', seat }));
const collect = (g) => apply(g, { type: 'collect' });
const bad = (fn, code) => assert.throws(fn, (e) => e instanceof RuleError && (!code || e.code === code), code);
const filler = '2 3 4 6';

function toPush(g, grand = []) {
  for (let i = 0; i < 4; i++) apply(g, { type: 'grand', seat: g.turn, call: grand.includes(g.turn) });
  return g;
}

test('deal: 8 cards, Grand Tichu question, then 14 cards', () => {
  const g = newGame(5);
  assert.deepEqual(g.hands.map((h) => h.length), [8, 8, 8, 8]);
  bad(() => apply(g, { type: 'grand', seat: 2, call: true }));
  bad(() => apply(g, { type: 'tichu', seat: 0 }), 'err.tichuLate');
  toPush(g, [1]);
  assert.deepEqual(g.calls, [0, 200, 0, 0]);
  assert.deepEqual(g.hands.map((h) => h.length), [14, 14, 14, 14]);
  assert.equal(new Set(g.hands.flat()).size, 56);
  bad(() => apply(g, { type: 'tichu', seat: 1 })); // already called
  bad(() => apply(g, { type: 'grand', seat: 0, call: true })); // too late
});

test('push: one card to each other player, then the Mah Jong holder starts', () => {
  const g = toPush(newGame(6));
  const before = g.hands.map((h) => [...h]);
  bad(() => apply(g, { type: 'push', seat: 0, cards: before[0].slice(0, 2) }), 'err.pushThree');
  bad(() => apply(g, { type: 'push', seat: 0, cards: [before[0][0], before[0][0], before[0][1]] }), 'err.pushThree');
  bad(() => apply(g, { type: 'push', seat: 0, cards: before[1].slice(0, 3) }), 'err.notYourCard');
  apply(g, { type: 'tichu', seat: 2 }); // Tichu may be called before pushing
  for (let s = 0; s < 4; s++) {
    apply(g, { type: 'push', seat: s, cards: before[s].slice(0, 3) });
    if (s < 3) assert.equal(g.phase, 'push');
  }
  assert.equal(g.phase, 'play');
  assert.ok(g.hands[g.turn].includes(MAHJONG));
  // seat 0 gave card 0 to the right (1), card 1 to partner (2), card 2 to the left (3)
  assert.ok(g.hands[1].includes(before[0][0]) && g.hands[2].includes(before[0][1]) && g.hands[3].includes(before[0][2]));
  assert.deepEqual(g.got[0], [before[1][2], before[2][1], before[3][0]]);
  assert.deepEqual(g.hands.map((h) => h.length), [14, 14, 14, 14]);
});

test('Tichu can be called until the first card is played, also out of turn', () => {
  const g = setup([`5 ${filler}`, `6b ${'7 8 9'}`, '9 T', 'J Q'], 0);
  apply(g, { type: 'tichu', seat: 3 });
  assert.equal(g.calls[3], 100);
  play(g, 0, '5');
  assert.ok(!canCallTichu(g, 0));
  bad(() => apply(g, { type: 'tichu', seat: 0 }), 'err.tichuLate');
  pass(g, 1);
  assert.ok(canCallTichu(g, 1)); // passing is not playing a card
});

test('a trick: order of play, passing, playing again after a pass, and collecting', () => {
  const g = setup(['5 K 2 2', '7 A 3 3', '9 4 4', 'J Q 6'], 0);
  bad(() => pass(g, 0), 'err.mustLead');
  play(g, 0, '5');
  bad(() => play(g, 2, '9'), 'err.notYourTurn');
  bad(() => play(g, 1, '3a 3b'), 'err.wrongType');
  bad(() => play(g, 1, '7a 3a'), 'err.noCombo');
  bad(() => play(g, 1, '8'), 'err.notYourCard');
  bad(() => play(g, 1, '3a'), 'err.tooLow');
  pass(g, 1, 2);
  play(g, 3, 'J');
  play(g, 0, 'K');
  play(g, 1, 'A'); // passed before, may still play
  pass(g, 2, 3, 0);
  assert.equal(g.phase, 'collect');
  bad(() => pass(g, 1));
  collect(g);
  assert.equal(g.turn, 1);
  assert.equal(g.trick, null);
  assert.equal(viewFor(g, 0).wonPoints[1], 15);
});

test('when the trick winner is out the lead goes to the right', () => {
  const g = setup(['A', '3 4', '5 6', '7 8'], 0);
  play(g, 0, 'A');
  pass(g, 1, 2, 3);
  collect(g);
  assert.equal(g.turn, 1);
  assert.deepEqual(g.out, [0]);
});

test('Dog: leads only, passes the lead to partner, takes no points, cannot be bombed', () => {
  const g = setup(['Dog 3', '6 6 6 6 7', '8 9', 'T J'], 0);
  play(g, 0, 'Dog');
  assert.equal(g.turn, 2);
  assert.deepEqual(bombsFor(g, 1), []);
  bad(() => play(g, 1, '6 6 6 6'), 'err.bombLead');
  const h = setup(['3', 'Dog 4', '8 9', 'T J'], 0);
  play(h, 0, '3');
  bad(() => play(h, 1, 'Dog'), 'err.dogLead');
});

test('Dog goes to the right of partner when partner is out', () => {
  const g = setup(['Dog 3', '6 7', [], 'T J'], 0, { out: [2] });
  play(g, 0, 'Dog');
  assert.equal(g.turn, 3);
  const h = setup(['Dog 3', '6 7', [], []], 0, { out: [2] });
  h.out = [3]; // three-way corner case: partner and right neighbour of partner gone
  play(h, 0, 'Dog');
  assert.equal(h.turn, 0);
});

test('going out with the Dog', () => {
  const g = setup(['Dog', '6 7', '8 9', 'T J'], 0);
  play(g, 0, 'Dog');
  assert.deepEqual(g.out, [0]);
  assert.equal(g.turn, 2);
  const h = setup(['Dog', '6 7', [], 'T J'], 0, { out: [2] });
  play(h, 0, 'Dog'); // second of the team: double victory
  assert.equal(h.result.double, true);
});

test('Phoenix: single over the last card, high over an Ace, never over the Dragon', () => {
  const g = setup(['8 2', 'Ph 3', '8b 9', '4 5'], 0);
  play(g, 0, '8');
  play(g, 1, 'Ph');
  assert.equal(g.trick.top.rank, 8.5);
  bad(() => play(g, 2, '8b'), 'err.tooLow');
  play(g, 2, '9');
  const h = setup(['Dr 2', 'Ph 3', '8 9', '4 5'], 0);
  play(h, 0, 'Dr');
  bad(() => play(h, 1, 'Ph'), 'err.tooLow');
  const k = setup(['Ph 7', '2 3', '8 9', '4 5'], 0);
  play(k, 0, 'Ph');
  play(k, 1, '2'); // led Phoenix counts 1.5
});

test('Dragon: the trick must be given to an opponent, the winner keeps the lead', () => {
  const g = setup(['Dr 2', 'K 3', '8 9', '4 5'], 1);
  play(g, 1, 'K');
  pass(g, 2, 3);
  play(g, 0, 'Dr');
  pass(g, 1, 2, 3);
  collect(g);
  assert.equal(g.phase, 'dragon');
  assert.equal(g.turn, 0);
  bad(() => apply(g, { type: 'give', seat: 0, to: 2 }), 'err.dragonOpponent');
  bad(() => apply(g, { type: 'give', seat: 0, to: 0 }), 'err.dragonOpponent');
  bad(() => apply(g, { type: 'give', seat: 1, to: 3 }));
  apply(g, { type: 'give', seat: 0, to: 3 });
  assert.deepEqual(viewFor(g, 0).wonPoints, [0, 0, 0, 35]);
  assert.equal(g.turn, 0);
});

test('a bombed Dragon trick stays with the bomber', () => {
  const g = setup(['Dr 2', '6 6 6 6 3', '8 9', '4 5'], 0);
  play(g, 0, 'Dr');
  play(g, 1, '6 6 6 6');
  pass(g, 2, 3, 0);
  collect(g);
  assert.equal(g.phase, 'play');
  assert.equal(viewFor(g, 0).wonPoints[1], 25);
});

test('bombs: out of turn, after everybody passed, on your own trick, and over a bomb', () => {
  const g = setup(['A 2 2', 'K 3', '4a 5a 6a 7a 8a 9', '6b 6c 6d 7 7 7 7 J'], 0);
  play(g, 0, 'A');
  play(g, 3, '7b 7c 7d 7a'); // out of turn
  assert.equal(g.turn, 0);
  g.hands[2] = cs('4a 5a 6a 7a 8a 9');
  play(g, 2, '4a 5a 6a 7a 8a'); // bigger bomb, also out of turn
  assert.equal(g.turn, 3);
  pass(g, 3, 0, 1);
  collect(g);
  assert.equal(g.turn, 2);

  const h = setup(['A 6 6 6 6 2', 'K 3', '9 9 9 9 3', 'T J'], 0);
  play(h, 0, 'A');
  pass(h, 1, 2, 3);
  assert.equal(h.phase, 'collect');
  play(h, 0, '6 6 6 6'); // own trick
  assert.equal(h.phase, 'play');
  pass(h, 1);
  play(h, 2, '9 9 9 9');
  pass(h, 3, 0, 1);
  collect(h);
  assert.equal(h.turn, 2);
});

test('bombs: a lower bomb is refused, a normal play never beats one, leading one is fine', () => {
  const g = setup(['9 9 9 9 2', '8 8 8 8 A', '4 5', '6 7'], 0);
  play(g, 0, '9 9 9 9');
  bad(() => play(g, 1, '8 8 8 8'), 'err.tooLow');
  bad(() => play(g, 1, 'A'), 'err.wrongType');
});

test('wish: must be obeyed when possible, stays until it is', () => {
  const g = setup(['Mj 3 3', '8 9 K', 'Q J', '8b T'], 0);
  play(g, 0, 'Mj', 8);
  assert.equal(g.wish, 8);
  bad(() => play(g, 1, '9'), 'err.wish');
  bad(() => pass(g, 1), 'err.wish');
  assert.ok(!canPass(g, 1));
  assert.deepEqual(legalFor(g, 1).map((p) => p.rank), [8]);
  play(g, 1, '8');
  assert.equal(g.wish, 0);
  play(g, 2, 'Q');
});

test('wish: players who cannot obey play freely, and it lasts into later tricks', () => {
  const g = setup(['Mj 3 3', '9 K 4', 'Q J 2', '8 8 T'], 0);
  play(g, 0, 'Mj', 8);
  play(g, 1, 'K');
  pass(g, 2);
  pass(g, 3); // holds 8s but cannot beat the King
  pass(g, 0);
  collect(g);
  play(g, 1, '9');
  play(g, 2, 'Q');
  assert.equal(g.wish, 8);
  pass(g, 3, 0, 1);
  collect(g);
  play(g, 2, 'J');
  pass(g, 3, 0, 1);
});

test('wish: binds on the lead, with any combination holding the card', () => {
  const g = setup(['8 8 9 Dog', '2 3', '4 5', '6 7'], 0, { wish: 8 });
  bad(() => play(g, 0, '9'), 'err.wish');
  bad(() => play(g, 0, 'Dog'), 'err.wish');
  play(g, 0, '8 8');
  assert.equal(g.wish, 0);
});

test('wish: needs a bomb or a Phoenix straight if that is the only way', () => {
  const g = setup(['Mj 2 3 4 5 K', '8a 8b 8c 8d 3 A', '4 5', '6 7'], 0);
  play(g, 0, 'Mj 2 3 4 5', 8);
  bad(() => pass(g, 1), 'err.wish');
  play(g, 1, '8a 8b 8c 8d');
  assert.equal(g.wish, 0);

  const h = setup(['Mj 2 3 4 5 K', '5b 6 Ph 8 9 A', '4 5', '6 7'], 0);
  play(h, 0, 'Mj 2 3 4 5', 8);
  bad(() => pass(h, 1), 'err.wish');
  play(h, 1, '5b 6 Ph 8 9');
  assert.equal(h.wish, 0);
});

test('wish: the Phoenix is not a wished card', () => {
  const g = setup(['Mj 3', 'Ph 9', '4 5', '6 7'], 0);
  play(g, 0, 'Mj', 8);
  play(g, 1, 'Ph');
  assert.equal(g.wish, 8);
  const h = setup(['3 4', '5b 6 7 Ph 9', '4 5', '6 7'], 1, { wish: 8 });
  play(h, 1, '5b 6 7 Ph 9'); // Phoenix stands for the 8
  assert.equal(h.wish, 8);
});

test('wish: a bomb out of turn need not obey, but the next lead must (FAQ example)', () => {
  const g = setup(['Mj 3 3', '3c 4 5 6 7 8 9 T J Q K K K K', 'Q J', '2 2 T'], 0);
  play(g, 0, 'Mj', 8);
  play(g, 1, 'K K K K');
  assert.equal(g.wish, 8);
  pass(g, 2, 3, 0);
  collect(g);
  bad(() => play(g, 1, '3c'), 'err.wish');
  play(g, 1, '3c 4 5 6 7 8 9 T J Q');
  assert.equal(g.wish, 0);
});

test('wish: only with the Mah Jong, only for 2 to Ace, and optional', () => {
  const g = setup(['Mj 3', '9 K', '4 5', '6 7'], 0);
  bad(() => play(g, 0, '3', 8), 'err.badWish');
  bad(() => play(g, 0, 'Mj', 15), 'err.badWish');
  bad(() => play(g, 0, 'Mj', 1), 'err.badWish');
  play(g, 0, 'Mj');
  assert.equal(g.wish, 0);
  const h = setup(['Mj 2 3 4 5 K', '9 K', '5 6', '6 7'], 0);
  play(h, 0, 'Mj 2 3 4 5', 5); // the same straight does not fulfil its own wish
  assert.equal(h.wish, 5);
});

test('scoring: last hand to opponents, last tricks to the winner', () => {
  const g = setup(['A', '3 Q', '5 J', 'K T 2'], 0, {
    won: [cs('5a 5b'), cs('Kb'), cs('Tb'), cs('Kc Tc')],
  });
  play(g, 0, 'A');
  pass(g, 1, 2, 3); collect(g);
  play(g, 1, '3'); play(g, 2, '5'); pass(g, 3); play(g, 1, 'Q'); // 1 is out second
  pass(g, 2, 3); collect(g); // the 5 goes to seat 1
  play(g, 2, 'J'); // third out: the round ends at once
  assert.deepEqual(g.out, [0, 1, 2]);
  assert.equal(g.phase, 'roundEnd');
  // team 0: 10 (seat 0) + 20 (tricks of last seat 3) + 10 (seat 2) + 20 (hand of seat 3)
  assert.deepEqual(g.result.cards, [60, 15]);
  assert.deepEqual(g.scores, [60, 15]);
});

test('scoring: the last trick can still be given away with the Dragon', () => {
  const g = setup(['Dr', 'K 3', [], []], 1, { out: [2, 3] });
  play(g, 1, 'K');
  play(g, 0, 'Dr');
  assert.equal(g.phase, 'dragon');
  apply(g, { type: 'give', seat: 0, to: 3 });
  assert.equal(g.phase, 'roundEnd');
  assert.deepEqual(g.result.cards, [0, 35]);
});

test('scoring: double victory is 200 and cards are not counted', () => {
  const g = setup(['A', '3 K', 'Dr', 'K T 2'], 0, { won: [[], cs('Kc Kd Tc'), [], []] });
  play(g, 0, 'A');
  pass(g, 1);
  play(g, 2, 'Dr'); // ends at once, nobody needs to receive the trick
  assert.equal(g.result.double, true);
  assert.deepEqual(g.result.total, [200, 0]);
});

test('scoring: first and second of different teams is no double victory', () => {
  const g = setup(['A', 'Dr', '3 4', '5 6'], 0);
  play(g, 0, 'A');
  play(g, 1, 'Dr');
  assert.equal(g.phase, 'play');
});

test('scoring: Tichu and Grand Tichu, made and failed, count for the caller alone', () => {
  const cases = [
    [[100, 0, 0, 0], [300, 0]],
    [[200, 0, 0, 0], [400, 0]],
    [[0, 0, 100, 0], [100, 0]], // partner went out first: failed
    [[0, 0, 200, 0], [0, 0]],
    [[0, 100, 0, 200], [200, -300]],
    [[200, 0, 200, 100], [200, -100]],
  ];
  for (const [calls, total] of cases) {
    const g = setup(['A', '3 K', 'Dr', 'K T 2'], 0, { calls });
    play(g, 0, 'A'); pass(g, 1); play(g, 2, 'Dr');
    assert.deepEqual(g.result.total, total, calls.join());
  }
});

test('scoring: Phoenix is minus 25, Dragon plus 25', () => {
  const g = setup(['3', '4 6', 'K 2', 'A 7'], 0, { won: [cs('Ph'), cs('Dr'), [], []], out: [] });
  play(g, 0, '3'); play(g, 1, '4'); pass(g, 2, 3); collect(g);
  play(g, 1, '6'); // second out
  play(g, 2, 'K'); play(g, 3, 'A'); pass(g, 2); collect(g);
  play(g, 3, '7'); // third out, seat 2 is last and holds a 2
  assert.deepEqual(g.result.cards, [-25, 35]);
});

test('game end: 1000 points, higher score wins, a tie plays on', () => {
  const run = (scores) => {
    const g = setup(['A', '3 K', 'Dr', 'K T 2'], 0, { scores });
    play(g, 0, 'A'); pass(g, 1); play(g, 2, 'Dr'); // +200 for team 0
    return g;
  };
  let g = run([800, 990]);
  assert.equal(g.phase, 'gameEnd'); assert.equal(g.winner, 0);
  g = run([850, 1100]);
  assert.equal(g.phase, 'gameEnd'); assert.equal(g.winner, 1);
  g = run([850, 1050]);
  assert.equal(g.phase, 'roundEnd'); assert.equal(g.winner, null);
  apply(g, { type: 'next' });
  assert.equal(g.phase, 'grand'); assert.equal(g.round, 2);
  g = run([700, 0]);
  assert.equal(g.phase, 'roundEnd');
});

test('a view holds no hidden cards', () => {
  const g = toPush(newGame(9));
  for (let s = 0; s < 4; s++) apply(g, { type: 'push', seat: s, cards: g.hands[s].slice(0, 3) });
  const v = JSON.stringify(viewFor(g, 0));
  const h = structuredClone(g);
  // Shuffle the cards of seats 1..3 that seat 0 has not seen: the view must not change.
  const known = new Set(g.push[0]);
  const hidden = [1, 2, 3].flatMap((s) => h.hands[s].filter((c) => !known.has(c))).reverse();
  for (const s of [1, 2, 3]) h.hands[s] = h.hands[s].map((c) => (known.has(c) ? c : hidden.pop()));
  h.seed = 123;
  assert.equal(JSON.stringify(viewFor(h, 0)), v);
  assert.ok(!('hands' in viewFor(g, 0)) && !('seed' in viewFor(g, 0)) && !('push' in viewFor(g, 0)));
});

test('state survives JSON (save games)', () => {
  const g = JSON.parse(JSON.stringify(setup(['5 6', '7 8', '9 T', 'J Q'], 0)));
  play(g, 0, '5');
  const h = JSON.parse(JSON.stringify(g));
  play(h, 1, '7');
  assert.equal(h.turn, 2);
});
