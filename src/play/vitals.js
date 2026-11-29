// Health, hunger and breath, with Minecraft's rules (as the first version had them):
//   health 20 (ten hearts), food 20 (ten drumsticks), saturation (hidden: it is used up before food), exhaustion.
//   Exhaustion: sprinting 0.1 per block, jumping 0.05 (0.2 while sprinting), breaking a block 0.005, healing 6. Every 4 exhaustion
//   costs 1 saturation, or 1 food once saturation is gone.
//   With 18 or more food you heal 1 point every 4 seconds; at 0 food you lose 1 every 4 seconds, but starving stops at 1 point.
//   Falling more than 3 blocks hurts 1 point for each block beyond 3; landing in water hurts nothing.
//   Breath: 10 seconds under water, then 2 points a second. It comes back quickly above the surface.
//   While flying (the testing aid) nothing makes you hungry and falls do not count.
export const MAX_HEALTH = 20, MAX_FOOD = 20, AIR_SECONDS = 10;

export class Vitals {
  constructor(saved = null) {
    this.health = saved?.health ?? MAX_HEALTH;
    this.food = saved?.food ?? MAX_FOOD;
    this.saturation = saved?.saturation ?? 5;
    this.exhaustion = saved?.exhaustion ?? 0;
    this.air = AIR_SECONDS;
    this.regenTimer = 0;
    this.drownTimer = 0;
    this.fallTop = null;              // the highest point since last standing (null: not falling)
    this.safe = 2;                    // seconds after arriving or respawning when falls do not count
    this.onHurt = null;               // (points) => void, for the red flash
  }

  get dead() { return this.health <= 0; }

  toJSON() { return { health: this.health, food: this.food, saturation: this.saturation, exhaustion: this.exhaustion }; }

  hurt(points) {
    if (this.dead || points <= 0) return;
    this.health = Math.max(0, this.health - points);
    this.onHurt?.(points);
  }

  /** Eat something worth `value` food. */
  eat(value) {
    this.food = Math.min(MAX_FOOD, this.food + value);
    this.saturation = Math.min(this.food, this.saturation + value * 0.6);
  }

  exhaust(amount) { this.exhaustion += amount; }

  /**
   * Once a frame while playing.
   * @param {{ y: number, onGround: boolean, inWater: boolean, headUnder: boolean, flying: boolean, sprinting: boolean,
   *           moved: number, jumps: number }} p  what the player did this frame (moved: blocks walked, jumps: jumps taken)
   */
  tick(dt, p) {
    if (this.dead) return;
    const moved = p.moved ?? 0, jumps = p.jumps ?? 0;
    // falling: from the highest point since leaving the ground (counted from where the player last stood)
    if (this.safe > 0 || p.flying || p.inWater) { this.safe = Math.max(0, this.safe - dt); this.fallTop = p.onGround ? null : p.y; }
    else if (p.onGround) { if (this.fallTop !== null) { const drop = this.fallTop - p.y; if (drop > 3) this.hurt(Math.floor(drop - 3)); } this.fallTop = null; }
    else this.fallTop = Math.max(this.fallTop ?? this.lastY ?? p.y, p.y);
    this.lastY = p.y;
    // hunger
    if (!p.flying) {
      if (p.sprinting) this.exhaustion += moved * 0.1;
      this.exhaustion += jumps * (p.sprinting ? 0.2 : 0.05);
    }
    while (this.exhaustion >= 4) {
      this.exhaustion -= 4;
      if (this.saturation > 0) this.saturation = Math.max(0, this.saturation - 1); else if (this.food > 0) this.food--;
    }
    // breath
    if (p.headUnder && !p.flying) {
      this.air = Math.max(0, this.air - dt);
      if (this.air <= 0 && (this.drownTimer += dt) >= 1) { this.drownTimer = 0; this.hurt(2); }
    } else { this.air = Math.min(AIR_SECONDS, this.air + dt * 10); this.drownTimer = 0; }
    // healing and starving
    this.regenTimer += dt;
    if (this.food >= 18 && this.health < MAX_HEALTH) {
      if (this.regenTimer >= 4) { this.regenTimer = 0; this.health++; this.exhaustion += 6; }
    } else if (this.food <= 0) {
      if (this.regenTimer >= 4) { this.regenTimer = 0; if (this.health > 1) this.hurt(1); }
    } else this.regenTimer = 0;
  }

  /** Back to full, after dying. */
  reset() { const onHurt = this.onHurt; Object.assign(this, new Vitals()); this.onHurt = onHurt; }
}
