# Making art for a new fighter

- [`BRIEF.md`](BRIEF.md): the instructions to give an AI artist (or a person). Fill in the character section at the top.
- [`pose-reference.png`](pose-reference.png): all 30 poses, numbered, to attach with the brief. It uses the original game's artwork, © Monkey Farm Software, so treat it as a pose guide only.

## Working with an image generator

Image generators rarely get 30 consistent poses in one go. This order works better:

1. **Design first.** Attach nothing but the character section and ask for pose 1 only, on a flat magenta background. Repeat until you like it.
2. **Go row by row.** Start each request with the approved pose 1 image, `pose-reference.png` and the brief. For example:

   > Using the attached character exactly as designed, draw row 2 of the brief (poses 7 to 12) as six equal square cells in one row, 1536 × 256, on flat #FF00FF. Match the numbered poses in the reference image for position and scale only. Same colors, outline and proportions as the attached character. No labels or grid lines.

3. **Fix single poses.** Ask for just the bad pose as a square image and save it as `pose-14.png` (or whichever number).
4. **Join the rows** into one 6 × 5 `sheet.png`, or save every pose as its own `pose-1.png` to `pose-30.png`. The importer accepts either, or a mix.

If the generator only outputs fixed sizes, ask for one pose at a time and use the `pose-N.png` files.

## Putting it in the game

Put the files in a folder, for example `art/bucky/`, and run:

```bash
node tools/import-art.mjs bucky art/bucky --index 13 --pic 1300
```

- `--index` is the fighter's position in `CHARS` in `src/game/player.js`. The next free one is 13.
- `--pic` is the first sprite id. Each fighter needs 60, plus 2 per special pose. Use 1300, 1400, 1500 and so on; the tool refuses ids that are taken.
- `--palette 000000,ffffff,c0392b,...` (optional) snaps every pixel to the listed colors. Use it when the generator's colors drift between poses.

The tool shrinks each pose to 32 × 32, removes the background, makes the left-facing copies and portraits, and warns about poses that look wrong. Open `preview.png` in the art folder to check the result. Expect to tidy a few pixels by hand in `public/assets/fighters/<name>.png`; running the tool again overwrites those edits.

Then add the fighter's stats, specials, computer opponent and move list: see "Adding a fighter" in the [main README](../../README.md).

Special pose 31 becomes frames 60 (right) and 61 (left), pose 32 becomes 62 and 63, and so on. New projectiles and effects aren't covered by the importer; reuse the existing ones or add them in code.
