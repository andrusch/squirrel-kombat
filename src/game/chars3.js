// New fighters that were not in the original game. Their specials remix the original routines.
import { G, R, detect, onSurface } from './engine.js';
import { hooks, doDamage, setHurt, VOLT } from './player.js';
import { alive, isDead, endSpecial, burst4, newSpin3Ball, newPowerBlast } from './chars.js';

// ================= VOLT =================
// action2: 13 orb ring, 14 thunder dash, 15 electric blast, 16 blink
const chargedFrame = me => (me.dir === 0 ? 44 : 48);

function handleVolt(me, opp) {
  const a = me.action2, d0 = me.dir === 0;
  if (a === 13) {
    me.frame = chargedFrame(me);
    if (!G.sprites.some(s => alive(s) && s.picID === 198 && s.owner === me.slot)) endSpecial(me);
  } else if (a === 14) {
    me.frame = d0 ? 60 : 61;
    me.rect.l += d0 ? 30 : -30; me.rect.r += d0 ? 30 : -30;
    if (opp && alive(opp) && detect(opp.rect, me.rect)) {
      doDamage(opp, 7, me.slot);
      opp.vx += d0 ? 10 : -10; opp.vy -= 2; opp.dir = d0 ? 1 : 0;
      if (!isDead(opp)) { setHurt(opp); opp.frame = opp.isDummy ? 0 : d0 ? 23 : 22; }
    }
    if (++me.info[5] >= 8) endSpecial(me);
  } else if (a === 15) {
    me.frame = chargedFrame(me);
    if (++me.info[5] > 15) endSpecial(me);
  } else if (a === 16) {
    me.frame = chargedFrame(me);
    if (++me.info[5] > 7) {
      if (!opp || !alive(opp)) return endSpecial(me);
      burst4(me.rect.l + 16, me.rect.t + 16);
      const o = opp.rect, l = opp.dir === 0 ? o.l - 24 : o.r - 8;   // just behind the opponent
      me.rect = R(l, o.t, l + 32, o.t + 32);
      me.dir = opp.dir; me.frame = me.dir === 0 ? 1 : 6;
      burst4(me.rect.l + 16, me.rect.t + 16);
      me.action2 = onSurface(me.rect, me.slot) ? 2 : 3; me.vx = me.vy = 0;
    }
  }
}

const ready = s => ![13, 14, 15, 16].includes(s.action2);
const begin = (s, action) => { s.action2 = action; s.info[5] = 0; s.vx = s.vy = 0; };

export const SPECIALS3 = {
  [VOLT]: [
    { name: 'Orb Ring', pat: [2, 2, 3, 3], mirror: 1, gate: ready, effect: s => { begin(s, 13); newSpin3Ball(s); } },
    { name: 'Thunder Dash', pat: [0, 0, 2, 4], mirror: 1, gate: ready, effect: s => begin(s, 14) },
    { name: 'Electric Blast', pat: [0, 0, 2, 2, 5], mirror: 1, gate: ready, effect: s => { begin(s, 15); newPowerBlast(s); } },
    { name: 'Blink', pat: [3, 4, 3, 5], gate: ready, effect: s => begin(s, 16) },
  ],
};
export const HANDLERS3 = { [VOLT]: handleVolt };
export function install3() { Object.assign(hooks.specials, SPECIALS3); Object.assign(hooks.handleSpecial, HANDLERS3); }
