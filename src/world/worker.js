// A world-generation worker: it builds whole chunks on its own CPU core, so new land never makes the game stutter.
// Messages in:  { seed }                         start (or switch) to a world
//               { id, cx, cz }                   build this chunk
//               { id, far: { tx, tz, step } }    sample this far tile (distant land, see far.js)
// Messages out: { id, cx, cz, sections }         sections are Uint16Arrays (or null for all-air), transferred, not copied
//               { id, far: { tx, tz, step, n, height, top, biome, wooded } }
import { createGenerator } from './generator.js';
import { buildFarTile } from './far.js';

let generator = null, seed = null;

self.onmessage = ({ data }) => {
  if (data.seed !== undefined && data.seed !== seed) { seed = data.seed; generator = createGenerator(seed); }
  if (data.far) {
    const { tx, tz, step } = data.far, tile = buildFarTile(generator, tx, tz, step);
    self.postMessage({ id: data.id, seed, far: { tx, tz, step, ...tile } }, [tile.height.buffer, tile.top.buffer, tile.biome.buffer, tile.wooded.buffer]);
    return;
  }
  if (data.cx === undefined) return;
  const sections = generator.generateChunk(data.cx, data.cz);
  self.postMessage({ id: data.id, seed, cx: data.cx, cz: data.cz, sections }, sections.filter(Boolean).map(s => s.buffer));
};
