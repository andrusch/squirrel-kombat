// The 30 poses an artist draws (all facing right), in sheet order: 6 columns x 5 rows.
// frame = the game's frame offset for the right-facing sprite, left = its mirrored twin.
const P = (name, frame, left) => ({ name, frame, left });
export const COLS = 6;
export const POSES = [
  P('Stand A', 0, 5), P('Stand B / walk 1', 1, 6), P('Walk 2', 2, 7), P('Walk 3', 3, 8), P('Walk 4', 4, 9), P('Hurt', 22, 23),
  P('Jump tumble 1', 10, 14), P('Jump tumble 2', 11, 15), P('Jump tumble 3', 12, 16), P('Jump tumble 4', 13, 17), P('Flying kick', 56, 57), P('Knocked flying', 34, 35),
  P('Punch 1', 18, 20), P('Punch 2', 19, 21), P('Uppercut 1', 28, 31), P('Uppercut 2', 29, 32), P('Uppercut 3', 30, 33), P('KO', 58, 59),
  P('Spin kick 1', 36, 40), P('Spin kick 2', 37, 41), P('Spin kick 3', 38, 42), P('Spin kick 4', 39, 43), P('Kick 1', 24, 26), P('Kick 2', 25, 27),
  P('Slam 1', 44, 48), P('Slam 2', 45, 49), P('Slam 3', 46, 50), P('Slam 4', 47, 51), P('Throw 1', 52, 54), P('Throw 2', 53, 55),
];
