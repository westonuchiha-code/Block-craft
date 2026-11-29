// Items: everything the player can carry. Every block that can be placed is an item with the same key ('stone', 'oak_log');
// other items (sticks, coal, tools, food) are defined below as they are added. Items are always referred to by key: in the
// inventory, the hotbar, recipes and saves.
//
//   kind   'block'     placed in the world (block: its block id)
//          'material'  used to make things (sticks, coal, ingots)
//          'tool'      held to work blocks or fight
//          'food'      eaten
//   icon   for non-block items, the tile drawn as its picture
import { BLOCKS } from '../world/blocks.js';

export const ITEMS = {};
export const KINDS = [
  { kind: 'block', label: 'Blocks' },
  { kind: 'material', label: 'Materials' },
  { kind: 'tool', label: 'Tools' },
  { kind: 'food', label: 'Food' },
];

function item(key, def) { ITEMS[key] = { key, kind: 'material', ...def }; }

// every block that can be held (not air, liquids or bedrock)
const NOT_HELD = new Set(['air', 'water', 'lava', 'bedrock']);
for (const b of BLOCKS) if (!NOT_HELD.has(b.key)) item(b.key, { name: b.name, kind: 'block', block: b.id });

/** The item at this key, or null. */
export const itemOf = key => (key && ITEMS[key]) || null;
