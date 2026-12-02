# Squirrel Kombat: input, normal moves, combos, special-move detection and dispatch

Sources: sDefaultKeys @0x41ac, sCheckKey @0x3d08, sGetKey @0x4b98, sGetKeyChar @0x4bd0, RecordKey1/2 @0x4e88/0x4f04,
CheckPattern1/2 @0x4f80/0x505c, ClearPattern1/2 @0x5138/0x519c, InitKeyRecorder @0x5200, sCheckKeyDown @0x5260,
CheckMoves1 @0x62f0, CheckMoves2 @0x85e4, InitSpecialMoves @0x35bf0, EvalSpecialMove @0x360a4, DoSpecialMove @0x36158,
HandleAI @0x34dfc (special-move part only), SetPercents @0x35ba4, HandleTutorial @0x379a8 (move names).

## 0. Sprite fields used here (sprite array base = TOC-17836, 100 bytes per sprite, P1 = sprite 0, P2 = sprite 1)

| offset | accessor | meaning |
|---|---|---|
| +36 | sSetSpritePath(spr, dx, dy) writes dy here | vertical velocity (jump sets -17) |
| +38 | sSetSpritePath writes dx here | horizontal velocity |
| +40+2*i | sGet/SetSpriteInfo(spr, i, v) | "info" slots 0..; info[1] (+42) is passed to every projectile constructor (UNSURE meaning; team/colour/owner tag), info[3] (+46), info[4] (+48) zeroed by Power Slam, info[5] (+50) / info[7] (+54) are per-special counters reset to 0 (Invisible sets info5=11, George Fart sets info5=10) |
| +62 | sGet/SetSpriteAction1 | "movement" state: 1 = walk, 2 = (set by P2 fly-cancel bug, see below), 14 = Ninja teleport, 18 = frozen/locked (all input ignored), 20 = fly down, 21 = fly up |
| +64 | sGet/SetSpriteAction2 | "pose/attack" state (table in section 3) |
| +80 | sGet/SetSpriteDirection | facing: 0 = facing right, 1 = facing left |

sSetSpriteAction2 side effect: if new value == 5 and Action1 == 18 then Action1 := 2 (being hit releases the freeze).

## 1. Key bindings (sDefaultKeys, called by SetKeysDefault)

Prefs hold 14 (char, MacVirtualKeyCode) byte pairs at prefs+812. `sGetKey(i)` = byte prefs[813+2i] (virtual keycode); `sGetKeyChar(i)` = prefs[812+2i] (display char). Control index i (0..6 = P1, 7..13 = P2):

| idx P1/P2 | control | P1 default (char, Mac vk) | P2 default (char, Mac vk) | JS `KeyboardEvent.code` |
|---|---|---|---|---|
| 0 / 7 | Left (<) | 'A', 0 | '4', 86 (keypad 4) | KeyA / Numpad4 |
| 1 / 8 | Jump (^) | 'W', 13 | '8', 91 (keypad 8) | KeyW / Numpad8 |
| 2 / 9 | Right (>) | 'D', 2 | '6', 88 (keypad 6) | KeyD / Numpad6 |
| 3 / 10 | Punch (p) | 'S', 1 | '5', 87 (keypad 5) | KeyS / Numpad5 |
| 4 / 11 | Kick (k) | 'E', 14 | '9', 92 (keypad 9) | KeyE / Numpad9 |
| 5 / 12 | Uppercut (u) | ' ', 49 (space) | '0', 82 (keypad 0) | Space / Numpad0 |
| 6 / 13 | Spin kick (s) | 'Q', 12 | '7', 89 (keypad 7) | KeyQ / Numpad7 |

DITL 134 (key config dialog) labels: Left, Jump, Right, Punch, Kick, Uppercut, Spin. There is NO separate down key; Punch doubles as "down" while flying.

The value recorded in the pattern buffer is the control index 0..6 (P2 subtracts 7): 0 '<', 1 '^', 2 '>', 3 'p', 4 'k', 5 'u', 6 's'.

`sCheckKey(vk)`: GetKeys KeyMap, `(keymap[vk>>3] >> (vk&7)) & 1` (level-triggered, polled once per game frame; no key-down events used).

Global hot keys checked at the top of sCheckKeyDown every frame:
- vk 55 (Cmd) + vk 12 (Q): sQuit(), SetGoToSelection(666) (quit app).
- vk 53 (Esc): sQuit(), SetGoToSelection(1) (back to selection screen).
- vk 113 (F15/Pause) or vk 35 ('P'): pause: draw PICT 9000 into rect left 240, top 218, right 400, bottom 263; sWaitPause(); add paused ticks to the round timer (AddToDestTime).

## 2. Per-frame input handling (sCheckKeyDown, called from sRun)

Pseudo-code for player P (P1 uses sprite 0, keys 0..6, RecordKey1/CheckMoves1; P2 only if GetNumPlayers()==2, sprite 1, keys 7..13). Keys are checked in this fixed order each frame and all held keys act.

```js
function playerInput(p) {
  const s = spr[p], ch = chosenChar[p];
  if (s.action2 === 17) return;                       // dead/KO: no input, no CheckMoves
  if (ch === NINJA && s.action2 === 13) return;       // Ninja chain-grab in progress
  if (s.action1 === 18) return;                       // frozen (e.g. stasis)
  let anyKey = false;
  // JUMP (idx 1)
  if (key(1)) {
    if (![3,5,9,11,12].includes(s.action2) && (onSurface(s.rect, p) || s.action2 === 19)) {
      if (s.action2 === 7) {                           // uppercut -> POWER SLAM
        playSound(8 + rand(7)); s.action2 = 9; s.info[3] = 0; s.info[4] = 0; setPath(s, 0, 0);
      } else if (s.action2 === 2) {                    // standing -> JUMP
        playSound(2); s.action2 = 3; setPath(s, 0, -17); // dx=0, dy=-17
      } else if (s.action2 === 14 && ch === SUPER) s.action2 = 2;   // cancel Chase
      else if (s.action2 === 19) s.action1 = 21;       // flying: go up
    }
    anyKey = true; recordKey(p, 1);
  }
  // LEFT (idx 0)
  if (key(0) && s.action1 !== 18) {
    if (s.dir !== 1) s.dir = 1; else s.action1 = 1;    // first press only turns, then walks
    anyKey = true; recordKey(p, 0);
  }
  // RIGHT (idx 2)  (P1 code tests sGetSpriteAction1(10) here: a bug, effectively always true)
  if (key(2) && s.action1 !== 18) {
    if (s.dir !== 0) s.dir = 0;
    s.action1 = 1;                                     // asymmetry: right always walks immediately
    anyKey = true; recordKey(p, 2);
  }
  // PUNCH (idx 3)
  if (key(3)) {
    if (s.action2 === 2) s.action2 = 4;                // punch
    else if (s.action2 === 7) s.action2 = 10;          // uppercut -> THROW
    else if (s.action2 === 19) s.action1 = 20;         // flying: go down
    else if (s.action2 === 14 && ch === SUPER) s.action2 = 2;
    anyKey = true; recordKey(p, 3);
  }
  // KICK (idx 4)
  if (key(4)) {
    if (s.action2 === 2) s.action2 = 6;                // kick
    else if (s.action2 === 3) { s.action2 = 11; playSound(8 + rand(7)); } // FLYING SIDE KICK
    else if (s.action2 === 19) (p === 0 ? s.action2 = 2 : s.action1 = 2); // stop flying (P2 bug)
    else if (s.action2 === 14 && ch === SUPER) s.action2 = 2;
    anyKey = true; recordKey(p, 4);
  }
  // UPPERCUT (idx 5)
  if (key(5)) {
    if (s.action2 === 2) s.action2 = 7;                // uppercut
    else if (s.action2 === 19) (p === 0 ? s.action2 = 2 : s.action1 = 2);
    else if (s.action2 === 14 && ch === SUPER) s.action2 = 2;
    anyKey = true; recordKey(p, 5);
  }
  // SPIN KICK (idx 6)
  if (key(6)) {
    if (s.action2 === 2) s.action2 = 8;                // spin kick
    else if (s.action2 === 3) { s.action2 = 12; playSound(8 + rand(7)); } // JUMP SPIN KICK
    else if (s.action2 === 19) (p === 0 ? s.action2 = 2 : s.action1 = 2);
    else if (s.action2 === 14 && ch === SUPER) s.action2 = 2;
    anyKey = true; recordKey(p, 6);
  }
  if (!anyKey) lastKey[p] = -1;
  checkMoves(p);                                       // CheckMoves1/2 every frame
}
```
Notes:
- `rand(n)` = sRand: `(Random() & 0x7fff) % n`. Sound indices 2 (jump) and 8..14 (attack grunts) are sPlaySound indices (map to snd ids per the sound spec).
- "push or hold": because input is level-triggered, holding Punch re-enters action 4 every time the sprite returns to action 2.
- Left/Right do nothing to action2; they only set facing and Action1=1 (walking). Whatever resets Action1 to 0 lives in the per-character Handle* code (not here). Walking keys are also honoured in the air ("To move while in the air hold the walk keys").
- P2 bugs to reproduce (or fix): Kick/Uppercut/Spin while flying (19) set Action1=2 instead of Action2=2, so P2 cannot leave fly mode with these keys.

## 3. Action2 values (sprite +64) relevant to input

| action2 | name | entered by |
|---|---|---|
| 2 | idle/standing (ready) | - |
| 3 | jump (airborne) | Jump from 2, vy=-17 |
| 4 | punch | Punch from 2 |
| 5 | hit/hurt (blocks all specials and Jump) | damage code |
| 6 | kick | Kick from 2 |
| 7 | uppercut | Uppercut from 2 |
| 8 | spin kick | Spin from 2 |
| 9 | Power Slam (combo) | Jump while in 7 (on surface); velocity zeroed, info3=info4=0 |
| 10 | Throw (combo) | Punch while in 7 |
| 11 | Flying Side Kick (combo) | Kick while in 3 |
| 12 | Jump Spin Kick (combo) | Spin while in 3 |
| 13..16 | special-move animations (per character, table below) | CheckMoves/DoSpecialMove |
| 17 | dead / KO: no input | - |
| 19 | Super Squirrel Fly | Super special p<>k^ |

The 4 normal moves = Punch(4), Kick(6), Uppercut(7), Spin Kick(8). The 4 combo moves (names from HandleTutorial strings):
- Throw: Uppercut then Punch -> 10 ("To execute a throw push 'u' to uppercut and then push 'p'").
- Power Slam: Uppercut then Jump -> 9 ("Use the Power Slam to attack from below").
- Flying Side Kick: Jump then Kick -> 11.
- Jump Spin Kick: Jump then Spin -> 12.
The tutorial (HandleTutorial) builds these hints from sGetKeyChar of key indices 5+3 (P2: 12+10), 5+1 (12+8), 1+6 (8+13), 1+4 (8+11).

## 4. Key-sequence recorder

Per player: ring buffer `buf[5]` of shorts (P1 at TOC-18040, P2 at TOC-18030), write index `pos` (P1 TOC-18014, P2 TOC-18016), `lastKey` (P1 TOC-28846, P2 TOC-28842).

```js
function recordKey(p, k) {               // RecordKey1/2
  if (k === lastKey[p]) return;          // de-dupe consecutive identical keys only
  buf[p][pos[p]] = k; pos[p] = (pos[p] + 1) > 4 ? 0 : pos[p] + 1;  // (stores then increments; wraps after 4)
  lastKey[p] = k;
}
function clearPattern(p) { buf[p].fill(-1); pos[p] = 0; }          // ClearPattern1/2 (lastKey untouched)
function initKeyRecorder() { clearPattern(0); lastKey[0] = -1; clearPattern(1); lastKey[1] = -1; }
function checkPattern(p, pat /*len n<=5*/) {                        // CheckPattern1/2(k1..k5, n)
  for (let start = 0; start < 5; start++) {
    let ok = true;
    for (let i = 0, j = start; i < pat.length; i++, j = (j + 1) % 5)
      if (buf[p][j] !== pat[i]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}
```
Semantics / quirks (faithful):
- NO time window: entries never expire. The buffer is cleared only on a successful special (ClearPattern, done before the "hurt" check, so a special attempted while action2==5 is consumed and lost), and by InitKeyRecorder (called from OpenSelection and twice in HandleDeadPlayer, i.e. new match/round).
- Holding a key does not repeat it. A key repeats in the buffer only if a different key was recorded in between or a frame passed with no key held (`lastKey=-1`). So "<<" requires release-press of left.
- Holding two keys at once records both every frame alternately (A,B,A,B...) since each differs from the last recorded.
- The match tests all 5 rotations, not just the most recent n keys; a pattern can match anywhere in the ring including a wrap-around that is not chronological (e.g. after 6 keys, slots read F,B,C,D,E from start 0). Reproduce by porting the loop literally.
- Left/right are recorded as absolute directions. Facing is NOT used: every arrowed pattern is tested twice, as written and with all '<' and '>' swapped; either matches. Patterns without arrows are tested once.
- Order matters: per character the specials are tested in the order below, first match wins; only one special per frame.

## 5. Special move table (CheckMoves1 for P1; CheckMoves2 identical for P2 with sprite 1 / player 1)

Character index = GetChosenChar(p) (0 Ed, 1 Speedy, 2 Ice, 3 Invisible, 4 Ninja, 5 Mech, 6 Kathy, 7 George, 8 Philbert, 9 Super, 10 Corpse, 11 Muskrat; Dummy has no specials). "mv" = move index used by DoSpecialMove/EvalSpecialMove (= test order). Pattern shown as stored (first variant); "mirror" = second variant with < and > swapped. All moves first require `action2 != 5` (not hurt) unless noted. `rect` = the player's current sprite rect (Rect by value: top,left,bottom,right), `info1` = sprite info[1] (+42), `pl` = player 0/1, `dir` = sprite +80.

Common projectile call shape: `NewX(rect, info1, pl, dir[, pl])`. Where the asm passes 0 in the dir slot that is noted.

| ch | mv | name (docs) | stored pattern (key idx) | doc pattern | extra gates | effect |
|---|---|---|---|---|---|---|
| Ed 0 | 0 | Teleport | `pkpu` [3,4,3,5] (no mirror) | pkpu | - | action2=13, info5=0, info7=0 (P2: info5 only) |
| Ed | 1 | Machine Gun Nuts | `<<>u` [0,0,2,5] / mirror | <<<>u (doc differs) | - | action2=14, info5=0 (P2 also info7=0) |
| Ed | 2 | Atomic Scatter | `<p>k>` [0,3,2,4,2] / mirror | <p>k> | - | action2=15; NewPurpleBeam(rect, info1, pl, pl) |
| Ed | 3 | Tri Ball | `>>pp` [2,2,3,3] / mirror | >>pp | - | action2=16; NewSpin3Ball(rect, info1, pl, pl) |
| Speedy 1 | 0 | Speed By | `<>p` [0,2,3] / mirror | <>p | action2 not in {13,14,15} | action2=13, info5=0 |
| Speedy | 1 | Hit and Run | `<<>k` / mirror | <<>k | not in {13,14,15} | action2=14, info5=0 |
| Speedy | 2 | Scorch | `<u<>k` [0,5,0,2,4] / mirror | <u<>k | not in {13,14,15} | action2=15, info5=0 |
| Speedy | 3 | Fire Ball | `<<>>s` / mirror | <<>>s | P1 only: not in {13,14,15} | NewFireBall(rect, info1, pl, dir) (no action change) |
| Ice 2 | 0 | Ice Blast | `>>pu` / mirror | >>pu | - | NewIceBlast(rect, info1, pl, dir, pl) |
| Ice | 1 | Ice Fist | `<<>k` / mirror | <<>k | - | NewIceFist(rect, info1, pl, dir, pl) |
| Ice | 2 | Ice Column | `pku` [3,4,5] | pku | OnSurface(rect,pl) | NewIceColumn(rect, pl, 0); action2=15, info5=0 |
| Ice | 3 | Sneak Attack | `ps^` [3,6,1] | ps^ | - | NewIceBlast2(rect, info1, pl, dir, pl) |
| Invisible 3 | 0 | Toggle Visibility | `<^<>p` [0,1,0,2,3] / mirror | <^<>p | - | action2=13, info5=11 |
| Invisible | 1 | Boxing Glove | `<<>>u` / mirror | <<>>u | - | NewInvBoxGlove(rect, info1, pl, dir) |
| Invisible | 2 | Fire Ball | `<<>>p` / mirror | <<>>p | - | NewInvFireBall(rect, info1, pl, dir) |
| Invisible | 3 | Ice Ball | `<<>>k` / mirror | <<>>k | P1 bug: tests sprite 1's action2!=5 (opponent) | NewInvIceBall(rect, info1, pl, dir, pl) |
| Ninja 4 | 0 | Chain Grab | `<<<>u` / mirror | <<<>u | OnSurface | action2=13; NewMagnet(rect, info1, pl, dir) |
| Ninja | 1 | Random Teleport | `<pkkp` [0,3,4,4,3] / `>pkkp` | <pkkp | - | action2=14, action1=14, info5=0, frame = (dir==0 ? 60 : 64) (sSetSpriteFrame) |
| Ninja | 2 | Ninja Stars | `<<<k<` / `>>>k>` | >>>k> | - | NewNinjaStars(rect, info1, pl, dir) |
| Ninja | 3 | Decoy | `ppk<<` [3,3,4,0,0] / `ppk>>` | >>ppk (doc differs) | OnSurface | NewNinjaDecoy(pl); action2=15; r = opponent rect; r.top=168, r.bottom=200; info7=0; setSpriteRect(self, r) (Ninja jumps to opponent's x on the ground line) |
| Mech 5 | 0 | Power Fist | `<<>>u` / mirror | <<>>u | - | if action2!=3: action2=13, info5=0; always NewMechBoxGlove(rect, info1, pl, dir) |
| Mech | 1 | Electric Blast | `<<<>s` / mirror | <<<>s | - | same gate; NewPowerBlast(rect, info1, pl, dir) |
| Mech | 2 | Scatter Bomb | `<<p^` / `>>p^` | >>p^ | - | same gate; NewMechBombs(rect, info1, pl, dir) |
| Mech | 3 | Missile | `<>>k` / `><<k` | <>>k | - | same gate; NewMechMissile(rect, info1, pl, dir) |
| Kathy 6 | 0 | Sonic Scream | `<kk>` / `>kk<` | <kk> | action2 != 3 (ground only) | action2=13, info5=0 |
| Kathy | 1 | Tri-Heart Stasis | `>>p>k` / mirror | >>p>k | - | NewTriHeart(rect, info1, pl, dir) |
| Kathy | 2 | Heart Bomb | `>>upk` / `<<upk` | <<upk | - | NewHeartBomb(rect, info1, pl) |
| Kathy | 3 | Flower Power | `>>sk` / `<<sk` | >>s> (doc differs) | - | NewFlower(rect, info1, pl, dir) |
| George 7 | 0 | Drive By | `<>pku` / `><pku` | <>pku | action2 != 3 | action2=13 |
| George | 1 | Paralyzing Fart | `supk>` [6,5,3,4,2] / `supk<` | supk> | - | NewFart(rect, info1, pl, dir); then if action2!=3: info5=10, action2=14 |
| George | 2 | Cane Throw | `<>kp` / mirror | <>kp | - | NewCane(rect, info1, pl, dir) |
| George | 3 | False Teeth | `>>p><` / `<<p<>` | <<p<> | - | NewTeeth(rect, info1, pl) |
| Philbert 8 | 0 | Pie | `<<>u` / mirror | <<>u | - | NewPie(rect, info1, pl, dir) |
| Philbert | 1 | Earthquake | `pp>>u` / `pp<<u` | pp>>u | OnSurface | action2=14, info5=0 |
| Philbert | 2 | Stomach | `pk>>` / `pk<<` | pk>> | - | action2=15, info5=0 |
| Philbert | 3 | Chew 'em up | `p>><p` / `p<<>p` | p<<>p | - | action2=16, info5=0, info7=0 |
| Super 9 | 0 | Fly | `p<>k^` [3,0,2,4,1] / mirror | p<>k^ | - | action2=19 |
| Super | 1 | Chase | `>pppu` [2,3,3,3,5] / `<pppu` | pppu> (doc differs) | - | action2=14, info7=0 |
| Super | 2 | Laser Eye Beam | `<<<k` / `>>>k` | >>>k | - | action2=15, info5=0; NewEyeBlast(rect, info1, pl, dir) |
| Super | 3 | Phone Booth | `<k>ku` / `>k<ku` | <k>ku | - | action2=16 |
| Corpse 10 | 0 | Life Drain | `<<>>p` / mirror | <<>>p | - | NewBubble(rect, info1, pl, dir) |
| Corpse | 1 | Body Explode | `u<>p^` [5,0,2,3,1] / mirror | u<>p^ | - | NewBodyParts(rect, pl); action2=14 |
| Corpse | 2 | Dark Beam | `<<>k` / mirror | <<>k | - | NewDarkBeam(rect, info1, pl, dir) |
| Corpse | 3 | Summon Bats | `<ps>k` [0,3,6,2,4] / mirror | <ps>k | - | NewBats(info1, pl) |
| Muskrat 11 | 0 | Proximity Mine | `p<k>` [3,0,4,2] / `p>k<` | p<k>u (doc has extra u) | - | NewProxMine(rect, info1, pl) |
| Muskrat | 1 | Grenade Attack | `>>us` / `<<us` | >>us | - | NewGrenades(rect, info1, pl, dir) |
| Muskrat | 2 | Air Strike | `<<pk>` / `>>pk<` | <<pk> | - | action2=15 |
| Muskrat | 3 | Chaser Missile | `s<<^>` [6,0,0,1,2] / `s>>^<` | s<<^> | - | NewTracker(rect, info1, pl) |

(Muskrat mv0: CheckPattern1(3,0,4,2,-1,n=4) = "p<k>"; the doc's trailing 'u' is not required. Because matching is substring-in-ring, typing the doc sequence still triggers it.)

Doc-vs-code differences to keep code behaviour: Ed Machine Gun `<<>u` (4 keys), Ninja Decoy `ppk>>`, Kathy Flower `>>sk`, Super Chase `>pppu`, Muskrat Mine `p<k>`.

Dispatch pseudo-code:
```js
function checkMoves(p) {
  const s = spr[p], rect = s.rect;
  for (const m of SPECIALS[chosenChar[p]]) {          // in mv order
    const hit = checkPattern(p, m.pat) || (m.mirror && checkPattern(p, swapLR(m.pat)));
    if (!hit) continue;
    clearPattern(p);                                  // consumed even if gates fail
    if (s.action2 === 5) return;                      // hurt
    if (!m.gates(s, p)) return;
    m.effect(s, p, rect);
    return;
  }
}
```
(Strictly, the asm is an if/else chain: once a pattern matched and was cleared, nothing else is tested that frame.)

## 6. AI special moves (HandleAI -> EvalSpecialMove -> DoSpecialMove)

DoSpecialMove(spr, ch, mv) performs exactly the effect of row (ch, mv) above for sprite `spr` (no pattern needed), with the same gates (hurt, OnSurface, action2!=3, Speedy's 13/14/15 checks). Quirks: Ice Column (ch2,mv2) calls ClearPattern1 (clears P1's buffer); Ninja Decoy always reads sprite 1's rect (when AI is sprite 1 it "teleports" onto itself at y 168..200).

EvalSpecialMove(ch, kind, mv) returns a 0/1 permission from the InitSpecialMoves table (TOC+25808, 24 bytes per char: [kind1 mv0..3][kind0 mv0..3][kind2 mv0..3]):

| ch | kind0 mv0..3 | kind1 | kind2 |
|---|---|---|---|
| 0 Ed | 1 1 1 1 | 1 0 1 1 | 1 0 0 0 |
| 1 Speedy | 0 1 1 1 | 1 0 0 0 | 1 1 0 0 |
| 2 Ice | 1 1 0 1 | 0 0 1 0 | 0 0 1 0 |
| 3 Invisible | 0 1 1 1 | 0 0 0 0 | 1 0 0 0 |
| 4 Ninja | 1 0 1 1 | 0 1 0 1 | 1 1 0 1 |
| 5 Mech | 1 1 1 1 | 0 0 0 0 | 0 0 0 0 |
| 6 Kathy | 1 1 1 1 | 1 0 0 0 | 0 0 0 0 |
| 7 George | 0 1 1 1 | 1 0 0 0 | 0 0 0 0 |
| 8 Philbert | 1 1 1 1 | 0 0 0 0 | 0 0 0 0 |
| 9 Super | 0 0 1 1 | 1 0 0 0 | 1 1 0 0 |
| 10 Corpse | 1 0 1 1 | 0 1 0 0 | 1 0 1 0 |
| 11 Muskrat | 1 0 1 1 | 0 1 0 0 | 0 1 0 0 |

AI selection (HandleAI 0x353f0..0x35564, only when its decision state r28==3, i.e. rand(100) > T3, while action2 is 2 or 3 and +90==0):
```js
const r = rand(100); const kind = r <= T0 ? 0 : r <= T1 ? 1 : 2;
const allowed = [0,1,2,3].map(mv => evalSpecialMove(ch, kind, mv));
const tried = [0,0,0,0]; let mv;
for (;;) { mv = rand(4); if (tried.every(x=>x)) { mv = -1; break; } tried[mv] = 1; if (allowed[mv]) break; }
if (s[+96] !== 0 && mv === 0) mv = -1;   // +96 flag vetoes move 0 (UNSURE what +96 is)
if (mv !== -1) doSpecialMove(s.player /*+60*/, s.char /*+94*/, mv);
s[+90] = 0;
```
(The all-tried check runs before marking, as in the asm: it tests tried[] then sets tried[mv].) Thresholds from SetPercents(a,b,c,d): T0=a, T1=a+b, T2=a+b+c, T3=d. Called in selection setup by difficulty: easy (25,25,50,75), medium (30,25,45,50), hard (50,20,30,30) (difficulty mapping UNSURE: branches on value 0/1/2). The rest of HandleAI belongs to the AI spec.

## 7. JS implementation checklist
1. Poll held keys each frame (Set of `code`s), map to control indices via the table in section 1 (allow rebinding).
2. Run hotkeys, then `playerInput(0)`, then `playerInput(1)` if 2 human players, in that order, each followed by its own checkMoves.
3. Keep recorder state per player exactly as in section 4; call initKeyRecorder at match start and whenever a player dies (HandleDeadPlayer).
4. Specials only change action2/info/frame and spawn projectile objects; their animation/timing lives in each character's Handle* routine (other specs).
