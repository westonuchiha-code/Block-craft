// Work, as in the first version:
//   hunt   (from a village's notice board) a beast has made its den some way off; kill it within the days given and report to a
//          guard of that village for the reward. The beast is there when you come near its den, and half again as tough.
//   fetch  (from a shopkeeper: the Work row of their shop) bring them so many of something within the days given; hand them over
//          at their shop for the reward.
// Work not done in time is lost. At most MAX_WORK jobs at once. Saved with the world.
import { itemOf } from '../items/items.js';
import { SEA_LEVEL } from '../world/constants.js';

const MAX_WORK = 5;
export const BEAST_NAME = { bear: 'bear', spider: 'giant spider', zombie: 'zombie', skeleton: 'skeleton' };
/** What each shopkeeper asks to be brought: [item, how many, reward, days]. */
export const FETCH = {
  farmer: ['wheat', 10, 35, 4], blacksmith: ['coal', 6, 40, 4], baker: ['flour', 6, 45, 4], fisher: ['raw_cod', 3, 30, 3],
  cleric: ['bone', 5, 35, 4], librarian: ['string', 6, 35, 4], villager: ['oak_planks', 12, 25, 3], innkeeper: ['potato', 8, 35, 4],
};

/** A direction word from (x, z) towards (tx, tz): north is -z. */
export function direction(x, z, tx, tz) {
  const a = Math.atan2(tx - x, -(tz - z)), names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  return names[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}
export const paces = (x, z, tx, tz) => Math.round(Math.hypot(tx - x, tz - z) / 10) * 10;

export class Quests {
  constructor(saved = null) { this.list = (saved ?? []).map(q => ({ ...q })); this.nextId = Math.max(0, ...this.list.map(q => q.id)) + 1; }
  toJSON() { return this.list; }

  get full() { return this.list.length >= MAX_WORK; }

  /** The hunt the notice board of this village offers today (the same all day), or null if one from here is already taken. */
  boardOffer(village, day, generator) {
    if (this.list.some(q => q.kind === 'hunt' && q.village === village.key)) return null;
    const h = (k) => { const s = Math.sin((village.cx * 12.9898 + village.cz * 78.233 + day * 37.719 + k) * 43758.5453); return s - Math.floor(s); };
    // the den: on dry land (try a few ways round from the village)
    let x, z, d;
    for (let k = 0; k < 8; k++) {
      const a = (h(1) + k / 8) * Math.PI * 2;
      d = 120 + h(2) * 180;
      x = Math.round(village.cx + Math.cos(a) * d); z = Math.round(village.cz + Math.sin(a) * d);
      if (!generator || generator.surfaceHeight(x, z) > SEA_LEVEL + 1) break;
    }
    const beasts = ['bear', 'spider', 'zombie', 'skeleton'], beast = beasts[Math.floor(h(3) * beasts.length)];
    const days = 5, reward = 60 + Math.round(d / 4);
    return { kind: 'hunt', beast, at: [x, z], days, reward, village: village.key, villageName: village.name,
      text: `A ${BEAST_NAME[beast]} has made its den about ${paces(village.cx, village.cz, x, z)} paces ${direction(village.cx, village.cz, x, z)} of ${village.name}, and it grows bolder. Kill it within ${days} days and report to the guard: ${reward} gold.` };
  }

  /** What this shopkeeper asks for (null if you already work for them). */
  fetchOffer(villager) {
    const f = FETCH[villager.job];
    if (!f || this.list.some(q => q.kind === 'fetch' && q.giver === giverKey(villager))) return null;
    const [item, n, reward, days] = f;
    return { kind: 'fetch', item, n, reward, days, giver: giverKey(villager), giverJob: villager.job, village: villager.village.key, villageName: villager.village.name,
      text: `Bring me ${n} ${itemOf(item).name} within ${days} days and I'll pay you ${reward} gold.` };
  }

  take(offer, day) {
    if (this.full) return null;
    const q = { ...offer, id: this.nextId++, due: day + offer.days, state: 'active' };
    this.list.push(q);
    return q;
  }

  /** A new day: work past its day is lost. Returns the lost jobs. */
  dawn(day) {
    const lost = this.list.filter(q => day > q.due && q.state !== 'done');
    this.list = this.list.filter(q => !lost.includes(q));
    return lost;
  }

  finish(q) { this.list = this.list.filter(o => o !== q); }

  /** The goal of a job, said plainly, from where the player stands. */
  goal(q, player) {
    if (q.kind === 'hunt') return q.state === 'done' ? `The ${BEAST_NAME[q.beast]} is dead. Report to a guard of ${q.villageName}.`
      : `Kill the ${BEAST_NAME[q.beast]}: its den is ${paces(player.x, player.z, ...q.at)} paces ${direction(player.x, player.z, ...q.at)}.`;
    return `Bring ${q.n} ${itemOf(q.item).name} to the ${q.giverJob} in ${q.villageName}.`;
  }
}

/** A shopkeeper is known by their village and house. */
export const giverKey = c => `${c.village.key}:${c.home.door.join(',')}`;
