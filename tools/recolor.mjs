// Builds a new fighter's sprite sheet by recoloring an existing fighter.
//   node tools/recolor.mjs            rebuilds every fighter listed below
// Output: public/assets/fighters/<name>.png + .json ({ spriteId: [x, y, w, h] }).
// To use hand-drawn art instead, edit the PNG in place (and don't re-run this for that fighter).
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname;
const FIGHTERS = {
  volt: {
    // [first source id, count, first new id]: body frames, P1 portrait, P2 portrait, KO'd ladder portrait
    ranges: [[202, 62, 1200], [5001, 1, 5012], [6001, 1, 6012], [1152, 1, 1163]],
    colors: {
      'ffff00': '8a3ce6', 'ffff33': 'a866f5',   // fur
      'ffcc00': '66ffff',                       // speed streaks
      'ee0000': 'ffcc00',                       // boots
      '66ffff': 'ffee66', '00ccff': 'ffaa00',   // goggles
      '6699cc': 'cc8800',                       // goggle rims / outlines
      'cccc99': 'd9b8ff',                       // belly
    },
  },
};

const atlas = JSON.parse(readFileSync(ASSETS + 'sprites.json'));
const src = await sharp(ASSETS + 'sprites.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const hex = (b, o) => b.subarray(o, o + 3).toString('hex');

for (const [name, { ranges, colors }] of Object.entries(FIGHTERS)) {
  const ids = ranges.flatMap(([from, n, to]) => Array.from({ length: n }, (_, i) => [from + i, to + i]));
  const COLS = 10, CELL = 33;
  if (ids.some(([id]) => atlas[id][2] > 32 || atlas[id][3] > 32)) throw new Error(`${name}: frame larger than 32x32`);
  const width = COLS * CELL, height = Math.ceil(ids.length / COLS) * CELL;
  const out = Buffer.alloc(width * height * 4), frames = {};
  ids.forEach(([from, to], i) => {
    const [sx, sy, w, h] = atlas[from], dx = (i % COLS) * CELL, dy = Math.floor(i / COLS) * CELL;
    frames[to] = [dx, dy, w, h];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const s = ((sy + y) * src.info.width + sx + x) * 4, d = ((dy + y) * width + dx + x) * 4;
      src.data.copy(out, d, s, s + 4);
      const c = colors[hex(src.data, s)];
      if (c && src.data[s + 3]) Buffer.from(c, 'hex').copy(out, d);
    }
  });
  await sharp(out, { raw: { width, height, channels: 4 } }).png().toFile(`${ASSETS}fighters/${name}.png`);
  writeFileSync(`${ASSETS}fighters/${name}.json`, JSON.stringify(frames));
  console.log(name, ids.length, 'frames');
}
