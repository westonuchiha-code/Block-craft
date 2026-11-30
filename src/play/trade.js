// Trade with villagers, as in the first version: each job keeps a shop that SELLS some things and BUYS others, for gold coins.
// Prices are the first version's (in gold). A shop buys at half its price. The cleric also mends wounds, for a donation.
// Guards keep no shop: they only talk.
import { ITEMS, ARMOUR_MATERIALS, ARMOUR_SLOTS } from '../items/items.js';
import { FISH } from '../items/fish.js';

export const PRICE = {
  stick: 1, oak_planks: 2, cobblestone: 1, sand: 1, stone: 2, glass: 4, coal: 4, torch: 2, stone_bricks: 3, bone: 3, string: 4, leather: 12,
  wheat_seeds: 2, wheat: 3, carrot: 3, potato: 3, onion: 3, flour: 5,
  bread: 20, baked_potato: 18, vegetable_soup: 24, fish_stew: 30, fish_pie: 38, fish_skewer: 32,
  raw_venison: 6, raw_rabbit: 5, raw_boar: 6, roast_venison: 12, roast_rabbit: 10, roast_boar: 14,
  wood_bucket: 10, water_bucket: 12, bed: 40, cooking_table: 25, furnace: 20, fishing_rod: 15,
  iron_ore: 8, iron_ingot: 15, mithril_ore: 30, mithril_ingot: 55, adamantite_ore: 70, adamantite_ingot: 120,
};
for (const t of ['pickaxe', 'axe', 'shovel', 'hoe']) { PRICE[`wooden_${t}`] = 15; PRICE[`stone_${t}`] = 35; }
PRICE.wooden_sword = 20; PRICE.stone_sword = 45;
for (const metal of ['iron', 'mithril', 'adamantite']) ['pickaxe', 'axe', 'shovel', 'sword', 'hoe'].forEach((t, i) => {
  PRICE[`${metal}_${t}`] = Math.round(PRICE[`${metal}_ingot`] * [3, 3, 1, 2, 2][i] * 1.4 + 8 + (t === 'sword' ? 10 : 0));
});
for (const [m, a] of Object.entries(ARMOUR_MATERIALS)) ARMOUR_SLOTS.forEach((slot, k) => { PRICE[`${m}_${slot}`] = Math.round(PRICE[a.made] * [5, 8, 7, 4][k] * 1.3 + 10); });
for (const f of FISH) { PRICE[`raw_${f.key}`] = f.key === 'golden_carp' ? 60 : 2 + f.difficulty * 2; PRICE[`grilled_${f.key}`] = PRICE[`raw_${f.key}`] + 5; }

const RAW_FISH = FISH.map(f => `raw_${f.key}`), GRILLED = FISH.map(f => `grilled_${f.key}`);
const CROPS = ['wheat', 'carrot', 'potato', 'onion'];
const armour = m => ARMOUR_SLOTS.map(s => `${m}_${s}`);

export const SHOPS = {
  farmer:     { title: 'Farm goods', sell: ['wheat_seeds', 'carrot', 'potato', 'onion', 'wheat', 'bread', 'wooden_hoe', 'stone_hoe'], buy: [...CROPS, 'wood_bucket'] },
  baker:      { title: 'Bakery', sell: ['flour', 'bread', 'baked_potato', 'vegetable_soup', 'fish_pie'], buy: [...CROPS, 'flour', 'raw_venison', 'raw_boar', 'raw_rabbit'] },
  blacksmith: { title: 'Smithy', sell: ['wooden_pickaxe', 'wooden_axe', 'wooden_sword', 'stone_pickaxe', 'stone_axe', 'stone_shovel', 'stone_sword', 'iron_pickaxe', 'iron_axe', 'iron_shovel', 'iron_sword', 'iron_ingot', ...armour('leather'), ...armour('iron')],
                buy: ['coal', 'iron_ore', 'iron_ingot', 'mithril_ore', 'mithril_ingot', 'adamantite_ore', 'adamantite_ingot', 'leather', 'bone', ...armour('leather'), ...armour('iron'), 'iron_pickaxe', 'iron_axe', 'iron_sword'] },
  fisher:     { title: "Fisher's stall", sell: ['fishing_rod', 'wood_bucket', 'water_bucket', 'raw_cod', 'grilled_cod'], buy: [...RAW_FISH, ...GRILLED, 'leather', 'string'] },
  cleric:     { title: 'Temple offerings', sell: ['torch', 'bread'], buy: ['bone', 'string'], heal: 10 },
  librarian:  { title: "Scholar's wares", sell: ['glass', 'torch', 'stone_bricks', 'bed'], buy: ['bone', 'string', 'glass'] },
  villager:   { title: 'Odds and ends', sell: ['stick', 'oak_planks', 'bed', 'torch'], buy: ['string', 'leather', 'bed'] },
  innkeeper:  { title: "The tavern's board", sell: ['fish_stew', 'roast_venison', 'grilled_cod', 'bread', 'vegetable_soup'], buy: [...CROPS, 'raw_venison', 'raw_boar', ...RAW_FISH, 'flour'], room: 10 },
  guard:      null,
};
for (const s of Object.values(SHOPS)) if (s) for (const k of [...s.sell, ...s.buy]) if (!ITEMS[k] || !PRICE[k]) throw new Error(`shop item without a price: ${k}`);

export const JOB_TITLE = { innkeeper: 'Innkeeper', farmer: 'Farmer', baker: 'Baker', blacksmith: 'Smith', fisher: 'Fisher', cleric: 'Cleric', librarian: 'Scholar', guard: 'Guard', villager: 'Villager' };

/** What villagers say (the first version's lines). */
export const GREET = {
  guard: ['Keep your blade sheathed inside the walls.', 'Move along, traveller.', 'The beasts grow bold near the woods. Stay sharp.'],
  cleric: ['The gods keep watch over this place.', 'Wounded? The temple can mend you, for a donation.'],
  blacksmith: ['Need a sharper edge?', 'Mind the forge, it bites.'],
  baker: ['Fresh from the oven this morning.', 'Hungry? I have just the thing.'],
  farmer: ['Good soil this year.', 'The crows have been at my seeds again.'],
  librarian: ['Knowledge is the sharpest weapon.', 'Mind the books. They are older than you.'],
  fisher: ['The water\'s calm today.', 'I trade in whatever the hunt brings in.'],
  innkeeper: ['Sit anywhere. The stew is hot.', 'A bed, a bowl, or the talk of the road? I sell all three.', 'Mind your head on the beam.', 'There is always room for one more by the fire.'],
  villager: ['Fine day, isn\'t it?', 'Welcome, stranger.', 'Not many travellers come through here.'],
};

/** What a shop pays for one (half its price, at least 1). */
export const buyPrice = key => Math.max(1, Math.floor(PRICE[key] / 2));
