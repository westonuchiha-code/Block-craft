// Every kind of block, in one list. A block's id (its number in the world data) is given out in the order blocks are defined here,
// so ids change when blocks are added or moved. That is allowed: anything stored outside the running game (saved worlds, tests)
// must refer to blocks by their key ('stone', 'water'), never by number. Saves keep a key list to translate their ids.
//
// Fields of a definition:
//   name       what the player sees
//   render     'cube'     a full opaque block
//              'cutout'   a full block whose texture has holes (leaves): see-through, drawn without blending
//              'glass'    a full see-through block; faces between two of them are not drawn
//              'liquid'   water and lava: drawn on their own, see-through, slightly lowered top
//              'cross'    two crossed flat pictures (grass tufts, flowers)
//              'torch'    a thin stick standing in the middle of the block
//              'box'      one box smaller than the block (box: [x0, y0, z0, x1, y1, z1] in pixels), e.g. a bed
//              'none'     not drawn (air)
//   textures   tile names: { all } or { top, bottom, side }
//   tint       'grass' or 'foliage': the texture is coloured by the biome where the block stands
//   solid      you collide with it (default: true for cube, cutout and glass)
//   hardness   seconds to break by hand (Infinity: never)
//   light      light it gives off, 0..15

export const BLOCKS = [];
/** Block ids by key, e.g. BLOCK.grass. */
export const BLOCK = {};

function define(key, def) {
  const render = def.render ?? 'cube';
  const block = {
    id: BLOCKS.length,
    key,
    name: def.name,
    render,
    textures: normaliseTextures(def.textures),
    tint: def.tint ?? null,
    solid: def.solid ?? (render === 'cube' || render === 'cutout' || render === 'glass'),
    opaque: render === 'cube',
    box: def.box ?? null,
    crop: def.crop ?? null,
    extraDrops: def.extraDrops ?? null,              // [item key, chance] each rolled on its own when broken
    hardness: def.hardness ?? 1,
    light: def.light ?? 0,
    drops: def.drops === undefined ? key : def.drops,     // the item key given when it is broken (null: nothing)
    dropChance: def.dropChance ?? 1,                     // how often it gives it
  };
  BLOCKS.push(block);
  BLOCK[key] = block.id;
  return block;
}

function normaliseTextures(t) {
  if (!t) return null;
  if (t.all) return { top: t.all, bottom: t.all, side: t.all };
  return { top: t.top ?? t.side, bottom: t.bottom ?? t.top ?? t.side, side: t.side };
}

// ---- the world's own materials ----
define('air',        { name: 'Air', render: 'none', solid: false, hardness: 0 });
define('bedrock',    { name: 'Bedrock', textures: { all: 'bedrock' }, hardness: Infinity });
define('stone',      { name: 'Stone', textures: { all: 'stone' }, hardness: 3, drops: 'cobblestone' });
define('cobblestone',{ name: 'Cobblestone', textures: { all: 'cobblestone' }, hardness: 3.5 });
define('andesite',   { name: 'Andesite', textures: { all: 'andesite' }, hardness: 3 });
define('granite',    { name: 'Granite', textures: { all: 'granite' }, hardness: 3 });
define('diorite',    { name: 'Diorite', textures: { all: 'diorite' }, hardness: 3 });
define('tuff',       { name: 'Tuff', textures: { all: 'tuff' }, hardness: 2.5 });
define('mossy_rock', { name: 'Mossy Rock', textures: { all: 'mossy_rock' }, hardness: 3 });
define('dirt',       { name: 'Dirt', textures: { all: 'dirt' }, hardness: 1 });
define('grass',      { name: 'Grass Block', textures: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, tint: 'grass', hardness: 1.2, drops: 'dirt' });
define('sand',       { name: 'Sand', textures: { all: 'sand' }, hardness: 1 });
define('sandstone',  { name: 'Sandstone', textures: { top: 'sandstone_top', side: 'sandstone_side' }, hardness: 2.5 });
define('red_sand',   { name: 'Red Sand', textures: { all: 'red_sand' }, hardness: 1 });
define('red_sandstone', { name: 'Red Sandstone', textures: { top: 'red_sandstone_top', side: 'red_sandstone_side' }, hardness: 2.5 });
define('terracotta', { name: 'Terracotta', textures: { all: 'terracotta' }, hardness: 3 });
define('light_terracotta', { name: 'Pale Terracotta', textures: { all: 'light_terracotta' }, hardness: 3 });
define('red_terracotta',   { name: 'Red Terracotta', textures: { all: 'red_terracotta' }, hardness: 3 });
define('gravel',     { name: 'Gravel', textures: { all: 'gravel' }, hardness: 1.2 });
define('snow',       { name: 'Snow', textures: { all: 'snow' }, hardness: 0.8 });
define('ice',        { name: 'Ice', render: 'glass', textures: { all: 'ice' }, hardness: 1.2 });
define('cactus',     { name: 'Cactus', textures: { top: 'cactus_top', side: 'cactus_side' }, hardness: 1 });
define('water',      { name: 'Water', render: 'liquid', textures: { all: 'water' }, solid: false, hardness: Infinity });
define('lava',       { name: 'Lava', render: 'liquid', textures: { all: 'lava' }, solid: false, hardness: Infinity, light: 15 });
define('obsidian',   { name: 'Obsidian', textures: { all: 'obsidian' }, hardness: 25 });

// ---- ores ----
define('coal_ore',       { name: 'Coal Ore', textures: { all: 'coal_ore' }, hardness: 4, drops: 'coal' });
define('iron_ore',       { name: 'Iron Ore', textures: { all: 'iron_ore' }, hardness: 5 });
define('mithril_ore',    { name: 'Mithril Ore', textures: { all: 'mithril_ore' }, hardness: 7 });
define('adamantite_ore', { name: 'Adamantite Ore', textures: { all: 'adamantite_ore' }, hardness: 9 });

// ---- trees: five woods, each with its log, planks and leaves ----
export const WOODS = ['maple', 'oak', 'birch', 'spruce', 'palm'];
for (const wood of WOODS) {
  const title = wood[0].toUpperCase() + wood.slice(1);
  define(`${wood}_log`,    { name: `${title} Log`, textures: { top: `${wood}_log_top`, side: `${wood}_log_side` }, hardness: 2.5 });
  define(`${wood}_planks`, { name: `${title} Planks`, textures: { all: `${wood}_planks` }, hardness: 2 });
  define(`${wood}_leaves`, { name: `${title} Leaves`, render: 'cutout', textures: { all: `${wood}_leaves` },
                             tint: wood === 'maple' ? 'foliage' : null, hardness: 0.3 });
}

// ---- small plants ----
define('tall_grass', { name: 'Tall Grass', render: 'cross', textures: { all: 'tall_grass' }, tint: 'grass', solid: false, hardness: 0, drops: null,
  extraDrops: [['plant_fibre', 0.35], ['wheat_seeds', 0.125], ['carrot', 0.015], ['potato', 0.015], ['onion', 0.015]] });   // seeds 1 in 8 (the first version); wild vegetables rarely

// ---- made things ----
define('glass',     { name: 'Glass', render: 'glass', textures: { all: 'glass' }, hardness: 0.5 });
define('glowstone', { name: 'Glowstone', textures: { all: 'glowstone' }, hardness: 0.5, light: 15 });
define('cooking_table', { name: 'Cooking Table', textures: { top: 'cooking_table_top', side: 'cooking_table_side', bottom: 'cobblestone' }, hardness: 3 });
define('furnace', { name: 'Furnace', textures: { top: 'furnace_top', side: 'furnace_side', bottom: 'cobblestone' }, hardness: 3, light: 0 });
define('bed', { name: 'Bed', render: 'box', box: [0, 0, 0, 16, 9, 16], solid: true, textures: { top: 'bed_top', side: 'bed_side', bottom: 'oak_planks' }, hardness: 1 });
// ---- built by people (villages) ----
define('stone_bricks', { name: 'Stone Bricks', textures: { all: 'stone_bricks' }, hardness: 3 });
define('notice_board', { name: 'Notice Board', render: 'box', box: [0, 0, 6, 16, 16, 10], solid: true, textures: { top: 'oak_planks', side: 'notice_board', bottom: 'oak_planks' } });
define('dirt_path', { name: 'Dirt Path', render: 'box', box: [0, 0, 0, 16, 15, 16], solid: true, textures: { top: 'dirt_path', side: 'dirt', bottom: 'dirt' }, drops: 'dirt' });

// ---- farming: tilled soil (a little lower than a full block), and crops in their growth stages (see play/farming.js) ----
define('tilled_soil',     { name: 'Tilled Soil', render: 'box', box: [0, 0, 0, 16, 15, 16], solid: true, textures: { top: 'tilled_dry', side: 'dirt', bottom: 'dirt' }, drops: 'dirt' });
define('tilled_soil_wet', { name: 'Wet Tilled Soil', render: 'box', box: [0, 0, 0, 16, 15, 16], solid: true, textures: { top: 'tilled_wet', side: 'dirt', bottom: 'dirt' }, drops: 'dirt' });
export const CROP_STAGES = { wheat: 8, carrot: 4, potato: 4, onion: 4 };
for (const [crop, stages] of Object.entries(CROP_STAGES)) for (let st = 0; st < stages; st++) {
  define(`${crop}_${st}`, { name: crop[0].toUpperCase() + crop.slice(1), render: 'cross', textures: { all: `crop_${crop}_${st}` }, solid: false, drops: null, crop: { crop, stage: st } });
}
define('torch',     { name: 'Torch', render: 'torch', textures: { all: 'torch' }, solid: false, hardness: 0, light: 14 });

// ---- how blocks break (the first version's numbers) ----
// hits: bare-hand hits to break it (a hit is a quarter of a second of holding the button); tool: the kind that is quicker on it;
// needsTier: the pickaxe tier needed to get anything from it (1 wood, 2 stone, 3 iron, 4 mithril). Rules are in items/tools.js.
const BREAKING = {
  stone: [9, 'pickaxe', 1], andesite: [9, 'pickaxe', 1], granite: [9, 'pickaxe', 1], diorite: [9, 'pickaxe', 1], mossy_rock: [9, 'pickaxe', 1],
  tuff: [8, 'pickaxe', 1], cobblestone: [10, 'pickaxe', 1], obsidian: [30, 'pickaxe', 4],
  coal_ore: [11, 'pickaxe', 1], iron_ore: [12, 'pickaxe', 2], mithril_ore: [16, 'pickaxe', 3], adamantite_ore: [20, 'pickaxe', 4],
  terracotta: [7, 'pickaxe', 1], light_terracotta: [7, 'pickaxe', 1], red_terracotta: [7, 'pickaxe', 1],
  sandstone: [6, 'pickaxe', null], red_sandstone: [6, 'pickaxe', null], ice: [3, 'pickaxe', null],
  dirt: [4.5, 'shovel', null], grass: [4.5, 'shovel', null], sand: [4, 'shovel', null], red_sand: [4, 'shovel', null],
  gravel: [5, 'shovel', null], snow: [2, 'shovel', null],
  notice_board: [6, 'axe', null], stone_bricks: [9, 'pickaxe', 1], dirt_path: [4.5, 'shovel', null], bed: [3, 'axe', null], tilled_soil: [4.5, 'shovel', null], tilled_soil_wet: [4.5, 'shovel', null], cooking_table: [8, 'pickaxe', null], furnace: [12, 'pickaxe', 1], cactus: [2, null, null], glass: [2, null, null], glowstone: [2, null, null], tall_grass: [0, null, null], torch: [0, null, null],
};
for (const [crop, stages] of Object.entries(CROP_STAGES)) for (let st = 0; st < stages; st++) BREAKING[`${crop}_${st}`] = [0, null, null];
for (const w of WOODS) Object.assign(BREAKING, { [`${w}_log`]: [8, 'axe', null], [`${w}_planks`]: [6, 'axe', null], [`${w}_leaves`]: [2, 'sword', null] });
for (const b of BLOCKS) {
  const [hits, tool, needsTier] = BREAKING[b.key] ?? [b.hardness === Infinity ? Infinity : 6, null, null];   // bedrock and liquids: never
  Object.assign(b, { hits, tool, needsTier });
}

// ---- quick lookups by id, for the hot loops (meshing, collision, light) ----
export const IS_SOLID = Uint8Array.from(BLOCKS, b => (b.solid ? 1 : 0));
export const IS_OPAQUE = Uint8Array.from(BLOCKS, b => (b.opaque ? 1 : 0));
export const LIGHT_OF = Uint8Array.from(BLOCKS, b => b.light);
/** How light passes a block: 0 it stops light (rock), 1 it dims light (water, lava, leaves, ice), 2 it is clear (air, glass, plants). */
export const LIGHT_PASS = Uint8Array.from(BLOCKS, b => (b.render === 'cube' ? 0 : b.render === 'liquid' || b.render === 'cutout' || b.key === 'ice' ? 1 : 2));

/** The id of a wood's block, e.g. woodBlock('oak', 'log'). */
export const woodBlock = (wood, part) => BLOCK[`${wood}_${part}`];
