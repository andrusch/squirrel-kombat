# Squirrel Kombat – character specials spec, part 1: Ed, Speedy, Ice, Invisible, Ninja, Mech

Sources: HandleEd/Speedy/Ice/Invisible/Ninja/Mech (0xf840..0x109ec), DoSpecialMove (0x36158, AI path),
CheckMoves1/CheckMoves2 (0x62f0 / 0x85e4, human P1/P2 path), sDefSprites (0x29028, templates), every
New*/Handle* listed below. Contact sheets of the frames were checked visually.

## 0. Conventions used by everything below

### Sprite record (100 bytes, 200 slots at r2-17836). Additions to the BRIEF
| off | meaning |
|---|---|
| +2 | number of frames (n) in the template (the r5 arg of sInitSprite) |
| +4 | current frame. Drawn cicn = picID(+30) + frame |
| +6 | in-use flag |
| +10..+16 | rect top,left,bottom,right. **The rect passed to sNewSpriteFromCICN becomes the sprite rect as-is.** The template w/h only sizes the offscreen buffer |
| +18 | previous rect |
| +32 | handler proc (called once per tick by sHandleSprites. Slots run in index order. Sprites with pic 500 (practice dummy) and 332 (ice cube) are run in a second pass after all the others) |
| +36 / +38 | pathV (vy) / pathH (vx). `sSetSpritePath(i, vx, vy)` |
| +40+2k | info[k]. Players: info1=+42=team/side (first arg of GetOpp). info2=+44 (projectile hits reset it to 0), info4=+48 (frame saved while frozen), info5=+50 (special counter A), info7=+54 (special counter B / freeze timer). Projectiles: +42=team, +44=owner sprite idx, +46 (info3)=group/owner id |
| +60 | own slot index (players 0..3) |
| +62 | action1 (18 = frozen. HandlePlayer2 0x143f8 handles it) |
| +64 | action2 = state: 2 stand, 3 airborne, 5 hurt, 13..16 specials, 17 dead. Projectiles often use it as a private state/counter (template value 0) |
| +66 | "speed" (r9 of sInitSprite). Projectiles move ±speed px/tick |
| +70 | doDraw (visible) |
| +80 | direction: **0 = facing right (+x), 1 = facing left** |
| +86 / +88 | anim tick counter / anim delay. Common anim idiom: `if(++s86 > s88){frame++; s86=0}`, so the frame advances every (s88+1) ticks |
| +94 | character id in player templates (Ed0 Speedy1 Ice2 Invisible3 Ninja4 Mech5) |
| +96 | "invisible" flag (Invisible's toggle). When 0, HandlePlayer forces +70=1 every tick |

World: 1024 x 768. Floor test is `rect.bottom >= 768`. **Each "tick" below is one call of the handler, i.e. one game frame.**

### Helpers
* `sRand(n)` = `(Random() & 0x7FFF) % n`, which gives 0..n-1.
* `sDetectCollision(rA, rB, ixA, iyA, ixB, iyB)`: InsetRect each rect by its (ix,iy), then SectRect. Rects that only touch at an edge do NOT collide.
* `GetOpp(team, rect, selfIdx)`: returns the opponent slot index (another spec covers it).
* `DoDamage(target, dmg, attackerIdx)` (0x2cc38):
  * plays sound `sRand(5)+3` (snd 3..7).
  * If play mode != 1: `life[target] -= dmg`. When life ≤ 0 → action2=17, info5=0, life=0. Life is capped at 200.
  * Unless the target is dead: if dmg > 0, ChangeScore(attacker, dmg). It is called a **second time** if the target's action2 == 5 ("points double when opponent is hurt").
  * **No invulnerability frames.** Every tick of overlap deals damage again.
* `sMakeSparks(x, y, dir, count, life, speed, color, r10, a, b)` (0xe3b0):
  * Spawns `count` sparks. dir 0:+x 1:−x 2:+y 3:−y.
  * Main-axis velocity = speed + rand(5) − 2. Cross-axis velocity = rand(7) − 3.
  * Start position = (x,y) + rand(5) − 2.
  * color is an index (69, 205, 273, 30 seen). Every call here passes a=b=2.
* `sOnScreen(spr,1)`: true if the rect intersects the world rect.

### Standard "hit reaction" blocks (repeated in many handlers)
* **HitA (dir-based)**, where `d` = projectile +80:
  ```
  opp.action2 = 5 (unless 17)
  if (d == 0) { opp.vx += 1; opp.vy -= 1; opp.dir = 1; frame = 23 }
  else        { opp.vx -= 1; opp.vy -= 1; opp.dir = 0; frame = 22 }
  ```
  The frame is not set if opp is dead or opp.picID == 500 (practice dummy).
* **HitB (frame 23 only)**: `opp.action2 = 5` (unless dead), `opp.frame = 23` (in both dir branches), `opp.info2 = 0`. No knockback.
* **HitC (momentum)**: `opp.vx += kx; opp.vy += ky; opp.dir = (d==0 ? 1 : 0); frame = d==0 ? 34 : 35` (not set if dead or dummy), `opp.info2 = 0`.
* Frames 22/23 are the hurt poses and 34/35 the "knocked flying" poses (relative to the victim's base pic).

### Common per-character handler skeleton (all six HandleX are identical outside the special code)
```
opp = GetOpp(self.team, self.rect, self.idx)
if (self.action2 == 17) { HandleDeadPlayer(self); goto keepOnScreen }
if (numSprites(pic 151) == 0 && self.pic != 150 &&
    ((numPlayers==1 && self.idx==1) || (numPlayers==2 && playMode!=0 && (self.idx==2||self.idx==3))))
   HandleAI(self)                 // pic 151 = round banner (DoRoundAnimation): no AI while it is shown
HandlePlayer(self)
<character special code below>
HandlePlayer2(self)
keepOnScreen: sKeepSpriteOnScreen(self)   // Ed skips this while action2==13
```
The six HandleX functions have **no passive stat differences** (no speed, jump or life constants). All movement and physics constants are in the shared HandlePlayer/HandlePlayer2.

The one per-character passive is the template **+66 speed**: **Speedy 8**, Ed/Ice/Invisible/Ninja/Mech 5. HandlePlayer uses +66 as the horizontal walk step (OffsetRect(±s66) at 0x12788/0x127ac/0x13988), so Speedy walks 8 px/tick and the others 5. For comparison, George is 4 and Philbert 3.

### How specials are triggered
* Human P1: CheckMoves1 (slot 0). Human P2: CheckMoves2 (slot 1). AI: DoSpecialMove(idx, char, special).
* Key codes in patterns: 0 and 2 = the two horizontal directions (every pattern is checked in both mirrored forms), 1 = jump(^), 3 = punch, 4 = kick, 5 = uppercut, 6 = spin kick.
* All three paths do the same work. Differences are noted per move below.
* Almost every special is refused while action2 == 5 (hurt).

AI flag table (InitSpecialMoves, read by EvalSpecialMove(char,type,idx) = table[char*24 + {type1:0, type0:8, type2:16} + idx*2]). HandleAI decides what the flags mean (another spec covers this):

| char | type0 [s0..s3] | type1 | type2 |
|---|---|---|---|
| Ed | 1 1 1 1 | 1 0 1 1 | 1 0 0 0 |
| Speedy | 0 1 1 1 | 1 0 0 0 | 1 1 0 0 |
| Ice | 1 1 0 1 | 0 0 1 0 | 0 0 1 0 |
| Invisible | 0 1 1 1 | 0 0 0 0 | 1 0 0 0 |
| Ninja | 1 0 1 1 | 0 1 0 1 | 1 1 0 1 |
| Mech | 1 1 1 1 | 0 0 0 0 | 0 0 0 0 |

### Templates used (from sDefSprites; TOC offset → fields)
| tmpl | pic | n | w×h | +66 speed | +88 anim delay | extra | handler | used for |
|---|---|---|---|---|---|---|---|---|
| 12272 | 128 | 66 | 32² | 5 | 2 | +94=0 | HandleEd | Ed |
| 16072 | 202 | 62 | 32² | 8 | 2 | +94=1 | HandleSpeedy | Speedy |
| 16372 | 270 | 60 | 32² | 5 | 2 | +94=2 | HandleIce | Ice |
| 17072 | 339 | 60 | 32² | 5 | 2 | +94=3 | HandleInvisible | Invisible |
| 17472 | 405 | 68 | 32² | 5 | 2 | +94=4 | HandleNinja | Ninja |
| 18072 | 504 | 62 | 32² | 5 | 2 | +94=5 | HandleMech | Mech |
| 15672 | 194 | 2 | 8² | 14 | 2 | | HandleNut | Ed nut |
| 15772 | 196 | 1 | 32² | 14 | 2 | +64=0 | HandlePurpleBeam | Ed beam segment |
| 15872 | 197 | 1 | 8² | 14 | 2 | +64=0 | HandlePurpleBall | Ed scatter ball |
| 15972 | 198 | 4 | 32² | 9 | 0 | +64=0 | HandleSpin3Ball | Ed tri-ball |
| 16172 | 264 | 4 | 32×16 | 8 | 1 | | HandleFire | Speedy scorch flame |
| 16272 | 268 | 2 | 32² | 16 | 1 | | HandleFireBall | Speedy fireball |
| 16472 | 330 | 2 | 32² | 14 | 2 | | HandleIceBlast | Ice blast |
| 16572 | 332 | 1 | 32² | 12 | 2 | | HandleIceCube | freeze overlay |
| 16672 | 333 | 1 | 32² | 32 | 2 | | HandleIceArm (empty) | ice-fist arm segment |
| 16772 | 334 | 2 | 32² | 32 | 2 | | HandleIceFist | ice fist |
| 16872 | 336 | 1 | 32² | 32 | 2 | +64=0 | HandleIceColumn | ice column block |
| 16972 | 337 | 2 | 32² | 14 | 2 | | HandleIceBlast | sneak-attack blast |
| 17172 | 399 | 2 | 32² | 12 | 2 | | HandleInvBoxGlove | Invisible glove |
| 17272 | 401 | 2 | 32² | 16 | 1 | | HandleFireBall | Invisible fireball |
| 17372 | 403 | 2 | 32² | 14 | 1 | | HandleIceBlast | Invisible ice ball |
| 17572 | 473 | 1 | 32×8 | 16 | 2 | | DoNothing | chain link |
| 17672 | 474 | 2 | 32×8 | 16 | 2 | +62=0 | HandleMagnet | chain-grab hook |
| 17772 | 476 | 4 | 16² | 8 | 1 | | HandleNinjaStar | ninja star |
| 17872 | 480 | 2 | 32² | 8 | 1 | | HandleNinjaDecoy | decoy |
| 18172 | 566 | 2 | 32² | 15 | 2 | | HandleInvBoxGlove | Mech power fist |
| 18272 | 568 | 1 | 32² | 15 | 2 | +64=0,+54=1 | HandlePowerBlast | electric blast segment |
| 18372 | 569 | 3 | 32² | 14 | 2 | +54=60 | HandleMechBomb | scatter bomb |
| 18472 | 572 | 11 | 32² | 6 | 2 | +54=0 | HandleExplosion | explosion |
| 18572 | 583 | 8 | 32×16 | 18 | 2 | | HandleMechMissile | missile |

(Proc pointers were resolved from TOC globals: cb0 Nut, ca8 PurpleBeam, ca0 PowerBlast, c88 PurpleBall, c80 Spin3Ball, c78 Fire, c70 FireBall, c68 IceBlast, c60 IceCube, c58 IceFist, c50 IceArm, c48 IceColumn, c40 InvBoxGlove, c38 Magnet, d50 DoNothing, c30 NinjaStar, c28 NinjaDecoy, c20 MechBomb, c18 Explosion, c10 MechMissile.)

Visual check of the frames (contact sheets):
* Ed: 188–191 (frames 60–63) are throw poses. 192/193 (frames 64/65) are the dithered "ghost" Ed. 194/195 is the nut (right/left). 196 is the blue vertical beam block. 197 is the small blue orb. 198–201 are the 3-orb cluster animation.
* Speedy: 262/263 (60/61) are the sunglasses dash poses. 264–267 are the flame animation. 268/269 is the fireball right/left.
* Ice: 330/331 is the blast. 332 is the translucent cube. 333 is the arm. 334/335 is the fist R/L. 336 is the column block. 337/338 is the sneak blast.
* Invisible: 399/400 is the white glove. 401/402 is the fireball. 403/404 is the ice ball.
* Ninja: 465–468 (60–63) and 469–472 (64–67) are the facing-R/L "glow" teleport sequences. 473 is the chain. 474/475 is the hook. 476–479 are the star frames. 480/481 is the decoy.
* Mech: 564/565 (60/61) are the firing pose. 566/567 is the fist. 568 is the electric block. 569–571 is the bomb (fuse lit). 572–582 is the explosion (11 frames). 583–586 is the missile facing right, 587–590 facing left.

---

## 1. ED (base 128)

| # | name / keys (code) | trigger effect | player action |
|---|---|---|---|
| 0 | Teleport `pkpu` (3,4,3,5) | action2=13, info5=0, info7=0 | 13 |
| 1 | Machine Gun Nuts `<<>u` (0,0,2,5) | action2=14, info5=0 (AI: only if action2 not in {13,14,15}) | 14 |
| 2 | Atomic Scatter `<p>k>` (0,3,2,4,2) | action2=15, NewPurpleBeam(rect, team, idx, idx) | 15 |
| 3 | Tri Ball `>>pp` (2,2,3,3) | action2=16, NewSpin3Ball(rect, team, idx, idx) | 16 |

Human P1 passes (0,0) as the idx args and P2 passes (1,1).

### Action 13 – Teleport (HandleEd 0xf918)
```
frame = dir==0 ? 64 : 65                       // ghost Ed (cicn 192/193)
if (++info7 > 7) {                             // fires on the 8th tick
  for d of [3,2,1,0] sMakeSparks(left+16, top+16, d, 20, 15, 3, 273, 0, 2, 2)
  o = opp.rect
  rect = {top:o.top, bottom:o.top+32}
  left = (opp.dir==0) ? o.left-24 : o.right-8   // appear BEHIND the opponent, overlapping 8px
  right = left+32
  dir = opp.dir; frame = dir==0 ? 1 : 6
  repeat the 4 spark bursts at the new position
  action2 = OnSurface(rect) ? 2 : 3
}
```
sKeepSpriteOnScreen is not applied during action 13.

### Action 14 – Machine Gun Nuts
```
c = ++info5
if (c < 10) frame = dir==0 ? 60 : 61
else { frame = dir==0 ? 62 : 63; NewNut(rect, dir, team, idx) }
if (c > 20) action2 = (bottom < 768) ? 3 : 2
```
Nuts spawn on ticks 10..21, which is 12 nuts, one per tick.

**NewNut** (0x24b7c):
* rect = Ed.rect inset 12 (8×8), offset by +18 (dir 0) or −18 (dir 1).
* +80 = dir, +42 = team, +44 = owner idx.

**HandleNut** (0x14570), per tick:
* Move x by ±14. frame = dir (0/1).
* If off-world: kill.
* Collision (nut, opp, insets 0,0 / 2,2) →
  * DoDamage(opp, 3, owner).
  * HitA. info2 of the opponent is not touched here.
  * Kill the nut.

### Action 15 – Atomic Scatter (purple beam)
Ed shows frame 64/65 until no sprite with pic 196 or 197 and info3 == Ed.idx remains. Then action2 = bottom<768 ? 3 : 2.

**NewPurpleBeam** (0x24ca8):
* rect = {top:0, bottom:32, left:Ed.left, right:Ed.right}, a column directly above Ed starting at the top of the world.
* +42 team, +44 owner, +46 group = owner idx. +80 = 0 (template), so every beam hit uses the dir-0 HitA branch.

**HandlePurpleBeam** (0x14810). Each segment is a 32×32 block:
```
if (top > 784) { kill every pic-196 sprite with info3==group; return }
state(+64) 0: if hit(opp; insets 0,0/2,2) {DoDamage(opp,10,owner); HitA(d=0)}; state=1
state 1:      NewPurpleBeam2(rect,...)  // new segment at rect offset +32 y (same group)
              same hit test/damage; state=2
state 2:      same hit test/damage (every tick!)
              if collide(segment, ownerRect, 0,0,2,2) {
                 kill all pic-196 segments of group
                 NewPurpleBalls(ownerRect, team, owner, group)
              }
```
* The beam grows down 32 px per segment generation, one per tick at the tip.
* It vanishes when a segment passes y > 784.
* It explodes into balls when it reaches Ed himself.
* An opponent standing in the column takes 10 per overlapping segment per tick.

**NewPurpleBalls** (0x26cd8): 40 balls.
* rect = ownerRect inset 12 (8×8).
* For each ball: vx = rand(30) − 15 (−15..14), vy = rand(8) − 20 (−20..−13).
* Each ball is pre-advanced 5 steps (sMoveSprite 5×(vx,vy)).
* info3 = group.

**HandlePurpleBall** (0x163b4), per tick:
* Move by (vx,vy), then vy += 1 (gravity).
* Off-world: kill.
* Hit (insets 2,2 / 2,2):
  * DoDamage(opp, 10, owner).
  * HitC with (kx,ky) = (ball vx, ball vy). Ball +80 is always 0, so opp.dir = 1 and frame = 34.
  * Kill the ball.

### Action 16 – Tri Ball
Ed shows frame 64/65 until **no pic-198 sprite exists at all** (any owner). Then action2 = bottom<768 ? 3 : 2.

**NewSpin3Ball** (0x25500): 3 sprites, each with rect = Ed.rect (32×32) and +42/+44/+46 = team/owner/group. Velocities:
* (0, −4) up
* (−4, 0) left
* (+4, 0) right

**HandleSpin3Ball** (0x16654):
```
anim: +88=0 so frame cycles 0..3 every tick
t = ++state(+64)
if (t < 8) rect += (vx,vy) else rect -= (vx,vy)   // out 7 steps (28px), back 8 steps (32px)
if (t >= 16) kill   (the hit test still runs this tick)
if hit(opp; insets 2,2/2,2): DoDamage(opp,10,owner); opp.action2=5; HitC(kx=4*vx, ky=4*vy) (opp.dir=1, frame 34)
```
The orb does not die on hit, so it can hit every tick.

---

## 2. SPEEDY (base 202)

| # | name / keys | trigger | action |
|---|---|---|---|
| 0 | Speed By `<>p` (0,2,3) | if action2 ∉ {5,13,14,15}: action2=13, info5=0 | 13 |
| 1 | Hit and Run `<<>k` (0,0,2,4) | same guard, action2=14, info5=0 | 14 |
| 2 | Scorch `<u<>k` (0,5,0,2,4) | same guard, action2=15, info5=0 | 15 |
| 3 | Fire Ball `<<>>s` (0,0,2,2,6) | same guard, NewFireBall(rect, team, idx, dir). Player action unchanged | – |

Each dash below lasts 8 ticks: `if (info5 >= 8) action2 = (bottom<768) ? 3 : 2`. The counter increments first, so 8 moves happen.

### Action 13 – Speed By (HandleSpeedy 0xfef8)
* frame = 60/61 (by dir), info5++.
* Move x ±32 per tick (256 px total).
* No damage.

### Action 14 – Hit and Run
* frame = 60/61, info5++, move x ±30 per tick.
* Then, if collide(oppRect, selfRect, 0,0,0,0) (opp rect read at the start of the tick):
  * DoDamage(opp, 7, self.idx).
  * opp.action2 = 5 (unless dead).
  * dir 0: opp.vx += 10, opp.vy −= 2, opp.dir = 1, frame 23.
  * dir 1: opp.vx −= 10, opp.vy −= 2, opp.dir = 0, frame 22.
  * The frame is set even for the dummy. This can hit on every tick of overlap.

### Action 15 – Scorch
Each tick:
* frame 60/61, info5++.
* NewFire(rect, team, **self.picID** (=202), …) at the current rect, before moving.
* Then move ±32.

The result is 8 flames along the dash path.

> **Bug to keep or fix:** the code passes `lha r6,30(r31)` (picID) as the flame's owner index. The flame's GetOpp and DoDamage therefore get attacker = 202. ChangeScore(202, …) then writes out of range. In JS, credit Speedy's idx.

**NewFire** (0x257e0): rect = Speedy.rect with top += 16 (32×16, bottom half). +42 team, +44 owner(=202).

**HandleFire** (0x168b0):
* anim delay 1, so the frame changes every 2 ticks, cycling 0..3.
* ++state; at 32 → kill (lifetime 32 ticks).
* Stationary.
* Each tick of overlap (insets 2,2/2,2):
  * DoDamage(opp, 1, owner).
  * opp.action2 = 5.
  * opp.vy −= 1, opp.frame = 23, opp.info2 = 0.

### Special 3 – Fire Ball
**NewFireBall** (0x258bc): rect = Speedy.rect (32×32). +42 team, +44 owner, +80 dir.

**HandleFireBall** (0x16a98), shared with Invisible's fireball. Per tick:
* frame = dir (0/1). Move x ±speed (16).
* Trail: 1 spark burst at the back edge, x = left (dir 0) or left+32 (dir 1), y = top+16.
  * Spark dir = opposite of travel. count 2, life 8, speed 5.
  * Color is random 205 or 69 (`sRand(2)`).
* Hit (insets 2,2/2,2):
  * 8 spark bursts at the centre: dirs 0,1,3,2 × colors 205/69, count 3, life 6, speed 5.
  * DoDamage(opp, **20**, owner). HitB (frame 23, no knockback).
  * Kill.
* Off-world: kill.

---

## 3. ICE (base 270)

| # | name / keys | trigger | action |
|---|---|---|---|
| 0 | Ice Blast `>>pu` (2,2,3,5) | NewIceBlast(rect, team, idx, dir, idx) | – |
| 1 | Ice Fist `<<>k` (0,0,2,4) | NewIceFist(rect, team, idx, dir, idx) | – |
| 2 | Ice Column `pku` (3,4,5) | only if OnSurface(rect) and action2≠5: NewIceColumn(rect, a, b), action2=15, info5=0 | 15 |
| 3 | Sneak Attack `ps^` (3,6,1) | NewIceBlast2(rect, team, idx, dir, idx) | – |

* The AI path of special 2 also calls ClearPattern1, which clears P1's key buffer (a quirk).
* NewIceColumn args: P1 = (0,0), P2 = (1,0), AI = (idx,idx). The 2nd arg+1 is the segment's starting level (see below).

### Ice Blast / Invisible Ice Ball / Sneak Attack share HandleIceBlast (0x16fa4)
Spawners:
* **NewIceBlast** (0x2606c): rect = Ice.rect. +42 team, +44 owner, +46 = owner idx, +80 dir. pic 330, speed 14.
* **NewInvIceBall** (0x2684c): identical but pic 403.
* **NewIceBlast2** (0x26938), sneak attack: pic 337. top/bottom = Ice's.
  * If Ice.dir == 0: left = 1024, right = 1056, +80 = 1. It enters from the right edge moving left.
  * Else: left = −32, right = 0, +80 = 0. It enters from the left edge moving right.
  * It flies from the edge Ice is facing, back toward Ice, and hits the opponent from behind.

HandleIceBlast per tick:
* frame = dir. Move ±14.
* Trail spark at the back edge (as fireball), color random 30 or 273.
* Hit test: collide(blast inset (2,6), opp inset (2,2)). On hit:
  ```
  8 spark bursts at centre (dirs 0,1,3,2 × colors 30/273, count 3, life 6, speed 5)
  target = opp
  if (opp.action1 == 18) target = self.info3   // opponent already frozen → the SHOOTER gets frozen instead
  DoDamage(target, 10, owner)
  target.info4 = target.frame; target.info2 = 0
  NewIceCube(target)
  kill blast
  target.info7 = 150      // freeze duration (ticks). HandlePlayer2 counts it down
  target.action1 = 18 (frozen); target.action2 = 2
  ```
* Off-world: kill.

**NewIceCube(target)** / **HandleIceCube** (0x174dc):
* pic 332. +42 = target idx.
* Every tick it copies the target's rect to itself. It dies when target.action1 ≠ 18.
* It runs in the 2nd handler pass, after players, so it sits exactly on the player.

### Ice Fist
**NewIceFist** (0x26fbc): rect = Ice.rect offset ±32 (in front). +42 team, +44 owner, +46 = owner, +80 dir. Speed 32.

**HandleIceFist** (0x17558):
```
if (info7 == 0) info7 = 1                    // first tick: no movement
else {
  if (info5 < 3) NewIceArm(rect, group)       // leave a pic-333 arm block (info3=group) at the current spot
  if (info5 >= 4) dir ^= 1                    // temporarily reverse for the move
  rect.x += dir==0 ? +32 : -32
  if (info5 >= 4) dir ^= 1                    // restore (frame keeps facing)
  frame = dir; info5++
}
if (info5 >= 9) kill
if (info5 >= 3) kill every pic-333 sprite with info3==group that intersects the fist (0 insets)
if hit(fist inset 2, opp inset 2):
   HitC(kx = dir==0 ? +20 : -20, ky = -5) (opp.dir faces the fist, frame 34/35, info2 = 0)
   DoDamage(opp, 15, owner); opp.action2 = 5; opp.info2 = 0
```
The fist does not die on hit and may hit on consecutive ticks.

Fist x relative to Ice.left (dir 0), tick by tick:
| tick | x | event |
|---|---|---|
| 1 | +32 | (no move) |
| 2 | +64 | arm left at 32 |
| 3 | +96 | arm left at 64 |
| 4 | +128 | arm left at 96 |
| 5 | +160 | |
| 6 | +128 | |
| 7 | +96 | eats arm 96 |
| 8 | +64 | eats arm 64 |
| 9 | +32 | eats arm 32 |
| 10 | +0 | killed |

The arm (pic 333) uses HandleIceArm, which is an empty function.

### Ice Column (player action 15, HandleIce 0x10350)
* Player:
  * `++info5`. While info5 ≤ 7, rect.y −= 32 (rises 224 px in 7 ticks). No frame is set.
  * When info5 > 7: vx = 0, vy = −10, action2 = 3 (launched upward, then falls).
* **NewIceColumn(rect, group, lvl)** (0x271a4): pic 336 at Ice's rect. +46 = group, +58 = lvl+1.
* **HandleIceColumn** (0x179a8):
  ```
  state 0 → 1
  state 1: if (s58 < 7) NewIceColumn2(rect, group, s58)   // new block 32px higher, s58+1
           state = 2
  state 2: if (++info7 > 50) kill every pic-336 sprite with info3==group
  ```
* The column has 7−(lvl) blocks: P1/P2 get 7 blocks, AI slot k gets 7−k. It grows one block per 2 handler ticks.
* The whole column disappears about 52 ticks after the first block.
* It does no damage and is not a platform (OnSurface only checks the level platform table).

### Sneak Attack
See IceBlast2 above: same freeze, 10 damage, speed 14.

---

## 4. INVISIBLE (base 339)

| # | name / keys | trigger | action |
|---|---|---|---|
| 0 | Toggle Visibility `<^<>p` (0,1,0,2,3) | action2=13, info5=**11** | 13 |
| 1 | Boxing Glove `<<>>u` (0,0,2,2,5) | NewInvBoxGlove(rect, team, idx, dir) | – |
| 2 | Fire Ball `<<>>p` (0,0,2,2,3) | NewInvFireBall(rect, team, idx, dir) | – |
| 3 | Ice Ball `<<>>k` (0,0,2,2,4) | NewInvIceBall(rect, team, idx, dir, idx) | – |

The AI path of special 3 tests `sGetSpriteAction2(1) != 5` (literal slot 1), a quirk.

### Action 13 – Toggle Visibility (HandleInvisible 0x104e0)
```
self.s96 = 1                // "invisible" flag. Now HandlePlayer stops forcing doDraw=1
if (--info5 <= 0) action2 = 3
self.doDraw(+70) ^= 1        // flicker
```
* 11 ticks with an odd number of toggles. Starting visible, the player ends **invisible** (doDraw=0), and stays invisible while s96=1.
* Using the move again while invisible flickers 11 times and ends visible.
* HandlePlayer2 restores doDraw=1 and s96=0 whenever the player is hit (action2 5) or frozen (action1 18).
* HandleAI reads s96 (another spec covers it).
* No frame is set; the normal frames are used. Being invisible does not affect collision.

### Boxing Glove (also Mech's Power Fist) – HandleInvBoxGlove (0x17adc)
* NewInvBoxGlove: rect = owner rect. +42/+44/+80. pic 399, speed **12**.
* NewMechBoxGlove: same, pic 566, speed **15**.

Per tick:
* frame = dir. Move ±speed.
* If hit (insets 2,2/2,2):
  * DoDamage(opp, 2, owner). opp.action2 = 5. opp.frame = 23.
  * **Push**: sMoveSprite(opp, ±(speed−2), 0).
  * opp.info2 = 0.
* The glove keeps flying. It carries the opponent along, hitting every tick, until it leaves the world (then killed).

### Fire Ball
NewInvFireBall: pic 401, speed 16, HandleFireBall. Same as Speedy's: 20 damage, sparks 205/69.

### Ice Ball
NewInvIceBall: pic 403, speed 14, HandleIceBlast. Same freeze and backfire rules as Ice Blast.

---

## 5. NINJA (base 405)

| # | name / keys | trigger | action |
|---|---|---|---|
| 0 | Chain Grab `<<<>u` (0,0,0,2,5) | only if OnSurface: action2=13, NewMagnet(rect, team, idx, dir) | 13 |
| 1 | Random Teleport `<pkkp` (0,3,4,4,3) | action2=14, **action1=14**, info5=0, frame = dir==0 ? 60 : 64 | 14 |
| 2 | Ninja Stars `<<<k<` (0,0,0,4,0) | NewNinjaStars(rect, team, idx, dir) | – |
| 3 | Decoy `ppk<<` (3,3,4,0,0) | only if OnSurface: NewNinjaDecoy(idx); action2=15; r = rect of **slot 1** (P2 uses slot 0, i.e. the opponent in 1v1); r.top=168, r.bottom=200; info7=0; self.rect = r | 15 |

* The key codes come from CheckMoves1 (the docs give stars as `>>>k>` and decoy as `>>ppk`). Mirrored variants are accepted.
* The action1=14 write in special 1 is never reset by HandleNinja. Its effect is UNSURE (normally 2; HandlePlayer2 resets it to 2 on hurt).

### Chain Grab – NewMagnet (0x2640c) / HandleMagnet (0x17cec)
* NewMagnet:
  * rect = Ninja.rect inset (0,12) → 32×8 at mid-height, then offset ±8.
  * +42 team, +44 = +46 = owner, +80 dir, +62 (phase) = 0. pic 474 (frames 474/475), speed 16.

Per tick:
```
own = owner.rect; o = opp.rect
if (phase(+62) == 0) {                         // extending
   if (info4 == 0) { NewChain(rect, group); info4 = 1 } else info4 = 0   // a link every 2nd tick (pic 473, DoNothing)
   rect.x += dir==0 ? 16 : -16; frame = dir
   if (!onScreen || collide(hook, o, 0)) {
      phase = 1
      if (collide(hook, o, 0)) { info7 = 1 /*grabbed*/; info6 = oppIdx }
   }
} else {                                       // retracting
   if (speed > 0) speed = -speed              // -16
   rect.x += dir==0 ? speed : -speed; frame = dir
   kill every pic-473 link with info3==group overlapping the hook
   if (collide(own inset (8,0), hook inset (8,0))) { kill hook; owner.action2 = 2 }
   if (info7) {                                // drag the victim
      r = hook.rect inset (0,-12) (back to 32 tall) offset ±16 in dir
      setRect(info6, r)
      opp.info4 = opp.frame; opp.info2 = 0
      opp.action1 = 18 (frozen); opp.action2 = 2
      victim.info7 = 90                         // freeze timer, refreshed every tick while dragged
   }
}
if (!OnSurface(own, owner)) { kill all links of group; kill hook }   // cancelled if Ninja leaves the ground
```
* **No damage.** The victim is pulled to Ninja and is frozen for 90 ticks after release.
* If the hook is cancelled (Ninja airborne), Ninja's action2 is not reset here. UNSURE what then ends action 13.

### Action 14 – Random Teleport (HandleNinja 0x10670)
```
self.s88 = 3                         // anim delay → frame step every 4 ticks
if (info5 == 0) {                    // fade out
   if (++s86 > s88) { frame++; s86 = 0 }
   if (frame == 63 || frame == 67) {
      x = sRand(992); y = sRand(736); rect = {left:x, top:y, right:x+32, bottom:y+32}
      info5 = 1
   }
} else {                             // fade in
   if (++s86 > s88) { frame--; s86 = 0 }
   if (frame == 60 || frame == 64) { action2 = 3; vx = 0; vy = 0 }
}
```
* Frames 60→63 (facing right) or 64→67 (facing left): Ninja brightens into a white glow, teleports, then fades back.
* About 12 ticks out and 12 ticks in. The player then falls from a random spot.

### Ninja Stars – NewNinjaStars (0x26540) / HandleNinjaStar (0x181fc)
* 3 stars, pic 476 (4 frames, change every 2 ticks), speed 8.
* rect = Ninja.rect inset 8 (16×16), offset ±8.
* vx = ±8 for all three. vy = **−3, 0, −1**. No gravity (straight lines).
* Per tick: move by (vx,vy).
* Hit (insets 2,2/2,2): DoDamage(opp, 15, owner), HitB (frame 23, info2 = 0), kill.
* Off-world: kill.

### Action 15 – Decoy (HandleNinja 0x1078c)
* **NewNinjaDecoy(idx)** (0x26e5c):
  * pic 480 (frames 480/481) at Ninja's rect. frame = Ninja.dir. +46 = owner.
  * The camera follows the decoy: sSetCameraUp(decoy, 480, 32) for slot 0, or sSetCameraUp2 for slot 1 in 2-player.
* Player per tick:
  ```
  if (++info7 <= 90) rect = {0,0,0,0}     // hidden and untouchable (zero-size rect)
  else { rect = opp.rect; action2 = 3; vx = 0; vy = -18 }   // pops up out of the opponent
  ```
* **HandleNinjaDecoy** (0x183d4):
  * While info0 == 0: wait until OnSurface(owner.rect). Then move the camera back to the owner and set info0 = 30.
  * Then count info0 down to 0 → kill.
  * No collision or damage.

---

## 6. MECH (base 504)

All four specials:
* If action2 ≠ 3 (not airborne): action2 = 13, info5 = 0.
* Then spawn the projectile. When airborne, it fires without the pose.
* AI special 0 is skipped entirely while airborne.

| # | name / keys | spawn |
|---|---|---|
| 0 | Power Fist `<<>>u` (0,0,2,2,5) | NewMechBoxGlove(rect, team, idx, dir) |
| 1 | Electric Blast `<<<>s` (0,0,0,2,6) | NewPowerBlast(rect, team, idx, dir) |
| 2 | Scatter Bomb `<<p^` (0,0,3,1) | NewMechBombs(rect, team, idx, dir) |
| 3 | Missile `<>>k` (0,2,2,4) | NewMechMissile(rect, team, idx, dir) |

### Action 13 (HandleMech 0x10964)
* frame 60/61 (by dir), ++info5.
* When info5 > 15 → action2 = 2 (16 ticks).

### Power Fist
Uses HandleInvBoxGlove with pic 566 and speed 15. Pushes the opponent 13 px per tick at 2 damage per tick.

### Electric Blast – NewPowerBlast (0x24d98) / HandlePowerBlast (0x14ee0)
* rect = Mech.rect offset ±25.
* +42 team, +44 owner, **+46 group = the dir argument**. Quirk: two blasts facing the same way share a group.
* +80 = owner dir. +54 armed = 1. pic 568.

Per tick:
```
if (right > 1056 || left < -32) { kill all pic-568 with info3==group; return }
state 0: if hit(seg, opp inset 2) && armed { DoDamage(opp,25,owner); set info7(+54)=0 on all group segments; HitA(d=+80) }; state=1
state 1: NewPowerBlast2(rect, team, owner, group, dir, armed)   // next segment ±32 further
         same hit test; state=2
state 2: same hit test (each tick, but only while armed)
```
* The beam grows 32 px per tick across the screen and vanishes when the tip passes the world edge.
* It hits for 25 **once per beam**.

### Scatter Bomb – NewMechBombs (0x27368) / HandleMechBomb (0x184f4)
* 5 bombs at Mech.rect (32×32). pic 569, 3 frames, frame every 3 ticks.
* vx = ±(rand(4)+3) (3..6, in facing dir). vy = rand(14) − 7 (−7..6).
* The code computes a 6-step pre-offset rect but never uses it (dead code).
* Fuse info7 = 60.

Per tick:
```
rect += (vx,vy); vy += 1
anim frames 0..2
if (OnSurface(rect, selfIdx) || bottom > 768 || top < 0) vy = trunc(vy * -0.75)   // bounce
if (right > 1024 || left < 0) vx = -vx
if (--info7 <= 0) { kill; NewExplosion(rect,team,owner) ×2 }
```
* Bombs never touch the opponent themselves.
* Up to 10 explosions per move (15 each).

### Explosion – NewExplosion (0x27f80) / HandleExplosion (0x18698)
* pic 572, 11 frames, frame every 3 ticks, so it dies after 33 ticks (when frame ≥ n).
* vx = rand(12) − 6 (−6..5). vy = rand(6) − 12 (−12..−7).
* Plays **sound 17** on creation.

Per tick:
* Move, then vy += 1.
* While not yet used (info7 == 0) and hit (insets 2,2/2,2):
  * DoDamage(opp, 15, owner).
  * opp.vx += rand(15) − 7, opp.vy −= 12, opp.dir = 1.
  * If not dead and not dummy: frame 34, action2 = 5.
  * opp.info2 = 0. info7 = 1 (one hit per explosion).

### Missile – NewMechMissile (0x274f0) / HandleMechMissile (0x188ac)
* rect = Mech.rect with top += 8, bottom −= 8 (32×16).
* pic 583, speed 18. Frames 0..3 when dir 0, 4..7 when dir 1, frame every 3 ticks. Straight line, no homing.
* Per tick: move ±18. Off-world: kill.
* Hit (insets 2,2/2,2): grow the rect 8 px up and down (32×32), NewExplosion there, kill the missile. The damage comes from the explosion (15).

---

## 7. JS sketch (generic projectile helper)
```js
function hitOpp(p, opp, inset=[2,2,2,2]) {
  return rectsIntersect(inset(p.rect, inset[0], inset[1]), inset(opp.rect, inset[2], inset[3])); // touching edges = no hit
}
function hitA(opp, d) { // HitA
  if (opp.action2 !== 17) opp.action2 = 5;
  if (d === 0) { opp.vx += 1; opp.vy -= 1; opp.dir = 1; if (opp.action2!==17 && opp.pic!==500) opp.frame = 23; }
  else         { opp.vx -= 1; opp.vy -= 1; opp.dir = 0; if (opp.action2!==17 && opp.pic!==500) opp.frame = 22; }
}
function freeze(target, ticks) { target.info4 = target.frame; target.info2 = 0; target.action1 = 18; target.action2 = 2; target.info7 = ticks; }
```

## 8. Quirks and UNSURE points (fidelity notes)
* Speedy's Scorch flames use owner = picID 202 (see 2).
* The AI path of Ice Column calls ClearPattern1. The AI path of Invisible's Ice Ball tests slot 1's action.
* Ninja Decoy reads slot 1's rect (slot 0 for P2), but that rect is overwritten by HandleNinja on the next tick anyway.
* Electric Blast group id = direction (0/1), not the owner.
* Ice-column height depends on the lvl arg: AI slot k gets 7−k blocks.
* No invulnerability exists. Beams, gloves, flames, fist and tri-ball do damage on every tick of overlap. The exceptions are Electric Blast (once per beam) and explosions (once each).
* The time scale per tick and gravity/friction for players in actions 13–16 (HandlePlayer/HandlePlayer2) belong to the player-physics spec. HandleX does not move the player except where stated. UNSURE whether HandlePlayer2 applies gravity during actions 13–16.
* No special-specific sounds exist besides DoDamage's random 3–7 and the explosion's 17 (HandlePlayer has 2 sPlaySound calls, not analysed here).
