// Blockcraft: start-up and the main loop. This file only wires the parts together; each part lives in its own module:
//   world/    the world: blocks, terrain, generation, chunks          render/   drawing it (Three.js)
//   player/   the player's body and what it points at                 input/    keyboard, mouse and controller
//   ui/       screens, menus and the HUD                              settings.js  the player's settings
//   save/     saved worlds (what is kept, and where)         items/    items, the inventory, crafting, tools
//   creatures/  wildlife: kinds, models, behaviour            play/     survival and the things the player does beyond walking and building (health, hunger, death sacks, fishing)
import { World } from './world/world.js';
import { BLOCK, BLOCKS, IS_SOLID, LIGHT_OF, LIGHT_PASS } from './world/blocks.js';
import { DAY_LENGTH_SECONDS, WORLD_HEIGHT } from './world/constants.js';
import { Renderer } from './render/renderer.js';
import { Player } from './player/player.js';
import { raycast } from './player/raycast.js';
import { Input } from './input/input.js';
import { Screens } from './ui/screens.js';
import { Hud } from './ui/hud.js';
import { InventoryScreen } from './ui/inventory.js';
import { TradeScreen } from './ui/trade.js';
import { SHOPS, GREET, JOB_TITLE } from './play/trade.js';
import { Law, CRIME, jailDays } from './play/law.js';
import { Quests, BEAST_NAME, giverKey, direction, paces } from './play/quests.js';
import { FishGameView } from './ui/fishgame.js';
import { Fishing } from './play/fishing.js';
import { Vitals, AIR_SECONDS, MAX_FOOD } from './play/vitals.js';
import { Sacks } from './play/sacks.js';
import { Farming } from './play/farming.js';
import { Creatures, groundAt } from './creatures/creatures.js';
import { useFog } from './creatures/models.js';
import * as THREE from 'three';
import { Inventory } from './items/inventory.js';
import { itemOf } from './items/items.js';
import { heldTool, canHarvest, suits, breakSeconds, hitsNeeded, attackDamage } from './items/tools.js';
import { RECIPES, STATION_REACH } from './items/recipes.js';
const STATIONS = new Set(RECIPES.filter(r => r.station).map(r => BLOCK[r.station]));     // blocks some recipe needs nearby
import { loadSettings, saveSettings, settingChanged } from './settings.js';
import { listWorlds, loadChunks, saveWorld, deleteWorld } from './save/storage.js';
import { newWorldRecord, currentBlockKeys, packChunk, unpackChunks } from './save/saves.js';

const REACH = 5;                                // how far away a block can be touched
const PLACE_REPEAT = 0.22;                      // seconds between blocks placed while the button is held
const PHYSICS_STEP = 1 / 120;
const AUTOSAVE_SECONDS = 30;


/** "World 1", "World 2", ...: the first number not already taken. */
function nextWorldName(worlds) {
  const taken = new Set(worlds.map(w => w.name));
  let n = 1;
  while (taken.has(`World ${n}`)) n++;
  return `World ${n}`;
}

class Game {
  constructor() {
    this.settings = loadSettings();
    this.applyUiScale();
    this.canvas = document.getElementById('view');
    this.renderer = new Renderer(this.canvas, this.settings);
    this.input = new Input(this.canvas, this.settings);
    this.screens = new Screens(document.getElementById('screens'), this.input);
    this.hud = new Hud(document.getElementById('hud'), this.renderer.textures.tiles);
    this.fishing = new Fishing(this.renderer.scene);
    this.sacks = new Sacks(this.renderer.scene);
    useFog(this.renderer.materials.uniforms);
    this.creatures = new Creatures(this.renderer.scene);
    this.attackCooldown = 0;
    this.vitals = new Vitals();
    this.eating = 0;                            // seconds the use button has been held on food
    this.fishGame = new FishGameView(document.getElementById('hud'), this.renderer.textures.tiles);
    this.state = 'title';
    this.world = null;
    this.record = null;                         // the world's save record (save/saves.js)
    this.player = null;
    this.sinceSave = 0;
    this.saving = Promise.resolve();
    this.time = 0.3;                            // time of day: 0.25 is noon, 0.75 midnight
    this.inventory = new Inventory();
    this.selected = 0;                          // the hotbar slot in hand
    this.breaking = null;                       // { x, y, z, progress } while a block is being broken
    this.placeTimer = 0;
    this.frames = { count: 0, since: performance.now(), fps: 0 };
    addEventListener('resize', () => this.renderer.resize());
    // save when the window is hidden or closed (best effort: the autosave every 30 seconds is the safety net)
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.world) this.saveNow(); });
    addEventListener('pagehide', () => { if (this.world) this.saveNow(); });
    this.showTitle();
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
  }

  applyUiScale() { document.documentElement.style.setProperty('--ui', String(this.settings.uiScale)); }

  // ---- screens ----

  showTitle() {
    this.state = 'title';
    this.input.setMode('menu');
    this.hud.show(false);
    document.body.classList.remove('playing');
    this.screens.closeAll();
    this.screens.push(this.screens.makeScreen({
      title: 'BLOCKCRAFT', subtitle: 'THE REBUILD  ·  FOUNDATION', big: true, solid: true, noBack: true,
      items: [
        { type: 'button', label: 'Play', onPress: () => this.openWorlds(), hint: 'Your worlds, or a new one.' },
        { type: 'button', label: 'Settings', onPress: () => this.openSettings() },
        { type: 'button', label: 'Quit', onPress: () => window.close(), hint: 'Closes the game (in the desktop app or a launcher window).' },
      ],
    }));
  }

  /** The list of saved worlds, with New World at the top. Choosing a world offers Play and Delete. */
  async openWorlds() {
    const worlds = await listWorlds().catch(() => []);
    const when = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    this.screens.push(this.screens.makeScreen({
      title: 'Worlds', solid: true, onBack: () => this.screens.pop(),
      items: [
        { type: 'button', label: 'New World', onPress: () => this.newWorld(undefined, nextWorldName(worlds)), hint: 'A new world with a random seed.' },
        ...worlds.map(w => ({ type: 'button', label: w.name, hint: `Last played ${when(w.lastPlayed)}  ·  seed ${w.seed}`, onPress: () => this.openWorld(w) })),
      ],
    }));
  }

  openWorld(w) {
    this.screens.push(this.screens.makeScreen({
      title: w.name, subtitle: `Seed ${w.seed}`, solid: true, onBack: () => this.screens.pop(),
      items: [
        { type: 'button', label: 'Play', onPress: () => this.loadWorld(w) },
        { type: 'button', label: 'Delete', onPress: () => this.confirmDelete(w) },
        { type: 'button', label: 'Back', onPress: () => this.screens.pop() },
      ],
    }));
  }

  confirmDelete(w) {
    this.screens.push(this.screens.makeScreen({
      title: `Delete ${w.name}?`, subtitle: 'It cannot be brought back.', solid: true, onBack: () => this.screens.pop(),
      items: [
        { type: 'button', label: 'No, keep it', onPress: () => this.screens.pop() },
        { type: 'button', label: 'Yes, delete it', onPress: async () => { await deleteWorld(w.id); this.showTitle(); this.openWorlds(); } },
      ],
    }));
  }

  openSettings() {
    this.screens.push(this.screens.settingsScreen(this.settings, key => {
      settingChanged(this.settings, key);
      saveSettings(this.settings);
      if (key === 'uiScale') this.applyUiScale();
      this.renderer.applySettings(this.settings);
    }, !this.world));
  }

  pause() {
    this.state = 'paused';
    this.saveNow();
    this.hud.show(false);
    this.input.setMode('menu');
    this.breaking = null; this.hud.setBreaking(null);
    document.body.classList.remove('playing');
    this.screens.push(this.screens.makeScreen({
      title: 'Paused', onBack: () => this.resume(),
      items: [
        { type: 'button', label: 'Resume', onPress: () => this.resume() },
        { type: 'button', label: 'Settings', onPress: () => this.openSettings() },
        { type: 'button', label: 'Save and Quit to Title', onPress: () => this.quitToTitle(), hint: 'The world is also saved every 30 seconds while you play.' },
      ],
    }));
  }

  /** The inventory screen over the world (the world keeps being drawn; time stands still while it is open). */
  openInventory() {
    this.state = 'inventory';
    this.hud.show(false);
    this.input.setMode('menu');
    this.breaking = null; this.hud.setBreaking(null);
    document.body.classList.remove('playing');
    this.screens.push(new InventoryScreen(this.screens, this.inventory, {
      tiles: this.renderer.textures.tiles, selected: this.selected, onClose: () => this.resume(), stations: this.stationsNear(),
      work: () => this.quests.list.map(q => ({
        title: q.kind === 'hunt' ? `Hunt the ${BEAST_NAME[q.beast]}  ·  ${q.villageName}` : `For the ${JOB_TITLE[q.giverJob].toLowerCase()} of ${q.villageName}`,
        goal: this.quests.goal(q, this.player),
        left: q.state === 'done' ? 'done' : q.due === this.day ? 'last day' : `${q.due - this.day} days left`,
      })),
    }));
  }

  resume() {
    this.screens.closeAll();
    this.hud.show(true);
    this.state = 'playing';
    this.input.setMode('game');
    document.body.classList.add('playing');
  }

  quitToTitle() {
    this.creatures.clear();
    this.fishing.stop();
    this.fishGame.show(null);
    this.saveNow();                              // takes what it needs at once, so the world can go straight away
    this.world?.dispose();
    this.world = null;
    this.record = null;
    this.renderer.setWorld(null);
    this.showTitle();
  }

  // ---- worlds ----

  /** Start a new world (saved from the start). */
  newWorld(seed = Math.floor(Math.random() * 2 ** 31), name = 'New World') {
    this.startWorld(newWorldRecord(seed, name), new Map());
    this.saveNow();
  }

  /** Load a saved world: its changes, then the world round where the player left off. */
  async loadWorld(record) {
    this.screens.closeAll();
    this.screens.push(this.screens.loadingScreen(`Loading ${record.name}…`));
    const chunks = await loadChunks(record.id);
    this.startWorld(record, unpackChunks(chunks, record.blockKeys));
  }

  startWorld(record, changes) {
    this.world?.dispose();
    this.record = record;
    this.world = new World(record.seed, changes, {
      onChunkLoaded: c => this.renderer.chunkLoaded(c),
      onChunkUnloaded: c => this.renderer.chunkUnloaded(c),
      onBlockChanged: (x, y, z) => this.renderer.blockChanged(x, y, z),
      onLightChanged: (cx, cz, sy) => this.renderer.lightChanged(cx, cz, sy),
      onFarTile: tile => this.renderer.farLand.tileArrived(tile),
    });
    this.renderer.setWorld(this.world);
    const saved = record.player, spawn = saved ?? this.world.findSpawn();
    this.player = new Player(spawn.x, spawn.y, spawn.z);
    if (saved) Object.assign(this.player, { yaw: saved.yaw, pitch: saved.pitch, flying: saved.flying });
    this.time = record.time ?? 0.3;
    this.inventory = Inventory.from(record.inventory);       // a new world starts with nothing, as in the first version
    this.inventory.onChange = () => this.hud.setHotbar(this.inventory, this.selected);
    this.selected = record.selected ?? 0;
    this.vitals = new Vitals(record.vitals);
    this.vitals.onHurt = () => this.hud.flashHurt();
    this.sacks.load(record.sacks);
    this.farming = new Farming(record.farming);
    this.law = new Law(record.bounty);
    this.quests = new Quests(record.quests);
    this.day = record.day ?? 1;                              // days since the world began (sleeping and the cells count)
    this.arrestCooldown = 0;
    this.creatures.clear();
    this.sinceSave = 0;
    this.screens.closeAll();
    this.loading = this.screens.loadingScreen('Building the world…');
    this.screens.push(this.loading);
    this.state = 'loading';
    this.hud.setHotbar(this.inventory, this.selected);
  }

  /**
   * Save the world: its record (where the player is, the time, the inventory) and every chunk changed since the last save.
   * Everything is gathered at once, so the world can be closed straight after; the writing finishes in the background.
   * @returns {Promise<void>}
   */
  saveNow() {
    if (!this.world || !this.record) return this.saving;
    const p = this.player, w = this.world;
    Object.assign(this.record, {
      lastPlayed: Date.now(), time: this.time, selected: this.selected, blockKeys: currentBlockKeys(),
      inventory: this.inventory.toJSON(),
      vitals: this.vitals.toJSON(),
      sacks: this.sacks.toJSON(),
      farming: this.farming.toJSON(),
      bounty: this.law.toJSON(),
      quests: this.quests.toJSON(), day: this.day,
      player: p ? { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, flying: p.flying } : null,
    });
    const chunks = [...w.unsaved].map(key => [key, packChunk(w.changes.get(key))]);
    w.unsaved.clear();
    this.sinceSave = 0;
    const record = structuredClone(this.record);
    this.saving = this.saving.then(() => saveWorld(record, chunks)).catch(e => {
      console.warn('save failed', e);
      for (const [key] of chunks) w.unsaved.add(key);            // try those chunks again next time
      this.hud.toast('Could not save the world', 4000);
    });
    return this.saving;
  }

  // ---- the loop ----

  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    this.input.update(dt);
    this.screens.update();

    if (this.world && this.player) {
      this.world.update(this.player.x, this.player.z, this.settings.renderDistance, this.state === 'loading' ? 40 : 4);   // more per frame behind the loading screen
      if (this.state === 'loading') this.updateLoading();
      if (this.state === 'playing') this.updatePlaying(dt);
      const p = this.player, bob = this.state === 'playing' && this.settings.viewBob && p.onGround ? Math.sin(p.walked * 2.2) * 0.035 : 0;
      const view = { x: p.x, y: p.eyeY + bob, z: p.z, yaw: p.yaw, pitch: p.pitch };
      if (this.state === 'loading') this.renderer.prepare(view);
      else {
        this.updateHand(dt);
        this.renderer.render(view, this.time, this.state === 'playing' ? this.target : null);
      }
    } else {
      this.renderer.gl.setClearColor(0x0b0d10);
      this.renderer.gl.clear();
    }
    this.countFrame(now);
  }

  /** The hand at the bottom right: what is held, swinging while breaking or when placing, lit like where the player stands. */
  updateHand(dt) {
    const hand = this.renderer.hand, key = this.inventory.hotbar[this.selected], p = this.player;
    hand.visible = this.state !== 'dead';
    hand.setItem(key && this.inventory.has(key) ? key : null);
    if (this.state === 'playing') {
      const s = this.input.state;
      if ((s.attack && this.target && !this.fishing.reeling) || s.usePressed) hand.startSwing();
    }
    const bob = this.settings.viewBob && p.onGround && this.state === 'playing' ? Math.sin(p.walked * 2.2) : 0;
    hand.update(dt, bob, this.renderer.lightAt(p.x, p.eyeY, p.z));
  }

  updateLoading() {
    // wait until the ground round the spawn point is there and drawn, then drop the player onto it
    const p = this.player, need = 3, pcx = Math.floor(p.x / 16), pcz = Math.floor(p.z / 16), total = (need * 2 + 1) ** 2;
    let have = 0;
    for (let dx = -need; dx <= need; dx++) for (let dz = -need; dz <= need; dz++) if (this.world.getChunk(pcx + dx, pcz + dz)) have++;
    this.loading.setProgress(have / total);
    if (have === total && this.renderer.isAreaMeshed(pcx, pcz, need - 1)) {
      while (this.world.isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) && p.y < WORLD_HEIGHT) p.y++;
      this.hud.show(true);
      this.resume();
      this.hud.toast(`${this.record.name}  ·  seed ${this.world.seed}`);
    }
  }

  updatePlaying(dt) {
    const s = this.input.state;
    if (s.pause) { this.pause(); return; }
    if (s.inventory) { this.openInventory(); return; }
    const before = this.time;
    this.time = (this.time + dt / DAY_LENGTH_SECONDS) % 1;
    if (this.time < before) this.newDay();
    this.sinceSave += dt;
    if (this.sinceSave >= AUTOSAVE_SECONDS) this.saveNow();
    // while a fish is on the line the player stands still (the controls work the catch)
    const move = this.fishing.reeling ? { ...this.input.emptyState(), use: s.use } : s;
    // physics in fixed steps of 1/120 s: the same movement at any frame rate (up to a quarter of a second per frame)
    this.player.look(move);
    this.physicsTime = Math.min(0.25, (this.physicsTime ?? 0) + dt);
    while (this.physicsTime >= PHYSICS_STEP) { this.player.step(PHYSICS_STEP, move, this.world); this.physicsTime -= PHYSICS_STEP; }
    if (s.fly) this.hud.toast(this.player.flying ? 'Flying' : 'Walking', 1200);
    if (this.updateSurvival(dt)) return;

    // hotbar
    if (s.hotbar || s.hotbarSlot >= 0) {
      const n = this.inventory.hotbar.length;
      this.selected = s.hotbarSlot >= 0 ? s.hotbarSlot : (this.selected + s.hotbar + n * 4) % n;
      this.hud.select(this.selected);
    }

    // what the player points at
    const p = this.player, d = p.lookDirection();
    this.target = raycast(this.world, p.x, p.eyeY, p.z, d.x, d.y, d.z, REACH);
    this.updateCreatures(dt);
    this.updateHunts();
    this.farming.update(dt, this.world);
    if (this.updateFishing(dt, s)) return;
    if (this.updateTalking(s)) return;
    if (this.updateEating(dt, s)) return;
    if (this.updateAttacking(dt, s)) return;
    this.updateBreaking(dt, s);
    this.updatePlacing(dt, s);
  }

  /** Health, hunger and breath, and the death sacks. Returns true if the player has just died. */
  updateSurvival(dt) {
    const p = this.player, x = Math.floor(p.x), y = Math.floor(p.eyeY), z = Math.floor(p.z);
    const headUnder = this.world.getBlock(x, y, z) === BLOCK.water && (this.world.getBlock(x, y + 1, z) === BLOCK.water || p.eyeY - y < 0.875);
    this.vitals.tick(dt, { y: p.y, onGround: p.onGround, inWater: p.inWater, headUnder, flying: p.flying, sprinting: p.sprinting,
      moved: p.walked - (this.lastWalked ?? p.walked), jumps: p.jumps - (this.lastJumps ?? p.jumps) });
    this.lastWalked = p.walked; this.lastJumps = p.jumps;
    this.hud.setVitals(this.vitals, AIR_SECONDS, this.inventory.armourPoints);
    const daylight = this.renderer.materials.uniforms.daylight.value;
    if (this.sacks.update(dt, p, this.inventory, 0.3 + 0.7 * daylight)) this.hud.toast('You got your belongings back', 3000);
    if (this.vitals.dead) { this.die(); return true; }
    return false;
  }

  /** The wildlife round the player: it moves, and the ones that fight back can hurt. */
  updateCreatures(dt) {
    const p = this.player, daylight = this.renderer.materials.uniforms.daylight.value;
    p.dead = this.vitals.dead;                                    // (hostile creatures leave the dead alone)
    p.wantedIn = this.law.wantedIn;                               // (guards come for a wanted player)
    this.arrestCooldown = Math.max(0, this.arrestCooldown - dt);
    const light = (x, y, z) => { const l = this.renderer.lightAt(x, y, z); return Math.max(l.sky, l.glow); };
    for (const e of this.creatures.update(dt, this.world, p, daylight, light)) {
      if (e.arrest) { if (this.arrestCooldown <= 0 && this.state === 'playing') this.openArrest(e.arrest); continue; }
      // armour turns away 4% of a blow per protection point, at most 80% (it does not help against falls, drowning or hunger)
      const cut = Math.min(0.8, this.inventory.armourPoints * 0.04);
      this.vitals.hurt(cut > 0 ? Math.max(0.5, Math.round(e.bite * (1 - cut) * 2) / 2) : e.bite);
      for (const name of this.inventory.armourHit()) this.hud.toast(`Your ${name} broke`, 2500);
      const dx = p.x - e.from.x, dz = p.z - e.from.z, d = Math.hypot(dx, dz) || 1;
      p.vx += dx / d * 5; p.vz += dz / d * 5; p.vy = Math.max(p.vy, 4);                  // knocked back a little
    }
  }

  /**
   * Attack: a creature in the crosshair (nearer than the block pointed at) is hit with what is in hand, at most twice a second.
   * Returns true when the attack button went to a creature (so it does not also break the block behind).
   */
  updateAttacking(dt, s) {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (!s.attack) return false;
    const p = this.player, d = p.lookDirection();
    const hit = this.creatures.hitTest(new THREE.Vector3(p.x, p.eyeY, p.z), d, 3.5);
    if (!hit || (this.target && this.target.distance < hit.distance)) return false;
    this.breaking = null; this.hud.setBreaking(null);
    if (this.attackCooldown > 0) return true;
    this.attackCooldown = 0.5;
    this.renderer.hand.startSwing();
    const tool = heldTool(this.inventory, this.selected);
    const victim = hit.creature;
    const drops = this.creatures.hit(victim, attackDamage(tool), p.x, p.z);
    if (victim.village) {                                         // a villager struck (or killed): a crime, if anyone saw it
      const killed = drops !== null;
      if (this.creatures.witness(victim.village, victim.x, victim.y, victim.z, killed ? victim : null)) this.crime(victim.village, killed ? 'murder' : 'assault');
    }
    this.vitals.exhaust(0.1);
    if (tool && this.inventory.wearOut(tool.key)) this.hud.toast(`Your ${tool.name} broke`, 2500);
    if (drops && victim.questId) {
      const q = this.quests.list.find(o => o.id === victim.questId);
      if (q) { q.state = 'done'; this.hud.toast(`You killed the ${BEAST_NAME[q.beast]}. Report to a guard of ${q.villageName}.`, 4000); }
    }
    if (drops) {
      for (const [key, n] of drops) this.inventory.add(key, n);
      if (drops.length) this.hud.toast(drops.map(([key, n]) => `${n} ${itemOf(key).name}`).join(', '), 2500);
    }
    return true;
  }

  /** A crime seen in a village: the bounty there grows; the first one makes you wanted. */
  crime(village, kind) {
    if (this.law.commit(village, kind)) this.hud.toast(`Wanted in ${village.name} for ${CRIME[kind][1]}`, 4000);
  }

  /**
   * A guard stops a wanted player: pay the fine, go to the cells, or resist. (Time stands still while the choice is open.)
   */
  openArrest(guard) {
    const v = guard.village, fine = this.law.of(v), days = jailDays(fine);
    this.state = 'arrest';
    this.hud.show(false);
    this.input.setMode('menu');
    this.breaking = null; this.hud.setBreaking(null);
    document.body.classList.remove('playing');
    const done = message => { this.arrestCooldown = 8; this.screens.closeAll(); this.resume(); if (message) this.hud.toast(message, 4000); this.saveNow(); };
    this.screens.push(this.screens.makeScreen({
      title: `Halt! You are wanted in ${v.name}.`, subtitle: `The fine is ${fine} gold. Pay it, or come quietly.`, noBack: true,
      items: [
        { type: 'button', label: `Pay the fine (${fine} gold)`, disabled: !this.inventory.has('gold', fine),
          onPress: () => { this.inventory.take('gold', fine); this.law.clear(v); done('Paid in full. Keep your hands to yourself in future.'); } },
        { type: 'button', label: `Go to the cells (${days} ${days === 1 ? 'day' : 'days'})`,
          onPress: () => { this.law.clear(v); this.time = 0.27; this.newDay(days); done(`${days} ${days === 1 ? 'day' : 'days'} in the cells of ${v.name}. You are free to go.`); } },
        { type: 'button', label: 'Resist arrest', hint: 'Sixty more on your head, and every guard nearby will fight you.',
          onPress: () => {
            this.law.commit(v, 'assault', 20);                      // (60 in all: resisting)
            for (const c of this.creatures.list) if (c.village === v && c.job === 'guard' && Math.hypot(c.x - guard.x, c.z - guard.z) < 40) c.angry = 60;
            done('You resist. The guards draw their swords.');
          } },
      ],
    }));
  }

  /** Use on a villager in the crosshair (nearer than the block behind): talk, and trade with those who keep a shop. */
  updateTalking(s) {
    if (!s.usePressed) return false;
    const p = this.player, d = p.lookDirection();
    const hit = this.creatures.hitTest(new THREE.Vector3(p.x, p.eyeY, p.z), d, 4, true);
    if (!hit || hit.creature.kind !== 'villager' || (this.target && this.target.distance < hit.distance)) return false;
    const c = hit.creature, shop = SHOPS[c.job], lines = GREET[c.job] ?? GREET.villager;
    if (this.law.of(c.village) > 0) {                             // wanted here: guards arrest you, nobody else will deal with you
      if (c.job === 'guard') this.openArrest(c);
      else this.hud.toast(`${JOB_TITLE[c.job]}: “You are wanted here. Answer to the guard before you come to me.”`, 3500);
      return true;
    }
    const greeting = lines[Math.floor(Math.random() * lines.length)];
    if (c.job === 'guard') {                                      // a guard pays for beasts killed for this village
      const done = this.quests.list.filter(q => q.kind === 'hunt' && q.state === 'done' && q.village === c.village.key);
      if (done.length) {
        const gold = done.reduce((n, q) => n + q.reward, 0);
        for (const q of done) this.quests.finish(q);
        this.inventory.add('gold', gold);
        this.hud.toast(`Guard: “Good riddance to it. Here is your reward.”  (${gold} gold)`, 4000);
        return true;
      }
    }
    if (!shop) { this.hud.toast(`${JOB_TITLE[c.job]}: “${greeting}”`, 3500); return true; }
    this.state = 'trading';
    this.hud.show(false);
    this.input.setMode('menu');
    document.body.classList.remove('playing');
    this.screens.push(new TradeScreen(this.screens, this.inventory, this.renderer.textures.tiles, {
      title: `${JOB_TITLE[c.job]}  ·  ${c.job === 'innkeeper' ? c.village.tavernName : shop.title}`, greeting: `“${greeting}”`, shop, onClose: () => this.resume(),
      extras: this.shopExtras(c, shop),
    }));
    return true;
  }

  /**
   * The rows of a shop that are not goods: the cleric's mending, the innkeeper's rooms and news, and the shopkeeper's work
   * (offered, or handed in). Each row's act() does it and returns what is said.
   */
  shopExtras(c, shop) {
    const rows = [], inv = this.inventory;
    if (shop.heal) rows.push({ label: 'Mend your wounds', price: shop.heal, icon: 'bread', act: () => {
      if (this.vitals.health >= 20) return 'You are not hurt.';
      if (!inv.take('gold', shop.heal)) return 'You cannot afford the donation.';
      this.vitals.health = 20;
      return 'The cleric prays over you. Your wounds close.';
    } });
    if (shop.room) {
      rows.push({ label: 'A room for the night', price: shop.room, icon: 'bed', act: () => {
        if (this.renderer.materials.uniforms.daylight.value >= 0.35) return 'Rooms are for the night. Come back after dark.';
        if (!inv.take('gold', shop.room)) return 'You cannot afford a room.';
        this.screens.closeAll(); this.resume();
        if (!this.sleep(null)) inv.add('gold', shop.room);                        // (monsters about: no sleep, money back)
        return '';
      } });
      rows.push({ label: 'Ask for news', act: () => this.rumour(c.village) });
    }
    const q = this.quests.list.find(o => o.kind === 'fetch' && o.giver === giverKey(c));
    if (q) {
      const got = inv.count(q.item);
      rows.push({ label: `Hand over ${q.n} ${itemOf(q.item).name}  (${Math.min(got, q.n)} of ${q.n})`, icon: q.item, act: () => {
        if (got < q.n) return `That is not enough. I asked for ${q.n}.`;
        inv.take(q.item, q.n); inv.add('gold', q.reward); this.quests.finish(q);
        return `Just what I needed. Here are ${q.reward} gold.`;
      } });
    } else {
      const offer = this.quests.fetchOffer(c);
      if (offer) rows.push({ label: `Work: bring ${offer.n} ${itemOf(offer.item).name}  (${offer.reward} gold)`, icon: offer.item, act: () => {
        if (!this.quests.take(offer, this.day)) return 'You have too much work already.';
        return `${offer.text} It is in your Work tab.`;
      } });
    }
    return rows;
  }

  /** The talk of the tavern: where the nearest other village is, and any work on this village's board. */
  rumour(village) {
    let near = null, best = Infinity;
    const rx = Math.floor(village.cx / 192), rz = Math.floor(village.cz / 192);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const v = (dx || dz) && this.world.generator.villages.villageInRegion(rx + dx, rz + dz);
      const d = v ? Math.hypot(v.cx - village.cx, v.cz - village.cz) : Infinity;
      if (d < best) { best = d; near = v; }
    }
    const offer = this.quests.boardOffer(village, this.day, this.world.generator);
    const road = near ? `${near.name} lies about ${paces(village.cx, village.cz, near.cx, near.cz)} paces ${direction(village.cx, village.cz, near.cx, near.cz)} of here.` : 'They say there is no other village for days around.';
    return `“${road}${offer ? ` And they say a ${BEAST_NAME[offer.beast]} has been seen out there. Look at the board.` : ''}”`;
  }

  /** A notice board: today's hunt for this village, to take or leave. */
  openBoard(t) {
    const v = this.world.generator.villages.villagesNear(t.x, t.z, 0).find(o => o.board.join() === [t.x, t.y, t.z].join());
    if (!v) { this.hud.toast('The notices are too weathered to read', 2500); return; }
    const offer = this.quests.boardOffer(v, this.day, this.world.generator);
    this.state = 'board';
    this.hud.show(false);
    this.input.setMode('menu');
    this.breaking = null; this.hud.setBreaking(null);
    document.body.classList.remove('playing');
    const close = message => { this.screens.closeAll(); this.resume(); if (message) this.hud.toast(message, 3500); };
    this.screens.push(this.screens.makeScreen({
      title: `The notice board of ${v.name}`,
      subtitle: offer ? offer.text : 'Nothing new posted today. Come back tomorrow.',
      onBack: () => close(),
      items: [
        ...(offer ? [{ type: 'button', label: `Take the work (${offer.reward} gold)`, disabled: this.quests.full,
          hint: this.quests.full ? 'You have too much work already.' : '',
          onPress: () => { this.quests.take(offer, this.day); close('Hunt taken. It is in your Work tab.'); } }] : []),
        { type: 'button', label: 'Leave it', onPress: () => close() },
      ],
    }));
  }

  /** Days pass (dawn, sleep, the cells): work past its day is lost. */
  newDay(n = 1) {
    this.day += n;
    for (const q of this.quests.dawn(this.day)) this.hud.toast(q.kind === 'hunt' ? `Too late: the hunt for the ${BEAST_NAME[q.beast]} is off` : `Too late: the ${JOB_TITLE[q.giverJob].toLowerCase()} of ${q.villageName} found someone else`, 4000);
  }

  /** A hunted beast is at its den when the player comes within 48 blocks (if it is not already out, or dead). */
  updateHunts() {
    const p = this.player;
    for (const q of this.quests.list) {
      if (q.kind !== 'hunt' || q.state === 'done' || Math.hypot(p.x - q.at[0], p.z - q.at[1]) > 48) continue;
      if (this.creatures.list.some(c => c.questId === q.id) || !this.world.isAreaLoaded(q.at[0], q.at[1], 0)) continue;
      // on the ground (not up a tree): the generated surface if it is clear, else whatever stands there now
      const s = this.world.generator.surfaceHeight(q.at[0], q.at[1]) + 1, clear = y => this.world.getBlock(q.at[0], y, q.at[1]) === BLOCK.air && this.world.getBlock(q.at[0], y + 1, q.at[1]) === BLOCK.air;
      const y = clear(s) ? s : groundAt(this.world, q.at[0], q.at[1]);
      if (y == null) continue;
      const c = this.creatures.add(q.beast, q.at[0] + 0.5, y, q.at[1] + 0.5, { questId: q.id });
      c.health = Math.round(c.health * 1.5);
    }
  }

  /** Hold use with food in hand (and room for it) for 1.6 seconds to eat it, as in Minecraft. Returns true while eating. */
  updateEating(dt, s) {
    const key = this.inventory.hotbar[this.selected], it = itemOf(key);
    // a carrot, potato or onion aimed at tilled soil is planted instead of eaten
    const t = this.target;
    if (it?.plants && s.use && t && (t.id === BLOCK.tilled_soil || t.id === BLOCK.tilled_soil_wet)) {
      if (s.usePressed && this.inventory.has(key) && this.farming.plant(this.world, it.plants, t.x, t.y, t.z)) this.inventory.take(key);
      this.eating = 0;
      return true;
    }
    if (!s.use || !it?.food || !this.inventory.has(key) || this.vitals.food >= MAX_FOOD) { this.eating = 0; return false; }
    const before = this.eating;
    this.eating += dt;
    if (Math.floor(this.eating * 5) !== Math.floor(before * 5)) this.renderer.hand.startSwing();        // chewing
    if (this.eating >= 1.6) {
      this.eating = 0;
      this.inventory.take(key);
      this.vitals.eat(it.food);
    }
    return true;
  }

  /** Death: everything carried goes into a sack where the player fell, and the death screen offers Respawn. */
  die() {
    const p = this.player, left = this.sacks.drop(p.x, p.y, p.z, this.inventory);
    this.fishing.stop(); this.fishGame.show(null);
    this.state = 'dead';
    this.hud.show(false);
    this.input.setMode('menu');
    this.breaking = null; this.hud.setBreaking(null);
    document.body.classList.remove('playing');
    this.screens.push(this.screens.makeScreen({
      title: 'You died', noBack: true,
      subtitle: left ? 'Everything you carried lies where you fell, under a beam of light.' : '',
      items: [{ type: 'button', label: 'Respawn', onPress: () => this.respawn() }],
    }));
    this.saveNow();
  }

  /**
   * Use a bed: it becomes where you wake after dying; and at night, if no monster is near, you sleep until dawn (the view fades
   * to black and back).
   */
  sleep(bed) {
    if (bed) this.record.bed = [bed.x, bed.y, bed.z];                               // (a rented room: null, the bed stays where it was)
    const night = this.renderer.materials.uniforms.daylight.value < 0.35;
    const p = this.player;
    const danger = this.creatures.list.some(c => c.k.aggro && Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < 10);
    if (!night) { this.hud.toast('You can only sleep at night. You will wake here if you die.', 3500); return false; }
    if (danger) { this.hud.toast('You cannot sleep now: there are monsters nearby', 3000); return false; }
    const veil = document.getElementById('sleep');
    veil.classList.add('on');
    this.state = 'sleeping';
    setTimeout(() => {
      if (this.time > 0.02) this.newDay();
      this.time = 0.02;                                                            // just after sunrise
      for (const c of this.creatures.list.slice()) if (c.k.night) this.creatures.remove(c);
      veil.classList.remove('on');
      this.state = 'playing';
      this.hud.toast(bed ? 'You slept until morning. You will wake here if you die.' : 'You slept well and paid for breakfast too.', 3500);
      this.saveNow();
    }, 1400);
    return true;
  }

  /** Back to life at the world's spawn point, with full health and food (the land there loads first). */
  respawn() {
    this.vitals.reset();
    this.vitals.onHurt = () => this.hud.flashHurt();
    const bed = this.record.bed, p = this.player;
    const inBed = bed && this.world.getBlock(bed[0], bed[1], bed[2]) === BLOCK.bed;     // (only if the bed is still there)
    const spawn = inBed ? { x: bed[0] + 0.5, y: bed[1] + 1, z: bed[2] + 0.5 } : this.world.findSpawn();
    if (bed && !inBed) this.record.bed = null;
    Object.assign(p, { x: spawn.x, y: spawn.y, z: spawn.z, vx: 0, vy: 0, vz: 0, flying: false });
    this.screens.closeAll();
    this.loading = this.screens.loadingScreen('Waking up…');
    this.screens.push(this.loading);
    this.state = 'loading';
  }

  /**
   * Fishing: with the rod in hand, use casts, hooks a biting fish, or reels in; during a catch it works the mini-game.
   * Returns true while fishing takes the controls (no breaking or placing).
   */
  updateFishing(dt, s) {
    const rod = this.inventory.hotbar[this.selected] === 'fishing_rod' && this.inventory.has('fishing_rod');
    if (!rod) { if (this.fishing.active) this.fishing.stop(); this.fishGame.show(null); return false; }
    const p = this.player, d = p.lookDirection(), eye = new THREE.Vector3(p.x, p.eyeY, p.z);
    if (s.usePressed) {
      const what = this.fishing.use(eye, new THREE.Vector3(d.x, d.y, d.z));
      if (what === 'hooked') this.fishGame.show(this.fishing.catchGame, this.input.label('use'));
    }
    // the line leaves the rod's tip: a little ahead of the eye, to the right and below
    const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const tip = eye.clone().addScaledVector(new THREE.Vector3(d.x, d.y, d.z), 0.6).addScaledVector(right, 0.3).add(new THREE.Vector3(0, -0.22, 0));
    const daylight = this.renderer.materials.uniforms.daylight.value;
    const event = this.fishing.update(dt, this.world, eye, tip, s.use, 0.2 + 0.8 * daylight);
    this.fishGame.update(this.fishing.catchGame);
    if (event?.bite) this.hud.toast(`Something's biting! Press ${this.input.label('use')}`, 1200);
    if (event?.caught) {
      this.inventory.add(`raw_${event.caught.key}`);
      this.hud.toast(`You caught a ${event.caught.name}!`, 3000);
      if (this.inventory.wearOut('fishing_rod')) this.hud.toast('Your Fishing Rod broke', 2500);
    }
    if (event?.lost) this.hud.toast(`The ${event.lost.name} got away`, 2500);
    if (!this.fishing.reeling) this.fishGame.show(null);
    return true;
  }

  /**
   * Hold the attack button on a block to break it. How long it takes depends on the block and the tool in hand (items/tools.js);
   * rock broken without a good enough pickaxe gives nothing.
   */
  updateBreaking(dt, s) {
    const t = this.target;
    if (!s.attack || !t) { this.breaking = null; this.hud.setBreaking(null); return; }
    const tool = heldTool(this.inventory, this.selected), block = BLOCKS[t.id];
    if (!this.breaking || this.breaking.x !== t.x || this.breaking.y !== t.y || this.breaking.z !== t.z || this.breaking.tool !== tool) {
      this.breaking = { x: t.x, y: t.y, z: t.z, tool, progress: 0 };
    }
    const seconds = breakSeconds(block, tool);
    if (!isFinite(seconds)) { this.hud.setBreaking(null); return; }   // bedrock
    this.breaking.progress += dt / seconds;
    this.hud.setBreaking(Math.min(1, this.breaking.progress));
    if (this.breaking.progress < 1) return;
    const harvest = canHarvest(block, tool);
    this.breakBlock(t.x, t.y, t.z, harvest);
    if (this.world.getBlock(t.x, t.y + 1, t.z) === BLOCK.torch) this.breakBlock(t.x, t.y + 1, t.z);   // it stood on this
    if (!harvest && !this.toldNeedsPickaxe) {
      this.hud.toast(`${block.name} gives nothing without ${block.needsTier > 1 ? 'a stone pickaxe or better' : 'a pickaxe'}`, 3500);
      this.toldNeedsPickaxe = true;
    }
    if (suits(block, tool) && this.inventory.wearOut(tool.key)) this.hud.toast(`Your ${tool.name} broke`, 2500);
    this.breaking = null;
    this.hud.setBreaking(null);
  }

  /** The workstation blocks (cooking table...) within reach of the player, as a set of block keys. */
  stationsNear() {
    const found = new Set(), p = this.player, R = STATION_REACH;
    const x0 = Math.floor(p.x), y0 = Math.floor(p.y), z0 = Math.floor(p.z);
    for (let dx = -R; dx <= R; dx++) for (let dy = -2; dy <= 3; dy++) for (let dz = -R; dz <= R; dz++) {
      const id = this.world.getBlock(x0 + dx, y0 + dy, z0 + dz);
      if (STATIONS.has(id)) found.add(BLOCKS[id].key);
    }
    return found;
  }

  /** The block definition for a key (for tests and the console). */
  blockByKey(key) { return BLOCKS[BLOCK[key]]; }

  /**
   * Use what is in hand on the block pointed at, when it does something other than being placed: a hoe tills, seeds plant,
   * a bucket scoops or pours water. Returns true if something happened (or was tried), so nothing is placed.
   */
  useHeldItem(t, s) {
    const key = this.inventory.hotbar[this.selected], it = itemOf(key), w = this.world;
    if (!it || !this.inventory.has(key)) return false;
    if (it.tool?.type === 'hoe') {
      if (!s.usePressed) return true;
      const y = t.id === BLOCK.tall_grass ? t.y - 1 : t.y;                  // aiming at the grass tuft: till the ground under it
      if (this.farming.till(w, t.x, y, t.z) && this.inventory.wearOut(key)) this.hud.toast(`Your ${it.name} broke`, 2500);
      return true;
    }
    if (it.plants && it.kind !== 'food') {                                   // seeds (vegetables plant from updateEating)
      if (s.usePressed && this.farming.plant(w, it.plants, t.x, t.y, t.z)) this.inventory.take(key);
      return true;
    }
    if (it.bucket) { if (s.usePressed) this.useBucket(key, it); return true; }
    return false;
  }

  /** An empty bucket scoops water (the source stays: it is a big lake); a full one waters tilled soil or pours out a water block. */
  useBucket(key, it) {
    const p = this.player, d = p.lookDirection(), w = this.world;
    const swap = to => {
      this.inventory.take(key);
      this.inventory.add(to);
      if (!this.inventory.has(key)) this.inventory.assign(this.selected, to);
    };
    if (it.bucket === 'empty') {
      const hit = raycast(w, p.x, p.eyeY, p.z, d.x, d.y, d.z, REACH, true);
      if (hit?.id === BLOCK.water) swap('water_bucket');
      return;
    }
    const t = this.target;
    if (!t) return;
    if (t.id === BLOCK.tilled_soil || t.id === BLOCK.tilled_soil_wet) { this.farming.water(w, t.x, t.y, t.z); swap('wood_bucket'); return; }
    const x = t.x + t.nx, y = t.y + t.ny, z = t.z + t.nz;
    if (w.getBlock(x, y, z) === BLOCK.air && !this.player.overlaps(x, y, z)) { w.setBlock(x, y, z, BLOCK.water); swap('wood_bucket'); }
  }

  /** Break a block: it goes, and (if harvested) what it drops goes into the inventory. */
  breakBlock(x, y, z, harvest = true) {
    const b = BLOCKS[this.world.getBlock(x, y, z)];
    this.world.setBlock(x, y, z, BLOCK.air);
    this.vitals.exhaust(0.005);
    for (const v of this.world.generator.villages.villagesNear(x, z, 0))           // part of a village: wrecking it, if anyone sees
      if (v.built.has(`${x},${y},${z}`) && this.creatures.witness(v, x, y, z)) this.crime(v, 'vandal');
    if (!harvest) return;
    if (b.crop) { for (const [key, n] of this.farming.harvest(b)) this.inventory.add(key, n); return; }
    if (b.drops && Math.random() < b.dropChance) this.inventory.add(b.drops);
    for (const [key, chance] of b.extraDrops ?? []) if (Math.random() < chance) this.inventory.add(key);
    if (this.world.getBlock(x, y + 1, z) !== BLOCK.air && BLOCKS[this.world.getBlock(x, y + 1, z)].crop) this.breakBlock(x, y + 1, z);   // a crop on this soil goes too
  }

  /** Press (or hold) use to place the selected block against the face being pointed at. */
  updatePlacing(dt, s) {
    this.placeTimer -= dt;
    if (!s.use) { this.placeTimer = 0; return; }
    if (!s.usePressed && this.placeTimer > 0) return;
    this.placeTimer = PLACE_REPEAT;
    const t = this.target;
    if (!t) return;
    if (t.id === BLOCK.bed && s.usePressed) { this.sleep(t); return; }
    if (t.id === BLOCK.notice_board && s.usePressed) { this.openBoard(t); return; }            // use on a bed: sleep, not place
    if (this.useHeldItem(t, s)) return;
    const key = this.inventory.hotbar[this.selected], it = itemOf(key);
    if (!it || it.block == null || !this.inventory.has(key)) return;              // nothing placeable in hand
    const x = t.x + t.nx, y = t.y + t.ny, z = t.z + t.nz, id = it.block;
    const here = this.world.getBlock(x, y, z);
    if (here !== BLOCK.air && here !== BLOCK.water && here !== BLOCK.tall_grass) return;
    if (id === BLOCK.torch) {
      if (t.ny !== 1 || !IS_SOLID[t.id]) return;                  // torches stand on top of solid blocks (wall torches come later)
    } else if (this.player.overlaps(x, y, z)) return;
    this.world.setBlock(x, y, z, id);
    this.inventory.take(key);
  }

  countFrame(now) {
    const f = this.frames;
    f.count++;
    if (now - f.since >= 500) {
      f.fps = Math.round((f.count * 1000) / (now - f.since)); f.count = 0; f.since = now;
      if (this.settings.showFps && this.state === 'playing') {
        const r = this.renderer, p = this.player;
        this.hud.setFps(`${f.fps} fps\n${r.gl.domElement.width} x ${r.gl.domElement.height}\n${r.stats.sections} sections, ${(r.stats.triangles / 1000).toFixed(0)}k triangles\n` +
          `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  z ${p.z.toFixed(1)}`);
      } else this.hud.setFps('');
    }
  }
}

window.game = new Game();
window.BLOCK = BLOCK;            // (block ids by key, for tests and the browser console)
window.LIGHT_TABLES = { LIGHT_OF, LIGHT_PASS };   // for tests: light rules
window.TOOL_RULES = { hitsNeeded, canHarvest, itemOf, Inventory };   // for tests: breaking rules
