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
import { FISH } from './fish.js';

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

// ---- materials ----
item('stick',       { name: 'Stick', icon: 'item_stick' });
item('coal',        { name: 'Coal', icon: 'item_coal' });
item('plant_fibre', { name: 'Plant Fibre', icon: 'item_plant_fibre' });
item('string',      { name: 'String', icon: 'item_string' });
item('leather',     { name: 'Leather', icon: 'item_leather' });
item('bone',        { name: 'Bone', icon: 'item_bone' });

// ---- tools (what each can do comes with the tools-and-breaking update; tier decides what it can mine) ----
//   type: pickaxe / axe / shovel / sword / hoe;  speed: how much faster than a bare hand on what it suits;  durability: uses
const TOOL_TIERS = { wooden: { tier: 1, speed: 2, durability: 59 }, stone: { tier: 2, speed: 4, durability: 131 } };
for (const [material, t] of Object.entries(TOOL_TIERS)) for (const type of ['pickaxe', 'axe', 'shovel', 'sword', 'hoe']) {
  const name = `${material[0].toUpperCase()}${material.slice(1)} ${type[0].toUpperCase()}${type.slice(1)}`;
  item(`${material}_${type}`, { name, kind: 'tool', icon: `item_${material}_${type}`, tool: { type, ...t } });
}
item('fishing_rod', { name: 'Fishing Rod', kind: 'tool', icon: 'item_fishing_rod', tool: { type: 'fishing_rod', durability: 64 } });

// ---- food ----
//   food: how much eating one fills (of 20); raw fish 2, as in the first version (cooked dishes, which fill more, come with cooking)
for (const f of FISH) item(`raw_${f.key}`, { name: `Raw ${f.name}`, kind: 'food', icon: `item_fish_${f.key}`, fish: f, food: 2 });
// cooked at the cooking table: a dish fills what its ingredients would, cooked (a grilled fish 5, as in the first version)
for (const f of FISH) item(`grilled_${f.key}`, { name: `Grilled ${f.name}`, kind: 'food', icon: `item_grilled_${f.key}`, food: 5 });
item('fish_skewer', { name: 'Fish Skewer', kind: 'food', icon: 'item_fish_skewer', food: 12 });
// meat from hunting (raw barely helps; roasted at the cooking table it is a proper meal)
for (const [key, name, raw, cooked] of [['venison', 'Venison', 3, 7], ['rabbit', 'Rabbit', 2, 5], ['boar', 'Boar', 3, 8]]) {
  item(`raw_${key}`, { name: `Raw ${name}`, kind: 'food', icon: 'item_raw_meat', food: raw });
  item(`roast_${key}`, { name: `Roast ${name}`, kind: 'food', icon: 'item_roast_meat', food: cooked });
}

/** The item at this key, or null. */
export const itemOf = key => (key && ITEMS[key]) || null;
