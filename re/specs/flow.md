# Squirrel Kombat: game flow, sprite types, scenes, HUD, camera, sound, AI

Scope: sDefSprites, LoadCharacters, CreatePlayers, the intro, title, selection, scene selector, rounds, HUD, tournament, camera, sounds/music and the AI.
Addresses are code offsets (`@0x…`). "TOC+n" means the global object at data offset 0x8000+n (`addi rX,r2,n`).
Rect convention: QuickDraw `SetRect(r, left, top, right, bottom)`. The stored order is top,left,bottom,right. All rects below are written as **(left,top)-(right,bottom)**.
Colour constants used by `ForeColor`: 33 = black, 30 = white, 205 = red, 69 = yellow, 409 = blue, 341 = green.
Field names follow core.md: action1 = +62, action2 = +64, info[k] = +40+2k, dir = +80 (0 = facing right, 1 = facing left).

Helper note: I wrote `pef/code_annot2.asm`, which is code_annot.asm with `g_xxx` TVector globals resolved to `fn:Name`, for example the sprite proc pointers. `tools/fn.sh Name` extracts one function. Neither is needed by the implementer.

---------------------------------------------------------------------------------------------------

## 0. Global timing and main loop

- **Frame = 2 ticks = 1/30 s.** sRun @0xa894 waits `TickCount-start >= 2`. The title loop (sTitleLoop/sHandleTitle) and the selection loop also use 2 ticks. The tournament screen uses 2 ticks. The intro uses 1 tick.
- Screen is 640x480. Every fight scene is a **1024x768 world** (`sCreateBackGWorld(1024,768)` in sMyInit).
- Per-frame order in a fight (sRun):
  1. `sCheckKeyDown` (input, pause, Esc)
  2. `sMyRun` (tutorial in practice mode, then ambient spawns, §5.3)
  3. `sHandleCameras`
  4. `sHandleSprites`. All 200 slots in slot order, calling each sprite's proc. Sprites with base pic 500 (practice dummy) or 332 (ice cube) are skipped in the first pass and handled in a second pass afterwards.
  5. `sHandleQuakes`, `sHandleSparks`
  6. `sDrawSprites` → `sRenderSprites`:
     - background
     - all visible sprites with base pic **1076** (forest eyes, drawn behind everything)
     - all other sprites in slot order, transparent copy (mode 36, white = transparent)
     - sparks
     - `DrawLifeBars`, `DrawRoundStuff`, `DrawTime`, `DrawRadar`, `DrawTutorial`, `DrawScores`, `DrawHint`
     - blit to the screen
- Sprite slots are allocated first-free from 0 (`sNewSpriteFromCICN`). `sNewSpriteFromCICNSpecial` puts a sprite in a fixed slot: 199 = mouse cursor, 198 = "2 Players" label.
- Drawn image = `cicn[basePic + frame]`. Sprites made with `sNewSpriteFromPICT` (all 100x32 menu buttons, "Round N", snow) instead use a horizontal strip PICT: frame i = source x `i*w`.
- Generic animation used by many procs: `if (++counter(+86) > delay(+88)) { frame++; counter = 0; }`. A frame therefore lasts delay+1 game frames.
- Startup (sMyInit @0xb3c0):
  1. sCreateBackGWorld(1024,768)
  2. sDoStarting (intro, §2.1)
  3. InitSelectionData
  4. InitRadar
  5. InitSceneSelector
  6. InitRoundGraphics
  7. InitSpecialMoves
  8. InitHint
  9. LoadCharacters (loading screen, §2.2)
  10. sDoTitle(1)

### Global state machine (JS)
```
INTRO -> LOADING -> TITLE
TITLE: Start -> SELECTION; Options -> OPTIONS -> TITLE; Scores -> HIGHSCORES -> TITLE; Quit/Esc/Cmd-Q -> exit
SELECTION: OK/Return/Enter -> (mode==2 tournament ? TOURNAMENT_LADDER : SCENE_SELECT) -> FIGHT
           Cancel/Esc -> TITLE ; Cmd-Q -> exit
FIGHT (rounds, see section 6):
  Esc -> SELECTION; Cmd-Q -> exit
  match over -> SELECTION (modes 0/3), tournament flow (mode 2)
```
(OpenSelection @0x2ddf4. After the fight's sRun returns, it checks the "go to" flag TOC+25240: 666 = quit app, 0 = title, anything else = OpenSelection again.)

---------------------------------------------------------------------------------------------------

## 1. Sprite type table (sDefSprites @0x29028)

Every row is one `sInitSprite(tmpl, pic, nFrames, delay, w, h, speed)` call, plus the extra `sth` lines that follow it.

Template fields:
- +2 nFrames
- +30 base pic
- +26 w, +28 h
- +88 anim delay ("delay" column)
- +66 speed. This is the walk speed for players, projectile speed in px/frame, or the clamp for homing ambient sprites.
- +94 character id (players only)
- +36 vy, +38 vx
- +40..+58 info[0..9]
- +62 action1, +64 action2

sInitSprite defaults: frame 0, +8 = 1, vx = vy = 0, action1 = 2, action2 = 2, dir 0, visible (+70) = 1, +82 = +84 = 1, counter 0, +96 = 0.
"Src" column: C = cicn strip (one cicn per frame), P = PICT strip.

| TOC off | pic | fr | delay | w×h | speed | extra | Src | What it is (creator) |
|---|---|---|---|---|---|---|---|---|
| 12272 | 128 | 66 | 2 | 32×32 | 5 | char 0 | C | **Ed** player (CreatePlayers, NewFlyKicker) |
| 16072 | 202 | 62 | 2 | 32×32 | **8** | char 1 | C | **Speedy** |
| 16372 | 270 | 60 | 2 | 32×32 | 5 | char 2 | C | **Ice** |
| 17072 | 339 | 60 | 2 | 32×32 | 5 | char 3 | C | **Invisible** |
| 17472 | 405 | 68 | 2 | 32×32 | 5 | char 4 | C | **Ninja** |
| 18072 | 504 | 62 | 2 | 32×32 | 5 | char 5 | C | **Mech** |
| 18972 | 595 | 62 | 2 | 32×32 | 5 | char 6 | C | **Kathy** |
| 19472 | 667 | 70 | 2 | 32×32 | **4** | char 7 | C | **George** (OldSquirrel) |
| 19872 | 757 | 74 | 2 | 32×32 | **3** | char 8 | C | **Philbert** |
| 20272 | 847 | 64 | 2 | 32×32 | 5 | char 9 | C | **Super Squirrel** |
| 20672 | 915 | 60 | 2 | 32×32 | 5 | char 10 | C | **Corpse** |
| 21472 | 1008 | 60 | 2 | 32×32 | 5 | char 11 | C | **Military Muskrat** (secret 12th) |
| 15572 | 500 | 4 | 2 | 32×32 | 4 | | C | Practice **dummy** (smiley; HandleDummy) |
| 15672 | 194 | 2 | 2 | 8×8 | 14 | | C | Ed nut (NewNut) |
| 15772 | 196 | 1 | 2 | 32×32 | 14 | +64=0 | C | Ed purple beam (NewPurpleBeam/2) |
| 15872 | 197 | 1 | 2 | 8×8 | 14 | +64=0 | C | Ed purple balls (NewPurpleBalls) |
| 15972 | 198 | 4 | 0 | 32×32 | 9 | +64=0 | C | Ed spin-3 ball (NewSpin3Ball) |
| 16172 | 264 | 4 | 1 | 32×16 | 8 | | C | Speedy fire trail (NewFire) |
| 16272 | 268 | 2 | 1 | 32×32 | 16 | | C | Speedy fireball |
| 16472 | 330 | 2 | 2 | 32×32 | 14 | | C | Ice blast |
| 16572 | 332 | 1 | 2 | 32×32 | 12 | | C | Ice cube (frozen opponent overlay; handled in 2nd pass) |
| 16672 | 333 | 1 | 2 | 32×32 | 32 | | C | Ice arm |
| 16772 | 334 | 2 | 2 | 32×32 | 32 | | C | Ice fist |
| 16872 | 336 | 1 | 2 | 32×32 | 32 | +64=0 | C | Ice column (NewIceColumn/2) |
| 16972 | 337 | 2 | 2 | 32×32 | 14 | | C | Ice blast 2 |
| 17172 | 399 | 2 | 2 | 32×32 | 12 | | C | Invisible boxing glove |
| 17272 | 401 | 2 | 1 | 32×32 | 16 | | C | Invisible fireball |
| 17372 | 403 | 2 | 1 | 32×32 | 14 | | C | Invisible ice ball |
| 17572 | 473 | 1 | 2 | 32×8 | 16 | | C | Ninja chain |
| 17672 | 474 | 2 | 2 | 32×8 | 16 | +62=0 | C | Ninja chain hook (NewMagnet) |
| 17772 | 476 | 4 | 1 | 16×16 | 8 | | C | Ninja star |
| 17872 | 480 | 2 | 1 | 32×32 | 8 | | C | Ninja decoy |
| 17972 | 7000 | 6 | 3 | 32×32 | 8 | | C | Mouse cursor (paw; NewCursorSprite, slot 199) |
| 18172 | 566 | 2 | 2 | 32×32 | 15 | | C | Mech power fist |
| 18272 | 568 | 1 | 2 | 32×32 | 15 | +64=0, +54=1 | C | Mech electric/power blast |
| 18372 | 569 | 3 | 2 | 32×32 | 14 | +54=60 | C | Mech scatter bomb |
| 18472 | 572 | 11 | 2 | 32×32 | 6 | +54=0 | C | Explosion (NewExplosion, sound 17) |
| 18572 | 583 | 8 | 2 | 32×16 | 18 | | C | Mech missile |
| 18672 | 591 | 1 | 2 | 20×29 | 18 | +64=0 | C | **Death acorn** (forest hazard) |
| 18772 | 592 | 1 | 2 | 20×14 | 18 | vy=-15 | C | unused (acorn cap?) |
| 18872 | 593 | 2 | 2 | 32×32 | 14 | | C | unused |
| 19072 | 657 | 1 | 2 | 16×16 | 7 | | C | Kathy tri-heart centre |
| 19172 | 658 | 4 | 2 | 16×16 | 8 | | C | Kathy little heart |
| 19272 | 662 | 1 | 2 | 32×32 | 8 | info[9](+58)=80 | C | Kathy heart bomb |
| 19372 | 663 | 4 | 2 | 32×32 | 16 | | C | Kathy flower |
| 19572 | 737 | 8 | 5 | 32×32 | 8 | | C | George fart / frozen fart |
| 19672 | 745 | 8 | 2 | 32×32 | 10 | | C | George cane |
| 19772 | 753 | 4 | 3 | 16×16 | 9 | info[4](+48)=240 | C | George false teeth |
| 19972 | 831 | 8 | 2 | 32×32 | 13 | | C | Phil pie |
| 20072 | 843 | 4 | 2 | 32×32 | 13 | | C | Phil rocks (earthquake) |
| 20172 | 839 | 4 | 2 | 18×16 | 13 | | C | Phil stomach |
| 20372 | 911 | 1 | 2 | 32×12 | 32 | +64=0 | C | Super eye laser |
| 20472 | 912 | 1 | 2 | 40×64 | 32 | | C | Super phone booth |
| 20572 | 913 | 2 | 2 | 32×32 | 32 | info[0]=15 | C | Super ghost |
| 20772 | 975 | 6 | 3 | 32×32 | 11 | +62=0 | C | Corpse bubble |
| 20872 | 981 | 4 | 2 | 22×22 | 11 | | C | Corpse head (body explode) |
| 20972 | 985 | 4 | 2 | 10×10 | 11 | | C | Corpse body part |
| 21072 | 989 | 4 | 2 | 10×10 | 11 | | C | Corpse body part |
| 21272 | 993 | 1 | 2 | 32×32 | 32 | +64=0 | C | Corpse dark beam |
| 21172 | 1006 | 2 | 2 | 32×32 | 11 | | C | Corpse fake |
| 21372 | 994 | 12 | 2 | 32×32 | 9 | info[4]=180 | C | Corpse bats |
| 21572 | 1068 | 1 | 2 | 10×8 | 5 | | C | Muskrat proximity mine |
| 21672 | 1069 | 4 | 2 | 13×13 | 9 | | C | Muskrat grenade |
| 21772 | 1073 | 1 | 2 | 32×32 | 16 | | C | Muskrat air-strike bomb |
| 21872 | 1074 | 2 | 2 | 26×22 | 8 | info[4]=200 | C | Muskrat chaser missile (NewTracker) |
| 21972 | 1076 | 6 | 4 | 24×16 | 0 | +62=0 | C | Forest **eyes** (blinking, drawn behind all) |
| 22072 | 1082 | 4 | 7 | 16×16 | 3 | | C | Falling **leaf** |
| 22172 | 1086 | 1 | 7 | 28×16 | 3 | +62=0, info[2]=-1 | C | Bird **nest** |
| 22272 | 1087 | 6 | 1 | 24×14 | 9 | info[4]=200 | C | **Bird** (nest attacker, flock) |
| 22372 | 1093 | 1 | 7 | 64×18 | 2 | +62=0 | C | Forest **elevator** plank |
| 22472 | 1094 | 8 | 5 | 16×16 | 4 | | C | **Butterfly** |
| 22572 | 154 | 1 | 7 | 6×6 | 3 | | **P** | **Snow** flake (PICT 154) |
| 22672 | 1103 | 4 | 4 | 32×32 | 9 | | C | Tundra **snowball** (1103-1106) |
| 22772 | 1107 | 1 | 4 | 32×24 | 9 | | C | Great Wall foreground block |
| 12372 | 1109 | 3 | 4 | 64×32 | 5 | +62=0, vy=-7 | C | Title "PLAY" button (1109-1111) |
| 12572 | 1112 | 3 | 4 | 64×32 | 5 | +62=0, vy=-7 | C | Title "OPTIONS" button |
| 12472 | 1115 | 3 | 4 | 64×32 | 5 | +62=0, vy=-7 | C | Title "QUIT" button |
| 23072 | 1136 | 3 | 4 | 64×32 | 5 | +62=0, vy=-7 | C | Title "SCORES" button |
| 22872 | 1118 | 1 | 4 | 64×8 | 25 | dir 0 | C | Title button "beam" moving right |
| 22972 | 1119 | 1 | 4 | 64×8 | 25 | dir 1 | C | Title button beam moving left |
| 23472+100·i (i=0..14) | 1120+i | 1 | 4 | 32×32 | 10 | info[0]=112+32i, info[1]=150 | C | Title letters "SQUIRREL KOMBAT" (1128 = blank space). Built in a loop at the end of sDefSprites |
| 12672 | 129 | 3 | 2 | 100×32 | 5 | | P | OK button |
| 23372 | 155 | 3 | 2 | 100×32 | 5 | | P | DEFAULT (keys screen) |
| 14372 | 146 | 3 | 2 | 100×32 | 5 | | P | CANCEL |
| 12772 | 130 | 3 | 2 | 100×32 | 4 | info[5]=16, +62=0 | P | SOUND (options) |
| 13072 | 133 | 3 | 2 | 100×32 | 8 | info[5]=64, +62=0 | P | MUSIC |
| 13172 | 134 | 3 | 2 | 100×32 | 12 | info[5]=112, +62=0 | P | BLOOD |
| 13372 | 136 | 3 | 2 | 100×32 | 16 | info[5]=160, +62=0 | P | DIFFICULTY |
| 13772 | 140 | 3 | 2 | 100×32 | 20 | info[5]=208, +62=0 | P | TIME |
| 14272 | 145 | 3 | 2 | 100×32 | 24 | info[5]=256, +62=0 | P | KEYS |
| 12872 / 12972 | 131 / 132 | 3 | 2 | 100×32 | 5 | +62=0 | P | ON / OFF sub-buttons |
| 13272 | 135 | 3 | 2 | 100×32 | 5 | +62=0 | P | YELLOW (blood) |
| 13472/13572/13672 | 137/138/139 | 3 | 2 | 100×32 | 5 | +62=0 | P | EASY / MEDIUM / HARD |
| 13872/13972/14072/14172 | 141/142/143/144 | 3 | 2 | 100×32 | 5 | +62=0 | P | 0:30 / 1:00 / 1:30 / UNLIMITED |
| 14872 | 147 | 3 | 2 | 100×32 | 4 | info[5]=16, +62=1 | P | ONE ON ONE (mode 0) |
| 14972 | 148 | 3 | 2 | 100×32 | 8 | info[5]=64, +62=1 | P | PRACTICE (mode 1) |
| 15072 | 149 | 3 | 2 | 100×32 | 12 | info[5]=112, +62=1 | P | TOURNAMENT (mode 2) |
| 15172 | 150 | 3 | 2 | 100×32 | 16 | info[5]=160, +62=1 | P | TWO ON TWO (mode 3) |
| 14472 | 2000 | 1 | 2 | 36×40 | 5 | | C | P1 selection frame (red) |
| 14572 | 2001 | 1 | 2 | 36×40 | 5 | | C | P2 selection frame (green) |
| 14672 | 2002 | 2 | 2 | 50×50 | 4 | info[5]=16 | C | "1 Player" label (2002 small, 2003 big = selected) |
| 14772 | 2004 | 2 | 2 | 50×50 | 4 | info[5]=16 | C | "2 Players" label |
| 15272 | 5000 | 12 | 0 | 32×32 | 5 | info[0]=272, vx=1 | C | P1 portrait (frame = char) |
| 15372 | 6000 | 12 | 0 | 32×32 | 5 | info[0]=336, vx=-1 | C | P2 portrait / tournament opponents |
| 23172 | 1139 | 12 | 0 | 32×32 | 5 | info[0]=272, vx=1 | C | dead-body portrait, P1 side (unused) |
| 23272 | 1151 | 12 | 0 | 32×32 | 5 | info[0]=336, vx=-1 | C | Dead-body portrait (beaten tournament opponents) |
| 15472 | 151 | 3 | 2 | 176×52 | 4 | | P | "Round 1/2/3" banner |

Speed and info[5] on menu buttons: they slide in by `speed` px/frame until top reaches the info[5] value (the target y). See HandlePlayModeButton.
For the 64x32 title buttons, frame 0 = normal, 1 = hover, 2 = pressed. For the 100x32 PICT buttons: 0 = red (normal), 1 = green (hover/selected), 2 = grey/pressed.

### LoadCharacters @0x2a57c
- Shows PICT 156 "LOADING…" (640x480).
- Draws 12 dark-red (RGB 0x8000,0,0) boxes at (9+52i, 340)-(59+52i, 364).
- Then for each of the 12 player templates, in char-id order: preloads the cicn strip (`sLoadSpriteCICN`), and animates `LoadIt`. LoadIt grows a bright-red (0xFFFF,2242,1698) fill inside the current box, 10 px per tick, from left to right, then steps to the next box.
- Pure cosmetics. A JS port can just show the bar while it preloads images.

---------------------------------------------------------------------------------------------------

## 2. Intro and title

### 2.1 Intro "Monkey Farm Software" (sDoStarting @0x2ab48)
1. Hide the cursor. Background PICT **5128** (barn/sun, 640x480) shown and faded in.
2. For i = 0..10, except i = 6 (the space):
   - letter PICT `5129+i` (50x50). Letters are 5129-5134 and 5136-5139; 5135 is never drawn.
   - Start rect: (51i+39, -50)-(51i+89, 0).
   - Play **sound 1**.
   - Every 1 tick, draw the letter at its rect, then move the rect down 40 px. Stop when bottom >= 220.
   - Stamp the letter into the background at its final position.
3. PICT **5140** "SOFTWARE" (142x30):
   - Start rect: (-142, 250)-(0, 280). Play **sound 1**.
   - Move right 40 px per tick while `left+71 < 320`, then stamp it.
4. If the mouse button is not down: play **sound 0** (snd 128 "Monkey Farm" jingle, 6.9 s) and wait 300 ticks (5 s).
5. Fade out. Clear the screen to black. Fade in, then fade out.

### 2.2 Title screen (sDoTitle @0x2b83c, NewTitleScreenSprites @0x1f874)
- Start music: `sPlayMusic(0)` → snd **1000** looped forever. This is the only music track (25.3 s loop). sPlayMusic does nothing if the same track is already playing, so the music keeps running through the whole game.
- Background **PICT 7000** (640x480).
- `sKillAllSprites`, then **sound 15** (snd 143 "Dialog Open").
- Four buttons start at **y = 480** (below the screen) and rise **12 px/frame** until top <= 400. Then state 1. They do not use vy.

| Slot | x range | Button | cicn | Proc |
|---|---|---|---|---|
| 0 | 48-112 | PLAY | 1109 | HandleStart |
| 1 | 208-272 | OPTIONS | 1112 | HandleOptions |
| 2 | 368-432 | SCORES | 1136 | HandleScores |
| 3 | 528-592 | QUIT | 1115 | HandleQuit |

- Mouse cursor sprite (cicn 7000-7005, delay 3) is placed at (mouseX-16, mouseY-4).
  - While the mouse button is held and the blood pref == 0 (red blood), the cursor emits red sparks at (x+18, y+28). With "super blood" on, it emits more.
- 15 title letters (cicn 1120+i). All start at (304,150)-(336,182).
  - Each drifts towards its target (x = 112+32i, y = 150) with HandleLetter.
  - Each frame, 50% chance per axis: if centre < target, v += 1..2, else v -= 1..2.
  - |v| is clamped to `speed`. The vertical clamp is speed+1, mirroring the bird code.
  - Every 11 frames speed -= 1, minimum 1. Speed starts at 10. So the letters scatter, then settle on "SQUIRREL KOMBAT".
- Hint box: StartHint/DrawHint, with STR# 130 hints.
- If not registered and this is the first title: open the registration nag dialog. A JS port can skip this.
- **Button state machine** (HandleStart/Options/Scores/Quit; the four are identical):
  - Drawn frame = state-1. State 0 would give frame -1; draw frame 0 (UNSURE: the original probably drew garbage).
  - State 0: rise.
  - State 1: mouse over → state 2, **sound 18** (snd 146 "Over").
  - State 2: mouse leaves → state 1, **sound 16** (snd 144 "Click 1"). Click → state 3: spawn the beams (below) and play **sound 1**.
  - State 3: falls with the template velocity (vx 0, vy -7, +1/frame) and is killed off-screen.
- **Beams** (NewStartProj etc.):
  - Two 64x8 sprites from the button rect: the top strip (top..top+8) and the bottom strip (bottom-8..bottom).
  - cicn 1118 flies right at 25 px/frame; cicn 1119 flies left.
  - When the "action" beam leaves the screen:
    - Start → sSetGameMessage(2), go to selection
    - Quit → message 1, exit
    - Options → OpenOptions
    - Scores → DoHighScores, then rebuild the title
- Keys on the title (sCheckTitleKeyDown @0x2b01c; Mac key codes):
  - **Esc (53)** or **Cmd(55)+Q(12)** → quit.
  - **Return (36) / Enter (76)** → start, same as PLAY.
  - Cheat "**FIREMONKEY**" (codes 3,34,15,14,46,31,45,40,14,16) toggles **Super Blood** (TOC+24982). It only works when registered.
    - It makes 4 spark bursts at the mouse and shows SuperBloodHint / SuperBloodHint2.
    - The sequence is a state machine. Holding the same key keeps the state; any other listed key resets it to 0.
- Credits: clicking the rect (0,428)-(94,480) draws PICT 158 ("credits") there, plays **sound 16**, then DoCredits (STR# 129 scroll). It then rebuilds the title.
- Decoration "fly kickers" (sCustomLoop @0x2b518). Each frame, if `rand(9000) > 8900` OR fewer than 23 live sprites, spawn NewFlyKicker or NewFlyKicker2 (50/50):
  - Random character (rand(12), player template). vy = -19, gravity +1/frame.
  - Spawn side (50/50 each):
    - From a side: x = -32 with vx = +10, or x = 640 with vx = -10. y = 75+rand(305).
    - From the bottom: x = rand(540), y = 480, vx = +10 in both sub-branches (original bug).
  - NewFlyKicker2 uses vx ±5.
  - FlyKicker shows frame 56 (dir 0) or 57 (dir 1). Dir comes from the sign of vx. This is the flying side kick pose.
  - FlyKicker2 animates frames 36-39 (dir 0) or 40-43 (dir 1). This is the spin kick.
  - Killed when top > 480, left > 640 or right < 0.

---------------------------------------------------------------------------------------------------

## 3. Character selection (OpenSelection @0x2ddf4, NewSelectionScreenSprites @0x219b8, CheckSelectionKeyDown @0x2d6d8)

**Background:**
- PICT **4000** when registered: all 11 characters lit, Super Squirrel caption.
- PICT **157** in the demo.
- Sound 15 on open.

**Defaults (InitSelectionData @0x2d308):**
- chosen[0..3] = 0
- **numPlayers = 1**
- **playMode = 2 (tournament)**
- numChars (TOC-22988) = **11**. It becomes **12** after the secret code.

**Character cell rects** (GetCharRect), each 32x32:
- ids 0-4 (Ed, Speedy, Ice, Invisible, Ninja): x = 163 + 70i, y 194-226.
- ids 5-10 (Mech, Kathy, George, Philbert, Super, Corpse): x = 114 + 70(i-5), y 286-318.
- id 11 (Military Muskrat, secret): (272,378)-(304,410).

**Demo restriction (CheckChars @0x2d624).** If not registered, only ids **{0 Ed, 1 Speedy, 2 Ice, 7 George, 10 Corpse}** may be chosen.
- Note: the resource `sprt 0` in this copy holds 0x0096,0x0001. That means **registered = 1** in this copy, so everything is unlocked. Decide in JS whether to emulate the demo.

**Sprites, by slot:**

| Slot | Sprite | Placement and behaviour |
|---|---|---|
| 0 | OK (PICT 129) | Starts at (508,479); rises 8 px/frame until top <= 416. Hover → frame 1; click → frame 2, **sound 16**, start |
| 1 | CANCEL (PICT 146) | Starts at (32,479); rises like OK |
| 2 | "1 Player" (2002/2003) | Starts at (32,-49); drops 8/frame to top 16. Frame 1 if numPlayers == 1. Click → numPlayers = 1, **sound 16**; kills slots 8 and 10 (P2 frame, P2 portrait); sets slot 6 to state 3, so TWO ON TWO flies off |
| 3-6 | Play mode buttons: ONE ON ONE, PRACTICE, TOURNAMENT, TWO ON TWO | x 508, dropping from y -31 to y 16/64/112/160. TWO ON TWO only exists with 2 players. Click → mode = slot-3, **sound 16**; the old mode button goes back to state 1. Selected = state 2 / frame 1 (HandlePlayModeButton @0x31958) |
| 7 | P1 frame (2000) | Placed on the chosen char: cell rect inset by -2, top-4, giving 36x40 |
| 8 | P2 frame (2001) | 2P only |
| 9 | P1 big portrait 5000+char | (272,16)-(304,48); bounces horizontally between x 272 and right edge 320 |
| 10 | P2 portrait 6000+char | (336,16)-(368,48); 2P only |
| 198 | "2 Players" (2004/2005) | Starts at (90,-49) and drops. Click → numPlayers = 2, **sound 16**, NewTwoOnTwoSprite |
| 199 | Mouse cursor | |

**Input** (keys are repeat-limited to one move per 10 ticks):
- P1 key0 (left, default 'A') / key2 (right, 'D'): previous/next char, wrapping. Skips chars CheckChars rejects. **Sound 18.**
- P2 key7 / key9 (keypad 4 / 6): the same for P2.
- Mouse click on a cell, or on the cell's label 30 px below it: choose P1 (1-player mode only). Sound 18.
- Return/Enter = OK. Esc = Cancel (back to the title). Cmd-Q = quit.
- **Secret character.** Registered only, and numChars == 11. The last 6 distinct P1 key presses must be key indices **0,1,2,3,5,6**. With default keys that is **A, W, D, S, Space, Q** (left, up, right, down, key5, key6). Repeats of the same key are not recorded.
  - Effect: numChars = 12 and `CreateSecretSelector` (a portrait in cell 11 plus 4 spark bursts).

**After OK:**
1. If mode == 2 (tournament): InitTournament, OpenTournamentScreen, ChooseRandomScene. Otherwise OpenSceneSelector.
2. Random characters:
   - numPlayers 1 and mode 0: `chosen[1] = rand(numChars)`. This ignores the demo restriction.
   - numPlayers 2 and mode 3: chosen[2] = rand(numChars), chosen[3] = rand(numChars).
3. CreatePlayers, cameras, InitLife, InitRoundData.
4. `SetPercents` from the difficulty (§10).
5. InitScene, InitScores, DoRoundAnimation, sRun.

---------------------------------------------------------------------------------------------------

## 4. Players, slots and teams (CreatePlayers @0x228cc)

Start rects (32x32, standing on the floor y = 768):
- **A = (410,736)-(442,768)**, the P1 side
- **B = (582,736)-(614,768)**, the P2 side
- A' = A shifted 16 px left → x 394
- B' = B shifted 16 px right → x 598

Each player sprite uses the character's template and its Handle<Char> proc. info[1] (+42) is the "default opponent" used by GetOpp.

| Case | slot 0 | slot 1 | slot 2 | slot 3 |
|---|---|---|---|---|
| 1P, mode 0 (1-on-1), 2 or 3 | chosen[0] at A, dir 0, frame 0, info1=1 | CPU chosen[1] at B, dir 1, frame 5, info1=0 | – | – |
| 1P, mode 1 (practice) | P1 at A | **Dummy** (pic 500, HandleDummy) at B | – | – |
| 2P, mode 0 | P1 at A | **human P2** chosen[1] at B, dir 1, frame 5, info1=0 | – | – |
| 2P, mode 1 | P1 at A, info1=2 | P2 at A', dir 0, frame 0, info1=2 | Dummy at B | Dummy at B' |
| 2P, mode 2 or 3 | P1 at A, info1=2 | P2 at A', info1=2 | CPU chosen[2] at B, dir 1, frame 5, info1=0 | CPU chosen[3] at B', info1=0 |

- A 1-player game in mode 3 cannot happen: the TWO ON TWO button only exists with 2 players.
- 1P tournament uses the 1-on-1 layout. 2P tournament = 2 humans vs 2 copies of the same opponent.
- **Ambient scene sprites are created after the players.** So the forest elevator lands in slot 2 (1-on-1 layouts) or slot 4 (2-v-2). OnSurface relies on that (§5.2).

**GetOpp(info1, myRect, mySlot) @0xf0dc.** Returns the opponent slot:
```
if (numPlayers==1 || playMode==0) return info1;            // 1-on-1: fixed opponent
// teams: slots 0,1 vs 2,3
enemies = (mySlot<=1) ? [2,3] : [0,1];
for e of enemies (in order): if overlap(myRect, rect[e], inset 2,2,2,2) return e;   // whoever I touch
if (info1==2) { o = mySlot+2; if (action2[o]==17) o = (mySlot==0?3:2); }       // my team is 0/1
else          { o = mySlot-2; if (action2[o]==17) o = (mySlot==2?1:0); }
return o;
```
PartnerOfMe: 0↔1, 2↔3.

**Who is controlled by the AI** (the check at the top of every Handle<Char>, e.g. HandleEd @0xf840). HandleAI(me) is called before HandlePlayer when:
- no "Round N" banner sprite (pic 151) exists, and
- me.basePic != 150, and
- either `numPlayers==1 && slot==1`, or `numPlayers==2 && playMode!=0 && slot∈{2,3}`.

Practice dummies never use the AI.

**Practice dummy (HandleDummy @0xf49c).**
- Life is reset to 200 every frame (FullLife). In practice mode DoDamage also does nothing.
- Physics:
  - vy += 1 each frame.
  - Leaving x ∈ [0,1024]: vx = trunc(vx·-0.75).
  - On a surface: vy = trunc(vy·-0.5). If |vy| < 2, stop: vx = vy = 0, frame 0, info2 = 0.
- In the air it spins through frames 0-3 at delay 2 and emits yellow (69) dust sparks.
- action1 18 (frozen): shows frame info4. When info7 counts down to 0 → action1 = 2, action2 = 3.

---------------------------------------------------------------------------------------------------

## 5. Scenes

### 5.1 Scene selector (InitSceneSelector @0x347ec, OpenSceneSelector @0x34d08, HandleSceneSelector @0x34560)
- Background PICT **11000** (640x480).
- Thumbnail (256x192) drawn at **(192,144)-(448,336)**.
- Left arrow hot-rect (146,362)-(180,396): scene-1, wrapping 0→4. Right arrow hot-rect (460,362)-(494,396): scene+1, wrapping 4→0. Each **sound 16**.
- Clicking the thumbnail starts the fight (**sound 16**). In the demo, only scenes 0 and 1 can be started by click.
- Space(49), Return(36) or Enter(76) also start. The keyboard path has no demo check.
- The scene index persists between visits. It starts at 0.

Thumbnails:

| Index | Registered | Demo |
|---|---|---|
| 0 | 10001 FOREST | 10001 FOREST |
| 1 | 10002 FIELD | 10002 FIELD |
| 2 | 10006 TUNDRA | 10003 (TUNDRA, "NOT IN DEMO" tag) |
| 3 | 10007 GREAT WALL | 10004 (tagged) |
| 4 | 10008 CITY | 10005 (tagged) |

ReInitScenes swaps in the registered set after registering.

**Random scene** (tournament; ChooseRandomScene/ChooseRandScene, identical): registered → rand(5). Demo → rand(2) ? 0 : 1.

### 5.2 Scene definitions (InitScene @0x349e4). World is always 1024x768. The floor is y = 768 (OnSurface returns true if bottom >= 768).

`SetPlatRect(left, top, right, bottom)`. At most 25 platforms. Only the **top edge** matters: one-way platforms you can land on from above (§5.2.1).

| # | Name | Background PICT (1024x768) | Platforms (l,t,r,b) | Ambient sprites |
|---|---|---|---|---|
| 0 | Forest | **8000** | (0,217,413,254), (624,225,1000,247), (624,95,855,129), (629,319,737,332) | elevator at (480,240)-(544,258); eyes at (504,292), (527,343), (927,498), (34,571); 6 leaves; nests with bottom-left at (70,218), (760,226), (844,88); random leaves and death acorns |
| 1 | Field | **12000** | none | 20 butterflies at (rand(1024)-16, rand(768)-16) |
| 2 | Tundra | **13000** | (42,652,132,673), (106,567,203,592), (0,484,273,507), (226,423,345,441), (344,340,608,363), (556,414,657,431), (671,458,818,478), (814,532,868,553), (893,686,994,703), (805,603,1024,634) | 20 snowflakes, then random snow and snowballs |
| 3 | Great Wall | **14000** | (156,538,456,758), (576,538,876,758), (973,608,1273,758), (0,608,52,758). These are wall towers; you stand on y 538 or 608 | 10 blocks of cicn 1107 (32x24, DoNothing) at x = 36+102i, y 744-768 (foreground battlements) |
| 4 | City | **15000** | (23,656,106,671) trash can, (766,727,1003,741) bench seat, (769,665,1000,685) bench back | bird flocks |

(PICT 5000, the red sky with the chain, is the **tournament ladder** background, not a fight scene. PICT 128 is an unused "Monkey Farm" splash. PICT 3000 is the empty frame used by the options/keys screens.)

#### 5.2.1 OnSurface(rect, slot) @0x33634
Used by player physics. The physics itself is in core.md.
```
if (rect.bottom >= 768) return true;
rect.bottom += 2;
if (slot==0||slot==1|| (numPlayers==2 && playMode!=0 && (slot==2||slot==3))) rect inset 8 px left & right;
for each plat p (count+1 entries, last one empty):
  if (overlap(rect,p) && rect.bottom <= p.top+16 && vy(slot) >= 0) {
     // snap: move sprite so that its bottom = p.top + 1
     moveSprite(slot, 0, -( (rect.bottom-3) - p.top )); return true; }
if (scene==0) {                                  // the moving elevator is a platform too
  e = (numPlayers==1 || (numPlayers==2&&playMode==0)) ? sprite[2] : sprite[4];
  same test/snap with e.rect
}
return false;
```

### 5.3 Ambient spawns and behaviours

**Each frame (sMyRun @0xa9a0):**
- Forest:
  - New leaf when `rand(10000) > 9900` or `rand(10000) > 9000`, and fewer than 20 leaves exist. That is ≈10.9 %/frame.
  - Death acorn when `rand(10000) > 9950` (0.5 %/frame).
- Tundra: new snowflake by the same rule, cap 50. Snowball when `rand(10000) > 9875` (1.25 %/frame).
- City: NewFlock whenever fewer than 10 birds exist (cicn 1087 count). In practice a new flock arrives as soon as the old one leaves.

| Sprite | Behaviour (function) |
|---|---|
| Leaf (NewLeaf @0x2856c, HandleLeaf @0x1c390) | Spawns at x = rand(1008), y = -16. vy = 2+rand(3). This is written to the template, so it carries over to later leaves. Each frame: `pos += v`; with 2/40 chance vx += rand(3)-1, clamped to ±2. Frames 0-3, delay 7. Killed when top > 768 |
| Snow (PICT 154, 6x6) | Same as the leaf with x = rand(1018), y = -6. No animation |
| Elevator (HandleElevator @0x1d940) | state 0: y += 2 until top > 704, then state 1: y -= 2 until top < 200 |
| Eyes (HandleEye @0x1c238) | state 0 (closed, frame 0): rand(640) > 635 → 1. State 1: animate up to frame 5 (delay 4) → 2. State 2: rand(10) > 7 → 3. State 3: animate back down to 0 → 0 |
| Nest (HandleNest @0x1cbf8) | Each frame, test overlap (inset 2) with players 0,1 (and 2,3 in team modes). If a player touches it and that player is not the nest's last toucher (info2), spawn a bird targeting that player and set info2 = player. If nobody touches it, info2 = -1 |
| Bird from a nest (NewBird @0x28878, HandleBird @0x1cf3c) | Spawns at (1012,-100). Lives 200 frames (info4); on expiry: 4 spark bursts (colour 409 blue) and dies. Faces by the sign of vx: frames 0-2 (right) or 3-5 (left). Homing: 50 % chance per axis per frame, steer ±(1..2) towards the target's edge. Clamp vx to ±9; vy is clamped against ±(9+1) and set to ±9 (quirk). Kept on screen. **On touch (inset 5,5,2,2): DoDamage(target, 18, attacker -1)** and the bird dies. Knockback: vx = vx - rand(7) - 3, vy = vy - 3, target dir = 1. Unless the target is dead (17) or the dummy: frame 34, action2 = 5 (hurt). Target info[2] = 0 (sSetSpriteInfo(t,2,0)) |
| Death acorn (HandleDeathAcorn @0x1c4b4) | Spawns at x = rand(1004), y = -29. vy += 1/frame, capped at 14. Hits like the bird with **damage 25**, knockback vx += -rand(7)-3, vy -= 9. Killed below 768 |
| Snowball (NewSnowBall @0x28c14, HandleSnowBall @0x1dcf4) | y = 200+rand(536). 50 %: from the right, x = 1020, vx = -9+rand(7)-3. Otherwise from the left, x = -28, vx = 9+rand(7)-3. Gravity +1. On a platform or outside 0..768: vy = trunc(vy·-0.75) (bounces). Frames 0-3, delay 4. **Damage 25**, the same knockback as the acorn. Killed when left > 1024 or right < 0 |
| Butterfly (HandleButterfly @0x1d9f0) | v = rand(9)-4 per axis. Bounces off the world edges. 3/20 chance per axis per frame: v += rand(3)-1. Clamp ±4. Frames 0-3 (vx >= 0) or 4-7, delay 5. Harmless |
| Flock (NewFlock @0x2894c) | Leader (HandleBird3) at x -12..0, y = 300+rand(393), vx = 10, vy = 0, random vertical wobble. 15 followers (HandleBird2) start within ±10 px of the leader and home on it like the nest bird, without damage. All die when left > 1024 |
| Great Wall blocks | Static |

Damage note: DoDamage(slot, dmg, attacker). attacker -1 = no score change. Hazards only hit players 0,1, or 0-3 in team modes (UNSURE whether they include the practice dummy in slot 1; the code loops over slots 0/1 regardless of type).

---------------------------------------------------------------------------------------------------

## 6. Round flow

### 6.1 Data
- roundNum (TOC+25242): 0-based, so 0 = "Round 1".
- wins[2] (TOC+25244): wins[0] = left team (slot 0, or slots 0+1); wins[1] = right team.
- `InitRoundData` resets roundNum and both wins to 0.
- **CheckWin: a match ends when either side has 2 wins (best of 3).**
- `AddWin(loserSlot)`: if the loser is slot 1 (1-on-1 layouts) or slot 2/3 (team layouts) → wins[0]++. Otherwise wins[1]++.

### 6.2 Round start (DoRoundAnimation @0x24760)
- Create the "Round N" banner: PICT 151 strip, 176x52, frame = roundNum.
  - vis = the current camera rect.
  - rect = (vis.left-175, vis.bottom-266)-(vis.left+1, vis.bottom-214), i.e. just off the left edge, top ≈ 214 px from the top of the view.
  - Target info0 = vis.left+321.
- `HandleRound @0x31cf0`:
  - while `left+88 < target`: move right 32 px/frame
  - then wait 40 frames (info1 counter)
  - then move right 32 px/frame until off screen, then die
- DoRoundAnimation loops sHandleSprites/sDrawSprites until the banner is gone. It has no tick wait, so the JS version should run it at 30 fps (UNSURE about the original speed).
- **While the banner sprite exists, the AI does not run.** Humans can move (UNSURE, input not checked here).
- Then: `InitTime()` (except in practice), or `StartTutorial()` in practice mode.

### 6.3 Timer (SetRoundTime @0x32a10, InitTime @0x32ac8, DrawTime @0x32b50)

| Time pref | Ticks | Display at start |
|---|---|---|
| 0 | 1800 | 0:30 |
| 1 (default) | 3600 | 1:00 |
| 2 | 5400 | 1:30 |
| 3 | -666 = unlimited | "- --" |

- destTime = TickCount + roundTime. Pausing adds the paused duration (AddToDestTime).
- Display = `m:ss` of `(destTime - now)/60` s, seconds zero-padded.
- Box: (298,48)-(342,67) filled red, inner (300,50)-(340,65) filled black. Red text, size 10, font 1 (Geneva), pen at (308,62).
- **Time out** (remaining <= 0, not practice): show "0:00".
  - 1-on-1: the player with **lower life** gets action2 = 17 (dead). On equal life nothing happens, and the round continues until someone is KO'd.
  - Teams: the team with the lower life sum, both members get action2 = 17. Equal sums: nothing.
- `SetDrawTime(0)` at the start of every match/round hides the timer until InitTime runs.

### 6.4 Round end (HandleDeadPlayer @0x11e9c, the proc that runs a dead player)
Each frame for a dead player (action2 17):
- deathTimer info6 (+52)++.
- Physics: vy += 1. Wall bounce vx·-0.75. Floor bounce vy·-0.5, stop when |vy| < 2.
- Frame 58 (dir 0) or 59 (dir 1).
- Team modes: if the partner is still alive, info6 is forced to -1, so nothing happens until both are dead.

When `info6 > 100` (≈3.3 s):
```
AddWin(mySlot);
if (CheckWin()) {                         // match over
  AddPointsForLife();                     // score[i] += life[i] for each HUMAN slot i < numPlayers
  if (mode==0 || mode==3) -> back to SELECTION (no high-score entry)
  else if (mode==2) {                     // tournament
     if (!registered && place > 4) { AskHighScore(P1); if 2P AskHighScore(P2); -> SELECTION }   // demo: max 6 opponents
     else if (loser is human: 1P slot0 ; 2P slot0 or slot1) { AskHighScore...; -> SELECTION }    // game over
     else { place++;
            if (place >= 12) { DoWinScreen(); AskHighScore...; -> SELECTION }
            else { OpenTournamentScreen(); roundNum++ (then reset by InitRoundData);
                   ChooseRandScene(); InitScene(); kill sprites; CreatePlayers(); NewSceneSprites();
                   cameras; InitLife(); InitRoundData(); DoRoundAnimation(); continue fighting } }
  }
} else {                                  // next round, same scene
  roundNum++; kill all sprites; CreatePlayers(); cameras; AddPointsForLife(); InitLife();
  NewSceneSprites(); DoRoundAnimation(); continue
}
```
- Mode 1 (practice) never ends this way: the dummy can't die.
- The original calls sRun recursively. In JS, use a state machine.
- Life resets to 200 every round. Scores carry over within a match and are reset by InitScores at match start.

### 6.5 Fight-time keys (sCheckKeyDown @0x5260)
- **Esc (53)**: leave to SELECTION.
- **Cmd+Q**: quit.
- **'P' (35) or F15/Pause (113)**: pause.
  - Draws PICT **9000** "PAUSED – hit P to unpause" at (240,218)-(400,263).
  - Waits (sWaitPause), then extends destTime by the paused time.

---------------------------------------------------------------------------------------------------

## 7. HUD (drawn in 640x480 screen coordinates, over everything)

Visible only while the "draw life bars" flag (TOC+25082) is set. InitLife sets it; title, selection and scene selector clear it.

### 7.1 Life bars (InitLife @0x2c5b0, DrawLifeBars @0x2c82c)
Life max **200**, so 1 px per point. A bar is 200x7 px.

| Layout | slot 0 | slot 1 | slot 2 | slot 3 |
|---|---|---|---|---|
| 1-on-1 (numPlayers 1, or 2P mode 0) | (10,10)-(210,17) | (430,10)-(630,17) | – | – |
| Team modes (2P, mode != 0) | (10,10)-(210,17) | (10,38)-(210,45) | (430,10)-(630,17) | (430,38)-(630,45) |

Drawing, per bar:
1. Border rect = bar inset -2, i.e. (8,8)-(212,19), filled black.
2. Whole bar filled **dark red RGB(0x8000,0,0)**.
3. The life part `(left, top)-(left+life, bottom)` filled **bright red RGB(0xFFFF,0x08C2,0x06A2)**. Both bars fill from the left.

- If life <= 50 the life part **blinks**: a toggle flips every drawn frame; it is drawn bright red when the toggle is set and black otherwise.
- Low-life beep **sound 20** (snd 148), at most once per 30 ticks, while:
  - 1P: life[0] <= 50
  - 2P: life[0] < 50 or life[1] < 50

### 7.2 Round indicator and win markers (InitRoundGraphics @0x323f0, DrawRoundStuff @0x32668)
- PICT **152** is a 96x32 "1 2 3" strip. The current round's 32x32 cell (x = 32·roundNum) is copied opaquely to **(304,8)-(336,40)**.
- Win markers use PICT **153** (8x8). It is **not decoded** in assets/pict; draw a small 8x8 token, for example a red dot.

| Side | 1st win | 2nd win |
|---|---|---|
| Left (wins[0]) | (202,22)-(210,30) | (191,22)-(199,30) |
| Right (wins[1]) | (622,22)-(630,30) | (611,22)-(619,30) |

In team modes, all marker rects are shifted down 28 px (y 50-58).

### 7.3 Scores (InitScores @0x39120, DrawScores @0x38e04, ChangeScore @0x38dbc)
- score[4] (TOC+26396) plus a displayed value that rolls towards it by ±1 per frame.
- Boxes:
  - 1-on-1: slot 0 (15,22)-(105,33), slot 1 (435,22)-(525,33).
  - Teams: slot 0 (15,22)-(105,33), slot 1 (15,50)-(105,61), slot 2 (435,22)-(525,33), slot 3 (435,50)-(525,61).
- Drawn as a 1 px red frame around the box, black inside. Red number, size 9, font 1, right-aligned at right-2, baseline top+9.
- Scoring:
  - DoDamage: `score[attacker] += dmg`, and once more if the victim was in hurt state 5, so points double.
  - Only while the victim is not already dead; attacker -1 is ignored.
  - At round end: `score[i] += life[i]` for human slots.
  - ClearOpponentScores (each tournament step) zeroes the CPU scores.

### 7.4 Radar (InitRadar @0x33a1c, DrawRadar @0x33a70)
- Rect **(288,75)-(352,123)** = 64x48 = world/16. Red 1 px frame (287,74)-(353,124), black inside.
- Each living player is a 2x2 dot at `x = 287 + (left+16)/16, y = 74 + (top+16)/16`.
- Colours: slot 0 **red**, slot 1 **yellow**, slot 2 **blue**, slot 3 **green**. Slots 2 and 3 appear in team modes only.

### 7.5 Other HUD items
- Timer: §6.3.
- DrawTutorial: practice mode only (HandleTutorial, not analysed here).
- DrawHint: title screen hints.

---------------------------------------------------------------------------------------------------

## 8. Camera (sHandleCameras @0x20c4 and friends)

- View rect (TOC-18944) is 640x480, clamped to the world rect (TOC-18926, the background size) by sOffCamera.
- Camera 1 follows sprite 0. Set by `sSetCameraUp(0, pic, 32)`.
- Camera 2 follows sprite 1, and only when numPlayers == 2 (`sSetCameraUp2`). Otherwise it is "killed" (666).

**Single camera** (sHandleSingleCamera @0x1da0):
- No camera 2: centre on sprite 0's rect centre.
- Camera 2 exists: centre on the midpoint between the two sprites (from sCalcDistance; mid-x is between the facing edges).
- In both cases: view = centre ± (320,240), then clamp to the world.

**Two players** (sHandleCameras):
1. Each frame compute the gap between the two sprites: dx = horizontal gap between their facing edges, dy likewise.
2. If `dx <= 640 && dy <= 480`: one shared camera centred between them (split flag 0).
3. Otherwise **split screen** (split flag 1, sHandleDoubleCamera @0x1eb8):
   - Two 320x480 views. View 1 is centred on sprite 0 (±160,±240); view 2 on sprite 1.
   - Each is clamped to the world.
   - Rendered side by side: left half = P1, right half = P2.
4. The HUD is drawn once over the full 640x480.

Other modes:
- 1P: `sSetRenderOptions(1,0)`, never split.
- Menus: `sSetRenderOptions(0,0)` with the camera parked off-world (sOffCamera(-5000,-5000)), i.e. a fixed 640x480 screen.
- Tournament ladder: single camera on the player portrait.

---------------------------------------------------------------------------------------------------

## 9. Tournament (InitTournament @0x33498, OpenTournamentScreen @0x33228, CreateTournamentSprites @0x32f44)

**Opponent list** opp[12]:
- opp[0..10] = a random permutation of character ids 0..10, made by rejection sampling with rand(11).
- **opp[11] = 11 (Military Muskrat) is always the final boss.**
- The player's own character is not excluded, so mirror matches happen.
- place starts at 0. **Win the tournament after beating 12 opponents.** Demo: stop after the 6th match (place > 4 check at match end).

**Ladder screen**, shown before every tournament match:
- Background PICT **5000** (1024x768). Camera follows slot 0, single view.
- Opponent cells oppRect[i] = (368, 704-48i)-(400, 736-48i), a column climbing upwards.
- Player cells plRect[i] = oppRect[i] shifted (-48,+48), i.e. down-left of the opponent.
- Sprites:
  - The player portrait (template 15272, pic 5000, frame = char) at plRect[place].
  - In 2P, P2's portrait (frame chosen[1]) is offset +5,+5 and P1's -5,-5.
  - For each i: if i < place, a dead-body portrait (template 23272: pic 1151, frame opp[i]); otherwise a portrait 6000+opp[i] (template 15372). In 2P each gets a second copy offset +5,+5 and the first moves -5,-5.
- Animation: 12 frames (2 ticks each) moving the player portrait(s) up 4 px/frame (48 px total). Then wait 90 ticks or any input.
- Then `chosen[1] = opp[place]` (1P), or chosen[2] = chosen[3] = opp[place] (2P).
- The match uses a random scene (§5.1). Scores of the CPUs are cleared.

**Winning (DoWinScreen @0x33dbc):**
- PICT **10000** "YOU WIN!" (640x480), fade in.
- `ScrollText` of **STR# 128** (13 lines of victory story) scrolls in the rect (240,0)-(640,480). Size/params: (128,13,…,10,30,1,1).
- Then the high-score prompt (AskHighScore; PICT 9910 "YES!!! you got a high score", 9911 "NAME:").

---------------------------------------------------------------------------------------------------

## 10. Computer AI (HandleAI @0x34dfc, SetPercents @0x35ba4)

### 10.1 Difficulty

SetPercents(a, b, c, d) stores: `P0 = a`, `P01 = a+b`, (`a+b+c` stored but unused), `PS = d`.

| Difficulty | a | b | c | d |
|---|---|---|---|---|
| Easy (0) | 25 | 25 | 50 | 75 |
| Medium (1, default) | 30 | 25 | 45 | 50 |
| Hard (2) | 50 | 20 | 30 | 30 |

Meaning: `r = rand(100)`.
- r <= P0 → choice 0 "approach/attack".
- r <= P01 → choice 1 "retreat".
- else → choice 2 "random walk".
- Separately, `rand(100) > PS` → choice 3 "special move".
- So Easy makes a special 24 % of the time, Medium 49 %, Hard 69 %.

### 10.2 Per-frame logic
State per CPU sprite: goal (+90) and prevGoal (+92). rand(n) = 0..n-1.
```
function HandleAI(me) {
  if (me.action1==18 || me.action2==5) return;              // frozen / hurt
  if (me.action2==13 && me.char==3) return;                 // Invisible busy in special 13
  opp = GetOpp(...); o = rect(opp);
  if (me.invisible /*+96*/ && me.action2!=13 && rand(1200)>1185) { me.action2=13; me.info5=11; } // re-toggle visibility

  if (me.action2==19) {                                     // Super Squirrel flying (special "Fly")
    if (rand(5000)>4998) { me.action2=2; me.goal=0; }       // land
    if (me.goal==0) switch(rand(4)){case0:goal=1;case1:goal=3;case2:goal=21;case3:goal=20;}
    if (rand(1000)>990) goal=0;
    goal 1: action1=1, face towards opp (dir = (o.left+16 < me.left+16) ? 1 : 0);
            if horizontally overlapping (me.left+16>o.left && me.left<o.right) goal=0;
            if touching opp: goal=0, action2=2; if at world x-edge (right>=1024||left<=0) goal=0
    goal 3: action1=1, face away from opp (dir = (o.left+16 > me.left+16) ? 1 : 0); same exits
    goal 21: action1=21 (fly up), exit when top<=0;  goal 20: action1=20 (fly down), exit when bottom>=1024
    return;
  }

  if (me.goal==0) {
    if (me.action2==2 || me.action2==3) {                   // idle/airborne: pick a new goal
      r=rand(100); c = r<=P0?0 : r<=P01?1 : 2;
      if (life[me]<50  && rand(2)) c=1;                      // hurt -> retreat
      if (life[me]>=200&& rand(2)) c=0;                      // full life -> aggressive
      if (rand(100) > PS) c=3;                               // special move
      if (touching(o, me.rect)) c=0;
      if (c==0) { goal=1;                                    // approach (rand(1) is always 0)
                  if (touching && rand(100) > 100-P0) goal=2; }  // attack
      if (c==1) goal=3;                                      // retreat
      if (c==2) goal=[1,3,4][rand(3)];                       // approach / retreat / stand
      if (c==3) {                                            // special
        r=rand(100); lvl = r<=P0?0 : r<=P01?1 : 2;
        avail[i]=SpecialTable[me.char][lvl][i], i=0..3;
        pick a random i among those with avail[i]==1 (random tries without repeats; none -> -1);
        if (me.invisible && i==0) i=-1;                      // don't re-toggle visibility
        if (i!=-1) DoSpecialMove(me.slot, me.char, i);       // see the specials spec
        goal=0;
      }
    }
  } else switch (me.goal) {
    case 1: // APPROACH
      action1=1; dir = (o.left+16 < me.left+16) ? 1 : 0;
      if (me.left+16 > o.left && me.left < o.right) goal=0;  // reached (overlap in x)
      // (dead code: a jump when opp is >100px higher. The original compares o.bottom < o.top-100, never true)
      if (rand(1000)>990) goal=0; if (touching) goal=0; if (me.right>=1024||me.left<=0) goal=0;
    case 3: // RETREAT
      action1=1; dir = (o.left+16 < me.left+16) ? 0 : 1;      // face away
      if (rand(1000)>990) goal=0; if (at x-edge) goal=0; if (touching) goal=0;
    case 4: // STAND
      if (action2!=3) action2=2; if (rand(1000)>980) goal=0; if (touching) goal=0;
    case 2: // ATTACK (only acts if action2 is 2 or 3)
      if (action2==2) switch(rand(4)) {
          case 0: action1=4;  /* BUG: sets action1 not action2 -> no attack */
          case 1: action2=6;  /* kick */
          case 2: action2 = rand(3)<2 ? 7 /*uppercut*/ : 9 /*power slam*/;
          case 3: /* nothing (the code tests ==4, unreachable) */ }
      else if (action2==3) action2 = rand(2)==0 ? 11 /*flying side kick*/ : 12 /*jump spin kick*/;
      goal=0;
    case 20/21: as in the flying block (action1=20/21 with the same exits).
  }
  // random hop while walking
  if (me.action1==1 && rand(1000)>980 && me.action2==2 && OnSurface(me)) { me.action2=3; me.vy=-17; }
  // character-specific fixes while in specials
  if (me.char==7 /*George*/ && me.action2==13 /*Drive By*/) {
     if (me.right>=1024||me.left<=0) dir^=1;
     if (rand(1500)>1490) { goal=0; action2=2; } }
  if (me.char==9 /*Super*/ && me.action2==14 /*Chase*/ && touching) { goal=0; action1=2; action2=2; }
  if (me.char==1 /*Speedy*/ && action2 in {13,14,15} && at x-edge) dir^=1;
  me.prevGoal = me.goal;
}
```
"touching" = `sDetectCollision(oppRect, myRect, 0,0,0,0)`, a plain rect overlap.

Notes:
- The AI writes action1/action2 directly. It skips the input path, so attacks set by the AI play no sound and do not reset the power-slam counters (info3/4).
- Walking still needs action1 == 1 refreshed every frame. HandlePlayer2 resets action1 to 2 after 2 ticks (see core.md); the AI refreshes it every frame while goal 1 or 3 is active.

### 10.3 Special-move availability table (InitSpecialMoves @0x35bf0, EvalSpecialMove @0x360a4)

`avail[char][level][i]`. Special index i follows the order in the brief (e.g. Ed: 0 Machine Gun Nuts, 1 Tri Ball, 2 Atomic Scatter, 3 Teleport).

| char | lvl 0 (aggressive) | lvl 1 (defensive) | lvl 2 |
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

Storage: char·24 + {lvl0: +8, lvl1: +0, lvl2: +16} + 2i, at TOC+25808.

---------------------------------------------------------------------------------------------------

## 11. Sounds and music

`sPlaySound(n)` plays **snd 128+n** on the first free of 15 channels. If all are busy it is dropped. Only n = 0..20 are loaded.

| n | snd id (asset) | len | Used for |
|---|---|---|---|
| 0 | 128 "Monkey Farm" | 6.9 s | intro jingle (sDoStarting) |
| 1 | 129 | 0.15 s | intro letter drop; title button pressed |
| 2 | 130 | 0.19 s | jump from the ground (sCheckKeyDown) |
| 3-7 | 131-135 | 0.3-0.9 s | **hit**: `3+rand(5)` in DoDamage on every damage call (HandlePlayer also uses 3 and 4 directly) |
| 8-14 | 136-142 | 0.2-5.7 s | attack yells/whooshes: `8+rand(7)` for power slam, flying side kick, jump spin kick |
| 11 | 139 | 5.7 s | also Kathy's special (Sonic Scream?) |
| 15 | 143 "Dialog Open" | 1.2 s | title, selection and options screens open; KillSpriteControls |
| 16 | 144 "Click 1" | 0.14 s | button click/leave, menu selections, scene arrows, credits |
| 17 | 145 "Explosion" | 1.8 s | NewExplosion |
| 18 | 146 "Over" | 0.25 s | mouse hover over a button; character cursor moved |
| 19 | 147 "Click 2" | 0.24 s | options category opened (Sound/Music/Blood/Diff/Time) |
| 20 | 148 | 0.43 s | low-life warning beep (every ≥30 ticks) |

(snd 150 is never played.) Sound pref 0 disables all sounds (TOC-28838).

**Music:** a single track, **snd 1000** (25.3 s). It starts at the title with `sPlayMusic(0)` and loops seamlessly via a sound callback. It never changes during play and is turned off by the music pref.

---------------------------------------------------------------------------------------------------

## 12. Preferences (sDefaultPrefs @0x42b0)

| Pref | Default | Values |
|---|---|---|
| sound | 1 | 1 on, 0 off |
| music | 1 | 1 on, 0 off |
| blood | **2** | 0 red (On), 1 Off, 2 Yellow |
| difficulty | 1 | 0 Easy, 1 Medium, 2 Hard |
| time | 1 | 0 = 0:30, 1 = 1:00, 2 = 1:30, 3 = unlimited |

Default keys (char, keycode), index 0..13:

| Player | Left | Up/Jump | Right | Down | key4 | key5 | key6 |
|---|---|---|---|---|---|---|---|
| P1 | A(0) | W(13) | D(2) | S(1) | E(14) | Space(49) | Q(12) |
| P2 | kp4(86) | kp8(91) | kp6(88) | kp5(87) | kp9(92) | kp0(82) | kp7(89) |

The meaning of key4-6 is covered in input.md.

---------------------------------------------------------------------------------------------------

## 13. Asset quick reference (PICTs)

| PICT | Use |
|---|---|
| 5128 + 5129-5139 + 5140 | intro (background, letters, "SOFTWARE") |
| 156 | loading screen |
| 7000 | title background |
| 158 | "credits" button art (94x52) |
| 4000 / 157 | character select (registered / demo) |
| 11000 | scene selector |
| 10001-10008 | scene thumbnails |
| 8000 / 12000 / 13000 / 14000 / 15000 | Forest / Field / Tundra / Great Wall / City |
| 5000 | tournament ladder |
| 10000 | YOU WIN |
| 151 | Round banner strip |
| 152 | round digits |
| 153 | win marker (not decoded) |
| 154 | snowflake |
| 9000 | PAUSED |
| 159 | high scores |
| 9910 / 9911 | high-score entry |
| 1000 | "Hide your nuts" info/registration screen (UNSURE) |
| 3000 | blank frame (options/keys) |
| 600 | "KEYS" title |
| 800, 802-808 | registration/nag dialogs |
| 129-150, 155 | 100x32x3 menu buttons |
| 2000 | 128x128 PICT, not decoded, use unknown |

Text resources: STR# 128 = victory story, 129 = credits, 130 = hints.

## 14. Open points / UNSURE
- Title button state 0 draws frame -1 (draw frame 0).
- DoRoundAnimation speed: no frame wait in the original.
- Whether humans are frozen during the Round banner: not checked here (see input.md/core.md).
- PICT 153 (win marker) and PICT 2000 are not decoded.
- Hazards and the practice dummy: the acorn, snowball and bird loops target slots 0/1 even when slot 1 is the dummy. DoDamage is a no-op in practice mode anyway.
- Meaning of the third SetPercents value c (stored, never read).
