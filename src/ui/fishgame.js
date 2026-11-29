// The catch mini-game on screen (the game itself is CatchGame in play/fishing.js): a tall track at the right of the view with
// the catch zone (green while the fish is inside it), the fish's picture, the catch meter beside it, and the button to hold.
import { itemIcon } from './icons.js';

export class FishGameView {
  constructor(root, tiles) {
    this.tiles = tiles;
    this.el = document.createElement('div');
    this.el.id = 'fishGame';
    this.el.innerHTML = `<div class="fg-name"></div><div class="fg-body"><div class="fg-track"><div class="fg-zone"></div><div class="fg-fish"></div></div>
      <div class="fg-meter"><i></i></div></div><div class="fg-hint"></div>`;
    root.appendChild(this.el);
  }

  /** Start showing a catch (or hide it: null). */
  show(game, holdLabel) {
    this.el.classList.toggle('open', !!game);
    if (!game) return;
    this.el.querySelector('.fg-name').textContent = 'Something is on the line!';
    const fish = this.el.querySelector('.fg-fish');
    fish.innerHTML = '';
    const icon = itemIcon(`raw_${game.fish.key}`, this.tiles);
    if (icon) fish.appendChild(icon);
    this.el.querySelector('.fg-hint').innerHTML = `Hold <b>${holdLabel}</b> to lift the green bar. Keep the fish in it.`;
  }

  update(game) {
    if (!game) return;
    const zone = this.el.querySelector('.fg-zone'), fish = this.el.querySelector('.fg-fish');
    zone.style.bottom = `${game.zone * 100}%`;
    zone.style.height = `${game.zoneSize * 100}%`;
    zone.classList.toggle('on', game.inZone);
    fish.style.bottom = `calc(${game.fishAt * 100}% - 1.2em)`;
    const meter = this.el.querySelector('.fg-meter i');
    meter.style.height = `${Math.max(0, Math.min(1, game.progress)) * 100}%`;
    meter.style.background = `hsl(${Math.round(Math.min(1, game.progress) * 110)}, 70%, 50%)`;
  }
}
