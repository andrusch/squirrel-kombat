// Character specials, part 1 (Ed, Speedy, Ice, Invisible, Ninja, Mech), ported from
// HandleEd..HandleMech, CheckMoves1/DoSpecialMove and every New*/Handle* projectile routine.
import { G, R, rand, playSound, detect, offset, onSurface, animStep, makeSparks, newSprite, kill, countType, inWorld, inset, WORLD_W, WORLD_H, is2v2 } from './engine.js';
import { hooks, doDamage, setHurt, getOpp, ED, SPEEDY, ICE, INVISIBLE, NINJA, MECH } from './player.js';

// ---------- projectile helpers ----------
const S = i => G.sprites[i];
export const alive = s => s && s.inUse;
export function owner(p) { return S(p.owner); }
// Opponent of a projectile: an enemy of its owner it overlaps, else the owner's default opponent.
export function projOpp(p) {
  const o = owner(p);
  if (!o) return null;
  if (is2v2()) {
    const enemies = o.slot <= 1 ? [2, 3] : [0, 1];
    for (const i of enemies) if (alive(S(i)) && detect(p.rect, S(i).rect, 2, 2, 2, 2)) return S(i);
  }
  return getOpp(o);
}
export const hits = (p, opp, a = 2, b = 2, c = 2, d = 2) => opp && alive(opp) && detect(p.rect, opp.rect, a, b, c, d);
export const isDead = o => o.action2 === 17;
// HitA: small knock, hurt frame by projectile dir
export function hitA(opp, d) {
  if (!isDead(opp)) setHurt(opp);
  if (d === 0) { opp.vx += 1; opp.vy -= 1; opp.dir = 1; if (!isDead(opp) && !opp.isDummy) opp.frame = 23; }
  else { opp.vx -= 1; opp.vy -= 1; opp.dir = 0; if (!isDead(opp) && !opp.isDummy) opp.frame = 22; }
}
// HitB: frame 23, no knockback
export function hitB(opp) { if (!isDead(opp)) { setHurt(opp); opp.frame = 23; } opp.info[2] = 0; }
// HitC: momentum knock (knocked flying pose)
export function hitC(opp, kx, ky, d) {
  opp.vx += kx; opp.vy += ky; opp.dir = d === 0 ? 1 : 0;
  if (!isDead(opp) && !opp.isDummy) { setHurt(opp); opp.frame = d === 0 ? 34 : 35; }
  opp.info[2] = 0;
}
export function freeze(t, ticks) {
  if (t.action2 === 17) return;          // never freeze (and so revive) a KO'd fighter
  t.info[4] = t.frame; t.info[2] = 0; t.action1 = 18; t.action2 = 2; t.info[7] = ticks;
  if (t.isDummy) t.info[4] = 0;
}
export function proj(o, props) {
  // o = owner sprite
  return newSprite(Object.assign({ owner: o.slot, team: o.info[1], dir: o.dir, world: true, isProj: true }, props));
}
export const endSpecial = s => { s.action2 = s.rect.b < WORLD_H ? 3 : 2; s.vx = s.vy = 0; };
export const burst4 = (x, y) => { for (const d of [3, 2, 1, 0]) makeSparks(x, y, d, 20, 15, 3, 273, 0); };
const centerBurst = (p, c1, c2) => {
  const x = p.rect.l + 16, y = p.rect.t + 16;
  for (const d of [0, 1, 3, 2]) { makeSparks(x, y, d, 3, 6, 5, c1, 0); makeSparks(x, y, d, 3, 6, 5, c2, 0); }
};
const trail = (p, c) => makeSparks(p.dir === 0 ? p.rect.l : p.rect.l + 32, p.rect.t + 16, p.dir === 0 ? 1 : 0, 2, 8, 5, c, 0);
const offWorld = p => !inWorld(p.rect);
const killGroup = (pic, group) => G.sprites.forEach(s => { if (alive(s) && s.picID === pic && s.group === group) kill(s); });
const anyGroup = (pics, group) => G.sprites.some(s => alive(s) && pics.includes(s.picID) && (group === undefined || s.group === group));
const R32 = r => R(r.l, r.t, r.r, r.b);

// ================= ED =================
function newNut(o) {
  const r = inset(o.rect, 12, 12); offset(r, o.dir === 0 ? 18 : -18, 0);
  proj(o, { picID: 194, rect: r, w: 8, h: 8, proc: handleNut });
}
function handleNut(p) {
  offset(p.rect, p.dir === 0 ? 14 : -14, 0); p.frame = p.dir;
  if (offWorld(p)) return kill(p);
  const opp = projOpp(p);
  if (hits(p, opp, 0, 0, 2, 2)) { doDamage(opp, 3, p.owner); hitA(opp, p.dir); kill(p); }
}
function newPurpleBeam(o, rect, group) {
  proj(o, { picID: 196, rect: rect || R(o.rect.l, 0, o.rect.r, 32), group: group ?? o.slot, dir: 0, state: 0, proc: handlePurpleBeam });
}
function handlePurpleBeam(p) {
  const o = owner(p);
  if (p.rect.t > 784 || !o) return killGroup(196, p.group);
  const opp = projOpp(p);
  const tryHit = () => { if (hits(p, opp, 0, 0, 2, 2)) { doDamage(opp, 10, p.owner); hitA(opp, 0); } };
  if (p.state === 0) { tryHit(); p.state = 1; }
  else if (p.state === 1) { const r = R32(p.rect); offset(r, 0, 32); newPurpleBeam(o, r, p.group); tryHit(); p.state = 2; }
  else {
    tryHit();
    if (alive(p) && detect(p.rect, o.rect, 0, 0, 2, 2)) { killGroup(196, p.group); newPurpleBalls(o, p.group); }
  }
}
function newPurpleBalls(o, group) {
  for (let i = 0; i < 40; i++) {
    const vx = rand(30) - 15, vy = rand(8) - 20;
    const r = inset(o.rect, 12, 12); offset(r, 5 * vx, 5 * vy);
    proj(o, { picID: 197, rect: r, w: 8, h: 8, vx, vy, group, dir: 0, proc: handlePurpleBall });
  }
}
function handlePurpleBall(p) {
  offset(p.rect, p.vx, p.vy); p.vy++;
  if (offWorld(p)) return kill(p);
  const opp = projOpp(p);
  if (hits(p, opp)) { doDamage(opp, 10, p.owner); hitC(opp, p.vx, p.vy, 0); kill(p); }
}
export function newSpin3Ball(o) {
  for (const [vx, vy] of [[0, -4], [-4, 0], [4, 0]])
    proj(o, { picID: 198, rect: R32(o.rect), vx, vy, state: 0, delay: 0, group: o.slot, proc: handleSpin3Ball });
}
function handleSpin3Ball(p) {
  if (++p.counter > 0) { p.frame = (p.frame + 1) % 4; p.counter = 0; }
  const t = ++p.state;
  if (t < 8) offset(p.rect, p.vx, p.vy); else offset(p.rect, -p.vx, -p.vy);
  const opp = projOpp(p);
  if (hits(p, opp)) { doDamage(opp, 10, p.owner); if (!isDead(opp)) setHurt(opp); hitC(opp, 4 * p.vx, 4 * p.vy, 0); }
  if (t >= 16) kill(p);
}
function handleEd(me, opp) {
  const d0 = me.dir === 0;
  me.noClamp = me.action2 === 13;
  if (me.action2 === 13) {
    me.frame = d0 ? 64 : 65;
    if (++me.info[7] > 7 && opp) {
      burst4(me.rect.l + 16, me.rect.t + 16);
      const o = opp.rect, l = opp.dir === 0 ? o.l - 24 : o.r - 8;
      me.rect = R(l, o.t, l + 32, o.t + 32);
      me.dir = opp.dir; me.frame = me.dir === 0 ? 1 : 6;
      burst4(me.rect.l + 16, me.rect.t + 16);
      me.action2 = onSurface(me.rect, me.slot) ? 2 : 3; me.vx = me.vy = 0;
    }
  } else if (me.action2 === 14) {
    const c = ++me.info[5];
    if (c < 10) me.frame = d0 ? 60 : 61; else { me.frame = d0 ? 62 : 63; newNut(me); }
    if (c > 20) endSpecial(me);
  } else if (me.action2 === 15) {
    me.frame = d0 ? 64 : 65;
    if (!anyGroup([196, 197], me.slot)) endSpecial(me);
  } else if (me.action2 === 16) {
    me.frame = d0 ? 64 : 65;
    if (!anyGroup([198])) endSpecial(me);
  }
}

// ================= SPEEDY =================
function newFire(o) { const r = R32(o.rect); r.t += 16; proj(o, { picID: 264, rect: r, h: 16, state: 0, delay: 1, proc: handleFire }); }
function handleFire(p) {
  if (++p.counter > 1) { p.frame = (p.frame + 1) % 4; p.counter = 0; }
  if (++p.state >= 32) return kill(p);
  const opp = projOpp(p);
  if (hits(p, opp)) { doDamage(opp, 1, p.owner); if (!isDead(opp)) { setHurt(opp); opp.frame = 23; } opp.vy -= 1; opp.info[2] = 0; }
}
export function newFireBall(o, pic = 268, speed = 16) { proj(o, { picID: pic, rect: R32(o.rect), speed, proc: handleFireBall }); }
function handleFireBall(p) {
  p.frame = p.dir; offset(p.rect, p.dir === 0 ? p.speed : -p.speed, 0);
  trail(p, rand(2) ? 205 : 69);
  const opp = projOpp(p);
  if (hits(p, opp)) { centerBurst(p, 205, 69); doDamage(opp, 20, p.owner); hitB(opp); return kill(p); }
  if (offWorld(p)) kill(p);
}
function handleSpeedy(me, opp) {
  const a = me.action2;
  if (a < 13 || a > 15) return;
  const d0 = me.dir === 0;
  me.frame = d0 ? 60 : 61; me.info[5]++;
  if (a === 13) offset(me.rect, d0 ? 32 : -32, 0);
  else if (a === 14) {
    offset(me.rect, d0 ? 30 : -30, 0);
    if (opp && alive(opp) && detect(opp.rect, me.rect)) {
      doDamage(opp, 7, me.slot); if (!isDead(opp)) setHurt(opp);
      opp.vx += d0 ? 10 : -10; opp.vy -= 2; opp.dir = d0 ? 1 : 0; opp.frame = d0 ? 23 : 22;
      if (opp.isDummy) opp.frame = 0;
    }
  } else { newFire(me); offset(me.rect, d0 ? 32 : -32, 0); }
  if (me.info[5] >= 8) endSpecial(me);
}

// ================= ICE =================
export function newIceBlast(o, pic = 330) { proj(o, { picID: pic, rect: R32(o.rect), speed: 14, group: o.slot, proc: handleIceBlast }); }
function newIceBlast2(o) {
  const right = o.dir === 0;
  const l = right ? 1024 : -32;
  proj(o, { picID: 337, rect: R(l, o.rect.t, l + 32, o.rect.b), dir: right ? 1 : 0, speed: 14, group: o.slot, proc: handleIceBlast });
}
function handleIceBlast(p) {
  p.frame = p.dir; offset(p.rect, p.dir === 0 ? p.speed : -p.speed, 0);
  trail(p, rand(2) ? 30 : 273);
  const opp = projOpp(p);
  if (hits(p, opp, 2, 6, 2, 2)) {
    centerBurst(p, 30, 273);
    let t = opp;
    if (opp.action1 === 18) t = S(p.group);
    if (t) {
      doDamage(t, 10, p.owner);
      freeze(t, 150);
      newIceCube(t);
    }
    return kill(p);
  }
  if (p.rect.l > WORLD_W + 40 || p.rect.r < -40) kill(p);
}
function newIceCube(t) { newSprite({ picID: 332, rect: R32(t.rect), target: t.slot, late: true, proc: handleIceCube }); }
function handleIceCube(p) {
  const t = S(p.target);
  if (!t || t.action1 !== 18) return kill(p);
  p.rect = R32(t.rect);
}
function newIceFist(o) {
  const r = R32(o.rect); offset(r, o.dir === 0 ? 32 : -32, 0);
  proj(o, { picID: 334, rect: r, group: o.slot * 10 + G.tick % 10, proc: handleIceFist });
}
function handleIceFist(p) {
  if (p.info[7] === 0) p.info[7] = 1;
  else {
    if (p.info[5] < 3) newSprite({ picID: 333, rect: R32(p.rect), group: p.group, proc: () => {} });
    const back = p.info[5] >= 4;
    const d = back ? p.dir ^ 1 : p.dir;
    offset(p.rect, d === 0 ? 32 : -32, 0);
    p.frame = p.dir; p.info[5]++;
  }
  if (p.info[5] >= 9) { killGroup(333, p.group); return kill(p); }
  if (p.info[5] >= 3) G.sprites.forEach(s => { if (alive(s) && s.picID === 333 && s.group === p.group && detect(s.rect, p.rect)) kill(s); });
  const opp = projOpp(p);
  if (hits(p, opp)) { hitC(opp, p.dir === 0 ? 20 : -20, -5, p.dir); doDamage(opp, 15, p.owner); if (!isDead(opp)) setHurt(opp); opp.info[2] = 0; }
}
function newIceColumn(o, rect, group, lvl) {
  newSprite({ picID: 336, rect: R32(rect), group, lvl, state: 0, owner: o.slot, proc: handleIceColumn });
}
function handleIceColumn(p) {
  if (p.state === 0) p.state = 1;
  else if (p.state === 1) {
    if (p.lvl < 7) { const r = R32(p.rect); offset(r, 0, -32); newIceColumn(S(p.owner), r, p.group, p.lvl + 1); }
    p.state = 2;
  } else if (++p.info[7] > 50) killGroup(336, p.group);
}
function handleIce(me) {
  if (me.action2 !== 15) return;
  if (++me.info[5] <= 7) offset(me.rect, 0, -32);
  else { me.vx = 0; me.vy = -10; me.action2 = 3; }
}

// ================= INVISIBLE =================
function newBoxGlove(o, pic, speed) { proj(o, { picID: pic, rect: R32(o.rect), speed, proc: handleBoxGlove }); }
function handleBoxGlove(p) {
  p.frame = p.dir; offset(p.rect, p.dir === 0 ? p.speed : -p.speed, 0);
  const opp = projOpp(p);
  if (hits(p, opp)) {
    doDamage(opp, 2, p.owner); if (!isDead(opp)) { setHurt(opp); if (!opp.isDummy) opp.frame = 23; }
    offset(opp.rect, p.dir === 0 ? p.speed - 2 : -(p.speed - 2), 0); opp.info[2] = 0;
  }
  if (offWorld(p)) kill(p);
}
function handleInvisible(me) {
  if (me.action2 !== 13) { if (me.invisible) me.visible = false; return; }
  me.invisible = 1;
  if (--me.info[5] <= 0) { me.action2 = 3; }
  me.visible = !me.visible;
  if (me.action2 !== 13) me.invisible = me.visible ? 0 : 1;
}

// ================= NINJA =================
function newMagnet(o) {
  const r = inset(o.rect, 0, 12); offset(r, o.dir === 0 ? 8 : -8, 0);
  proj(o, { picID: 474, rect: r, h: 8, speed: 16, phase: 0, group: o.slot, proc: handleMagnet });
}
function handleMagnet(p) {
  const o = owner(p), opp = projOpp(p);
  if (!o) return kill(p);
  if (p.phase === 0) {
    if (p.info[4] === 0) { newSprite({ picID: 473, rect: R32(p.rect), h: 8, group: p.group, proc: () => {} }); p.info[4] = 1; } else p.info[4] = 0;
    offset(p.rect, p.dir === 0 ? 16 : -16, 0); p.frame = p.dir;
    const touch = opp && alive(opp) && detect(p.rect, opp.rect);
    if (offWorld(p) || touch) { p.phase = 1; if (touch && !isDead(opp)) { p.info[7] = 1; p.victim = opp.slot; } }
  } else {
    offset(p.rect, p.dir === 0 ? -16 : 16, 0); p.frame = p.dir;
    G.sprites.forEach(s => { if (alive(s) && s.picID === 473 && s.group === p.group && detect(s.rect, p.rect)) kill(s); });
    if (p.info[7]) {
      const v = S(p.victim);
      if (v && !isDead(v)) {
        const r = inset(p.rect, 0, -12); offset(r, p.dir === 0 ? 16 : -16, 0);
        v.rect = r; v.info[4] = v.isDummy ? 0 : v.frame; v.info[2] = 0; v.action1 = 18; v.action2 = 2; v.info[7] = 90;
      }
    }
    if (detect(inset(o.rect, 8, 0), inset(p.rect, 8, 0))) { killGroup(473, p.group); kill(p); o.action2 = 2; return; }
  }
  if (!onSurface(o.rect, o.slot) || o.action2 === 5 || isDead(o)) { killGroup(473, p.group); kill(p); if (o.action2 === 13) o.action2 = 3; }
}
function newNinjaStars(o) {
  for (const vy of [-3, 0, -1]) {
    const r = inset(o.rect, 8, 8); offset(r, o.dir === 0 ? 8 : -8, 0);
    proj(o, { picID: 476, rect: r, w: 16, h: 16, vx: o.dir === 0 ? 8 : -8, vy, delay: 1, proc: handleNinjaStar });
  }
}
function handleNinjaStar(p) {
  if (++p.counter > 1) { p.frame = (p.frame + 1) % 4; p.counter = 0; }
  offset(p.rect, p.vx, p.vy);
  const opp = projOpp(p);
  if (hits(p, opp)) { doDamage(opp, 15, p.owner); hitB(opp); return kill(p); }
  if (offWorld(p)) kill(p);
}
function newNinjaDecoy(o) {
  const d = newSprite({ picID: 480, rect: R32(o.rect), frame: o.dir, owner: o.slot, proc: handleNinjaDecoy });
  if (d) G.camFollow[o.slot] = d.slot;
}
function handleNinjaDecoy(p) {
  const o = owner(p);
  if (!o) return kill(p);
  if (p.info[0] === 0) { if (o.action2 !== 15 && onSurface(o.rect, o.slot)) { G.camFollow[o.slot] = -1; p.info[0] = 30; } }
  else if (--p.info[0] <= 0) kill(p);
}
function handleNinja(me, opp) {
  const a = me.action2;
  if (a === 13) { me.frame = me.dir === 0 ? 0 : 5; return; }
  if (a === 14) {
    me.delay = 3;
    if (me.info[5] === 0) {
      if (++me.counter > me.delay) { me.frame++; me.counter = 0; }
      if (me.frame === 63 || me.frame === 67) { const x = rand(992), y = rand(736); me.rect = R(x, y, x + 32, y + 32); me.info[5] = 1; }
    } else {
      if (++me.counter > me.delay) { me.frame--; me.counter = 0; }
      if (me.frame <= 60 || me.frame === 64) { me.action2 = 3; me.vx = me.vy = 0; me.action1 = 2; }
    }
  } else if (a === 15) {
    if (++me.info[7] <= 90) { me.hidden = true; me.visible = false; me.rect = R(-500, -500, -500, -500); }
    else {
      me.hidden = false; me.visible = true;
      if (opp) me.rect = R32(opp.rect);
      me.action2 = 3; me.vx = 0; me.vy = -18;
    }
  }
}

// ================= MECH =================
export function newPowerBlast(o, rect, group, armedRef) {
  const r = rect || (() => { const x = R32(o.rect); offset(x, o.dir === 0 ? 25 : -25, 0); return x; })();
  proj(o, { picID: 568, rect: r, group: group ?? `pb${o.slot}${G.tick}`, armed: armedRef || { v: true }, state: 0, proc: handlePowerBlast });
}
function handlePowerBlast(p) {
  const o = owner(p);
  if (p.rect.r > 1056 || p.rect.l < -32 || !o) return killGroup(568, p.group);
  const opp = projOpp(p);
  const tryHit = () => { if (p.armed.v && hits(p, opp)) { doDamage(opp, 25, p.owner); p.armed.v = false; hitA(opp, p.dir); } };
  if (p.state === 1) { const r = R32(p.rect); offset(r, p.dir === 0 ? 32 : -32, 0); newPowerBlast(o, r, p.group, p.armed); }
  tryHit();
  if (p.state < 2) p.state++;
}
function newMechBombs(o) {
  for (let i = 0; i < 5; i++) {
    const vx = (o.dir === 0 ? 1 : -1) * (rand(4) + 3), vy = rand(14) - 7;
    proj(o, { picID: 569, rect: R32(o.rect), vx, vy, fuse: 60, proc: handleMechBomb });
  }
}
function handleMechBomb(p) {
  offset(p.rect, p.vx, p.vy); p.vy++;
  if (++p.counter > 2) { p.frame = (p.frame + 1) % 3; p.counter = 0; }
  if (onSurface(p.rect, -1) || p.rect.b > WORLD_H || p.rect.t < 0) { p.vy = Math.trunc(p.vy * -0.75); if (p.rect.b > WORLD_H) offset(p.rect, 0, WORLD_H - p.rect.b); }
  if (p.rect.r > WORLD_W || p.rect.l < 0) p.vx = -p.vx;
  if (--p.fuse <= 0) { kill(p); const o = owner(p); if (o) { newExplosion(o, p.rect); newExplosion(o, p.rect); } }
}
export function newExplosion(o, rect) {
  playSound(17);
  proj(o, { picID: 572, rect: R32(rect), vx: rand(12) - 6, vy: rand(6) - 12, used: false, proc: handleExplosion });
}
function handleExplosion(p) {
  offset(p.rect, p.vx, p.vy); p.vy++;
  if (++p.counter > 2) { p.frame++; p.counter = 0; }
  if (p.frame >= 11) return kill(p);
  const opp = projOpp(p);
  if (!p.used && hits(p, opp)) {
    doDamage(opp, 15, p.owner);
    opp.vx += rand(15) - 7; opp.vy -= 12; opp.dir = 1;
    if (!isDead(opp) && !opp.isDummy) { opp.frame = 34; setHurt(opp); } else if (!isDead(opp)) setHurt(opp);
    opp.info[2] = 0; p.used = true;
  }
}
function newMechMissile(o) {
  const r = R32(o.rect); r.t += 8; r.b -= 8;
  proj(o, { picID: 583, rect: r, h: 16, speed: 18, proc: handleMechMissile });
}
function handleMechMissile(p) {
  offset(p.rect, p.dir === 0 ? p.speed : -p.speed, 0);
  if (++p.counter > 2) { p.anim = ((p.anim || 0) + 1) % 4; p.counter = 0; }
  p.frame = (p.anim || 0) + (p.dir === 0 ? 0 : 4);
  if (offWorld(p)) return kill(p);
  const opp = projOpp(p);
  if (hits(p, opp)) { const r = R32(p.rect); r.t -= 8; r.b += 8; const o = owner(p); if (o) newExplosion(o, r); kill(p); }
}
function handleMech(me) {
  if (me.action2 !== 13) return;
  me.frame = me.dir === 0 ? 60 : 61;
  if (++me.info[5] > 15) me.action2 = 2;
}
const mechPose = s => { if (s.action2 !== 3) { s.action2 = 13; s.info[5] = 0; } };

// ---------- special-move table (pattern key indices: 0 <, 1 ^, 2 >, 3 p, 4 k, 5 u, 6 s) ----------
const notDash = s => ![13, 14, 15].includes(s.action2);
const onGround = s => onSurface(s.rect, s.slot);
export const SPECIALS1 = {
  [ED]: [
    { name: 'Teleport', pat: [3, 4, 3, 5], effect: s => { s.action2 = 13; s.info[5] = 0; s.info[7] = 0; } },
    { name: 'Machine Gun Nuts', pat: [0, 0, 2, 5], mirror: 1, effect: s => { s.action2 = 14; s.info[5] = 0; } },
    { name: 'Atomic Scatter', pat: [0, 3, 2, 4, 2], mirror: 1, effect: s => { s.action2 = 15; newPurpleBeam(s); } },
    { name: 'Tri Ball', pat: [2, 2, 3, 3], mirror: 1, effect: s => { s.action2 = 16; newSpin3Ball(s); } },
  ],
  [SPEEDY]: [
    { name: 'Speed By', pat: [0, 2, 3], mirror: 1, gate: notDash, effect: s => { s.action2 = 13; s.info[5] = 0; } },
    { name: 'Hit and Run', pat: [0, 0, 2, 4], mirror: 1, gate: notDash, effect: s => { s.action2 = 14; s.info[5] = 0; } },
    { name: 'Scorch', pat: [0, 5, 0, 2, 4], mirror: 1, gate: notDash, effect: s => { s.action2 = 15; s.info[5] = 0; } },
    { name: 'Fire Ball', pat: [0, 0, 2, 2, 6], mirror: 1, gate: notDash, effect: s => newFireBall(s) },
  ],
  [ICE]: [
    { name: 'Ice Blast', pat: [2, 2, 3, 5], mirror: 1, effect: s => newIceBlast(s) },
    { name: 'Ice Fist', pat: [0, 0, 2, 4], mirror: 1, effect: s => newIceFist(s) },
    { name: 'Ice Column', pat: [3, 4, 5], gate: onGround, effect: s => { newIceColumn(s, s.rect, `ic${s.slot}${G.tick}`, 1); s.action2 = 15; s.info[5] = 0; } },
    { name: 'Sneak Attack', pat: [3, 6, 1], effect: s => newIceBlast2(s) },
  ],
  [INVISIBLE]: [
    { name: 'Toggle Visibility', pat: [0, 1, 0, 2, 3], mirror: 1, effect: s => { s.action2 = 13; s.info[5] = 11; } },
    { name: 'Boxing Glove', pat: [0, 0, 2, 2, 5], mirror: 1, effect: s => newBoxGlove(s, 399, 12) },
    { name: 'Fire Ball', pat: [0, 0, 2, 2, 3], mirror: 1, effect: s => newFireBall(s, 401, 16) },
    { name: 'Ice Ball', pat: [0, 0, 2, 2, 4], mirror: 1, effect: s => newIceBlast(s, 403) },
  ],
  [NINJA]: [
    { name: 'Chain Grab', pat: [0, 0, 0, 2, 5], mirror: 1, gate: onGround, effect: s => { s.action2 = 13; newMagnet(s); } },
    { name: 'Random Teleport', pat: [0, 3, 4, 4, 3], mirror: 1, effect: s => { s.action2 = 14; s.action1 = 14; s.info[5] = 0; s.counter = 0; s.frame = s.dir === 0 ? 60 : 64; } },
    { name: 'Ninja Stars', pat: [0, 0, 0, 4, 0], mirror: 1, effect: s => newNinjaStars(s) },
    { name: 'Decoy', pat: [3, 3, 4, 0, 0], mirror: 1, gate: onGround, effect: s => { newNinjaDecoy(s); s.action2 = 15; s.info[7] = 0; } },
  ],
  [MECH]: [
    { name: 'Power Fist', pat: [0, 0, 2, 2, 5], mirror: 1, effect: s => { mechPose(s); newBoxGlove(s, 566, 15); } },
    { name: 'Electric Blast', pat: [0, 0, 0, 2, 6], mirror: 1, effect: s => { mechPose(s); newPowerBlast(s); } },
    { name: 'Scatter Bomb', pat: [0, 0, 3, 1], mirror: 1, effect: s => { mechPose(s); newMechBombs(s); } },
    { name: 'Missile', pat: [0, 2, 2, 4], mirror: 1, effect: s => { mechPose(s); newMechMissile(s); } },
  ],
};
export const HANDLERS1 = { [ED]: handleEd, [SPEEDY]: handleSpeedy, [ICE]: handleIce, [INVISIBLE]: handleInvisible, [NINJA]: handleNinja, [MECH]: handleMech };

export function install1() {
  Object.assign(hooks.specials, SPECIALS1);
  Object.assign(hooks.handleSpecial, HANDLERS1);
}
