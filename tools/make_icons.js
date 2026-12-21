// Mağaza simgesi ve açılış ekranı kaynak görselleri (assets/). Sonra: npx capacitor-assets generate --android
const sharp = require('sharp');
const path = require('path');
const out = (f) => path.join(__dirname, '..', 'assets', f);
const BG = '#15302B', CREAM = '#F3EAD3', INK = '#1B1916', SHADOW = '#0C1C19', MUSTARD = '#EFA81B';

// 1024x1024 tuval, hayalet ortada (güvenli bölge: orta %66)
const ghost = (dx = 0, dy = 0, fill = CREAM, stroke = INK, eyes = true) => `
  <g transform="translate(${dx} ${dy})">
    <path d="M302 520 A210 210 0 0 1 722 520 L722 700 Q652 780 582 700 Q512 780 442 700 Q372 780 302 700 Z"
      fill="${fill}" stroke="${stroke}" stroke-width="22" stroke-linejoin="round"/>
    ${eyes ? `<ellipse cx="432" cy="520" rx="30" ry="44" fill="${INK}"/><ellipse cx="592" cy="520" rx="30" ry="44" fill="${INK}"/>` : ''}
  </g>`;
const art = `${ghost(26, 34, SHADOW, SHADOW, false)}${ghost()}
  <circle cx="738" cy="318" r="44" fill="${MUSTARD}" stroke="${INK}" stroke-width="18"/>`;
const svg = (inner, bg) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${inner}</svg>`;

(async () => {
  const big = `<g transform="translate(512 540) scale(1.32) translate(-512 -520)">${art}</g>`;
  await sharp(Buffer.from(svg(big, BG))).png().toFile(out('icon-only.png'));
  await sharp(Buffer.from(svg(big, BG))).resize(512, 512).png().toFile(out('store-icon-512.png'));
  const feat = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500"><rect width="1024" height="500" fill="${BG}"/>
    <g transform="translate(-52 -39) scale(0.55)">${art}</g>
    <text x="430" y="250" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="84" fill="${CREAM}">Hayalat Sen</text>
    <text x="434" y="310" font-family="Arial, sans-serif" font-size="30" fill="#92B3A6">Geçmişin bugüne yardım eder.</text></svg>`;
  await sharp(Buffer.from(feat)).png().toFile(out('store-feature-1024x500.png'));
  await sharp(Buffer.from(svg(art, null))).png().toFile(out('icon-foreground.png'));
  await sharp(Buffer.from(svg('', BG))).png().toFile(out('icon-background.png'));
  const splash = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732"><rect width="2732" height="2732" fill="${BG}"/><g transform="translate(854 854) scale(1.0)">${art}</g></svg>`;
  await sharp(Buffer.from(splash)).png().toFile(out('splash.png'));
  await sharp(Buffer.from(splash)).png().toFile(out('splash-dark.png'));
  console.log('assets yazıldı');
})();
