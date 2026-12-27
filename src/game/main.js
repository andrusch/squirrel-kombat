// Entry point: loads assets, then runs the screens at the original's fixed 30 Hz
// (sRun waits 2 Mac ticks per frame). Rendering happens on every animation frame.
import { loadAll } from './assets.js';
import { beginTick, attachMouse, beginMouseTick, setGameKeys } from './input.js';
import { G } from './engine.js';
import { go, tick, render, Boot, initPrefs, debugFight, debugWin } from './screens.js';
import { doSpecialMove } from './player.js';
import { KEYS } from './player.js';
import { fightState } from './fight.js';

const TICK_MS = 1000 / 30;

export async function start(canvas, onProgress) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  canvas.style.cursor = 'none';
  const detach = attachMouse(canvas);
  await loadAll(onProgress);
  onProgress(1);
  initPrefs();
  setGameKeys(KEYS.flat(2));
  canvas.focus();
  if (process.env.NODE_ENV !== 'production') { window.__G = G; window.__sk = { debugFight, debugWin, doSpecialMove, tick, fightState }; }
  go(Boot);

  let raf = 0, last = performance.now(), acc = 0;
  const frame = now => {
    acc += Math.min(250, now - last); last = now;
    while (acc >= TICK_MS) {
      acc -= TICK_MS;
      beginTick(); beginMouseTick();
      setGameKeys(KEYS.flat(2));
      tick();
    }
    render(g);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); detach(); };
}
