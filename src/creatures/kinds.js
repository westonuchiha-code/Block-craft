// Kinds of creature: how each looks (a few coloured boxes), moves and behaves, where it lives and what it leaves when killed.
//
//   behaviour  'grazer'   wanders and grazes; runs off when hurt (or, if shy, when the player comes near quickly)
//              'defender' wanders; when hurt it charges the player for a while, then calms down
//              'swimmer'  swims about in water (ambient fish: they cannot be hit; catch them with a rod)
//              'hostile'  wanders; when the player comes within `aggro` blocks it hunts them for `memory` seconds, biting
//                         (bite points, every `cooldown` seconds, within `reach`); climbs: it can go up walls
//              'flyer'    like hostile, but flies freely through the air (bats)
//              'villager' lives in a village: wanders it by day, goes home at night; talk to one (use) to trade
//   night      only out at night or in dark places (caves), and gone from the surface by day
//   size       [width, height] of its body box for collisions, in blocks
//   health     hit points (a bare hand does 1, a stone sword 5)
//   speed      walking speed; run: when fleeing or charging (blocks per second)
//   biomes     biome keys it spawns in (on grass or snow, by day); max: how many near the player at once; group: [min, max]
//   drops      [item key, min, max]
//   level      hostile creatures are tougher further from where the world began (see creatures.js: dangerLevel)
//   model      boxes: [name, [x, y, z] centre, [w, h, d] size, colour], in pixels (16 to a block), facing -z (forward)
//              colours: [r, g, b]; parts named leg* and arm* swing from their top when it walks; head bobs when it
//              grazes; wing* flap
export const KINDS = {
  deer: {
    name: 'Deer', behaviour: 'grazer', shy: true, size: [0.8, 1.3], health: 10, speed: 2.2, run: 6.5,
    biomes: ['forest', 'autumn', 'highlands'], max: 5, group: [2, 4], drops: [['raw_venison', 1, 3], ['leather', 0, 2]],
    model: [
      ['body', [0, 15, 0], [8, 8, 15], [150, 104, 64]], ['belly', [0, 11.5, 0], [7, 1, 13], [214, 196, 168]],
      ['neck', [0, 20, -7], [4, 6, 4], [150, 104, 64]], ['head', [0, 23, -10], [5, 5, 7], [140, 96, 58]],
      ['nose', [0, 22, -14], [3, 3, 2], [60, 44, 34]], ['earL', [-3, 26, -9], [2, 3, 1], [140, 96, 58]], ['earR', [3, 26, -9], [2, 3, 1], [140, 96, 58]],
      ['antlerL', [-2, 29, -9], [1, 5, 1], [200, 180, 140]], ['antlerR', [2, 29, -9], [1, 5, 1], [200, 180, 140]],
      ['tail', [0, 17, 8], [2, 3, 2], [230, 220, 200]],
      ['legFL', [-2.5, 5.5, -5], [2, 11, 2], [120, 84, 52]], ['legFR', [2.5, 5.5, -5], [2, 11, 2], [120, 84, 52]],
      ['legBL', [-2.5, 5.5, 5], [2, 11, 2], [120, 84, 52]], ['legBR', [2.5, 5.5, 5], [2, 11, 2], [120, 84, 52]],
    ],
  },
  rabbit: {
    name: 'Rabbit', behaviour: 'grazer', shy: true, hops: true, size: [0.4, 0.5], health: 3, speed: 2.5, run: 7,
    biomes: ['forest', 'autumn', 'highlands', 'frost'], max: 6, group: [1, 3], drops: [['raw_rabbit', 1, 1], ['leather', 0, 1]],
    snowy: [236, 236, 240],                                                  // in the frost they are white hares
    model: [
      ['body', [0, 3.5, 0], [5, 5, 7], [150, 122, 92]], ['head', [0, 6, -4.5], [4, 4, 4], [150, 122, 92]],
      ['earL', [-1, 10, -4], [1, 4, 1], [150, 122, 92]], ['earR', [1, 10, -4], [1, 4, 1], [150, 122, 92]],
      ['nose', [0, 5.5, -6.6], [1, 1, 1], [220, 150, 150]], ['tail', [0, 4.5, 4], [2, 2, 2], [236, 230, 220]],
      ['legFL', [-1.5, 0.75, -2], [1, 1.5, 1], [130, 104, 78]], ['legFR', [1.5, 0.75, -2], [1, 1.5, 1], [130, 104, 78]],
      ['legBL', [-1.5, 1, 2.5], [1.5, 2, 2], [130, 104, 78]], ['legBR', [1.5, 1, 2.5], [1.5, 2, 2], [130, 104, 78]],
    ],
  },
  boar: {
    name: 'Boar', behaviour: 'defender', size: [0.9, 0.9], health: 12, speed: 1.8, run: 5.5, bite: 2, reach: 1.5, cooldown: 1.2,
    biomes: ['forest', 'autumn'], max: 3, group: [1, 2], drops: [['raw_boar', 1, 3], ['leather', 0, 1]],
    model: [
      ['body', [0, 8, 0], [10, 9, 14], [92, 70, 56]], ['bristles', [0, 13, 0], [4, 1, 12], [60, 46, 38]],
      ['head', [0, 8, -9], [7, 7, 5], [86, 64, 50]], ['snout', [0, 6.5, -12.5], [4, 3, 2], [170, 120, 110]],
      ['tuskL', [-2.5, 6, -12], [1, 2, 1], [236, 230, 210]], ['tuskR', [2.5, 6, -12], [1, 2, 1], [236, 230, 210]],
      ['earL', [-3, 12.5, -8], [2, 2, 1], [70, 52, 42]], ['earR', [3, 12.5, -8], [2, 2, 1], [70, 52, 42]],
      ['legFL', [-3, 2, -4.5], [3, 4, 3], [70, 54, 44]], ['legFR', [3, 2, -4.5], [3, 4, 3], [70, 54, 44]],
      ['legBL', [-3, 2, 4.5], [3, 4, 3], [70, 54, 44]], ['legBR', [3, 2, 4.5], [3, 4, 3], [70, 54, 44]],
    ],
  },
  villager: {
    name: 'Villager', behaviour: 'villager', size: [0.6, 1.9], health: 12, speed: 1.3, run: 3.6, drops: [],
    guard: { health: 30, bite: 4, reach: 1.7, cooldown: 1.2, run: 4.2 },   // guards are tougher, and armed
    model: [                                                                  // robe and trim coloured by job when spawned
      ['head', [0, 28, 0], [8, 8, 8], [198, 150, 112]], ['nose', [0, 27, -4.6], [2, 3, 1.2], [176, 128, 96]],
      ['eyeL', [-2, 29, -4.1], [1.5, 1, 0.5], [40, 50, 70]], ['eyeR', [2, 29, -4.1], [1.5, 1, 0.5], [40, 50, 70]],
      ['hair', [0, 32.5, 0.5], [8.4, 1.5, 8.4], 'hair'],
      ['body', [0, 18, 0], [8, 12, 4], 'robe'], ['belt', [0, 15, 0], [8.2, 1, 4.2], 'trim'],
      ['armL', [-6, 18, 0], [4, 12, 4], 'robe'], ['armR', [6, 18, 0], [4, 12, 4], 'robe'],
      ['legL', [-2, 6, 0], [4, 12, 4], 'legs'], ['legR', [2, 6, 0], [4, 12, 4], 'legs'],
    ],
  },
  // ---- the first version's hostile creatures (its numbers) ----
  bear: {
    name: 'Bear', behaviour: 'hostile', size: [1.2, 1.3], health: 30, speed: 1.9, run: 5.4, bite: 4, reach: 1.7, cooldown: 1.6,
    aggro: 5, memory: 25, biomes: ['forest', 'autumn', 'highlands'], max: 2, group: [1, 1], drops: [['leather', 2, 3], ['raw_boar', 2, 4]],
    model: [
      ['body', [0, 12, 0], [14, 13, 20], [96, 66, 44]], ['head', [0, 15, -13], [10, 9, 8], [90, 62, 42]],
      ['snout', [0, 13, -18], [5, 4, 3], [150, 120, 90]], ['nose', [0, 14.5, -19.6], [2, 1.5, 1], [30, 22, 18]],
      ['earL', [-4, 20, -12], [3, 2, 2], [80, 54, 36]], ['earR', [4, 20, -12], [3, 2, 2], [80, 54, 36]],
      ['legFL', [-4.5, 3, -6.5], [5, 6, 5], [82, 56, 38]], ['legFR', [4.5, 3, -6.5], [5, 6, 5], [82, 56, 38]],
      ['legBL', [-4.5, 3, 6.5], [5, 6, 5], [82, 56, 38]], ['legBR', [4.5, 3, 6.5], [5, 6, 5], [82, 56, 38]],
    ],
  },
  spider: {
    name: 'Giant Spider', behaviour: 'hostile', night: true, climbs: true, size: [1.2, 0.8], health: 14, speed: 2.7, run: 6, bite: 2,
    reach: 1.6, cooldown: 1.0, aggro: 12, memory: 18, max: 4, group: [1, 3], drops: [['string', 1, 3]],
    model: [
      ['body', [0, 6, -2], [7, 5, 6], [44, 38, 34]], ['abdomen', [0, 7, 6], [9, 7, 10], [52, 44, 40]],
      ['head', [0, 6, -7], [6, 5, 4], [40, 34, 30]], ['eyeL', [-1.5, 7, -9.1], [1, 1, 0.5], [230, 40, 30]], ['eyeR', [1.5, 7, -9.1], [1, 1, 0.5], [230, 40, 30]],
      ...[-1, 1].flatMap(side => [-4, -1.5, 1, 3.5].map((z, i) => [`leg${side < 0 ? 'L' : 'R'}${i}`, [side * 6, 3.5, z], [5, 1.5, 1.5], [36, 30, 26]])),
    ],
  },
  zombie: {
    name: 'Zombie', behaviour: 'hostile', night: true, size: [0.6, 1.9], health: 22, speed: 1.5, run: 3.6, bite: 4, reach: 1.6,
    cooldown: 1.3, aggro: 12, memory: 25, max: 3, group: [1, 3], drops: [['bone', 0, 1]], armsForward: true,
    model: [
      ['head', [0, 28, 0], [8, 8, 8], [100, 140, 90]], ['eyeL', [-2, 28.5, -4.1], [2, 1, 0.5], [30, 40, 30]], ['eyeR', [2, 28.5, -4.1], [2, 1, 0.5], [30, 40, 30]],
      ['body', [0, 18, 0], [8, 12, 4], [60, 110, 140]],
      ['armL', [-6, 18, 0], [4, 12, 4], [100, 140, 90]], ['armR', [6, 18, 0], [4, 12, 4], [100, 140, 90]],
      ['legL', [-2, 6, 0], [4, 12, 4], [60, 60, 120]], ['legR', [2, 6, 0], [4, 12, 4], [60, 60, 120]],
    ],
  },
  skeleton: {
    name: 'Skeleton', behaviour: 'hostile', night: true, size: [0.6, 1.9], health: 16, speed: 2.1, run: 5.4, bite: 3, reach: 1.6,
    cooldown: 1.1, aggro: 14, memory: 20, max: 3, group: [1, 2], drops: [['bone', 1, 3]],
    model: [
      ['head', [0, 28, 0], [8, 8, 8], [214, 210, 196]], ['eyeL', [-2, 28.5, -4.1], [2, 2, 0.5], [30, 28, 26]], ['eyeR', [2, 28.5, -4.1], [2, 2, 0.5], [30, 28, 26]],
      ['body', [0, 18, 0], [8, 12, 2], [200, 196, 182]],
      ['armL', [-5, 18, 0], [2, 12, 2], [206, 202, 188]], ['armR', [5, 18, 0], [2, 12, 2], [206, 202, 188]],
      ['legL', [-2, 6, 0], [2, 12, 2], [200, 196, 182]], ['legR', [2, 6, 0], [2, 12, 2], [200, 196, 182]],
    ],
  },
  bat: {
    name: 'Giant Bat', behaviour: 'flyer', night: true, size: [0.6, 0.5], health: 6, speed: 3.6, run: 7.2, bite: 2, reach: 1.2,
    cooldown: 0.8, aggro: 12, memory: 15, max: 6, group: [2, 4], drops: [['leather', 0, 1]],
    model: [
      ['body', [0, 4, 0], [4, 5, 4], [60, 46, 40]], ['head', [0, 7.5, -1], [4, 3, 3], [56, 42, 36]],
      ['earL', [-1.5, 9.5, -1], [1, 2, 1], [56, 42, 36]], ['earR', [1.5, 9.5, -1], [1, 2, 1], [56, 42, 36]],
      ['eyeL', [-1, 7.5, -2.6], [1, 1, 0.5], [230, 200, 60]], ['eyeR', [1, 7.5, -2.6], [1, 1, 0.5], [230, 200, 60]],
      ['wingL', [-6, 5, 0], [8, 1, 5], [44, 34, 30]], ['wingR', [6, 5, 0], [8, 1, 5], [44, 34, 30]],
    ],
  },
  fish: {
    name: 'Fish', behaviour: 'swimmer', size: [0.3, 0.3], health: Infinity, speed: 1.2, run: 3,
    max: 12, group: [3, 5], drops: [],
    model: [                                                                  // coloured per species when spawned
      ['body', [0, 0, 0], [3, 3, 7], 'body'], ['belly', [0, -1.2, 0], [2.6, 0.6, 6], 'belly'],
      ['tail', [0, 0, 5], [1, 3, 3], 'fin'], ['fin', [0, 2, 0], [1, 1, 3], 'fin'],
    ],
  },
};

/** Villagers' clothes by job: robe, trim, legs (and hair). */
export const VILLAGER_CLOTHES = {
  farmer:     { robe: [140, 104, 60], trim: [90, 64, 36], legs: [96, 74, 48], hair: [110, 70, 40] },
  blacksmith: { robe: [60, 56, 54], trim: [130, 90, 50], legs: [50, 46, 44], hair: [40, 30, 24] },
  baker:      { robe: [232, 228, 218], trim: [200, 160, 110], legs: [120, 100, 80], hair: [180, 140, 90] },
  fisher:     { robe: [60, 130, 140], trim: [220, 200, 140], legs: [70, 80, 90], hair: [90, 60, 40] },
  cleric:     { robe: [150, 40, 40], trim: [230, 200, 90], legs: [110, 30, 30], hair: [200, 200, 200] },
  librarian:  { robe: [96, 60, 140], trim: [230, 220, 200], legs: [70, 50, 100], hair: [60, 40, 30] },
  guard:      { robe: [176, 178, 186], trim: [120, 40, 40], legs: [130, 132, 140], hair: [70, 50, 30] },
  innkeeper:  { robe: [150, 90, 50], trim: [236, 230, 214], legs: [80, 60, 40], hair: [60, 40, 30] },
  villager:   { robe: [120, 140, 90], trim: [160, 120, 70], legs: [90, 80, 60], hair: [130, 90, 50] },
};
