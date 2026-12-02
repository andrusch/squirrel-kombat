// Keyboard state. Tracks held keys and per-tick "pressed" edges (by KeyboardEvent.code).
const held = new Set();
let pressedQueue = [];
let pressedThisTick = new Set();

window.addEventListener('keydown', e => {
  if (e.repeat) { if (isGameKey(e.code)) e.preventDefault(); return; }
  held.add(e.code);
  pressedQueue.push(e.code);
  if (isGameKey(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e => { held.delete(e.code); });
window.addEventListener('blur', () => held.clear());

let gameKeys = new Set();
export function setGameKeys(codes) { gameKeys = new Set(codes); }
function isGameKey(c) { return gameKeys.has(c) || c.startsWith('Arrow') || c === 'Space'; }

export function beginTick() { pressedThisTick = new Set(pressedQueue); pressedQueue = []; }
export function isDown(code) { return held.has(code); }
export function wasPressed(code) { return pressedThisTick.has(code); }
export function anyPressed() { return pressedThisTick.size > 0; }
export function pressedList() { return [...pressedThisTick]; }

export function keyLabel(code) {
  if (!code) return '';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  const m = { ArrowLeft: 'Left Ar.', ArrowRight: 'Right Ar.', ArrowUp: 'Up Ar.', ArrowDown: 'Down Ar.', Space: 'Space', Enter: 'Return', NumpadEnter: 'Enter', Backspace: 'Delete', PageUp: 'Page Up', PageDown: 'Page Down', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', ShiftLeft: 'L Shift', ShiftRight: 'R Shift' };
  return m[code] || code;
}

// ---------- mouse (canvas coords mapped to the 640x480 screen) ----------
export const mouse = { x: -100, y: -100, down: false, clicked: false };
let clickQueued = false;
export function attachMouse(canvas) {
  const pos = e => { const r = canvas.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * 640 / r.width; mouse.y = (e.clientY - r.top) * 480 / r.height; };
  const mv = e => pos(e);
  const dn = e => { pos(e); mouse.down = true; clickQueued = true; canvas.focus(); };
  const up = () => { mouse.down = false; };
  canvas.addEventListener('pointermove', mv);
  canvas.addEventListener('pointerdown', dn);
  window.addEventListener('pointerup', up);
  return () => { canvas.removeEventListener('pointermove', mv); canvas.removeEventListener('pointerdown', dn); window.removeEventListener('pointerup', up); };
}
export function beginMouseTick() { mouse.clicked = clickQueued; clickQueued = false; }
export const inRect = (l, t, r, b) => mouse.x >= l && mouse.x < r && mouse.y >= t && mouse.y < b;
