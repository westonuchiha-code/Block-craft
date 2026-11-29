// The player's inventory: one bag holding a count of each item (no limit, as in the first version), and the hotbar: nine
// shortcuts to items in the bag. A new kind of block, tool or food picked up goes into the first empty hotbar slot (materials
// such as sticks and coal are not held in the hand, so they stay in the bag unless put on the hotbar by hand).
import { ITEMS } from './items.js';

export const HOTBAR_SIZE = 9;

export class Inventory {
  constructor() {
    /** @type {Map<string, number>} item key -> how many */
    this.counts = new Map();
    /** @type {(string|null)[]} item keys */
    this.hotbar = new Array(HOTBAR_SIZE).fill(null);
    this.onChange = null;                         // called after any change (the HUD redraws)
  }

  count(key) { return this.counts.get(key) ?? 0; }
  has(key, n = 1) { return this.count(key) >= n; }

  add(key, n = 1) {
    if (!ITEMS[key] || n <= 0) return;
    this.counts.set(key, this.count(key) + n);
    if (ITEMS[key].kind !== 'material' && !this.hotbar.includes(key)) {
      const empty = this.hotbar.indexOf(null);
      if (empty !== -1) this.hotbar[empty] = key;
    }
    this.onChange?.();
  }

  /** Take n of an item; false (and nothing taken) if there are not that many. */
  take(key, n = 1) {
    if (!this.has(key, n)) return false;
    const left = this.count(key) - n;
    if (left) this.counts.set(key, left); else this.counts.delete(key);
    this.onChange?.();
    return true;
  }

  /** Put an item on a hotbar slot (it leaves any other slot it was on: one shortcut per item). */
  assign(slot, key) {
    const was = this.hotbar.indexOf(key);
    if (was !== -1) this.hotbar[was] = this.hotbar[slot];
    this.hotbar[slot] = key;
    this.onChange?.();
  }

  /** Items held, of one kind (or all), in the order they are defined. */
  list(kind = null) {
    return Object.values(ITEMS).filter(i => this.count(i.key) > 0 && (!kind || i.kind === kind)).map(i => i.key);
  }

  toJSON() { return { counts: Object.fromEntries(this.counts), hotbar: this.hotbar }; }

  /** From a save (unknown items, e.g. from an older version, are left out). */
  static from(saved) {
    const inv = new Inventory();
    for (const [key, n] of Object.entries(saved?.counts ?? {})) if (ITEMS[key] && n > 0) inv.counts.set(key, n);
    (saved?.hotbar ?? []).slice(0, HOTBAR_SIZE).forEach((key, i) => { inv.hotbar[i] = ITEMS[key] ? key : null; });
    return inv;
  }
}
