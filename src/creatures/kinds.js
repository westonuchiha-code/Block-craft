// Kinds of creature: how each looks (a few coloured boxes), moves and behaves, where it lives and what it leaves when killed.
//
//   behaviour  'grazer'   wanders and grazes; runs off when hurt (or, if shy, when the player comes near quickly)
//              'defender' wanders; when hurt it charges the player for a while, then calms down
//              'swimmer'  swims about in water (ambient fish: they cannot be hit; catch them with a rod)
//   size       [width, height] of its body box for collisions, in blocks
//   health     hit points (a bare hand does 1, a stone sword 5)
//   speed      walking speed; run: when fleeing or charging (blocks per second)
//   biomes     biome keys it spawns in (on grass or snow, by day); max: how many near the player at once; group: [min, max]
//   drops      [item key, min, max]
//   model      boxes: [name, [x, y, z] centre, [w, h, d] size, colour], in pixels (16 to a block), facing -z (forward)
//              colours: [r, g, b]; a part named leg* swings when it walks, head bobs when it grazes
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
  fish: {
    name: 'Fish', behaviour: 'swimmer', size: [0.3, 0.3], health: Infinity, speed: 1.2, run: 3,
    max: 12, group: [3, 5], drops: [],
    model: [                                                                  // coloured per species when spawned
      ['body', [0, 0, 0], [3, 3, 7], 'body'], ['belly', [0, -1.2, 0], [2.6, 0.6, 6], 'belly'],
      ['tail', [0, 0, 5], [1, 3, 3], 'fin'], ['fin', [0, 2, 0], [1, 1, 3], 'fin'],
    ],
  },
};
