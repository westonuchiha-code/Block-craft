// The law, Daggerfall's (as in the first version): a crime a villager sees puts a price on your head in that village. Assault,
// murder and wrecking the village's buildings each add to the bounty there (up to 2000 gold), if a villager within 10 blocks
// sees it. While you are wanted there, nobody trades with you, and any guard who spots you comes to arrest you: pay the fine,
// serve the days in the cells (one for every 60 gold, at most 7), or resist (60 more on your head, and the guards fight).
// (Provinces, and word of violent crimes reaching every village in one, come later.)
export const CRIME = { assault: [40, 'assault'], murder: [300, 'murder'], vandal: [6, 'wrecking property'] };
const MAX_BOUNTY = 2000;

export class Law {
  constructor(saved = null) { this.bounty = { ...(saved ?? {}) }; }      // village key -> gold owed
  toJSON() { return this.bounty; }

  of(village) { return village ? this.bounty[village.key] ?? 0 : 0; }
  get wantedIn() { return new Set(Object.keys(this.bounty).filter(k => this.bounty[k] > 0)); }

  /** A crime was seen in a village. Returns true if this made the player wanted there (it was clean before). */
  commit(village, kind, extra = 0) {
    const was = this.of(village);
    this.bounty[village.key] = Math.min(MAX_BOUNTY, was + CRIME[kind][0] + extra);
    return !was;
  }

  clear(village) { delete this.bounty[village.key]; }
}

export const jailDays = bounty => Math.max(1, Math.min(7, Math.ceil(bounty / 60)));
