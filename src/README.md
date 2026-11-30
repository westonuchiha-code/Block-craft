# Blockcraft: the rebuild

The game is being rebuilt from the ground up for a gaming PC on a big screen (target: an RTX 3070-class card at 4K, played with a
controller from the sofa). The first version is kept, playable, in `legacy/blockcraft_v1.html` until this one has caught up.

## Playing it

`game/blockcraft.html` is the built game (the file launchers and the desktop app open): one file, open it in Chrome or Edge (or point a launcher at it). It is rebuilt from
`src/` with:

    npm install        (once)
    npm run build      writes game/blockcraft.html
    npm run watch      rebuilds whenever a file in src/ changes

## How the code is laid out

Every file does one job and starts with a comment saying what that job is.

| Folder | What lives there |
|---|---|
| `main.js` | Start-up and the main loop. Only wires the parts together. |
| `settings.js` | The player's settings, their ranges, defaults and labels. |
| `core/` | `math.js` small maths helpers; `noise.js` hashing and noise (the world is built from these). |
| `creatures/` | `kinds.js` every kind (looks, behaviour, where it lives, drops); `models.js` blocky pixel models; `creatures.js` spawning, behaviour, movement, being hit. |
| `items/` | `items.js` every item (each placeable block is one; more come with crafting); `inventory.js` the bag and the hotbar; `recipes.js` crafting; `tools.js` breaking rules and tool wear. |
| `play/` | `quests.js` work: hunts from notice boards, fetching for shopkeepers; `law.js` crimes and bounties; `trade.js` prices and shops; `farming.js` tilling, planting, growth, harvest; `vitals.js` health, hunger, breath, falls; `sacks.js` death sacks; `fishing.js` casting, bites and the catch mini-game. |
| `save/` | `storage.js` the save database (IndexedDB); `saves.js` what a saved world holds and how it is packed. |
| `world/` | `constants.js` world size, sea level; `blocks.js` **every block, defined once**; `biomes.js`; `terrain.js` the shape of the land; `trees.js`; `generator.js` the natural world, block by block and chunk by chunk; `villages.js` where villages go and what they are built of; `chunk.js` storage; `light.js` sky and block light (flood fills, as in Minecraft); `world.js` the loaded world, block reads and writes; `worker.js` builds chunks on other CPU cores; `far.js` samples distant land for the horizon. |
| `render/` | `tiles.js` the 16 x 16 block art; `textures.js` puts it on the GPU; `mesher.js` turns sections into triangles with smooth lighting; `materials.js` the block shaders; `sky.js` sky, sun, moon, stars, day and night; `renderer.js` keeps every section's mesh up to date and draws the frame (Three.js). |
| `player/` | `player.js` the body: movement, collision, swimming, flying; `raycast.js` what the player points at. |
| `input/` | `input.js` keyboard, mouse and controller, as gameplay actions and as menu navigation. |
| `ui/` | `menu.js` controller-driven menus; `screens.js` title, pause, settings, loading; `hud.js` crosshair, hotbar, notices; `icons.js` block pictures; `style.css` all styling (sized from the screen height, so it is big on a TV). |

## Rules this code keeps

- **One place per fact.** A block's name, textures, hardness and behaviour are in its one line in `blocks.js`; a setting's range
  and label in `settings.js`. Nothing is a bare number scattered through the code.
- **The world is a pure function of the seed.** Generation never depends on what has been loaded, so workers and the main thread
  agree, and only the player's changes need saving.
- **Nothing runs on the frame's time that could run elsewhere.** Chunks are built on worker threads; meshing is spread across
  frames within a time budget, nearest first.
- **Physics runs in fixed steps** (1/120 s), so the game plays the same at any frame rate.
- **Controller first.** Every screen is a `Menu`: up/down to move, left/right to change, A to select, B to go back. No cursor.
- **Both for a TV and a desk.** All interface sizes are in `em`, and the root size follows the window height and the player's
  "Menu and HUD size" setting.

## Tests

`tests2/run.sh` builds the game and runs the browser tests (headless Chrome with a software GPU):
`smoke.py` (title, world builds, player stands in it), `play.py` (walk, jump, break, place, fly), `swim.py` (climb out of water),
`light.py` (torch, daylight through a hole, every block's light obeys the rules), `save.py` (changes survive unloading,
save, reload, load, delete), `inventory.py` (the inventory screen by controller), `crafting.py` (the Crafting tab, drops), `tools.py` (hit counts, harvesting, wear), `fishing.py` (cast, bite, catch, get away), `survival.py` (falls, hunger, healing, eating, drowning, death sack), `cooking.py` (cooking table, grilled fish, skewer), `creatures.py` (spawning, hunting, a boar fighting back, fleeing), `hostiles.py` (night spawns, biting, climbing, bats, daybreak, danger levels), `armourbeds.py` (furnace, armour, sleeping), `farming.py` (till, plant, water, grow, harvest, buckets), `villages.py` (villagers, trade, guard, cleric, going home), `law.py` (crimes, arrest, paying, the cells, resisting), `ui4k.py` (the menus on a 4K screen driven by a
simulated controller). `views.py`, `water.py`, `biomes.py`, `mountains.py` and `lightviews.py`, `waterviews.py`, `cloudviews.py` and `farviews.py` take pictures to look at;
`bench.py` measures performance (compare builds with each other).
`node tools/fishbalance.mjs` checks how catchable each fish difficulty is. `node tools/worldstats.mjs [seed]` measures world generation (biomes in view, cave shapes, how walkable the land is).

## What is in so far (phase 1: the foundation)

Terrain, biomes, caves, ores, rock strata, five kinds of tree, tall grass, cactus, lakes and rivers, all as in the first version;
the block art; a mesh renderer at native resolution with anti-aliasing, smooth lighting and corner shading, biome colours blended
at the edges, fog, sky, sun, moon and stars, day and night; walking, sprinting, sneaking, swimming, flying; breaking and placing
blocks with tools; the first-person hand; light from the sky and from torches, lava and glowstone; the title, pause, settings and loading screens; the hotbar.

The inventory: breaking gives items, placing uses them; Y (Tab) opens the inventory screen.
Saving: worlds are listed under Play, saved every 30 seconds, on pause and on quitting.

Not yet: the inventory, crafting, creatures, villages and everything built on them. These are
ported one system at a time, rewritten in this style, in the order set out in `docs/blockcraft_game_plan.txt`.
