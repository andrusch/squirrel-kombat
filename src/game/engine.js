// Core engine, ported from the original PowerPC code (sRun, sHandleSprites, sDetectCollision,
// OnSurface, sMakeSparks, sDoQuake ...). Integer pixels, fixed 30 Hz ticks.
import { playSound as playSnd } from './assets.js';

export const WORLD_W = 1024, WORLD_H = 768, SCREEN_W = 640, SCREEN_H = 480;

// ---------- random (sRand: (Random() & 0x7fff) % n) ----------
export const rand = n => (n <= 0 ? 0 : Math.floor(Math.random() * n));
export const rand1 = n => rand(n) + 1;

// ---------- sound indices (sPlaySound(i) -> 'snd ' 128+i) ----------
export const playSound = (i, v = 1) => playSnd(128 + i, v * (G.sfxVolume ?? 1));

// ---------- global game state ----------
export const G = {
  sprites: [],          // up to 200
  plats: [],
  scene: 0,
  numPlayers: 1,        // humans
  playMode: 0,          // 0 1-on-1, 1 practice, 2 tournament, 3 2-on-2
  chosen: [0, 1, 2, 3], // chosen character per slot
  life: [200, 200, 200, 200],
  score: [0, 0, 0, 0],
  wins: [0, 0],
  round: 1,
  blood: 0,             // 0 red, 1 off, 2 yellow
  superBlood: false,
  difficulty: 1,
  tick: 0,
  cam: { x: 192, y: 288, quakeX: 0, quakeY: 0 },
  sparks: [],
  quakes: [],
  elevator: null,
  camFollow: [-1, -1, -1, -1],
  paused: false,
  roundOver: false,
};

export function is2v2() { return G.numPlayers === 2 && G.playMode !== 0; }

// ---------- rects ----------
export const R = (l, t, r, b) => ({ t, l, b, r });
export const inset = (r, dh, dv) => ({ t: r.t + dv, l: r.l + dh, b: r.b - dv, r: r.r - dh });
export const sect = (a, b) => Math.max(a.l, b.l) < Math.min(a.r, b.r) && Math.max(a.t, b.t) < Math.min(a.b, b.b);
export function detect(a, b, ah = 0, av = 0, bh = 0, bv = 0) { return sect(inset(a, ah, av), inset(b, bh, bv)); }
export function offset(r, dx, dy) { r.l += dx; r.r += dx; r.t += dy; r.b += dy; }

// ---------- sprites ----------
// A sprite is a plain object mirroring the original 100-byte struct.
export function newSprite(o) {
  const s = Object.assign({
    picID: 0, nFrames: 1, frame: 0, inUse: true, rect: R(0, 0, 32, 32), w: 32, h: 32,
    proc: null, vx: 0, vy: 0, info: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], slot: 0,
    action1: 2, action2: 2, speed: 5, visible: true, dir: 0, world: true,
    counter: 0, delay: 2, invisible: 0, ch: -1, ai: null, alpha: 1, z: 0,
  }, o);
  if (!o.rect) s.rect = R(o.x || 0, o.y || 0, (o.x || 0) + s.w, (o.y || 0) + s.h);
  let i = G.sprites.findIndex(x => !x || !x.inUse);
  if (o.forceSlot !== undefined) i = o.forceSlot;
  else if (i < 0) i = G.sprites.length;
  if (i >= 200) return null;
  s.slot = i; G.sprites[i] = s;
  return s;
}
export function kill(s) { if (s) s.inUse = false; }
export function killAll() { G.sprites = []; G.sparks = []; G.quakes = []; }
export const countType = pic => G.sprites.reduce((n, s) => n + (s && s.inUse && s.picID === pic ? 1 : 0), 0);
export const player = i => G.sprites[i];

export function animStep(s, delay, lo0, hi0, lo1, hi1) {
  s.delay = delay;
  s.counter++;
  if (s.counter > s.delay) { s.frame++; s.counter = 0; }
  if (lo1 === undefined) { lo1 = lo0; hi1 = hi0; }
  if (s.dir === 0 && (s.frame < lo0 || s.frame > hi0)) s.frame = lo0;
  if (s.dir === 1 && (s.frame < lo1 || s.frame > hi1)) s.frame = lo1;
}

export function keepOnScreen(s) {
  let f = 0; const r = s.rect;
  if (r.r > WORLD_W) { offset(r, WORLD_W - r.r, 0); f |= 1; }
  if (r.l < 0) { offset(r, -r.l, 0); f |= 2; }
  if (r.b > WORLD_H) { offset(r, 0, WORLD_H - r.b); f |= 4; }
  return f;
}
export function inWorld(r) { return r.r > 0 && r.l < WORLD_W && r.b > 0 && r.t < WORLD_H; }

// ---------- platforms / OnSurface ----------
export function onSurface(rect, idx) {
  if (rect.b >= WORLD_H) return true;
  let p = { ...rect, b: rect.b + 2 };
  if (idx === 0 || idx === 1 || (is2v2() && (idx === 2 || idx === 3))) p = inset(p, 8, 0);
  const spr = G.sprites[idx];
  const vy = spr ? spr.vy : 0;
  const plats = G.elevator && G.elevator.inUse ? [...G.plats, G.elevator.rect] : G.plats;
  for (const pl of plats) {
    if (detect(p, pl) && p.b <= pl.t + 16 && vy >= 0) {
      const dy = pl.t + 1 - rect.b;
      if (spr && spr.rect === rect) offset(rect, 0, dy); else { rect.t += dy; rect.b += dy; }
      return true;
    }
  }
  return false;
}

// ---------- sparks (blood) ----------
const COLORS = { 205: '#dd0000', 69: '#ffee00', 33: '#000000', 273: '#ff8800', 0: '#ffffff' };
export function makeSparks(x, y, dir, count, life, speed, color, gravity = 1, w = 2, h = 2) {
  if (x < 0 || y < 0 || x > WORLD_W || y > WORLD_H) return;
  for (let i = 0; i < count && G.sparks.length < 250; i++) {
    const sp = speed + rand(5) - 2, side = rand(7) - 3;
    const s = { x: x + rand(5) - 2, y: y + rand(5) - 2, vx: 0, vy: 0, color: COLORS[color] || color, gravity, w, h, life };
    if (dir === 0) { s.vx = sp; s.vy = side; } else if (dir === 1) { s.vx = -sp; s.vy = side; }
    else if (dir === 2) { s.vy = sp; s.vx = side; } else { s.vy = -sp; s.vx = side; }
    G.sparks.push(s);
  }
}
export function handleSparks() {
  G.sparks = G.sparks.filter(s => {
    s.x += s.vx; s.y += s.vy; if (s.gravity) s.vy++;
    return --s.life > 0 && s.x >= 0 && s.y >= 0 && s.x <= WORLD_W && s.y <= WORLD_H;
  });
}

// ---------- quakes ----------
export function doQuake(duration, dh, dv) { G.quakes.push({ t: duration, dh, dv }); }
export function handleQuakes() {
  let qx = 0, qy = 0;
  G.quakes = G.quakes.filter(q => {
    const r = rand1(4);
    qx += r === 1 || r === 3 ? q.dh : -q.dh; qy += r === 1 || r === 4 ? q.dv : -q.dv;
    return --q.t >= 0;
  });
  G.cam.quakeX = qx; G.cam.quakeY = qy;
}

// ---------- camera: follow the human players (midpoint), clamped to the world ----------
export function handleCamera() {
  const ps = [0, 1, 2, 3].map(i => G.sprites[i]).filter(s => s && s.inUse && s.ch >= -1 && s.isPlayer);
  if (!ps.length) return;
  let focus = ps.filter(s => s.slot < G.numPlayers);
  if (!focus.length || G.numPlayers === 1) focus = [ps[0], ps.find(s => s.slot === ps[0].info[1]) || ps[0]];
  const minX = Math.min(...focus.map(s => s.rect.l)), maxX = Math.max(...focus.map(s => s.rect.r));
  const minY = Math.min(...focus.map(s => s.rect.t)), maxY = Math.max(...focus.map(s => s.rect.b));
  let cx = (minX + maxX) / 2 - SCREEN_W / 2, cy = (minY + maxY) / 2 - SCREEN_H / 2 - 40;
  // keep player 1 on screen in 1P even if the opponent runs off
  if (G.numPlayers === 1) {
    const p = ps[0];
    cx = Math.min(Math.max(cx, p.rect.r + 40 - SCREEN_W), p.rect.l - 40);
    cy = Math.min(Math.max(cy, p.rect.b + 40 - SCREEN_H), p.rect.t - 60);
  }
  const c = G.cam;
  c.x += Math.round((cx - c.x) * 0.35); c.y += Math.round((cy - c.y) * 0.35);
  c.x = Math.max(0, Math.min(WORLD_W - SCREEN_W, c.x));
  c.y = Math.max(0, Math.min(WORLD_H - SCREEN_H, c.y));
}
