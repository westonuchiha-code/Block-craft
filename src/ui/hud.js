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

  /**
   * Hearts, food and (under water) air bubbles above the hotbar. Each icon is a point pair: full, half or empty.
   * @param {import('../play/vitals.js').Vitals} v
   */
  setVitals(v, airSeconds, armourPoints = 0) {
    const row = (el, value, kind, count = 10) => {
      const key = `${kind}:${value}`;
      if (el.dataset.key === key) return;
      el.dataset.key = key;
      el.innerHTML = '';
      for (let i = 0; i < count; i++) {
        const left = value - i * 2, img = document.createElement('img');
        img.src = vitalIcon(kind, left >= 2 ? 'full' : left >= 1 ? 'half' : 'empty');
        el.appendChild(img);
      }
    };
    const root = this.root.querySelector('#vitals');
    row(root.querySelector('.hearts'), Math.ceil(v.health), 'heart');
    const armour = root.querySelector('.armour');
    if (armourPoints > 0) row(armour, armourPoints, 'armour');
    else if (armour.dataset.key !== 'none') { armour.innerHTML = ''; armour.dataset.key = 'none'; }
    row(root.querySelector('.food'), v.food, 'food');
    const air = root.querySelector('.air');
    if (v.air < airSeconds) row(air, Math.ceil((v.air / airSeconds) * 20), 'bubble');
    else if (air.dataset.key !== 'none') { air.innerHTML = ''; air.dataset.key = 'none'; }
    root.classList.toggle('low', v.health <= 4);
  }

  /** A red flash at the edges of the view when hurt. */
  flashHurt() {
    const el = this.root.querySelector('#hurt');
    el.style.transition = 'none'; el.style.opacity = '0.6';
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'opacity 0.6s'; el.style.opacity = '0'; }));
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

// ---- the little pixel icons for hearts, food and air (9 x 9, drawn once, kept as images) ----
const ICON_ART = {
  heart: ['.##...##.', '#RR#.#RR#', '#RWRRRRR#', '#RRRRRRR#', '.#RRRRR#.', '..#RRR#..', '...#R#...', '....#....', '.........'],
  food:  ['......WW.', '.....WWWW', '....#WW#.', '..##MM#..', '.#MMLMM#.', '#MMLMMM#.', '#MMMMMM#.', '.#MMMM#..', '..####...'],
  bubble: ['..####...', '.#WBBB#..', '#WBBBBB#.', '#BBBBBB#.', '#BBBBBB#.', '#BBBBBB#.', '.#BBBB#..', '..####...', '.........'],
  armour: ['.##...##.', '#AA###AA#', '#AWAAAAA#', '#AAAAAAA#', '.#AAAAA#.', '.#AAAAA#.', '.#AAAAA#.', '..#####..', '.........'],
};
const ICON_COLOURS = {
  heart: { R: [214, 40, 40], W: [255, 200, 200] }, food: { M: [170, 96, 50], L: [214, 140, 80], W: [240, 236, 224] },
  bubble: { B: [90, 160, 230], W: [230, 245, 255] }, armour: { A: [196, 198, 206], W: [250, 250, 255] },
};
const iconCache = new Map();
/** A data URL for a heart, food or bubble icon: full, half (the left half filled) or empty (just the outline). */
function vitalIcon(kind, state) {
  const key = `${kind}:${state}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 9;
  const g = c.getContext('2d'), art = ICON_ART[kind], pal = ICON_COLOURS[kind];
  if (kind === 'bubble' && state === 'empty') { iconCache.set(key, c.toDataURL()); return c.toDataURL(); }
  art.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    let col = ch === '#' ? [24, 18, 14] : pal[ch];
    if (ch !== '#' && (state === 'empty' || (state === 'half' && x >= 4))) col = [52, 40, 36];      // the unfilled part: dark
    g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    g.fillRect(x, y, 1, 1);
  }));
  iconCache.set(key, c.toDataURL());
  return iconCache.get(key);
}
