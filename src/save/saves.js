// What a saved world holds, and how its parts are packed for storage (storage.js writes them).
//
// The world record: { id, version, name, seed, created, lastPlayed, time, player: { x, y, z, yaw, pitch, flying },
//                     inventory: { counts: { itemKey: n }, hotbar: [itemKey | null] }, selected, blockKeys }
// Only what the player changed is saved: the natural world is rebuilt from the seed. Each changed chunk is one record,
// { blocks: Uint32Array }, one entry per changed block: its place in the chunk (blockIndex, 16 bits) and its block id (the
// upper 16 bits). Block ids change when blocks are added to the game, so the world record keeps the list of block keys the ids
// referred to when it was saved (blockKeys), and loading translates them by key.
import { BLOCKS, BLOCK } from '../world/blocks.js';

export const SAVE_VERSION = 1;

export function newWorldRecord(seed, name) {
  const now = Date.now();
  return {
    id: `w${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, version: SAVE_VERSION,
    name, seed, created: now, lastPlayed: now, time: 0.3, player: null, inventory: null, selected: 0, blockKeys: null,
  };
}

/** The current block keys, in id order, for the world record. */
export const currentBlockKeys = () => BLOCKS.map(b => b.key);

/** Pack one chunk's changes (Map blockIndex -> id) into a record. */
export function packChunk(changes) {
  const blocks = new Uint32Array(changes.size);
  let i = 0;
  for (const [index, id] of changes) blocks[i++] = index | (id << 16);
  return { blocks };
}

/**
 * Unpack a world's chunk records into Map "cx,cz" -> Map(blockIndex -> id), translating the saved ids to today's by key
 * (a block that no longer exists becomes air).
 */
export function unpackChunks(records, savedKeys) {
  const toId = (savedKeys ?? currentBlockKeys()).map(k => BLOCK[k] ?? BLOCK.air);
  const out = new Map();
  for (const [key, { blocks }] of records) {
    const changes = new Map();
    for (const v of blocks) changes.set(v & 0xffff, toId[v >>> 16] ?? BLOCK.air);
    out.set(key, changes);
  }
  return out;
}
