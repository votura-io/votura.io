// Votura brand geometry, and the sources for every generated brand asset.
//
// The logo SVGs in brand/<name>/ (exported from the round-2 logo concepts:
// B Tribar, D Monolith, E Blueprint) are the source of truth; this script reads
// their path data and writes:
//   brand/<name>/web/favicon.svg        favicon (mark enlarged for small sizes)
//   brand/<name>/web/site.webmanifest   web app manifest with the brand color
//   brand/<name>/web/figure.svg         still of the hero figure, shown without JavaScript
//                                       (set-brand.sh copies it to public/assets/img/)
//   <tmp>/<name>-touch.svg              full-bleed icon for apple-touch-icon.png
//   <tmp>/<name>-avatar.svg             profile picture, rendered to brand/<name>/github-avatar.png
//   <tmp>/og-<name>.html                1200x630 page, screenshotted to og-image.png
//
// Usage: node scripts/brand.mjs <project-root> <tmp-dir>
//        node scripts/brand.mjs --lockup      (prints the inline header lockup SVG)

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const BRANDS = {
  blueprint: { field: '#2B1585', mark: 'white lines', name: 'Blueprint' },
  monolith: { field: '#5A2BF0', mark: 'solid white', name: 'Monolith' },
  tribar: { field: '#10112B', mark: 'three tones', name: 'Tribar' },
};
const TRIBAR_TONES_ON_DARK = ['#5552FF', '#C3C8FF', '#2B2AA6'];
const BLUEPRINT_STROKE = 3.3;

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const markPaths = (svg) => [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
const TRIBAR = markPaths(read('brand/tribar/mark.svg'));
const MONOLITH = markPaths(read('brand/monolith/mark.svg'));
const WORDMARK = read('brand/monolith/lockup.svg').match(/translate\(287\.863 142\)" d="([^"]+)"/)[1];
if (TRIBAR.length !== 3 || MONOLITH.length !== 3) throw new Error('unexpected mark SVGs in brand/');

// One brand's mark as an SVG group. `color` is used by the one-color marks.
function markGroup(brand, transform, { color = '#FFFFFF', stroke = BLUEPRINT_STROKE } = {}) {
  if (brand === 'blueprint') {
    return `<g transform="${transform}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linejoin="round">${TRIBAR.map((d) => `<path d="${d}"/>`).join('')}</g>`;
  }
  if (brand === 'monolith') {
    return `<g transform="${transform}" fill="${color}">${MONOLITH.map((d) => `<path d="${d}"/>`).join('')}</g>`;
  }
  return `<g transform="${transform}">${TRIBAR.map((d, i) => `<path fill="${TRIBAR_TONES_ON_DARK[i]}" d="${d}"/>`).join('')}</g>`;
}

// Square icon. `large` enlarges the mark to 78% of the width (for favicons);
// `bleed` drops the rounded corners (iOS applies its own mask); `avatar` is
// full-bleed with a smaller mark that survives a circular crop (GitHub, social).
function icon(brand, { large = false, bleed = false, avatar = false } = {}) {
  const stroke = brand === 'blueprint' && (large || avatar) ? 5.5 : BLUEPRINT_STROKE;
  const pad = brand === 'blueprint' ? stroke / 2 : 0;
  const width = large ? 400 : avatar ? 290 : 317.4;
  const scale = width / (100 + 2 * pad);
  const height = (86.6 + 2 * pad) * scale;
  const x = (512 - width) / 2 + pad * scale;
  const y = 256 - height / 2 - (large ? 12 : avatar ? 8 : 15.4) + pad * scale;
  const rx = bleed || avatar ? 0 : 115.2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${rx}" fill="${BRANDS[brand].field}"/>${markGroup(brand, `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(5)})`, { stroke })}</svg>\n`;
}

// Inline lockup for the site header and footer: all three marks, CSS shows one.
export function inlineLockup() {
  const tribarGroup = TRIBAR.map((d, i) => `<path class="t${i + 1}" fill="${TRIBAR_TONES_ON_DARK[i]}" d="${d}"/>`).join('');
  return [
    '<svg class="lockup" viewBox="4 4 841.56 200" aria-hidden="true">',
    `<g class="mark mark--blueprint" transform="translate(7.671 7.671) scale(2.22463)" fill="none" stroke="currentColor" stroke-width="${BLUEPRINT_STROKE}" stroke-linejoin="round" display="none">${TRIBAR.map((d) => `<path d="${d}"/>`).join('')}</g>`,
    `<g class="mark mark--monolith" transform="translate(4 4) scale(2.3094)" fill="currentColor" display="none">${MONOLITH.map((d) => `<path d="${d}"/>`).join('')}</g>`,
    `<g class="mark mark--tribar" transform="translate(4 4) scale(2.3094)">${tribarGroup}</g>`,
    `<path class="wordmark" transform="translate(291.863 146)" fill="currentColor" d="${WORDMARK}"/>`,
    '</svg>',
  ].join('');
}

// The hero figure as a still, as public/assets/js/main.js draws it part way
// through encrypting "Hi Alice": each character above its 8 bits (a tile for 1, a
// point for 0), the first five already encrypted with the key (their bytes shown
// in hexadecimal), and the key's band over the sixth, with rings on the bits it
// flips. Above, the quantum computer that will try to read the result.
const FIGURE_COLORS = {
  // ink: lines, points and text; band: the key; tiles: the 1-bits (brightest last)
  tribar: { ink: '#C3C8FF', point: 0.55, ghost: 0.5, fill: ['#5552FF', 0.4], band: ['#5552FF', 0.26], tiles: [['#5552FF', 0.4], ['#8C8DFF', 0.6], ['#C3C8FF', 0.82]] },
  monolith: { ink: '#FFFFFF', point: 0.6, ghost: 0.6, fill: ['#FFFFFF', 0.2], band: ['#FFFFFF', 0.22], tiles: [['#FFFFFF', 0.28], ['#FFFFFF', 0.5], ['#FFFFFF', 0.85]] },
  blueprint: { ink: '#FFFFFF', point: 0.55, ghost: 0.5, fill: ['#B9A8FF', 0.26], band: ['#B9A8FF', 0.32], tiles: [['#B9A8FF', 0.35], ['#B9A8FF', 0.6], ['#FFFFFF', 0.85]] },
};

// A fixed pseudo-random sequence (mulberry32), so that the still never changes between builds.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function figureSvg(brand) {
  const color = FIGURE_COLORS[brand];
  const field = BRANDS[brand].field;
  const size = 480;
  const f = (n) => n.toFixed(1);
  const out = [];
  const display = `font-family="Sora, 'Avenir Next', 'Helvetica Neue', Arial, sans-serif"`;
  const serif = `font-family="'Source Serif 4', Georgia, serif" font-style="italic"`;

  // The quantum computer: plates, cables, and the chip in its holder (as in main.js).
  const x = size / 2;
  const plates = [0.095, 0.082, 0.07, 0.058, 0.046].map((h) => h * size);
  const gap = 0.032 * size;
  const level = (i) => 0.028 * size + i * gap;
  const last = level(plates.length - 1);
  const chipY = last + 0.04 * size;
  out.push(`<defs><radialGradient id="glow"><stop offset="0" stop-color="${color.tiles[1][0]}" stop-opacity="0.45"/><stop offset="1" stop-color="${color.tiles[1][0]}" stop-opacity="0"/></radialGradient></defs>`);
  out.push(`<path d="M${x} 0V${f(last)}" stroke="${color.ink}" stroke-opacity="${color.ghost}"/>`);
  const cables = [];
  for (let i = 0; i < plates.length - 1; i += 1) {
    const [a, b, w] = [level(i) + 2, level(i + 1) - 1, plates[i + 1]];
    [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8].forEach((k, n) => {
      const bend = (n % 2 ? 1 : -1) * Math.min(3, w * 0.06);
      const pts = Array.from({ length: 13 }, (_, j) => {
        const u = j / 12;
        return `${f(x + k * w + bend * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.3) / 0.4))))} ${f(a + (b - a) * u)}`;
      });
      cables.push(`<path d="M${pts.join('L')}" stroke-opacity="${n % 2 ? 0.3 : 0.42}"/>`);
    });
  }
  out.push(`<g fill="none" stroke="${color.ink}" stroke-linecap="round">${cables.join('')}</g>`);
  plates.forEach((rx, i) => {
    const y = level(i);
    const ry = rx * 0.22;
    out.push(`<path d="M${f(x + rx)} ${f(y + 2.5)}A${f(rx)} ${f(ry)} 0 0 1 ${f(x - rx)} ${f(y + 2.5)}" fill="none" stroke="${color.ink}" stroke-opacity="${(0.9 * color.ghost).toFixed(2)}"/>`);
    out.push(`<ellipse cx="${x}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${field}"/>`);
    out.push(`<ellipse cx="${x}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${color.fill[0]}" fill-opacity="${(0.6 * color.fill[1]).toFixed(2)}" stroke="${color.ink}" stroke-opacity="0.85"/>`);
    const [a0, a1] = [Math.PI * 0.3, Math.PI * 0.7];
    out.push(`<path d="M${f(x + rx * Math.cos(a0))} ${f(y + ry * Math.sin(a0))}A${f(rx)} ${f(ry)} 0 0 1 ${f(x + rx * Math.cos(a1))} ${f(y + ry * Math.sin(a1))}" fill="none" stroke="${color.ink}" stroke-width="1.5"/>`);
    if (i > 0) [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8].forEach((k) => out.push(`<circle cx="${f(x + k * rx)}" cy="${f(y + ry * 0.55)}" r="1" fill="${color.ink}" fill-opacity="0.7"/>`));
  });
  const c = 0.018 * size;
  out.push(`<circle cx="${x}" cy="${f(chipY)}" r="${f(0.085 * size)}" fill="url(#glow)"/>`);
  out.push(`<path d="M${f(x - c * 0.6)} ${f(last + 2)}V${f(chipY - c)}M${f(x + c * 0.6)} ${f(last + 2)}V${f(chipY - c)}" stroke="${color.ink}" stroke-opacity="0.85"/>`);
  out.push(`<rect x="${f(x - c)}" y="${f(chipY - c)}" width="${f(2 * c)}" height="${f(2 * c)}" fill="${field}" stroke="${color.ink}" stroke-opacity="0.85"/>`);
  for (let j = 0; j < 3; j += 1) for (let i = 0; i < 3; i += 1) out.push(`<circle cx="${f(x + (i - 1) * c * 0.6)}" cy="${f(chipY + (j - 1) * c * 0.6)}" r="${f(c * 0.13)}" fill="${color.ink}" fill-opacity="${[0.9, 0.5, 0.75][(i + j) % 3]}"/>`);
  out.push(`<text x="${f(x + 0.11 * size)}" y="${f(chipY - 0.03 * size)}" ${serif} font-size="14.4" fill="${color.ink}" fill-opacity="0.75" dominant-baseline="central">quantum computer</text>`);

  // The message: "Hi Alice", its first five characters encrypted with a random key.
  const message = 'Hi Alice';
  const N = 8;
  const random = seeded(2026);
  const key = Array.from({ length: N }, () => Math.floor(random() * 256));
  const done = 5; // columns already encrypted; the key's band is over this one
  const cell = 0.058 * size;
  const x0 = size / 2 - (N * cell) / 2;
  const y0 = 0.36 * size;
  const bit = (byte, row) => (byte >> (N - 1 - row)) & 1;
  const half = cell * 0.27;
  const [tone, opacity] = color.tiles[2];
  const kx = x0 + done * cell;
  out.push(`<rect x="${f(kx)}" y="${f(y0 - cell * 0.35)}" width="${f(cell)}" height="${f(N * cell + cell * 0.7)}" fill="${color.band[0]}" fill-opacity="${color.band[1]}" stroke="${color.ink}" stroke-opacity="0.5"/>`);
  const tiles = [];
  const points = [];
  const rings = [];
  for (let col = 0; col < N; col += 1) {
    const cx = x0 + (col + 0.5) * cell;
    const plain = message.charCodeAt(col);
    const value = col < done ? plain ^ key[col] : plain;
    if (col < done) out.push(`<text x="${f(cx)}" y="${f(y0 - cell * 0.82)}" ${display} font-size="${f(cell * 0.42)}" font-weight="500" fill="${color.ink}" fill-opacity="0.85" text-anchor="middle" dominant-baseline="central">${value.toString(16).toUpperCase().padStart(2, '0')}</text>`);
    else out.push(`<text x="${f(cx)}" y="${f(y0 - cell * 0.82)}" ${display} font-size="${f(cell * 0.72)}" font-weight="600" fill="${color.ink}" text-anchor="middle" dominant-baseline="central">${message[col]}</text>`);
    for (let row = 0; row < N; row += 1) {
      const cy = y0 + (row + 0.5) * cell;
      if (bit(value, row)) tiles.push(`M${f(cx - half)} ${f(cy - half)}h${f(2 * half)}v${f(2 * half)}h${f(-2 * half)}z`);
      else points.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="1.6"/>`);
      if (col === done && bit(key[col], row)) rings.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(cell * 0.4)}"/>`);
    }
  }
  out.push(`<path d="${tiles.join('')}" fill="${tone}" fill-opacity="${opacity}"/>`);
  out.push(`<g fill="${color.ink}" fill-opacity="${color.point}">${points.join('')}</g>`);
  out.push(`<g fill="none" stroke="${color.ink}" stroke-opacity="0.85">${rings.join('')}</g>`);
  const bottom = y0 + N * cell;
  out.push(`<text x="${f(kx + cell / 2)}" y="${f(bottom + cell * 0.8)}" ${serif} font-size="14.4" fill="${color.ink}" fill-opacity="0.75" text-anchor="middle" dominant-baseline="central">key</text>`);
  out.push(`<text x="${size / 2}" y="${f(bottom + cell * 1.65)}" ${serif} font-size="15.8" fill="${color.ink}" fill-opacity="0.75" text-anchor="middle" dominant-baseline="central">encrypting it with a key</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${out.join('')}</svg>\n`;
}

function ogHtml(brand) {
  const fonts = pathToFileURL(join(ROOT, 'public/assets/fonts')).href;
  const lockup = inlineLockup()
    .replace('class="lockup"', 'class="lockup" width="420"')
    .replace(/ display="none"/g, '');
  return `<!doctype html><html lang="en" data-brand="${brand}"><head><meta charset="utf-8"><style>
@font-face { font-family: Sora; src: url("${fonts}/sora-latin.woff2") format("woff2"); font-weight: 100 800; }
@font-face { font-family: "Source Serif 4"; font-style: italic; src: url("${fonts}/source-serif-4-italic-latin.woff2") format("woff2"); }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; background: ${BRANDS[brand].field}; color: #fff; font-family: Sora, sans-serif; }
.lockup { position: absolute; top: 88px; left: 88px; height: auto; }
.lockup .mark { display: none; }
[data-brand="blueprint"] .mark--blueprint, [data-brand="monolith"] .mark--monolith, [data-brand="tribar"] .mark--tribar { display: inline; }
.mark--blueprint path { stroke: #fff; }
.mark--monolith, .wordmark { fill: #fff; }
.t1 { fill: ${TRIBAR_TONES_ON_DARK[0]}; } .t2 { fill: ${TRIBAR_TONES_ON_DARK[1]}; } .t3 { fill: ${TRIBAR_TONES_ON_DARK[2]}; }
h1 { position: absolute; left: 88px; bottom: 92px; width: 640px; margin: 0; font-size: 62px; font-weight: 600; line-height: 1.05; letter-spacing: -0.03em; }
.figure { position: absolute; top: 55px; right: 10px; width: 520px; height: 520px; }
</style></head><body>${lockup}<h1>Cryptography, from proof to production.</h1>${figureSvg(brand).replace('<svg ', '<svg class="figure" ')}</body></html>\n`;
}

function manifest(brand) {
  return `${JSON.stringify({
    name: 'Votura',
    short_name: 'Votura',
    description: 'Cryptography research, consulting and engineering.',
    start_url: '/',
    display: 'browser',
    theme_color: BRANDS[brand].field,
    background_color: BRANDS[brand].field,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }, null, 2)}\n`;
}

if (process.argv[2] === '--lockup') {
  process.stdout.write(inlineLockup());
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [root, tmp] = process.argv.slice(2);
  if (!root || !tmp) throw new Error('usage: node scripts/brand.mjs <project-root> <tmp-dir>');
  for (const brand of Object.keys(BRANDS)) {
    const web = join(root, 'brand', brand, 'web');
    mkdirSync(web, { recursive: true });
    writeFileSync(join(web, 'favicon.svg'), icon(brand, { large: true }));
    writeFileSync(join(web, 'site.webmanifest'), manifest(brand));
    writeFileSync(join(web, 'figure.svg'), figureSvg(brand));
    writeFileSync(join(tmp, `${brand}-touch.svg`), icon(brand, { bleed: true }));
    writeFileSync(join(tmp, `${brand}-avatar.svg`), icon(brand, { avatar: true }));
    writeFileSync(join(tmp, `og-${brand}.html`), ogHtml(brand));
  }
}
