// What is drawn over the world while playing: the crosshair, the hotbar, the name of the selected item, a progress bar while
// breaking a block, short notices, and (if wanted) the frame rate.
import { itemIcon } from './icons.js';
import { itemOf } from '../items/items.js';

export class Hud {
  constructor(root, tiles) {
    this.root = root;
    this.tiles = tiles;
    this.hotbarEl = root.querySelector('#hotbar');
    this.itemNameEl = root.querySelector('#itemName');
    this.fpsEl = root.querySelector('#fps');
    this.breakEl = root.querySelector('#breakBar');
    this.toastEl = root.querySelector('#toast');
    this.slots = [];
    this.timers = {};
  }

  show(on) { this.root.classList.toggle('open', on); }

  /**
   * Draw the hotbar from the inventory (call when it changes): each slot's item and how many are carried. A slot whose item has
   * run out keeps the item, dimmed, so it fills again when more is picked up.
   * @param {import('../items/inventory.js').Inventory} inventory
   */
  setHotbar(inventory, selected) {
    this.hotbarEl.innerHTML = '';
    this.slots = inventory.hotbar.map(key => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const icon = itemIcon(key, this.tiles);
      if (icon) {
        slot.appendChild(icon);
        const n = inventory.count(key);
        if (!n) slot.classList.add('empty');
        if (n > 1 || !n) { const c = document.createElement('span'); c.className = 'count'; c.textContent = n; slot.appendChild(c); }
        const uses = inventory.usesLeft(key);                       // a tool's wear: a bar that shrinks and turns red
        if (uses && uses[0] < uses[1]) slot.appendChild(wearBar(uses[0] / uses[1]));
      }
      this.hotbarEl.appendChild(slot);
      return slot;
    });
    this.keys = inventory.hotbar.slice();
    this.select(selected, false);
  }

  select(index, announce = true) {
    this.slots.forEach((s, i) => s.classList.toggle('selected', i === index));
    if (announce) this.flash(this.itemNameEl, itemOf(this.keys[index])?.name ?? '', 1600);
  }

  /** Breaking progress, 0..1, or null to hide the bar. */
  setBreaking(progress) {
    this.breakEl.style.display = progress == null ? 'none' : 'block';
    if (progress != null) this.breakEl.firstElementChild.style.width = `${Math.round(progress * 100)}%`;
  }

  toast(text, ms = 2500) { this.flash(this.toastEl, text, ms); }

  flash(el, text, ms) {
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.timers[el.id]);
    this.timers[el.id] = setTimeout(() => el.classList.remove('show'), ms);
  }

  setFps(text) {
    this.fpsEl.style.display = text ? 'block' : 'none';
    if (text) this.fpsEl.textContent = text;
  }
}

/** A thin bar showing how much use a tool has left (green when new, red when nearly gone). */
export function wearBar(fraction) {
  const bar = document.createElement('div'), fill = document.createElement('i');
  bar.className = 'wear';
  fill.style.width = `${Math.max(4, Math.round(fraction * 100))}%`;
  fill.style.background = `hsl(${Math.round(fraction * 120)}, 70%, 50%)`;
  bar.appendChild(fill);
  return bar;
}
