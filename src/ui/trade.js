// The shop screen: talking to a villager who trades. Two tabs, Buy (what they sell) and Sell (what they buy, of the things you
// carry); a list with prices in gold; the chosen item large on the right with what you have; your gold at the top.
// Controller first: D-pad up / down to choose, A to buy or sell one, LB / RB to switch tabs, B to leave.
import { itemOf } from '../items/items.js';
import { itemIcon } from './icons.js';
import { PRICE, buyPrice } from '../play/trade.js';

export class TradeScreen {
  /**
   * @param {{ title: string, greeting: string, shop: object, extras: { label: string, price?: number, icon?: string, act: () => string }[] }} options
   *   extras: rows at the top of the Buy tab that are not goods: the cleric's mending, a room, work offered or handed in
   */
  constructor(screens, inventory, tiles, { title, greeting, shop, extras = [], onClose }) {
    this.screens = screens; this.inventory = inventory; this.tiles = tiles; this.shop = shop; this.extras = extras;
    this.close = onClose;
    this.tab = 0;                                          // 0 buy, 1 sell
    this.focus = 0;
    this.message = greeting;
    this.el = document.createElement('div');
    this.el.className = 'screen inventory trade';
    this.el.innerHTML = `<div class="heading"></div><div class="subtitle greeting"></div><div class="tabs"></div>
      <div class="inv-body"><div class="inv-grid craft-list"></div><div class="inv-detail"></div></div><div class="prompts"></div>`;
    this.el.querySelector('.heading').textContent = title;
    screens.root.appendChild(this.el);
    this.menu = { nav: a => this.nav(a), refresh: () => this.render() };
    this.onClose = () => this.el.remove();
    this.render();
  }

  /** The rows of the current tab: { key, price, kind: 'buy' | 'sell' | 'heal' }. */
  get rows() {
    if (this.tab === 0) return [...this.extras.map(e => ({ ...e, kind: 'extra' })), ...this.shop.sell.map(key => ({ key, price: PRICE[key], kind: 'buy' }))];
    return this.shop.buy.filter(key => this.inventory.has(key)).map(key => ({ key, price: buyPrice(key), kind: 'sell' }));
  }

  nav(action) {
    const rows = this.rows;
    if (action === 'back' || action === 'inventory') { this.close(); return; }
    if (action === 'tabPrev' || action === 'tabNext') { this.tab = 1 - this.tab; this.focus = 0; }
    else if (action === 'up' && this.focus > 0) this.focus--;
    else if (action === 'down' && this.focus < rows.length - 1) this.focus++;
    else if (action === 'confirm' && rows[this.focus]) this.deal(rows[this.focus]);
    this.render();
  }

  /** Buy, sell or be healed, once. */
  deal(row) {
    const inv = this.inventory, gold = inv.count('gold');
    if (row.kind === 'extra') { this.message = row.act() ?? ''; return; }
    if (row.kind === 'buy') {
      if (gold < row.price) { this.message = 'You cannot afford that.'; return; }
      inv.take('gold', row.price); inv.add(row.key);
      this.message = `Bought ${itemOf(row.key).name} for ${row.price} gold.`;
    } else {
      inv.take(row.key); inv.add('gold', row.price);
      this.message = `Sold ${itemOf(row.key).name} for ${row.price} gold.`;
    }
  }

  render() {
    const rows = this.rows;
    this.focus = Math.min(this.focus, Math.max(0, rows.length - 1));
    this.el.querySelector('.greeting').textContent = this.message;
    this.el.querySelector('.tabs').innerHTML = ['Buy', 'Sell'].map((t, i) => `<span class="${i === this.tab ? 'on' : ''}">${t}</span>`).join('') +
      `<span class="gold-count"></span>`;
    this.el.querySelector('.gold-count').textContent = `${this.inventory.count('gold')} gold`;
    const list = this.el.querySelector('.inv-grid');
    list.innerHTML = '';
    if (!rows.length) list.innerHTML = `<div class="inv-empty">${this.tab ? 'You carry nothing they buy.' : 'Nothing for sale.'}</div>`;
    rows.forEach((r, i) => {
      const row = document.createElement('div');
      const afford = r.kind === 'sell' || !r.price || this.inventory.count('gold') >= r.price;
      row.className = `craft-row${i === this.focus ? ' focus' : ''}${afford ? '' : ' cannot'}`;
      const icon = r.kind === 'extra' ? (r.icon ? itemIcon(r.icon, this.tiles) : null) : itemIcon(r.key, this.tiles);
      if (icon) row.appendChild(icon);
      row.insertAdjacentHTML('beforeend', `<span class="label"></span><span class="price"></span>`);
      row.querySelector('.label').textContent = r.kind === 'extra' ? r.label : itemOf(r.key).name;
      row.querySelector('.price').textContent = r.price ? `${r.price} gold` : '';
      row.addEventListener('click', () => { this.focus = i; this.nav('confirm'); });
      list.appendChild(row);
    });
    list.querySelector('.focus')?.scrollIntoView({ block: 'nearest' });
    const detail = this.el.querySelector('.inv-detail'), r = rows[this.focus];
    detail.innerHTML = '';
    if (r && r.kind !== 'extra') {
      const icon = itemIcon(r.key, this.tiles);
      if (icon) detail.appendChild(icon);
      detail.insertAdjacentHTML('beforeend', '<div class="name"></div><div class="sub"></div>');
      detail.querySelector('.name').textContent = itemOf(r.key).name;
      detail.querySelector('.sub').textContent = `${r.kind === 'buy' ? 'Costs' : 'Pays'} ${r.price} gold  ·  you have ${this.inventory.count(r.key)}`;
    }
    this.screens.updatePrompts();
  }

  prompts(input) {
    return [[input.label('confirm'), this.tab ? 'Sell one' : 'Buy one'], [input.label('tabs'), 'Buy / Sell'], [input.label('back'), 'Leave']];
  }
}
