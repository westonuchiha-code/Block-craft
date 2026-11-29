// The inventory screen: everything carried, by kind (tabs), as a grid of pictures with counts, and the hotbar along the bottom.
// Controller first, no cursor:
//   D-pad          move through the grid            LB / RB   previous / next tab
//   A              put the chosen item on the hotbar: then left / right picks the slot, A puts it there, B cancels
//   B (or Y)       close
import { KINDS, itemOf } from '../items/items.js';
import { itemIcon } from './icons.js';

const COLUMNS = 8;

export class InventoryScreen {
  /**
   * @param {import('./screens.js').Screens} screens
   * @param {import('../items/inventory.js').Inventory} inventory
   * @param {{ tiles: Map, selected: number, onClose: () => void }} options
   */
  constructor(screens, inventory, { tiles, selected, onClose }) {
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

  get items() { return this.inventory.list(KINDS[this.tab].kind); }

  nav(action) {
    const items = this.items;
    if (this.assigning) {
      if (action === 'left') this.slot = (this.slot + 8) % 9;
      else if (action === 'right') this.slot = (this.slot + 1) % 9;
      else if (action === 'confirm') { this.inventory.assign(this.slot, items[this.focus]); this.assigning = false; }
      else if (action === 'back') this.assigning = false;
      else if (action === 'inventory') this.close();
    } else {
      const n = items.length;
      if (action === 'left' && this.focus % COLUMNS > 0) this.focus--;
      else if (action === 'right' && this.focus % COLUMNS < COLUMNS - 1 && this.focus + 1 < n) this.focus++;
      else if (action === 'up' && this.focus >= COLUMNS) this.focus -= COLUMNS;
      else if (action === 'down' && this.focus + COLUMNS < n) this.focus += COLUMNS;
      else if (action === 'tabPrev' || action === 'tabNext') {
        this.tab = (this.tab + (action === 'tabNext' ? 1 : KINDS.length - 1)) % KINDS.length;
        this.focus = 0;
      } else if (action === 'confirm' && n) {
        this.assigning = true;
        const on = this.inventory.hotbar.indexOf(items[this.focus]);
        if (on !== -1) this.slot = on;
      } else if (action === 'back' || action === 'inventory') { this.close(); return; }
    }
    this.render();
  }

  render() {
    const items = this.items;
    this.focus = Math.min(this.focus, Math.max(0, items.length - 1));
    const tabs = this.el.querySelector('.tabs');
    tabs.innerHTML = KINDS.map((k, i) => `<span class="${i === this.tab ? 'on' : ''}">${k.label}</span>`).join('');

    const grid = this.el.querySelector('.inv-grid');
    grid.innerHTML = '';
    if (!items.length) grid.innerHTML = `<div class="inv-empty">Nothing here yet.</div>`;
    items.forEach((key, i) => {
      const cell = document.createElement('div');
      cell.className = `inv-cell${i === this.focus ? ' focus' : ''}`;
      const icon = itemIcon(key, this.tiles);
      if (icon) cell.appendChild(icon);
      const c = document.createElement('span'); c.className = 'count'; c.textContent = this.inventory.count(key);
      cell.appendChild(c);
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
      detail.querySelector('.sub').textContent = `${this.inventory.count(key)} carried`;
    }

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
    if (this.assigning) return [[`${input.label('left')} ${input.label('right')}`, 'Choose a slot'], [input.label('confirm'), 'Put it here'], [input.label('back'), 'Cancel']];
    return [[input.label('confirm'), 'Put on hotbar'], [input.label('tabs'), 'Tabs'], [input.label('back'), 'Close']];
  }
}
