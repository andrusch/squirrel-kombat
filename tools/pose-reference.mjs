// Draws docs/character-art/pose-reference.png: the 30 poses, numbered, as Ed (top) and Speedy (bottom) do them.
//   node tools/pose-reference.mjs
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { POSES, COLS } from './poses.mjs';

const at = p => new URL('../' + p, import.meta.url).pathname;
const atlas = JSON.parse(readFileSync(at('public/assets/sprites.json')));
const S = 4, W = 290, H = 178, ops = [];
for (const [i, p] of POSES.entries()) {
  const x = (i % COLS) * W, y = Math.floor(i / COLS) * H;
  for (const [k, base] of [128, 202].entries()) {
    const [left, top, width, height] = atlas[base + p.frame];
    const input = await sharp(at('public/assets/sprites.png')).extract({ left, top, width, height }).resize(width * S, height * S, { kernel: 'nearest' }).png().toBuffer();
    ops.push({ input, left: x + 10 + k * 138, top: y + 38 });
  }
  ops.push({ input: Buffer.from(`<svg width="${W}" height="${H}"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="none" stroke="#9a9ac0"/><text x="10" y="25" font-family="Arial" font-size="18" font-weight="bold" fill="#fff">${i + 1}. ${p.name}</text></svg>`), left: x, top: y });
}
const out = at('docs/character-art/pose-reference.png');
const base = await sharp({ create: { width: W * COLS, height: H * Math.ceil(POSES.length / COLS), channels: 4, background: '#606090' } }).png().toBuffer();
// composite boxes first, sprites on top
await sharp(base).composite([...ops].sort((a, b) => (a.input[0] === 60 ? 0 : 1) - (b.input[0] === 60 ? 0 : 1))).png().toFile(out);
