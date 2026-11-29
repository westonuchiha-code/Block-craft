// Tools and breaking, as in the first version:
//   - every block takes a number of bare-hand hits (blocks.js: hits); holding the button lands a hit every HIT_SECONDS
//   - the right kind of tool divides the hits by its material's power (wood 1.25, stone 1.7, iron 2.5, mithril 3.4, adamantite 4.5)
//   - rock and ores need a pickaxe of high enough tier to give anything; hit with anything else they take three times as long
//     and drop nothing
//   - nothing solid ever goes in one hit, except soft ground under a top-tier shovel (plants and torches do go in one)
//   - a tool wears by one each time it breaks a block it suits; when its uses run out, it breaks
// Skills (later) never make breaking faster: they make you get more.
import { itemOf } from './items.js';

export const HIT_SECONDS = 0.25;
const TIER_POWER = { 1: 1.25, 2: 1.7, 3: 2.5, 4: 3.4, 5: 4.5 };
const TOP_TIER = 5;

/** The tool held in this hotbar slot (its item), if there is one and it is carried; else null (the bare hand). */
export function heldTool(inventory, slot) {
  const key = inventory.hotbar[slot], it = itemOf(key);
  return it?.tool && inventory.has(key) ? it : null;
}

/** Does this tool suit the block (the right kind for it)? */
export const suits = (block, tool) => !!tool && !!block.tool && tool.tool.type === block.tool;

/** Will breaking this block with this tool (or the bare hand: null) give its drop? */
export function canHarvest(block, tool) {
  if (block.needsTier == null) return true;
  return !!tool && tool.tool.type === 'pickaxe' && (tool.tool.tier ?? 0) >= block.needsTier;
}

/** How many hits it takes. */
export function hitsNeeded(block, tool) {
  if (!(block.hits > 0)) return 1;                                   // plants, torches
  if (block.hits === Infinity) return Infinity;                      // bedrock
  const power = suits(block, tool) ? TIER_POWER[tool.tool.tier] ?? 1 : 1;
  const n = Math.ceil((block.hits / power) * (canHarvest(block, tool) ? 1 : 3));
  const soft = block.hits <= 5 && suits(block, tool) && tool.tool.tier >= TOP_TIER;
  return Math.max(soft ? 1 : 2, n);
}

/** Seconds of holding the button to break it. */
export const breakSeconds = (block, tool) => hitsNeeded(block, tool) * HIT_SECONDS;

/** Damage a hit does to a creature: a sword most, then axe, pickaxe, shovel; a bare hand (or anything else) 1. */
const DAMAGE = { sword: [4, 5, 6, 7, 8], axe: [3, 4, 5, 6, 7], pickaxe: [2, 3, 4, 5, 6], shovel: [1.5, 2.5, 3.5, 4.5, 5.5] };
export function attackDamage(tool) {
  const row = tool && DAMAGE[tool.tool.type];
  return row ? row[(tool.tool.tier ?? 1) - 1] : 1;
}
