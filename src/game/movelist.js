// Move list overlay for the character-select screen: every fighter's basic moves, combos and
// specials with their key sequences, plus a live preview that runs the real game engine
// (practice mode, Field arena) and loops the selected move against the dummy.
import { G, R, killAll, onSurface } from './engine.js';
import { CHARS, KEYS, roster, hooks, doSpecialMove } from './player.js';
import { createPlayers, stepSprites } from './fight.js';
import { drawCicn, drawPict, playSound as playSnd } from './assets.js';
import { wasPressed, mouse, inRect, keyLabel } from './input.js';
import { BASIC, COMBOS, SPECIAL_DESC } from './moves.js';

const FONT = 'Geneva, Verdana, sans-serif';
const snd = i => playSnd(128 + i);
const TABS = [[404, 18, 490, 40], [490, 18, 576, 40]];   // PLAYER 1 / PLAYER 2 toggle
// Compact key names for the chips on the move rows; the legend spells them out in full.
const CHIP_LABEL = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'LSh', ShiftRight: 'RSh', PageUp: 'PgU', PageDown: 'PgD', Backspace: 'Del', Enter: 'Ret', NumpadEnter: 'Ent' };
const chipLabel = code => CHIP_LABEL[code] || (code.startsWith('Numpad') ? code.slice(6) : keyLabel(code));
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

export function openMoveList(ch, player = 0, closeHint = 'Esc / M close') {
  M.saved = Object.fromEntries(SAVED_KEYS.map(k => [k, G[k]]));
  M.saved.chosen = G.chosen.slice(); M.saved.life = G.life.slice(); M.saved.score = G.score.slice();
  M.open = true; M.ch = ch; M.row = 8; M.p = player; M.closeHint = closeHint;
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
function text(g, s, x, y, { size = 12, color = '#ff2020', align = 'left', bold = true, max } = {}) {
  g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic';
  g.fillStyle = '#000'; g.fillText(s, x + 1, y + 1, max);
  g.fillStyle = color; g.fillText(s, x, y, max);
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
// Draws the keys player M.p presses, right-aligned; returns the left edge of the first chip.
function chips(g, keys, xRight, y) {
  g.font = `bold 10px ${FONT}`;
  const items = keys.map(k => { const label = chipLabel(KEYS[M.p][k][0]); return { k, label, w: Math.max(16, Math.ceil(g.measureText(label).width) + 6) }; });
  const left = xRight - items.reduce((n, it) => n + it.w + 2, 0);
  let x = left;
  for (const { k, label, w } of items) {
    g.fillStyle = '#300'; g.fillRect(x, y - 12, w, 16);
    g.strokeStyle = '#c00'; g.strokeRect(x + 0.5, y - 11.5, w - 1, 15);
    text(g, label, x + w / 2, y, { size: 10, align: 'center', color: k <= 2 ? '#ffcc33' : '#ff5050' });
    x += w + 2;
  }
  return left;
}
const rowY = i => SECTIONS[Math.floor(i / 4)][1] + 20 + (i % 4) * ROW_H;
const rowRect = i => [20, rowY(i) - 15, 302, rowY(i) + 5];

function changeChar(d) {
  const list = roster();
  M.ch = list[(list.indexOf(M.ch) + d + list.length) % list.length]; snd(18); resetDemo();
}
function selectPlayer(p) { if (p !== M.p) { M.p = p; snd(16); } }
function selectRow(r) { if (r !== M.row) { M.row = r; snd(18); resetDemo(); } }

export function tickMoveList() {
  if (!M.open) return;
  // either player's keys work here, whichever player's bindings are being shown
  const pressed = c => KEYS.some(pk => pk[c].some(wasPressed));
  const up = wasPressed('ArrowUp') || pressed(1);
  const down = wasPressed('ArrowDown') || pressed(3);
  if (up) selectRow((M.row + 11) % 12);
  if (down) selectRow((M.row + 1) % 12);
  if (wasPressed('ArrowLeft') || pressed(0)) changeChar(-1);
  if (wasPressed('ArrowRight') || pressed(2)) changeChar(1);
  if (wasPressed('Escape') || wasPressed('KeyM') || wasPressed('Enter') || wasPressed('NumpadEnter')) return closeMoveList();
  if (wasPressed('KeyT')) selectPlayer(1 - M.p);
  if (mouse.clicked) {
    TABS.forEach((r, p) => { if (inRect(...r)) selectPlayer(p); });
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
  TABS.forEach(([l, t, r, b], p) => {
    const on = p === M.p, hov = inRect(l, t, r, b);
    g.fillStyle = on ? '#b00000' : hov ? '#5a0000' : '#200000'; g.fillRect(l, t, r - l, b - t);
    g.strokeStyle = '#ff3030'; g.strokeRect(l + 0.5, t + 0.5, r - l - 1, b - t - 1);
    text(g, `PLAYER ${p + 1}`, (l + r) / 2, t + 15, { size: 11, align: 'center', color: on ? '#fff' : '#ff6060' });
  });
  // move rows
  for (const [title, y] of SECTIONS) text(g, title, 22, y, { size: 11, color: '#ffcc33' });
  rows.forEach((r, i) => {
    const [l, t, rr, b] = rowRect(i), sel = i === M.row;
    if (sel) { g.fillStyle = '#5a0000'; g.fillRect(l, t, rr - l, b - t); }
    else if (inRect(l, t, rr, b)) { g.fillStyle = '#2a0000'; g.fillRect(l, t, rr - l, b - t); }
    const left = chips(g, r.keys, 300, rowY(i));
    text(g, r.name, 28, rowY(i), { size: 11, color: sel ? '#fff' : '#ff6060', bold: sel, max: left - 34 });
  });
  // preview + description
  renderDemo(g);
  text(g, row.name.toUpperCase(), BOX.x, BOX.y + BOX.h + 24, { size: 14 });
  text(g, `Damage: ${row.dmg}`, BOX.x + BOX.w, BOX.y + BOX.h + 24, { size: 11, align: 'right', color: '#ffcc33', bold: false });
  wrap(g, row.desc, BOX.x, BOX.y + BOX.h + 44, BOX.w, 16, { size: 11, color: '#f0d0d0', bold: false });
  // legend: every key bound to each control for the player being shown
  const k = i => KEYS[M.p][i].map(keyLabel).join(' or ');
  if (row.mirror) text(g, 'Left and right can be swapped: either direction works', BOX.x, 404, { size: 10, color: '#c88', bold: false });
  const legend = { size: 10, align: 'center', color: '#e88', bold: false, max: 610 };
  text(g, `Left: ${k(0)}     Right: ${k(2)}     Jump: ${k(1)}`, 320, 424, legend);
  text(g, `Punch: ${k(3)}     Kick: ${k(4)}     Uppercut: ${k(5)}     Spin Kick: ${k(6)}`, 320, 440, legend);
  text(g, `▲▼ choose move  •  ◀▶ change fighter  •  T switch player  •  ${M.closeHint}`, 320, 460, { size: 10, align: 'center', color: '#a66', bold: false });
}
