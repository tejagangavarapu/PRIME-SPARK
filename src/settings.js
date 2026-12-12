// PRIME SPARK - settings (saved in the browser, so they stay after a refresh)

const KEY = 'primeSparkSettings';

export const isTouch = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
const lowMemory = (navigator.deviceMemory || 8) <= 4;

const DEFAULTS = {
  camSens: 1,      // overall camera speed
  mouseSens: 1,    // PC mouse
  touchSens: 1,    // phone / tablet finger drag
  invertY: false,
  smoothing: 0.88, // 0 = snappy camera, 1 = very smooth
  fov: 55,         // field of view in degrees
  quality: isTouch || lowMemory ? 'medium' : 'high',
  muted: false,
  music: 0.7,
  sfx: 0.8
};

const LIMITS = {
  camSens: [0.2, 3], mouseSens: [0.2, 3], touchSens: [0.2, 3],
  smoothing: [0, 1], fov: [40, 90], music: [0, 1], sfx: [0, 1]
};
const QUALITIES = ['low', 'medium', 'high', 'ultra'];

function clean(raw) {
  const out = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of Object.keys(DEFAULTS)) {
    const value = raw[key];
    if (key in LIMITS) {
      if (typeof value === 'number' && Number.isFinite(value)) out[key] = Math.min(Math.max(value, LIMITS[key][0]), LIMITS[key][1]);
    } else if (key === 'quality') {
      if (QUALITIES.includes(value)) out.quality = value;
    } else if (typeof value === 'boolean') out[key] = value;
  }
  return out;
}

let saved = null;
try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}

// Everything in the game reads these live values
export const settings = clean(saved);

const listeners = [];

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
  listeners.forEach((fn) => fn(settings));
}

// Runs fn now, and again every time a setting changes
export function onSettings(fn) {
  listeners.push(fn);
  fn(settings);
}

// ---------- The menu ----------

const css = `
#settingsOverlay { position: fixed; inset: 0; z-index: 70; display: none; align-items: center; justify-content: center;
  background: #020a12d9; font-family: 'Inter', sans-serif; color: #fff; pointer-events: auto; user-select: none; }
#settingsOverlay.open { display: flex; }
#settingsPanel { width: min(560px, 94vw); max-height: 92vh; overflow-y: auto; padding: 26px 30px 24px;
  background: linear-gradient(#0b2233f2, #06121cf2); border: 2px solid #c9a75e; border-radius: 18px;
  box-shadow: 0 10px 50px #000c, 0 0 40px #35dfff22; }
#settingsPanel h2 { font-size: 22px; letter-spacing: 6px; text-align: center; margin-bottom: 6px; text-shadow: 0 0 20px #35dfff; }
#settingsPanel h3 { margin: 20px 0 8px; font-size: 11px; letter-spacing: 4px; color: #ffd88a; border-bottom: 1px solid #c9a75e55; padding-bottom: 6px; }
.sRow { display: flex; align-items: center; gap: 14px; margin: 10px 0; font-size: 13px; }
.sRow > label { flex: 0 0 150px; color: #d3e6f2; }
.sRow input[type=range] { flex: 1; accent-color: #35dfff; height: 26px; min-width: 0; }
.sRow output { flex: 0 0 52px; text-align: right; font-variant-numeric: tabular-nums; color: #8cefff; font-weight: 700; }
.sRow input[type=checkbox] { width: 22px; height: 22px; accent-color: #35dfff; }
.sSeg { display: flex; gap: 6px; flex: 1; }
.sSeg button, .sBtns button { flex: 1; padding: 10px 6px; border: 1px solid #8cefff88; border-radius: 10px; background: #0b3a4d66;
  color: #fff; font: 700 11px 'Inter', sans-serif; letter-spacing: 1px; cursor: pointer; }
.sSeg button.on { background: #1fa6c9; border-color: #8cefff; box-shadow: 0 0 14px #35dfff88; }
.sBtns { display: flex; gap: 10px; margin-top: 22px; }
.sBtns button { padding: 13px 10px; font-size: 12px; letter-spacing: 3px; border-radius: 30px; }
.sBtns button:hover, .sSeg button:hover { background: #1b7894; }
.sNote { font-size: 11px; color: #8fb3c2; margin-top: 4px; line-height: 1.5; }
@media (max-width: 520px) { .sRow > label { flex-basis: 96px; font-size: 12px; } #settingsPanel { padding: 18px 16px; } }
`;

let overlay = null;
let refreshers = [];

function build() {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  overlay = document.createElement('div');
  overlay.id = 'settingsOverlay';
  const panel = document.createElement('div');
  panel.id = 'settingsPanel';
  overlay.appendChild(panel);
  panel.innerHTML = '<h2>SETTINGS</h2>';

  const heading = (text) => {
    const h = document.createElement('h3');
    h.textContent = text;
    panel.appendChild(h);
  };

  const slider = (label, key, step, format) => {
    const row = document.createElement('div');
    row.className = 'sRow';
    const [min, max] = LIMITS[key];
    const name = document.createElement('label');
    name.textContent = label;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step });
    const out = document.createElement('output');
    input.addEventListener('input', () => {
      settings[key] = Number(input.value);
      out.textContent = format(settings[key]);
      save();
    });
    const show = () => { input.value = settings[key]; out.textContent = format(settings[key]); };
    refreshers.push(show);
    row.append(name, input, out);
    panel.appendChild(row);
  };

  const toggle = (label, key) => {
    const row = document.createElement('div');
    row.className = 'sRow';
    const name = document.createElement('label');
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.addEventListener('change', () => { settings[key] = input.checked; save(); });
    refreshers.push(() => { input.checked = settings[key]; });
    row.append(name, input);
    panel.appendChild(row);
  };

  const percent = (v) => `${Math.round(v * 100)}%`;

  heading('CAMERA');
  slider('Camera sensitivity', 'camSens', 0.05, (v) => `${v.toFixed(2)}x`);
  slider('Mouse sensitivity (PC)', 'mouseSens', 0.05, (v) => `${v.toFixed(2)}x`);
  slider('Touch sensitivity (phone)', 'touchSens', 0.05, (v) => `${v.toFixed(2)}x`);
  toggle('Invert camera up/down', 'invertY');
  slider('Camera smoothing', 'smoothing', 0.01, percent);
  slider('Field of view', 'fov', 1, (v) => `${Math.round(v)}\u00b0`);

  heading('GRAPHICS');
  {
    const row = document.createElement('div');
    row.className = 'sRow';
    const name = document.createElement('label');
    name.textContent = 'Quality';
    const seg = document.createElement('div');
    seg.className = 'sSeg';
    const buttons = QUALITIES.map((q) => {
      const b = document.createElement('button');
      b.textContent = q.toUpperCase();
      b.addEventListener('click', () => { settings.quality = q; refreshers.forEach((fn) => fn()); save(); });
      seg.appendChild(b);
      return [q, b];
    });
    refreshers.push(() => buttons.forEach(([q, b]) => b.classList.toggle('on', settings.quality === q)));
    row.append(name, seg);
    panel.appendChild(row);
    const note = document.createElement('div');
    note.className = 'sNote';
    note.textContent = 'Low: fastest, for older phones. Medium: balanced. High: shadows and glow. Ultra: sharpest, needs a strong graphics card.';
    panel.appendChild(note);
  }

  heading('AUDIO');
  toggle('Mute everything', 'muted');
  slider('Music volume', 'music', 0.01, percent);
  slider('Sound effects volume', 'sfx', 0.01, percent);

  const buttons = document.createElement('div');
  buttons.className = 'sBtns';
  const reset = document.createElement('button');
  reset.textContent = 'RESET';
  reset.addEventListener('click', () => {
    Object.assign(settings, DEFAULTS);
    refreshers.forEach((fn) => fn());
    save();
  });
  const close = document.createElement('button');
  close.textContent = 'DONE';
  close.addEventListener('click', closeSettings);
  const replay = document.createElement('button');
  replay.textContent = 'TUTORIAL';
  replay.addEventListener('click', () => { closeSettings(); window.dispatchEvent(new Event('replayTutorial')); });
  buttons.append(replay, reset, close);
  panel.appendChild(buttons);

  overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) closeSettings(); });

  // While the menu is open it takes the keyboard, so Esc closes it instead of pausing or resuming the game
  window.addEventListener('keydown', (e) => {
    if (!overlay.classList.contains('open')) return;
    if (e.code === 'Escape') closeSettings();
    if (e.code !== 'Tab' && !e.code.startsWith('Arrow') && e.code !== 'Space' && e.code !== 'Enter') e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  document.body.appendChild(overlay);
}

export function openSettings() {
  if (!overlay) build();
  refreshers.forEach((fn) => fn());
  overlay.classList.add('open');
}

export function closeSettings() {
  overlay?.classList.remove('open');
}
