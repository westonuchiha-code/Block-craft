// The player's inventory: one bag holding a count of each item (no limit, as in the first version), and the hotbar: nine
// shortcuts to items in the bag. A new kind of block, tool or food picked up goes into the first empty hotbar slot (materials and armour
// such as sticks and coal are not held in the hand, so they stay in the bag unless put on the hotbar by hand).
import { ITEMS } from './items.js';

export const HOTBAR_SIZE = 9;

export class Inventory {
  constructor() {
    /** @type {Map<string, number>} item key -> how many */
    this.counts = new Map();
    /** @type {(string|null)[]} item keys */
    this.hotbar = new Array(HOTBAR_SIZE).fill(null);
    /** @type {Map<string, number[]>} for tools and armour: the uses left on each one carried (the first is the one in use) */
    this.wear = new Map();
    /** Armour being worn: head, chest, legs, feet: { key, uses } or null. */
    this.worn = [null, null, null, null];
    this.onChange = null;                         // called after any change (the HUD redraws)
  }

  /** Uses left on the tool of this kind in use (the first one), and its full number of uses; null if not a tool or none carried. */
  usesLeft(key) {
    const full = durability(key);
    if (!full || !this.has(key)) return null;
    return [this.uses(key)[0], full];
  }

  /** The uses-left list for a tool, kept as long as the count. */
  uses(key) {
    const full = durability(key), list = this.wear.get(key) ?? [];
    while (list.length < this.count(key)) list.push(full);
    list.length = this.count(key);
    this.wear.set(key, list);
    return list;
  }

  /** Wear the tool in use by one; when it runs out it breaks (one fewer carried). Returns true if it broke. */
  wearOut(key) {
    if (!durability(key) || !this.has(key)) return false;
    const list = this.uses(key);
    if (--list[0] > 0) { this.onChange?.(); return false; }
    list.shift();
    this.take(key);
    return true;
  }

  count(key) { return this.counts.get(key) ?? 0; }
  has(key, n = 1) { return this.count(key) >= n; }

  add(key, n = 1) {
    if (!ITEMS[key] || n <= 0) return;
    this.counts.set(key, this.count(key) + n);
    if (['block', 'tool', 'food'].includes(ITEMS[key].kind) && !this.hotbar.includes(key)) {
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
    if (this.wear.has(key)) this.wear.get(key).length = Math.min(this.wear.get(key).length, left);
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

  // ---- armour ----

  /** Put on a piece of armour from the bag (whatever was in that slot goes back into the bag, keeping its wear). */
  putOn(key) {
    const a = ITEMS[key]?.armour;
    if (!a || !this.has(key)) return false;
    const uses = this.uses(key)[0];
    this.wear.get(key).shift();
    this.counts.set(key, this.count(key) - 1);
    if (!this.count(key)) this.counts.delete(key);
    const old = this.worn[a.slot];
    this.worn[a.slot] = { key, uses };
    if (old) { this.counts.set(old.key, this.count(old.key) + 1); this.wear.set(old.key, [old.uses, ...(this.wear.get(old.key) ?? [])]); }
    this.onChange?.();
    return true;
  }

  /** Protection points of everything worn. */
  get armourPoints() { return this.worn.reduce((n, w) => n + (w ? ITEMS[w.key].armour.points : 0), 0); }

  /** A blow landed: every worn piece wears by one. Returns the names of any that broke. */
  armourHit() {
    const broke = [];
    this.worn.forEach((w, i) => { if (w && --w.uses <= 0) { broke.push(ITEMS[w.key].name); this.worn[i] = null; } });
    this.onChange?.();
    return broke;
  }

  toJSON() { return { counts: Object.fromEntries(this.counts), hotbar: this.hotbar, wear: Object.fromEntries(this.wear), worn: this.worn }; }

  /** From a save (unknown items, e.g. from an older version, are left out). */
  static from(saved) {
    const inv = new Inventory();
    for (const [key, n] of Object.entries(saved?.counts ?? {})) if (ITEMS[key] && n > 0) inv.counts.set(key, n);
    (saved?.hotbar ?? []).slice(0, HOTBAR_SIZE).forEach((key, i) => { inv.hotbar[i] = ITEMS[key] ? key : null; });
    for (const [key, list] of Object.entries(saved?.wear ?? {})) if (durability(key)) inv.wear.set(key, list.slice());
    (saved?.worn ?? []).forEach((w, i) => { if (w && ITEMS[w.key]?.armour) inv.worn[i] = { ...w }; });
    return inv;
  }
}

/** How many uses a new one of this item has (tools and armour), or 0. */
const durability = key => ITEMS[key]?.tool?.durability ?? ITEMS[key]?.armour?.durability ?? 0;
