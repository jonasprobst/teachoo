// Original card artwork, drawn as inline SVG.
import { MAHJONG, DOG, PHOENIX, DRAGON, rankOf, suitOf } from '../engine/cards.js';
import { t, has } from '../strings.js';

const SUITS = [
  '<path d="M50 5C86 26 90 66 50 95 10 66 14 26 50 5Z"/><path class="cut" d="M50 26V88M50 50 68 38M50 50 32 38M50 68 68 56M50 68 32 56"/>',
  '<path d="M4 76C8 34 40 8 70 18 94 27 96 56 76 60 62 62 56 46 68 42 50 34 38 52 46 66 56 82 80 82 96 72V92H4Z"/>',
  '<path d="M54 4C58 28 86 40 82 68 79 86 66 96 50 96 32 96 18 85 18 66 18 50 30 44 32 28 41 34 45 42 44 51 54 41 58 22 54 4Z"/><path class="fillcut" d="M51 58C54 68 64 70 62 80 60 87 55 90 50 90 43 90 38 86 38 79 38 70 48 68 51 58Z"/>',
  '<path d="M60 5A46 46 0 1 0 95 62 36 36 0 0 1 60 5Z"/><path d="M76 14 80 25 91 29 80 33 76 44 72 33 61 29 72 25Z"/>',
];
export const suitSvg = (s) => `<svg class="suit" viewBox="0 0 100 100" aria-hidden="true">${SUITS[s]}</svg>`;

const ART = {
  // a sparrow on a reed
  [MAHJONG]: '<path class="b" d="M12 108C40 98 64 100 92 86" fill="none" stroke-width="5" stroke-linecap="round"/><path class="a" d="M20 60C24 40 44 34 58 40 60 30 72 24 82 31L95 36 84 42C86 62 72 82 50 82L18 96 28 76C22 72 19 66 20 60Z"/><path class="c" d="M30 60C42 52 56 54 66 62 58 74 44 76 34 70Z"/><circle class="e" cx="76" cy="36" r="3"/><path class="b" d="M48 82V97M58 80V94" fill="none" stroke-width="3.5"/>',
  // a dog looking back
  [DOG]: '<path class="a" d="M22 112C20 88 28 72 44 66L42 44 32 34 46 34C52 24 70 24 76 36L92 44C93 52 86 56 76 55 78 74 74 92 72 112H60L58 92C52 96 46 98 42 98L44 112Z"/><path class="c" d="M46 34C56 38 58 52 52 62 44 58 41 46 46 34Z"/><circle class="e" cx="70" cy="42" r="3"/><path class="a" d="M24 104C8 102 6 86 14 78 14 90 20 94 28 94Z"/><path class="b" d="M46 66C54 72 66 72 76 66" fill="none" stroke-width="5"/>',
  // a bird made of flames
  [PHOENIX]: '<path class="b2" d="M50 78C38 92 40 106 26 118 44 116 50 106 53 96 54 108 62 114 78 116 66 104 66 90 58 78Z"/><path class="a" d="M50 84C24 84 8 62 6 32 16 44 24 48 30 48 24 40 22 30 24 20 32 36 42 44 50 46 58 44 68 36 76 20 78 30 76 40 70 48 76 48 84 44 94 32 92 62 76 84 50 84Z"/><path class="c" d="M50 80C40 70 40 54 47 44 43 38 43 28 52 24 60 22 64 28 64 32L74 34 63 39C62 42 58 44 56 46 62 56 60 72 50 80Z"/><circle class="e" cx="56" cy="31" r="2.6"/><path class="b2" d="M52 24C48 18 50 12 56 8 55 14 60 16 58 23Z"/>',
  // a coiled dragon
  [DRAGON]: '<path class="a" fill="none" stroke-width="15" stroke-linecap="round" d="M66 44C40 34 22 48 26 64 30 80 76 66 78 86 80 106 44 110 24 102"/><path class="bs" fill="none" stroke-width="3" stroke-dasharray="3 6" d="M66 44C40 34 22 48 26 64 30 80 76 66 78 86 80 106 44 110 24 102"/><path class="a" d="M54 28 46 12 62 22 70 8 72 23C84 24 90 32 96 42 90 46 86 45 82 46L88 53C76 60 62 58 54 48Z"/><circle class="e" cx="74" cy="34" r="3.4"/><path class="c" d="M24 102 8 112 10 94Z"/><circle class="c" cx="22" cy="28" r="9"/>',
};
const KEY = { [MAHJONG]: 'mahjong', [DOG]: 'dog', [PHOENIX]: 'phoenix', [DRAGON]: 'dragon' };
export const artSvg = (c) => `<svg class="art" viewBox="0 0 100 124" aria-hidden="true">${ART[c]}</svg>`;

export const rankName = (r) => (has('rank.' + r) ? t('rank.' + r) : String(r));
export const cardName = (c) =>
  c < 52 ? t('card.name', { rank: rankName(rankOf(c)), suit: t('suit.' + suitOf(c)) }) : t('card.' + KEY[c]);

/** Card face. `tag` is button for cards you can tap. */
export function cardHtml(c, { tag = 'div', cls = '', attrs = '' } = {}) {
  const label = `aria-label="${cardName(c)}"`;
  const role = tag === 'div' ? 'role="img"' : 'type="button"';
  if (c >= 52) {
    const small = c === MAHJONG ? '1' : '';
    return `<${tag} class="card special ${KEY[c]} ${cls}" ${role} ${label} ${attrs}>${artSvg(c)}<span class="nm" aria-hidden="true">${small || t('card.' + KEY[c])}</span></${tag}>`;
  }
  return `<${tag} class="card s${suitOf(c)} ${cls}" ${role} ${label} ${attrs}><span class="rk" aria-hidden="true">${rankName(rankOf(c))}</span>${suitSvg(suitOf(c))}</${tag}>`;
}

export function describe(combo) {
  const vars = { rank: rankName(Math.floor(combo.rank)) };
  if (combo.type === 'single' && combo.cards[0] >= 52) {
    const c = combo.cards[0];
    if (c === PHOENIX) return combo.rank < 2 ? t('combo.phoenixLed') : t('combo.phoenixOver', vars);
    return t('card.' + KEY[c]);
  }
  return t('combo.' + combo.type, vars);
}

export const LOGO = `<svg class="logo" viewBox="0 0 120 120" aria-hidden="true">
<g transform="rotate(-9 60 60)"><rect x="16" y="26" width="52" height="74" rx="8" class="l1"/></g>
<g transform="rotate(8 60 60)"><rect x="50" y="26" width="52" height="74" rx="8" class="l1"/></g>
<path class="l2" d="M60 8V20M44 20H76L80 28H40ZM40 28C24 46 24 70 40 88H80C96 70 96 46 80 28ZM40 88H80L76 96H44ZM60 96V112"/>
<path class="l3" d="M60 28V88M48 28C40 46 40 70 48 88M72 28C80 46 80 70 72 88"/></svg>`;
