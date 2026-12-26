// Turns an artist's pose sheet into a fighter's game sprites. See docs/character-art/README.md.
//   node tools/import-art.mjs <name> <art folder> --index <n> --pic <first sprite id> [--palette 1a1a1a,ff8800,...]
//
// The art folder holds sheet.png (6 columns x 5 rows, or more rows for special poses) and/or single
// poses named pose-1.png, pose-2.png ... A single pose replaces that cell of the sheet.
// Writes public/assets/fighters/<name>.png + .json, and preview.png in the art folder.
import sharp from 'sharp';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { POSES, COLS } from './poses.mjs';

const fail = msg => { console.error('Error: ' + msg); process.exit(1); };
const { values: opt, positionals: [name, dir] } = parseArgs({ allowPositionals: true, options: { index: { type: 'string' }, pic: { type: 'string' }, palette: { type: 'string' } } });
if (!name || !dir || !opt.index || !opt.pic) fail('usage: node tools/import-art.mjs <name> <art folder> --index <n> --pic <first sprite id> [--palette hex,hex,...]');
if (!/^[a-z0-9-]+$/.test(name)) fail('use lowercase letters, digits and dashes for the name');
const index = Number(opt.index), pic = Number(opt.pic);
if (!Number.isInteger(index) || !Number.isInteger(pic)) fail('--index and --pic must be whole numbers');
if (!existsSync(dir)) fail(`no such folder: ${dir}`);
const palette = opt.palette?.split(',').map(h => {
  if (!/^#?[0-9a-f]{6}$/i.test(h.trim())) fail(`bad palette color "${h}" (use 6 hex digits)`);
  return [...Buffer.from(h.trim().replace('#', ''), 'hex')];
});

const SIZE = 32;
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const load = f => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const isBackground = (r, g, b, a) => a < 128 || dist2([r, g, b], [255, 0, 255]) < 110 ** 2;

// Shrinks one region to 32x32. Each game pixel takes the most common color under it, which keeps edges crisp.
function shrink({ data, info }, x0, y0, w, h) {
  const out = Buffer.alloc(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const xa = Math.floor(x0 + x * w / SIZE), xb = Math.max(xa + 1, Math.floor(x0 + (x + 1) * w / SIZE));
    const ya = Math.floor(y0 + y * h / SIZE), yb = Math.max(ya + 1, Math.floor(y0 + (y + 1) * h / SIZE));
    const bins = new Map(); let clear = 0, total = 0;
    for (let sy = ya; sy < yb; sy++) for (let sx = xa; sx < xb; sx++) {
      const o = (sy * info.width + sx) * 4, [r, g, b, a] = data.subarray(o, o + 4);
      total++;
      if (isBackground(r, g, b, a)) { clear++; continue; }
      const key = (r >> 5) << 6 | (g >> 5) << 3 | b >> 5, bin = bins.get(key) || [0, 0, 0, 0];
      bin[0]++; bin[1] += r; bin[2] += g; bin[3] += b; bins.set(key, bin);
    }
    if (clear * 2 >= total) continue;
    const [n, r, g, b] = [...bins.values()].reduce((m, v) => (v[0] > m[0] ? v : m));
    let c = [r / n, g / n, b / n].map(Math.round);
    if (palette) c = palette.reduce((m, p) => (dist2(p, c) < dist2(m, c) ? p : m));
    out.set([...c, 255], (y * SIZE + x) * 4);
  }
  return out;
}
function mirror(src) {
  const out = Buffer.alloc(src.length);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) src.copy(out, (y * SIZE + x) * 4, (y * SIZE + SIZE - 1 - x) * 4, (y * SIZE + SIZE - x) * 4);
  return out;
}
const inked = f => { let n = 0; for (let i = 3; i < f.length; i += 4) if (f[i]) n++; return n; };

// ---------- read the art ----------
const poses = [];
if (existsSync(join(dir, 'sheet.png'))) {
  const img = await load(join(dir, 'sheet.png')), { width, height } = img.info;
  const cw = width / COLS, rows = Math.round(height / cw), ch = height / rows;
  if (rows < 5 || Math.abs(ch / cw - 1) > 0.05) fail(`sheet.png is ${width}x${height}; it needs ${COLS} columns and at least 5 rows of square cells (for example 1536x1280)`);
  for (let i = 0; i < COLS * rows; i++) poses.push(shrink(img, (i % COLS) * cw, Math.floor(i / COLS) * ch, cw, ch));
}
for (const file of readdirSync(dir)) {
  const m = /^pose-(\d+)\.png$/.exec(file);
  if (!m) continue;
  const img = await load(join(dir, file)), { width, height } = img.info;
  if (m[1] < 1 || Math.abs(width / height - 1) > 0.05) fail(`${file} must be numbered from 1 and square`);
  poses[m[1] - 1] = shrink(img, 0, 0, width, height);
}
while (poses.length > POSES.length && (!poses.at(-1) || !inked(poses.at(-1)))) poses.pop();   // unused special cells
const label = i => `pose ${i + 1} (${POSES[i]?.name ?? 'special ' + (i + 1 - POSES.length)})`;
const missing = Array.from({ length: Math.max(poses.length, POSES.length) }, (_, i) => i).filter(i => !poses[i] || !inked(poses[i]));
if (missing.length) fail('missing or empty: ' + missing.map(label).join(', '));

// ---------- checks worth a look, but not fatal ----------
const grounded = [1, 2, 3, 4, 5, 6, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 29, 30];
for (const [i, f] of poses.entries()) {
  if (inked(f) > SIZE * SIZE * 0.9) console.warn(`Warning: ${label(i)} fills its whole cell; is the background flat #FF00FF or transparent?`);
  else if (inked(f) < 150) console.warn(`Warning: ${label(i)} is very small`);
  if (grounded.includes(i + 1) && !f.subarray((SIZE - 2) * SIZE * 4).some((v, k) => k % 4 === 3 && v)) console.warn(`Warning: ${label(i)} floats above the bottom of its cell`);
}

// ---------- write the game sheet ----------
const frames = new Map();   // sprite id -> pixels
poses.forEach((f, i) => {
  const s = i - POSES.length, { frame, left } = POSES[i] ?? { frame: 60 + 2 * s, left: 61 + 2 * s };
  frames.set(pic + frame, f); frames.set(pic + left, mirror(f));
});
const bodyFrames = frames.size;
frames.set(5000 + index, poses[0]); frames.set(6000 + index, mirror(poses[0])); frames.set(1151 + index, mirror(poses[17]));

const assets = new URL('../public/assets/', import.meta.url).pathname;
const taken = new Map(Object.keys(JSON.parse(readFileSync(assets + 'sprites.json'))).map(id => [Number(id), 'the original game']));
for (const f of readdirSync(assets + 'fighters')) if (f.endsWith('.json') && f !== name + '.json') for (const id in JSON.parse(readFileSync(`${assets}fighters/${f}`))) taken.set(Number(id), f);
for (const id of frames.keys()) if (taken.has(id)) fail(`sprite id ${id} is already used by ${taken.get(id)}; pick another --pic or --index`);

const PER_ROW = 10, CELL = SIZE + 1, ids = [...frames.keys()].sort((a, b) => a - b);
const width = PER_ROW * CELL, height = Math.ceil(ids.length / PER_ROW) * CELL, out = Buffer.alloc(width * height * 4), map = {};
ids.forEach((id, i) => {
  const x = (i % PER_ROW) * CELL, y = Math.floor(i / PER_ROW) * CELL;
  map[id] = [x, y, SIZE, SIZE];
  for (let r = 0; r < SIZE; r++) frames.get(id).copy(out, ((y + r) * width + x) * 4, r * SIZE * 4, (r + 1) * SIZE * 4);
});
const sheet = sharp(out, { raw: { width, height, channels: 4 } });
await sheet.clone().png().toFile(`${assets}fighters/${name}.png`);
writeFileSync(`${assets}fighters/${name}.json`, JSON.stringify(map));
await sheet.clone().flatten({ background: '#6090d0' }).resize(width * 4, height * 4, { kernel: 'nearest' }).png().toFile(join(dir, 'preview.png'));
console.log(`${name}: ${poses.length} poses -> ${ids.length} sprites. Check ${join(dir, 'preview.png')}`);
console.log(`CHARS entry for player.js: { name: '${name[0].toUpperCase() + name.slice(1)}', pic: ${pic}, n: ${bodyFrames}, speed: 5 },`);
