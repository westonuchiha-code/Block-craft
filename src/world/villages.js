// Villages, as in the first version: the world is cut into regions REGION blocks square; 70% of them hold a village (the region at
// the world's start always tries), on the first spot of open, fairly level grassland found in it. A village is planned once from
// the seed and the shape of the land, and stamped into chunks as they are built (the workers and the game plan the same village).
//
// A village: a paved plaza round a covered well, lamp posts at its corners; houses in a ring round it, each facing it, with a
// doorway, glass windows, a stepped roof, a bed, a torch and its owner's work station; two farm plots of wet tilled soil round a
// water channel, growing the four crops; dirt paths from every door to the plaza. Walls and wood suit the biome.
import { BLOCK } from './blocks.js';
import { BIOMES } from './biomes.js';
import { SEA_LEVEL } from './constants.js';
import { hash3, makeRng } from '../core/noise.js';

export const REGION = 192;
const RADIUS = 40;                                     // how far a village's blocks can reach from its plaza
// names (the first version's parts): a word and an ending, chosen by the region
const NAME_A = ['Raven', 'Oak', 'Stone', 'Thorn', 'Ash', 'Elder', 'Black', 'Wolf', 'Mill', 'Brook', 'Iron', 'Fern', 'Mead', 'Hollow', 'Grey', 'Cold'];
const TAVERN_A = ['Gilded', 'Drunken', 'Laughing', 'Black', 'Red', 'Silver', 'Sleeping', 'Dancing', 'Howling', 'Lucky', 'Rusty', 'Crooked'];
const TAVERN_N = ['Stag', 'Griffin', 'Dragon', 'Boar', 'Lantern', 'Barrel', 'Hound', 'Rat', 'Crow', 'Maiden', 'Knight', 'Ogre'];
const NAME_B = ['ford', 'wick', 'dale', 'stead', 'mere', 'haven', 'cross', 'field', 'hold', 'bury', 'moor', 'well', 'gate', 'ton'];
export const JOBS = ['farmer', 'blacksmith', 'baker', 'fisher', 'villager', 'guard', 'cleric', 'librarian', 'farmer', 'villager'];

/** Building materials by biome. */
const STYLE = {
  forest:    { wall: 'oak_planks', post: 'oak_log', roof: 'spruce_planks', floor: 'oak_planks' },
  autumn:    { wall: 'birch_planks', post: 'maple_log', roof: 'maple_planks', floor: 'oak_planks' },
  highlands: { wall: 'spruce_planks', post: 'spruce_log', roof: 'oak_planks', floor: 'spruce_planks' },
  frost:     { wall: 'spruce_planks', post: 'spruce_log', roof: 'birch_planks', floor: 'spruce_planks' },
  desert:    { wall: 'sandstone', post: 'palm_log', roof: 'palm_planks', floor: 'sandstone' },
};

/** Villages planned so far, by region "rx,rz" (null: none there). */
export function createVillages(generator, seed) {
  const cache = new Map();

  /** The village in a region, or null. */
  function villageInRegion(rx, rz) {
    const key = `${rx},${rz}`;
    if (cache.has(key)) return cache.get(key);
    let v = null;
    if ((rx === 0 && rz === 0) || hash3(rx, 11, rz, seed + 400) < 0.7) {
      const rnd = makeRng(Math.floor(hash3(rx, 12, rz, seed + 401) * 4294967295));
      const G = 10, N = Math.floor((REGION - 92) / G) + 1, start = Math.floor(rnd() * N * N);
      for (let i = 0; i < N * N && !v; i++) {
        const k = (start + i * 37) % (N * N);
        const cx = rx * REGION + 46 + (k % N) * G, cz = rz * REGION + 46 + Math.floor(k / N) * G;
        if (siteOk(cx, cz)) v = plan(cx, cz, rnd);
      }
      if (v) {
        v.key = `${v.cx},${v.cz}`;
        v.tavernName = `The ${TAVERN_A[Math.floor(hash3(rx, 81, rz, seed + 471) * 12)]} ${TAVERN_N[Math.floor(hash3(rx, 82, rz, seed + 471) * 12)]}`;
        v.name = NAME_A[Math.floor(hash3(rx, 31, rz, seed + 700) * NAME_A.length)] + NAME_B[Math.floor(hash3(rx, 32, rz, seed + 701) * NAME_B.length)];
      }
    }
    cache.set(key, v);
    return v;
  }

  /** Open, fairly level grassland: the middle all grass above the sea, the ground within 8 blocks of level. */
  function siteOk(cx, cz) {
    let lo = 999, hi = -999;
    for (const r of [0, 9, 18, 27]) for (let a = 0; a < 8; a++) {
      const c = generator.column(Math.round(cx + Math.cos(a * 0.785) * r), Math.round(cz + Math.sin(a * 0.785) * r));
      if (c.top !== BLOCK.grass && c.top !== BLOCK.snow && c.top !== BLOCK.sand || c.h <= SEA_LEVEL + 1 || c.mesa) { if (r < 27) return false; continue; }
      lo = Math.min(lo, c.h); hi = Math.max(hi, c.h);
      if (r === 0) break;
    }
    return hi - lo <= 8;
  }

  function plan(cx, cz, rnd) {
    const g = generator.column(cx, cz).h, biome = BIOMES[generator.biomeAt(cx, cz)].key;
    const style = Object.fromEntries(Object.entries(STYLE[biome] ?? STYLE.forest).map(([k, b]) => [k, BLOCK[b]]));
    const v = { cx, cz, g, biome, houses: [], farms: [], byChunk: new Map() };
    const blocks = new Map(), heights = new Map(), rects = [];
    const put = (x, y, z, id) => { if (y > 0 && y < 255) blocks.set(`${x},${y},${z}`, id); };
    const ground = (x, z) => heights.get(`${x},${z}`) ?? generator.column(x, z).h;
    const clearAbove = (x, z, from, to) => { for (let y = from; y <= to; y++) put(x, y, z, BLOCK.air); };
    const overlaps = (R, m) => rects.some(o => R.x0 - m <= o.x1 && R.x1 + m >= o.x0 && R.z0 - m <= o.z1 && R.z1 + m >= o.z0);

    // ---- the plaza: paving round a covered well, a gentle bank round it, lamp posts at the corners ----
    for (let dx = -10; dx <= 10; dx++) for (let dz = -10; dz <= 10; dz++) {
      const d2 = dx * dx + dz * dz, x = cx + dx, z = cz + dz, th = generator.column(x, z).h;
      if (d2 <= 38) {
        for (let y = Math.min(th, g) - 3; y < g; y++) put(x, y, z, BLOCK.dirt);
        put(x, g, z, d2 <= 14 ? BLOCK.stone_bricks : BLOCK.dirt_path);
        clearAbove(x, z, g + 1, Math.max(th, g) + 12);
        heights.set(`${x},${z}`, g);
      } else if (d2 <= 100 && th !== g) {                   // the bank: the ground eases from the plaza to the land round it
        const nh = Math.round(g + (th - g) * Math.min(1, (Math.sqrt(d2) - 6) / 4));
        for (let y = Math.min(th, nh) - 1; y < nh; y++) put(x, y, z, BLOCK.dirt);
        put(x, nh, z, generator.column(x, z).top === BLOCK.sand ? BLOCK.sand : BLOCK.grass);
        clearAbove(x, z, nh + 1, Math.max(th, nh) + 3);
        heights.set(`${x},${z}`, nh);
      }
    }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const x = cx + dx, z = cz + dz;
      if (dx || dz) { for (let y = g - 2; y <= g + 1; y++) put(x, y, z, BLOCK.stone_bricks); }
      else { put(x, g + 1, z, BLOCK.air); for (let y = g - 2; y <= g; y++) put(x, y, z, BLOCK.water); put(x, g - 3, z, BLOCK.stone_bricks); }
      put(x, g + 4, z, style.roof);
    }
    for (const [dx, dz] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) { put(cx + dx, g + 2, cz + dz, style.post); put(cx + dx, g + 3, cz + dz, style.post); }
    for (const [dx, dz] of [[-4, -4], [4, 4], [-4, 4], [4, -4]]) { put(cx + dx, g + 1, cz + dz, style.post); put(cx + dx, g + 2, cz + dz, style.post); put(cx + dx, g + 3, cz + dz, BLOCK.torch); }
    rects.push({ x0: cx - 6, z0: cz - 6, x1: cx + 6, z1: cz + 6 });

    // ---- houses and farms on a ring round the plaza, each facing it ----
    const n = 5 + Math.floor(rnd() * 4), jobs = JOBS.slice();
    for (let i = jobs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [jobs[i], jobs[j]] = [jobs[j], jobs[i]]; }
    const a0 = rnd() * Math.PI * 2;
    for (let i = 0; i < n + 2; i++) {
      const farm = i >= n;
      for (let tries = 0; tries < 6; tries++) {
        const ang = a0 + (i + (rnd() - 0.5) * 0.5) / n * Math.PI * 2 + (farm ? 0.4 : 0) + tries * 0.37;
        const dist = (farm ? 25 : 14) + rnd() * 8 + tries * 2;
        const hx = Math.round(cx + Math.cos(ang) * dist), hz = Math.round(cz + Math.sin(ang) * dist);
        const w = farm ? 7 : 5 + 2 * Math.floor(rnd() * 3), d = farm ? 9 : 5 + 2 * Math.floor(rnd() * 2);
        // the side facing the plaza: 0 north (-z), 1 east, 2 south, 3 west
        const ddx = cx - hx, ddz = cz - hz, facing = Math.abs(ddx) > Math.abs(ddz) ? (ddx > 0 ? 1 : 3) : (ddz > 0 ? 2 : 0);
        const W = facing & 1 ? d : w, D = facing & 1 ? w : d;
        const R = { x0: hx - (W - 1) / 2, z0: hz - (D - 1) / 2, x1: hx + (W - 1) / 2, z1: hz + (D - 1) / 2 };
        if (overlaps(R, 2) || Math.max(Math.abs(R.x0 - cx), Math.abs(R.x1 - cx), Math.abs(R.z0 - cz), Math.abs(R.z1 - cz)) > RADIUS - 4) continue;
        let lo = 999, hi = -999, sum = 0, cnt = 0, wet = false;
        for (let x = R.x0; x <= R.x1; x++) for (let z = R.z0; z <= R.z1; z++) {
          const c = generator.column(x, z), h = ground(x, z);
          if (c.h <= SEA_LEVEL) wet = true;
          lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; cnt++;
        }
        if (wet || hi - lo > 4) continue;
        rects.push(R);
        const y = Math.round(sum / cnt);
        if (farm) buildFarm(R, y); else buildHouse(R, y, facing, jobs[i % jobs.length]);
        break;
      }
    }

    function foundation(R, y, top) {
      for (let x = R.x0; x <= R.x1; x++) for (let z = R.z0; z <= R.z1; z++) {
        const th = ground(x, z);
        for (let yy = Math.min(th, y) - 2; yy < y; yy++) put(x, yy, z, BLOCK.cobblestone);
        put(x, y, z, top(x, z));
        clearAbove(x, z, y + 1, Math.max(th, y) + 14);
        heights.set(`${x},${z}`, y);
      }
    }

    function buildHouse(R, y, facing, job) {
      foundation(R, y, () => style.floor);
      const H = 3;                                                       // inside height
      for (let x = R.x0; x <= R.x1; x++) for (let z = R.z0; z <= R.z1; z++) {
        const edgeX = x === R.x0 || x === R.x1, edgeZ = z === R.z0 || z === R.z1;
        for (let yy = y + 1; yy <= y + H; yy++) put(x, yy, z, edgeX && edgeZ ? style.post : edgeX || edgeZ ? style.wall : BLOCK.air);
        if (edgeX || edgeZ) put(x, y + H + 1, z, style.post);           // a beam round the top of the walls
      }
      // the stepped roof: layers that shrink by one each way, starting one wider than the walls
      for (let k = 0; ; k++) {
        const x0 = R.x0 - 1 + k, x1 = R.x1 + 1 - k, z0 = R.z0 - 1 + k, z1 = R.z1 + 1 - k;
        if (x0 > x1 || z0 > z1) break;
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (x === x0 || x === x1 || z === z0 || z === z1 || x1 - x0 < 2 || z1 - z0 < 2) put(x, y + H + 2 + k, z, style.roof);
      }
      // the door (a two-high opening) in the middle of the wall facing the plaza, and the step outside it
      const mx = (R.x0 + R.x1) / 2, mz = (R.z0 + R.z1) / 2;
      const door = facing === 0 ? [mx, R.z0] : facing === 1 ? [R.x1, mz] : facing === 2 ? [mx, R.z1] : [R.x0, mz];
      const out = facing === 0 ? [mx, R.z0 - 1] : facing === 1 ? [R.x1 + 1, mz] : facing === 2 ? [mx, R.z1 + 1] : [R.x0 - 1, mz];
      put(door[0], y + 1, door[1], BLOCK.air); put(door[0], y + 2, door[1], BLOCK.air);
      // windows in the middle of the two side walls
      if (facing & 1) { put(mx, y + 2, R.z0, BLOCK.glass); put(mx, y + 2, R.z1, BLOCK.glass); }
      else { put(R.x0, y + 2, mz, BLOCK.glass); put(R.x1, y + 2, mz, BLOCK.glass); }
      // inside: a bed and the work station against the back wall, a torch in a corner
      const back = facing === 0 ? [mx, R.z1 - 1] : facing === 1 ? [R.x0 + 1, mz] : facing === 2 ? [mx, R.z0 + 1] : [R.x1 - 1, mz];
      const side = facing & 1 ? [0, 1] : [1, 0];
      put(back[0] + side[0], y + 1, back[1] + side[1], BLOCK.bed);
      const station = job === 'blacksmith' ? BLOCK.furnace : job === 'baker' || job === 'farmer' || job === 'fisher' ? BLOCK.cooking_table : null;
      if (station) put(back[0] - side[0], y + 1, back[1] - side[1], station);
      put(R.x0 + 1, y + 1, R.z0 + 1, BLOCK.torch);
      v.houses.push({ ...R, y, job, door: [door[0], y + 1, door[1]], outside: [out[0], out[1]], inside: [mx, y + 1, mz] });
    }

    function buildFarm(R, y) {
      const along = R.z1 - R.z0 >= R.x1 - R.x0, crops = ['wheat', 'carrot', 'potato', 'onion'], stages = { wheat: 8, carrot: 4, potato: 4, onion: 4 };
      foundation(R, y, (x, z) => {
        const edge = x === R.x0 || x === R.x1 || z === R.z0 || z === R.z1;
        if (edge) return style.post;
        if (along ? x === (R.x0 + R.x1) / 2 : z === (R.z0 + R.z1) / 2) return BLOCK.water;    // the channel down the middle
        return BLOCK.tilled_soil_wet;
      });
      let row = 0;
      for (let x = R.x0 + 1; x < R.x1; x++) for (let z = R.z0 + 1; z < R.z1; z++) {
        if (along ? x === (R.x0 + R.x1) / 2 : z === (R.z0 + R.z1) / 2) continue;
        const crop = crops[((along ? x - R.x0 : z - R.z0) + row) % 4], st = Math.min(stages[crop] - 1, Math.floor(rnd() * stages[crop] * 1.3));
        put(x, y + 1, z, BLOCK[`${crop}_${st}`]);
      }
      v.farms.push({ ...R, y });
    }

    // ---- the tavern: the biggest house is the innkeeper's, two lamp posts either side of its door ----
    if (v.houses.length) {
      const tav = v.houses.reduce((a, h) => ((h.x1 - h.x0) * (h.z1 - h.z0) > (a.x1 - a.x0) * (a.z1 - a.z0) ? h : a));
      tav.job = 'innkeeper';
      v.tavern = tav;
      const [ox, oz] = tav.outside, along = tav.door[0] === ox ? [1, 0] : [0, 1];
      for (const s of [-1, 1]) {
        const lx = ox + along[0] * s * 1, lz = oz + along[1] * s * 1, gy = ground(lx, lz);
        put(lx, gy + 1, lz, style.post); put(lx, gy + 2, lz, style.post); put(lx, gy + 3, lz, BLOCK.torch);
      }
    }
    // ---- the notice board, at the edge of the plaza ----
    v.board = [cx + 5, g + 1, cz];
    put(cx + 5, g + 1, cz, BLOCK.notice_board);

    // ---- dirt paths from each door to the edge of the plaza ----
    for (const h of v.houses) {
      let [x, z] = h.outside;
      for (let steps = 0; steps < 60; steps++) {
        if ((x - cx) ** 2 + (z - cz) ** 2 <= 38) break;
        if (!rects.some(R => x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1)) {
          const gy = ground(x, z);
          put(x, gy, z, BLOCK.dirt_path);
          clearAbove(x, z, gy + 1, gy + 3);
        }
        if (Math.abs(cx - x) > Math.abs(cz - z)) x += Math.sign(cx - x); else z += Math.sign(cz - z);
      }
    }

    v.built = new Set();                                             // every block the village put down (to know what is theirs)
    for (const [key, id] of blocks) if (id !== BLOCK.air) v.built.add(key);
    // index the blocks by chunk, so building a chunk only looks at its own
    for (const [key, id] of blocks) {
      const [x, y, z] = key.split(',').map(Number), ck = `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
      if (!v.byChunk.has(ck)) v.byChunk.set(ck, []);
      v.byChunk.get(ck).push(x, y, z, id);
    }
    return v;
  }

  /** The villages whose blocks could reach a spot (every region near it). */
  function villagesNear(x, z, reach = RADIUS) {
    const out = [];
    for (let rx = Math.floor((x - reach - RADIUS) / REGION); rx <= Math.floor((x + reach + RADIUS) / REGION); rx++)
      for (let rz = Math.floor((z - reach - RADIUS) / REGION); rz <= Math.floor((z + reach + RADIUS) / REGION); rz++) {
        const v = villageInRegion(rx, rz);
        if (v && Math.abs(v.cx - x) <= reach + RADIUS && Math.abs(v.cz - z) <= reach + RADIUS) out.push(v);
      }
    return out;
  }

  /** The village blocks inside one chunk: a flat list x, y, z, id, ... */
  function blocksInChunk(chunkX, chunkZ) {
    const key = `${chunkX},${chunkZ}`, out = [];
    for (const v of villagesNear(chunkX * 16 + 8, chunkZ * 16 + 8, 16)) { const list = v.byChunk.get(key); if (list) out.push(...list); }
    return out;
  }

  return { villageInRegion, villagesNear, blocksInChunk };
}

