import { t } from '../strings.js';
import { MAHJONG, PHOENIX, rankOf, sumPoints } from '../engine/cards.js';
import { identify, isBomb, fulfilsWish, wishBinds } from '../engine/combos.js';
import { newGame, apply, viewFor, bombsFor, legalFor, canPass, canCallTichu, checkPlay, partnerOf, RuleError } from '../engine/game.js';
import { nextRequest, bombKey } from '../engine/driver.js';
import { LEVELS } from '../bots/bots.js';
import { cardHtml, describe, rankName, LOGO } from './art.js';
import { loadGame, saveGame, loadSettings, saveSettings, storageBroken } from './store.js';
import { ask } from './brain.js';

const ME = 0;
const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'), sheetBox = $('#sheet'), toastBox = $('#toast');
const settings = loadSettings();
const SPEED = { slow: 1500, normal: 900, fast: 380 };

let g = null; // engine state
let meta = null; // things only the interface needs, saved with the game
let sel = []; // selected cards
let push = [null, null, null]; // right, partner, left
let screen = 'home';
let epoch = 0; // bumped on every change, cancels anything a bot was still doing
let asked = new Set(), askedKey = '';
let bombWindow = false;
let sheetClose = null;

const freshMeta = () => ({ preTichu: 0, seenGot: 0, last: {}, taken: null });
const who = (s) => t('seat.' + s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// --- flow -------------------------------------------------------------------

function start(saved) {
  epoch++;
  g = saved?.g ?? newGame();
  meta = { ...freshMeta(), ...saved?.meta };
  sel = [];
  push = [null, null, null];
  asked = new Set();
  askedKey = '';
  bombWindow = false;
  screen = 'table';
  closeSheet();
  save();
  render();
  loop();
}
const save = () => g && saveGame(g, meta);

/** Apply an action, remember what to show for it, redraw. */
function commit(a) {
  const from = g.events.length, round = g.round;
  const before = g.trick;
  apply(g, a);
  epoch++;
  bombWindow = false;
  toastBox.classList.remove('show');
  if (g.round !== round) {
    meta = freshMeta();
    sel = [];
    push = [null, null, null];
  } else {
    if (a.type === 'play' && !before) { meta.last = {}; meta.taken = null; }
    for (const e of g.events.slice(from)) {
      if (e.t === 'play') { meta.last[e.seat] = { text: describe(e.combo), kind: 'play' }; meta.taken = null; }
      if (e.t === 'pass') meta.last[e.seat] = { text: t('act.pass'), kind: 'pass' };
      if (e.t === 'call') meta.last[e.seat] = { text: t(e.value === 200 ? 'act.grand' : 'act.tichu'), kind: 'call' };
      if (e.t === 'dog') { meta.last = { [e.seat]: { text: t('act.dogTo', { who: who(e.to) }), kind: 'play' } }; }
      if (e.t === 'give') meta.last[e.to] = { text: t('act.gets'), kind: 'take' };
      if (e.t === 'trick' && e.seat === e.to) meta.last = { [e.seat]: { text: t('act.take'), kind: 'take' } };
    }
  }
  sel = sel.filter((c) => g.hands[ME].includes(c));
  save();
  render(a.type === 'play');
}

/** An action by the human. Returns false and explains when it is not allowed. */
function human(a) {
  try {
    commit({ seat: ME, ...a });
  } catch (e) {
    if (!(e instanceof RuleError)) throw e;
    toast(t(e.code));
    return false;
  }
  closeSheet();
  loop();
  return true;
}

/** Runs the table until the human has to do something. */
async function loop() {
  const my = ++epoch;
  const gone = () => my !== epoch || screen !== 'table';
  const step = SPEED[settings.speed];
  while (g.phase !== 'gameEnd') {
    if (g.phase === 'push' && meta.preTichu !== g.round) {
      // Bots with a great hand may call before the cards are passed.
      const calls = await Promise.all([1, 2, 3].map((s) => ask(viewFor(g, s), settings.levels[s], 'tichu')));
      if (gone()) return;
      meta.preTichu = g.round;
      const first = calls.find(Boolean);
      if (first && canCallTichu(g, first.seat)) { commit(first); return loop(); }
    }
    if (g.phase === 'play' && g.push[ME].length && meta.seenGot !== g.round) return render(); // wait until the received cards were seen
    const key = bombKey(g);
    if (key !== askedKey) { askedKey = key; asked = new Set(); }
    const q = nextRequest(g, asked);
    if (q.what === 'next') return render();

    if (q.what === 'collect') {
      await wait(step * 0.9);
      if (gone()) return;
      commit({ type: 'collect' });
      return loop();
    }
    if (q.seat === ME) {
      if (q.what === 'bomb') {
        bombWindow = true;
        render();
        if (!settings.bombWait) return; // waits for a button
        await wait(settings.bombWait);
        if (gone()) return;
        asked.add(ME);
        bombWindow = false;
        render();
        continue;
      }
      if (q.what === 'turn' && settings.autopass && canPass(g, ME) && !legalFor(g, ME).length) {
        await wait(step * 0.6);
        if (gone()) return;
        commit({ type: 'pass', seat: ME });
        return loop();
      }
      if (q.what === 'give') giveSheet();
      return render();
    }

    render();
    const t0 = performance.now();
    const level = settings.levels[q.seat], view = viewFor(g, q.seat);
    let call = null;
    if (q.what === 'turn' && canCallTichu(g, q.seat)) call = await ask(view, level, 'tichu');
    if (gone()) return;
    if (call) {
      commit(call);
      await wait(step);
      return loop();
    }
    const action = await ask(view, level, q.what);
    if (gone()) return;
    if (q.what === 'bomb') asked.add(q.seat);
    else if (q.what !== 'push' && q.what !== 'grand') {
      const pace = action.type === 'pass' ? 0.6 : 1;
      await wait(Math.max(0, step * pace - (performance.now() - t0)));
      if (gone()) return;
    }
    if (!action) continue;
    commit(action);
    return loop();
  }
  render();
}

// --- helpers for the human's hand --------------------------------------------

const myOptions = () => (g.turn === ME && g.phase === 'play' ? legalFor(g, ME) : bombsFor(g, ME));

const ranksKey = (c) => (c < 52 ? rankOf(c) : c);
function playableCards() {
  const hand = g.hands[ME], ok = new Set();
  const want = new Map();
  for (const c of sel) want.set(ranksKey(c), (want.get(ranksKey(c)) ?? 0) + 1);
  for (const p of myOptions()) {
    if (isBomb(p)) {
      if (sel.every((c) => p.cards.includes(c))) p.cards.forEach((c) => ok.add(c));
      continue;
    }
    const have = new Map();
    for (const c of p.cards) have.set(ranksKey(c), (have.get(ranksKey(c)) ?? 0) + 1);
    let fits = true;
    for (const [r, n] of want) if ((have.get(r) ?? 0) < n) fits = false;
    if (!fits) continue;
    for (const c of hand) if ((have.get(ranksKey(c)) ?? 0) > (want.get(ranksKey(c)) ?? 0)) ok.add(c);
  }
  sel.forEach((c) => ok.add(c));
  return ok;
}

function playSelected() {
  const cards = [...sel];
  const err = checkPlay(g, ME, cards);
  if (err) return toast(t(err));
  if (cards.includes(MAHJONG)) return wishSheet(cards);
  human({ type: 'play', cards });
}

async function hint() {
  const my = epoch;
  if (g.phase === 'grand' && g.turn === ME) {
    const a = await ask(viewFor(g, ME), 'hard', 'grand');
    return my === epoch && toast(t(a.call ? 'hint.grandYes' : 'hint.grandNo'));
  }
  if (g.phase === 'push' && !g.push[ME]) {
    const a = await ask(viewFor(g, ME), 'hard', 'push');
    if (my !== epoch) return;
    push = a.cards;
    render();
    return toast(t('hint.push'));
  }
  if (bombWindow) {
    const a = await ask(viewFor(g, ME), 'expert', 'bomb');
    if (my !== epoch) return;
    if (a) { sel = [...a.cards]; render(); }
    return toast(t(a ? 'hint.bombYes' : 'hint.bombNo'));
  }
  if (g.phase !== 'play' || g.turn !== ME) return toast(t('hint.wait'));
  const a = await ask(viewFor(g, ME), 'expert', 'turn');
  if (my !== epoch) return;
  sel = a.type === 'play' ? [...a.cards] : [];
  render();
  toast(a.type === 'play' ? t('hint.play', { combo: describe(identify(a.cards, g.trick?.top)) }) : t('hint.pass'));
}

// --- drawing ------------------------------------------------------------------

function render(played = false) {
  document.body.dataset.screen = screen;
  // keep the keyboard focus on the same button while the table is redrawn
  const { do: button, card } = app.contains(document.activeElement) ? document.activeElement.dataset : {};
  app.innerHTML = screen === 'home' ? homeHtml() : tableHtml(played);
  if (button || card) $(button ? `[data-do="${button}"]` : `[data-card="${card}"]`, app)?.focus({ preventScroll: true });
}

const levelPicker = (seat, label) => `
  <fieldset class="levels"><legend>${label}</legend><div class="seg">
  ${LEVELS.map((l) => `<label><input type="radio" name="lv${seat}" data-level="${seat}" value="${l}" ${settings.levels[seat] === l ? 'checked' : ''}><span>${t('level.' + l)}</span></label>`).join('')}
  </div></fieldset>`;
const allLevels = () => levelPicker(2, t('home.partner')) + levelPicker(3, t('home.leftOpp')) + levelPicker(1, t('home.rightOpp'));

function homeHtml() {
  const saved = g ?? loadGame()?.g;
  const canGo = saved && saved.phase !== 'gameEnd';
  return `<main class="home">
    <header>${LOGO}<h1>${t('app.name')}</h1><p>${t('app.tagline')}</p></header>
    <div class="stack">
      ${canGo ? `<button class="btn main" data-do="continue">${t('home.continue')} <small>${saved.scores[0]} : ${saved.scores[1]}</small></button>` : ''}
      <button class="btn ${canGo ? '' : 'main'}" data-do="new">${t('home.new')}</button>
    </div>
    <section><h2>${t('home.players')}</h2>${allLevels()}</section>
    <div class="row"><button class="btn" data-do="rules">${t('home.rules')}</button><button class="btn" data-do="settings">${t('home.settings')}</button></div>
    ${matchMedia('(display-mode: standalone)').matches || navigator.standalone ? '' : `<p class="note">${t('home.install')}</p>`}
  </main>`;
}

const badge = (s) => (g.calls[s] ? `<b class="badge ${g.calls[s] === 200 ? 'grand' : ''}">${t(g.calls[s] === 200 ? 'badge.grand' : 'badge.tichu')}</b>` : '');
const cardsLeft = (n) => (n === 1 ? t('cards.left1') : t('cards.left', { n }));

function seatHtml(s) {
  const n = g.hands[s].length, place = g.out.indexOf(s), last = meta.last[s];
  const on = g.turn === s && g.phase !== 'grand';
  const top = g.trick?.seat === s;
  return `<div class="seat p${s} ${on ? 'on' : ''} ${top ? 'top' : ''} ${place >= 0 ? 'gone' : ''}">
    <div class="who"><strong>${who(s)}</strong><span>${t('level.' + settings.levels[s])}</span></div>
    <div class="left ${n <= 3 && n ? 'few' : ''}">${place >= 0 ? t('act.out' + (place + 1)) : `<i class="back"></i>${cardsLeft(n)}`}</div>
    ${badge(s)}
    <div class="last ${last?.kind ?? ''}">${last ? esc(last.text) : ''}</div>
  </div>`;
}

function fan(cards, big) {
  return `<div class="fan ${big ? 'big' : ''}" style="--n:${cards.length}">${cards.map((c) => cardHtml(c)).join('')}</div>`;
}
/** Put the cards of a combination in reading order, the Phoenix where it belongs. */
function ordered(combo) {
  const plain = combo.cards.filter((c) => c !== PHOENIX).sort((a, b) => a - b);
  if (combo.cards.includes(MAHJONG)) plain.unshift(plain.splice(plain.indexOf(MAHJONG), 1)[0]);
  if (combo.type === 'full') plain.sort((a, b) => (rankOf(b) === combo.rank) - (rankOf(a) === combo.rank) || a - b);
  if (plain.length === combo.cards.length) return plain;
  let at = plain.length;
  if (combo.type === 'straight') at = combo.cards.map((_, i) => combo.rank - combo.len + 1 + i).findIndex((r, i) => plain[i] === undefined || rankOf(plain[i]) !== r);
  if (combo.type === 'stairs') {
    const alone = plain.findIndex((c) => plain.filter((d) => rankOf(d) === rankOf(c)).length === 1);
    at = alone + 1;
  }
  if (combo.type === 'full') at = plain.filter((c) => rankOf(c) === combo.rank).length === 2 ? 2 : plain.length;
  plain.splice(at, 0, PHOENIX);
  return plain;
}

function centreHtml(played) {
  if (g.phase === 'grand') return g.turn === ME
    ? `<div class="ask"><h2>${t('grand.title')}</h2><p>${t('grand.text')}</p></div>` : `<p class="quiet">${t('table.grandWait')}</p>`;
  if (g.phase === 'push') {
    if (g.push[ME]) return `<p class="quiet">${t('table.pushWait')}</p>`;
    // shown as they sit: left, partner, right
    return `<div class="slots">${[2, 1, 0].map((i) => `<button class="slot" data-slot="${i}"><span>${t('push.for', { who: who(i + 1) })}</span>${push[i] === null ? `<i>${t('push.tap')}</i>` : cardHtml(push[i])}</button>`).join('')}</div>`;
  }
  if (showGot()) {
    return `<div class="slots got">${[2, 1, 0].map((i) => `<div class="slot"><span>${t('got.from', { who: who(i + 1) })}</span>${cardHtml(g.got[ME][i])}</div>`).join('')}</div>`;
  }
  const wish = g.wish ? `<div class="wish">${t('table.wish', { rank: rankName(g.wish) })}</div>` : '';
  if (!g.trick) return `${wish}<p class="quiet">${g.turn >= 0 && g.phase === 'play' ? (g.turn === ME ? '' : t('table.lead', { who: who(g.turn) })) : ''}</p>`;
  const plays = g.trick.plays, now = plays.at(-1), prev = plays.at(-2);
  const pot = sumPoints(plays.flatMap((p) => p.combo.cards));
  return `${wish}
    <div class="prev">${prev ? fan(ordered(prev.combo)) : ''}</div>
    <div class="now from${now.seat} ${played ? 'drop' : ''} ${isBomb(now.combo) ? 'boom' : ''}">${fan(ordered(now.combo), true)}
      <p><strong>${who(now.seat)}</strong> ${describe(now.combo)}</p></div>
    <div class="pot">${t('table.pot', { n: pot })}</div>`;
}

const showGot = () => g.phase === 'play' && g.got[ME]?.length === 3 && meta.seenGot !== g.round && !g.hasPlayed[ME];

function statusText() {
  if (g.phase === 'grand') return t('status.grand');
  if (g.phase === 'push') return g.push[ME] ? '' : t('status.push');
  if (showGot()) return t('status.got');
  if (bombWindow) return t('status.bomb');
  if (g.phase === 'play' && g.turn === ME) {
    const top = g.trick?.top ?? null;
    if (sel.length) {
      const err = checkPlay(g, ME, sel);
      const combo = identify(sel, top);
      if (combo && !err) return describe(combo);
      if (err && (combo || err !== 'err.noCombo')) return t(err);
    }
    if (g.wish && wishBinds(g.hands[ME], top, g.wish) && !fulfilsWish(sel, g.wish)) return t('status.mustWish', { rank: rankName(g.wish) });
    if (!top) return t('status.yourLead');
    const opts = legalFor(g, ME);
    if (!opts.length) return t('status.nothing');
    if (!isBomb(top) && opts.every(isBomb)) return t('status.onlyBomb');
    return t('status.yourTurn', { combo: describe(top) });
  }
  if (g.phase === 'collect') return '';
  if (g.out.includes(ME) && g.phase === 'play') return t('status.out');
  return g.turn > 0 ? t('status.thinking', { who: who(g.turn) }) : '';
}

function actionsHtml() {
  const b = (what, label, cls = '', off = false) => `<button class="btn ${cls}" data-do="${what}" ${off ? 'disabled' : ''}>${label}</button>`;
  if (g.phase === 'grand') return g.turn === ME ? b('grandNo', t('btn.grandNo'), 'main wide') + b('grandYes', t('btn.grandYes'), 'call wide') : '';
  if (g.phase === 'push' && !g.push[ME]) return b('hint', t('btn.hint')) + b('push', t('btn.push'), 'main wide', push.includes(null));
  if (showGot()) return b('gotOk', t('btn.ok'), 'main wide');
  if (g.phase === 'roundEnd' || g.phase === 'gameEnd') return '';
  if (bombWindow) return b('noBomb', t('btn.noBomb'), 'wide') + b('bomb', t('btn.bomb'), 'bomb wide');
  const mine = g.phase === 'play' && g.turn === ME;
  if (g.out.includes(ME)) return '';
  const bombs = !mine && bombsFor(g, ME).length;
  const ok = mine && sel.length && !checkPlay(g, ME, sel);
  return b('hint', t('btn.hint'), '', !mine) + b('moves', t('btn.moves'), '', !mine) +
    b('pass', t('btn.pass'), mine && !legalFor(g, ME).length ? 'main' : '', !mine || !canPass(g, ME)) +
    (bombs ? b('bomb', t('btn.bomb'), 'bomb') : b('play', t('btn.play'), 'main', !ok));
}

function tableHtml(played) {
  const hand = g.hands[ME].filter((c) => g.phase !== 'push' || !push.includes(c) || g.push[ME]);
  const mine = (g.phase === 'play' && g.turn === ME) || bombWindow;
  const ok = settings.dim && mine && !showGot() ? playableCards() : null;
  const cut = hand.length > 7 ? Math.ceil(hand.length / 2) : hand.length;
  const cards = (list) => `<div class="hrow">${list.map((c) => cardHtml(c, {
    tag: 'button', attrs: `data-card="${c}" aria-pressed="${sel.includes(c)}"`,
    cls: `${sel.includes(c) ? 'sel' : ''} ${ok && !ok.has(c) ? 'dim' : ''} ${showGot() && g.got[ME].includes(c) ? 'fresh' : ''}`,
  })).join('')}</div>`;
  const tichu = canCallTichu(g, ME) && !showGot();
  return `<div class="table" data-phase="${g.phase}">
    <header class="bar">
      <button class="icon" data-do="home" aria-label="${t('btn.home')}"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
      <button class="score" data-do="score" aria-label="${t('btn.score')}"><span>${t('team.0')} <b>${g.scores[0]}</b></span><span>${t('team.1')} <b>${g.scores[1]}</b></span></button>
      <button class="icon" data-do="rules" aria-label="${t('home.rules')}">?</button>
    </header>
    <div class="seats">${seatHtml(3)}${seatHtml(2)}${seatHtml(1)}</div>
    <main class="centre">${centreHtml(played)}</main>
    <section class="me ${mine || (g.turn === ME && g.phase !== 'play') ? 'on' : ''}">
      <div class="info"><p class="status" role="status">${statusText()}</p>${badge(ME)}
        ${tichu ? `<button class="btn call small" data-do="tichu">${t('btn.tichu')}</button>` : ''}</div>
      ${bombWindow && settings.bombWait ? `<div class="timer" style="--ms:${settings.bombWait}ms"></div>` : ''}
      <div class="hand">${hand.length > 7 ? cards(hand.slice(0, cut)) + cards(hand.slice(cut)) : cards(hand)}</div>
      <div class="actions">${actionsHtml()}</div>
    </section>
    ${g.phase === 'roundEnd' || g.phase === 'gameEnd' ? resultHtml() : ''}
  </div>`;
}

function resultHtml() {
  const r = g.result, over = g.phase === 'gameEnd';
  const line = (label, v, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th><td>${v[0]}</td><td>${v[1]}</td></tr>`;
  const calls = g.calls.map((c, s) => (c ? `<li>${t(s === r.out[0] ? 'round.made' : 'round.failed', { who: who(s), call: t(c === 200 ? 'btn.grandCall' : 'btn.tichu') })}</li>` : '')).join('');
  const last = [0, 1, 2, 3].filter((s) => !r.out.includes(s));
  return `<div class="over"><div class="panel" role="dialog" aria-modal="true" aria-labelledby="rt">
    <h2 id="rt">${over ? t(g.winner === 0 ? 'game.won' : 'game.lost') : t('round.title', { n: g.round })}</h2>
    ${over ? `<p>${t('game.after', { n: g.round })}</p>` : ''}
    ${r.double ? `<p class="double">${t('round.double')} ${t('team.' + (r.out[0] & 1))}: 200</p>` : ''}
    <table><thead><tr><td></td><th scope="col">${t('team.0')}</th><th scope="col">${t('team.1')}</th></tr></thead><tbody>
      ${line(t('round.cards'), r.cards)}${line(t('round.calls'), r.calls)}${line(t('round.total'), r.total)}${line(t('round.score'), r.scores, 'sum')}
    </tbody></table>
    <p>${t('round.order', { list: r.out.map(who).join(', ') })}${last.length === 1 ? '. ' + t('round.last', { who: who(last[0]) }) : ''}</p>
    ${calls ? `<ul>${calls}</ul>` : ''}
    <div class="stack">${over ? `<button class="btn main" data-do="again">${t('btn.again')}</button><button class="btn" data-do="home">${t('btn.menu')}</button>`
      : `<button class="btn main" data-do="next">${t('btn.next')}</button>`}</div>
  </div></div>`;
}

// --- sheets -------------------------------------------------------------------

function openSheet(title, body, { onClose, closable = true } = {}) {
  sheetClose = onClose ?? null;
  sheetBox.innerHTML = `<div class="over" ${closable ? 'data-do="close"' : ''}><div class="panel" role="dialog" aria-modal="true" aria-labelledby="st">
    <div class="head"><h2 id="st" tabindex="-1">${title}</h2>${closable ? `<button class="icon" data-do="close" aria-label="${t('btn.close')}">✕</button>` : ''}</div>${body}</div></div>`;
  $('#st').focus();
}
function closeSheet() {
  const f = sheetClose;
  sheetClose = null;
  sheetBox.innerHTML = '';
  f?.();
}
const confirmSheet = (title, text, yes, doYes, cls = 'main') =>
  openSheet(title, `<p>${text}</p><div class="row"><button class="btn" data-do="close">${t('btn.cancel')}</button><button class="btn ${cls}" data-do="${doYes}">${yes}</button></div>`);

let wishCards = null;
function wishSheet(cards) {
  wishCards = cards;
  const ranks = Array.from({ length: 13 }, (_, i) => i + 2);
  openSheet(t('wish.title'), `<p>${t('wish.text')}</p><div class="ranks">${ranks.map((r) => `<button class="btn" data-wish="${r}">${rankName(r)}</button>`).join('')}
    <button class="btn wide" data-wish="0">${t('wish.none')}</button></div>`);
}
function giveSheet() {
  const n = sumPoints(g.trick.plays.flatMap((p) => p.combo.cards));
  openSheet(t('give.title'), `<p>${t('give.text', { n })}</p><div class="row">${[3, 1].map((s) => `<button class="btn main tall" data-give="${s}">${who(s)}<small>${g.out.includes(s) ? t('act.out' + (g.out.indexOf(s) + 1)) : cardsLeft(g.hands[s].length)}</small></button>`).join('')}</div>`, { closable: false });
}
let movesList = [];
function movesSheet() {
  movesList = myOptions();
  const groups = {};
  movesList.forEach((p, i) => (groups[t('group.' + p.type)] ??= []).push(i));
  const html = Object.entries(groups).map(([name, ids]) => `<h3>${name}</h3><div class="moves">${ids.map((i) => `<button data-move="${i}" aria-label="${describe(movesList[i])}">${fan(ordered(movesList[i]))}</button>`).join('')}</div>`).join('');
  openSheet(t('moves.title', { n: movesList.length }), movesList.length ? `<p>${t('moves.tap')}</p>${html}` : `<p>${t('moves.none')}</p>`);
}
function bombAction() {
  const bombs = bombsFor(g, ME);
  if (!bombs.length) return;
  const chosen = bombs.find((b) => b.cards.length === sel.length && b.cards.every((c) => sel.includes(c)));
  if (chosen || bombs.length === 1) return human({ type: 'play', cards: (chosen ?? bombs[0]).cards });
  epoch++; // stop the clock while choosing
  movesList = bombs;
  openSheet(t('bomb.title'), `<div class="moves">${bombs.map((b, i) => `<button data-bomb="${i}" aria-label="${describe(b)}">${fan(b.cards)}</button>`).join('')}</div>`, { onClose: loop });
}
function scoreSheet() {
  const rows = g.log.map((r, i) => `<tr><th scope="row">${i + 1}</th><td>${r.total[0]}</td><td>${r.total[1]}</td><td>${r.scores[0]} : ${r.scores[1]}</td></tr>`).join('');
  openSheet(t('score.title'), rows ? `<table><thead><tr><th scope="col">${t('score.round')}</th><th scope="col">${t('team.0')}</th><th scope="col">${t('team.1')}</th><th scope="col">${t('round.score')}</th></tr></thead><tbody>${rows}</tbody></table>` : `<p>${t('score.none')}</p>`);
}
function settingsSheet() {
  const seg = (name, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" data-set="${name}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const sw = (name, label) => `<label class="switch"><span>${label}</span><input type="checkbox" data-set="${name}" ${settings[name] ? 'checked' : ''}></label>`;
  openSheet(t('set.title'), `
    <fieldset><legend>${t('set.speed')}</legend>${seg('speed', [['slow', t('set.slow')], ['normal', t('set.normal')], ['fast', t('set.fast')]], settings.speed)}</fieldset>
    <fieldset><legend>${t('set.bombWait')}</legend>${seg('bombWait', [[2000, t('set.bomb2')], [4000, t('set.bomb4')], [0, t('set.bomb0')]], settings.bombWait)}</fieldset>
    ${sw('dim', t('set.dim'))}${sw('autopass', t('set.autopass'))}
    <h3>${t('set.levels')}</h3><p class="note">${t('set.levelsNote')}</p>${allLevels()}`, { onClose: () => render() });
}

let toastTimer = 0;
function toast(text) {
  toastBox.textContent = text;
  toastBox.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBox.classList.remove('show'), 2600);
}

// --- input --------------------------------------------------------------------

const DO = {
  continue: () => (g ? start({ g, meta }) : start(loadGame())),
  new: () => {
    const saved = g ?? loadGame()?.g;
    if (saved && saved.phase !== 'gameEnd') confirmSheet(t('home.new'), t('home.confirmNew'), t('home.new'), 'newYes');
    else start(null);
  },
  newYes: () => start(null),
  again: () => start(null),
  home: () => { epoch++; bombWindow = false; screen = 'home'; closeSheet(); render(); scrollTo(0, 0); },
  rules: () => openSheet(t('rules.title'), `<div class="rules">${t('rules.html')}</div>`),
  settings: settingsSheet,
  score: scoreSheet,
  close: closeSheet,
  next: () => { commit({ type: 'next' }); loop(); },
  grandYes: () => human({ type: 'grand', call: true }),
  grandNo: () => human({ type: 'grand', call: false }),
  tichu: () => confirmSheet(t('tichu.title'), t('tichu.text'), t('btn.tichuYes'), 'tichuYes', 'call'),
  tichuYes: () => human({ type: 'tichu' }),
  push: () => { if (!push.includes(null)) human({ type: 'push', cards: push }); },
  gotOk: () => { meta.seenGot = g.round; save(); render(); loop(); },
  hint,
  moves: movesSheet,
  pass: () => human({ type: 'pass' }),
  play: playSelected,
  bomb: bombAction,
  noBomb: () => { asked.add(ME); bombWindow = false; render(); loop(); },
};

function tapCard(c) {
  if (g.phase === 'grand' || showGot()) return;
  if (g.phase === 'push') {
    if (g.push[ME]) return;
    const free = [2, 1, 0].find((i) => push[i] === null); // fill as shown: left to right
    if (free === undefined) return;
    push[free] = c;
  } else sel = sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c];
  render();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-do],[data-card],[data-slot],[data-wish],[data-give],[data-move],[data-bomb]');
  if (!el || el.disabled) return;
  const d = el.dataset;
  if (d.do) {
    if (d.do === 'close' && el.classList.contains('over') && e.target !== el) return; // tapped inside the panel
    DO[d.do]();
  } else if (d.card) tapCard(Number(d.card));
  else if (d.slot) { push[d.slot] = null; render(); }
  else if (d.wish) human({ type: 'play', cards: wishCards, wish: Number(d.wish) || undefined });
  else if (d.give) human({ type: 'give', to: Number(d.give) });
  else if (d.move) { sel = [...movesList[d.move].cards]; closeSheet(); render(); }
  else if (d.bomb) { const b = movesList[d.bomb]; sheetClose = null; human({ type: 'play', cards: b.cards }); }
});
document.addEventListener('change', ({ target: el }) => {
  if (el.dataset.level) settings.levels[el.dataset.level] = el.value;
  else if (el.dataset.set) {
    settings[el.dataset.set] = el.type === 'checkbox' ? el.checked : el.dataset.set === 'bombWait' ? Number(el.value) : el.value;
  } else return;
  saveSettings(settings);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('.over[data-do="close"]', sheetBox)) closeSheet();
});

document.title = t('app.name');
document.documentElement.lang = t('lang');
saveSettings(settings);
render();
if (storageBroken()) toast(t('err.storage'));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// lets the browser test look at the state
window.__lantern = { get g() { return g; }, get meta() { return meta; }, partnerOf };
