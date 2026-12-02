# Squirrel Kombat — character spec part 2
Kathy, George (OldSquirrel), Philbert (Phil), Super Squirrel, Corpse, Military Muskrat

Sources: DoSpecialMove @0x36158, CheckMoves1 @0x62f0 (player‑1 keyboard copy of the same logic), HandleKathy @0x10a10, HandleOldSquirrel @0x10ccc, HandlePhil @0x110d8, HandleSuper @0x11704, HandleCorpse @0x11bb0, HandleMuskrat @0x11d24, sDefSprites @0x29028 (sprite templates), every New*/Handle* listed below, sKeepSpriteOnScreen, DoDamage, sMakeSparks, HandlePlayer2 (stasis branch), HandleAI (char-specific AI bits), sCheckKeyDown (key interaction with specials).
"Tick" means one call of a sprite's handler, i.e. one game frame.

---------------------------------------------------------------------------------------------------
## 0. Shared facts you need (derived while analysing; other specs may cover them in more depth)

### 0.1 Sprite struct fields used here (100 bytes, array at data 0x3a54, 200 slots)
| off | name used below | meaning |
|---|---|---|
| +2 | nFrames | number of frames (from template) |
| +4 | frame | current frame; drawn cicn = picID + frame |
| +6 | inUse | 0 = dead slot (sKillSprite sets 0) |
| +10..+16 | rect top,left,bottom,right | position = collision rect. NOTE: spawn rect may differ from cicn size |
| +30 | picID | base cicn id; also the "type" used by sGetNumSpritesType(pic) |
| +32 | proc | per-tick handler |
| +36 | vy ("pathV") | +down |
| +38 | vx ("pathH") | +right |
| +40+2i | info[i] | info0=+40 … info10=+60 |
| +42 | info1 | for players & projectiles: TARGET/opponent sprite index (GetOpp(info1,…) returns it in 1‑vs‑1) |
| +44 | info2 | projectiles: OWNER sprite index |
| +46 | info3 | projectiles: group / owner / target (see each) |
| +48,+50,+54 | info4, info5, info7 | timers/counters (see each) |
| +60 | info10 | the sprite's OWN slot index (set by sNewSpriteFromCICN) |
| +62 | action1 | 1 = direction key latched, 2 = none, 18 = STASIS/frozen, 20/21 = Super fly down/up |
| +64 | action2 | 2 stand, 3 airborne, 5 knocked/hurt‑flying, 13–16,19 specials, 17 dead |
| +66 | speed | template speed (r9 of sInitSprite) |
| +70 | doDraw | 1 draw, 0 hidden |
| +80 | dir | 0 = facing/moving RIGHT (+x), 1 = LEFT (−x) |
| +86/+88 | animCounter / animDelay | standard: `if(++cnt > delay){frame++;cnt=0}` → frame advances every delay+1 ticks |
| +94 | charIndex | 6 Kathy, 7 George, 8 Phil, 9 Super, 10 Corpse, 11 Muskrat |

`sSetSpriteAction2(s,5)` side effect: if s.action1==18 it sets action1=2 (a knock breaks stasis).

### 0.2 Helpers
- `sRand(n)` = (Random() & 0x7fff) % n → 0..n‑1. `sRand1(n)` = 1..n.
- `DoDamage(victim, amount, attacker)` @0x2cc38: plays sound `3+sRand(5)` (snd 131..135); life[victim]‑=amount (skipped in play mode 1); life≤0 → action2=17 (dead), info9=0; life capped at 200 (so NEGATIVE amount = heal); score to attacker if amount>0 (×2 if victim action2==5).
- Sound index i → 'snd ' resource 128+i (sInitSound). Kathy scream = sPlaySound(11) → snd 139; explosion = 17 → snd 145.
- `sDetectCollision(rA, rB, ah, av, bh, bv)` = SectRect(InsetRect(rA,ah,av), InsetRect(rB,bh,bv)). Below written as `hit(A inset a,b ; B inset c,d)`.
- `sOnScreen(s,1)` = rect intersects world rect. World = 1024×768 (many handlers hard‑code 1024/768).
- `sKeepSpriteOnScreen`: clamps right≤worldRight, left≥worldLeft, bottom≤worldBottom (NOT the top).
- `sMakeSparks(x, y, dir, count, life?, speed, color, flag, w, h)` (last two on stack): dir 0=+x,1=−x,2=+y,3=−y; each spark pos ±2 jitter, speed ±2, perpendicular ±3. Only arguments are given below (`sparks(x,y,dir,count,a,speed,color)`), spark system itself is elsewhere.
- Projectile templates are GLOBAL mutable structs: New* functions write fields (info1, dir, vx…) into the template then copy it. Fields not written keep template defaults (or stale values).
- Standard projectile spawn arguments from DoSpecialMove: `rect = owner rect`, `info1 = owner.info1 (opponent idx)`, `owner = owner slot`, `dir = owner.dir`.

### 0.3 Common sub-routines (pseudo-JS), referenced by name below
```js
// "steer": random homing used by ChaserHeart, Teeth, Bat, Tracker, Bubble(state2), Super Chase
function steer(s, t /*target rect*/, lo, hi /*clamp*/){
  if (sRand(2)) { if (t.right > s.right) s.vx += sRand1(2); if (t.right < s.right) s.vx -= sRand1(2); }
  if (sRand(2)) { if (t.bottom > s.bottom) s.vy += sRand1(2); if (t.top < s.top) s.vy -= sRand1(2); }
  // clamp: written per projectile below; most use speed S: vx∈[-S,S]; vy: if(vy>S+1)vy=S; if(vy<-S+1)vy=-S
}
// "knockStd(dmgH,dmgV)": victim reaction used by Cane, Pie, Teeth, Rock, PhoneBooth (H=6,R=13,V=6),
// Bat (H=3,R=7,V=3)
function knockStd(v, dmg, owner, H, R, V){
  DoDamage(v, dmg, owner);
  v.vx = v.vx - sRand(R) - H;  v.vy -= V;   // ALWAYS pushes LEFT (bug/feature: ignores direction)
  v.dir = 1;
  if (v.action2 != 17 && v.picID != 500 /*practice dummy*/) { v.frame = 34; setAction2(v,5); }
  v.info2 = 0;
}
// "stasis(v, ticks)": freeze used by Tri-Heart, Fart, Dark Beam
function stasis(v, ticks){ v.info4 = v.frame; v.info2 = 0; v.info7 = ticks; v.action1 = 18; v.action2 = 2; }
```
Stasis behaviour (HandlePlayer2 @0x143f8, generic): while action1==18 the player gets no key input (sCheckKeyDown/CheckMoves skip), frame is forced to info4 (frozen pose), physics still apply (vx,vy, gravity +1, ground bounce vy*=‑0.5, wall vx*=‑0.75), `info7--`; when info7≤0 or action2==5 → action1=2 (released).

### 0.4 Generic per-character wrapper (identical prologue in all six HandleX)
```js
function HandleX(me){
  opp = GetOpp(me.info1, me.rect, me.slot);
  if (me.action2 == 17) { HandleDeadPlayer(me); keepOnScreen(me); return; }
  if (/* AI-controlled slot, see other spec */) HandleAI(me);
  HandlePlayer(me);          // generic movement/attacks (actions 0..12)
  /* character specific block — sections below */
  HandlePlayer2(me);         // knock/stasis physics, blood
  keepOnScreen(me);
}
```
No per-character passive differences exist besides the special-action blocks below (prologue is byte-identical across the six).

### 0.5 Player templates (sDefSprites) — frame k is cicn base+k
| char | idx | base picID | nFrames | animDelay | speed(+66) | special-only frames |
|---|---|---|---|---|---|---|
| Kathy | 6 | 595 | 62 | 2 | 5 | 60,61 |
| George | 7 | 667 | 70 | 2 | 4 | 60–69 |
| Philbert | 8 | 757 | 74 | 2 | 3 | 60–73 |
| Super | 9 | 847 | 64 | 2 | 5 | 60–63 (58/59 = generic) |
| Corpse | 10 | 915 | 60 | 2 | 5 | none |
| Muskrat | 11 | 1008 | 60 | 2 | 5 | none |
(Brief said Kathy 594; the template base is 595 — 594 belongs to Mech's 593/594 effect.) Frames 22/23 = hurt pose (dir 0/1), 34/35 = knocked-down/flying-hurt pose (verified on 617/618, 629/630).

### 0.6 Key patterns (CheckMoves1, `CheckPattern1(k1..k5,len)`)
Key codes: 0 = Left, 1 = Jump(^), 2 = Right, 3 = Punch(p), 4 = Kick(k), 5 = Uppercut(u), 6 = Spin kick(s). Every pattern is checked twice: as written and with L/R swapped (so "<" / ">" just mean "one direction"/"the other", independent of facing). Specials are refused while action2==5 (and where noted, while airborne action2==3).

| char | special 0 | special 1 | special 2 | special 3 |
|---|---|---|---|---|
| Kathy | Sonic Scream `L k k R` | Tri‑Heart `R R p R k` | Heart Bomb `R R u p k` | Flower `R R s k` (docs say >>s>) |
| George | Drive By `L R p k u` | Fart `s u p k R` | Cane `L R k p` | Teeth `R R p R L` |
| Phil | Pie `L L R u` | Earthquake `p p R R u` | Stomach `p k R R` | Chew `p R R L p` |
| Super | Fly `p L R k ^` | Chase `R p p p u` | Eye Beam `L L L k` | Phone Booth `L k R k u` |
| Corpse | Life Drain `L L R R p` | Body Explode `u L R p ^` | Dark Beam `L L R k` | Bats `L p s R k` |
| Muskrat | Prox Mine `p L k R` | Grenades `R R u s` | Air Strike `L L p k R` | Chaser Missile `s L L ^ R` |

### 0.7 DoSpecialMove(me, char, n) summary (@0x36158; CheckMoves1 does the same for slot 0)
Every branch first returns if `me.action2 == 5`.
| char/n | player state change | spawn |
|---|---|---|
| 6/0 | if action2≠3: action2=13, info5=0 | — |
| 6/1 | — | NewTriHeart(rect, info1, me, dir) |
| 6/2 | — | NewHeartBomb(rect, info1, me) |
| 6/3 | — | NewFlower(rect, info1, me, dir) |
| 7/0 | if action2≠3: action2=13 (info5 NOT reset) | — |
| 7/1 | if action2≠3: info5=10, action2=14 (fart spawned even when airborne) | NewFart(rect, info1, me, dir) |
| 7/2 | — | NewCane(rect, info1, me, dir) |
| 7/3 | — | NewTeeth(rect, info1, me) |
| 8/0 | — | NewPie(rect, info1, me, dir) |
| 8/1 | only if OnSurface(me): action2=14, info5=0 | (rocks later) |
| 8/2 | action2=15, info5=0 | (stomach later) |
| 8/3 | action2=16, info5=0, info7=0 | — |
| 9/0 | action2=19 | — |
| 9/1 | action2=14, info7=0 | — |
| 9/2 | action2=15, info5=0 | NewEyeBlast(rect, info1, me, dir) |
| 9/3 | action2=16 | (booth later) |
| 10/0 | — | NewBubble(rect, info1, me, dir) |
| 10/1 | action2=14 (after spawning) | NewBodyParts(rect, me) |
| 10/2 | — | NewDarkBeam(rect, info1, me, dir) |
| 10/3 | — | NewBats(info1, me) |
| 11/0 | — | NewProxMine(rect, info1, me) |
| 11/1 | — | NewGrenades(rect, info1, me, dir) |
| 11/2 | action2=15 | (bombs later) |
| 11/3 | — | NewTracker(rect, info1, me) |

Key interaction while a special runs (sCheckKeyDown @0x5260): attack/jump keys only start normal moves when action2==2, so actions 13–16 cannot be cancelled by the player, EXCEPT Super (char 9): during action2==14 (Chase) the keys Jump/p/k/u/s set action2=2; during 19 (Fly) Jump→action1=21 (up), Punch→action1=20 (down), Kick/u/s→action2=2 (land). Direction keys always set dir / action1=1 (so George's car and Super's flight can be steered).

---------------------------------------------------------------------------------------------------
## 1. KATHY (char 6, base 595)

### 1.1 Sonic Scream — action2 13 (HandleKathy @0x10aec)
Each tick while action2==13:
```js
me.frame = me.dir==0 ? 60 : 61;            // cicn 655/656 (scream with green aura)
if (me.info5 == 0) sPlaySound(11);          // snd 139, first tick only
if (abs(opp.left + 32 - me.left) < 320 && abs(opp.top + 32 - me.top) < 280) {
  if (me.dir == 0) { opp.vx += 2; opp.vy -= 2; if (opp.action2 != 17) opp.frame = 22; }
  else             { opp.vx -= 2; opp.vy -= 2; if (opp.action2 != 17) opp.frame = 23; }
  setAction2(opp, 5);                        // pushed every tick (no damage!)
} else me.action2 = 2;                       // scream ends when opponent out of range
me.info5++;
```
No damage. Velocity accumulates 2/tick so the opponent is blown away and the scream ends when the range test fails. Uncancellable by keys. (Asymmetric "+32" is literal.)

### 1.2 Tri‑Heart Stasis — NewTriHeart @0x26158
Spawns 4 sprites; player state unchanged.
- rect = owner rect inset 8 → 16×16 centred.
- **Center** (template data 0xca80 = r2+19072): pic 657 (blank/white = invisible), 1 frame, 16×16, speed 7, info1=opp, info2=owner, dir=owner dir, proc HandleTriCenter.
- **3 chaser hearts** (template 0xcae4 = r2+19172): pic 658..661 (4 frames, spinning heart), 16×16, speed 8, delay 2, info1, info2=owner, info3=center slot, proc HandleChaserHeart. Before the 3 hearts the rect is offset once by (sRand1(2), sRand1(2)); all 3 hearts share that rect. Center.info4/5/6 = the three heart slots.

HandleTriCenter @0x18aac per tick:
```js
c.left += c.dir==0 ? 7 : -7;   // horizontal only, no gravity
if (hit(c inset 0,0 ; opp inset 0,0)) {
  // 8 bursts at (c.left+16, c.top+16): for d of [0,1,3,2]: sparks(d,count 3,6,speed 5,color 205) and (… color 137)
  let v = opp; if (opp.action1 == 18) v = c.info3;   // QUIRK: center.info3 never set (template 0) → slot 0
  stasis(v, 120); DoDamage(v, 3, c.info2);
  heart[i].info3 = v for i in info4..info6;           // hearts now orbit the victim
  kill(c);
}
if (!onScreen(c)) { kill(c); kill(info4); kill(info5); kill(info6); }
```
HandleChaserHeart @0x18ee4 per tick: move by (vx,vy); anim frames 0..3 every 3 ticks; t = sprite info3 (center, later victim); `steer(h, t.rect)`; clamp vx to [‑8,8]; vy: if vy>9 → 8, if vy<‑7 → ‑8. Kill itself when `t.action1 != 18 && t.picID != 657` (i.e. when the center died without hitting, or when the victim's stasis ends). Hearts do no damage (decoration that swarms the frozen victim).
Effect summary: 3 dmg + 120‑tick stasis.

### 1.3 Heart Bomb — NewHeartBomb @0x28098 / HandleHeartBomb @0x1914c
- Bomb: template 0xcb48: pic 662 (big heart), 1 frame, 32×32, rect = owner rect (doesn't move, no gravity, no collision), info9 (+58) = 80 fuse, info1=opp, info2=owner.
- Each tick `info9--`; at ≤0: kill and `NewLilHearts(rect, info1, info2)`.
- NewLilHearts @0x28248: rect inset 8 (16×16), 15 hearts from template 0xcae4 (pic 658, 4 frames, 16×16, delay 2), each `vx = sRand(13)-6` (‑6..6), `vy = sRand(6)-20` (‑20..‑15). proc HandleLilHeart.
- HandleLilHeart @0x191d4: move, `vy += 1` (gravity), anim 0..3 every 3 ticks; `hit(h inset 2,2 ; opp inset 2,2)` → kill + DoDamage(opp, 10, owner) (no knockback); kill when off world.

### 1.4 Flower Power — NewFlower @0x2599c / HandleFlower @0x19340
- Template 0xcbac: pic 663..666 (4 frames spinning daisy), 32×32, speed 16, delay 2; rect = owner rect; info1, info2=owner, dir.
- Per tick: anim 0..3 every 3 ticks; `left += dir==0 ? 16 : -16` (straight, no gravity).
- `hit(f inset 2,2 ; opp inset 2,2)`: 8 spark bursts at (left+16,top+16) dirs 0,1,3,2 × colors 30 and 69 (count 3, a 6, speed 5); DoDamage(opp, 20); if opp not dead → action2=5; opp.frame = 23 (both directions — literal); opp.info2=0; opp.vx=0, opp.vy=‑20 (launched straight up); kill flower.
- Kill when off world.

---------------------------------------------------------------------------------------------------
## 2. GEORGE (OldSquirrel, char 7, base 667)

### 2.1 Drive By — action2 13 (HandleOldSquirrel @0x10da8)
Per tick:
```js
me.left += me.dir==0 ? 12 : -12;                         // car speed 12 px/tick
anim: frames 60..63 (dir0, cicn 727-730) or 64..67 (dir1, 731-734), advance every 3 ticks
if (hit(me inset 0,4 ; opp inset 0,2)) {                 // checked EVERY tick of overlap
  DoDamage(opp, 12, me);
  if (opp.action2 != 17) setAction2(opp, 5);
  if (me.dir==0){ opp.vx += 15; opp.vy -= 5; opp.dir = 1; opp.frame = 34; }
  else          { opp.vx -= 15; opp.vy -= 5; opp.dir = 0; opp.frame = 35; }
  opp.info2 = 0;
}
move by (vx,vy); vy += 1; keepOnScreen(me); if (OnSurface(me)) { vx = 0; vy = 0; }
```
No time limit and no key cancels it: a human George stays in the car (steerable with Left/Right, which flip `dir`) until he is knocked (action2 5) or the round ends. AI George (HandleAI @0x35a28): flips dir when right≥1024 or left≤0, and each tick ends the drive with probability 9/1500 (`sRand(1500) > 1490` → action2=2).

### 2.2 Paralyzing Fart — NewFart @0x25ca8 / HandleFart @0x1975c, NewFrozenFart @0x26c1c / HandleFrozenFart @0x199c8
- Player: if not airborne, action2=14 with info5=10: each tick frame = 68 (dir0, cicn 735) / 69 (dir1, 736) (bent-over pose), `info5--`, at ≤0 → action2=2 ⇒ 10‑tick pose.
- Fart cloud: template 0xcc74: pic 737..744 (8 frames), 32×32, speed 8, delay 5; rect = owner rect offset +32 (dir0) / ‑32 (dir1); info1, info2=owner, dir.
- Per tick: frames 0..3 (dir0) or 4..7 (dir1), advance every 6 ticks; `left += ±8`; no gravity.
- `hit(f inset 2,6 ; opp inset 2,2)`:
  ```js
  let v = opp; if (opp.action1 == 18) v = f.info2;   // opponent already frozen → freezes GEORGE himself
  stasis(v, 120); DoDamage(v, 10, f.info2); v.info2 = 0;
  NewFrozenFart(v); kill(f);
  ```
- Kill when off world.
- Frozen fart overlay: same template (pic 737), info1 = victim; each tick copies the victim's rect, anims frames 0..3 every 6 ticks, dies when victim.action1 ≠ 18.
Effect: 10 dmg + 120‑tick paralysis.

### 2.3 Cane Throw — NewCane @0x25a78 / HandleCane @0x19a9c
- Template 0xccd8: pic 745..752 (8 rotation frames), 32×32, speed 10, delay 2; rect = owner rect; `vx = ±10` (by dir), `vy = -8 - sRand(8)` (‑8..‑15); info1, info2=owner, dir.
- Per tick: move; `vy += 1`; frames 0..3 (dir0) / 4..7 (dir1) every 3 ticks.
- `hit(inset 2,2 ; 2,2) && info7==0` → `knockStd(opp, 25, owner, 6,13,6)`; info7=1 (one hit; cane keeps flying).
- Kill when off world.

### 2.4 False Teeth — NewTeeth @0x26b18 / HandleTeeth @0x19d0c
- Only one per owner: returns if any sprite with pic 753 and info3==owner exists.
- Template 0xcd3c: pic 753..756 (4 frames, chattering teeth), 16×16, speed 9, delay 3, info4 = 240 (lifetime); rect = owner rect inset 8; info1, info2=info3=owner; start velocity 0.
- Per tick:
  ```js
  if (--t.info4 <= 0) { burst at rect centre: dirs 3,2,0,1 sparks(count 10, a 20, speed 7, color 30); kill(t); } // rest of tick still runs
  move; t.dir = t.vx > 0 ? 0 : 1;  frames 0..1 (dir0) / 2..3 (dir1) every 4 ticks
  steer(t, opp.rect); clamp vx∈[-9,9]; vy: >10→9, <-8→-9;  keepOnScreen(t)
  if (hit(2,2 ; 2,2)) { kill(t); knockStd(opp, 25, owner, 6,13,6); }
  ```
  Homing, 240‑tick life, 25 dmg.

---------------------------------------------------------------------------------------------------
## 3. PHILBERT (char 8, base 757)

### 3.1 Pie — NewPie @0x25b90
Identical behaviour to the Cane (uses proc HandleCane): template 0xce04: pic 831..838 (8 frames, spinning pie), 32×32, speed 13, delay 2; `vx = ±13`, `vy = -8 - sRand(8)`; gravity; frames 0..3 / 4..7; single hit `knockStd(opp, 25, …)`; killed off world.

### 3.2 Earthquake — action2 14 (HandlePhil @0x111b8)
Requires OnSurface at start. Per tick: `info5++`;
- info5 < 10: frame 60 (dir0, cicn 817) / 62 (dir1, 819) (wind-up).
- info5 reaches 10: frame 61/63 (stomp); `sDoQuake(cam1, 60 ticks, sRand(11)-5, sRand(11)-5)` and same for cam2 (screen shake, 60 ticks, offsets ‑5..5); action2=2; `NewRocks(opp.rect, me.info1, me)`.
So 9 ticks wind‑up + 1 trigger tick.

NewRocks @0x275ec: start rect = opponent's rect with top=0, bottom=32 (top of the world), then offset −96 in x. For i in 0..4: offset rect by (sRand(32)‑16, sRand(65)‑32) (cumulative!), spawn rock, then offset +48 in x. Rock: template 0xce68: pic 843..846 (4 frames), 32×32, speed 13, delay 2, `vy = sRand(10)` (0..9), vx 0; info1, info2=owner.
HandleRock @0x1a28c: move; `vy = min(vy+1, 16)`; frames 0..3 every 3 ticks; `hit(2,2 ; 2,2) && info7==0` → `knockStd(opp, 15, owner, 6,13,6)`, info7=1; kill when bottom > 768.

### 3.3 Stomach — action2 15 (HandlePhil @0x112b4) / NewStomach @0x20890 / HandleStomach @0x1a6b4
Player per tick: `info5++`; info5<10 → frame 70/71 (cicn 827/828, wind‑up); else frame 72/73 (829/830, belly out); at info5==11 → NewStomach(me.rect, info1, me, dir); info5≥13 → action2=2. (≈13 ticks.)
Stomach sprite: template 0xcecc: pic 839..842, 18×16, delay 2. Rect from owner rect: top += 16; dir0: right = left+18 then +32 in x → x∈[L+32, L+50]; dir1: left = L+14 then −32 → x∈[L−18, L]. Static.
Per tick: frames 0..1 (dir0) / 2..3 (dir1) every 3 ticks; `info5++`, killed when info5==3 (lives 3 ticks; collision still tested that tick); `hit(0,0 ; 0,0) && info7==0` → DoDamage(opp, 30); dir0: `opp.vx += 8+sRand(6)`, opp.dir=1; dir1: `opp.vx -= 8+sRand(6)`, opp.dir=0; `opp.vy -= 6`; if not dead/dummy: frame 34, action2 5; opp.info2=0. (info7 never set to 1 here, harmless.) Kill if bottom>768.

### 3.4 Chew 'em up and Spit 'em out — action2 16 (HandlePhil @0x1135c)
State in info5 (0,1,2), timer info7.
```js
if (me.info5 == 0) {                 // grab / pull
  setAction2(opp,5); opp.action1 = 18; opp.vx = opp.vy = 0;
  me.frame = dir==0 ? 64 : 65;       // mouth open (821/822)
  me.info7++;
  if (opp.left + 16 < me.left + 16) moveSprite(opp, +9, +2); else moveSprite(opp, -9, +2);
  if (me.info7 > 15) me.action2 = 2;            // failed: 16 ticks max
  if (hit(opp inset 2,2 ; me inset 2,2)) { me.info5 = 1; me.info7 = 0; }
} else if (me.info5 == 1) {          // chewing
  me.animDelay = 4; opp.rect = me.rect; opp.doDraw = 0;
  frames 66..67 (dir0, 823/824) / 68..69 (dir1, 825/826), advance every 5 ticks
  me.info7++; setAction2(opp,2); opp.action1 = 18; opp.info7 = 1;
  if (me.info7 > 30) {               // spit
    me.info5 = 2; me.info7 = 0; DoDamage(opp, 30, me);
    let vx = me.dir==0 ? 16 : -16;  opp.dir = me.dir==0 ? 1 : 0;
    setAction2(opp,5); opp.action1 = 2; opp.vx = vx; opp.vy = -10;
    opp.rect = me.rect; moveSprite(opp, vx, 0); opp.doDraw = 1;
  }
} else {                             // info5==2 recovery
  me.frame = dir==0 ? 64 : 65; if (++me.info7 > 20) me.action2 = 2;
}
```
(The opponent is pulled 9 px/tick horizontally and 2 px down from any distance — a tractor beam; animDelay stays 4 afterwards until generic code resets it.)

---------------------------------------------------------------------------------------------------
## 4. SUPER SQUIRREL (char 9, base 847)

### 4.1 Fly — action2 19 (HandleSuper @0x117dc)
Per tick: frame 62 (dir0, cicn 909) / 63 (dir1, 910). No gravity (generic code only applies gravity in action2 3/5).
- action1==1 (direction key held): move `2*speed` = 10 px/tick in dir (OffsetRect applied twice).
- action1==21 (Jump held): up 10 px/tick. action1==20 (Punch held): down 10 px/tick. action1==2: hover.
- action1 latches for ≤2 ticks (HandlePlayer2: info0 counter resets action1 to 2) so movement happens only while the key is held/repeated.
- Ends: Kick/u/s key → action2=2 (falls); being hit (action2=5). keepOnScreen does not clamp the top. AI: ends with prob 1/5000 per tick.

### 4.2 Chase — action2 14 (HandleSuper @0x118fc)
Per tick:
```js
move by (vx,vy) (no gravity); me.dir = vx > 0 ? 0 : 1; me.frame = 62/63;
steer(me, opp.rect); clamp vx and vy to [-7,7];
if (++me.info7 > 1) { NewSuperGhost(me.rect, me.dir); me.info7 = 0; }   // afterimage every 2 ticks
```
No damage of its own (it just homes onto the opponent; attack normally afterwards). Ends when a human presses Jump/p/k/u/s (→ action2 2) or on knock; AI ends it on contact (action1=2, action2=2). Starting velocity = whatever vx/vy currently are.
SuperGhost: template 0xd05c: pic 913/914 (translucent Super), 32×32, info0 = 15; frame = dir (0/1); `info0--`, killed at ≤0 (15‑tick afterimage, no collision).

### 4.3 Laser Eye Beam — action2 15 + NewEyeBlast @0x25018 / HandleEyeBlast @0x15bf4
Player: frame 60 (dir0, cicn 907) / 61 (908); stays in action 15 while any sprite with pic 911 and info3 == me exists, then action2=2.
Beam = chain of static 32×12 segments growing 32 px per tick.
- NewEyeBlast: template 0xcf94: pic 911 (red beam), 1 frame, 32×12; info1=opp, info2=info3=owner, dir = owner.dir, info7 (+54) = 1 (damage armed), state (+64) = 0. Rect = owner rect shifted ±32 (dir), bottom = top+12 (eye height).
- NewEyeBlast2(rect,info1,info2,info3,dir,info7): same template, rect = previous segment shifted ±32, inherits info7; state 0.
- HandleEyeBlast per segment:
```js
if (s.right > 1056 || s.left < -32) { kill all sprites with pic 911 && info3 == s.info3; return; }
if (s.state == 0) { tryHit(25, inset s 0,0 / opp 2,2); s.state = 1; }
else if (s.state == 1) { NewEyeBlast2(...); tryHit(30, s 0,0 / opp 0,0); s.state = 2; }
else tryHit(30, s 0,0 / opp 2,2);
function tryHit(dmg){ if (hit && s.info7) {
  DoDamage(opp, dmg, s.info2);
  all segments with same info3: info7 = 0;            // one hit per beam
  if (opp.action2 != 17) setAction2(opp,5);
  if (s.dir==0){ opp.vx += 1; opp.vy -= 1; opp.dir = 1; frame 23 } else { opp.vx -= 1; opp.vy -= 1; opp.dir = 0; frame 22 } // frame only if not dead/dummy
}}
```
Note the spawning segment checks collision in the tick it is created (state 0, 25 dmg) and its successor checks next tick; the hit that lands first decides 25 vs 30 damage. Beam (and the Super's pose) lasts until the head passes x>1056 or x<‑32.

### 4.4 Phone Booth — action2 16 (HandleSuper @0x11b24) / NewPhoneBooth @0x2789c / HandlePhoneBooth @0x1a4c8
Player: on the first tick of action 16: `NewPhoneBooth(opp.rect, me.info1, me)`, action2=2 (instant).
Booth: template 0xcff8: pic 912 (40×64 phone booth). Rect = opponent's left/right (32 wide) with top=0, bottom=64 (drops from top of world over the opponent); `vy = sRand(10)`, vx 0.
Per tick: move; `vy = min(vy+1, 32)`; `hit(2,2 ; 2,2) && info7==0` → `knockStd(opp, 15, owner, 6,13,6)`, info7=1; kill when bottom > 768.

---------------------------------------------------------------------------------------------------
## 5. CORPSE (char 10, base 915)

### 5.1 Life Drain — NewBubble @0x2816c / HandleBubble @0x1aa08
Template 0xd124: pic 975..980 (6 frames: empty bubble → filled with red), 32×32, speed 11, delay 3, state (+62) = 0. Rect = owner rect; info1, info2=owner, dir. Frame starts 0.
```js
state 0: left += dir==0 ? 11 : -11;
         if (hit(b inset 5,5 ; opp inset 2,2)) { DoDamage(opp, 15, owner); setAction2(opp,5);
             state = 1; b.info4 = b.left - opp.left; b.info5 = b.top - opp.top; b.info6 = opp; }
         if (!onScreen) kill;
state 1: frame++ every 4 ticks; if frame >= 5 → state 2;  rect = victim.topLeft + (info4,info5), 32×32   (sucking blood, ~20 ticks)
state 2: frame = 5; move by (vx,vy); steer toward OWNER (info2) rect; clamp vx,vy to [-8,8];
         if (hit(b 5,5 ; owner 2,2)) { DoDamage(owner, -15, owner) /* heal +15, cap 200 */; state = 3;
             info4/info5 = offset to owner; info6 = owner; }
state 3: frame-- every 4 ticks; if frame <= 0 → state 4; rect follows owner (emptying)
state 4: top -= 25 per tick; kill when off world
```
Effect: 15 damage to opponent, +15 life to Corpse when the bubble returns.

### 5.2 Body Explode — action2 14 + NewBodyParts @0x20440 (escape/teleport)
NewBodyParts(rect, owner):
- Head: template 0xd188: pic 981..984 (4 frames), 22×22, delay 2; rect = owner rect inset 5; info1 = OWNER (Corpse) slot; vx 0, vy −25; proc HandleHead.
- 4 limbs: rect inset a further 6 (10×10): 2× template 0xd1ec (pic 985..988, arms) and 2× template 0xd250 (pic 989..992, legs/feet), each `vx = sRand(11)-5`, `vy = -12 - sRand(12)` (‑12..‑23); proc HandleBodyPart.
HandleBodyPart @0x1af08: move, `vy += 1`, frames 0..3 every 3 ticks; blood trail each tick: if blood pref 0 → sparks(left+16, top, dir 3, count 2, 6, speed 3, color 205, flag 1); pref 2 → color 69; pref 1 (off) none; kill off world. No damage.
HandleHead @0x1b08c: same physics/anim/blood; then each tick forces the Corpse's rect to (top 1000, bottom 1032, head's left/right) — Corpse hidden below the world; when head.top > 1500 → `NewFake(owner)`, kill head (≈75 ticks after launch).
HandleCorpse action 14 @0x11c88 (every tick): info7 = 10, action1 = 18 (frozen → no input), rect top=900 bottom=932, vx=vy=0. (Generic HandlePlayer2/keepOnScreen run afterwards, but the head/fake sprites — which have higher slot numbers — move him back below the world each tick; for a JS port simply treat Corpse as invisible/untouchable while action2==14.)
NewFake @0x207a4: template 0xd2b4: pic 1006/1007 (Corpse rising, per dir), 32×32; rect x = sRand(992), y 768..800 (just under the floor); info1 = owner.
HandleFake @0x1b23c per tick: dir = owner.dir, frame = dir; rect.top/bottom −= 1 (rises 1 px/tick); owner rect = (1000..1032, fake's x); when fake.bottom ≤ 768 (32 ticks): owner.rect = fake.rect, owner.action2 = 2, owner.action1 = 2, kill fake → Corpse reappears at a random x on the floor.
No damage at all; it's an evasive teleport (~75 + 32 ticks).

### 5.3 Dark Beam — NewDarkBeam @0x24ed8 / NewDarkBeam2 @0x253cc / HandleDarkBeam @0x156a0
Same growing-segment mechanism as Super's eye beam:
- Template 0xd318: pic 993 (black/green beam), 32×32, state 0. info1=opp, info2=owner, info3 = **direction** (DoSpecialMove passes dir as r7 → stored in info3; used as group key — literal quirk), dir = owner.dir, info7=1. First segment rect = owner rect ±25 in x; following segments ±32; one new segment per tick; whole group (pic 993 & same info3) killed when any segment's right>1056 or left<‑32.
- State 0/1/2 collision (segment inset 0,0 ; opp inset 2,2), only while info7≠0:
  `stasis-like freeze: opp.info4 = opp.frame; opp.info2 = 0; NewIceCube(opp); opp.info7 = 200; opp.action1 = 18; opp.action2 = 2;` then info7=0 on all segments of the group. **No damage**, 200‑tick freeze inside an ice cube.
- NewIceCube (Ice's effect): template data 0xc0bc pic 332, 32×32, follows victim's rect, dies when victim.action1 ≠ 18.
- Corpse's own state is unchanged (he can move while the beam grows).

### 5.4 Summon Bats — NewBats @0x27990 / HandleBat @0x1b348
- Random point P = (sRand(992), sRand(736)) anywhere in the arena; 4 spark bursts at P (dirs 3,2,0,1; count 10, a 20, speed 7, color 6).
- Rect = 32×32 at P. 3 bats; before each, rect offset by (sRand(17)‑8, sRand(17)‑8) cumulative; each `vx = sRand(11)-5`, `vy = sRand(11)-5`.
- Template 0xd37c: pic 994..1005 (12 frames), 32×32, speed 9, delay 2, info4 = 180 (life); info1=opp, info2=owner.
- Per tick: `--info4 ≤ 0` → bursts at centre (dirs 3,2,0,1, count 10, 20, 7, color 33) + kill; move; dir = vx>0 ? 0 : 1; frames 0..5 (dir0) / 6..11 (dir1) every 3 ticks; steer(opp) with clamp vx∈[‑9,9], vy >10→9, <‑8→‑9; keepOnScreen; `hit(bat inset 5,5 ; opp 2,2)` → kill + `knockStd(opp, 7, owner, 3,7,3)`.

### 5.5 Corpse passives
None beyond the above (HandleCorpse only adds the action‑14 block).

---------------------------------------------------------------------------------------------------
## 6. MILITARY MUSKRAT (char 11, base 1008)

### 6.1 Proximity Mine — NewProxMine @0x27be8 / HandleProxMine @0x1b8c4
- Refused if more than 2 sprites of pic 1068 already exist (max 3 mines in the arena, shared by everyone).
- Template 0xd444: pic 1068, 10×8; rect = owner rect inset (11,12) → 10×8 centred on the player; info1, info2=owner; vy 0.
- Per tick: move by (vx,vy); `vy += 1`; if OnSurface(mine) or bottom>768 → vy=0; keepOnScreen. (Falls to the floor/platform below the player and sits there forever.)
- Trigger: `hit(mine rect expanded by 50 px on every side ; opp inset 0,0)` → NewExplosion(mine rect inflated by (11,12) → 32×32, info1, owner), kill mine.

### 6.2 Grenade Attack — NewGrenades @0x27ce4 / HandleGrenade @0x1ba70
- Refused if more than 4 sprites of pic 1069 exist.
- Rect = owner rect inset 10 (12×12) then left−1, top−1 → 13×13. 4 grenades, template 0xd4a8: pic 1069..1072 (4 frames), 13×13, speed 9, delay 2; dir0: `vx = 9 + sRand(4)`, dir1: `vx = -9 - sRand(4)`; `vy = -5 - sRand(7)` (‑5..‑11).
- Per tick: move; `vy += 1`; frames 0..3 every 3 ticks; if OnSurface or bottom>768 or top<0 → `vy = trunc(vy * -0.75)` (bounce); kill if right>1024 or left<0; keepOnScreen.
- `hit(0,0 ; 0,0)` with opponent → NewExplosion(rect inflated 10 and shifted +1,+1 → 32×32 at grenade pos), kill. No fuse: grenades bounce/roll until they touch the opponent or leave the arena sideways.

### 6.3 Air Strike — action2 15 (HandleMuskrat @0x11dfc) / NewAirBombs @0x27768 / HandleAirBomb @0x1bc7c
- Player: on first tick: action2 = 2; if count(pic 1073) ≤ 5 → `NewAirBombs(opp.rect, me.info1, me)`.
- Start rect = opponent rect with top 0, bottom 32, shifted −96 in x; 5 bombs; after each: rect += (48, −8) (staircase: each next bomb 48 px right and 8 px higher). Template 0xd50c: pic 1073 (falling bomb), 32×32; vx=vy=0 at spawn.
- Per tick: move; `vy = min(vy+1, 20)`; `hit(2,2 ; 2,2)` (and info7==0, never set) → NewExplosion(bomb rect, info1, owner), kill; kill silently when bottom > 768 (no explosion on the ground).

### 6.4 Chaser Missile — NewTracker @0x27e84 / HandleTracker @0x1bda4
- Refused if more than 1 sprite of pic 1074 exists (max 2).
- Template 0xd570: pic 1074/1075 (missile facing right/left), 26×22, speed 8, delay 2, info4 = 200 (life); rect = owner rect inset (3,5); vx=vy=0 initially; info1, info2=owner.
- Per tick: `--info4 ≤ 0` → bursts at centre (dirs 3,2,0,1; count 10, 20, speed 7, color 273) + kill; move; dir = vx>0 ? 0 : 1; frame = dir; steer(opp) with clamp vx∈[‑8,8], vy >9→8, <‑7→‑8; kill if off world; `hit(2,2 ; 2,2)` → kill + NewExplosion(rect inflated (3,5) → 32×32, info1, owner).

### 6.5 Explosion (shared with Mech) — NewExplosion @0x27f80 / HandleExplosion @0x18698
- Template 0xc828: pic 572..582 (11 frames fireball), 32×32, speed 6, delay 2; rect = given; info1, info2=owner; `vx = sRand(12) - 6` (‑6..5), `vy = sRand(6) - 12` (‑12..‑7); sPlaySound(17) (snd 145).
- Per tick: move; `vy += 1`; frame++ every 3 ticks; kill when frame ≥ 11 (~33 ticks); `hit(2,2 ; 2,2) && info7==0` → DoDamage(opp, 15, owner); `opp.vx += sRand(15) - 7; opp.vy -= 12`; opp.dir=1; frame 34 + action2 5 (not dead/dummy); opp.info2 = 0; info7 = 1 (one hit per explosion).

NewEye/HandleEye (pic 1076 blinking eye) is scenery from NewSceneSprites, not Muskrat.

---------------------------------------------------------------------------------------------------
## 7. Quick reference — damage / effects
| move | dmg | effect |
|---|---|---|
| Kathy Sonic Scream | 0 | push vx±2, vy−2 per tick while within 320×280 |
| Kathy Tri‑Heart | 3 | 120‑tick stasis, hearts orbit |
| Kathy Heart Bomb | 10 per lil‑heart (15 hearts) | after 80‑tick fuse |
| Kathy Flower | 20 | launched vy −20 |
| George Drive By | 12 per tick of contact | knock ±15 / −5 |
| George Fart | 10 | 120‑tick paralysis (self if foe already frozen) |
| George Cane | 25 | knockStd |
| George Teeth | 25 | homing 240 ticks, knockStd |
| Phil Pie | 25 | knockStd |
| Phil Earthquake | 15 per rock (5 rocks) | screen shake 60 ticks |
| Phil Stomach | 30 | knock ±(8..13), −6 |
| Phil Chew | 30 | grab, 30‑tick chew, spit ±16 / −10 |
| Super Fly | 0 | free flight 10 px/tick |
| Super Chase | 0 | homing flight, ghosts |
| Super Eye Beam | 25 or 30 (once) | small push ±1 / −1, frame 22/23 |
| Super Phone Booth | 15 | knockStd |
| Corpse Life Drain | 15 | Corpse heals 15 |
| Corpse Body Explode | 0 | hide + reappear at random x |
| Corpse Dark Beam | 0 | 200‑tick ice freeze |
| Corpse Bats | 7 per bat (3 bats) | homing 180 ticks |
| Muskrat Mine / Grenade / Air bomb / Missile | 15 (explosion) | knock rand(15)−7 / −12 |

### Template table (data offsets = 0x8000 + r2 offset)
| use | tmpl off | pic | nFr | w×h | speed | delay | extra |
|---|---|---|---|---|---|---|---|
| TriCenter | 0xca80 | 657 | 1 | 16×16 | 7 | 2 | |
| Chaser/Lil heart | 0xcae4 | 658 | 4 | 16×16 | 8 | 2 | |
| Heart bomb | 0xcb48 | 662 | 1 | 32×32 | 8 | 2 | info9=80 |
| Flower | 0xcbac | 663 | 4 | 32×32 | 16 | 2 | |
| Fart / frozen fart | 0xcc74 | 737 | 8 | 32×32 | 8 | 5 | |
| Cane | 0xccd8 | 745 | 8 | 32×32 | 10 | 2 | |
| Teeth | 0xcd3c | 753 | 4 | 16×16 | 9 | 3 | info4=240 |
| Pie | 0xce04 | 831 | 8 | 32×32 | 13 | 2 | |
| Rock | 0xce68 | 843 | 4 | 32×32 | 13 | 2 | |
| Stomach | 0xcecc | 839 | 4 | 18×16 | 13 | 2 | |
| Eye beam | 0xcf94 | 911 | 1 | 32×12 | 32 | 2 | state=0 |
| Phone booth | 0xcff8 | 912 | 1 | 40×64 | 32 | 2 | |
| Super ghost | 0xd05c | 913 | 2 | 32×32 | 32 | 2 | info0=15 |
| Bubble | 0xd124 | 975 | 6 | 32×32 | 11 | 3 | action1=0 |
| Head | 0xd188 | 981 | 4 | 22×22 | 11 | 2 | |
| Arm / leg parts | 0xd1ec / 0xd250 | 985 / 989 | 4 | 10×10 | 11 | 2 | |
| Fake (rising Corpse) | 0xd2b4 | 1006 | 2 | 32×32 | 11 | 2 | |
| Dark beam | 0xd318 | 993 | 1 | 32×32 | 32 | 2 | state=0 |
| Bat | 0xd37c | 994 | 12 | 32×32 | 9 | 2 | info4=180 |
| Prox mine | 0xd444 | 1068 | 1 | 10×8 | 5 | 2 | |
| Grenade | 0xd4a8 | 1069 | 4 | 13×13 | 9 | 2 | |
| Air bomb | 0xd50c | 1073 | 1 | 32×32 | 16 | 2 | |
| Tracker | 0xd570 | 1074 | 2 | 26×22 | 8 | 2 | info4=200 |
| Explosion | 0xc828 | 572 | 11 | 32×32 | 6 | 2 | info7=0 |
| Ice cube (Ice's) | 0xc0bc | 332 | 1 | 32×32 | 12 | 2 | |

### UNSURE / quirks to decide on
- TriCenter "already frozen" branch targets sprite `center.info3` which is never initialised (0 → slot 0). Probably intended owner; recommend porting literally or using the opponent.
- Dark Beam group key info3 = direction instead of owner (only matters with 2 Corpses).
- George Drive By has no end for human players (until knocked); confirmed no key handler or timer touches action2 13 for George.
- sMakeSparks argument names beyond dir/count/speed/color (the 5th arg "a", flag, w/h) are not analysed here.
- Tick rate (frames per second) is defined elsewhere.
