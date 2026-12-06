// Character specials, part 2 (Kathy, George, Philbert, Super Squirrel, Corpse, Military Muskrat),
// ported from HandleKathy..HandleMuskrat, DoSpecialMove and their New*/Handle* projectile routines.
import { G, R, rand, rand1, playSound, detect, offset, onSurface, makeSparks, newSprite, kill, countType, inWorld, inset, keepOnScreen, doQuake, WORLD_H } from './engine.js';
import { hooks, doDamage, setHurt, KATHY, GEORGE, PHIL, SUPER, CORPSE, MUSKRAT } from './player.js';
import { alive, owner, projOpp, hits, isDead, proj, freeze, newExplosion } from './chars.js';

const S = i => G.sprites[i];
const R32 = r => R(r.l, r.t, r.r, r.b);
const offWorld = p => !inWorld(p.rect);
const anim = (p, delay, n, base = 0) => { if (++p.counter > delay) { p.a = ((p.a || 0) + 1) % n; p.counter = 0; } p.frame = base + (p.a || 0); };
const bursts = (x, y, count, life, speed, color) => { for (const d of [3, 2, 0, 1]) makeSparks(x, y, d, count, life, speed, color, 0); };
const centre = p => [p.rect.l + (p.rect.r - p.rect.l) / 2, p.rect.t + (p.rect.b - p.rect.t) / 2];

// random homing ("steer")
function steer(s, t, maxX, vyHi, vyLo, capHi, capLo) {
  if (rand(2)) { if (t.r > s.rect.r) s.vx += rand1(2); if (t.r < s.rect.r) s.vx -= rand1(2); }
  if (rand(2)) { if (t.b > s.rect.b) s.vy += rand1(2); if (t.t < s.rect.t) s.vy -= rand1(2); }
  s.vx = Math.max(-maxX, Math.min(maxX, s.vx));
  if (s.vy > vyHi) s.vy = capHi; if (s.vy < vyLo) s.vy = capLo;
}
// knockStd: the original always pushes to the left; here it pushes away from the projectile's travel/owner.
function knockStd(p, v, dmg, H, Rr, V) {
  doDamage(v, dmg, p.owner);
  const o = owner(p);
  const left = o ? v.rect.l < o.rect.l : true;
  const k = rand(Rr) + H;
  v.vx += left ? -k : k; v.vy -= V; v.dir = left ? 0 : 1;
  if (!isDead(v) && !v.isDummy) { v.frame = left ? 35 : 34; setHurt(v); } else if (!isDead(v)) setHurt(v);
  v.info[2] = 0;
}
function iceCube(t) { newSprite({ picID: 332, rect: R32(t.rect), target: t.slot, late: true, proc: p => { const v = S(p.target); if (!v || v.action1 !== 18) return kill(p); p.rect = R32(v.rect); } }); }

// ================= KATHY =================
function handleKathy(me, opp) {
  if (me.action2 !== 13) return;
  me.frame = me.dir === 0 ? 60 : 61;
  if (me.info[5] === 0) playSound(11);
  if (opp && Math.abs(opp.rect.l + 32 - me.rect.l) < 320 && Math.abs(opp.rect.t + 32 - me.rect.t) < 280 && !isDead(opp)) {
    if (me.dir === 0) { opp.vx += 2; opp.vy -= 2; opp.frame = 22; } else { opp.vx -= 2; opp.vy -= 2; opp.frame = 23; }
    if (opp.isDummy) opp.frame = 0;
    setHurt(opp);
  } else me.action2 = 2;
  if (++me.info[5] > 150) me.action2 = 2;
}
function newTriHeart(o) {
  const r = inset(o.rect, 8, 8);
  const c = proj(o, { picID: 657, rect: R32(r), w: 16, h: 16, visible: false, proc: handleTriCenter });
  offset(r, rand1(2), rand1(2));
  c.hearts = [0, 1, 2].map(() => proj(o, { picID: 658, rect: R32(r), w: 16, h: 16, target: c.slot, center: c, proc: handleChaserHeart }).slot);
}
function handleTriCenter(c) {
  offset(c.rect, c.dir === 0 ? 7 : -7, 0);
  const opp = projOpp(c);
  if (hits(c, opp, 0, 0, 0, 0)) {
    const [x, y] = [c.rect.l + 16, c.rect.t + 16];
    for (const d of [0, 1, 3, 2]) { makeSparks(x, y, d, 3, 6, 5, 205, 0); makeSparks(x, y, d, 3, 6, 5, '#ff66cc', 0); }
    const v = opp.action1 === 18 ? owner(c) : opp;
    freeze(v, 120); doDamage(v, 3, c.owner);
    c.hearts.forEach(h => { const s = S(h); if (s) { s.target = v.slot; s.center = null; } });
    return kill(c);
  }
  if (offWorld(c)) { kill(c); c.hearts.forEach(h => kill(S(h))); }
}
function handleChaserHeart(h) {
  offset(h.rect, h.vx, h.vy); anim(h, 2, 4);
  const t = h.center ? h.center : S(h.target);
  if (!t || (!h.center && t.action1 !== 18) || (h.center && !h.center.inUse)) return kill(h);
  steer(h, t.rect, 8, 9, -7, 8, -8);
}
function newHeartBomb(o) { proj(o, { picID: 662, rect: R32(o.rect), fuse: 80, proc: p => { if (--p.fuse <= 0) { kill(p); newLilHearts(p); } } }); }
function newLilHearts(p) {
  const o = owner(p); if (!o) return;
  for (let i = 0; i < 15; i++) proj(o, { picID: 658, rect: inset(p.rect, 8, 8), w: 16, h: 16, vx: rand(13) - 6, vy: rand(6) - 20, proc: handleLilHeart });
}
function handleLilHeart(h) {
  offset(h.rect, h.vx, h.vy); h.vy++; anim(h, 2, 4);
  const opp = projOpp(h);
  if (hits(h, opp)) { kill(h); doDamage(opp, 10, h.owner); return; }
  if (offWorld(h)) kill(h);
}
function newFlower(o) { proj(o, { picID: 663, rect: R32(o.rect), proc: handleFlower }); }
function handleFlower(f) {
  anim(f, 2, 4); offset(f.rect, f.dir === 0 ? 16 : -16, 0);
  const opp = projOpp(f);
  if (hits(f, opp)) {
    const [x, y] = centre(f);
    for (const d of [0, 1, 3, 2]) { makeSparks(x, y, d, 3, 6, 5, 30, 0); makeSparks(x, y, d, 3, 6, 5, 69, 0); }
    doDamage(opp, 20, f.owner); if (!isDead(opp)) setHurt(opp);
    if (!opp.isDummy) opp.frame = 23; opp.info[2] = 0; opp.vx = 0; opp.vy = -20;
    return kill(f);
  }
  if (offWorld(f)) kill(f);
}

// ================= GEORGE =================
function handleGeorge(me, opp) {
  const d0 = me.dir === 0;
  if (me.action2 === 13) {
    offset(me.rect, d0 ? 12 : -12, 0);
    if (++me.counter > 2) { me.a = ((me.a || 0) + 1) % 4; me.counter = 0; }
    me.frame = (d0 ? 60 : 64) + (me.a || 0);
    if (opp && alive(opp) && !isDead(opp) && detect(me.rect, opp.rect, 0, 4, 0, 2)) {
      doDamage(opp, 12, me.slot); setHurt(opp);
      opp.vx += d0 ? 15 : -15; opp.vy -= 5; opp.dir = d0 ? 1 : 0; opp.frame = d0 ? 34 : 35; if (opp.isDummy) opp.frame = 0;
      opp.info[2] = 0;
    }
    offset(me.rect, me.vx, me.vy); me.vy++;
    keepOnScreen(me);
    if (onSurface(me.rect, me.slot)) { me.vx = 0; me.vy = 0; }
  } else if (me.action2 === 14) {
    me.frame = d0 ? 68 : 69;
    if (--me.info[5] <= 0) me.action2 = 2;
  }
}
function newFart(o) {
  const r = R32(o.rect); offset(r, o.dir === 0 ? 32 : -32, 0);
  proj(o, { picID: 737, rect: r, proc: handleFart });
}
function handleFart(f) {
  if (++f.counter > 5) { f.a = ((f.a || 0) + 1) % 4; f.counter = 0; }
  f.frame = (f.dir === 0 ? 0 : 4) + (f.a || 0);
  offset(f.rect, f.dir === 0 ? 8 : -8, 0);
  const opp = projOpp(f);
  if (hits(f, opp, 2, 6, 2, 2)) {
    const v = opp.action1 === 18 ? owner(f) : opp;
    if (v) {
      freeze(v, 120); doDamage(v, 10, f.owner); v.info[2] = 0;
      newSprite({ picID: 737, rect: R32(v.rect), target: v.slot, late: true, proc: p => { const t = S(p.target); if (!t || t.action1 !== 18) return kill(p); p.rect = R32(t.rect); anim(p, 5, 4); } });
    }
    return kill(f);
  }
  if (offWorld(f)) kill(f);
}
function newCane(o, pic = 745, speed = 10) {
  proj(o, { picID: pic, rect: R32(o.rect), vx: o.dir === 0 ? speed : -speed, vy: -8 - rand(8), proc: handleCane });
}
function handleCane(c) {
  offset(c.rect, c.vx, c.vy); c.vy++;
  if (++c.counter > 2) { c.a = ((c.a || 0) + 1) % 4; c.counter = 0; }
  c.frame = (c.dir === 0 ? 0 : 4) + (c.a || 0);
  const opp = projOpp(c);
  if (!c.used && hits(c, opp)) { knockStd(c, opp, 25, 6, 13, 6); c.used = true; }
  if (offWorld(c)) kill(c);
}
function newTeeth(o) {
  if (G.sprites.some(s => alive(s) && s.picID === 753 && s.owner === o.slot)) return;
  proj(o, { picID: 753, rect: inset(o.rect, 8, 8), w: 16, h: 16, life: 240, proc: handleTeeth });
}
function handleTeeth(t) {
  if (--t.life <= 0) { const [x, y] = centre(t); bursts(x, y, 10, 20, 7, 30); return kill(t); }
  offset(t.rect, t.vx, t.vy); t.dir = t.vx > 0 ? 0 : 1;
  if (++t.counter > 3) { t.a = ((t.a || 0) + 1) % 2; t.counter = 0; }
  t.frame = (t.dir === 0 ? 0 : 2) + (t.a || 0);
  const opp = projOpp(t);
  if (opp) steer(t, opp.rect, 9, 10, -8, 9, -9);
  keepOnScreen(t);
  if (hits(t, opp)) { kill(t); knockStd(t, opp, 25, 6, 13, 6); }
}

// ================= PHILBERT =================
function newRocks(o, oppRect) {
  const r = R(oppRect.l, 0, oppRect.r, 32); offset(r, -96, 0);
  for (let i = 0; i < 5; i++) {
    offset(r, rand(32) - 16, rand(65) - 32);
    proj(o, { picID: 843, rect: R32(r), vy: rand(10), proc: handleRock });
    offset(r, 48, 0);
  }
}
function handleRock(k) {
  offset(k.rect, k.vx, k.vy); k.vy = Math.min(k.vy + 1, 16); anim(k, 2, 4);
  const opp = projOpp(k);
  if (!k.used && hits(k, opp)) { knockStd(k, opp, 15, 6, 13, 6); k.used = true; }
  if (k.rect.b > WORLD_H) kill(k);
}
function newStomach(o) {
  const L = o.rect.l, t = o.rect.t + 16;
  const r = o.dir === 0 ? R(L + 32, t, L + 50, t + 16) : R(L - 18, t, L, t + 16);
  proj(o, { picID: 839, rect: r, w: 18, h: 16, n: 0, proc: handleStomach });
}
function handleStomach(s) {
  if (++s.counter > 2) { s.a = ((s.a || 0) + 1) % 2; s.counter = 0; }
  s.frame = (s.dir === 0 ? 0 : 2) + (s.a || 0);
  const opp = projOpp(s);
  if (!s.used && hits(s, opp, 0, 0, 0, 0)) {
    s.used = true; doDamage(opp, 30, s.owner);
    const k = 8 + rand(6);
    if (s.dir === 0) { opp.vx += k; opp.dir = 1; } else { opp.vx -= k; opp.dir = 0; }
    opp.vy -= 6;
    if (!isDead(opp)) { if (!opp.isDummy) opp.frame = s.dir === 0 ? 34 : 35; setHurt(opp); }
    opp.info[2] = 0;
  }
  if (++s.n >= 3) kill(s);
}
function handlePhil(me, opp) {
  const d0 = me.dir === 0, a = me.action2;
  if (a === 14) {
    me.info[5]++;
    if (me.info[5] < 10) me.frame = d0 ? 60 : 62;
    else {
      me.frame = d0 ? 61 : 63;
      doQuake(60, rand(11) - 5, rand(11) - 5);
      me.action2 = 2;
      if (opp) newRocks(me, opp.rect);
    }
  } else if (a === 15) {
    me.info[5]++;
    me.frame = me.info[5] < 10 ? (d0 ? 70 : 71) : (d0 ? 72 : 73);
    if (me.info[5] === 11) newStomach(me);
    if (me.info[5] >= 13) me.action2 = 2;
  } else if (a === 16 && opp) {
    if (me.info[5] === 0) {
      if (isDead(opp)) { me.action2 = 2; return; }
      setHurt(opp); opp.action1 = 18; opp.info[4] = opp.isDummy ? 0 : 22 + (opp.dir ? 1 : 0); opp.info[7] = 2; opp.vx = opp.vy = 0;
      me.frame = d0 ? 64 : 65;
      me.info[7]++;
      offset(opp.rect, opp.rect.l + 16 < me.rect.l + 16 ? 9 : -9, 2);
      if (me.info[7] > 15) { me.action2 = 2; opp.action1 = 2; }
      if (detect(opp.rect, me.rect, 2, 2, 2, 2)) { me.info[5] = 1; me.info[7] = 0; }
    } else if (me.info[5] === 1) {
      if (isDead(opp)) { opp.visible = true; opp.hiddenBy = undefined; me.action2 = 2; return; }   // don't revive
      me.delay = 4;
      opp.rect = R32(me.rect); opp.visible = false; opp.hiddenBy = me.slot;
      if (++me.counter > 4) { me.a = ((me.a || 0) + 1) % 2; me.counter = 0; }
      me.frame = (d0 ? 66 : 68) + (me.a || 0);
      me.info[7]++; opp.action2 = 2; opp.action1 = 18; opp.info[7] = 2;
      if (me.info[7] > 30) {
        me.info[5] = 2; me.info[7] = 0; doDamage(opp, 30, me.slot);
        const vx = d0 ? 16 : -16; opp.dir = d0 ? 1 : 0;
        setHurt(opp); opp.action1 = 2; opp.vx = vx; opp.vy = -10;
        opp.rect = R32(me.rect); offset(opp.rect, vx, 0); opp.visible = true; opp.hiddenBy = undefined;
        if (!opp.isDummy && !isDead(opp)) opp.frame = d0 ? 34 : 35;
      }
    } else {
      me.frame = d0 ? 64 : 65;
      if (++me.info[7] > 20) me.action2 = 2;
    }
  }
}

// ================= SUPER SQUIRREL =================
function handleSuper(me, opp) {
  const d0 = me.dir === 0, a = me.action2;
  if (a === 19) {
    me.frame = d0 ? 62 : 63; me.vx = me.vy = 0;
    if (me.action1 === 1) offset(me.rect, d0 ? 10 : -10, 0);
    else if (me.action1 === 21) offset(me.rect, 0, -10);
    else if (me.action1 === 20) offset(me.rect, 0, 10);
    if (me.rect.t < 0) offset(me.rect, 0, -me.rect.t);
  } else if (a === 14) {
    offset(me.rect, me.vx, me.vy);
    me.dir = me.vx > 0 ? 0 : 1; me.frame = me.dir === 0 ? 62 : 63;
    if (opp) steer(me, opp.rect, 7, 7, -7, 7, -7);
    if (++me.info[7] > 1) {
      newSprite({ picID: 913, rect: R32(me.rect), frame: me.dir, life: 15, alpha: 0.5, proc: g => { if (--g.life <= 0) kill(g); } });
      me.info[7] = 0;
    }
    if (me.rect.t < 0) offset(me.rect, 0, -me.rect.t);
  } else if (a === 15) {
    me.frame = d0 ? 60 : 61;
    if (!G.sprites.some(s => alive(s) && s.picID === 911 && s.group === me.slot)) me.action2 = 2;
  } else if (a === 16) {
    if (opp) proj(me, { picID: 912, rect: R(opp.rect.l, 0, opp.rect.r, 64), w: 40, h: 64, vy: rand(10), proc: handlePhoneBooth });
    me.action2 = 2;
  }
}
function newEyeBlast(o, rect, armed) {
  let r = rect;
  if (!r) { r = R32(o.rect); offset(r, o.dir === 0 ? 32 : -32, 0); r.b = r.t + 12; }
  proj(o, { picID: 911, rect: r, h: 12, group: o.slot, armed: armed || { v: true }, state: 0, proc: handleEyeBlast });
}
function handleEyeBlast(s) {
  const o = owner(s);
  if (s.rect.r > 1056 || s.rect.l < -32 || !o) { G.sprites.forEach(x => { if (alive(x) && x.picID === 911 && x.group === s.group) kill(x); }); return; }
  const opp = projOpp(s);
  const tryHit = (dmg, ins) => {
    if (!s.armed.v || !hits(s, opp, 0, 0, ins, ins)) return;
    doDamage(opp, dmg, s.owner); s.armed.v = false; setHurt(opp);
    if (s.dir === 0) { opp.vx += 1; opp.vy -= 1; opp.dir = 1; if (!isDead(opp) && !opp.isDummy) opp.frame = 23; }
    else { opp.vx -= 1; opp.vy -= 1; opp.dir = 0; if (!isDead(opp) && !opp.isDummy) opp.frame = 22; }
  };
  if (s.state === 0) { tryHit(25, 2); s.state = 1; }
  else if (s.state === 1) { const r = R32(s.rect); offset(r, s.dir === 0 ? 32 : -32, 0); newEyeBlast(o, r, s.armed); tryHit(30, 0); s.state = 2; }
  else tryHit(30, 2);
}
function handlePhoneBooth(b) {
  offset(b.rect, b.vx, b.vy); b.vy = Math.min(b.vy + 1, 32);
  const opp = projOpp(b);
  if (!b.used && hits(b, opp)) { knockStd(b, opp, 15, 6, 13, 6); b.used = true; }
  if (b.rect.b > WORLD_H) kill(b);
}

// ================= CORPSE =================
function newBubble(o) { proj(o, { picID: 975, rect: R32(o.rect), state: 0, proc: handleBubble }); }
function handleBubble(b) {
  const o = owner(b);
  if (!o) return kill(b);
  if (b.state === 0) {
    offset(b.rect, b.dir === 0 ? 11 : -11, 0);
    const opp = projOpp(b);
    if (hits(b, opp, 5, 5, 2, 2)) { doDamage(opp, 15, b.owner); setHurt(opp); b.state = 1; b.ox = b.rect.l - opp.rect.l; b.oy = b.rect.t - opp.rect.t; b.v = opp.slot; }
    if (offWorld(b)) kill(b);
  } else if (b.state === 1) {
    if (++b.counter > 3) { b.frame++; b.counter = 0; }
    if (b.frame >= 5) b.state = 2;
    const v = S(b.v); if (v) b.rect = R(v.rect.l + b.ox, v.rect.t + b.oy, v.rect.l + b.ox + 32, v.rect.t + b.oy + 32);
  } else if (b.state === 2) {
    b.frame = 5; offset(b.rect, b.vx, b.vy);
    steer(b, o.rect, 8, 8, -8, 8, -8);
    if (detect(b.rect, o.rect, 5, 5, 2, 2)) { doDamage(o, -15, b.owner); b.state = 3; b.ox = b.rect.l - o.rect.l; b.oy = b.rect.t - o.rect.t; }
  } else if (b.state === 3) {
    if (++b.counter > 3) { b.frame--; b.counter = 0; }
    if (b.frame <= 0) { b.frame = 0; b.state = 4; }
    b.rect = R(o.rect.l + b.ox, o.rect.t + b.oy, o.rect.l + b.ox + 32, o.rect.t + b.oy + 32);
  } else { offset(b.rect, 0, -25); if (offWorld(b)) kill(b); }
}
function bloodTrail(p) {
  if (G.blood === 1) return;
  makeSparks(p.rect.l + 16, p.rect.t, 3, 2, 6, 3, G.blood === 2 ? 69 : 205, 1);
}
function newBodyParts(o) {
  const head = newSprite({ picID: 981, rect: inset(o.rect, 5, 5), w: 22, h: 22, vy: -25, owner: o.slot, proc: handleHead });
  const r = inset(o.rect, 11, 11);
  for (const pic of [985, 985, 989, 989]) newSprite({ picID: pic, rect: R32(r), w: 10, h: 10, vx: rand(11) - 5, vy: -12 - rand(12), proc: handleBodyPart });
  o.headSlot = head && head.slot;
}
function handleBodyPart(p) { offset(p.rect, p.vx, p.vy); p.vy++; anim(p, 2, 4); bloodTrail(p); if (p.rect.t > WORLD_H + 40 || p.rect.r < 0 || p.rect.l > 1024) kill(p); }
function handleHead(h) {
  offset(h.rect, h.vx, h.vy); h.vy++; anim(h, 2, 4); bloodTrail(h);
  const o = owner(h);
  if (o && o.action2 === 17) { kill(h); return; }   // owner KO'd: player.js puts them back on the floor
  if (o) o.rect = R(h.rect.l, 1000, h.rect.l + 32, 1032);
  if (h.rect.t > 1500 || !o) {
    kill(h);
    if (o) { const x = rand(992); newSprite({ picID: 1006, rect: R(x, 768, x + 32, 800), owner: o.slot, proc: handleFake }); }
  }
}
function handleFake(f) {
  const o = owner(f); if (!o || o.action2 === 17) return kill(f);   // never revive a KO'd Corpse
  f.dir = o.dir; f.frame = f.dir; offset(f.rect, 0, -1);
  o.rect = R(f.rect.l, 1000, f.rect.r, 1032);
  if (f.rect.b <= WORLD_H) { o.rect = R32(f.rect); o.action2 = 2; o.action1 = 2; o.hidden = false; o.visible = true; kill(f); }
}
function handleCorpse(me) {
  if (me.action2 !== 14) { if (me.hidden) me.hidden = false; return; }
  me.info[7] = 10; me.action1 = 18; me.vx = me.vy = 0; me.info[4] = 0;
  me.hidden = true; me.visible = false;
}
function newDarkBeam(o, rect, armed) {
  let r = rect;
  if (!r) { r = R32(o.rect); offset(r, o.dir === 0 ? 25 : -25, 0); }
  proj(o, { picID: 993, rect: r, group: `db${o.slot}`, armed: armed || { v: true }, state: 0, proc: handleDarkBeam });
}
function handleDarkBeam(s) {
  const o = owner(s);
  if (s.rect.r > 1056 || s.rect.l < -32 || !o) { G.sprites.forEach(x => { if (alive(x) && x.picID === 993 && x.group === s.group) kill(x); }); return; }
  if (s.state === 1) { const r = R32(s.rect); offset(r, s.dir === 0 ? 32 : -32, 0); newDarkBeam(o, r, s.armed); }
  if (s.state < 2) s.state++;
  const opp = projOpp(s);
  if (s.armed.v && hits(s, opp, 0, 0, 2, 2) && !isDead(opp)) {
    freeze(opp, 200); iceCube(opp); s.armed.v = false;
  }
}
function newBats(o) {
  const x = rand(992), y = rand(736);
  bursts(x, y, 10, 20, 7, 33);
  const r = R(x, y, x + 32, y + 32);
  for (let i = 0; i < 3; i++) {
    offset(r, rand(17) - 8, rand(17) - 8);
    proj(o, { picID: 994, rect: R32(r), vx: rand(11) - 5, vy: rand(11) - 5, life: 180, proc: handleBat });
  }
}
function handleBat(b) {
  if (--b.life <= 0) { const [x, y] = centre(b); bursts(x, y, 10, 20, 7, 33); return kill(b); }
  offset(b.rect, b.vx, b.vy); b.dir = b.vx > 0 ? 0 : 1;
  if (++b.counter > 2) { b.a = ((b.a || 0) + 1) % 6; b.counter = 0; }
  b.frame = (b.dir === 0 ? 0 : 6) + (b.a || 0);
  const opp = projOpp(b);
  if (opp) steer(b, opp.rect, 9, 10, -8, 9, -9);
  keepOnScreen(b);
  if (hits(b, opp, 5, 5, 2, 2)) { kill(b); knockStd(b, opp, 7, 3, 7, 3); }
}

// ================= MILITARY MUSKRAT =================
function newProxMine(o) {
  if (countType(1068) > 2) return;
  proj(o, { picID: 1068, rect: inset(o.rect, 11, 12), w: 10, h: 8, proc: handleProxMine });
}
function handleProxMine(m) {
  offset(m.rect, m.vx, m.vy); m.vy++;
  if (onSurface(m.rect, -1) || m.rect.b > WORLD_H) m.vy = 0;
  keepOnScreen(m);
  const opp = projOpp(m);
  if (opp && alive(opp) && detect(inset(m.rect, -50, -50), opp.rect)) {
    const o = owner(m); if (o) newExplosion(o, inset(m.rect, -11, -12)); kill(m);
  }
}
function newGrenades(o) {
  if (countType(1069) > 4) return;
  const r = inset(o.rect, 10, 10); r.l -= 1; r.t -= 1;
  for (let i = 0; i < 4; i++) proj(o, { picID: 1069, rect: R32(r), w: 13, h: 13, vx: o.dir === 0 ? 9 + rand(4) : -9 - rand(4), vy: -5 - rand(7), proc: handleGrenade });
}
function handleGrenade(g) {
  offset(g.rect, g.vx, g.vy); g.vy++; anim(g, 2, 4);
  if (onSurface(g.rect, -1) || g.rect.b > WORLD_H || g.rect.t < 0) g.vy = Math.trunc(g.vy * -0.75);
  if (g.rect.r > 1024 || g.rect.l < 0) return kill(g);
  keepOnScreen(g);
  const opp = projOpp(g);
  if (hits(g, opp, 0, 0, 0, 0)) { const r = inset(g.rect, -10, -10); offset(r, 1, 1); const o = owner(g); if (o) newExplosion(o, r); kill(g); }
}
function handleMuskrat(me, opp) {
  if (me.action2 !== 15) return;
  me.action2 = 2;
  if (countType(1073) <= 5 && opp) {
    const r = R(opp.rect.l, 0, opp.rect.r, 32); offset(r, -96, 0);
    for (let i = 0; i < 5; i++) { proj(me, { picID: 1073, rect: R32(r), proc: handleAirBomb }); offset(r, 48, -8); }
  }
}
function handleAirBomb(b) {
  offset(b.rect, b.vx, b.vy); b.vy = Math.min(b.vy + 1, 20);
  const opp = projOpp(b);
  if (hits(b, opp)) { const o = owner(b); if (o) newExplosion(o, b.rect); return kill(b); }
  if (b.rect.b > WORLD_H) kill(b);
}
function newTracker(o) {
  if (countType(1074) > 1) return;
  proj(o, { picID: 1074, rect: inset(o.rect, 3, 5), w: 26, h: 22, life: 200, proc: handleTracker });
}
function handleTracker(t) {
  if (--t.life <= 0) { const [x, y] = centre(t); bursts(x, y, 10, 20, 7, 273); return kill(t); }
  offset(t.rect, t.vx, t.vy); t.dir = t.vx > 0 ? 0 : 1; t.frame = t.dir;
  const opp = projOpp(t);
  if (opp) steer(t, opp.rect, 8, 9, -7, 8, -8);
  if (offWorld(t)) return kill(t);
  if (hits(t, opp)) { const o = owner(t); if (o) newExplosion(o, inset(t.rect, -3, -5)); kill(t); }
}

// ---------- special-move table ----------
const notAir = s => s.action2 !== 3;
export const SPECIALS2 = {
  [KATHY]: [
    { name: 'Sonic Scream', pat: [0, 4, 4, 2], mirror: 1, gate: notAir, effect: s => { s.action2 = 13; s.info[5] = 0; } },
    { name: 'Tri-Heart Stasis', pat: [2, 2, 3, 2, 4], mirror: 1, effect: s => newTriHeart(s) },
    { name: 'Heart Bomb', pat: [2, 2, 5, 3, 4], mirror: 1, effect: s => newHeartBomb(s) },
    { name: 'Flower Power', pat: [2, 2, 6, 4], mirror: 1, effect: s => newFlower(s) },
  ],
  [GEORGE]: [
    { name: 'Drive By', pat: [0, 2, 3, 4, 5], mirror: 1, gate: notAir, effect: s => { s.action2 = 13; } },
    { name: 'Paralyzing Fart', pat: [6, 5, 3, 4, 2], mirror: 1, effect: s => { newFart(s); if (s.action2 !== 3) { s.info[5] = 10; s.action2 = 14; } } },
    { name: 'Cane Throw', pat: [0, 2, 4, 3], mirror: 1, effect: s => newCane(s) },
    { name: 'False Teeth', pat: [2, 2, 3, 2, 0], mirror: 1, effect: s => newTeeth(s) },
  ],
  [PHIL]: [
    { name: 'Pie', pat: [0, 0, 2, 5], mirror: 1, effect: s => newCane(s, 831, 13) },
    { name: 'Earthquake', pat: [3, 3, 2, 2, 5], mirror: 1, gate: s => onSurface(s.rect, s.slot), effect: s => { s.action2 = 14; s.info[5] = 0; } },
    { name: 'Stomach', pat: [3, 4, 2, 2], mirror: 1, effect: s => { s.action2 = 15; s.info[5] = 0; } },
    { name: "Chew 'em up and Spit 'em out", pat: [3, 2, 2, 0, 3], mirror: 1, effect: s => { s.action2 = 16; s.info[5] = 0; s.info[7] = 0; } },
  ],
  [SUPER]: [
    { name: 'Fly', pat: [3, 0, 2, 4, 1], mirror: 1, effect: s => { s.action2 = 19; } },
    { name: 'Chase', pat: [2, 3, 3, 3, 5], mirror: 1, effect: s => { s.action2 = 14; s.info[7] = 0; } },
    { name: 'Laser Eye Beam', pat: [0, 0, 0, 4], mirror: 1, effect: s => { s.action2 = 15; s.info[5] = 0; newEyeBlast(s); } },
    { name: 'Phone Booth', pat: [0, 4, 2, 4, 5], mirror: 1, effect: s => { s.action2 = 16; } },
  ],
  [CORPSE]: [
    { name: 'Life Drain', pat: [0, 0, 2, 2, 3], mirror: 1, effect: s => newBubble(s) },
    { name: 'Body Explode', pat: [5, 0, 2, 3, 1], mirror: 1, effect: s => { newBodyParts(s); s.action2 = 14; } },
    { name: 'Dark Beam', pat: [0, 0, 2, 4], mirror: 1, effect: s => newDarkBeam(s) },
    { name: 'Summon Bats', pat: [0, 3, 6, 2, 4], mirror: 1, effect: s => newBats(s) },
  ],
  [MUSKRAT]: [
    { name: 'Proximity Mine', pat: [3, 0, 4, 2], mirror: 1, effect: s => newProxMine(s) },
    { name: 'Grenade Attack', pat: [2, 2, 5, 6], mirror: 1, effect: s => newGrenades(s) },
    { name: 'Air Strike', pat: [0, 0, 3, 4, 2], mirror: 1, effect: s => { s.action2 = 15; } },
    { name: 'Chaser Missile', pat: [6, 0, 0, 1, 2], mirror: 1, effect: s => newTracker(s) },
  ],
};
export const HANDLERS2 = { [KATHY]: handleKathy, [GEORGE]: handleGeorge, [PHIL]: handlePhil, [SUPER]: handleSuper, [CORPSE]: handleCorpse, [MUSKRAT]: handleMuskrat };
export function install2() { Object.assign(hooks.specials, SPECIALS2); Object.assign(hooks.handleSpecial, HANDLERS2); }
