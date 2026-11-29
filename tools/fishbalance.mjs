// How catchable each fish difficulty is: the catch mini-game played at 60 steps a second by a steady automatic player (40 tries
// each), and by doing nothing (20 tries each). Run after changing CatchGame: node tools/fishbalance.mjs
import { CatchGame } from '../src/play/fishing.js';
// a simple player: hold when the fish is above the middle of the zone, allowing for the zone's speed (looks a little ahead)
const play = (g) => { for (let i = 0; i < 60 * 120; i++) { const mid = g.zone + g.zoneSize / 2 + g.zoneSpeed * 0.18; const r = g.update(1 / 60, g.fishAt > mid); if (r) return [r, i / 60]; } return ['timeout', 120]; };
const lazy = (g) => { for (let i = 0; i < 60 * 120; i++) { const r = g.update(1 / 60, false); if (r) return [r, i / 60]; } return ['timeout', 120]; };
for (let d = 1; d <= 5; d++) {
  let won = 0, time = 0, lost0 = 0;
  for (let k = 0; k < 40; k++) { const [r, t] = play(new CatchGame({ difficulty: d })); if (r === 'caught') { won++; time += t; } }
  for (let k = 0; k < 20; k++) if (lazy(new CatchGame({ difficulty: d }))[0] === 'lost') lost0++;
  console.log(`difficulty ${d}: steady player catches ${won}/40 (avg ${(time / Math.max(1, won)).toFixed(1)} s); doing nothing loses ${lost0}/20`);
}
