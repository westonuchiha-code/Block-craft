// Distant land: a coarse sample of the land far beyond the loaded chunks, built by the workers and drawn by render/farland.js.
// The world is cut into far tiles 256 blocks square; a tile is sampled every `step` blocks (8 near, 16 further out). Each sample
// is the middle of a cell `step` blocks square, and records the height of the ground there, the block on top, the biome, and how
// wooded it is (from the generator's own tree-density map, so forests show where the trees really grow). A ring of samples one
// cell outside the tile is included, so the tile's edges can be drawn without asking its neighbours.
import { SEA_LEVEL, TREE_LINE } from './constants.js';
import { BLOCK } from './blocks.js';
import { BIOME } from './biomes.js';

export const FAR_TILE = 256;

/** @returns {{ n: number, height: Int16Array, top: Uint16Array, biome: Uint8Array, wooded: Uint8Array }} n cells a side, arrays (n+2)^2 */
export function buildFarTile(generator, tx, tz, step) {
  const n = FAR_TILE / step, N = n + 2;
  const height = new Int16Array(N * N), top = new Uint16Array(N * N), biome = new Uint8Array(N * N), wooded = new Uint8Array(N * N);
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const x = tx * FAR_TILE + i * step + (step >> 1), z = tz * FAR_TILE + j * step + (step >> 1);
    const c = generator.column(x, z), k = (j + 1) * N + (i + 1);
    height[k] = c.h;
    top[k] = c.h < SEA_LEVEL ? (c.biome === BIOME.frost ? BLOCK.ice : BLOCK.water) : c.top;
    biome[k] = c.biome;
    const treeGround = c.top === BLOCK.grass || (c.top === BLOCK.snow && c.h < TREE_LINE);
    if (treeGround && c.h > SEA_LEVEL + 1) {
      const chance = generator.treeChance(x, z);           // 0.005 (scattered trees) .. 0.055 (thick forest)
      wooded[k] = chance > 0.03 ? 2 : chance > 0.015 ? 1 : 0;
    }
  }
  return { n, height, top, biome, wooded };
}
