// Scene sprites and hazards: NewSceneSprites + sMyRun spawns (leaves, death acorns, nests/birds,
// elevator, eyes, butterflies, snow, snowballs, flocks, Great Wall blocks).
import { G, R, rand, rand1, detect, offset, onSurface, newSprite, kill, countType, makeSparks, keepOnScreen, inWorld, WORLD_W, WORLD_H, is2v2 } from './engine.js';
import { hooks, doDamage, setHurt } from './player.js';

const S = i => G.sprites[i];
const anim = (p, delay, n, base = 0) => { if (++p.counter > delay) { p.a = ((p.a || 0) + 1) % n; p.counter = 0; } p.frame = base + (p.a || 0); };
const targets = () => (is2v2() ? [0, 1, 2, 3] : [0, 1]).map(S).filter(s => s && s.inUse && s.isPlayer && !s.hidden);

function hazardHit(t, dmg, kvx, kvy) {
  doDamage(t, dmg, -1);
  t.vx += kvx; t.vy += kvy; t.dir = 1;
  if (t.action2 !== 17 && !t.isDummy) { t.frame = 34; setHurt(t); } else if (t.action2 !== 17) setHurt(t);
  t.info[2] = 0;
}

// ---------- Forest ----------
let leafVy = 3;
function newLeaf() { leafVy = 2 + rand(3); const x = rand(1008); return newSprite({ picID: 1082, rect: R(x, -16, x + 16, 0), w: 16, h: 16, vy: leafVy, proc: handleLeaf }); }
function handleLeaf(p) {
  offset(p.rect, p.vx, p.vy);
  if (rand(40) < 2) p.vx = Math.max(-2, Math.min(2, p.vx + rand(3) - 1));
  anim(p, 7, 4);
  if (p.rect.t > WORLD_H) kill(p);
}
function newDeathAcorn() { const x = rand(1004); newSprite({ picID: 591, rect: R(x, -29, x + 20, 0), w: 20, h: 29, proc: handleAcorn }); }
function handleAcorn(p) {
  p.vy = Math.min(p.vy + 1, 14); offset(p.rect, 0, p.vy);
  for (const t of targets()) if (detect(p.rect, t.rect, 5, 5, 2, 2)) { hazardHit(t, 25, -rand(7) - 3, -9); return kill(p); }
  if (p.rect.t > WORLD_H) kill(p);
}
function handleElevator(p) {
  if (p.state === 0) { offset(p.rect, 0, 2); if (p.rect.t > 704) p.state = 1; }
  else { offset(p.rect, 0, -2); if (p.rect.t < 200) p.state = 0; }
}
function handleEye(p) {
  if (p.state === 0) { p.frame = 0; if (rand(640) > 635) p.state = 1; }
  else if (p.state === 1) { if (++p.counter > 4) { p.frame++; p.counter = 0; } if (p.frame >= 5) { p.frame = 5; p.state = 2; } }
  else if (p.state === 2) { if (rand(10) > 7) p.state = 3; }
  else { if (++p.counter > 4) { p.frame--; p.counter = 0; } if (p.frame <= 0) { p.frame = 0; p.state = 0; } }
}
function handleNest(p) {
  let touched = false;
  for (const t of targets()) {
    if (detect(p.rect, t.rect, 2, 2, 2, 2)) {
      touched = true;
      if (p.last !== t.slot) { p.last = t.slot; newSprite({ picID: 1087, rect: R(1012, -100, 1036, -86), w: 24, h: 14, life: 200, target: t.slot, proc: handleBird }); }
    }
  }
  if (!touched) p.last = -1;
}
function steerTo(p, t, max) {
  if (rand(2)) { if (t.r > p.rect.r) p.vx += rand1(2); if (t.r < p.rect.r) p.vx -= rand1(2); }
  if (rand(2)) { if (t.b > p.rect.b) p.vy += rand1(2); if (t.t < p.rect.t) p.vy -= rand1(2); }
  p.vx = Math.max(-max, Math.min(max, p.vx));
  if (p.vy > max + 1) p.vy = max; if (p.vy < -max + 1) p.vy = -max;
}
function handleBird(p) {
  if (--p.life <= 0) { for (const d of [3, 2, 0, 1]) makeSparks(p.rect.l + 12, p.rect.t + 7, d, 10, 20, 7, '#3355ff', 0); return kill(p); }
  offset(p.rect, p.vx, p.vy);
  if (++p.counter > 1) { p.a = ((p.a || 0) + 1) % 3; p.counter = 0; }
  p.frame = (p.vx >= 0 ? 0 : 3) + (p.a || 0);
  const t = S(p.target);
  if (t && t.inUse) {
    steerTo(p, t.rect, 9);
    if (detect(p.rect, t.rect, 5, 5, 2, 2) && !t.hidden) { hazardHit(t, 18, -rand(7) - 3, -3); return kill(p); }
  }
  if (p.rect.t > 0) keepOnScreen(p);
}

// ---------- Field ----------
function handleButterfly(p) {
  offset(p.rect, p.vx, p.vy);
  if (p.rect.l < 0 || p.rect.r > WORLD_W) p.vx = -p.vx;
  if (p.rect.t < 0 || p.rect.b > WORLD_H) p.vy = -p.vy;
  if (rand(20) < 3) p.vx = Math.max(-4, Math.min(4, p.vx + rand(3) - 1));
  if (rand(20) < 3) p.vy = Math.max(-4, Math.min(4, p.vy + rand(3) - 1));
  anim(p, 5, 4, p.vx >= 0 ? 0 : 4);
}

// ---------- Tundra ----------
function newSnow() { const x = rand(1018); return newSprite({ picID: 'snow', rect: R(x, -6, x + 6, 0), w: 6, h: 6, vy: 2 + rand(3), proc: handleLeaf2 }); }
function handleLeaf2(p) { offset(p.rect, p.vx, p.vy); if (rand(40) < 2) p.vx = Math.max(-2, Math.min(2, p.vx + rand(3) - 1)); if (p.rect.t > WORLD_H) kill(p); }
function newSnowBall() {
  const y = 200 + rand(536), right = rand(2);
  const x = right ? 1020 : -28;
  newSprite({ picID: 1103, rect: R(x, y, x + 32, y + 32), vx: right ? -9 + rand(7) - 3 : 9 + rand(7) - 3, proc: handleSnowBall });
}
function handleSnowBall(p) {
  offset(p.rect, p.vx, p.vy); p.vy++;
  if (onSurface(p.rect, -1) || p.rect.b > WORLD_H || p.rect.t < 0) { p.vy = Math.trunc(p.vy * -0.75); if (p.rect.b > WORLD_H) offset(p.rect, 0, WORLD_H - p.rect.b); }
  anim(p, 4, 4);
  for (const t of targets()) if (detect(p.rect, t.rect, 5, 5, 2, 2)) { hazardHit(t, 25, -rand(7) - 3, -9); return kill(p); }
  if (p.rect.l > WORLD_W || p.rect.r < 0) kill(p);
}

// ---------- City ----------
function newFlock() {
  const y = 300 + rand(393), x = -12 + rand(13);
  const lead = newSprite({ picID: 1087, rect: R(x, y, x + 24, y + 14), w: 24, h: 14, vx: 10, vy: 0, proc: handleLeader });
  if (!lead) return;
  for (let i = 0; i < 15; i++) {
    const fx = x + rand(21) - 10, fy = y + rand(21) - 10;
    newSprite({ picID: 1087, rect: R(fx, fy, fx + 24, fy + 14), w: 24, h: 14, vx: 8, lead: lead.slot, proc: handleFollower });
  }
}
function handleLeader(p) {
  if (rand(10) < 3) p.vy = Math.max(-3, Math.min(3, p.vy + rand(3) - 1));
  offset(p.rect, p.vx, p.vy);
  if (++p.counter > 1) { p.a = ((p.a || 0) + 1) % 3; p.counter = 0; } p.frame = p.a || 0;
  if (p.rect.l > WORLD_W) kill(p);
}
function handleFollower(p) {
  const l = S(p.lead);
  if (l && l.inUse && l.picID === 1087) steerTo(p, l.rect, 11);
  offset(p.rect, p.vx, p.vy);
  if (++p.counter > 1) { p.a = ((p.a || 0) + 1) % 3; p.counter = 0; }
  p.frame = (p.vx >= 0 ? 0 : 3) + (p.a || 0);
  if (p.rect.l > WORLD_W || p.rect.t > WORLD_H + 50 || p.rect.b < -200) kill(p);
}

// ---------- NewSceneSprites ----------
export function newSceneSprites() {
  const sc = G.scene;
  if (sc === 0) {
    G.elevator = newSprite({ picID: 1093, rect: R(480, 240, 544, 258), w: 64, h: 18, state: 0, proc: handleElevator });
    for (const [x, y] of [[504, 292], [527, 343], [927, 498], [34, 571]]) newSprite({ picID: 1076, rect: R(x, y, x + 24, y + 16), w: 24, h: 16, state: 0, proc: handleEye });
    for (let i = 0; i < 6; i++) { const l = newLeaf(); if (l) offset(l.rect, 0, rand(700)); }
    for (const [x, b] of [[70, 218], [760, 226], [844, 88]]) newSprite({ picID: 1086, rect: R(x, b - 16, x + 28, b), w: 28, h: 16, last: -1, proc: handleNest });
  } else if (sc === 1) {
    for (let i = 0; i < 20; i++) { const x = rand(1024) - 16, y = rand(768) - 16; newSprite({ picID: 1094, rect: R(x, y, x + 16, y + 16), w: 16, h: 16, vx: rand(9) - 4, vy: rand(9) - 4, proc: handleButterfly }); }
  } else if (sc === 2) {
    for (let i = 0; i < 20; i++) { const s = newSnow(); if (s) offset(s.rect, 0, rand(760)); }
  } else if (sc === 3) {
    for (let i = 0; i < 10; i++) { const x = 36 + 102 * i; newSprite({ picID: 1107, rect: R(x, 744, x + 32, 768), w: 32, h: 24, front: true, proc: () => {} }); }
  }
}

// ---------- sMyRun ambient spawns ----------
hooks.ambient = () => {
  const sc = G.scene;
  if (sc === 0) {
    if (countType(1082) < 20 && (rand(10000) > 9900 || rand(10000) > 9000)) newLeaf();
    if (rand(10000) > 9950) newDeathAcorn();
  } else if (sc === 2) {
    if (countType('snow') < 50 && (rand(10000) > 9900 || rand(10000) > 9000)) newSnow();
    if (rand(10000) > 9875) newSnowBall();
  } else if (sc === 4) {
    if (countType(1087) < 10) newFlock();
  }
};
