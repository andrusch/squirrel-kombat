# Squirrel Kombat — CORE ENGINE & PLAYER STATE MACHINE spec

Source: PPC disassembly `code_annot.asm`. Function and address are given for every fact. Everything is in integer pixels and integer game ticks unless noted. Mac `Rect` order is **top, left, bottom, right**. JS pseudo-code below uses `{t,l,b,r}`.

---------------------------------------------------------------------------
## 0. Main loop and tick rate

`sRun @0xa894`:
```js
quitFlag = 0;                       // global -18012, set by sQuit
while (!quitFlag) {
  t0 = TickCount();                 // 60 Hz Mac ticks
  sCheckKeyDown();                  // player input -> action changes (input spec)
  sMyRun();                         // tutorial + ambient scene spawns (below)
  sHandleCameras();
  sHandleSprites();                 // run every sprite's proc
  sHandleQuakes();                  // screen shake
  sHandleSparks();                  // blood particles
  sDrawSprites();                   // render + HUD + flip
  while (TickCount() - t0 < 2) {}   // frame limiter
}
```
**Game tick = 2 Mac ticks = 1/30 s, so the game runs at a fixed 30 Hz.** All physics is per tick, with no delta time. If a frame takes longer, the game slows down. In JS, run the logic at a fixed 30 Hz step.

`sMyRun @0xa9a0` (ambient, scene index from `GetScene`):
- If playMode==1, call `HandleTutorial()` first.
- Scene 0: leaves (type 1082). If fewer than 20 exist: spawn a leaf if `rand(10000)>9900`, else spawn one if `rand(10000)>9000`. That is about 10.9% per tick. Separately, `rand(10000)>9950` spawns `NewDeathAcorn()`.
- Scene 2: snow (type 154). Same rule with a cap of 50. `rand(10000)>9875` spawns `NewSnowBall()`.
- Scene 4: if there are fewer than 10 birds (type 1087), spawn `NewFlock()`.

`sRand(n) @0xb5b8` = `(Random() & 0x7FFF) % n` gives 0..n-1. `sRand1(n)` gives 1..n.

`sCustomLoop @0x2b518` is the title-screen loop. If `rand(9000)>8900` or fewer than 23 sprites exist, it spawns `NewFlyKicker` or `NewFlyKicker2` (50/50). Clicking the rect (left 0, top 428, right 94, bottom 480) runs the credits.

---------------------------------------------------------------------------
## 1. Sprite system

- Table: 200 sprites × 100 bytes at data global `0x8000-17836`.
- Creation: `sNewSpriteFromCICN @0xc47c` takes a template (100-byte struct passed by value), a rect and a proc. It returns the first free slot index (0..199).
- `sNewSpriteFromCICNSpecial @0xc800` is identical but forces a given slot index (extra arg).
- Frame images: on first use of a base picID, the code builds an off-screen horizontal strip from cicn `base .. base+nFrames-1`, each `w×h`. Up to 128 distinct strips are cached, keyed by base picID.
- **Drawn image = cicn (base picID + frame)**. The source rect is `(frame*w, 0, frame*w+w, h)` and the dest rect is sprite `+10`. CopyBits mode 36 is transparent, with white as the key.

Template init `sInitSprite(spr, picID, nFrames, delay, w, h, speed) @0xdc2c` sets these defaults: frame=0, +8=1, vx=vy=0, +68=0, visible=1, action1=2, action2=2, dir=0, +82=1, +84=1, counter=0, +96=0.

### 1.1 Sprite struct fields (offsets in bytes; all are int16 except +32)

| off | name | meaning / evidence |
|---|---|---|
| +0 | stripIdx | index of the cached frame strip (gworld) (sNewSpriteFromCICN) |
| +2 | nFrames | number of frames loaded from base picID (sInitSprite r5) |
| +4 | frame | current frame, relative to base picID (sGet/SetSpriteFrame) |
| +6 | inUse | 1 = alive. Killing a sprite = set 0 (`sKillSprite @0x1e4f0`, `sKillSpriteByNumber` also kills the cameras that follow it) |
| +8 | ? | init 1, no game use found |
| +10..+17 | rect | world rect t,l,b,r. Position = rect.l/rect.t; size is fixed by the rect (`sMoveSprite(i,dh,dv)` = OffsetRect) |
| +18..+25 | rect2 | copy of the creation rect (spawn rect). Not used in core logic |
| +26 | w | frame width (strip stride) |
| +28 | h | frame height |
| +30 | picID | base cicn id. Also serves as the sprite "type" for `sGetNumSpritesType(picID)` |
| +32 | proc | per-tick handler (HandleEd, HandleNut, …) (sSetSpriteProcPtr) |
| +36 | vy | "PathV", vertical velocity px/tick |
| +38 | vx | "PathH", horizontal velocity px/tick |
| +40..+59 | info[0..9] | per-sprite scratch (`sGet/SetSpriteInfo(i,k)` = +40+2k). Player uses: info[0] +40 walk-hold timer; info[1] +42 default opponent index; info[2] +44 "has bounced / bleed-stop" flag; info[3] +46 power-slam tick counter; info[4] +48 power-slam loop flag, also the frozen-pose frame while action1==18; info[5] +50 dummy's saved frame; info[6] +52 death timer; info[7] +54 frozen (action1==18) countdown; info[9] +58 cleared on death |
| +60 | slot | own slot index. Players are created first, so player n = slot n (0..3) |
| +62 | action1 | "movement/meta" state: 2=idle, 1=walking (key held), 14=special-move flag (set by CheckMoves/DoSpecialMove), 18=frozen/stunned by a projectile, 20/21 = punch/jump pressed while action2==19 (Super Squirrel special). `sSetSpriteAction2(i,5)` also forces action1 18→2 |
| +64 | action2 | main action state (table in §3) |
| +66 | speed | walk speed px/tick (sInitSprite r9) |
| +68 | ? | init 0, unused in core |
| +70 | visible | draw flag (sSetSpriteDoDraw). Rendering skips the sprite if 0 |
| +80 | dir | 0 = facing right, 1 = facing left (cicn 128 faces right, 133 faces left) |
| +82 | worldCoords | 1 = rect is in world space and goes through the camera (sWorldToLocal); 0 = screen space (UI) |
| +84 | ? | init 1, unused |
| +86 | animCounter | tick counter for frame advance |
| +88 | animDelay | frame advances when counter > delay |
| +90..+95 | AI state | used only by HandleAI |
| +96 | invisible | if non-zero, idle does not force visible=1 (Invisible's toggle). Hurt/dead clear it |

### 1.2 Sprite loop and rendering
`sHandleSprites @0xd9c4`:
- Pass 1: call `proc(spr)` for every in-use slot 0..199 **except** picID 500 (practice dummy) and 332.
- Pass 2: call those two types. They therefore update after everybody else.

`sRenderSprites @0xce7c`:
1. Draw the background (`sRender`).
2. Draw all visible, in-use, on-screen sprites with picID 1076 first (a ground-level object).
3. Draw all other sprites in slot order. Players are slots 0..3, so they are under later-spawned projectiles.
4. Draw the HUD: sparks, `DrawLifeBars`, `DrawRoundStuff`, `DrawTime`, `DrawRadar`, `DrawTutorial`, `DrawScores`, `DrawHint`.
5. Blit to the screen.

When split-screen is on, `sRenderSpritesSplit` does the same for two cameras.

### 1.3 Collision helper
`sDetectCollision(rectA, rectB, aInsetH, aInsetV, bInsetH, bInsetV) @0xefbc`:
```js
function detect(a,b,ah,av,bh,bv){ a=inset(a,ah,av); b=inset(b,bh,bv); return sectNonEmpty(a,b); }
// inset(r,dh,dv) = {t:r.t+dv, l:r.l+dh, b:r.b-dv, r:r.r-dh}; strict overlap (empty intersection = false)
```
All hit detection is rect-vs-rect between the full 32×32 sprite rects of attacker and defender. There are no per-frame hitboxes. Attacks differ only by insets, by the frame on which they check, and by the counter condition.

`sOnScreen(spr, mode) @0x1e51c`: mode 0 returns whether the rect is visible in camera 1 or camera 2. Otherwise it returns whether the rect intersects the world rect.

`sKeepSpriteOnScreen(spr) @0x1e604` clamps the sprite into the world rect (0,0,1024,768):
- if r > 1024, shift left (flag 1)
- if l < 0, shift right (flag 2)
- if b > 768, shift up (flag 4)

**The top is not clamped.** It returns the flags.

---------------------------------------------------------------------------
## 2. World, floor, platforms

- **World = 1024 × 768** (background PICT drawn 1024×768). The world rect global -18926 is the back-buffer bounds (0,0,768,1024). The camera rect is clamped to it (`sOffCamera`).
- **Screen = 640 × 480** (DrawSprocket context, `sInitScreen`). The camera scrolls.
- **Walls:** x < 0 or x+w > 1024. Ordinary movement is clamped by `sKeepSpriteOnScreen`, which every character handler calls at the end, except during action 13. Hurt, dead and frozen players and the dummy **bounce**: if `rect.r>1024 || rect.l<0` then `vx = trunc(vx * -0.75)`, then clamp.
- **Floor:** `rect.b >= 768` counts as on-ground. A standing 32-px player has top = 736.

`OnSurface(rect, playerIdx) @0x33634` returns true/false and may snap the player onto a platform:
```js
function onSurface(rect, idx){
  if (rect.b >= 768) return true;              // world floor
  let p = {...rect, b: rect.b + 2};            // probe 2px below feet
  if (idx==0||idx==1 || (numPlayers==2 && playMode!=0 && (idx==2||idx==3)))
     p = inset(p, 8, 0);                       // feet are 16px narrower than the sprite
  for (const plat of plats)                    // up to 25, see InitScene
    if (detect(p, plat,0,0,0,0) && p.b <= plat.t + 16 && sprite[idx].vy >= 0) {
      moveSprite(idx, 0, plat.t + 1 - rect.b); // snap: feet = plat.t+1 (1px overlap)
      return true; }
  if (scene==0) { /* elevator sprite: slot 2 (1P or 2P mode 0) else slot 4; same test vs its rect */ }
  return false;
}
```
Platforms are **one-way**: you can jump up through them, and you land only while falling (vy ≥ 0) with your feet within 16 px below the platform top.

`InitPlats @0x338e8` clears them. `SetPlatRect(left, top, right, bottom) @0x33988` adds one. Per scene (`InitScene @0x349e4`), listed as (l,t,r,b):
- Scene 0, PICT 8000: (0,217,413,254) (624,225,1000,247) (624,95,855,129) (629,319,737,332), plus the elevator sprite.
- Scene 1, PICT 12000: none (floor only).
- Scene 2, PICT 13000: (42,652,132,673) (106,567,203,592) (0,484,273,507) (226,423,345,441) (344,340,608,363) (556,414,657,431) (671,458,818,478) (814,532,868,553) (893,686,994,703) (805,603,1024,634).
- Scene 3, PICT 14000: (156,538,456,758) (576,538,876,758) (973,608,1273,758) (0,608,52,758).
- Scene 4, PICT 15000: (23,656,106,671) (766,727,1003,741) (769,665,1000,685).

---------------------------------------------------------------------------
## 3. Player state machine

### 3.1 Per-tick call order for a character sprite (e.g. `HandleEd @0xf840`)
```js
opp = GetOpp(me.info[1], me.rect, me.slot);
if (me.action2 != 17) {
  if (isCPU(me) && !anySpriteOfType(151) && me.picID != 150) HandleAI(me);
       // isCPU: numPlayers==1 && slot==1, or 2v2 && slot 2/3. (type 151 / picID 150 gate: UNSURE)
  HandlePlayer(me);          // basic moves 2..12 (§3.3)
  /* character specials: action2 13..16 (and 19), separate spec */
  HandlePlayer2(me);         // hurt (5), frozen (action1 18), walk-hold timer (§3.4)
} else HandleDeadPlayer(me); // §3.6
if (me.action2 != 13) sKeepSpriteOnScreen(me);   // Ed: no clamp during Teleport
```

### 3.2 Animation stepping (the +86/+88 mechanism)
Every animated state runs this block. `delay` is written each tick (10 for idle, 2 for everything else in HandlePlayer):
```js
function animStep(s, delay, lo0, hi0, lo1, hi1){
  s.delay = delay;                 // +88
  s.counter++;                     // +86
  if (s.counter > s.delay) { s.frame++; s.counter = 0; }
  if (s.dir==0 && (s.frame<lo0 || s.frame>hi0)) s.frame = lo0;   // wrap / snap into range
  if (s.dir==1 && (s.frame<lo1 || s.frame>hi1)) s.frame = lo1;
}
```
- With delay 2, each frame is shown for 3 ticks. The tick on which the frame changes has counter==0, the next tick counter==1, then counter==2.
- With delay 10 (idle), each frame lasts 11 ticks.
- **The counter is NOT reset when an action starts.** It carries over from the previous state. With idle, the counter can be up to 10, so the first frame of an attack may be cut short. Replicate this for exact timing.
- The first frame is reached by "out-of-range → snap to lo", so an attack always starts at its first frame.

"End of move" test used by most attacks: `frame == lastFrame && counter == delay(2)`. That is the 3rd tick of the last frame. Then set `action2 = 2` and `frame = dir==0 ? 1 : 5`.

### 3.3 Frame map (relative to base picID; identical layout for all 12 characters)

| frames dir0 (right) | frames dir1 (left) | use |
|---|---|---|
| 0–1 | 5–6 | idle (delay 10) |
| 1–4 | 6–9 | walk (delay 2) |
| 10–13 | 14–17 | jump/fall, curled spin (delay 2) |
| 18–19 | 20–21 | punch (action 4) |
| 22 | 23 | hurt / hit-stun pose. Victim of a right-facing attacker gets frame 23 |
| 24–25 | 26–27 | kick (action 6) |
| 28–30 | 31–33 | uppercut (action 7) |
| 34 | 35 | knocked down / flying on back |
| 36–39 | 40–43 | spin kick (actions 8 and 12) |
| 44–47 | 48–51 | power slam (action 9) |
| 52–53 | 54–55 | "punch out of uppercut" launcher (action 10) |
| 56 | 57 | flying side kick (action 11) |
| 58 | 59 | dead body |
| 60+ | | specials (per character, e.g. Ed teleport 64/65) |

Base picIDs, walk speeds and frame counts come from the templates in `sDefSprites @0x29028`. All are 32×32, delay 2.

| char idx (GetChosenChar) | name | base picID | nFrames | walk speed (+66) |
|---|---|---|---|---|
| 0 | Ed | 128 | 66 | 5 |
| 1 | Speedy | 202 | 62 | 8 |
| 2 | Ice | 270 | 60 | 5 |
| 3 | Invisible | 339 | 60 | 5 |
| 4 | Ninja | 405 | 68 | 5 |
| 5 | Mech | 504 | 62 | 5 |
| 6 | Kathy | 595 | 62 | 5 |
| 7 | George (Old Squirrel) | 667 | 70 | 4 |
| 8 | Philbert | 757 | 74 | 3 |
| 9 | Super Squirrel | 847 | 64 | 5 |
| 10 | Corpse | 915 | 60 | 5 |
| 11 | Military Muskrat | 1008 | 60 | 5 |
| – | Practice dummy | 500 | 4 | 4 |

UNSURE: the char-index → template mapping is inferred from register order in CreatePlayers and from code checks (char 4 = Ninja's action 13 blocks input; char 9 = Super's action 14 "Fly").

### 3.4 Action list (`action2`, +64)
Unless noted, "hit" means:
```
DoDamage(opp, dmg, me.slot)
if (opp.action2 != 17) opp.action2 = 5
then apply the knockback below
```
Knockback is **added** to the opponent's current vx/vy. For dir 0 (me facing right) the opponent gets `+dx`, `opp.dir = 1` and the listed frame. For dir 1 everything is mirrored: `-dx`, `opp.dir = 0`, and the mirrored frame (22↔23, 34↔35).

Every grounded attack (4, 6, 7, 8, 10) first checks `OnSurface`. If false, it switches to fall: `action2=3, vx=vy=0`.

| # | name | started by (sCheckKeyDown / HandleAI) | motion | frames (d0/d1) | hit test (insets me/opp) | when | dmg | knockback to opp (dir0) | ends |
|---|---|---|---|---|---|---|---|---|---|
| 2 | stand / walk | default | if action1==1 (dir key held): x += ±speed. Animation: idle frames when action1==2, walk frames when action1==1 | 0–1 / 5–6 idle; 1–4 / 6–9 walk | – | – | – | – | if not OnSurface: action2=3, v=0 |
| 3 | jump / fall | jump key while action2==2 and on surface: vy=-17, vx=0, sound 2 | `rect += (vx,vy); vy += 1` (gravity 1). vy capped to ≤16 every tick at the top of HandlePlayer. If action1==1, also x += ±speed (air control). Then clamp to world | 10–13 / 14–17 | – | – | – | – | OnSurface → action2=2, vx=vy=0 |
| 4 | punch (jab) | punch key while action2==2 | none (the walk offset only applies in states 2, 3, 12) | 18–19 / 20–21 | 2,2 / 2,2 | each tick where counter==2 | **1** | vx+1, vy-1, frame 23 (guarded by opp≠17) | the same check: when counter==2 → action2=2. Lasts 1–3 ticks; holding the key repeats it |
| 6 | kick | kick key while action2==2 | none | 24–25 / 26–27 | 2,2 / 2,2 | every tick with counter==0 (each frame change, so up to 2 hits) | **3** | vx+3, vy-2, frame 23 | frame 25/27 && counter==2 |
| 7 | uppercut | uppercut key while action2==2 | none | 28–30 / 31–33 | 2,2 / 2,2 | counter==0 && frame 30/33 | **35** | vx+8, vy-20, frame 34, opp.info[2]=0 | frame 30/33 && counter==2 |
| 8 | spin kick | spin key while action2==2 | none | 36–39 / 40–43 | 0,0 / 0,0 | counter==0 && frame 39/43 | **30** | vx+12, vy-10, frame 34, info[2]=0 | frame 39/43 && counter==2 |
| 9 | power slam | jump key while action2==7 (uppercut) and on surface: info[3]=info[4]=0, v=0, sound 8+rand(7) | see below | 44 (rise) then 44–47 / 48–51 | 2,2 / 2,2 | see below | **25** | slam: opp frame 35, vx=+8, vy=+10 (set, not added) | falls into state 3 |
| 10 | launcher | punch key while action2==7 | none | 52–53 / 54–55 | 4,4 / 4,4 | counter==0 && frame 53/55 | **4** | vx **-1**, vy-30, frame 34, info[2]=0; me.action2=2 immediately | frame 53/55 && counter==2 |
| 11 | flying side kick | kick key while action2==3 (airborne); sound 8+rand(7) | `rect += (vx,vy); vy++`, plus x += 2×speed in facing dir | 56 / 57 (fixed) | me 0,4 / opp 0,2 | **every tick** of overlap | **18** | vx+15, vy-5, frame 34, info[2]=0 | OnSurface → 2, v=0 |
| 12 | jump spin kick | spin key while action2==3; sound 8+rand(7) | `rect += (vx,vy); vy++`; air control if walking; clamp | 36–39 / 40–43 | 0,0 / 0,0 | **every tick** of overlap | **16** | vx+12, vy-10, frame 34, info[2]=0 | OnSurface → 2, v=0 |
| 5 | hurt (hit-stun) | set by the attacker | §3.5 | keeps the frame the attacker set (22/23 or 34/35) | – | – | – | – | lands: 22/23 → 2 at once; 34/35 → bounces until \|vy\|<2 |
| 13–16 | specials 1–4 | CheckMoves / DoSpecialMove (key patterns) | per character (separate spec) | 60+ | | | | | |
| 17 | dead | DoDamage when life ≤ 0, or time-out (DrawTime) | §3.6 | 58 / 59 | | | | | |
| 19 | special hold state (Super Squirrel; jump/punch/kick/spin keys → 2, or action1 21/20) | DoSpecialMove | | | | | | | |

Note on action 9: the d1 slam is opp frame 34, vx=-8.

Key → action map (player-1 key indices from `sGetKey`): 0=left, 1=jump, 2=right, 3=punch, 4=kick, 5=uppercut, 6=spin kick.
- Defaults (`sDefaultKeys`): A, W, D, S, E, Space, Q.
- Player 2 uses indices 7..13 in the same order.
- Mapping punch=key3 etc. is from the frame art. UNSURE which physical key is which letter.

Left/right keys (`sCheckKeyDown`):
- Left: if dir≠1, set dir=1 (turn only, this tick). Otherwise action1=1.
- Right: if dir≠0, set dir=0. Then action1=1 in both cases, so right turns and walks on the same tick. This asymmetry is in the original.

Input is ignored if any of these hold:
- me.action2==17
- me.action1==18
- Ninja with action2==13

Jump is allowed only if action2 ∉ {3,5,9,11,12} and (OnSurface or action2==19). Attack keys only act from action2==2, action2==3 (kick/spin in the air) or action2==7 (punch/jump). **There is no blocking.**

Power slam (action 9), exact per tick (`HandlePlayer @0x13538`):
```js
me.rect.t -= 15;  me.info[3]++;                           // rise 15px/tick
if (me.info[3] <= 20) me.frame = dir0 ? 44 : 48;
if (detect(me,opp,2,2,2,2)) { moveSprite(opp,0,-15); if(opp.a2!=17)opp.a2=5; opp.vx=opp.vy=0;
                              opp.frame = sprite[opp==0?1:0].dir ? 22 : 23; }
if (me.info[3] <= 20) return;                             // 20 ticks: rises 300px total, dragging opp up
if (detect(me,opp,2,2,2,2)) { moveSprite(opp,0,+15); /* hurt, v=0, frame 22/23 as above */ }
me.rect.t += 15;                                          // hover: net 0 movement for both
animStep(me,2,44,47,48,51);
if ((frame==45||frame==49) && counter==2) {
  if (me.info[4]==0) me.info[4]=1;                        // first pass through the loop: keep hovering
  else { me.vy=0; me.action2=3;                           // second pass: drop
         if (detect(me,opp,2,2,2,2)) { DoDamage(opp,25,me.slot); hurt;
           playSound(rand(2)?3:4); opp.frame = dir0?35:34; opp.vx = dir0?8:-8; opp.vy = 10; } } }
```

### 3.5 HandlePlayer2 (`@0x13e20`): hurt, frozen, walk-hold
```js
if (me.action1 != 18) {
  if (me.action2 == 5) {                       // HURT
    me.action1 = 2; me.visible = 1; me.invisible = 0;
    me.rect += (me.vx, me.vy); me.vy++;
    if (me.rect.r > 1024 || me.rect.l < 0) me.vx = trunc(me.vx * -0.75);
    keepOnScreen(me);
    if (onSurface(me)) {
      if (me.frame==34 || me.frame==35) {      // knocked down: bounce
        me.vy = trunc(me.vy * -0.5); me.info[2] = 1;
        if (Math.abs(me.vy) < 2) { me.action2 = 2; me.vx = me.vy = 0; }
      } else { me.action2 = 2; me.vx = me.vy = 0; me.frame = me.dir==0 ? 0 : 5; }
    }
    bleed(me);                                  // §5, every tick while hurt
  }
  if (++me.info[0] >= 2) { me.action1 = 2; me.info[0] = 0; }  // walking needs the key re-held every tick
} else {                                        // FROZEN (ice, magnet, heart stasis, fart, dark beam, Phil...)
  me.visible = 1; me.invisible = 0; me.frame = me.info[4];     // frozen pose
  physics with wall bounce -0.75 and floor bounce vy*-0.5 (info[2]=1; stop when |vy|<2), as above;
  if (--me.info[7] <= 0 || me.action2 == 5) me.action1 = 2;    // thaw
}
```
- The knock-down bounce `vy*-0.5` is truncated toward zero. For example, landing with vy=18 bounces to -9, then 9 → -4, then 4 → -2, then 2 → -1 → stop.
- During hurt the player cannot act: input is blocked, action1 is forced to 2, and states 5/17 are excluded.
- **Hit-stun length = time until landing.** A ground jab (vy-1) stuns for about 3 ticks.

### 3.6 Death and round end (`HandleDeadPlayer @0x11e9c`)
Each tick:
```js
me.info[6]++; me.visible=1; me.invisible=0;
if (--me.info[7] <= 0 || me.action2==5) me.action1 = 2;
physics + wall bounce (-0.75) + floor bounce (-0.5, stop |vy|<2);
me.frame = me.dir==0 ? 58 : 59;
if (2v2 && partner alive) me.info[6] = -1;     // the round waits until both teammates are dead
if (me.info[6] > 100) {                         // about 3.3 s after death
  AddWin(me.slot);                              // win goes to the other side: wins[(slot is team0)?1:0]++
  if (CheckWin())  /* some side has >= 2 wins: best of 3 */ { AddPointsForLife(); match end / tournament / high score }
  else { next round: CreatePlayers(), InitLife() (life=200), AddPointsForLife(), DoRoundAnimation(), sRun() }
}
```
Win counters are at global 25244 (`InitRoundData` zeroes them). `AddWin`:
- in 1P or 2P mode 0: `dead==1 → wins[0]++`, else `wins[1]++`.
- in 2v2: `dead∈{2,3} → wins[0]++`, else `wins[1]++`.

Play modes (UNSURE naming):
- 0 = normal match
- 1 = practice: P2 is the dummy, damage is ignored, `HandleTutorial`
- 2 = tournament (`IncreasePlace`, `OpenTournamentScreen`, win screen after the last place)
- 3 = another mode that, like 0, returns to selection

numPlayers is the number of humans (1 or 2). 2-on-2 is active when `numPlayers==2 && playMode!=0`. Then slots 2 and 3 are CPU and the teams are {0,1} vs {2,3}.

### 3.7 Opponent selection (`GetOpp @0xf0dc`, `PartnerOfMe @0xf068`)
- 1 human, or playMode 0: the opponent is `info[1]` (P0→1, P1→0).
- 2v2:
  - The opponent is whichever enemy overlaps me (inset 2/2). Slot 0/1 check 2 then 3; slot 2 checks 0 then 1; slot 3 checks 1 then 0.
  - Otherwise the default: slot 0 → 2, slot 1 → 3, slot 2 → 0, slot 3 → 1. If that one is dead, the other enemy.
- `PartnerOfMe`: 0↔1, 2↔3.

Spawn (`CreatePlayers @0x228cc`):
- P0 rect (l410, t736, r442, b768), dir 0, frame 0, info[1]=1.
- P1 rect (l582, t736, r614, b768), dir 1, frame 5, info[1]=0.
- In 2v2 the sides are shifted ±16 px: P0/P1 on the left side, both info[1]=2; P2/P3 on the right, dir 1, frame 5, info[1]=0.
- Practice mode: P1 is the dummy template (picID 500).

### 3.8 Practice dummy (`HandleDummy @0xf49c`)
- Each tick it starts with `FullLife(slot)` (life = 200), so it never dies, and `frame = info[5]`.
- When not frozen: info[2]=1, then physics with the same wall bounce and floor bounce. On landing with |vy|<2: v=0, frame 0, info[2]=0.
- In the air it animates frames 0..3 with its template delay (2).
- While info[2]≠0 it bleeds every tick: 2 sparks, life 6, speed 3, size 2×2, colour 69 (yellow). The spark origin is (l, t+16) if dir 0, else (l+32, t+16).
- When frozen (action1 18): it holds info[4], with the same physics. When info[7] runs out, action1=2 and action2=3.
- At the end it saves `info[5] = frame`.
- The dummy ignores action2. Attackers still set frames 22/23/34 on it, and those frames are interpreted as dummy frames (UNSURE visual).

---------------------------------------------------------------------------
## 4. Life, damage, points

- Life is an int16 per player index at global 24992, 4 entries. `InitLife` sets all to **200**. `FullLife` = 200. `GetLife(i)`.

`DoDamage(victim, dmg, attacker) @0x2cc38`:
```js
playSound(3 + rand(5));                         // hit sounds 3..7
if (playMode != 1) {                            // practice: no life loss
  life[v] -= dmg;
  if (life[v] <= 0) { if (sprite[v].action2 != 17) { sprite[v].action2 = 17; sprite[v].info[9] = 0; } life[v] = 0; }
  if (life[v] > 200) life[v] = 200;             // negative dmg heals (Corpse life drain etc.)
}
if (sprite[v].action2 != 17 && dmg > 0) {
  score[attacker] += dmg;                       // ChangeScore; attacker -1 = nobody
  if (sprite[v].action2 == 5) score[attacker] += dmg;   // POINTS DOUBLE if the victim is already in hit-stun
}
```
- Attackers set the victim to state 5 *after* DoDamage, so the first hit of a combo scores ×1 and every later hit landing while the victim is still in hurt state 5 scores ×2.
- The killing blow scores 0, because the victim is already 17 when the score check runs.

Other scoring:
- `ChangeScore(i, n) @0x38dbc`: `score[i] += n` (int16 array at global 26396), ignored when i == -1.
- `AddPointsForLife @0x2ce20`: at round end, every human player i < numPlayers gets `score[i] += life[i]`.

Life bars (`InitLife` / `DrawLifeBars @0x2c82c`), screen coordinates (l, t, r, b):
- 1 vs 1: P0 (10,10,210,17), P1 (430,10,630,17).
- 2v2: P0 (10,10,210,17), P1 (10,38,210,45), P2 (430,10,630,17), P3 (430,38,630,45).
- Drawing:
  1. A black border = rect outset by 2.
  2. The background (full 200 px) in dark red RGB(0x8000,0,0).
  3. The filled part from `l` to `l+life` (1 px per life point) in bright red RGB(0xFFFF,0x08C2,0x06A2).
- If life ≤ 50 the bar blinks. A flag toggles on every draw, and on alternate frames both the background and the fill are black.
- Low-life warning sound 20 plays at most every 30 Mac ticks (0.5 s):
  - 1 human: when life[0] ≤ 50
  - otherwise: when life[0] < 50 or life[1] < 50.

---------------------------------------------------------------------------
## 5. Sparks / blood (`sMakeSparks @0xe3b0`, `sNewSpark @0xe13c`, `sHandleSpark @0xde4c`, `sDrawSpark1 @0xdd98`)

Pool: 250 sparks × 20 bytes at global 3448.

| off | field |
|---|---|
| +0 | y |
| +2 | x |
| +4 | colour (QuickDraw ForeColor: 205=red, 69=yellow, 33=black) |
| +6 | gravity flag |
| +8 | vy |
| +10 | vx |
| +12 | height |
| +14 | width |
| +16 | active |
| +18 | life (ticks) |

`sMakeSparks(x, y, dir, count, life, speed, color, gravity, width, height)`: if (x,y) is visible in either camera and lies inside the background (0..1024, 0..768), allocate up to `count` free sparks:
```js
s.x = x + rand(5) - 2;  s.y = y + rand(5) - 2;
const sp = speed + rand(5) - 2, side = rand(7) - 3;
if (dir==0) { s.vx =  sp; s.vy = side; }   // right
if (dir==1) { s.vx = -sp; s.vy = side; }   // left
if (dir==2) { s.vy =  sp; s.vx = side; }   // down
if (dir==3) { s.vy = -sp; s.vx = side; }   // up
```
- Per tick: `x += vx; y += vy; if (gravity) vy++; if (--life <= 0 || !visible || x<0 || y<0 || x>1024 || y>768) active = 0`.
- Draw: a filled rect (x, y, x+width, y+height) in the colour, in world → screen coordinates, drawn after the sprites.

Blood while hurt (`HandlePlayer2`), using the victim's dir:
- Blood pref 0 = red (205), pref 2 = yellow (69), pref 1 = off.
- Normal: count 2, life 8, speed 3, size 2×2, gravity on.
- "Super blood" (secret, `GetSuperBlood`): count 12, life 36, speed 3, size 3×3.
- Spawn point:
  - frames 34/35 (knocked down): only while info[2]==0, i.e. until the first floor bounce. Frame 35 spawns at (l, t+16); frame 34 at (l+32, t+16).
  - any other hurt frame: every tick at (l+16, t).

---------------------------------------------------------------------------
## 6. Screen shake (`sDoQuake @0xe59c`, `sHandleQuakes @0xe6e4`)

`sDoQuake(cam, duration, dh, dv)`:
- cam==1 means camera 1; otherwise camera 2.
- It stores {timer=duration, dh, dv, active} in the first free slot of 20 per camera.

Each tick, for each active quake:
```js
const r = rand1(4);
// 1:(+dh,+dv) 2:(-dh,-dv) 3:(+dh,-dv) 4:(-dh,+dv)
offsetCamera(...);              // camera rect is clamped to the 1024x768 world
if (--timer < 0) active = 0;    // lasts duration+1 ticks
```
- The offset accumulates as a random walk, and is clamped at the world edges. The camera-follow code normally re-centres it each tick (camera spec).
- It is used by Philbert's Earthquake (`HandlePhil @0x1122c`).

---------------------------------------------------------------------------
## 7. Physics constants summary

| constant | value |
|---|---|
| tick | 1/30 s |
| gravity | +1 px/tick² (players, hurt, flying kick, spin kick) |
| max fall speed | vy ≤ 16, clamped at the start of HandlePlayer (only upward speed is unlimited) |
| jump impulse | vy = -17, vx = 0. Apex is about 153 px above the start, about 17 ticks up |
| air control | ±walkSpeed per tick while the direction key is held |
| walk speed | char table above (3..8 px/tick) |
| flying kick | extra 2×walkSpeed per tick horizontally |
| power-slam rise | 15 px/tick for 20 ticks |
| floor bounce (knocked down) | vy = trunc(vy × -0.5); rest when \|vy\| < 2 |
| wall bounce (hurt/dead/frozen) | vx = trunc(vx × -0.75) when the rect crosses x<0 or x>1024 |
| life | 200; low-life warning at ≤ 50 |
| death delay before round end | info[6] > 100 ticks (~3.4 s) |
| match | best of 3 (first to 2 round wins) |

---------------------------------------------------------------------------
## 8. Open points / UNSURE
- Whether the sprite type 151 / picID 150 check that suppresses AI is a pause flag or a special object.
- Exact meaning of play modes 2/3 and of action2 19 / action1 20,21 (Super Squirrel special). See the specials and input specs.
- Physical key → p/k/u/s letter mapping (frame art suggests key3=punch, key4=kick, key5=uppercut, key6=spin).
- Dummy frame usage when it is hit (attackers write frames 22/23/34/35 into a 4-frame sprite).
