// Saves the game and settings in this browser. Works without storage too.
const GAME = 'lantern.game', SETTINGS = 'lantern.settings';
let broken = false;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => {
  try {
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  } catch { broken = true; }
};
export const storageBroken = () => broken;

const DEFAULTS = { levels: ['hard', 'medium', 'medium', 'medium'], speed: 'normal', dim: true, autopass: false, bombWait: 4000 };
const VALID = {
  speed: (v) => ['slow', 'normal', 'fast'].includes(v), dim: (v) => typeof v === 'boolean', autopass: (v) => typeof v === 'boolean',
  bombWait: (v) => [0, 2000, 4000].includes(v),
  levels: (v) => Array.isArray(v) && v.length === 4 && v.every((x) => ['easy', 'medium', 'hard', 'expert'].includes(x)),
};
export function loadSettings() {
  const s = read(SETTINGS) ?? {}, out = { ...DEFAULTS };
  for (const k in VALID) if (VALID[k](s[k])) out[k] = s[k];
  return out;
}
export const saveSettings = (s) => write(SETTINGS, s);
export function loadGame() {
  const s = read(GAME);
  return s?.g?.v === 1 && Array.isArray(s.g.hands) ? s : null;
}
export const saveGame = (g, meta) => write(GAME, g && { g, meta });
