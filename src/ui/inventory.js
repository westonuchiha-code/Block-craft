// The inventory screen: everything carried, by kind (tabs), as a grid of pictures with counts, and the hotbar along the bottom;
// and the Crafting tab: the recipe list (things you can make now first), with what each needs and how much of it you have.
// Controller first, no cursor:
//   D-pad          move through the grid (or the recipe list)          LB / RB   previous / next tab
//   A              put the chosen item on the hotbar: then left / right picks the slot, A puts it there, B cancels
//                  (on the Crafting tab: make the chosen recipe once)
//   B (or Y)       close
import { KINDS, itemOf } from '../items/items.js';
import { RECIPES, timesMakeable, make, have, ingredientName } from '../items/recipes.js';
import { itemIcon } from './icons.js';
import { wearBar } from './hud.js';

const COLUMNS = 8;
const TABS = [...KINDS, { kind: 'work', label: 'Work' }, { kind: 'craft', label: 'Crafting' }];   // (Crafting last: LB from the first tab reaches it)

export class InventoryScreen {
  /**
   * @param {import('./screens.js').Screens} screens
   * @param {import('../items/inventory.js').Inventory} inventory
   * @param {{ tiles: Map, selected: number, onClose: () => void }} options
   */
  constructor(screens, inventory, { tiles, selected, onClose, stations = new Set(), work = () => [] }) {
    this.work = work;                             // the jobs taken: [{ title, goal, left }] (the Work tab)
    this.stations = stations;                     // workstation blocks within reach (cooking needs a cooking table)
    this.screens = screens;
    this.inventory = inventory;
    this.tiles = tiles;
    this.close = onClose;
    this.tab = 0;
    this.focus = 0;
    this.assigning = false;                       // choosing a hotbar slot for the focused item
    this.slot = selected;
    this.el = document.createElement('div');
    this.el.className = 'screen inventory';
    this.el.innerHTML = `<div class="heading">Inventory</div><div class="tabs"></div>
      <div class="inv-body"><div class="inv-grid"></div><div class="inv-detail"></div></div>
      <div class="inv-hotbar"></div><div class="prompts"></div>`;
    screens.root.appendChild(this.el);
    this.menu = { nav: a => this.nav(a), refresh: () => this.render() };
    this.onClose = () => this.el.remove();
    this.render();
  }

  get crafting() { return TABS[this.tab].kind === 'craft'; }
  get items() { return this.crafting || TABS[this.tab].kind === 'work' ? [] : this.inventory.list(TABS[this.tab].kind); }

  /** The recipes in list order: those that can be made now first, then the rest, each in the order they are defined. */
  get recipes() {
    const ok = RECIPES.filter(r => timesMakeable(this.inventory, r, this.stations) > 0);
    return [...ok, ...RECIPES.filter(r => !ok.includes(r))];
  }

  nav(action) {
    const items = this.items;
    if (action === 'tabPrev' || action === 'tabNext') {
      this.tab = (this.tab + (action === 'tabNext' ? 1 : TABS.length - 1)) % TABS.length;
      this.focus = 0; this.assigning = false;
    } else if (action === 'back' || action === 'inventory') { if (this.assigning && action === 'back') this.assigning = false; else { this.close(); return; } }
    else if (this.crafting) {
      const list = this.recipes;
      if (action === 'up' && this.focus > 0) this.focus--;
      else if (action === 'down' && this.focus < list.length - 1) this.focus++;
      else if (action === 'confirm' && list[this.focus]) {
        const r = list[this.focus];
        make(this.inventory, r, this.stations);
        this.focus = this.recipes.indexOf(r);                // stay on it (it may move in the list when it runs out)
      }
    } else if (this.assigning) {
      if (action === 'left') this.slot = (this.slot + 8) % 9;
      else if (action === 'right') this.slot = (this.slot + 1) % 9;
      else if (action === 'confirm') { this.inventory.assign(this.slot, items[this.focus]); this.assigning = false; }
    } else {
      const n = items.length;
      if (action === 'left' && this.focus % COLUMNS > 0) this.focus--;
      else if (action === 'right' && this.focus % COLUMNS < COLUMNS - 1 && this.focus + 1 < n) this.focus++;
      else if (action === 'up' && this.focus >= COLUMNS) this.focus -= COLUMNS;
      else if (action === 'down' && this.focus + COLUMNS < n) this.focus += COLUMNS;
      else if (action === 'confirm' && n && TABS[this.tab].kind === 'armour') {
        this.inventory.putOn(items[this.focus]);                     // armour is worn, not put on the hotbar
      } else if (action === 'confirm' && n) {
        this.assigning = true;
        const on = this.inventory.hotbar.indexOf(items[this.focus]);
        if (on !== -1) this.slot = on;
      }
    }
    this.render();
  }

  render() {
    const items = this.items;
    const tabs = this.el.querySelector('.tabs');
    tabs.innerHTML = TABS.map((k, i) => `<span class="${i === this.tab ? 'on' : ''}">${k.label}</span>`).join('');
    if (this.crafting) { this.renderCrafting(); this.renderHotbar(); return; }
    if (TABS[this.tab].kind === 'work') { this.renderWork(); this.renderHotbar(); return; }
    this.focus = Math.min(this.focus, Math.max(0, items.length - 1));

    const grid = this.el.querySelector('.inv-grid');
    grid.className = 'inv-grid';
    grid.innerHTML = '';
    if (!items.length) grid.innerHTML = `<div class="inv-empty">Nothing here yet.</div>`;
    items.forEach((key, i) => {
      const cell = document.createElement('div');
      cell.className = `inv-cell${i === this.focus ? ' focus' : ''}`;
      const icon = itemIcon(key, this.tiles);
      if (icon) cell.appendChild(icon);
      const c = document.createElement('span'); c.className = 'count'; c.textContent = this.inventory.count(key);
      cell.appendChild(c);
      const uses = this.inventory.usesLeft(key);
      if (uses && uses[0] < uses[1]) cell.appendChild(wearBar(uses[0] / uses[1]));
      cell.addEventListener('click', () => { this.focus = i; this.assigning = false; this.nav('confirm'); });
      grid.appendChild(cell);
    });
    grid.querySelector('.focus')?.scrollIntoView({ block: 'nearest' });

    const detail = this.el.querySelector('.inv-detail'), key = items[this.focus], it = itemOf(key);
    detail.innerHTML = '';
    if (it) {
      const icon = itemIcon(key, this.tiles);
      if (icon) detail.appendChild(icon);
      detail.insertAdjacentHTML('beforeend', `<div class="name"></div><div class="sub"></div>`);
      detail.querySelector('.name').textContent = it.name;
      const uses = this.inventory.usesLeft(key);
      detail.querySelector('.sub').textContent = `${this.inventory.count(key)} carried${uses ? `  ·  ${uses[0]} of ${uses[1]} uses left` : ''}`;
      if (it.armour) detail.insertAdjacentHTML('beforeend', `<div class="sub">${it.armour.points} protection</div>`);
    }
    if (TABS[this.tab].kind === 'armour') this.renderWorn(detail);

    this.renderHotbar();
  }

  /** The Work tab: every job taken, what to do, and how many days are left. */
  renderWork() {
    const grid = this.el.querySelector('.inv-grid');
    grid.className = 'inv-grid craft-list';
    const jobs = this.work();
    grid.innerHTML = jobs.length ? '' : '<div class="inv-empty">No work taken. Look at a village notice board, or ask a shopkeeper.</div>';
    for (const j of jobs) {
      const row = document.createElement('div');
      row.className = 'work-row';
      row.innerHTML = '<div class="label"></div><div class="sub"></div>';
      row.querySelector('.label').textContent = j.title;
      row.querySelector('.sub').textContent = `${j.goal}  ·  ${j.left}`;
      grid.appendChild(row);
    }
    this.el.querySelector('.inv-detail').innerHTML = '';
  }

  /** What is being worn (on the Armour tab): the four slots and the total protection. */
  renderWorn(detail) {
    const box = document.createElement('div');
    box.className = 'worn';
    box.innerHTML = `<div class="sub">Wearing  ·  ${this.inventory.armourPoints} protection</div><div class="worn-slots"></div>`;
    const slots = box.querySelector('.worn-slots');
    this.inventory.worn.forEach(w => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const icon = w && itemIcon(w.key, this.tiles);
      if (icon) slot.appendChild(icon);
      if (w) slot.appendChild(wearBar(w.uses / itemOf(w.key).armour.durability));
      slots.appendChild(slot);
    });
    detail.appendChild(box);
  }

  /** The Crafting tab: recipe rows (picture, name, how many it makes; dim if it cannot be made now) and what the chosen one needs. */
  renderCrafting() {
    const list = this.recipes;
    this.focus = Math.min(this.focus, list.length - 1);
    const grid = this.el.querySelector('.inv-grid');
    grid.className = 'inv-grid craft-list';
    grid.innerHTML = '';
    list.forEach((r, i) => {
      const row = document.createElement('div'), times = timesMakeable(this.inventory, r, this.stations);
      row.className = `craft-row${i === this.focus ? ' focus' : ''}${times ? '' : ' cannot'}`;
      const icon = itemIcon(r.out[0], this.tiles);
      if (icon) row.appendChild(icon);
      row.insertAdjacentHTML('beforeend', `<span class="label"></span>`);
      row.querySelector('.label').textContent = `${itemOf(r.out[0]).name}${r.out[1] > 1 ? `  ×${r.out[1]}` : ''}`;
      row.addEventListener('click', () => { this.focus = i; this.nav('confirm'); });
      grid.appendChild(row);
    });
    grid.querySelector('.focus')?.scrollIntoView({ block: 'nearest' });

    const detail = this.el.querySelector('.inv-detail'), r = list[this.focus];
    detail.innerHTML = '';
    if (!r) return;
    const icon = itemIcon(r.out[0], this.tiles);
    if (icon) detail.appendChild(icon);
    detail.insertAdjacentHTML('beforeend', `<div class="name"></div><div class="needs"></div><div class="sub"></div>`);
    detail.querySelector('.name').textContent = `${itemOf(r.out[0]).name}${r.out[1] > 1 ? ` ×${r.out[1]}` : ''}`;
    const needs = detail.querySelector('.needs');
    for (const [k, n] of Object.entries(r.ing)) {
      const line = document.createElement('div'), got = have(this.inventory, k);
      line.className = got >= n ? 'ok' : 'short';
      line.textContent = `${n} ${ingredientName(k)}  (${got})`;
      needs.appendChild(line);
    }
    if (r.station) {
      const line = document.createElement('div'), near = this.stations.has(r.station);
      line.className = near ? 'ok' : 'short';
      line.textContent = near ? `At the ${itemOf(r.station).name.toLowerCase()}` : `Needs a ${itemOf(r.station).name.toLowerCase()} nearby`;
      needs.appendChild(line);
    }
    detail.querySelector('.sub').textContent = `${this.inventory.count(r.out[0])} carried`;
  }

  renderHotbar() {
    const bar = this.el.querySelector('.inv-hotbar');
    bar.innerHTML = '';
    this.inventory.hotbar.forEach((k, i) => {
      const slot = document.createElement('div');
      slot.className = `slot${this.assigning && i === this.slot ? ' focus' : ''}${!this.inventory.count(k) && k ? ' empty' : ''}`;
      const icon = itemIcon(k, this.tiles);
      if (icon) slot.appendChild(icon);
      slot.addEventListener('click', () => { if (this.assigning) { this.slot = i; this.nav('confirm'); } });
      bar.appendChild(slot);
    });
    bar.classList.toggle('assigning', this.assigning);
    this.screens.updatePrompts();
  }

  /** The button prompts along the bottom, for whichever device is in use. */
  prompts(input) {
    if (TABS[this.tab].kind === 'work') return [[input.label('tabs'), 'Tabs'], [input.label('back'), 'Close']];
    if (this.crafting) return [[input.label('confirm'), 'Make'], [input.label('tabs'), 'Tabs'], [input.label('back'), 'Close']];
    if (this.assigning) return [[`${input.label('left')} ${input.label('right')}`, 'Choose a slot'], [input.label('confirm'), 'Put it here'], [input.label('back'), 'Cancel']];
    return [[input.label('confirm'), TABS[this.tab].kind === 'armour' ? 'Wear' : 'Put on hotbar'], [input.label('tabs'), 'Tabs'], [input.label('back'), 'Close']];
  }
}
