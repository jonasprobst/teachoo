// Renders icons/icon.svg to the PNG sizes phones need. Needs Playwright: node tools/icons.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const dir = path.join(__dirname, '..', 'icons');
  const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
  const square = svg.replace('rx="112"', 'rx="0"');
  const inset = square.replace(/<\/rect>|(<rect width="512"[^>]*\/>)/, '$1<g transform="translate(51 51) scale(.8)">').replace('</svg>', '</g></svg>');
  const b = await chromium.launch(), p = await b.newPage();
  for (const [name, size, src] of [['icon-192', 192, svg], ['icon-512', 512, svg], ['icon-maskable-512', 512, inset], ['apple-touch-icon', 180, square]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
    await p.screenshot({ path: path.join(dir, name + '.png'), omitBackground: true });
  }
  await b.close();
})();
