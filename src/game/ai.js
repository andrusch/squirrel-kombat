// Computer opponent, ported from HandleAI / SetPercents / InitSpecialMoves / EvalSpecialMove.
import { G, rand, detect, onSurface, countType, WORLD_W } from './engine.js';
import { hooks, doSpecialMove, SUPER, GEORGE, SPEEDY, INVISIBLE, VOLT } from './player.js';

const PERCENTS = [[25, 25, 50, 75], [30, 25, 45, 50], [50, 20, 30, 30]]; // easy, medium, hard
// avail[char][lvl][move]
const AVAIL = [
  [[1, 1, 1, 1], [1, 0, 1, 1], [1, 0, 0, 0]],
  [[0, 1, 1, 1], [1, 0, 0, 0], [1, 1, 0, 0]],
  [[1, 1, 0, 1], [0, 0, 1, 0], [0, 0, 1, 0]],
  [[0, 1, 1, 1], [0, 0, 0, 0], [1, 0, 0, 0]],
  [[1, 0, 1, 1], [0, 1, 0, 1], [1, 1, 0, 1]],
  [[1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  [[1, 1, 1, 1], [1, 0, 0, 0], [0, 0, 0, 0]],
  [[0, 1, 1, 1], [1, 0, 0, 0], [0, 0, 0, 0]],
  [[1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  [[0, 0, 1, 1], [1, 0, 0, 0], [1, 1, 0, 0]],
  [[1, 0, 1, 1], [0, 1, 0, 0], [1, 0, 1, 0]],
  [[1, 0, 1, 1], [0, 1, 0, 0], [0, 1, 0, 0]],
  [[1, 1, 1, 1], [1, 0, 0, 1], [0, 1, 1, 1]],
];

export function handleAI(me, opp) {
  if (!opp || countType(151) > 0) return;      // no AI while the Round banner is up
  const [a, b, , d] = PERCENTS[G.difficulty] || PERCENTS[1];
  const P0 = a, P01 = a + b, PS = d;
  if (me.action1 === 18 || me.action2 === 5) return;
  if (me.action2 === 13 && me.ch === INVISIBLE) return;
  const o = opp.rect, r = me.rect;
  if (me.goal === undefined) me.goal = 0;
  const touching = detect(o, r);
  const atEdge = () => r.r >= WORLD_W || r.l <= 0;
  if (me.invisible && me.action2 !== 13 && rand(1200) > 1185) { me.action2 = 13; me.info[5] = 11; }

  const faceTo = () => { me.dir = o.l + 16 < r.l + 16 ? 1 : 0; };
  const faceAway = () => { me.dir = o.l + 16 < r.l + 16 ? 0 : 1; };
  const xOverlap = () => r.l + 16 > o.l && r.l < o.r;

  if (me.action2 === 19) {
    if (rand(5000) > 4998) { me.action2 = 2; me.goal = 0; }
    if (me.goal === 0) me.goal = [1, 3, 21, 20][rand(4)];
    if (rand(1000) > 990) me.goal = 0;
    if (me.goal === 1 || me.goal === 3) {
      me.action1 = 1; me.goal === 1 ? faceTo() : faceAway();
      if (xOverlap()) me.goal = 0;
      if (touching) { me.goal = 0; me.action2 = 2; }
      if (atEdge()) me.goal = 0;
    } else if (me.goal === 21) { me.action1 = 21; if (r.t <= 0) me.goal = 0; }
    else if (me.goal === 20) { me.action1 = 20; if (r.b >= 768) me.goal = 0; }
    return;
  }

  if (me.goal === 0) {
    if (me.action2 === 2 || me.action2 === 3) {
      const rr = rand(100); let c = rr <= P0 ? 0 : rr <= P01 ? 1 : 2;
      if (G.life[me.slot] < 50 && rand(2)) c = 1;
      if (G.life[me.slot] >= 200 && rand(2)) c = 0;
      if (rand(100) > PS) c = 3;
      if (touching) c = 0;
      if (c === 0) { me.goal = 1; if (touching && rand(100) > 100 - P0) me.goal = 2; }
      else if (c === 1) me.goal = 3;
      else if (c === 2) me.goal = [1, 3, 4][rand(3)];
      else {
        const r2 = rand(100), lvl = r2 <= P0 ? 0 : r2 <= P01 ? 1 : 2;
        const av = AVAIL[me.ch] ? AVAIL[me.ch][lvl] : [0, 0, 0, 0];
        const tried = [0, 0, 0, 0]; let mv = -1;
        for (;;) {
          if (tried.every(x => x)) { mv = -1; break; }
          const m = rand(4); tried[m] = 1;
          if (av[m]) { mv = m; break; }
        }
        if (me.invisible && mv === 0) mv = -1;
        if (mv !== -1) doSpecialMove(me, mv);
        me.goal = 0;
      }
    }
  } else {
    switch (me.goal) {
      case 1:
        me.action1 = 1; faceTo();
        if (xOverlap()) me.goal = 0;
        if (rand(1000) > 990 || touching || atEdge()) me.goal = 0;
        break;
      case 3:
        me.action1 = 1; faceAway();
        if (rand(1000) > 990 || atEdge() || touching) me.goal = 0;
        break;
      case 4:
        if (me.action2 !== 3) me.action2 = 2;
        if (rand(1000) > 980 || touching) me.goal = 0;
        break;
      case 2:
        if (me.action2 === 2) {
          faceTo();
          // The original's case 0 sets action1=4 (no attack) and case 3 is unreachable; here they punch/spin instead.
          const k = rand(4);
          if (k === 0) me.action2 = 4;
          else if (k === 1) me.action2 = 6;
          else if (k === 2) { if (rand(3) < 2) me.action2 = 7; else { me.action2 = 9; me.info[3] = 0; me.info[4] = 0; me.vx = me.vy = 0; } }
          else me.action2 = 8;
        } else if (me.action2 === 3) me.action2 = rand(2) === 0 ? 11 : 12;
        me.goal = 0;
        break;
      default: me.goal = 0;
    }
  }
  if (me.action1 === 1 && rand(1000) > 980 && me.action2 === 2 && onSurface(me.rect, me.slot)) { me.action2 = 3; me.vy = -17; }
  if (me.ch === GEORGE && me.action2 === 13) {
    if (atEdge()) me.dir ^= 1;
    if (rand(1500) > 1490) { me.goal = 0; me.action2 = 2; }
  }
  if (me.ch === SUPER && me.action2 === 14 && touching) { me.goal = 0; me.action1 = 2; me.action2 = 2; }
  if (me.ch === VOLT && me.action2 === 14 && atEdge()) me.dir ^= 1;
  if (me.ch === SPEEDY && [13, 14, 15].includes(me.action2) && atEdge()) me.dir ^= 1;
}

hooks.ai = handleAI;
