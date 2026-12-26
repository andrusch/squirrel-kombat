// Asset loading: sprite atlas (decoded 'cicn' resources), PICT backgrounds, 'snd ' sounds.
export const A = {
  atlas: null,
  frames: {},      // cicn id -> [x,y,w,h] in the atlas, or [x,y,w,h,image] for a new fighter's own sheet
  picts: {},       // pict id -> HTMLImageElement
  sounds: {},      // snd id -> AudioBuffer
  ctx: null,       // AudioContext
};

const PICT_IDS = [128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,154,155,156,157,158,159,600,800,802,803,804,805,807,808,1000,3000,4000,5000,5128,5129,5130,5131,5132,5133,5134,5135,5136,5137,5138,5139,5140,7000,8000,9000,9910,9911,10000,10001,10002,10003,10004,10005,10006,10007,10008,11000,12000,13000,14000,15000];
const FIGHTER_SHEETS = ['volt'];   // public/assets/fighters/<name>.png + .json
const SND_IDS = [128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,150,1000];

function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

export async function loadAll(onProgress) {
  const total = 2 + FIGHTER_SHEETS.length + PICT_IDS.length + SND_IDS.length;
  let done = 0;
  const tick = () => onProgress && onProgress(++done / total);
  A.ctx = new (window.AudioContext || window.webkitAudioContext)();
  const [atlas, frames] = await Promise.all([
    loadImg('/assets/sprites.png').then(x => (tick(), x)),
    fetch('/assets/sprites.json').then(r => r.json()).then(x => (tick(), x)),
  ]);
  A.atlas = atlas; A.frames = frames;
  await Promise.all([
    ...FIGHTER_SHEETS.map(async name => {
      const [img, fr] = await Promise.all([loadImg(`/assets/fighters/${name}.png`), fetch(`/assets/fighters/${name}.json`).then(r => r.json())]);
      for (const id in fr) A.frames[id] = [...fr[id], img];
      tick();
    }),
    ...PICT_IDS.map(id => loadImg(`/assets/pict/${id}.png`).then(img => { A.picts[id] = img; tick(); })),
    ...SND_IDS.map(id => fetch(`/assets/snd/${id}.wav`).then(r => r.arrayBuffer())
      .then(b => A.ctx.decodeAudioData(b)).then(buf => { A.sounds[id] = buf; tick(); })
      .catch(() => tick())),
  ]);
}

// Draw cicn `id` with its top-left at (x,y). flip mirrors horizontally inside its own box.
export function drawCicn(g, id, x, y, alpha = 1) {
  const f = A.frames[id];
  if (!f) return;
  if (alpha !== 1) { g.save(); g.globalAlpha = alpha; }
  g.drawImage(f[4] || A.atlas, f[0], f[1], f[2], f[3], Math.round(x), Math.round(y), f[2], f[3]);
  if (alpha !== 1) g.restore();
}
export function cicnSize(id) { const f = A.frames[id]; return f ? [f[2], f[3]] : [0, 0]; }

export function drawPict(g, id, x = 0, y = 0) {
  const p = A.picts[id];
  if (p) g.drawImage(p, Math.round(x), Math.round(y));
}

// ---------- sound ----------
const prefsSound = { sound: true, music: true };
export function setSoundPrefs(p) { Object.assign(prefsSound, p); if (!prefsSound.music) stopMusic(); }
let musicNode = null;
export function playSound(id, vol = 1) {
  if (!prefsSound.sound || !A.sounds[id] || !A.ctx) return;
  if (A.ctx.state === 'suspended') A.ctx.resume();
  const s = A.ctx.createBufferSource(); s.buffer = A.sounds[id];
  const gn = A.ctx.createGain(); gn.gain.value = vol;
  s.connect(gn).connect(A.ctx.destination); s.start();
}
export function playMusic(id = 1000) {
  if (!prefsSound.music || !A.sounds[id]) return;
  if (musicNode) return;
  if (A.ctx.state === 'suspended') A.ctx.resume();
  const s = A.ctx.createBufferSource(); s.buffer = A.sounds[id]; s.loop = true;
  const gn = A.ctx.createGain(); gn.gain.value = 0.55;
  s.connect(gn).connect(A.ctx.destination); s.start();
  musicNode = s;
}
export function stopMusic() { if (musicNode) { try { musicNode.stop(); } catch (e) {} musicNode = null; } }
