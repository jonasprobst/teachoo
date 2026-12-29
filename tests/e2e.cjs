// Plays a whole match through the real buttons at phone size, then checks saving and offline use.
//   node tests/e2e.cjs [folder for screenshots] [--real]   (--real: no shortened pauses)
// Needs Playwright with Chromium. Not part of `npm test`.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const args = process.argv.slice(2), real = args.includes('--real'), shots = args.find((a) => !a.startsWith('--'));
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
// Served from a sub-folder, like a GitHub Pages project site.
const server = http.createServer((q, r) => {
  let f = decodeURIComponent(q.url.split('?')[0]).replace(/^\/teachoo\//, '');
  if (!f) f = 'index.html';
  fs.readFile(path.join(root, f), (e, d) => {
    r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] ?? 'text/plain' });
    r.end(e ? '' : d);
  });
});
const problems = [];
const check = (ok, text) => { if (!ok) { problems.push(text); console.log('PROBLEM', text); } };

(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const url = `http://localhost:${server.address().port}/teachoo/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  if (!real) await ctx.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms < 1700 ? ms / 12 : ms, ...a); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && check(false, 'console: ' + m.text()));
  page.on('response', (r) => r.status() >= 400 && check(false, `${r.status()} ${r.url()}`));
  let shotNo = 0;
  const taken = {};
  const shot = async (name, max = 1) => {
    taken[name] = (taken[name] ?? 0) + 1;
    if (shots && taken[name] <= max) await page.screenshot({ path: path.join(shots, `${String(++shotNo).padStart(2, '0')}-${name}.png`) });
  };
  const state = () => page.evaluate(() => {
    const g = window.__lantern.g;
    return g && { phase: g.phase, turn: g.turn, round: g.round, scores: g.scores, n: g.events.length, wish: g.wish, len: g.trick?.top.len ?? 0, type: g.trick?.top.type };
  });
  const layout = async (where) => {
    const bad = await page.evaluate(() => {
      const out = [], W = innerWidth, H = innerHeight;
      document.querySelectorAll('.fan').forEach((f) => f.getAnimations().forEach((a) => a.finish())); // measure the resting place
      if (document.documentElement.scrollWidth > W) out.push('sideways scroll');
      const c = document.querySelector('.centre');
      if (c && c.scrollHeight > c.clientHeight + 1) out.push(`centre overflows by ${c.scrollHeight - c.clientHeight}`);
      for (const el of document.querySelectorAll('.actions button, .hand button, .bar button, .centre .card')) {
        const r = el.getBoundingClientRect();
        if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push('off screen: ' + (el.getAttribute('aria-label') ?? el.textContent));
        if (el.tagName === 'BUTTON' && (r.width < (W < 340 ? 42 : 43.5) || r.height < 43.5)) out.push(`small target ${r.width.toFixed(0)}x${r.height.toFixed(0)}: ${el.textContent}`);
      }
      return [...new Set(out)];
    });
    bad.forEach((b) => check(false, `${where}: ${b}`));
  };
  const tap = (sel) => page.tap(sel, { timeout: 4000 });
  const has = (sel) => page.$(sel).then(Boolean);

  await page.goto(url);
  await page.waitForSelector('[data-do=new]');
  await shot('home');
  await tap('label:has([data-level="1"][value="expert"])');
  await tap('label:has([data-level="2"][value="hard"])');
  await tap('[data-do=settings]');
  await tap('label:has([data-set=speed][value=fast])');
  await tap('label:has([data-set=bombWait][value="2000"])');
  await shot('settings');
  await page.keyboard.press('Escape');
  await tap('[data-do=new]');

  let last = '', lastChange = Date.now(), reloaded = false, taps = 0;
  for (;;) {
    const s = await state();
    const key = JSON.stringify(s) + (await page.evaluate(() => document.querySelector('.actions')?.textContent + document.querySelector('#sheet').textContent.length + document.querySelectorAll('.sel').length));
    if (key !== last) { last = key; lastChange = Date.now(); await layout(s.phase + ' ' + (s.type ?? '')); }
    if (Date.now() - lastChange > 15000) { check(false, 'stuck at ' + key); await shot('stuck'); break; }
    if (s.type === 'straight') await shot('straight', 2);
    if (s.type === 'stairs') await shot('stairs');
    if (s.type?.startsWith('bomb')) await shot('bomb');
    if (s.wish) await shot('wish');
    if (s.phase === 'gameEnd') { await page.waitForSelector('[data-do=again]'); await shot('game-end'); break; }
    try {
      if (await has('[data-give]')) { await shot('give'); await tap('[data-give="3"]'); }
      else if (await has('[data-wish]')) { await shot('wish-picker'); await tap('[data-wish="9"]'); }
      else if (await has('[data-bomb]')) { await shot('bomb-picker'); await tap('[data-bomb="0"]'); }
      else if (await has('[data-do=next]')) {
        await shot('round-end', 2);
        if (!reloaded) {
          // the saved game must come back after a reload
          reloaded = true;
          const saved = JSON.stringify(await state());
          await page.reload();
          await tap('[data-do=continue]');
          const again = JSON.stringify(await state());
          check(again === saved, `reload changed the game: ${saved} -> ${again}`);
        }
        await tap('[data-do=next]');
      } else if (await has('[data-do=grandNo]')) { await shot('grand'); await tap('[data-do=grandNo]'); }
      else if (await has('[data-do=gotOk]')) { await shot('received'); await tap('[data-do=gotOk]'); }
      else if (await has('[data-do=push]')) { await tap('[data-do=hint]'); await page.waitForSelector('[data-do=push]:not([disabled])'); await shot('push'); await tap('[data-do=push]'); }
      else if (await has('[data-do=noBomb]')) { await shot('bomb-window'); await tap('[data-do=bomb]'); }
      else if (s.phase === 'play' && s.turn === 0) {
        if (taps++ === 3) { await tap('[data-do=moves]'); await page.waitForTimeout(100); await shot('moves'); await tap('#sheet .icon'); }
        await tap('[data-do=hint]');
        await page.waitForFunction(() => document.querySelector('.sel') || /pass/i.test(document.querySelector('#toast.show')?.textContent ?? ''), null, { timeout: 5000 });
        await shot('my-turn', 2);
        if (await has('.card.sel')) await tap('[data-do=play]'); else await tap('[data-do=pass]');
      }
    } catch (e) {
      const now = await state(); // a bot may have moved between looking and tapping
      if (JSON.stringify(now) === JSON.stringify(s)) check(false, e.message.split('\n')[0]);
    }
    await page.waitForTimeout(real ? 60 : 12);
  }
  const end = await state();
  console.log(`finished: round ${end.round}, score ${end.scores.join(' : ')}`);

  // Offline: stop the server, load again, start a game.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  server.closeAllConnections();
  await new Promise((ok) => server.close(ok));
  const before = problems.length;
  await page.reload();
  await tap('[data-do=new]');
  await tap('[data-do=grandNo]').catch(() => {});
  await page.waitForSelector('[data-do=push]', { timeout: 8000 }).catch(() => check(false, 'offline start failed'));
  // failed background refreshes are expected while offline
  problems.splice(before, problems.length, ...problems.slice(before).filter((p) => !/ERR_|Failed to load/.test(p)));
  console.log('offline start works:', !problems.some((p) => p.includes('offline')));

  // Other screen sizes
  for (const [w, h] of [[320, 568], [360, 640], [430, 932], [844, 390], [1024, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    await layout(`${w}x${h}`);
    await shot(`size-${w}`);
  }
  await browser.close();
  console.log(problems.length ? `${problems.length} problems` : 'no problems');
  process.exitCode = problems.length ? 1 : 0;
})();
