// Farming, as in the first version: till grass or dirt with a hoe; plant seeds (or a carrot, potato or onion) on tilled soil;
// crops grow stage by stage, but only on WET soil and only while their land is loaded. Soil is wet when water is within 4 blocks
// (beside it or one block down: Minecraft's rule), or when a water bucket is poured on it (a 3 x 3 patch).
// A ripe crop gives its harvest and extra seeds; an unripe one gives its seed back.
//
// Growing crops are remembered by position with the time left to their next stage, and saved with the world.
import { BLOCK, BLOCKS, CROP_STAGES } from '../world/blocks.js';

/** seconds: [min, max] from planting to ripe; produce and extra: [item, min, max] when ripe (the first version's numbers). */
export const CROPS = {
  wheat:  { seed: 'wheat_seeds', seconds: [900, 1080], produce: ['wheat', 1, 1], extra: ['wheat_seeds', 0, 3] },
  carrot: { seed: 'carrot', seconds: [600, 720], produce: ['carrot', 1, 3], extra: null },
  potato: { seed: 'potato', seconds: [600, 720], produce: ['potato', 1, 3], extra: null },
  onion:  { seed: 'onion', seconds: [660, 780], produce: ['onion', 1, 3], extra: null },
};
const HYDRATE_REACH = 4;
const CHECK_EVERY = 1;                          // seconds between growth checks

const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const stageBlock = (crop, stage) => BLOCK[`${crop}_${stage}`];
const stageSeconds = crop => { const [lo, hi] = CROPS[crop].seconds; return (lo + Math.random() * (hi - lo)) / (CROP_STAGES[crop] - 1); };
const isSoil = id => id === BLOCK.tilled_soil || id === BLOCK.tilled_soil_wet;

export class Farming {
  constructor(saved = null) {
    /** "x,y,z" -> seconds until the next stage */
    this.growing = new Map(Object.entries(saved ?? {}));
    this.timer = 0;
  }

  toJSON() { return Object.fromEntries(this.growing); }

  /** Till the block (grass or dirt with nothing solid on top). Returns true if it did. */
  till(world, x, y, z) {
    const id = world.getBlock(x, y, z), above = world.getBlock(x, y + 1, z);
    if (id !== BLOCK.grass && id !== BLOCK.dirt) return false;
    if (above !== BLOCK.air && above !== BLOCK.tall_grass) return false;
    if (above === BLOCK.tall_grass) world.setBlock(x, y + 1, z, BLOCK.air);
    world.setBlock(x, y, z, nearWater(world, x, y, z) ? BLOCK.tilled_soil_wet : BLOCK.tilled_soil);
    return true;
  }

  /** Plant a crop on top of tilled soil. Returns true if it did. */
  plant(world, crop, x, y, z) {
    if (!isSoil(world.getBlock(x, y, z)) || world.getBlock(x, y + 1, z) !== BLOCK.air) return false;
    world.setBlock(x, y + 1, z, stageBlock(crop, 0));
    this.growing.set(`${x},${y + 1},${z}`, stageSeconds(crop));
    return true;
  }

  /** Pour a water bucket on soil: the 3 x 3 patch round it becomes wet. */
  water(world, x, y, z) {
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (world.getBlock(x + dx, y, z + dz) === BLOCK.tilled_soil) world.setBlock(x + dx, y, z + dz, BLOCK.tilled_soil_wet);
  }

  /** What breaking this crop block gives: its harvest when ripe, its seed back when not. */
  harvest(block) {
    const { crop, stage } = block.crop, c = CROPS[crop];
    if (stage < CROP_STAGES[crop] - 1) return [[c.seed, 1]];
    return [c.produce, c.extra].filter(Boolean).map(([key, lo, hi]) => [key, randInt(lo, hi)]).filter(([, n]) => n > 0);
  }

  /** Grow: once a second, each crop on wet soil in loaded land counts down to its next stage. */
  update(dt, world) {
    if ((this.timer += dt) < CHECK_EVERY) return;
    const step = this.timer;
    this.timer = 0;
    for (const [key, left] of this.growing) {
      const [x, y, z] = key.split(',').map(Number);
      if (!world.isAreaLoaded(x, z, 0)) continue;
      const b = BLOCKS[world.getBlock(x, y, z)];
      if (!b.crop) { this.growing.delete(key); continue; }                   // broken or replaced
      const soil = world.getBlock(x, y - 1, z);
      if (soil === BLOCK.tilled_soil && nearWater(world, x, y - 1, z)) world.setBlock(x, y - 1, z, BLOCK.tilled_soil_wet);
      if (world.getBlock(x, y - 1, z) !== BLOCK.tilled_soil_wet) continue;    // dry soil: no growth
      const t = left - step;
      if (t > 0) { this.growing.set(key, t); continue; }
      const { crop, stage } = b.crop, next = stage + 1;
      world.setBlock(x, y, z, stageBlock(crop, next));
      if (next >= CROP_STAGES[crop] - 1) this.growing.delete(key); else this.growing.set(key, stageSeconds(crop));
    }
  }
}

/** Is there water within reach of this soil block (beside it at the same level, or one block lower)? */
function nearWater(world, x, y, z) {
  for (let dx = -HYDRATE_REACH; dx <= HYDRATE_REACH; dx++) for (let dz = -HYDRATE_REACH; dz <= HYDRATE_REACH; dz++)
    for (let dy = -1; dy <= 0; dy++) if (world.getBlock(x + dx, y + dy, z + dz) === BLOCK.water) return true;
  return false;
}
