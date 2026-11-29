// Fish: what can be caught, and where. Each fish lives in some biomes and some kinds of water (shallow: lakes, rivers and pools;
// deep: the sea and big deep lakes), has a weight (how common it is there), and a difficulty (1 easy .. 5 hard) for the catch
// mini-game. Colours draw its picture (itemart.js): body, belly, fins, and a pattern ('spots', 'stripes', 'plain').
// Raw fish are food; cooking them comes with the cooking table.
export const FISH = [
  { key: 'perch',       name: 'Perch',       biomes: ['forest', 'autumn'],            water: 'shallow', weight: 10, difficulty: 1,
    colours: { body: [120, 150, 70], belly: [220, 200, 120], fin: [220, 110, 50], pattern: 'stripes' } },
  { key: 'carp',        name: 'Carp',        biomes: ['autumn', 'forest'],            water: 'shallow', weight: 8, difficulty: 2,
    colours: { body: [170, 130, 60], belly: [230, 200, 130], fin: [150, 90, 40], pattern: 'plain' } },
  { key: 'trout',       name: 'Trout',       biomes: ['highlands', 'forest'],         water: 'shallow', weight: 9, difficulty: 2,
    colours: { body: [120, 140, 120], belly: [230, 190, 180], fin: [100, 110, 90], pattern: 'spots' } },
  { key: 'pike',        name: 'Pike',        biomes: ['highlands', 'frost'],          water: 'shallow', weight: 4, difficulty: 4,
    colours: { body: [80, 120, 60], belly: [210, 220, 160], fin: [120, 100, 50], pattern: 'spots' } },
  { key: 'salmon',      name: 'Salmon',      biomes: ['frost', 'highlands'],          water: 'any',     weight: 7, difficulty: 3,
    colours: { body: [150, 160, 170], belly: [240, 150, 120], fin: [110, 120, 130], pattern: 'spots' } },
  { key: 'char',        name: 'Arctic Char', biomes: ['frost'],                       water: 'shallow', weight: 6, difficulty: 3,
    colours: { body: [90, 110, 120], belly: [230, 110, 80], fin: [200, 90, 70], pattern: 'spots' } },
  { key: 'catfish',     name: 'Catfish',     biomes: ['desert', 'autumn'],            water: 'shallow', weight: 6, difficulty: 3,
    colours: { body: [100, 90, 80], belly: [200, 190, 170], fin: [80, 70, 60], pattern: 'plain' } },
  { key: 'sunfish',     name: 'Sunfish',     biomes: ['desert'],                      water: 'shallow', weight: 8, difficulty: 1,
    colours: { body: [90, 150, 160], belly: [250, 180, 60], fin: [60, 120, 140], pattern: 'stripes' } },
  { key: 'cod',         name: 'Cod',         biomes: null,                            water: 'deep',    weight: 10, difficulty: 2,
    colours: { body: [170, 150, 110], belly: [230, 225, 210], fin: [140, 120, 90], pattern: 'spots' } },
  { key: 'mackerel',    name: 'Mackerel',    biomes: null,                            water: 'deep',    weight: 8, difficulty: 3,
    colours: { body: [60, 120, 150], belly: [225, 230, 235], fin: [50, 90, 110], pattern: 'stripes' } },
  { key: 'eel',         name: 'Eel',         biomes: null,                            water: 'deep',    weight: 3, difficulty: 5,
    colours: { body: [60, 70, 50], belly: [150, 150, 110], fin: [50, 60, 40], pattern: 'plain' } },
  { key: 'golden_carp', name: 'Golden Carp', biomes: null,                            water: 'any',     weight: 0.6, difficulty: 5,
    colours: { body: [240, 180, 40], belly: [255, 230, 140], fin: [230, 120, 30], pattern: 'plain' } },
];

/**
 * Pick the fish that bites, for this biome key and kind of water ('shallow' or 'deep'), using a random number 0..1.
 * Fish whose biomes are null live everywhere.
 */
export function pickFish(biome, water, random) {
  const here = FISH.filter(f => (!f.biomes || f.biomes.includes(biome)) && (f.water === 'any' || f.water === water));
  const total = here.reduce((n, f) => n + f.weight, 0);
  let r = random * total;
  for (const f of here) { if ((r -= f.weight) < 0) return f; }
  return here[here.length - 1];
}
