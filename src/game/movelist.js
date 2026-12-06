// Move list overlay for the character-select screen: every fighter's basic moves, combos and
// specials with their key sequences, plus a live preview that runs the real game engine
// (practice mode, Field arena) and loops the selected move against the dummy.
import { G, R, killAll, onSurface } from './engine.js';
import { CHARS, KEYS, hooks, doSpecialMove } from './player.js';
import { createPlayers, stepSprites } from './fight.js';
import { drawCicn, drawPict, playSound as playSnd } from './assets.js';
import { wasPressed, mouse, inRect, keyLabel } from './input.js';
import { BASIC, COMBOS, SPECIAL_DESC } from './moves.js';

const FONT = 'Geneva, Verdana, sans-serif';
const snd = i => playSnd(128 + i);
const KEY_GLYPH = ['◀', '▲', '▶', 'P', 'K', 'U', 'S'];
const BOX = { x: 318, y: 66, w: 300, h: 210 };
const ROW_H = 22, SECTIONS = [['BASIC MOVES', 70], ['COMBOS', 182], ['SPECIAL MOVES', 294]];

const M = { ax: 200, open: false, ch: 0, row: 8, saved: null, t: 0, phase: 'idle', wait: 0, camY: 544 };
export const isMoveListOpen = () => M.open;

function rowsFor(ch) {
  const sp = (hooks.specials[ch] || []).map((m, i) => ({ name: m.name, keys: m.pat, mirror: !!m.mirror, desc: SPECIAL_DESC[ch][i][0], dmg: SPECIAL_DESC[ch][i][1], demo: { special: i } }));
  return [...BASIC, ...COMBOS, ...sp];
}

// Everything the preview touches in the shared engine state. The preview's createPlayers/killAll
// swap in fresh arrays, so keeping references to the old ones preserves a paused fight intact.
const SAVED_KEYS = ['scene', 'playMode', 'numPlayers', 'chosen', 'life', 'score', 'sfxVolume', 'sprites', 'sparks', 'quakes',
  'plats', 'elevator', 'cams', 'cam', 'camFollow', 'split', 'roundOver', 'tick'];

export function openMoveList(ch, player = 0) {
  M.saved = Object.fromEntries(SAVED_KEYS.map(k => [k, G[k]]));
  M.saved.chosen = G.chosen.slice(); M.saved.life = G.life.slice(); M.saved.score = G.score.slice();
  M.open = true; M.ch = ch; M.row = 8; M.p = player;
  G.sfxVolume = 0.35;
  snd(19);
  resetDemo();
}
export function closeMoveList() {
  if (!M.open) return;
  killAll();
  Object.assign(G, M.saved);
  M.open = false;
  snd(16);
}

// ---------- the live preview ----------
function resetDemo() {
  const row = rowsFor(M.ch)[M.row];
  G.scene = 1; G.playMode = 1; G.numPlayers = 1; G.chosen = [M.ch, 0, 0, 0]; G.life = [200, 200, 200, 200];
  createPlayers();
  const me = G.sprites[0], dummy = G.sprites[1];
  const melee = !row.demo.special;
  const x = melee ? 440 : 390, dx = melee ? 26 : 150;
  me.rect = R(x, 736, x + 32, 768); me.dir = 0; me.frame = 0;
  dummy.rect = R(x + dx, 736, x + dx + 32, 768); dummy.dir = 1;
  // keep only the players (drop ambient butterflies so the preview stays readable)
  G.sprites.forEach((s, i) => { if (s && i > 1) s.inUse = false; });
  M.t = 0; M.phase = 'lead'; M.wait = 10; M.camY = 544;
}

function startMove() {
  const me = G.sprites[0], d = rowsFor(M.ch)[M.row].demo;
  if (d.action) {
    me.action2 = d.action;
    if (d.action === 9) { me.info[3] = 0; me.info[4] = 0; me.vx = me.vy = 0; }
  } else if (d.air) { me.action2 = 3; me.vx = 0; me.vy = -17; M.airAt = M.t + 6; M.air = d.air; }
  else if (d.special !== undefined) doSpecialMove(me, d.special);
}

function demoBusy() {
  const me = G.sprites[0], dummy = G.sprites[1];
  if (!me || !dummy) return false;
  if (me.action2 !== 2 || me.hidden || !onSurface(me.rect, 0)) return true;
  if (dummy.action1 === 18 || dummy.vx || dummy.vy || dummy.action2 === 5) return true;
  return G.sprites.some((s, i) => s && s.inUse && i > 1 && (s.isProj || s.picID === 332 || s.picID === 737));
}

function tickDemo() {
  M.t++;
  const me = G.sprites[0];
  if (M.phase === 'lead') { if (--M.wait <= 0) { M.phase = 'run'; M.runT = 0; startMove(); } }
  else if (M.phase === 'run') {
    M.runT++;
    if (M.airAt && M.t === M.airAt) { me.action2 = M.air; M.airAt = 0; }
    // Fly: demonstrate the flight controls (Jump = up, walk = forward, Punch = down)
    if (me.ch === 9 && me.action2 === 19) { me.action1 = M.runT < 22 ? 21 : M.runT < 32 ? 1 : 20; me.info[0] = 0; }
    // moves that never end on their own (Fly, Chase, Drive By): stop them after a few seconds
    const endless = (me.ch === 9 && (me.action2 === 19 || me.action2 === 14)) || (me.ch === 7 && me.action2 === 13);
    if (M.runT >= 75 && endless) me.action2 = 3;
    if ((M.runT > 30 && !demoBusy()) || M.runT > 330) { M.phase = 'tail'; M.wait = 30; }
  } else if (--M.wait <= 0) resetDemo();
  stepSprites();
  // gentle vertical follow so launches and jumps stay in view
  const tops = [0, 1].map(i => G.sprites[i]).filter(s => s && s.inUse && !s.hidden).map(s => s.rect.t);
  const want = Math.max(0, Math.min(768 - BOX.h, Math.min(...tops, 768) - 90));
  M.camY += Math.round((want - M.camY) * 0.25);
}

function renderDemo(g) {
  const cx = 305, cy = M.camY;      // fixed horizontal framing around the fighter and the dummy
  g.save();
  g.beginPath(); g.rect(BOX.x, BOX.y, BOX.w, BOX.h); g.clip();
  const ox = BOX.x - cx, oy = BOX.y - cy;
  drawPict(g, 12000, ox, oy);
  for (const s of G.sprites) {
    if (!s || !s.inUse || s.hidden || s.world === false) continue;
    let f = s.frame;
    if (s.isDummy && (f < 0 || f > 3)) f = 0;
    const ghost = s.visible === false;
    if (ghost && !s.invisible) continue;
    drawCicn(g, s.picID + f, s.rect.l + ox, s.rect.t + oy, ghost ? 0.25 : s.alpha);
  }
  for (const p of G.sparks) { g.fillStyle = p.color; g.fillRect(Math.round(p.x + ox), Math.round(p.y + oy), p.w, p.h); }
  g.restore();
  g.strokeStyle = '#d00'; g.lineWidth = 2; g.strokeRect(BOX.x - 1, BOX.y - 1, BOX.w + 2, BOX.h + 2); g.lineWidth = 1;
}

// ---------- UI ----------
function text(g, s, x, y, { size = 12, color = '#ff2020', align = 'left', bold = true } = {}) {
  g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic';
  g.fillStyle = '#000'; g.fillText(s, x + 1, y + 1);
  g.fillStyle = color; g.fillText(s, x, y);
}
function wrap(g, s, x, y, w, lh, opts) {
  g.font = `${opts.bold ? 'bold ' : ''}${opts.size}px ${FONT}`;
  let line = '';
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (g.measureText(t).width > w && line) { text(g, line, x, y, opts); y += lh; line = word; } else line = t;
  }
  if (line) text(g, line, x, y, opts);
}
function chips(g, keys, xRight, y) {
  let x = xRight - keys.length * 18;
  for (const k of keys) {
    g.fillStyle = '#300'; g.fillRect(x, y - 12, 16, 16);
    g.strokeStyle = '#c00'; g.strokeRect(x + 0.5, y - 11.5, 15, 15);
    text(g, KEY_GLYPH[k], x + 8, y + 1, { size: 10, align: 'center', color: k === 0 || k === 2 || k === 1 ? '#ffcc33' : '#ff5050' });
    x += 18;
  }
}
const rowY = i => SECTIONS[Math.floor(i / 4)][1] + 20 + (i % 4) * ROW_H;
const rowRect = i => [20, rowY(i) - 15, 302, rowY(i) + 5];

function changeChar(d) {
  M.ch = (M.ch + d + G.numChars) % G.numChars; snd(18); resetDemo();
}
function selectRow(r) { if (r !== M.row) { M.row = r; snd(18); resetDemo(); } }

export function tickMoveList() {
  if (!M.open) return;
  const up = wasPressed('ArrowUp') || KEYS[M.p][1].some(wasPressed);
  const down = wasPressed('ArrowDown') || KEYS[M.p][3].some(wasPressed);
  if (up) selectRow((M.row + 11) % 12);
  if (down) selectRow((M.row + 1) % 12);
  if (wasPressed('ArrowLeft') || KEYS[M.p][0].some(wasPressed)) changeChar(-1);
  if (wasPressed('ArrowRight') || KEYS[M.p][2].some(wasPressed)) changeChar(1);
  if (wasPressed('Escape') || wasPressed('KeyM') || wasPressed('Enter') || wasPressed('NumpadEnter')) return closeMoveList();
  if (mouse.clicked) {
    if (inRect(592, 10, 628, 40)) return closeMoveList();
    if (inRect(M.ax - 4, 18, M.ax + 26, 48)) changeChar(-1);
    else if (inRect(M.ax + 34, 18, M.ax + 64, 48)) changeChar(1);
    else for (let i = 0; i < 12; i++) if (inRect(...rowRect(i))) selectRow(i);
  }
  tickDemo();
}

export function renderMoveList(g) {
  if (!M.open) return;
  const ch = M.ch, rows = rowsFor(ch), row = rows[M.row];
  g.fillStyle = 'rgba(0,0,0,0.96)'; g.fillRect(0, 0, 640, 480);
  g.strokeStyle = '#a00'; g.strokeRect(8.5, 8.5, 623, 463);
  // header
  drawCicn(g, 5000 + ch, 22, 16);
  text(g, CHARS[ch].name.toUpperCase(), 62, 38, { size: 18 });
  const nameW = (() => { g.font = `bold 18px ${FONT}`; return g.measureText(CHARS[ch].name.toUpperCase()).width; })();
  const ax = Math.max(200, 62 + nameW + 16); M.ax = ax;
  text(g, '◀', ax + 9, 39, { size: 16, align: 'center', color: '#ffcc33' }); text(g, '▶', ax + 49, 39, { size: 16, align: 'center', color: '#ffcc33' });
  text(g, `walk ${CHARS[ch].speed} px/tick`, 62, 54, { size: 10, color: '#c66', bold: false });
  text(g, '✕', 610, 34, { size: 18, align: 'center' });
  // move rows
  for (const [title, y] of SECTIONS) text(g, title, 22, y, { size: 11, color: '#ffcc33' });
  rows.forEach((r, i) => {
    const [l, t, rr, b] = rowRect(i), sel = i === M.row;
    if (sel) { g.fillStyle = '#5a0000'; g.fillRect(l, t, rr - l, b - t); }
    else if (inRect(l, t, rr, b)) { g.fillStyle = '#2a0000'; g.fillRect(l, t, rr - l, b - t); }
    text(g, r.name, 28, rowY(i), { size: 11, color: sel ? '#fff' : '#ff6060', bold: sel });
    chips(g, r.keys, 298, rowY(i));
  });
  // preview + description
  renderDemo(g);
  text(g, row.name.toUpperCase(), BOX.x, BOX.y + BOX.h + 24, { size: 14 });
  text(g, `Damage: ${row.dmg}`, BOX.x + BOX.w, BOX.y + BOX.h + 24, { size: 11, align: 'right', color: '#ffcc33', bold: false });
  wrap(g, row.desc, BOX.x, BOX.y + BOX.h + 44, BOX.w, 16, { size: 11, color: '#f0d0d0', bold: false });
  if (row.mirror) text(g, '◀ ▶ can be entered in either direction', BOX.x, 410, { size: 10, color: '#c88', bold: false });
  // legend with the player's actual keys
  const k = i => keyLabel(KEYS[M.p][i][0]);
  text(g, `P${M.p + 1} keys:  ◀ ${k(0)}   ▶ ${k(2)}   ▲ Jump ${k(1)}   P Punch ${k(3)}   K Kick ${k(4)}   U Uppercut ${k(5)}   S Spin ${k(6)}`, 320, 438, { size: 10, align: 'center', color: '#e88', bold: false });
  text(g, '▲▼ choose move  •  ◀▶ change fighter  •  Esc / M close', 320, 458, { size: 10, align: 'center', color: '#a66', bold: false });
}
