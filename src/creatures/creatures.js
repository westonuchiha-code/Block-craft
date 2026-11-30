// The creatures near the player: spawning them by biome, moving them (with gravity and the world's blocks, stepping up single
// blocks, keeping off cliffs and out of deep water), their behaviour, being hit, and what they drop.
//
// Land animals spawn by day on grass or snow 24-64 blocks from the player, in groups, up to each kind's limit, and are let go
// beyond 96 blocks. Fish swim in schools in water 8-28 blocks away, coloured as one of the fish caught there.
// Hostile night creatures spawn in the dark (on the surface at night, and in caves at any hour) 16-40 blocks away, at most
// MAX_HOSTILE at once; on the surface they leave once the sun is up. They are tougher further from where the world began.
// (They are not saved: wildlife comes and goes as the player travels.)
import * as THREE from 'three';
import { KINDS, VILLAGER_CLOTHES } from './kinds.js';
import { buildModel } from './models.js';
import { BLOCK, IS_SOLID } from '../world/blocks.js';
import { BIOMES } from '../world/biomes.js';
import { SEA_LEVEL } from '../world/constants.js';
import { pickFish } from '../items/fish.js';

const GRAVITY = 28, STEP_JUMP = 7.6, HOP = 5.2;
const SPAWN_EVERY = 1.5;                      // seconds between spawn attempts
const LAND_SPAWN = [24, 64], LAND_KEEP = 96;
const FISH_SPAWN = [8, 28], FISH_KEEP = 44;
const HURT_FLASH = 0.35;
const HOSTILE_SPAWN = [16, 40], HOSTILE_KEEP = 64, MAX_HOSTILE = 8;
const VILLAGE_NEAR = 96, VILLAGE_KEEP = 128;               // villagers come out when the player is this near a village, and go past this
const NIGHT_KINDS = [['spider', 1.4], ['skeleton', 1.2], ['zombie', 1.2], ['bat', 1.1]];   // and how often each comes (the first version's weights)

/** How dangerous a place is, 0-5: one level for every 450 blocks from where the world began (the first version's rule). */
export const dangerLevel = (x, z) => Math.min(5, Math.floor(Math.hypot(x, z) / 450));

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));

export class Creatures {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.schools = [];
    this.spawnTimer = 0;
    this.villagesOut = new Set();          // villages whose people are out (by plaza "x,z")
  }

  clear() { for (const c of this.list) this.scene.remove(c.model.group); this.list = []; this.schools = []; this.villagesOut.clear(); }

  count(kind) { return this.list.reduce((n, c) => n + (c.kind === kind ? 1 : 0), 0); }

  // ---- spawning ----

  add(kind, x, y, z, extra = {}) {
    const k = KINDS[kind];
    const colours = extra.colours ?? null;
    const model = buildModel(k, kind, colours);
    const level = k.aggro ? dangerLevel(x, z) : 0;
    const c = { kind, k, x, y, z, vx: 0, vy: 0, vz: 0, yaw: Math.random() * Math.PI * 2, level, state: 'idle', home: [x, y, z], dayTime: 0,
      health: Math.round(k.health * (1 + 0.35 * level)), bite: Math.round((k.bite ?? 0) * (1 + 0.25 * level) * 2) / 2,
      timer: rand(1, 4), target: null, model, hurt: 0, angry: 0, cooldown: 0, onGround: false, walk: 0, inWater: false, ...extra };
    this.scene.add(model.group);
    this.list.push(c);
    return c;
  }

  remove(c) { this.scene.remove(c.model.group); this.list.splice(this.list.indexOf(c), 1); }

  trySpawn(world, player, daylight) {
    const g = world.generator;
    // land animals, by day
    if (daylight > 0.5) {
      const landKinds = Object.keys(KINDS).filter(k => KINDS[k].biomes && !KINDS[k].night);
      const kind = landKinds[randInt(0, landKinds.length - 1)];
      const k = KINDS[kind];
      if (this.count(kind) < k.max) {
        const a = Math.random() * Math.PI * 2, d = rand(...LAND_SPAWN);
        const x = Math.floor(player.x + Math.cos(a) * d), z = Math.floor(player.z + Math.sin(a) * d);
        const biome = BIOMES[g.biomeAt(x, z)].key;
        if (k.biomes.includes(biome) && world.isAreaLoaded(x, z, 0)) {
          const n = randInt(...k.group);
          for (let i = 0; i < n; i++) {
            const sx = x + randInt(-3, 3), sz = z + randInt(-3, 3), y = groundAt(world, sx, sz);
            if (y === null) continue;
            const top = world.getBlock(sx, y - 1, sz);
            if (top !== BLOCK.grass && top !== BLOCK.snow) continue;
            this.add(kind, sx + 0.5, y, sz + 0.5, kind === 'rabbit' && biome === 'frost' ? { colours: { body: k.snowy, head: k.snowy, earL: k.snowy, earR: k.snowy } } : {});
          }
        }
      }
    }
    this.trySpawnHostile(world, player, daylight);
    this.trySpawnVillagers(world, player);
    // fish, in schools
    if (this.count('fish') < KINDS.fish.max) {
      const a = Math.random() * Math.PI * 2, d = rand(...FISH_SPAWN);
      const x = Math.floor(player.x + Math.cos(a) * d), z = Math.floor(player.z + Math.sin(a) * d);
      if (world.isAreaLoaded(x, z, 0) && world.getBlock(x, SEA_LEVEL, z) === BLOCK.water && world.getBlock(x, SEA_LEVEL - 2, z) === BLOCK.water) {
        let depth = 0;
        while (depth < 8 && world.getBlock(x, SEA_LEVEL - depth, z) === BLOCK.water) depth++;
        const fish = pickFish(BIOMES[g.biomeAt(x, z)].key, depth >= 6 ? 'deep' : 'shallow', Math.random());
        const school = { x: x + 0.5, y: SEA_LEVEL - rand(1, depth - 1), z: z + 0.5, goal: null, timer: 0 };
        this.schools.push(school);
        for (let i = 0, n = randInt(...KINDS.fish.group); i < n; i++) {
          this.add('fish', school.x + rand(-1, 1), school.y + rand(-0.5, 0.5), school.z + rand(-1, 1),
            { colours: fish.colours, school, offset: [rand(-1.2, 1.2), rand(-0.5, 0.5), rand(-1.2, 1.2)], species: fish.key });
        }
      }
    }
  }

  /** Night creatures, in the dark: on the surface at night, or in a cave (any hour). */
  trySpawnHostile(world, player, daylight) {
    if (this.list.filter(c => c.k.night).length >= MAX_HOSTILE) return;
    let total = 0; for (const [, w] of NIGHT_KINDS) total += w;
    let r = Math.random() * total, kind = NIGHT_KINDS[0][0];
    for (const [k, w] of NIGHT_KINDS) { if ((r -= w) < 0) { kind = k; break; } }
    const k = KINDS[kind];
    if (this.count(kind) >= k.max) return;
    const a = Math.random() * Math.PI * 2, d = rand(...HOSTILE_SPAWN);
    const x = Math.floor(player.x + Math.cos(a) * d), z = Math.floor(player.z + Math.sin(a) * d);
    if (!world.isAreaLoaded(x, z, 0)) return;
    const dark = (sx, sy, sz) => {
      const b = world.lighting.get(sx, sy, sz);
      return (b & 15) <= 6 && (b >> 4) * Math.max(daylight, 0.2) <= 6;          // little block light, and the sky (as lit now) dim
    };
    // a spot: a cave floor below the player's level, or (at night) the surface
    let spot = null;
    if (Math.random() < 0.5 || daylight > 0.3) {
      for (let y = Math.floor(player.y) - 24; y < Math.floor(player.y) + 8 && !spot; y++) {
        if (y < 3) continue;
        if (IS_SOLID[world.getBlock(x, y - 1, z)] && world.getBlock(x, y, z) === BLOCK.air && world.getBlock(x, y + 1, z) === BLOCK.air
            && (world.lighting.get(x, y, z) >> 4) < 12 && dark(x, y, z)) spot = [x, y, z];
      }
    } else {
      const y = groundAt(world, x, z);
      if (y !== null && dark(x, y, z)) spot = [x, y, z];
    }
    if (!spot) return;
    for (let i = 0, n = randInt(...k.group); i < n; i++) {
      const c = this.add(kind, spot[0] + 0.5 + rand(-1, 1), spot[1] + (k.behaviour === 'flyer' ? 1.5 : 0), spot[2] + 0.5 + rand(-1, 1));
      if (k.behaviour !== 'flyer' && this.overlapsSolid(c, world)) this.remove(c);
    }
  }

  /** The people of each village near the player: one for each house, coming out on the step outside their door. */
  trySpawnVillagers(world, player) {
    for (const v of world.generator.villages.villagesNear(player.x, player.z, VILLAGE_NEAR)) {
      const id = `${v.cx},${v.cz}`;
      if (this.villagesOut.has(id) || Math.hypot(v.cx - player.x, v.cz - player.z) > VILLAGE_NEAR || !world.isAreaLoaded(v.cx, v.cz, 2)) continue;
      this.villagesOut.add(id);
      for (const h of v.houses) {
        const [x, z] = h.outside;
        const c = this.add('villager', x + 0.5, h.y + 1, z + 0.5, { colours: VILLAGER_CLOTHES[h.job], job: h.job, home: h, village: v });
        c.state = 'idle'; c.timer = rand(0.5, 3);
        if (h.job === 'guard') c.health = c.k.guard.health;
      }
    }
  }

  overlapsSolid(c, world) {
    const [w, h] = c.k.size, half = w / 2;
    for (let bx = Math.floor(c.x - half); bx <= Math.floor(c.x + half); bx++) for (let by = Math.floor(c.y); by <= Math.floor(c.y + h); by++)
      for (let bz = Math.floor(c.z - half); bz <= Math.floor(c.z + half); bz++) if (IS_SOLID[world.getBlock(bx, by, bz)]) return true;
    return false;
  }

  // ---- each frame ----

  /**
   * @param {{ x, y, z, sprinting: boolean }} player
   * @param {(x, y, z) => number} brightness  how lit a spot is, 0..1
   * @returns {{ bite: number, from: object }[]}  attacks on the player this frame
   */
  update(dt, world, player, daylight, brightness) {
    const events = [];
    if ((this.spawnTimer -= dt) <= 0) { this.spawnTimer = SPAWN_EVERY; this.trySpawn(world, player, daylight); }
    for (const s of this.schools) this.moveSchool(s, dt, world, player);
    this.schools = this.schools.filter(s => this.list.some(c => c.school === s));
    for (const c of this.list.slice()) {
      const far = Math.hypot(c.x - player.x, c.z - player.z);
      const keep = c.kind === 'fish' ? FISH_KEEP : c.k.night ? HOSTILE_KEEP : c.village ? VILLAGE_KEEP : LAND_KEEP;
      if (far > keep || !world.isAreaLoaded(c.x, c.z, 0)) {
        this.remove(c);
        if (c.village && !this.list.some(o => o.village === c.village)) this.villagesOut.delete(`${c.village.cx},${c.village.cz}`);
        continue;
      }
      // night creatures under the open sky leave once the sun is up (out of sight, or after a while anyway)
      if (c.k.night && !c.questId && daylight > 0.5 && (world.lighting.get(Math.floor(c.x), Math.floor(c.y + 0.5), Math.floor(c.z)) >> 4) >= 12) {
        c.dayTime += dt;
        if ((c.dayTime > 15 && far > 18) || c.dayTime > 40) { this.remove(c); continue; }
      }
      if (c.k.behaviour === 'swimmer') this.swim(c, dt, world, player);
      else if (c.k.behaviour === 'flyer') this.fly(c, dt, world, player, events);
      else if (c.k.behaviour === 'villager') this.live(c, dt, world, player, daylight, events);
      else this.think(c, dt, world, player, events);
      this.draw(c, dt, brightness(c.x, c.y + c.k.size[1] / 2, c.z));
    }
    return events;
  }

  /** Grazers and defenders: choose what to do, then walk. */
  think(c, dt, world, player, events) {
    const k = c.k, dx = player.x - c.x, dz = player.z - c.z, dist = Math.hypot(dx, dz);
    c.timer -= dt; c.cooldown = Math.max(0, c.cooldown - dt); c.angry = Math.max(0, c.angry - dt);
    let speed = 0, dir = null;
    // a hostile creature notices a player who comes close (a flying player, the testing aid, is left alone)
    if (k.aggro && !player.flying && !player.dead && c.angry <= 0 && Math.hypot(dist, player.y - c.y) < k.aggro) c.angry = k.memory;
    if (k.aggro && (player.flying || player.dead)) c.angry = 0;
    if (k.aggro && c.angry > 0 && dist > k.aggro * 2) c.angry -= dt * 3;   // it loses interest faster once the player is far
    if (c.angry > 0) {                                                      // hunting (hostile) or charging (a hurt defender)
      dir = [dx / (dist || 1), dz / (dist || 1)]; speed = k.run;
      if (dist < k.reach && Math.abs(player.y - c.y) < 1.8 && c.cooldown <= 0) { events.push({ bite: c.bite || k.bite, from: c }); c.cooldown = k.cooldown; }
      if (dist < k.reach * 0.8 && Math.abs(player.y - c.y) < 1.5) speed = 0;   // close enough (and level): stop and bite
    } else {
      if (k.shy && c.state !== 'flee' && (dist < 3.5 || (player.sprinting && dist < 9))) this.startFleeing(c, player);
      if (c.state === 'flee') {
        dir = [-dx / (dist || 1), -dz / (dist || 1)]; speed = k.run;
        if (c.timer <= 0) { c.state = 'idle'; c.timer = rand(1, 3); }
      } else if (c.state === 'walk' && c.target) {
        const tx = c.target[0] - c.x, tz = c.target[1] - c.z, td = Math.hypot(tx, tz);
        if (td < 0.6 || c.timer <= 0) { c.state = Math.random() < 0.5 ? 'graze' : 'idle'; c.timer = rand(2, 6); }
        else { dir = [tx / td, tz / td]; speed = k.speed; }
      } else if (c.timer <= 0) {                                            // pick somewhere new to wander to
        const a = Math.random() * Math.PI * 2, d = rand(3, 9);
        c.target = [c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]; c.state = 'walk'; c.timer = rand(4, 8);
      }
    }
    this.walk(c, dt, world, dir, speed);
  }

  startFleeing(c, player) { c.state = 'flee'; c.timer = rand(4, 6); }

  /** Move on land: turn towards dir, keep off cliffs and deep water, step up single blocks, fall. */
  walk(c, dt, world, dir, speed) {
    const k = c.k;
    if (dir && speed > 0) {
      // look ahead: would the next step drop more than 3 blocks, or into water? then stop and choose again
      const ax = Math.floor(c.x + dir[0] * 0.9), az = Math.floor(c.z + dir[1] * 0.9), feet = Math.floor(c.y);
      let drop = 0;
      while (drop < 4 && !world.isSolid(ax, feet - 1 - drop, az) && world.getBlock(ax, feet - 1 - drop, az) !== BLOCK.water) drop++;
      const maxDrop = c.angry > 0 ? 6 : 3;                                // hunting, it will jump down further
      if (drop > maxDrop || world.getBlock(ax, feet - 1 - drop, az) === BLOCK.water || world.getBlock(ax, feet, az) === BLOCK.water) {
        speed = 0; if (c.state === 'walk') { c.state = 'idle'; c.timer = rand(0.5, 2); } else if (c.state === 'flee') { dir = [-dir[1], dir[0]]; speed = k.run * 0.7; }
      }
      if (speed > 0) c.yaw = turnTowards(c.yaw, Math.atan2(-dir[0], -dir[1]), dt * 8);
    }
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    c.vx = fx * speed + c.vx * 0.0; c.vz = fz * speed;
    if (c.knock) {                                                          // a knock back from a hit: fades in about a fifth of a second
      c.vx += c.knock[0]; c.vz += c.knock[1];
      const fade = Math.exp(-dt * 8);
      c.knock = c.knock[0] ** 2 + c.knock[1] ** 2 > 0.05 ? [c.knock[0] * fade, c.knock[1] * fade] : null;
    }
    c.inWater = world.getBlock(Math.floor(c.x), Math.floor(c.y + 0.3), Math.floor(c.z)) === BLOCK.water;
    if (c.inWater) c.vy = Math.min(c.vy + 20 * dt, 2);                      // float up and paddle
    else if (c.climbing && speed > 0) c.vy = 3.5;                           // up the wall (no falling while it climbs)
    else c.vy -= GRAVITY * dt;
    if (k.hops && c.onGround && speed > 0) c.vy = HOP;
    const blocked = this.move(c, world, c.vx * dt, c.vy * dt, c.vz * dt);
    if (blocked && c.onGround && speed > 0) { c.vy = STEP_JUMP; if (k.climbs) c.climbing = true; }   // a block in the way: hop up onto it
    c.climbing = blocked && k.climbs && speed > 0 && !c.onGround || (blocked && k.climbs && speed > 0 && c.climbing);   // spiders climb walls
    c.walk += Math.hypot(c.vx, c.vz) * dt;
  }

  /**
   * Move by (mx, my, mz) one axis at a time against the world's solid blocks, in steps of at most 0.4 blocks (so a fast fall
   * still lands on top of the ground, not inside it). Returns true if blocked sideways.
   */
  move(c, world, mx, my, mz) {
    const [w, h] = c.k.size, half = w / 2;
    const hits = (x, y, z) => {
      for (let bx = Math.floor(x - half); bx <= Math.floor(x + half - 1e-6); bx++)
        for (let by = Math.floor(y); by <= Math.floor(y + h - 1e-6); by++)
          for (let bz = Math.floor(z - half); bz <= Math.floor(z + half - 1e-6); bz++) if (IS_SOLID[world.getBlock(bx, by, bz)]) return true;
      return false;
    };
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my), Math.abs(mz)) / 0.4));
    let blocked = false;
    c.onGround = false;
    for (let i = 0; i < steps; i++) {
      const sx = mx / steps, sy = my / steps, sz = mz / steps;
      if (sx && !hits(c.x + sx, c.y, c.z)) c.x += sx; else if (sx) { blocked = true; c.vx = 0; mx = 0; }
      if (sz && !hits(c.x, c.y, c.z + sz)) c.z += sz; else if (sz) { blocked = true; c.vz = 0; mz = 0; }
      if (!sy) continue;
      if (!hits(c.x, c.y + sy, c.z)) c.y += sy;
      else { if (sy < 0) { c.onGround = true; c.y = Math.floor(c.y + sy) + 1; } c.vy = 0; my = 0; }
    }
    return blocked;
  }

  /** A school's centre wanders through the water; scatters from a player who comes close. */
  moveSchool(s, dt, world, player) {
    s.timer -= dt;
    const near = Math.hypot(player.x - s.x, player.y - s.y, player.z - s.z) < 3.5;
    if (!s.goal || s.timer <= 0 || near) {
      for (let tries = 0; tries < 8; tries++) {
        const g = near ? [s.x + (s.x - player.x) * 2, s.y, s.z + (s.z - player.z) * 2] : [s.x + rand(-6, 6), s.y + rand(-1.5, 1.5), s.z + rand(-6, 6)];
        if (world.getBlock(Math.floor(g[0]), Math.floor(g[1]), Math.floor(g[2])) === BLOCK.water &&
            world.getBlock(Math.floor(g[0]), Math.floor(g[1]) + 1, Math.floor(g[2])) === BLOCK.water) { s.goal = g; break; }
      }
      s.timer = rand(3, 7); s.fast = near;
    }
    if (!s.goal) return;
    const dx = s.goal[0] - s.x, dy = s.goal[1] - s.y, dz = s.goal[2] - s.z, d = Math.hypot(dx, dy, dz);
    const v = (s.fast ? KINDS.fish.run : KINDS.fish.speed) * dt;
    if (d > v) { s.x += dx / d * v; s.y += dy / d * v; s.z += dz / d * v; } else s.goal = null;
  }

  /**
   * A villager's day: wander about the village (round the plaza and their own house), stopping to stand now and then; turn to
   * face a player who stands close; at night, walk to the step outside their door and then inside.
   */
  live(c, dt, world, player, daylight, events) {
    const h = c.home, v = c.village, k = c.k;
    c.timer -= dt; c.cooldown = Math.max(0, c.cooldown - dt); c.angry = Math.max(0, c.angry - dt);
    const pd = Math.hypot(player.x - c.x, player.z - c.z), toward = [(player.x - c.x) / (pd || 1), (player.z - c.z) / (pd || 1)];
    let dir = null, speed = 0;
    const wanted = !player.dead && !player.flying && player.wantedIn?.has(v.key);
    if (c.job === 'guard' && c.angry > 0 && !player.dead) {               // a guard fighting the player (resisted, or was struck)
      dir = toward; speed = k.guard.run;
      if (pd < k.guard.reach && Math.abs(player.y - c.y) < 1.8 && c.cooldown <= 0) { events.push({ bite: k.guard.bite, from: c }); c.cooldown = k.guard.cooldown; }
      if (pd < k.guard.reach * 0.8) speed = 0;
    } else if (c.job === 'guard' && wanted && pd < 16) {                  // a guard who spots a wanted player comes to arrest them
      if (pd > 2.5) { dir = toward; speed = k.guard.run; }
      else { c.yaw = turnTowards(c.yaw, Math.atan2(-toward[0], -toward[1]), dt * 6); events.push({ arrest: c }); }
    } else if (c.state === 'flee') {                                      // struck: runs off
      dir = [-toward[0], -toward[1]]; speed = k.run;
      if (c.timer <= 0) { c.state = 'idle'; c.timer = rand(2, 4); }
    } else if (daylight < 0.3) {                                                   // night: home
      const atStep = Math.hypot(h.outside[0] + 0.5 - c.x, h.outside[1] + 0.5 - c.z) < 1.2;
      const goal = c.indoors || atStep ? [h.inside[0] + 0.5, h.inside[2] + 0.5] : [h.outside[0] + 0.5, h.outside[1] + 0.5];
      if (atStep) c.indoors = true;
      const gx = goal[0] - c.x, gz = goal[1] - c.z, gd = Math.hypot(gx, gz);
      if (gd > 0.5) { dir = [gx / gd, gz / gd]; speed = k.speed; }
    } else {
      c.indoors = false;
      if (pd < 3 && c.state !== 'walk') {                                    // someone to talk to: face them
        c.yaw = turnTowards(c.yaw, Math.atan2(-(player.x - c.x), -(player.z - c.z)), dt * 5);
      } else if (c.state === 'walk' && c.target) {
        const tx = c.target[0] - c.x, tz = c.target[1] - c.z, td = Math.hypot(tx, tz);
        if (td < 0.7 || c.timer <= 0) { c.state = 'idle'; c.timer = rand(2, 7); }
        else { dir = [tx / td, tz / td]; speed = k.speed; }
      } else if (c.timer <= 0) {
        const nearHome = Math.random() < 0.5, ax = nearHome ? h.outside[0] : v.cx, az = nearHome ? h.outside[1] : v.cz;
        c.target = [ax + rand(-6, 6) + 0.5, az + rand(-6, 6) + 0.5]; c.state = 'walk'; c.timer = rand(5, 10);
      }
    }
    this.walk(c, dt, world, dir, speed);
  }

  /** A flyer (bat): flits about near where it came from; hunting, it darts at the player's head. */
  fly(c, dt, world, player, events) {
    const k = c.k, hx = player.x - c.x, hy = player.y + 1.4 - c.y, hz = player.z - c.z, dist = Math.hypot(hx, hy, hz);
    c.cooldown = Math.max(0, c.cooldown - dt); c.angry = Math.max(0, c.angry - dt); c.timer -= dt;
    if (!player.flying && !player.dead && c.angry <= 0 && dist < k.aggro) c.angry = k.memory;
    if (player.flying || player.dead) c.angry = 0;
    let goal;
    if (c.angry > 0) {
      goal = [player.x, player.y + 1.4, player.z];
      if (dist < k.reach && c.cooldown <= 0) { events.push({ bite: c.bite, from: c }); c.cooldown = k.cooldown; c.timer = 0.6; }
      if (c.timer > 0) goal = [c.x - hx, c.y + 1, c.z - hz];               // after a bite it pulls away for a moment
    } else {
      if (!c.target || c.timer <= 0 || Math.hypot(c.target[0] - c.x, c.target[1] - c.y, c.target[2] - c.z) < 0.8) {
        c.target = [c.home[0] + rand(-7, 7), c.home[1] + rand(-1, 4), c.home[2] + rand(-7, 7)]; c.timer = rand(1.5, 4);
      }
      goal = c.target;
    }
    const dx = goal[0] - c.x, dy = goal[1] - c.y, dz = goal[2] - c.z, d = Math.hypot(dx, dy, dz) || 1;
    const speed = c.angry > 0 ? k.run : k.speed, wobble = Math.sin(c.walk * 0.7) * 0.6;
    const ease = 1 - Math.exp(-dt * 5);
    c.vx += ((dx / d) * speed - c.vx) * ease; c.vy += ((dy / d + wobble) * speed - c.vy) * ease; c.vz += ((dz / d) * speed - c.vz) * ease;
    const free = (x, y, z) => { const id = world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); return !IS_SOLID[id] && id !== BLOCK.water; };
    if (free(c.x + c.vx * dt, c.y, c.z)) c.x += c.vx * dt; else c.vx *= -0.5;
    if (free(c.x, c.y, c.z + c.vz * dt)) c.z += c.vz * dt; else c.vz *= -0.5;
    if (free(c.x, c.y + c.vy * dt, c.z) && free(c.x, c.y + c.vy * dt + 0.5, c.z)) c.y += c.vy * dt; else c.vy *= -0.5;
    if (Math.hypot(c.vx, c.vz) > 0.2) c.yaw = turnTowards(c.yaw, Math.atan2(-c.vx, -c.vz), dt * 8);
    c.walk += dt * 18;
  }

  /** A fish follows its school's centre at its own offset, turning to face where it swims; it is gone if out of water. */
  swim(c, dt, world, player) {
    const s = c.school;
    const tx = s.x + c.offset[0], ty = s.y + c.offset[1], tz = s.z + c.offset[2];
    const dx = tx - c.x, dy = ty - c.y, dz = tz - c.z, d = Math.hypot(dx, dy, dz);
    const step = Math.min(d, (s.fast ? KINDS.fish.run * 1.2 : KINDS.fish.speed * 1.4) * dt);
    if (d > 0.05) {
      const nx = c.x + dx / d * step, ny = c.y + dy / d * step, nz = c.z + dz / d * step;
      if (world.getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz)) === BLOCK.water) { c.x = nx; c.y = ny; c.z = nz; }
      if (Math.hypot(dx, dz) > 0.05) c.yaw = turnTowards(c.yaw, Math.atan2(-dx, -dz), dt * 6);
    }
    c.walk += dt * (s.fast ? 14 : 6);
    if (world.getBlock(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z)) !== BLOCK.water) this.remove(c);
  }

  /** Place and animate the model, lit for where it stands (red while hurt). */
  draw(c, dt, light) {
    const m = c.model, swing = Math.sin(c.walk * 3.2) * Math.min(1, Math.hypot(c.vx, c.vz) / Math.max(0.1, c.k.speed)) * 0.7;
    m.group.position.set(c.x, c.y, c.z);
    m.group.rotation.y = c.yaw;
    const p = m.part;
    if (p.legFL) { p.legFL.rotation.x = swing; p.legBR.rotation.x = swing; p.legFR.rotation.x = -swing; p.legBL.rotation.x = -swing; }
    if (p.legL) { p.legL.rotation.x = swing; p.legR.rotation.x = -swing; }                            // two legs: walking
    if (p.armL) {                                                                                       // arms swing the other way (a zombie holds them out)
      const out = c.k.armsForward ? -1.45 : 0;
      p.armL.rotation.x = out - (c.k.armsForward ? 0.1 : 1) * swing; p.armR.rotation.x = out + (c.k.armsForward ? 0.1 : 1) * swing;
    }
    if (p.legL0) for (let i = 0; i < 4; i++) {                                                          // eight legs scuttling
      const s2 = Math.sin(c.walk * 5 + i * 1.6) * 0.35 * Math.min(1, Math.hypot(c.vx, c.vz));
      p[`legL${i}`].rotation.y = s2; p[`legR${i}`].rotation.y = -s2;
      p[`legL${i}`].rotation.z = -0.35; p[`legR${i}`].rotation.z = 0.35;
    }
    if (p.wingL) { const f = Math.sin(c.walk) * 0.8; p.wingL.rotation.z = f; p.wingR.rotation.z = -f; }
    if (p.head && c.kind !== 'fish') p.head.rotation.x = c.state === 'graze' && !c.angry ? -0.7 + Math.sin(performance.now() / 300) * 0.1 : 0;
    if (c.kind === 'fish') p.tail.rotation.y = Math.sin(c.walk) * 0.5;
    c.hurt = Math.max(0, c.hurt - dt);
    const k = Math.max(0.08, light);
    if (c.hurt > 0) m.material.color.setRGB(Math.min(1, k * 1.6), k * 0.45, k * 0.45); else m.material.color.setRGB(k, k, k);
  }

  /** A living villager of this village close enough to see what happens at a spot (10 blocks), other than `besides`. */
  witness(village, x, y, z, besides = null) {
    return this.list.find(c => c.village === village && c !== besides && Math.abs(c.y - y) < 5 && Math.hypot(c.x - x, c.z - z) < 10) ?? null;
  }

  // ---- being hit ----

  /** The creature a ray from origin along dir (unit) meets first within maxDistance: { creature, distance } or null.
  *  (includeAll is kept for talking: every creature that can be hit can be talked to.) */
  hitTest(origin, dir, maxDistance, includeAll = false) {
    let best = null;
    for (const c of this.list) {
      if (c.k.health === Infinity) continue;
      const [w, h] = c.k.size, half = w / 2 + 0.1;
      const t = rayBox(origin, dir, [c.x - half, c.y, c.z - half], [c.x + half, c.y + h + 0.1, c.z + half]);
      if (t !== null && t <= maxDistance && (!best || t < best.distance)) best = { creature: c, distance: t };
    }
    return best;
  }

  /**
   * Hit a creature for `damage`, from a spot (for knockback). It reacts (flees, or charges if a defender).
   * @returns {[string, number][]|null} its drops [item key, count] if this killed it
   */
  hit(c, damage, fromX, fromZ) {
    c.health -= damage;
    c.hurt = HURT_FLASH;
    const dx = c.x - fromX, dz = c.z - fromZ, d = Math.hypot(dx, dz) || 1;
    c.knock = [dx / d * 4.5, dz / d * 4.5];
    c.vy = 4;
    if (c.health <= 0) {
      this.remove(c);
      return c.k.drops.map(([key, lo, hi]) => [key, randInt(lo, hi)]).filter(([, n]) => n > 0);
    }
    if (c.k.behaviour === 'defender') c.angry = 10;
    else if (c.k.aggro) c.angry = c.k.memory;                               // hostile: now it is after you
    else if (c.job === 'guard') c.angry = 30;                               // strike a guard and he fights back
    else this.startFleeing(c);
    return null;
  }
}

/** The height a creature would stand at in this column (one above the highest solid block near the surface), or null. */
export function groundAt(world, x, z) {
  for (let y = 150; y > 2; y--) {
    const id = world.getBlock(x, y, z);
    if (id === BLOCK.water) return null;
    if (IS_SOLID[id]) return world.getBlock(x, y + 1, z) === BLOCK.air && world.getBlock(x, y + 2, z) === BLOCK.air ? y + 1 : null;
  }
  return null;
}

function turnTowards(a, b, rate) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + Math.max(-rate, Math.min(rate, d));
}

/** Where a ray meets a box (slab method), or null. */
function rayBox(o, d, lo, hi) {
  let t0 = 0, t1 = Infinity;
  for (const a of [0, 1, 2]) {
    const oa = [o.x, o.y, o.z][a], da = [d.x, d.y, d.z][a];
    if (Math.abs(da) < 1e-9) { if (oa < lo[a] || oa > hi[a]) return null; continue; }
    let ta = (lo[a] - oa) / da, tb = (hi[a] - oa) / da;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  return t0;
}
