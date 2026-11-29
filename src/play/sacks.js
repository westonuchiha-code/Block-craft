// Death sacks (the game's rule): when you die, everything you carry goes into a sack that floats where you fell, under a beam
// of light that can be seen from far away. Walk into it to get everything back. Sacks stay until picked up (they are saved).
import * as THREE from 'three';

const PICK_UP_DISTANCE = 1.6;
const BEAM_HEIGHT = 80;

export class Sacks {
  constructor(scene) {
    this.scene = scene;
    this.list = [];                   // { x, y, z, counts: { key: n }, wear: { key: [uses] }, mesh }
    this.sackMaterial = new THREE.MeshBasicMaterial({ color: 0x8a6a3c });
    this.tieMaterial = new THREE.MeshBasicMaterial({ color: 0x4a3420 });
    this.beamMaterial = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  }

  /** From a save (or none). */
  load(saved) {
    for (const s of this.list) this.scene.remove(s.mesh);
    this.list = [];
    for (const s of saved ?? []) this.add(s);
  }

  toJSON() { return this.list.map(({ x, y, z, counts, wear }) => ({ x, y, z, counts, wear })); }

  add(s) {
    const mesh = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.45), this.sackMaterial);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.2), this.tieMaterial);
    tie.position.y = 0.26;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, BEAM_HEIGHT, 0.3), this.beamMaterial);
    beam.position.y = BEAM_HEIGHT / 2;
    beam.renderOrder = 2;
    mesh.add(body, tie, beam);
    mesh.position.set(s.x, s.y, s.z);
    this.scene.add(mesh);
    this.list.push({ ...s, mesh });
  }

  /** Put everything the inventory holds into a new sack at this spot (the hotbar keeps its layout, ready to fill again). */
  drop(x, y, z, inventory) {
    // worn armour goes in the sack too
    for (const w of inventory.worn) if (w) { inventory.counts.set(w.key, (inventory.counts.get(w.key) ?? 0) + 1); inventory.wear.set(w.key, [w.uses, ...(inventory.wear.get(w.key) ?? [])]); }
    inventory.worn = [null, null, null, null];
    if (!inventory.counts.size) return false;
    this.add({ x, y: Math.max(1, y + 0.5), z, counts: Object.fromEntries(inventory.counts), wear: Object.fromEntries(inventory.wear) });
    inventory.counts.clear();
    inventory.wear.clear();
    inventory.onChange?.();
    return true;
  }

  /** Each frame: bob and turn the sacks; give back any the player walks into. Returns true if one was picked up. */
  update(dt, player, inventory, brightness) {
    const t = performance.now() / 1000;
    this.sackMaterial.color.setRGB(0.54 * brightness, 0.42 * brightness, 0.24 * brightness);
    this.tieMaterial.color.setRGB(0.29 * brightness, 0.2 * brightness, 0.13 * brightness);
    let picked = false;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      s.mesh.children[0].position.y = s.mesh.children[1].position.y - 0.26 + Math.sin(t * 2) * 0.06;
      s.mesh.rotation.y = t * 0.8;
      if (Math.hypot(player.x - s.x, player.z - s.z) > PICK_UP_DISTANCE || Math.abs(player.y + 0.9 - s.y) > 2.2) continue;
      for (const [key, n] of Object.entries(s.counts)) inventory.add(key, n);
      for (const [key, uses] of Object.entries(s.wear)) inventory.wear.set(key, uses.concat(inventory.wear.get(key) ?? []));
      inventory.onChange?.();
      this.scene.remove(s.mesh);
      this.list.splice(i, 1);
      picked = true;
    }
    return picked;
  }
}
