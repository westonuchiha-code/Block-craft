// Items: everything the player can carry. Every block that can be placed is an item with the same key ('stone', 'oak_log');
// other items (sticks, coal, tools, food) are defined below as they are added. Items are always referred to by key: in the
// inventory, the hotbar, recipes and saves.
//
//   kind   'block'     placed in the world (block: its block id)
//          'material'  used to make things (sticks, coal, ingots)
//          'tool'      held to work blocks or fight
//          'armour'    worn (armour: its slot, protection points and uses)
//          'food'      eaten
//   icon   for non-block items, the tile drawn as its picture
import { BLOCKS } from '../world/blocks.js';
import { FISH } from './fish.js';

export const ITEMS = {};
export const KINDS = [
  { kind: 'block', label: 'Blocks' },
  { kind: 'material', label: 'Materials' },
  { kind: 'tool', label: 'Tools' },
  { kind: 'armour', label: 'Armour' },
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
item('gold',        { name: 'Gold Coins', icon: 'item_gold' });                     // money: what villagers trade in
item('iron_ingot',       { name: 'Iron Ingot', icon: 'item_iron_ingot' });
item('mithril_ingot',    { name: 'Mithril Ingot', icon: 'item_mithril_ingot' });
item('adamantite_ingot', { name: 'Adamantite Ingot', icon: 'item_adamantite_ingot' });
item('bone',        { name: 'Bone', icon: 'item_bone' });

// ---- tools (what each can do comes with the tools-and-breaking update; tier decides what it can mine) ----
//   type: pickaxe / axe / shovel / sword / hoe;  speed: how much faster than a bare hand on what it suits;  durability: uses
export const TOOL_TIERS = {
  wooden: { tier: 1, durability: 59 }, stone: { tier: 2, durability: 131 },
  iron: { tier: 3, durability: 250 }, mithril: { tier: 4, durability: 900 }, adamantite: { tier: 5, durability: 1600 },   // the first version's metals
};
for (const [material, t] of Object.entries(TOOL_TIERS)) for (const type of ['pickaxe', 'axe', 'shovel', 'sword', 'hoe']) {
  const name = `${material[0].toUpperCase()}${material.slice(1)} ${type[0].toUpperCase()}${type.slice(1)}`;
  item(`${material}_${type}`, { name, kind: 'tool', icon: `item_${material}_${type}`, tool: { type, ...t } });
}
// ---- armour (the first version's): head, chest, legs, feet; each protection point turns away 4% of a creature's blow ----
export const ARMOUR_SLOTS = ['head', 'chest', 'legs', 'feet'];
export const ARMOUR_MATERIALS = {
  leather:    { names: ['Leather Cap', 'Leather Jerkin', 'Leather Leggings', 'Leather Boots'], points: [1, 3, 2, 1], durability: 80, made: 'leather', colour: [138, 90, 50] },
  iron:       { names: ['Iron Helm', 'Iron Cuirass', 'Iron Greaves', 'Iron Boots'], points: [2, 6, 5, 2], durability: 240, made: 'iron_ingot', colour: [196, 198, 206] },
  mithril:    { names: ['Mithril Helm', 'Mithril Cuirass', 'Mithril Greaves', 'Mithril Boots'], points: [3, 7, 6, 3], durability: 700, made: 'mithril_ingot', colour: [184, 214, 250] },
  adamantite: { names: ['Adamantite Helm', 'Adamantite Cuirass', 'Adamantite Greaves', 'Adamantite Boots'], points: [3, 8, 6, 3], durability: 1200, made: 'adamantite_ingot', colour: [62, 152, 110] },
};
const SLOT_DURABILITY = [0.85, 1.25, 1.15, 0.75];                   // a cuirass lasts longest
for (const [material, m] of Object.entries(ARMOUR_MATERIALS)) ARMOUR_SLOTS.forEach((slot, i) =>
  item(`${material}_${slot}`, { name: m.names[i], kind: 'armour', icon: `item_armour_${material}_${slot}`,
    armour: { slot: i, points: m.points[i], durability: Math.round(m.durability * SLOT_DURABILITY[i]) } }));

// buckets: an empty one scoops water; a full one pours it out (or waters a 3 x 3 patch of tilled soil); soups use the water
item('wood_bucket',  { name: 'Wood Bucket', kind: 'tool', icon: 'item_wood_bucket', bucket: 'empty' });
item('water_bucket', { name: 'Water Bucket', kind: 'tool', icon: 'item_water_bucket', bucket: 'water' });
item('fishing_rod', { name: 'Fishing Rod', kind: 'tool', icon: 'item_fishing_rod', tool: { type: 'fishing_rod', durability: 64 } });

// ---- food ----
//   food: how much eating one fills (of 20); raw fish 2, as in the first version (cooked dishes, which fill more, come with cooking)
for (const f of FISH) item(`raw_${f.key}`, { name: `Raw ${f.name}`, kind: 'food', icon: `item_fish_${f.key}`, fish: f, food: 2 });
// cooked at the cooking table: a dish fills what its ingredients would, cooked (a grilled fish 5, as in the first version)
for (const f of FISH) item(`grilled_${f.key}`, { name: `Grilled ${f.name}`, kind: 'food', icon: `item_grilled_${f.key}`, food: 5 });
item('fish_skewer', { name: 'Fish Skewer', kind: 'food', icon: 'item_fish_skewer', food: 12 });
// farming: seeds and vegetables plant crops (vegetables are their own seed, and can be eaten raw); wheat is ground into flour
item('wheat_seeds', { name: 'Wheat Seeds', icon: 'item_seeds', plants: 'wheat' });
item('wheat',       { name: 'Wheat', icon: 'item_wheat' });
item('flour',       { name: 'Flour', icon: 'item_flour' });
item('carrot', { name: 'Carrot', kind: 'food', icon: 'item_carrot', food: 2, plants: 'carrot' });
item('potato', { name: 'Potato', kind: 'food', icon: 'item_potato', food: 4, plants: 'potato' });
item('onion',  { name: 'Onion', kind: 'food', icon: 'item_onion', food: 2, plants: 'onion' });
// dishes (each fills what its ingredients would, cooked)
item('bread',          { name: 'Bread', kind: 'food', icon: 'item_bread', food: 6 });
item('baked_potato',   { name: 'Baked Potato', kind: 'food', icon: 'item_baked_potato', food: 5 });
item('vegetable_soup', { name: 'Vegetable Soup', kind: 'food', icon: 'item_vegetable_soup', food: 8 });
item('fish_stew',      { name: 'Fish Stew', kind: 'food', icon: 'item_fish_stew', food: 11 });
item('fish_pie',       { name: 'Fish Pie', kind: 'food', icon: 'item_fish_pie', food: 15 });

// meat from hunting (raw barely helps; roasted at the cooking table it is a proper meal)
for (const [key, name, raw, cooked] of [['venison', 'Venison', 3, 7], ['rabbit', 'Rabbit', 2, 5], ['boar', 'Boar', 3, 8]]) {
  item(`raw_${key}`, { name: `Raw ${name}`, kind: 'food', icon: 'item_raw_meat', food: raw });
  item(`roast_${key}`, { name: `Roast ${name}`, kind: 'food', icon: 'item_roast_meat', food: cooked });
}

/** The item at this key, or null. */
export const itemOf = key => (key && ITEMS[key]) || null;
