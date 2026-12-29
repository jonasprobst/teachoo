// Sets up rare situations through the saved game and plays them in the browser.
//   python3 -m http.server 8080 &  then  node tests/e2e-cases.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const { setup, cs } = await import('./helpers.js');
  const { apply } = await import('../js/engine/game.js');
  const b = await chromium.launch();
  const open = async (g, settings = {}, meta = { seenGot: 1, preTichu: 1 }) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => { throw e; });
    await ctx.addInitScript(([s, st]) => { if (!localStorage['lantern.game']) { localStorage['lantern.game'] = s; localStorage['lantern.settings'] = st; } },
      [JSON.stringify({ g, meta }), JSON.stringify({ speed: 'fast', ...settings })]);
    await p.goto('http://localhost:8080/');
    await p.tap('[data-do=continue]');
    return p;
  };
  const game = (p) => p.evaluate(() => window.__lantern.g);

  // Two bombs, "Always ask": the game waits, the picker can be closed and used.
  let g = setup(['6 6 6 6 9 9 9 9 2', 'K 3 4', 'Q J 4', '7 T 5'], 1);
  apply(g, { type: 'play', seat: 1, cards: cs('K') });
  let p = await open(g, { bombWait: 0 });
  await p.waitForSelector('[data-do=noBomb]');
  await p.waitForTimeout(1500);
  assert.equal((await game(p)).played.length, 1, 'game waits');
  await p.tap('[data-do=bomb]');
  await p.waitForSelector('[data-bomb="1"]');
  await p.tap('#sheet .icon');
  await p.waitForSelector('[data-do=noBomb]');
  await p.tap('[data-do=bomb]');
  await p.tap('[data-bomb="0"]');
  assert.equal((await game(p)).played.length, 5);
  console.log('bomb picker ok');

  // Declining lets the game go on.
  p = await open(g, { bombWait: 0 });
  await p.tap('[data-do=noBomb]');
  await p.waitForFunction(() => window.__lantern.g.events.length > 1);
  console.log('no bomb ok');

  // Calling Tichu, with a way back.
  g = setup(['3 4 A K 2', '5 6 7', 'Q J 4', '7 T 5'], 0);
  p = await open(g);
  await p.tap('[data-do=tichu]');
  await p.tap('#sheet .row [data-do=close]');
  assert.equal((await game(p)).calls[0], 0);
  await p.tap('[data-do=tichu]');
  await p.tap('[data-do=tichuYes]');
  assert.equal((await game(p)).calls[0], 100);
  assert.equal(await p.$('[data-do=tichu]'), null);
  // Illegal selections explain themselves and cannot be played.
  await p.tap(`[data-card="${cs('3')[0]}"]`);
  await p.tap(`[data-card="${cs('4')[0]}"]`);
  assert.ok(await p.$('[data-do=play][disabled]'));
  console.log('tichu ok');

  // Reload while the Dragon trick waits to be given away.
  g = setup(['Dr 2 3', 'K 3b', 'Q J', '7 T'], 0);
  apply(g, { type: 'play', seat: 0, cards: cs('Dr') });
  for (const seat of [1, 2, 3]) apply(g, { type: 'pass', seat });
  apply(g, { type: 'collect' });
  p = await open(g);
  await p.waitForSelector('[data-give="1"]');
  await p.reload();
  await p.tap('[data-do=continue]');
  await p.tap('[data-give="1"]');
  assert.equal((await game(p)).won[1].length, 1);
  console.log('dragon ok');

  // Wish binds: Pass is disabled and the reason is shown.
  g = setup(['8 9 K', '3 4', 'Q J', '7 T'], 3, { wish: 8 });
  apply(g, { type: 'play', seat: 3, cards: cs('7') });
  p = await open(g);
  await p.waitForSelector('[data-do=pass][disabled]');
  assert.match(await p.textContent('.status'), /8/);
  console.log('wish ok');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
