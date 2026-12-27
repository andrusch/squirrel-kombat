# Squirrel Kombat (web)

A browser remake of **Squirrel Kombat**, the 1999 Mac OS 9 shareware fighting game by Monkey Farm Software, rebuilt from the original `.sit` archive. All art, sounds and music are the original resources. Gameplay is ported from a disassembly of the original PowerPC code.

Built with Next.js. The page is fully static, so it deploys to Vercel as-is.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:3000, click to start (this also unlocks audio).

## Deploy to Vercel

Push this folder to a Git repo and import it in Vercel with the default Next.js settings, or run:

```bash
npx vercel
```

No environment variables or services are needed. Preferences, key bindings and high scores are stored in the browser's `localStorage`.

## Controls (original defaults, rebindable under Options → Keys)

| | Player 1 | Player 2 |
|---|---|---|
| Walk left / right | A / D | Num 4 / Num 6 (or J / L) |
| Jump | W | Num 8 (or I) |
| Punch | S | Num 5 (or K) |
| Kick | E | Num 9 (or O) |
| Uppercut | Space | Num 0 (or /) |
| Spin kick | Q | Num 7 (or U) |

P or Esc pauses and unpauses. While paused, M opens your fighter's move list (N for player 2) and X quits to character select. In the move list, Esc goes straight back to the fight and M returns to the pause menu. On character select, click a fighter's ? badge or press M for the same list.

Combos: Uppercut→Punch = Throw, Uppercut→Jump = Power Slam, Jump→Kick = Flying Side Kick, Jump→Spin = Jump Spin Kick.
Special moves are 3–5 key sequences per fighter (see `re/specs/input.md`). Left/right in a sequence work in either direction.

Secrets from the original:
- Type **FIREMONKEY** on the title screen to toggle Super Blood.
- On character select, press **A W D S Space Q** to unlock Military Muskrat. Winning the tournament unlocks him too (new in this version), and the unlock is saved in the browser.

## How it was made

1. `re/tools/sit5.py` + `arsenic.py` unpack the StuffIt 5 archive, including StuffIt's "Arsenic" (method 15) compression.
2. `rsrc.py`, `imgs.py`, `snd.py`, `atlas.py` decode the resource fork: 1,072 `cicn` sprites → `public/assets/sprites.png`, 77 `PICT`s → `public/assets/pict/*.png`, `snd ` resources (including IMA4 ADPCM) → WAV.
3. `pef.py`, `loader.py`, `ppc.py`, `annot.py` unpack the PEF code fragment and disassemble it. The compiler left function names in, and the tools annotate globals and Toolbox calls.
4. `re/tools/icons.py` + `card.py` build the favicon (the original app icon), Apple touch icon and social card.
5. `re/specs/*.md` document the engine, controls, AI, game flow and all 48 special moves, with addresses in the original code.

## Code map (`src/game`)

| File | Contents |
|---|---|
| `engine.js` | sprite table, rect collision, one-way platforms, sparks/blood, screen shake |
| `player.js` | input, key-sequence recorder, the 12 basic/combo moves, hit-stun, freeze, death, dummy, damage and scoring |
| `chars.js`, `chars2.js` | specials and projectiles for the 12 original fighters |
| `chars3.js` | specials for new fighters (Volt) |
| `moves.js`, `movelist.js` | move descriptions and the move-list screen |
| `ai.js` | computer opponent and difficulty levels |
| `ambient.js` | scene hazards: acorns, nest birds, snowballs, elevator, leaves, butterflies, flocks |
| `fight.js` | rounds, timer, cameras (incl. split screen), HUD |
| `screens.js` | intro, title, options, keys, character/scene select, tournament ladder, win screen, high scores, credits |

## Adding a fighter

1. **Art**: add a recolor to `tools/recolor.mjs` and run `node tools/recolor.mjs`, or get new art drawn. [`docs/character-art`](docs/character-art/README.md) has a brief to give an AI artist, a pose reference, and the import steps (`tools/import-art.mjs`). Add the name to `FIGHTER_SHEETS` in `assets.js`.
2. **Stats**: add a line to `CHARS` in `player.js`, and an index constant next to `VOLT`.
3. **Specials**: add four moves and a handler in `chars3.js`.
4. **Computer opponent and move list**: add a row to `AVAIL` in `ai.js` and to `SPECIAL_DESC` in `moves.js`.

Character select and the tournament pick up new fighters automatically.

## Differences from the original

- Original bugs fixed:
  - Player 2 can leave Super Squirrel's Fly mode.
  - The AI's broken attack branches now attack.
  - Thrown objects knock the target away from the thrower instead of always to the left.
- George can leave Drive By with kick, uppercut or spin. In the original only being hit ended it.
- Player 2 gets laptop-friendly alternate keys.
- **Volt** is a new fighter: a recolored Speedy with specials remixed from Speedy, Mech and Ed. The tournament is 13 matches instead of 12 to include him.
- Esc pauses instead of quitting the fight.
- All 5 arenas and all 11 original fighters are available. The archive contains the registered copy, so the demo limits don't apply.

Squirrel Kombat © 1999 Monkey Farm Software. This is a fan preservation port.
