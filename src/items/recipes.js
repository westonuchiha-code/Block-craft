// Crafting recipes, made from the inventory (the Crafting tab), as in the first version: pick a recipe from the list and make it,
// no grid to arrange. Ingredients are item keys, or a group ('any_planks', 'any_log') that any wood of that kind fills.
// A recipe with a station can only be made within reach of that block (STATION_REACH blocks): cooking needs a cooking table.
import { WOODS } from '../world/blocks.js';
import { ITEMS } from './items.js';
import { FISH } from './fish.js';

export const STATION_REACH = 4;

/** Groups: an ingredient any of these items can fill (taken in this order). */
export const GROUPS = {
  any_planks: { name: 'Planks (any wood)', items: WOODS.map(w => `${w}_planks`) },
  any_log: { name: 'Log (any wood)', items: WOODS.map(w => `${w}_log`) },
  any_raw_fish: { name: 'Raw fish (any)', items: FISH.map(f => `raw_${f.key}`) },
};

const TOOLS = [['pickaxe', 3, 2], ['axe', 3, 2], ['shovel', 1, 2], ['sword', 2, 1], ['hoe', 2, 2]];   // head material, sticks

/** { out: [itemKey, count], ing: { itemKey or group: count }, station?: block key } */
export const RECIPES = [
  ...WOODS.map(w => ({ out: [`${w}_planks`, 4], ing: { [`${w}_log`]: 1 } })),
  { out: ['stick', 4], ing: { any_planks: 2 } },
  { out: ['torch', 4], ing: { coal: 1, stick: 1 } },
  { out: ['string', 1], ing: { plant_fibre: 3 } },
  { out: ['fishing_rod', 1], ing: { stick: 3, string: 2 } },
  ...TOOLS.map(([type, head, sticks]) => ({ out: [`wooden_${type}`, 1], ing: { any_planks: head, stick: sticks } })),
  ...TOOLS.map(([type, head, sticks]) => ({ out: [`stone_${type}`, 1], ing: { cobblestone: head, stick: sticks } })),
  { out: ['sandstone', 1], ing: { sand: 4 } },
  { out: ['red_sandstone', 1], ing: { red_sand: 4 } },
  { out: ['cooking_table', 1], ing: { cobblestone: 8, any_planks: 1 } },
  // at the cooking table (fish stew and fish pie come with farming and buckets)
  ...FISH.map(f => ({ out: [`grilled_${f.key}`, 1], ing: { [`raw_${f.key}`]: 1 }, station: 'cooking_table' })),
  { out: ['fish_skewer', 1], ing: { any_raw_fish: 2, stick: 1 }, station: 'cooking_table' },
  ...['venison', 'rabbit', 'boar'].map(m => ({ out: [`roast_${m}`, 1], ing: { [`raw_${m}`]: 1 }, station: 'cooking_table' })),
];
for (const r of RECIPES) for (const k of [r.out[0], ...Object.keys(r.ing)]) if (!ITEMS[k] && !GROUPS[k]) throw new Error(`recipe uses an unknown item: ${k}`);

/** How many of an ingredient (an item or a group) the inventory holds. */
export function have(inventory, key) {
  return GROUPS[key] ? GROUPS[key].items.reduce((n, k) => n + inventory.count(k), 0) : inventory.count(key);
}

/** The name to show for an ingredient. */
export const ingredientName = key => GROUPS[key]?.name ?? ITEMS[key]?.name ?? key;

/**
 * How many times the recipe could be made with what is carried (0 if it needs a station that is not near).
 * @param {Set<string>} stations  the station blocks within reach
 */
export function timesMakeable(inventory, recipe, stations = new Set()) {
  if (recipe.station && !stations.has(recipe.station)) return 0;
  return Math.min(...Object.entries(recipe.ing).map(([k, n]) => Math.floor(have(inventory, k) / n)));
}

/** Make it once: take the ingredients, give the result. False if something is missing. */
export function make(inventory, recipe, stations = new Set()) {
  if (timesMakeable(inventory, recipe, stations) < 1) return false;
  for (const [key, n] of Object.entries(recipe.ing)) {
    let left = n;
    for (const k of GROUPS[key]?.items ?? [key]) { const t = Math.min(left, inventory.count(k)); if (t) { inventory.take(k, t); left -= t; } }
  }
  inventory.add(recipe.out[0], recipe.out[1]);
  return true;
}
