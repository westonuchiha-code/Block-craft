// Player settings, kept in this browser (or the desktop app) between sessions.
//
// The defaults assume a modern gaming PC (a GeForce RTX 3070 class card) on a large 4K screen: the picture is drawn at the
// screen's full resolution, with anti-aliasing, and the world is visible to 192 blocks. Everything can be lowered.

const STORE_KEY = 'blockcraft.settings';

export const SETTINGS = {
  // graphics
  preset:           { label: 'Graphics', default: 'high', options: [{ value: 'high', label: 'High' }, { value: 'ultra', label: 'Ultra' }, { value: 'custom', label: 'Custom' }] },
  renderDistance:   { label: 'View distance', default: 12, min: 4, max: 32, step: 1, format: v => `${v} chunks (${v * 16} blocks)` },
  renderScale:      { label: 'Resolution', default: 1, min: 0.5, max: 2, step: 0.125, format: v => (v === 1 ? 'Native (100%)' : `${Math.round(v * 100)}%`) },
  shadows:          { label: 'Shadows', default: 'high', options: [{ value: 'off', label: 'Off' }, { value: 'high', label: 'High' }, { value: 'ultra', label: 'Ultra (sharper, further)' }] },
  distantLand:      { label: 'Distant land (beyond the view distance)', default: true },
  clouds:           { label: 'Clouds', default: true },
  fov:              { label: 'Field of view', default: 75, min: 55, max: 105, step: 1, format: v => `${v}°` },
  // menus and controls
  uiScale:          { label: 'Menu and HUD size', default: 1, min: 0.7, max: 1.6, step: 0.05, format: v => `${Math.round(v * 100)}%` },
  stickSensitivity: { label: 'Controller look speed', default: 1, min: 0.3, max: 2.5, step: 0.05, format: v => `${Math.round(v * 100)}%` },
  mouseSensitivity: { label: 'Mouse look speed', default: 1, min: 0.2, max: 3, step: 0.05, format: v => `${Math.round(v * 100)}%` },
  invertY:          { label: 'Invert look up and down', default: false },
  viewBob:          { label: 'View bob while walking', default: true },
  showFps:          { label: 'Show frame rate', default: false },
};

/**
 * Graphics presets: choosing one sets these settings together; changing any of them afterwards makes the preset 'custom'.
 * High is the default and the least we aim for (sharp at 4K on a 3070-class card); Ultra looks further and sharper.
 */
export const PRESETS = {
  high:  { renderDistance: 12, shadows: 'high', distantLand: true, clouds: true },
  ultra: { renderDistance: 20, shadows: 'ultra', distantLand: true, clouds: true },
};
const PRESET_KEYS = new Set(Object.keys(PRESETS.high));

/** A setting changed: keep the preset and the settings it covers in step. */
export function settingChanged(settings, key) {
  if (key === 'preset' && PRESETS[settings.preset]) Object.assign(settings, PRESETS[settings.preset]);
  else if (PRESET_KEYS.has(key)) settings.preset = 'custom';
}

export function loadSettings() {
  const out = {};
  for (const [k, s] of Object.entries(SETTINGS)) out[k] = s.default;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    for (const [k, def] of Object.entries(SETTINGS)) {
      if (!(k in saved) || typeof saved[k] !== typeof out[k]) continue;
      if (def.options && !def.options.some(o => o.value === saved[k])) continue;    // a choice that no longer exists
      out[k] = saved[k];
    }
  } catch { /* no storage, or damaged: use the defaults */ }
  return out;
}

export function saveSettings(settings) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch { /* not stored; they still apply now */ }
}
