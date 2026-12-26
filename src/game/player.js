// Player state machine: sCheckKeyDown, RecordKey/CheckPattern, CheckMoves, HandlePlayer,
// HandlePlayer2, HandleDeadPlayer, HandleDummy, DoDamage, GetOpp — ported from the original code.
import { G, rand, playSound, detect, offset, onSurface, animStep, keepOnScreen, makeSparks, WORLD_W, is2v2 } from './engine.js';
import { isDown } from './input.js';

// ---------- characters ----------
export const CHARS = [
  { name: 'Ed', pic: 128, n: 66, speed: 5 },
  { name: 'Speedy', pic: 202, n: 62, speed: 8 },
  { name: 'Ice', pic: 270, n: 60, speed: 5 },
  { name: 'Invisible', pic: 339, n: 60, speed: 5 },
  { name: 'Ninja', pic: 405, n: 68, speed: 5 },
  { name: 'Mech', pic: 504, n: 62, speed: 5 },
  { name: 'Kathy', pic: 595, n: 62, speed: 5 },
  { name: 'George', pic: 667, n: 70, speed: 4 },
  { name: 'Philbert', pic: 757, n: 74, speed: 3 },
  { name: 'Super Squirrel', pic: 847, n: 64, speed: 5 },
  { name: 'Corpse', pic: 915, n: 60, speed: 5 },
  { name: 'Military Muskrat', pic: 1008, n: 60, speed: 5 },
  // new fighters (not in the original game); specials in chars3.js, art in public/assets/fighters
  { name: 'Volt', pic: 1200, n: 62, speed: 6 },
];
export const DUMMY = { name: 'Dummy', pic: 500, n: 4, speed: 4 };
export const ED = 0, SPEEDY = 1, ICE = 2, INVISIBLE = 3, NINJA = 4, MECH = 5, KATHY = 6, GEORGE = 7, PHIL = 8, SUPER = 9, CORPSE = 10, MUSKRAT = 11, VOLT = 12;
// Fighters that can be picked right now, in menu order: the secret Muskrat comes last, once unlocked.
export const roster = () => [...CHARS.keys()].filter(i => i !== MUSKRAT).concat(G.muskratUnlocked ? MUSKRAT : []);

// Hooks filled in by chars.js / ai.js / game.js (avoids circular imports)
export const hooks = { specials: [], handleSpecial: [], ai: null, onRoundOver: null };

// ---------- key bindings (sDefaultKeys; P2 also gets laptop-friendly alternates) ----------
// control index: 0 left, 1 jump, 2 right, 3 punch, 4 kick, 5 uppercut, 6 spin kick
export const DEFAULT_KEYS = [
  [['KeyA'], ['KeyW'], ['KeyD'], ['KeyS'], ['KeyE'], ['Space'], ['KeyQ']],
  [['Numpad4', 'KeyJ'], ['Numpad8', 'KeyI'], ['Numpad6', 'KeyL'], ['Numpad5', 'KeyK'], ['Numpad9', 'KeyO'], ['Numpad0', 'Slash'], ['Numpad7', 'KeyU']],
];
export let KEYS = JSON.parse(JSON.stringify(DEFAULT_KEYS));
export function setKeys(k) { KEYS = k; }
export const key = (p, c) => KEYS[p][c].some(isDown);

// ---------- key-sequence recorder ----------
const buf = [[-1, -1, -1, -1, -1], [-1, -1, -1, -1, -1], [-1, -1, -1, -1, -1], [-1, -1, -1, -1, -1]];
const pos = [0, 0, 0, 0], lastKey = [-1, -1, -1, -1];
export function recordKey(p, k) {
  if (k === lastKey[p]) return;
  buf[p][pos[p]] = k; pos[p] = pos[p] + 1 > 4 ? 0 : pos[p] + 1;
  lastKey[p] = k;
}
export function clearPattern(p) { buf[p].fill(-1); pos[p] = 0; }
export function initKeyRecorder() { for (let p = 0; p < 4; p++) { clearPattern(p); lastKey[p] = -1; } }
function checkPattern(p, pat) {
  for (let start = 0; start < 5; start++) {
    let ok = true;
    for (let i = 0, j = start; i < pat.length; i++, j = (j + 1) % 5) if (buf[p][j] !== pat[i]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}
const swapLR = pat => pat.map(k => (k === 0 ? 2 : k === 2 ? 0 : k));

export function checkMoves(s) {
  const list = hooks.specials[s.ch];
  if (!list) return;
  const p = s.slot;
  for (let mv = 0; mv < list.length; mv++) {
    const m = list[mv];
    const hit = checkPattern(p, m.pat) || (m.mirror && checkPattern(p, swapLR(m.pat)));
    if (!hit) continue;
    clearPattern(p);
    doSpecialMove(s, mv);
    return;
  }
}
export function doSpecialMove(s, mv) {
  const m = hooks.specials[s.ch] && hooks.specials[s.ch][mv];
  if (!m || s.action2 === 5 || s.action2 === 17) return;
  if (m.gate && !m.gate(s)) return;
  m.effect(s);
}

// ---------- per-tick human input (sCheckKeyDown) ----------
export function playerInput(s) {
  const p = s.slot;
  if (!s || !s.inUse || s.action2 === 17) return;
  if (s.ch === NINJA && s.action2 === 13) return;
  if (s.action1 === 18) return;
  let any = false;
  if (key(p, 1)) {
    if (![3, 5, 9, 11, 12].includes(s.action2) && (onSurface(s.rect, p) || s.action2 === 19)) {
      if (s.action2 === 7) { playSound(8 + rand(7)); s.action2 = 9; s.info[3] = 0; s.info[4] = 0; s.vx = s.vy = 0; }
      else if (s.action2 === 2) { playSound(2); s.action2 = 3; s.vx = 0; s.vy = -17; }
      else if (s.action2 === 14 && s.ch === SUPER) s.action2 = 2;
      else if (s.action2 === 19) s.action1 = 21;
    }
    any = true; recordKey(p, 1);
  }
  if (key(p, 0)) { if (s.dir !== 1) s.dir = 1; else s.action1 = 1; any = true; recordKey(p, 0); }
  if (key(p, 2)) { if (s.dir !== 0) s.dir = 0; s.action1 = 1; any = true; recordKey(p, 2); }
  if (key(p, 3)) {
    if (s.action2 === 2) s.action2 = 4;
    else if (s.action2 === 7) s.action2 = 10;
    else if (s.action2 === 19) s.action1 = 20;
    else if (s.action2 === 14 && s.ch === SUPER) s.action2 = 2;
    any = true; recordKey(p, 3);
  }
  for (const [k, ground, air] of [[4, 6, 11], [5, 7, -1], [6, 8, 12]]) {
    if (!key(p, k)) continue;
    if (s.action2 === 2) s.action2 = ground;
    else if (s.action2 === 3 && air > 0) { s.action2 = air; playSound(8 + rand(7)); }
    else if (s.action2 === 19) s.action2 = 2;       // (original P2 bug not reproduced)
    else if (s.action2 === 13 && s.ch === GEORGE) s.action2 = 2; // added: leave Drive By
    else if (s.action2 === 14 && s.ch === SUPER) s.action2 = 2;
    any = true; recordKey(p, k);
  }
  if (!any) lastKey[p] = -1;
  checkMoves(s);
}

// ---------- opponent selection (GetOpp / PartnerOfMe) ----------
export const partnerOf = i => [1, 0, 3, 2][i];
export function getOpp(me) {
  const S = G.sprites;
  if (!is2v2()) return S[me.info[1]];
  const order = me.slot === 0 || me.slot === 1 ? [2, 3] : me.slot === 2 ? [0, 1] : [1, 0];
  for (const i of order) if (S[i] && S[i].inUse && detect(me.rect, S[i].rect, 2, 2, 2, 2)) return S[i];
  const def = [2, 3, 0, 1][me.slot];
  if (S[def] && S[def].action2 !== 17) return S[def];
  return S[def === 2 ? 3 : def === 3 ? 2 : def === 0 ? 1 : 0];
}
export const isCPU = s => (G.numPlayers === 1 && s.slot === 1) || (is2v2() && s.slot >= 2);

// ---------- damage (DoDamage) ----------
export function doDamage(v, dmg, attacker) {
  if (!v) return;
  playSound(3 + rand(5));
  if (G.playMode !== 1 && !v.isDummy) {
    G.life[v.slot] -= dmg;
    if (G.life[v.slot] <= 0) { if (v.action2 !== 17) { v.action2 = 17; v.info[9] = 0; v.info[6] = 0; } G.life[v.slot] = 0; }
    if (G.life[v.slot] > 200) G.life[v.slot] = 200;
  }
  if (v.action2 !== 17 && dmg > 0 && attacker >= 0 && attacker < 4) {
    G.score[attacker] += dmg;
    if (v.action2 === 5) G.score[attacker] += dmg;
  }
}
export function setHurt(v) {
  if (v.action2 !== 17) v.action2 = 5;
  if (v.action1 === 18) v.action1 = 2;
}
// Standard hit: damage + knockback (added), frame for a right-facing attacker (mirrored for left)
export function hit(me, opp, dmg, dx, dy, frame0, clearBounce = false) {
  doDamage(opp, dmg, me.slot);
  setHurt(opp);
  const r = me.dir === 0;
  opp.vx += r ? dx : -dx; opp.vy += dy;
  opp.dir = r ? 1 : 0;
  opp.frame = r ? frame0 : (frame0 === 23 ? 22 : frame0 === 22 ? 23 : frame0 === 34 ? 35 : 34);
  if (clearBounce) opp.info[2] = 0;
}
const idleFrame = s => (s.dir === 0 ? 1 : 5);
function endMove(s) { s.action2 = 2; s.frame = idleFrame(s); }
function fall(s) { s.action2 = 3; s.vx = s.vy = 0; }

// ---------- HandlePlayer: basic moves 2..12 ----------
export function handlePlayer(me, opp) {
  if (me.vy > 16) me.vy = 16;
  const d0 = me.dir === 0, a = me.action2;
  const walk = () => { if (me.action1 === 1) offset(me.rect, d0 ? me.speed : -me.speed, 0); };
  switch (a) {
    case 2:
      walk();
      if (me.action1 === 1) animStep(me, 2, 1, 4, 6, 9); else animStep(me, 10, 0, 1, 5, 6);
      if (!onSurface(me.rect, me.slot)) fall(me);
      break;
    case 3:
      offset(me.rect, me.vx, me.vy); me.vy++; walk();
      animStep(me, 2, 10, 13, 14, 17);
      if (onSurface(me.rect, me.slot)) { me.action2 = 2; me.vx = me.vy = 0; }
      break;
    case 4:
      if (!onSurface(me.rect, me.slot)) { fall(me); break; }
      animStep(me, 2, 18, 19, 20, 21);
      if (me.counter === 2) {
        if (opp && detect(me.rect, opp.rect, 2, 2, 2, 2) && opp.action2 !== 17) hit(me, opp, 1, 1, -1, 23);
        endMove(me);
      }
      break;
    case 6:
      if (!onSurface(me.rect, me.slot)) { fall(me); break; }
      animStep(me, 2, 24, 25, 26, 27);
      if (me.counter === 0 && opp && detect(me.rect, opp.rect, 2, 2, 2, 2)) hit(me, opp, 3, 3, -2, 23);
      if ((me.frame === 25 || me.frame === 27) && me.counter === 2) endMove(me);
      break;
    case 7:
      if (!onSurface(me.rect, me.slot)) { fall(me); break; }
      animStep(me, 2, 28, 30, 31, 33);
      if (me.counter === 0 && (me.frame === 30 || me.frame === 33) && opp && detect(me.rect, opp.rect, 2, 2, 2, 2)) hit(me, opp, 35, 8, -20, 34, true);
      if ((me.frame === 30 || me.frame === 33) && me.counter === 2) endMove(me);
      break;
    case 8:
      if (!onSurface(me.rect, me.slot)) { fall(me); break; }
      animStep(me, 2, 36, 39, 40, 43);
      if (me.counter === 0 && (me.frame === 39 || me.frame === 43) && opp && detect(me.rect, opp.rect)) hit(me, opp, 30, 12, -10, 34, true);
      if ((me.frame === 39 || me.frame === 43) && me.counter === 2) endMove(me);
      break;
    case 9: powerSlam(me, opp); break;
    case 10:
      if (!onSurface(me.rect, me.slot)) { fall(me); break; }
      animStep(me, 2, 52, 53, 54, 55);
      if (me.counter === 0 && (me.frame === 53 || me.frame === 55) && opp && detect(me.rect, opp.rect, 4, 4, 4, 4)) { hit(me, opp, 4, -1, -30, 34, true); endMove(me); break; }
      if ((me.frame === 53 || me.frame === 55) && me.counter === 2) endMove(me);
      break;
    case 11:
      offset(me.rect, me.vx + (d0 ? 2 * me.speed : -2 * me.speed), me.vy); me.vy++;
      me.frame = d0 ? 56 : 57;
      if (opp && opp.action2 !== 17 && detect(me.rect, opp.rect, 0, 4, 0, 2)) hit(me, opp, 18, 15, -5, 34, true);
      if (onSurface(me.rect, me.slot)) { me.action2 = 2; me.vx = me.vy = 0; }
      break;
    case 12:
      offset(me.rect, me.vx, me.vy); me.vy++; walk();
      animStep(me, 2, 36, 39, 40, 43);
      if (opp && opp.action2 !== 17 && detect(me.rect, opp.rect)) hit(me, opp, 16, 12, -10, 34, true);
      if (onSurface(me.rect, me.slot)) { me.action2 = 2; me.vx = me.vy = 0; }
      break;
  }
}

function powerSlam(me, opp) {
  const d0 = me.dir === 0;
  const grab = dy => {
    if (!opp || !detect(me.rect, opp.rect, 2, 2, 2, 2)) return;
    offset(opp.rect, 0, dy); setHurt(opp); opp.vx = opp.vy = 0; opp.frame = me.dir ? 22 : 23;
  };
  offset(me.rect, 0, -15); me.info[3]++;
  if (me.info[3] <= 20) me.frame = d0 ? 44 : 48;
  grab(-15);
  if (me.info[3] <= 20) return;
  grab(15);
  offset(me.rect, 0, 15);
  animStep(me, 2, 44, 47, 48, 51);
  if ((me.frame === 45 || me.frame === 49) && me.counter === 2) {
    if (me.info[4] === 0) me.info[4] = 1;
    else {
      me.vy = 0; me.action2 = 3;
      if (opp && detect(me.rect, opp.rect, 2, 2, 2, 2)) {
        doDamage(opp, 25, me.slot); setHurt(opp); playSound(rand(2) ? 3 : 4);
        opp.frame = d0 ? 35 : 34; opp.vx = d0 ? 8 : -8; opp.vy = 10;
      }
    }
  }
}

// ---------- physics shared by hurt / frozen / dead / dummy ----------
function bouncePhysics(me) {
  offset(me.rect, me.vx, me.vy); me.vy++;
  if (me.rect.r > WORLD_W || me.rect.l < 0) me.vx = Math.trunc(me.vx * -0.75);
  keepOnScreen(me);
  if (onSurface(me.rect, me.slot)) {
    me.vy = Math.trunc(me.vy * -0.5); me.info[2] = 1;
    if (Math.abs(me.vy) < 2) { me.vx = me.vy = 0; return 'rest'; }
    return 'bounce';
  }
  return 'air';
}

function bleed(me) {
  if (G.blood === 1) return;
  const color = G.blood === 2 ? 69 : 205;
  const [n, life, sz] = G.superBlood ? [12, 36, 3] : [2, 8, 2];
  const r = me.rect;
  if (me.frame === 34 || me.frame === 35) {
    if (me.info[2] === 0) makeSparks(me.frame === 35 ? r.l : r.l + 32, r.t + 16, me.dir, n, life, 3, color, 1, sz, sz);
  } else makeSparks(r.l + 16, r.t, me.dir, n, life, 3, color, 1, sz, sz);
}

// ---------- HandlePlayer2: hurt, frozen, walk-hold timer ----------
export function handlePlayer2(me) {
  if (me.action1 !== 18) {
    if (me.action2 === 5) {
      me.action1 = 2; me.visible = true; me.invisible = 0;
      offset(me.rect, me.vx, me.vy); me.vy++;
      if (me.rect.r > WORLD_W || me.rect.l < 0) me.vx = Math.trunc(me.vx * -0.75);
      keepOnScreen(me);
      if (onSurface(me.rect, me.slot)) {
        if (me.frame === 34 || me.frame === 35) {
          me.vy = Math.trunc(me.vy * -0.5); me.info[2] = 1;
          if (Math.abs(me.vy) < 2) { me.action2 = 2; me.vx = me.vy = 0; }
        } else { me.action2 = 2; me.vx = me.vy = 0; me.frame = me.dir === 0 ? 0 : 5; }
      }
      bleed(me);
    }
    if (++me.info[0] >= 2) { me.action1 = 2; me.info[0] = 0; }
  } else {
    me.visible = true; me.invisible = 0; me.frame = me.info[4];
    bouncePhysics(me);
    if (--me.info[7] <= 0 || me.action2 === 5) me.action1 = 2;
  }
}

// ---------- HandleDeadPlayer ----------
export function handleDeadPlayer(me) {
  me.info[6]++; me.visible = true; me.invisible = 0; me.alpha = 1;
  if (--me.info[7] <= 0) me.action1 = 2;
  bouncePhysics(me);
  me.frame = me.dir === 0 ? 58 : 59;
  if (is2v2()) { const pt = G.sprites[partnerOf(me.slot)]; if (pt && pt.inUse && pt.action2 !== 17) me.info[6] = -1; }
  if (me.info[6] > 100 && !G.roundOver) { G.roundOver = true; hooks.onRoundOver && hooks.onRoundOver(me.slot); }
}

// ---------- HandleDummy (practice) ----------
export function handleDummy(me) {
  G.life[me.slot] = 200;
  me.frame = me.info[5];
  if (me.action1 !== 18) {
    if (me.action2 === 5 || me.vy !== 0 || me.vx !== 0) me.info[2] = 1;
    const st = bouncePhysics(me);
    if (st === 'rest') { me.frame = 0; me.info[2] = 0; me.action2 = 2; }
    else if (st === 'air') animStep(me, 2, 0, 3, 0, 3);
    if (me.info[2] !== 0 && G.blood !== 1) {
      makeSparks(me.dir === 0 ? me.rect.l : me.rect.l + 32, me.rect.t + 16, me.dir, 2, 6, 3, G.blood === 2 ? 69 : 205, 1, 2, 2);
    }
  } else {
    me.frame = me.info[4];
    bouncePhysics(me);
    if (--me.info[7] <= 0) { me.action1 = 2; me.action2 = 3; }
  }
  if (me.frame > 3 || me.frame < 0) me.frame = 0;
  me.info[5] = me.frame;
}

// A fighter can be KO'd while hidden (Corpse's Body Explode, Ninja's Decoy), e.g. by the round
// timer. Put them back on the floor and drop their helper sprites so the normal death runs.
const HIDDEN_HELPERS = [981, 985, 989, 1006, 480]; // Corpse head / limbs / rising body, Ninja decoy
function unhideForDeath(me) {
  me.hidden = false; me.visible = true; me.alpha = 1;
  G.camFollow[me.slot] = -1;
  let x = me.rect.l;
  for (const s of G.sprites) {
    if (!s || !s.inUse || s.owner !== me.slot || !HIDDEN_HELPERS.includes(s.picID)) continue;
    if (s.picID === 1006 || s.picID === 480 || s.picID === 981) x = s.rect.l;
    s.inUse = false;
  }
  if (!(x >= 0 && x <= WORLD_W - 32)) x = (WORLD_W - 32) / 2;
  me.rect = { l: x, t: 736, r: x + 32, b: 768 };
  me.vx = me.vy = 0; me.action1 = 2; me.info[6] = 0;
}

// ---------- full per-tick character handler (HandleEd etc.) ----------
export function handleCharacter(me) {
  if (me.isDummy) { handleDummy(me); return; }
  const opp = getOpp(me);
  if (me.hidden && me.action2 === 17) unhideForDeath(me);   // KO'd (e.g. time-out) while off the field
  if (me.hidden) {                                  // Ninja decoy / Corpse body-explode: off the field
    const sp = hooks.handleSpecial[me.ch];
    if (sp) sp(me, opp);
    return;
  }
  if (me.action2 !== 17) {
    if (isCPU(me) && hooks.ai && !G.paused) hooks.ai(me, opp);
    handlePlayer(me, opp);
    const sp = hooks.handleSpecial[me.ch];
    if (sp) sp(me, opp);
    handlePlayer2(me);
  } else handleDeadPlayer(me);
  if (!me.noClamp) keepOnScreen(me);
}
