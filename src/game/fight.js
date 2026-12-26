// Fight scene: CreatePlayers, InitScene, the 30 Hz tick in sRun order, round flow (DoRoundAnimation,
// timer, HandleDeadPlayer -> AddWin/CheckWin), cameras (single / split), HUD and rendering.
import { G, R, newSprite, kill, killAll, handleSparks, handleQuakes, countType, playSound, SCREEN_W, SCREEN_H, WORLD_W, WORLD_H } from './engine.js';
import { CHARS, DUMMY, handleCharacter, playerInput, initKeyRecorder, hooks } from './player.js';
import { drawCicn, drawPict, A } from './assets.js';
import { install1 } from './chars.js';
import { install2 } from './chars2.js';
import { install3 } from './chars3.js';
import { newSceneSprites } from './ambient.js';
import './ai.js';

install1(); install2(); install3();

export const SCENES = [
  { name: 'Forest', pict: 8000, preview: 10001, plats: [[0, 217, 413, 254], [624, 225, 1000, 247], [624, 95, 855, 129], [629, 319, 737, 332]] },
  { name: 'Field', pict: 12000, preview: 10002, plats: [] },
  { name: 'Tundra', pict: 13000, preview: 10006, plats: [[42, 652, 132, 673], [106, 567, 203, 592], [0, 484, 273, 507], [226, 423, 345, 441], [344, 340, 608, 363], [556, 414, 657, 431], [671, 458, 818, 478], [814, 532, 868, 553], [893, 686, 994, 703], [805, 603, 1024, 634]] },
  { name: 'Great Wall', pict: 14000, preview: 10007, plats: [[156, 538, 456, 758], [576, 538, 876, 758], [973, 608, 1273, 758], [0, 608, 52, 758]] },
  { name: 'City', pict: 15000, preview: 10008, plats: [[23, 656, 106, 671], [766, 727, 1003, 741], [769, 665, 1000, 685]] },
];
export const ROUND_TICKS = [1800, 3600, 5400, -666]; // Mac ticks (60 Hz)

const S = i => G.sprites[i];
export const teamMode = () => G.numPlayers === 2 && G.playMode !== 0;

// ---------- players ----------
function makePlayer(slot, ch, l, dir, info1) {
  const c = ch < 0 ? DUMMY : CHARS[ch];
  const s = newSprite({
    forceSlot: slot, picID: c.pic, nFrames: c.n, speed: c.speed, ch, isPlayer: true, isDummy: ch < 0,
    rect: R(l, 736, l + 32, 768), dir, frame: dir === 0 ? 0 : 5, proc: handleCharacter,
  });
  s.info[1] = info1;
  return s;
}
export function createPlayers() {
  killAll();
  G.roundOver = false; G.camFollow = [-1, -1, -1, -1];
  const sc = SCENES[G.scene];
  G.plats = sc.plats.map(([l, t, r, b]) => R(l, t, r, b));
  G.elevator = null;
  const ch = G.chosen, A_ = 410, B_ = 582;
  if (!teamMode()) {
    makePlayer(0, ch[0], A_, 0, 1);
    makePlayer(1, G.playMode === 1 ? -1 : ch[1], B_, 1, 0);
  } else if (G.playMode === 1) {
    makePlayer(0, ch[0], A_, 0, 2); makePlayer(1, ch[1], A_ - 16, 0, 2);
    makePlayer(2, -1, B_, 1, 0); makePlayer(3, -1, B_ + 16, 1, 0);
  } else {
    makePlayer(0, ch[0], A_, 0, 2); makePlayer(1, ch[1], A_ - 16, 0, 2);
    makePlayer(2, ch[2], B_, 1, 0); makePlayer(3, ch[3], B_ + 16, 1, 0);
  }
  newSceneSprites();
  initKeyRecorder();
  updateCameras(true);
}

// ---------- match / round state ----------
const F = {
  timeLeft: -666, showTime: false, lowBeep: 0, shownScore: [0, 0, 0, 0], paused: false,
  onMatchOver: null, onExit: null, endTimer: 0, result: null,
};
export const fightState = F;

export function startMatch({ onMatchOver, keepScores = false }) {
  F.onMatchOver = onMatchOver;
  G.round = 0; G.wins = [0, 0];
  if (!keepScores) { G.score = [0, 0, 0, 0]; F.shownScore = [0, 0, 0, 0]; }
  startRound();
}
function startRound() {
  G.life = [200, 200, 200, 200];
  createPlayers();
  F.showTime = false; F.paused = false; G.paused = false;
  // Round banner (DoRoundAnimation): PICT 151 strip, flies in from the left, waits 40 frames, flies out
  const v = G.cams[0];
  newSprite({ picID: 151, strip: 151, w: 176, h: 52, frame: Math.min(G.round, 2), world: false,
    rect: R(-175, 214, 1, 266), target: 321, wait: 0, proc: handleRoundBanner });
}
function handleRoundBanner(p) {
  if (p.rect.l + 88 < p.target && p.wait === 0) { p.rect.l += 32; p.rect.r += 32; return; }
  if (p.wait < 40) { p.wait++; return; }
  p.rect.l += 32; p.rect.r += 32;
  if (p.rect.l > SCREEN_W) {
    kill(p);
    if (G.playMode !== 1) { const t = ROUND_TICKS[G.timePref ?? 1]; F.timeLeft = t < 0 ? -666 : t / 2; F.showTime = true; }
  }
}

hooks.onRoundOver = deadSlot => {
  // AddWin
  const leftLost = teamMode() ? deadSlot <= 1 : deadSlot === 0;
  G.wins[leftLost ? 1 : 0]++;
  const over = G.wins[0] >= 2 || G.wins[1] >= 2;
  for (let i = 0; i < G.numPlayers; i++) G.score[i] += G.life[i];   // AddPointsForLife
  if (over) {
    const humanLost = teamMode() ? G.wins[1] >= 2 : (G.numPlayers === 1 ? G.wins[1] >= 2 : null);
    F.onMatchOver && F.onMatchOver({ humanLost, leftWon: G.wins[0] >= 2 });
  } else { G.round++; startRound(); }
};

// ---------- cameras (sHandleCameras) ----------
const clampCam = c => { c.x = Math.max(0, Math.min(WORLD_W - c.w, c.x)); c.y = Math.max(0, Math.min(WORLD_H - c.h, c.y)); };
function followRect(slot) {
  const f = G.camFollow[slot];
  const s = f >= 0 && S(f) && S(f).inUse ? S(f) : S(slot);
  if (!s) return R(0, 0, 32, 32);
  if (s.hidden) return s.lastRect || R(496, 736, 528, 768);
  s.lastRect = { ...s.rect };
  return s.rect;
}
export function updateCameras() {
  G.cams = G.cams || [];
  const a = followRect(0);
  if (G.numPlayers === 2) {
    const b = followRect(1);
    const dx = Math.max(0, Math.max(a.l, b.l) - Math.min(a.r, b.r)), dy = Math.max(0, Math.max(a.t, b.t) - Math.min(a.b, b.b));
    if (dx <= 640 - 64 && dy <= 480 - 64) {
      G.split = false;
      const c = { w: SCREEN_W, h: SCREEN_H, sx: 0 };
      c.x = Math.round((Math.min(a.l, b.l) + Math.max(a.r, b.r)) / 2 - 320); c.y = Math.round((Math.min(a.t, b.t) + Math.max(a.b, b.b)) / 2 - 240);
      clampCam(c); G.cams = [c];
    } else {
      G.split = true;
      const c1 = { w: 320, h: 480, sx: 0, x: a.l + 16 - 160, y: a.t + 16 - 240 };
      const c2 = { w: 320, h: 480, sx: 320, x: b.l + 16 - 160, y: b.t + 16 - 240 };
      clampCam(c1); clampCam(c2); G.cams = [c1, c2];
    }
  } else {
    G.split = false;
    const c = { w: SCREEN_W, h: SCREEN_H, sx: 0, x: a.l + 16 - 320, y: a.t + 16 - 240 };
    clampCam(c); G.cams = [c];
  }
  G.cam = G.cams[0];
}

// ---------- tick ----------
// One pass of sHandleSprites + quakes + sparks (also used by the move-list preview).
export function stepSprites() {
  const late = [];
  for (let i = 0; i < G.sprites.length; i++) {
    const s = G.sprites[i];
    if (!s || !s.inUse || !s.proc) continue;
    if (s.isDummy || s.late) { late.push(s); continue; }
    s.proc(s);
  }
  for (const s of late) if (s.inUse) s.proc(s);
  handleQuakes();
  handleSparks();
}

export function fightTick() {
  if (F.paused) return;
  G.tick++;
  for (let i = 0; i < G.numPlayers; i++) { const s = S(i); if (s && s.inUse && s.isPlayer && !s.isDummy) playerInput(s); }
  hooks.ambient && hooks.ambient();
  updateCameras();
  stepSprites();
  // timer
  if (F.showTime && F.timeLeft !== -666 && G.playMode !== 1 && !G.roundOver) {
    F.timeLeft = Math.max(0, F.timeLeft - 1);
    if (F.timeLeft === 0) timeOut();
  }
  // low-life beep (sound 20, every >= 30 Mac ticks)
  if (F.lowBeep > 0) F.lowBeep--;
  const low = G.numPlayers === 1 ? G.life[0] <= 50 : (G.life[0] < 50 || G.life[1] < 50);
  if (low && F.lowBeep === 0 && G.playMode !== 1) { playSound(20, 0.6); F.lowBeep = 15; }
  for (let i = 0; i < 4; i++) { const d = G.score[i] - F.shownScore[i]; if (d) F.shownScore[i] += Math.sign(d) * Math.max(1, Math.floor(Math.abs(d) / 20)); }
}
function kO(s) { if (s && s.inUse && s.action2 !== 17) { s.action2 = 17; s.info[6] = 0; } }
function timeOut() {
  if (teamMode()) {
    const l = G.life[0] + G.life[1], r = G.life[2] + G.life[3];
    if (l < r) { kO(S(0)); kO(S(1)); } else if (r < l) { kO(S(2)); kO(S(3)); }
  } else if (G.life[0] < G.life[1]) kO(S(0)); else if (G.life[1] < G.life[0]) kO(S(1));
}
export function togglePause() { F.paused = !F.paused; G.paused = F.paused; }

// ---------- rendering ----------
function renderView(g, c) {
  g.save();
  g.beginPath(); g.rect(c.sx, 0, c.w, c.h); g.clip();
  const qx = Math.round(G.cam.quakeX || 0), qy = Math.round(G.cam.quakeY || 0);
  const cx = c.x + qx - c.sx, cy = c.y + qy;
  drawPict(g, SCENES[G.scene].pict, -cx, -cy);
  const draw = s => {
    if (!s || !s.inUse || s.visible === false || s.hidden || s.world === false) return;
    let f = s.frame;
    if (s.isDummy && (f < 0 || f > 3)) f = 0;
    const x = s.rect.l - cx, y = s.rect.t - cy;
    if (x > c.sx + c.w || y > c.h || x < c.sx - 80 || y < -80) return;
    if (s.picID === 'snow') { drawPict(g, 154, x, y); return; }
    drawCicn(g, s.picID + f, x, y, s.alpha);
  };
  G.sprites.forEach(s => { if (s && s.picID === 1076) draw(s); });
  G.sprites.forEach(s => { if (s && s.picID !== 1076) draw(s); });
  for (const p of G.sparks) { g.fillStyle = p.color; g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), p.w, p.h); }
  g.restore();
}
export function renderFight(g) {
  g.fillStyle = '#000'; g.fillRect(0, 0, SCREEN_W, SCREEN_H);
  for (const c of G.cams) renderView(g, c);
  if (G.split) { g.fillStyle = '#000'; g.fillRect(319, 0, 2, SCREEN_H); }
  // screen-space sprites (round banner)
  for (const s of G.sprites) if (s && s.inUse && s.strip) drawStrip(g, s.strip, s.frame, s.w, s.h, s.rect.l, s.rect.t);
  drawHUD(g);
  if (F.paused) drawPict(g, 9000, 240, 218);
}
export function drawStrip(g, pict, frame, w, h, x, y) {
  const p = A.picts[pict];
  if (p) g.drawImage(p, frame * w, 0, w, h, Math.round(x), Math.round(y), w, h);
}

let blink = false;
function drawHUD(g) {
  blink = !blink;
  const tm = teamMode();
  const bars = tm ? [[0, 10, 10], [1, 10, 38], [2, 430, 10], [3, 430, 38]] : [[0, 10, 10], [1, 430, 10]];
  for (const [i, l, t] of bars) {
    const life = G.life[i], isDummy = S(i) && S(i).isDummy;
    g.fillStyle = '#000'; g.fillRect(l - 2, t - 2, 204, 11);
    g.fillStyle = '#800000'; g.fillRect(l, t, 200, 7);
    g.fillStyle = life <= 50 && !blink && !isDummy ? '#000' : '#ff0806'; g.fillRect(l, t, Math.max(0, life), 7);
  }
  // scores
  g.font = '9px Geneva, Verdana, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  const boxes = tm ? [[0, 15, 22], [1, 15, 50], [2, 435, 22], [3, 435, 50]] : [[0, 15, 22], [1, 435, 22]];
  for (const [i, l, t] of boxes) {
    g.fillStyle = '#d00'; g.fillRect(l, t, 90, 11); g.fillStyle = '#000'; g.fillRect(l + 1, t + 1, 88, 9);
    g.fillStyle = '#ff2020'; g.fillText(String(F.shownScore[i]), l + 88, t + 9);
  }
  // round digit + win markers
  drawStrip(g, 152, Math.min(G.round, 2), 32, 32, 304, 8);
  const dy = tm ? 28 : 0;
  const mark = (x, y) => { g.fillStyle = '#000'; g.fillRect(x, y, 8, 8); g.fillStyle = '#ffcc00'; g.beginPath(); g.arc(x + 4, y + 4, 3.2, 0, 7); g.fill(); };
  if (G.wins[0] >= 1) mark(202, 22 + dy); if (G.wins[0] >= 2) mark(191, 22 + dy);
  if (G.wins[1] >= 1) mark(622, 22 + dy); if (G.wins[1] >= 2) mark(611, 22 + dy);
  // timer
  if (F.showTime) {
    g.fillStyle = '#d00'; g.fillRect(298, 48, 44, 19); g.fillStyle = '#000'; g.fillRect(300, 50, 40, 15);
    g.fillStyle = '#ff2020'; g.font = '10px Geneva, Verdana, sans-serif'; g.textAlign = 'center';
    let txt = '- --';
    if (F.timeLeft !== -666) { const s = Math.ceil(F.timeLeft / 30); txt = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
    g.fillText(txt, 320, 62);
  }
  // radar
  g.fillStyle = '#d00'; g.fillRect(287, 74, 66, 50); g.fillStyle = '#000'; g.fillRect(288, 75, 64, 48);
  const cols = ['#ff2020', '#ffee00', '#3366ff', '#22dd22'];
  for (let i = 0; i < (tm ? 4 : 2); i++) {
    const s = S(i); if (!s || !s.inUse || s.hidden) continue;
    const x = 287 + Math.floor((s.rect.l + 16) / 16), y = 74 + Math.floor((s.rect.t + 16) / 16);
    if (y > 124 || y < 74) continue;
    g.fillStyle = cols[i]; g.fillRect(x, y, 2, 2);
  }
  g.textAlign = 'left';
}
