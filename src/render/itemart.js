// Pictures of items that are not blocks: tools (16 x 16 pixel maps from the first version, coloured per material) and small
// things drawn by hand (sticks, coal, fibre, string, the fishing rod). buildItemTiles() adds them to the block art's tiles.
//
// Tool maps: the grip at the bottom left, a stick running up and to the right, the head at the top.
//   D T  stick shadow / light      d M L  head dark / mid / light      O  outline      G  guard      P  pommel      .  clear
import { Tile } from './tiles.js';
import { FISH } from '../items/fish.js';
import { ARMOUR_MATERIALS } from '../items/items.js';

export const TOOL_ART = {
  pickaxe: [
    '................',
    '................',
    '................',
    '....ddddd.......',
    '...dLLLLLdDT....',
    '....ddddLLTD....',
    '........DLLd....',
    '.......DTDLLd...',
    '......DTD.dLd...',
    '.....DTD..dLd...',
    '....DTD...dLd...',
    '...DTD....dLd...',
    '..DTD......d....',
    '.DTD............',
    'DTD.............',
    'DD..............',
  ],
  axe: [
    '................',
    '................',
    '.......OO.......',
    '......OLLO......',
    '.....OLLMO......',
    '....OLLMMLO.....',
    '....OLMMMMO.....',
    '.....OLMLMLO....',
    '......OLOLMO....',
    '.....DTD.OO.....',
    '....DTD.........',
    '...DTD..........',
    '..DTD...........',
    '.DTD............',
    'DTD.............',
    'DD..............',
  ],
  shovel: [
    '................',
    '................',
    '................',
    '.........OOO....',
    '........OLLLO...',
    '.......OLLMMO...',
    '......OLLMMMO...',
    '.......OLMMO....',
    '......OLOLO.....',
    '.....DTD.O......',
    '....DTD.........',
    '...DTD..........',
    '..DTD...........',
    '.DTD............',
    'DTD.............',
    '.DD.............',
  ],
  sword: [
    '.............OOO',
    '............OLMO',
    '...........OLMLO',
    '..........OLMLO.',
    '.........OLMLO..',
    '........OLMLO...',
    '..DD...OLMLO....',
    '..DGD.OLMLO.....',
    '...DGDLMLO......',
    '...DGDMLO.......',
    '....DGDD........',
    '...GTDGGD.......',
    '..GTD.DDGD......',
    'DDTD....DD......',
    'DGD.............',
    'DDD.............',
  ],
  hoe: [
    '................',
    '................',
    '................',
    '....OOOOOOOO....',
    '...OLLLLLMMO....',
    '...OLMO..DTD....',
    '...OMMO.DTD.....',
    '....OO.DTD......',
    '......DTD.......',
    '.....DTD........',
    '....DTD.........',
    '...DTD..........',
    '..DTD...........',
    '.DTD............',
    'DTD.............',
    '.DD.............',
  ],
};

const OUTLINE = [28, 22, 14];
const HANDLE = [[176, 122, 66], [143, 93, 44], [106, 68, 32]];            // light, mid, dark
/** Head colours (light, mid, dark) by material. */
export const TOOL_MATERIALS = {
  wooden: [[217, 181, 122], [185, 142, 85], [125, 90, 48]],
  stone:  [[201, 201, 201], [154, 154, 154], [95, 95, 95]],
  iron:   [[236, 236, 240], [188, 190, 198], [118, 120, 130]],
  mithril: [[236, 246, 255], [170, 206, 246], [104, 136, 188]],
  adamantite: [[150, 226, 188], [72, 158, 118], [30, 92, 66]],
};

function toolTile(map, head) {
  const pal = { D: HANDLE[2], T: HANDLE[0], G: HANDLE[1], P: HANDLE[2], d: head[2], M: head[1], L: head[0], O: OUTLINE };
  const t = new Tile();
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = map[y][x];
    if (c === '.') t.hole(x, y); else t.set(x, y, pal[c]);
  }
  return t;
}

/** A clear tile to draw on, pixel by pixel. */
function blank() {
  const t = new Tile();
  for (let i = 0; i < 256; i++) t.hole(i % 16, (i / 16) | 0);
  return t;
}

/** Add every item picture to the tiles map (as 'item_<key>'). */
export function buildItemTiles(add) {
  for (const [kind, map] of Object.entries(TOOL_ART)) for (const [material, head] of Object.entries(TOOL_MATERIALS)) add(`item_${material}_${kind}`, toolTile(map, head));

  // fish: a side view facing left, the body an oval, a forked tail, a fin on top and below, an eye; pattern by kind
  for (const f of FISH) add(`item_fish_${f.key}`, fishTile(f));
  // grilled: the same fish browned, with dark grill marks across it
  for (const f of FISH) {
    const brown = c => [Math.round(c[0] * 0.75 + 40), Math.round(c[1] * 0.55 + 20), Math.round(c[2] * 0.35 + 10)];
    const t = fishTile({ ...f, colours: { ...f.colours, body: brown(f.colours.body), belly: brown(f.colours.belly), fin: brown(f.colours.fin) } });
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (t.rgba[(y * 16 + x) * 4 + 3] && (x + y) % 5 === 0 && x > 2 && x < 12) t.set(x, y, [70, 40, 20]);
    add(`item_grilled_${f.key}`, t);
  }
  // meat: a cut with a bone end; raw is red with pale fat marbling, roast is browned with a darker crust
  const meat = (flesh, fat, crust) => {
    const t = blank();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = ((x - 7) / 5.5) ** 2 + ((y - 9) / 4.5) ** 2;
      if (d <= 1) t.set(x, y, d > 0.75 ? crust : (x * 3 + y * 5) % 11 === 0 ? fat : flesh);
    }
    for (let k = 0; k < 4; k++) { t.set(12 + k % 2, 4 - Math.floor(k / 2), [236, 230, 214]); }        // the bone
    t.set(13, 2, [250, 246, 236]); t.set(14, 2, [250, 246, 236]); t.set(14, 3, [236, 230, 214]);
    return t;
  };
  add('item_raw_meat', meat([196, 64, 58], [240, 200, 190], [160, 44, 44]));
  add('item_roast_meat', meat([150, 88, 48], [200, 150, 100], [96, 52, 26]));
  // leather: a stretched hide
  { const t = blank(), shape = ['....######....', '..##########..', '.############.', '##############', '.############.', '.############.', '##############', '.############.', '..##########..', '...########...'];
    shape.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') t.set(x + 1, y + 3, (x * 5 + y * 3) % 7 === 0 ? [120, 76, 40] : [150, 98, 56]); }));
    add('item_leather', t); }

  // ingots: a bar seen from above at a slant, light on top, darker on the near face
  for (const metal of ['iron', 'mithril', 'adamantite']) {
    const [light, mid, dark] = TOOL_MATERIALS[metal], t = blank();
    for (let y = 5; y <= 11; y++) for (let x = 2; x <= 13; x++) {
      const topFace = y <= 7, inset = topFace ? 8 - y : 0;
      if (x < 2 + inset || x > 13 - inset) continue;
      t.set(x, y, topFace ? (y === 5 ? light : mid) : (y === 11 ? [30, 30, 34] : dark));
    }
    t.set(4, 6, [255, 255, 255]);
    add(`item_${metal}_ingot`, t);
  }
  // armour: a helm, a chest piece, leggings and boots, each in its material's colour
  const ARMOUR_ART = {
    head: ['................', '................', '................', '.....######.....', '...##########...', '..############..', '..############..', '..###......###..', '..##........##..', '..##........##..', '..##........##..', '................'],
    chest: ['................', '..####....####..', '.######..######.', '.##############.', '.##############.', '..############..', '...##########...', '...##########...', '...##########...', '...##########...', '...##########...', '....########....'],
    legs: ['................', '................', '...##########...', '...##########...', '...####..####...', '...###....###...', '...###....###...', '...###....###...', '...###....###...', '...###....###...', '...###....###...', '................'],
    feet: ['................', '................', '................', '................', '................', '...###....###...', '...###....###...', '...###....###...', '..####...####...', '.#####..#####...', '.#####..#####...', '................'],
  };
  for (const [material, m] of Object.entries(ARMOUR_MATERIALS)) for (const [slot, art] of Object.entries(ARMOUR_ART)) {
    const t = blank(), c = m.colour, shade = k => c.map(v => Math.min(255, Math.round(v * k)));
    art.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch !== '#') return;
      const edge = art[y - 1]?.[x] !== '#' || row[x - 1] !== '#';
      t.set(x, y + 2, edge ? shade(1.25) : (x + y) % 4 === 0 ? shade(0.8) : c);
    }));
    add(`item_armour_${material}_${slot}`, t);
  }

  // a bone: a diagonal shaft with knobbly ends
  { const t = blank();
    for (let k = 0; k <= 8; k++) { t.set(4 + k, 11 - k, [226, 220, 200]); t.set(5 + k, 11 - k, [196, 190, 170]); }
    for (const [x, y] of [[2, 12], [3, 13], [3, 11], [4, 13], [2, 11], [12, 2], [13, 3], [14, 3], [13, 1], [12, 3]]) t.set(x, y, [236, 232, 216]);
    add('item_bone', t); }

  // a fish skewer: two browned fish chunks on a stick
  { const t = blank();
    for (let k = 0; k <= 12; k++) t.set(2 + k, 14 - k, [150, 112, 66]);
    for (const [cx, cy] of [[6, 10], [10, 6]]) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++)
      if (Math.abs(x) + Math.abs(y) <= 3) t.set(cx + x, cy + y, (x + y) % 2 ? [176, 110, 60] : [206, 140, 80]);
    add('item_fish_skewer', t); }

  // a stick, drawn diagonally (from the first version)
  { const t = blank();
    for (let k = 0; k <= 10; k++) { const x = 3 + k, y = 13 - k; t.set(x, y, [150, 112, 66]); t.set(x + 1, y, [104, 76, 44]); if (k > 0) t.set(x, y + 1, [176, 136, 84]); }
    t.set(2, 14, [84, 60, 36]); t.set(13, 2, [176, 136, 84]);
    add('item_stick', t); }

  // a lump of coal: a rough dark stone with a few glints
  { const t = blank(), shape = ['......####......', '....########....', '...##########...', '..############..', '..#############.', '.##############.', '.##############.', '.#############..', '..############..', '..###########...', '...#########....', '.....######.....'];
    shape.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') t.set(x, y + 2, ((x * 7 + y * 3) % 5 === 0) ? [70, 70, 76] : (x + y) % 3 ? [34, 34, 38] : [24, 24, 28]); }));
    for (const [x, y] of [[5, 4], [6, 4], [4, 5], [10, 6], [11, 6], [7, 9]]) t.set(x, y, [120, 120, 128]);
    add('item_coal', t); }

  // plant fibre: a loose bunch of pale green-gold strands
  { const t = blank();
    for (let s = 0; s < 6; s++) {
      let x = 4 + s * 1.5;
      for (let y = 2; y < 15; y++) {
        x += Math.sin((y + s * 2) * 0.7) * 0.45;
        t.set(Math.round(x), y, s % 2 ? [170, 176, 92] : [132, 150, 70]);
      }
    }
    for (let x = 4; x <= 12; x++) t.set(x, 10, [110, 92, 52]);                 // tied round the middle
    add('item_plant_fibre', t); }

  // string: a small coil of pale twine
  { const t = blank();
    for (let a = 0; a < 40; a++) {
      const ang = a * 0.45, r = 2 + a * 0.12, x = Math.round(8 + Math.cos(ang) * r), y = Math.round(8 + Math.sin(ang) * r * 0.8);
      t.set(x, y, a % 3 ? [232, 228, 214] : [196, 190, 172]);
    }
    add('item_string', t); }

  // a fishing rod: a long rod from the grip at the bottom left, the line hanging from its tip with a hook and a red float
  { const t = blank();
    for (let k = 0; k <= 12; k++) { const x = 1 + k, y = 14 - k; t.set(x, y, k < 4 ? [106, 68, 32] : [150, 112, 66]); if (k < 12) t.set(x + 1, y, [104, 76, 44]); }
    for (let y = 3; y <= 11; y++) t.set(14, y, [220, 220, 220]);               // the line
    t.set(14, 8, [210, 40, 40]); t.set(13, 8, [240, 240, 240]);                // the float
    t.set(14, 12, [150, 150, 160]); t.set(13, 13, [150, 150, 160]); t.set(12, 12, [150, 150, 160]);   // the hook
    add('item_fishing_rod', t); }
}

/** A fish seen from the side, head to the left. Eels are long and thin; the rest share one shape. */
export function fishTile(f) {
  const { body, belly, fin, pattern } = f.colours, t = blank(), eel = f.key === 'eel';
  const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, Math.round(v * k))));
  const cx = eel ? 7.5 : 6.5, cy = 8, rx = eel ? 6.5 : 5, ry = eel ? 1.6 : 3.2;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    if (dx * dx + dy * dy > 1) continue;
    let c = y > cy + ry * 0.25 ? belly : body;
    if (pattern === 'spots' && y <= cy && (x * 7 + y * 5) % 9 === 0) c = shade(body, 0.6);
    if (pattern === 'stripes' && y <= cy + 1 && x % 3 === 0 && x > cx - rx + 2) c = shade(body, 0.65);
    if (y === Math.round(cy - ry)) c = shade(body, 1.2);              // light along the back
    t.set(x, y, c);
  }
  const tail = eel ? 14 : 12;                                         // the tail: a fork behind the body
  for (let k = 0; k < (eel ? 2 : 3); k++) { t.set(tail + k, 7 - k, fin); t.set(tail + k, 9 + k, fin); t.set(tail, 8, fin); }
  if (!eel) { t.set(6, 4, fin); t.set(7, 4, fin); t.set(8, 5, fin); t.set(7, 12, fin); t.set(8, 12, fin); }   // fins
  t.set(Math.round(cx - rx + 2), 7, [20, 20, 20]);                    // the eye
  t.set(Math.round(cx - rx + 2), 6, [240, 240, 240]);
  return t;
}
