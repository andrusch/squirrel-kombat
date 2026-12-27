// Menu screens and game flow (sDoStarting, sDoTitle, OpenOptions, OpenKeyScreen, OpenSelection,
// OpenSceneSelector, OpenTournamentScreen, DoWinScreen, high scores, credits).
import { A, drawCicn, drawPict, playSound as playSnd, playMusic, setSoundPrefs } from './assets.js';
import { G, rand, rand1 } from './engine.js';
import { CHARS, KEYS, DEFAULT_KEYS, setKeys, MUSKRAT, roster } from './player.js';
import { wasPressed, pressedList, mouse, inRect, keyLabel, anyPressed } from './input.js';
import { SCENES, startMatch, fightTick, renderFight, togglePause, fightState, drawStrip } from './fight.js';
import { STORY, CREDITS, HINTS, DEFAULT_NAMES } from './strings.js';
import { openMoveList, tickMoveList, renderMoveList, isMoveListOpen } from './movelist.js';

const snd = i => playSnd(128 + i);
const FONT = 'Geneva, Verdana, sans-serif';
let screen = null;
export function go(s, ...args) { screen = s; s.enter && s.enter(...args); }
export function tick() { screen && screen.tick(); }
export function render(g) { screen && screen.render(g); }

// ---------- persistence ----------
const store = {
  load() {
    try { return JSON.parse(localStorage.getItem('sk-prefs') || '{}'); } catch { return {}; }
  },
  save() {
    localStorage.setItem('sk-prefs', JSON.stringify({ prefs: PREFS, keys: KEYS, scores: SCORES, scene: G.scene, muskrat: !!G.muskratUnlocked }));
  },
};
export const PREFS = { sound: 1, music: 1, blood: 2, difficulty: 1, time: 1 };
const SCORES = {
  single: DEFAULT_NAMES.map((n, i) => ({ name: n, score: 2000 - i * 150 })),
  team: DEFAULT_NAMES.slice().reverse().map((n, i) => ({ name: n, score: 3000 - i * 200 })),
};
export function initPrefs() {
  const d = store.load();
  if (d.prefs) Object.assign(PREFS, d.prefs);
  if (d.keys && d.keys.length === 2) setKeys(d.keys);
  if (d.scores) Object.assign(SCORES, d.scores);
  if (typeof d.scene === 'number') G.scene = d.scene;
  if (d.muskrat) G.muskratUnlocked = true;
  applyPrefs();
}
function applyPrefs() {
  setSoundPrefs({ sound: !!PREFS.sound, music: !!PREFS.music });
  G.blood = PREFS.blood; G.difficulty = PREFS.difficulty; G.timePref = PREFS.time;
}

// ---------- shared widgets ----------
let cursorFrame = 0, cursorCount = 0;
function drawCursor(g) {
  if (++cursorCount > 3) { cursorFrame = (cursorFrame + 1) % 6; cursorCount = 0; }
  if (mouse.x < 0) return;
  drawCicn(g, 7000 + cursorFrame, mouse.x - 16, mouse.y - 4);
}
const sparksUI = [];
function uiSparks(x, y, n, color) {
  for (let i = 0; i < n; i++) sparksUI.push({ x, y, vx: rand(9) - 4, vy: -rand(6) - 1, life: 10 + rand(10), color });
}
function drawUISparks(g) {
  for (let i = sparksUI.length - 1; i >= 0; i--) {
    const s = sparksUI[i]; s.x += s.vx; s.y += s.vy; s.vy++;
    if (--s.life <= 0) { sparksUI.splice(i, 1); continue; }
    g.fillStyle = s.color; g.fillRect(s.x, s.y, 2, 2);
  }
}
// 100x32 PICT-strip button: frame 0 red, 1 green (hover/selected), 2 grey (pressed)
class PictButton {
  constructor(pict, x, y, ty, speed, onClick) { Object.assign(this, { pict, x, y, ty, speed, onClick, selected: false, hover: false, pressT: 0 }); }
  tick() {
    if (this.y < this.ty) this.y = Math.min(this.ty, this.y + this.speed);
    if (this.y > this.ty) this.y = Math.max(this.ty, this.y - this.speed);
    const h = inRect(this.x, this.y, this.x + 100, this.y + 32);
    if (h && !this.hover) snd(18);
    this.hover = h;
    if (h && mouse.clicked) { this.pressT = 4; snd(16); this.onClick && this.onClick(); }
    if (this.pressT > 0) this.pressT--;
  }
  render(g) { drawStrip(g, this.pict, this.pressT > 0 ? 2 : this.hover || this.selected ? 1 : 0, 100, 32, this.x, this.y); }
}
function text(g, s, x, y, { size = 12, color = '#ff2020', align = 'left', bold = true } = {}) {
  g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic';
  g.fillStyle = '#000'; g.fillText(s, x + 1, y + 1);
  g.fillStyle = color; g.fillText(s, x, y);
}

// ================= CLICK TO START (also unlocks Web Audio) =================
export const Boot = {
  enter() { this.t = 0; },
  tick() { this.t++; if (mouse.clicked || anyPressed()) { if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume(); go(Intro); } },
  render(g) {
    drawPict(g, 156);
    g.fillStyle = '#000'; g.fillRect(150, 180, 340, 60);
    if ((this.t >> 4) % 2 === 0) text(g, 'CLICK OR PRESS ANY KEY', 320, 216, { size: 16, align: 'center' });
    text(g, 'Squirrel Kombat © 1999 Monkey Farm Software — web port', 320, 466, { size: 10, align: 'center', color: '#a00', bold: false });
  },
};

// ================= INTRO (sDoStarting) =================
const Intro = {
  enter() {
    this.letters = []; this.i = 0; this.cur = null; this.phase = 'letters'; this.wait = 0; this.sw = null;
  },
  tick() {
    if ((mouse.clicked || anyPressed()) && this.t0 !== G.tick) return go(Title);
    if (this.phase === 'letters') {
      if (!this.cur) {
        if (this.i > 10) { this.phase = 'software'; this.sw = { x: -142 }; snd(1); return; }
        if (this.i === 6) { this.i++; return; }
        this.cur = { id: 5129 + this.i, x: 51 * this.i + 39, y: -50 }; snd(1);
      }
      this.cur.y += 40;
      if (this.cur.y + 50 >= 220) { this.cur.y = 170; this.letters.push(this.cur); this.cur = null; this.i++; }
    } else if (this.phase === 'software') {
      if (this.sw.x + 71 < 320) this.sw.x += 40; else { this.phase = 'jingle'; snd(0); this.wait = 150; }
    } else if (--this.wait <= 0) go(Title);
  },
  render(g) {
    drawPict(g, 5128);
    for (const l of this.letters) drawPict(g, l.id, l.x, l.y);
    if (this.cur) drawPict(g, this.cur.id, this.cur.x, this.cur.y);
    if (this.sw) drawPict(g, 5140, this.sw.x, 250);
  },
};

// ================= TITLE =================
const CHEAT = ['KeyF', 'KeyI', 'KeyR', 'KeyE', 'KeyM', 'KeyO', 'KeyN', 'KeyK', 'KeyE', 'KeyY'];
export const Title = {
  enter() {
    playMusic(1000); snd(15);
    G.numPlayers = 1;
    const mk = (pic, x, act) => ({ pic, x, y: 480, state: 0, act });
    this.buttons = [mk(1109, 48, 'start'), mk(1112, 208, 'options'), mk(1136, 368, 'scores'), mk(1115, 528, 'quit')];
    this.letters = Array.from({ length: 15 }, (_, i) => ({ id: 1120 + i, x: 304, y: 150, vx: rand(21) - 10, vy: rand(21) - 10, tx: 112 + 32 * i, ty: 150, speed: 10, c: 0 }));
    this.kickers = []; this.beams = []; this.pending = null; this.cheat = 0;
    this.hint = 0; this.hintT = 0;
  },
  tick() {
    for (const b of this.buttons) {
      if (b.state === 0) { b.y -= 12; if (b.y <= 400) { b.y = 400; b.state = 1; } continue; }
      if (b.state === 3) { b.vy = (b.vy ?? -7) + 1; b.y += b.vy; continue; }
      const h = inRect(b.x, b.y, b.x + 64, b.y + 32);
      if (b.state === 1 && h) { b.state = 2; snd(18); }
      else if (b.state === 2 && !h) { b.state = 1; snd(16); }
      if (b.state === 2 && mouse.clicked && !this.pending) this.press(b);
    }
    if (!this.pending && (wasPressed('Enter') || wasPressed('NumpadEnter'))) this.press(this.buttons[0]);
    for (const b of this.beams) b.x += b.vx;
    if (this.pending && this.beams.every(b => b.x > 640 || b.x < -64)) {
      const a = this.pending; this.pending = null;
      if (a === 'start') go(Selection);
      else if (a === 'options') go(Options);
      else if (a === 'scores') go(HighScores);
      else go(Quit);
      return;
    }
    // letters drift into "SQUIRREL KOMBAT"
    for (const l of this.letters) {
      if (rand(2)) l.vx += l.x + 16 < l.tx + 16 ? rand1(2) : -rand1(2);
      if (rand(2)) l.vy += l.y + 16 < l.ty + 16 ? rand1(2) : -rand1(2);
      l.vx = Math.max(-l.speed, Math.min(l.speed, l.vx)); l.vy = Math.max(-l.speed - 1, Math.min(l.speed + 1, l.vy));
      l.x += l.vx; l.y += l.vy;
      if (++l.c > 11) { l.c = 0; if (l.speed > 1) l.speed--; }
      if (l.speed === 1 && Math.abs(l.x - l.tx) < 3 && Math.abs(l.y - l.ty) < 3) { l.x = l.tx; l.y = l.ty; l.vx = l.vy = 0; }
    }
    // fly kickers
    if (rand(9000) > 8900 || this.kickers.length < 3) {
      const ch = rand(CHARS.length), two = rand(2), c = CHARS[ch];
      let k;
      if (rand(2)) { const left = rand(2); k = { x: left ? -32 : 640, y: 75 + rand(305), vx: (left ? 1 : -1) * (two ? 5 : 10), vy: -19 }; }
      else k = { x: rand(540), y: 480, vx: (rand(2) ? 1 : -1) * (two ? 5 : 10), vy: -19 };
      Object.assign(k, { pic: c.pic, spin: two, f: 0, cnt: 0 });
      this.kickers.push(k);
    }
    this.kickers = this.kickers.filter(k => {
      k.x += k.vx; k.y += k.vy; k.vy++;
      if (++k.cnt > 2) { k.f = (k.f + 1) % 4; k.cnt = 0; }
      return !(k.y > 480 || k.x > 640 || k.x < -32);
    });
    // FIREMONKEY cheat toggles Super Blood
    for (const code of pressedList()) {
      if (code === CHEAT[this.cheat]) { this.cheat++; if (this.cheat === CHEAT.length) { this.cheat = 0; G.superBlood = !G.superBlood; for (let i = 0; i < 4; i++) uiSparks(mouse.x > 0 ? mouse.x : 320, mouse.y > 0 ? mouse.y : 240, 12, '#dd0000'); this.flash = 90; } }
      else this.cheat = code === CHEAT[0] ? 1 : 0;
    }
    if (this.flash > 0) this.flash--;
    if (mouse.down && G.blood === 0) uiSparks(mouse.x + 2, mouse.y + 24, G.superBlood ? 4 : 1, '#dd0000');
    if (mouse.clicked && inRect(0, 428, 94, 480) && !this.pending) { snd(16); go(Credits); }
    if (++this.hintT > 240) { this.hintT = 0; this.hint = (this.hint + 1) % HINTS.length; }
  },
  press(b) {
    b.state = 3; snd(1); this.pending = b.act;
    this.beams = [{ pic: 1118, x: b.x, y: b.y, vx: 25 }, { pic: 1119, x: b.x, y: b.y + 24, vx: -25 }];
  },
  render(g) {
    drawPict(g, 7000);
    for (const k of this.kickers) {
      const d = k.vx > 0 ? 0 : 1;
      drawCicn(g, k.pic + (k.spin ? (d ? 40 : 36) + k.f : d ? 57 : 56), k.x, k.y);
    }
    for (const l of this.letters) drawCicn(g, l.id, l.x, l.y);
    for (const b of this.buttons) drawCicn(g, b.pic + (b.state === 2 ? 1 : b.state === 3 ? 2 : 0), b.x, b.y);
    for (const b of this.beams) drawCicn(g, b.pic, b.x, b.y);
    g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(110, 340, 420, 26); g.strokeStyle = '#b00'; g.strokeRect(110.5, 340.5, 420, 26);
    text(g, HINTS[this.hint], 320, 358, { size: 11, align: 'center', bold: false });
    if (this.flash > 0) text(g, G.superBlood ? 'SUPER BLOOD ENGAGED!!!!!' : 'SUPER BLOOD DISENGAGED!!!!!', 320, 300, { size: 16, align: 'center' });
    drawUISparks(g); drawCursor(g);
  },
};

const Quit = {
  enter() { this.t = 0; },
  tick() { if (++this.t > 20 && (mouse.clicked || anyPressed())) go(Title); },
  render(g) {
    g.fillStyle = '#000'; g.fillRect(0, 0, 640, 480);
    text(g, 'Thanks for playing Squirrel Kombat!', 320, 220, { size: 18, align: 'center' });
    text(g, 'Click or press a key to return to the title.', 320, 250, { size: 11, align: 'center', bold: false });
  },
};

// ================= OPTIONS =================
const OPTION_ROWS = [
  { pict: 130, key: 'sound', subs: [[131, 1], [132, 0]] },
  { pict: 133, key: 'music', subs: [[131, 1], [132, 0]] },
  { pict: 134, key: 'blood', subs: [[131, 0], [135, 2], [132, 1]] },
  { pict: 136, key: 'difficulty', subs: [[137, 0], [138, 1], [139, 2]] },
  { pict: 140, key: 'time', subs: [[141, 0], [142, 1], [143, 2], [144, 3]] },
  { pict: 145, key: 'keys', subs: [] },
];
const Options = {
  enter() {
    snd(15); this.sel = -1;
    this.cats = OPTION_ROWS.map((r, i) => new PictButton(r.pict, 40, -40, 30 + i * 56, 4 + 4 * i, () => this.open(i)));
    this.ok = new PictButton(129, 508, 479, 416, 8, () => { store.save(); go(Title); });
    this.subs = [];
  },
  open(i) {
    const row = OPTION_ROWS[i];
    if (row.key === 'keys') return go(KeysScreen);
    snd(19); this.sel = i;
    this.cats.forEach((c, j) => { c.selected = j === i; });
    this.subs = row.subs.map(([pict, val], j) => {
      const b = new PictButton(pict, 180 + j * 110, 30 + i * 56 - 40, 30 + i * 56, 6, () => { PREFS[row.key] = val; applyPrefs(); if (row.key === 'music' && val) playMusic(1000); this.syncSubs(); });
      b.val = val; return b;
    });
    this.syncSubs();
  },
  syncSubs() { const row = OPTION_ROWS[this.sel]; for (const b of this.subs) b.selected = PREFS[row.key] === b.val; },
  tick() {
    for (const b of [...this.cats, ...this.subs, this.ok]) b.tick();
    if (wasPressed('Escape') || wasPressed('Enter')) { store.save(); go(Title); }
  },
  render(g) {
    drawPict(g, 3000);
    const names = { sound: ['OFF', 'ON'], music: ['OFF', 'ON'], blood: ['RED', 'OFF', 'YELLOW'], difficulty: ['EASY', 'MEDIUM', 'HARD'], time: ['0:30', '1:00', '1:30', 'UNLIMITED'] };
    for (const b of [...this.cats, ...this.subs, this.ok]) b.render(g);
    OPTION_ROWS.forEach((r, i) => { if (r.key !== 'keys' && i !== this.sel) text(g, names[r.key][PREFS[r.key]], 150, 30 + i * 56 + 21, { size: 11, color: '#f66' }); });
    drawCursor(g);
  },
};

// ================= KEYS =================
const CONTROL_NAMES = ['Left', 'Jump', 'Right', 'Punch', 'Kick', 'Uppercut', 'Spin Kick'];
const KeysScreen = {
  enter() {
    this.waiting = null; this.msg = '';
    this.ok = new PictButton(129, 508, 479, 416, 8, () => { store.save(); go(Options); });
    this.def = new PictButton(155, 32, 479, 416, 8, () => { setKeys(JSON.parse(JSON.stringify(DEFAULT_KEYS))); this.msg = ''; });
  },
  cell(p, c) { return [130 + p * 260, 120 + c * 36, 130 + p * 260 + 220, 120 + c * 36 + 28]; },
  tick() {
    this.ok.tick(); this.def.tick();
    if (this.waiting) {
      const k = pressedList()[0];
      if (k) {
        const [p, c] = this.waiting;
        if (k === 'KeyP') this.msg = 'Sorry, but that key is used for pause.';
        else if (k === 'Escape') this.msg = 'Sorry, but that key is used for pause.';
        else if (KEYS.some((pk, pi) => pk.some((ks, ci) => (pi !== p || ci !== c) && ks.includes(k)))) this.msg = 'Sorry, but that key is already being used.';
        else { KEYS[p][c] = [k]; this.msg = ''; }
        this.waiting = null;
      }
      return;
    }
    if (mouse.clicked) for (let p = 0; p < 2; p++) for (let c = 0; c < 7; c++) if (inRect(...this.cell(p, c))) { this.waiting = [p, c]; snd(16); }
    if (wasPressed('Escape')) { store.save(); go(Options); }
  },
  render(g) {
    drawPict(g, 3000);
    drawPict(g, 600, 245, 30);
    text(g, 'PLAYER 1', 240, 108, { size: 13, align: 'center' }); text(g, 'PLAYER 2', 500, 108, { size: 13, align: 'center' });
    for (let p = 0; p < 2; p++) for (let c = 0; c < 7; c++) {
      const [l, t, r, b] = this.cell(p, c);
      const w = this.waiting && this.waiting[0] === p && this.waiting[1] === c;
      g.fillStyle = w ? '#600' : '#000'; g.fillRect(l, t, r - l, b - t); g.strokeStyle = '#c00'; g.strokeRect(l + 0.5, t + 0.5, r - l - 1, b - t - 1);
      if (p === 0) text(g, CONTROL_NAMES[c], 120, t + 19, { size: 11, align: 'right' });
      text(g, w ? '<hit key>' : KEYS[p][c].map(keyLabel).join(' / '), (l + r) / 2, t + 19, { size: 11, align: 'center', color: '#ff5050', bold: false });
    }
    if (this.msg) text(g, this.msg, 320, 400, { size: 11, align: 'center' });
    this.ok.render(g); this.def.render(g);
    drawCursor(g);
  },
};

// ================= CHARACTER SELECTION =================
// The first 11 portraits are painted into the background; everyone else shares a centred third row.
const extras = () => roster().filter(i => i >= 11);
const cellRect = i => {
  if (i < 5) return [163 + 70 * i, 194];
  if (i < 11) return [114 + 70 * (i - 5), 286];
  const ex = extras();
  return [272 + 140 * (ex.indexOf(i) - (ex.length - 1) / 2), 378];
};
const badgeRect = i => { const [x, y] = cellRect(i); return [x + 30, y - 12, x + 46, y + 4]; };
const MOVES_BTN = [240, 88, 336, 106];
export const Selection = {
  enter() {
    snd(15);
    this.ok = new PictButton(129, 508, 479, 416, 8, () => this.start());
    this.cancel = new PictButton(146, 32, 479, 416, 8, () => go(Title));
    this.modes = [147, 148, 149, 150].map((pict, i) => new PictButton(pict, 508, -31, 16 + i * 48, 4 + 4 * i, () => { G.playMode = i; }));
    this.labels = { p1: { y: -49 }, p2: { y: -49 } };
    this.rep = [0, 0]; this.secret = []; this.bounce = [{ x: 272, v: 1 }, { x: 336, v: -1 }];
    if (G.playMode === undefined || (G.playMode === 3 && G.numPlayers === 1)) G.playMode = 2;
  },
  start() {
    const list = roster(), pick = () => list[rand(list.length)];
    if (G.numPlayers === 1 && G.playMode !== 2) G.chosen[1] = pick();
    if (G.numPlayers === 2 && G.playMode === 3) { G.chosen[2] = pick(); G.chosen[3] = pick(); }
    if (G.playMode === 2) { initTournament(); go(Ladder); } else go(SceneSelect);
  },
  move(p, d) {
    const list = roster();
    G.chosen[p] = list[(list.indexOf(G.chosen[p]) + d + list.length) % list.length]; snd(18);
  },
  tick() {
    if (isMoveListOpen()) { tickMoveList(); return; }
    if (wasPressed('KeyM')) { openMoveList(G.chosen[0]); return; }
    if (mouse.clicked) {
      if (inRect(...MOVES_BTN)) { openMoveList(G.chosen[0]); return; }
      for (const i of roster()) if (inRect(...badgeRect(i))) { openMoveList(i); return; }
    }
    this.ok.tick(); this.cancel.tick();
    this.modes.forEach((b, i) => { if (i === 3 && G.numPlayers === 1) { b.ty = -40; if (G.playMode === 3) G.playMode = 2; } else b.ty = 16 + i * 48; b.tick(); b.selected = G.playMode === i; });
    const l = this.labels;
    l.p1.y = Math.min(16, l.p1.y + 8); l.p2.y = Math.min(16, l.p2.y + 8);
    if (mouse.clicked && inRect(32, l.p1.y, 82, l.p1.y + 50)) { G.numPlayers = 1; snd(16); }
    if (mouse.clicked && inRect(90, l.p2.y, 140, l.p2.y + 50)) { G.numPlayers = 2; snd(16); }
    for (let p = 0; p < G.numPlayers; p++) {
      if (this.rep[p] > 0) { this.rep[p]--; continue; }
      if (KEYS[p][0].some(k => wasPressed(k))) { this.move(p, -1); this.rep[p] = 3; }
      if (KEYS[p][2].some(k => wasPressed(k))) { this.move(p, 1); this.rep[p] = 3; }
    }
    if (G.numPlayers === 1 && mouse.clicked) for (const i of roster()) {
      const [x, y] = cellRect(i);
      if (inRect(x - 20, y - 4, x + 52, y + 64)) { G.chosen[0] = i; snd(18); }
    }
    // secret 12th character: last 6 distinct P1 keys = left, jump, right, punch, uppercut, spin
    for (const k of pressedList()) {
      const idx = KEYS[0].findIndex(ks => ks.includes(k));
      if (idx < 0 || this.secret[this.secret.length - 1] === idx) continue;
      this.secret.push(idx); if (this.secret.length > 6) this.secret.shift();
      if (!G.muskratUnlocked && this.secret.join() === '0,1,2,3,5,6') { G.muskratUnlocked = true; store.save(); const [x, y] = cellRect(MUSKRAT); for (let i = 0; i < 4; i++) uiSparks(x + 16, y + 16, 12, '#ffcc00'); snd(17); }
    }
    for (const b of this.bounce) { b.x += b.v; if (b.x <= 272 || b.x >= 336) b.v = -b.v; }
    if (wasPressed('Enter') || wasPressed('NumpadEnter')) { snd(16); this.start(); }
    if (wasPressed('Escape')) go(Title);
  },
  render(g) {
    drawPict(g, 4000);
    for (const i of extras()) {
      const [x, y] = cellRect(i);
      g.save(); g.shadowColor = '#ff0000'; g.shadowBlur = 6; drawCicn(g, CHARS[i].pic, x, y); g.restore();   // same red glow as the painted portraits
      text(g, CHARS[i].name.toUpperCase(), x + 16, y + 48, { size: 11, align: 'center' });
    }
    const fr = (p, pic) => { const [x, y] = cellRect(G.chosen[p]); drawCicn(g, pic, x - 2 + (p ? 2 : 0), y - 4 + (p ? 2 : 0)); };
    fr(0, 2000); if (G.numPlayers === 2) fr(1, 2001);
    drawCicn(g, G.numPlayers === 1 ? 2003 : 2002, 32, this.labels.p1.y);
    drawCicn(g, G.numPlayers === 2 ? 2005 : 2004, 90, this.labels.p2.y);
    drawCicn(g, 5000 + G.chosen[0], 272, 16);
    if (G.numPlayers === 2) drawCicn(g, 6000 + G.chosen[1], 336, 16);
    text(g, CHARS[G.chosen[0]].name.toUpperCase(), 288, 64, { size: 11, align: 'center' });
    if (G.numPlayers === 2) text(g, CHARS[G.chosen[1]].name.toUpperCase(), 352, 78, { size: 11, align: 'center', color: '#3c3' });
    for (const b of [...this.modes, this.ok, this.cancel]) b.render(g);
    // move-list badges and button
    for (const i of roster()) {
      const [l, t] = badgeRect(i), hov = inRect(...badgeRect(i));
      g.fillStyle = hov ? '#ffcc33' : '#b00000'; g.beginPath(); g.arc(l + 8, t + 8, 7.5, 0, 7); g.fill();
      g.strokeStyle = '#000'; g.stroke();
      text(g, '?', l + 8, t + 12, { size: 11, align: 'center', color: hov ? '#000' : '#fff' });
    }
    {
      const [l, t, r, b] = MOVES_BTN, hov = inRect(...MOVES_BTN);
      g.fillStyle = hov ? '#a00000' : '#400000'; g.fillRect(l, t, r - l, b - t);
      g.strokeStyle = '#ff3030'; g.strokeRect(l + 0.5, t + 0.5, r - l - 1, b - t - 1);
      text(g, 'MOVE LIST (M)', (l + r) / 2, t + 13, { size: 10, align: 'center', color: hov ? '#fff' : '#ff6060' });
    }
    const tip = G.numPlayers === 1 ? 'P1: A / D to choose  •  ? or M: move list  •  Return to fight' : 'P1: A / D   P2: Num4 / Num6 (or J / L)   •   ? or M: move list';
    text(g, tip, 320, 470, { size: 10, align: 'center', bold: false, color: '#f88' });
    drawUISparks(g);
    renderMoveList(g);
    drawCursor(g);
  },
};

// ================= SCENE SELECTOR =================
const SceneSelect = {
  enter() { snd(15); },
  tick() {
    if (mouse.clicked && inRect(146, 362, 180, 396) || KEYS[0][0].some(wasPressed)) { G.scene = (G.scene + 4) % 5; snd(16); }
    if (mouse.clicked && inRect(460, 362, 494, 396) || KEYS[0][2].some(wasPressed)) { G.scene = (G.scene + 1) % 5; snd(16); }
    if ((mouse.clicked && inRect(192, 144, 448, 336)) || wasPressed('Space') || wasPressed('Enter') || wasPressed('NumpadEnter')) { snd(16); store.save(); beginFight(); }
    if (wasPressed('Escape')) go(Selection);
  },
  render(g) {
    drawPict(g, 11000);
    drawPict(g, SCENES[G.scene].preview, 192, 144);
    text(g, '◀', 163, 388, { size: 24, align: 'center' }); text(g, '▶', 477, 388, { size: 24, align: 'center' });
    drawCursor(g);
  },
};

// ================= TOURNAMENT =================
const T = { opp: [], place: 0 };
function initTournament() {
  // everyone once in random order, with Military Muskrat always last
  const pool = [...CHARS.keys()].filter(i => i !== MUSKRAT); T.opp = [];
  while (pool.length) T.opp.push(pool.splice(rand(pool.length), 1)[0]);
  T.opp.push(MUSKRAT); T.place = 0; G.score = [0, 0, 0, 0];
}
const Ladder = {
  enter() {
    this.t = 0; this.anim = 0; snd(15);
    if (G.numPlayers === 1) G.chosen[1] = T.opp[T.place]; else { G.chosen[2] = G.chosen[3] = T.opp[T.place]; }
  },
  tick() {
    this.t++;
    if (this.anim < 12) this.anim++;
    else if (this.t > 102 || (this.t > 20 && (mouse.clicked || anyPressed()))) {
      G.scene = rand(5); beginFight(true);
    }
    if (wasPressed('Escape')) go(Selection);
  },
  render(g) {
    const oppY = i => 704 - 48 * i;
    const py = oppY(T.place) + 48 - this.anim * 4;
    const camY = Math.max(0, Math.min(768 - 480, py - 240)), camX = 384 - 320 + 16 - 48;
    drawPict(g, 5000, -camX, -camY);
    for (let i = 0; i < T.opp.length; i++) {
      const pic = i < T.place ? 1151 + T.opp[i] : 6000 + T.opp[i];
      drawCicn(g, pic, 368 - camX, oppY(i) - camY);
    }
    const px = 368 - 48 - camX;
    if (G.numPlayers === 2) drawCicn(g, 5000 + G.chosen[1], px + 5, py - camY + 5);
    drawCicn(g, 5000 + G.chosen[0], px - (G.numPlayers === 2 ? 5 : 0), py - camY - (G.numPlayers === 2 ? 5 : 0));
    text(g, `TOURNAMENT — MATCH ${T.place + 1} OF ${T.opp.length}`, 320, 30, { size: 16, align: 'center' });
    text(g, `vs ${CHARS[T.opp[T.place]].name.toUpperCase()}`, 320, 52, { size: 13, align: 'center', color: '#ffcc00' });
  },
};

// ================= FIGHT =================
function beginFight(tournament = false) {
  G.score = tournament ? G.score : [0, 0, 0, 0];
  if (tournament) { G.score[2] = G.score[3] = 0; if (G.numPlayers === 1) G.score[1] = 0; }
  applyPrefs();
  go(Fight, tournament);
}
const Fight = {
  enter(tournament) {
    this.tournament = tournament;
    startMatch({ keepScores: tournament, onMatchOver: r => this.matchOver(r) });
  },
  matchOver({ humanLost }) {
    if (G.playMode !== 2) return go(Selection);
    if (humanLost) return go(EnterScore, Selection);
    T.place++;
    if (T.place >= T.opp.length) return go(WinScreen);
    go(Ladder);
  },
  tick() {
    if (isMoveListOpen()) {      // M closes the list, back to the pause menu; Esc goes straight back to the fight
      tickMoveList();
      if (!isMoveListOpen() && wasPressed('Escape')) togglePause();
      return;
    }
    if (fightState.paused) {
      if (wasPressed('KeyX')) { togglePause(); return go(Selection); }
      const who = wasPressed('KeyM') ? 0 : wasPressed('KeyN') && G.numPlayers === 2 ? 1 : -1;
      const s = who >= 0 && G.sprites[who];
      if (s && s.ch >= 0) { openMoveList(s.ch, who, 'Esc back to fight  •  M pause menu'); return; }
    }
    if (wasPressed('KeyP') || wasPressed('Pause') || wasPressed('Escape')) togglePause();
    fightTick();
  },
  render(g) {
    renderFight(g);
    if (isMoveListOpen()) { renderMoveList(g); drawCursor(g); return; }
    if (fightState.paused) {
      const lines = ['Esc / P: back to the fight', ...(G.numPlayers === 2 ? ['M: move list (P1)', 'N: move list (P2)'] : ['M: move list']), this.tournament ? 'X: quit tournament' : 'X: quit fight'];
      g.fillStyle = 'rgba(0,0,0,0.8)'; g.fillRect(220, 268, 200, 6 + 16 * lines.length);
      lines.forEach((l, i) => text(g, l, 320, 284 + 16 * i, { size: 12, align: 'center' }));
    }
  },
};

// ================= WIN SCREEN (DoWinScreen) =================
const WinScreen = {
  enter() {
    this.y = 480; this.t = 0;
    this.unlocked = !G.muskratUnlocked;      // not in the original: winning also unlocks the secret fighter
    if (this.unlocked) { G.muskratUnlocked = true; store.save(); }
  },
  tick() {
    this.t++; this.y -= 0.6;
    if ((this.t > 60 && (mouse.clicked || anyPressed())) || this.y < -STORY.length * 30) go(EnterScore, Selection);
  },
  render(g) {
    drawPict(g, 10000);
    g.save(); g.beginPath(); g.rect(240, 0, 400, 480); g.clip();
    STORY.forEach((l, i) => text(g, l, 440, this.y + i * 30, { size: 14, align: 'center' }));
    g.restore();
    if (this.unlocked) {
      g.fillStyle = 'rgba(0,0,0,0.85)'; g.fillRect(12, 420, 220, 44); g.strokeStyle = '#ffcc00'; g.strokeRect(12.5, 420.5, 219, 43);
      drawCicn(g, CHARS[MUSKRAT].pic, 20, 426);
      text(g, 'MILITARY MUSKRAT', 142, 438, { size: 13, align: 'center', color: '#ffcc00' });
      text(g, 'UNLOCKED!', 142, 455, { size: 13, align: 'center', color: '#ffcc00' });
    }
  },
};

// ================= HIGH SCORES =================
function qualifies(list, s) { return list.length < 10 || s > list[list.length - 1].score; }
const EnterScore = {
  enter(next) {
    this.next = next;
    this.list = G.numPlayers === 2 ? SCORES.team : SCORES.single;
    this.score = G.numPlayers === 2 ? G.score[0] + G.score[1] : G.score[0];
    this.name = ''; this.t = 0;
    if (!qualifies(this.list, this.score)) go(HighScores, this.next);
  },
  tick() {
    this.t++;
    for (const k of pressedList()) {
      if (k === 'Enter' || k === 'NumpadEnter') {
        this.list.push({ name: this.name || 'Squirrel', score: this.score });
        this.list.sort((a, b) => b.score - a.score); this.list.length = Math.min(10, this.list.length);
        store.save(); snd(16); return go(HighScores, this.next);
      }
      if (k === 'Backspace') this.name = this.name.slice(0, -1);
      else if (this.name.length < 20) {
        const m = /^Key([A-Z])$/.exec(k) || /^Digit(\d)$/.exec(k);
        if (m) this.name += this.name.length === 0 || !/[A-Z]/.test(m[1]) ? m[1] : m[1].toLowerCase();
        else if (k === 'Space') this.name += ' ';
        else if (k === 'Period') this.name += '.';
      }
    }
  },
  render(g) {
    g.fillStyle = '#000'; g.fillRect(0, 0, 640, 480);
    drawPict(g, 9910, 200, 100);
    drawPict(g, 9911, 200, 250);
    text(g, `SCORE: ${this.score}`, 320, 240, { size: 16, align: 'center', color: '#ffcc00' });
    g.fillStyle = '#fff'; g.fillRect(265, 250, 175, 20);
    g.font = `bold 14px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#000';
    g.fillText(this.name + ((this.t >> 3) % 2 ? '_' : ''), 270, 265);
    text(g, 'Type your name and press Return', 320, 300, { size: 11, align: 'center', bold: false });
  },
};
const HighScores = {
  enter(next) { this.next = next || Title; this.t = 0; },
  tick() { if (++this.t > 15 && (mouse.clicked || anyPressed())) { snd(16); go(this.next); } },
  render(g) {
    drawPict(g, 159);
    const col = (list, y) => list.forEach((e, i) => {
      text(g, `${i + 1}. ${e.name}`, 200, y + i * 16, { size: 11, color: '#ddd', bold: false });
      text(g, String(e.score), 560, y + i * 16, { size: 11, align: 'right', color: '#ff4040' });
    });
    col(SCORES.single, 62); col(SCORES.team, 262);
    text(g, 'Tournament scores only — click or press a key', 380, 470, { size: 10, align: 'center', bold: false, color: '#a66' });
  },
};

// ================= CREDITS (DoCredits) =================
const Credits = {
  enter() { this.y = 480; },
  tick() { this.y -= 1; if (mouse.clicked || anyPressed() || this.y < -CREDITS.length * 22) go(Title); },
  render(g) {
    g.fillStyle = '#000'; g.fillRect(0, 0, 640, 480);
    CREDITS.forEach((l, i) => text(g, l, 320, this.y + i * 22, { size: /^[A-Z :&'!.]+$/.test(l) && l.length > 3 ? 14 : 12, align: 'center', color: i === 0 ? '#ff2020' : '#e44', bold: true }));
  },
};

// Debug helper (used for automated testing from the console): start a fight directly.
export function debugFight(chosen, { mode = 0, scene = 0, players = 1 } = {}) {
  G.chosen = chosen.slice(); G.playMode = mode; G.scene = scene; G.numPlayers = players;
  beginFight(false);
}
// Debug helper: jump to the last match of a tournament.
export function debugWin(ch) {
  G.numPlayers = 1; G.playMode = 2; G.chosen = [ch, 0, 0, 0];
  initTournament(); T.place = T.opp.length - 1; G.chosen[1] = T.opp[T.place]; G.scene = 1;
  beginFight(true);
}
