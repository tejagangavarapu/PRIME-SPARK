// PRIME SPARK - phone and tablet controls: joystick + buttons that press the normal game keys.
import { isTouch } from './settings.js';

const press = (type, code, key) => window.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true }));
const KEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ShiftLeft: 'Shift' };

export function setupTouch() {
  if (!isTouch) return;
  const style = document.createElement('style');
  style.textContent = `
    html, body, canvas { touch-action: none; -webkit-user-select: none; user-select: none; }
    .controls, #runButton, #partnerButton, #duelButton { display: none !important; }
    #touchUI { position: fixed; inset: 0; z-index: 6; pointer-events: none; display: none; }
    #touchUI.on { display: block; }
    #stick { position: absolute; left: max(22px, env(safe-area-inset-left)); bottom: max(26px, env(safe-area-inset-bottom)); width: 132px; height: 132px;
      border-radius: 50%; border: 2px solid #8cefff99; background: #04101b66; pointer-events: auto; touch-action: none; }
    #knob { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px; border-radius: 50%;
      background: radial-gradient(#e8fbff, #35dfff); box-shadow: 0 0 18px #35dfff; }
    .tBtn { position: absolute; border-radius: 50%; border: 2px solid #8cefffaa; background: #0b3a4d99; color: #fff;
      font: 800 11px Inter, sans-serif; letter-spacing: 1px; display: flex; align-items: center; justify-content: center;
      pointer-events: auto; touch-action: none; }
    .tBtn:active { background: #1fa6c9; box-shadow: 0 0 18px #35dfff; }`;
  document.head.appendChild(style);

  const ui = document.createElement('div');
  ui.id = 'touchUI';
  ui.innerHTML = '<div id="stick"><div id="knob"></div></div>';
  document.body.appendChild(ui);
  const stick = ui.querySelector('#stick'), knob = ui.querySelector('#knob');

  let held = new Set(), id = null;
  const apply = (want) => {
    Object.keys(KEYS).forEach((code) => {
      if (want.has(code) && !held.has(code)) press('keydown', code, KEYS[code]);
      if (!want.has(code) && held.has(code)) press('keyup', code, KEYS[code]);
    });
    held = want;
  };
  const drag = (e) => {
    const r = stick.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const len = Math.hypot(dx, dy), k = len > R ? R / len : 1;
    dx *= k; dy *= k;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / R, ny = dy / R, want = new Set();
    if (ny < -0.3) want.add('KeyW');
    if (ny > 0.3) want.add('KeyS');
    if (nx < -0.3) want.add('KeyA');
    if (nx > 0.3) want.add('KeyD');
    if (Math.hypot(nx, ny) > 0.95) want.add('ShiftLeft'); // push to the edge to run
    apply(want);
  };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); drag(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) drag(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; apply(new Set()); };
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);

  const button = (label, pos, size, code, key) => {
    const b = document.createElement('div');
    b.className = 'tBtn';
    b.textContent = label;
    b.style.cssText = `${pos};width:${size}px;height:${size}px`;
    b.addEventListener('pointerdown', (e) => { press('keydown', code, key); e.preventDefault(); });
    const up = () => press('keyup', code, key);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    ui.appendChild(b);
  };
  button('JUMP', 'right:26px;bottom:34px', 80, 'Space', ' ');
  button('PULSE', 'right:118px;bottom:26px', 68, 'KeyE', 'e');
  button('RUN', 'right:34px;bottom:128px', 56, 'KeyR', 'r');
  button('MAP', 'left:14px;top:14px', 48, 'KeyM', 'm');
  button('II', 'left:70px;top:14px', 48, 'Escape', 'Escape');

  // Full screen button, shown on menus and while playing
  const root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
  const goFull = () => {
    if (!request || isFull()) return;
    Promise.resolve(request.call(root)).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  };
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!installed) {
    const full = document.createElement('button');
    full.id = 'fullButton';
    full.textContent = 'FULL SCREEN';
    full.style.cssText = 'position:fixed;left:126px;top:20px;z-index:60;padding:10px 14px;border-radius:30px;border:2px solid #8cefffaa;background:#0b3a4dcc;color:#fff;font:800 11px Inter,sans-serif;letter-spacing:1px';
    full.addEventListener('click', () => {
      if (!request) return alert('For full screen on iPhone: tap Share, then Add to Home Screen, and open the game from that icon.');
      if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else goFull();
    });
    const label = () => { full.textContent = isFull() ? 'EXIT FULL' : 'FULL SCREEN'; };
    document.addEventListener('fullscreenchange', label);
    document.addEventListener('webkitfullscreenchange', label);
    document.body.appendChild(full);
  }
  ['startButton', 'endlessButton'].forEach((b) => document.getElementById(b)?.addEventListener('click', goFull));
  const meta = document.createElement('meta'); // iPhone: home screen icon opens without the browser bars
  meta.name = 'apple-mobile-web-app-capable';
  meta.content = 'yes';
  document.head.appendChild(meta);

  const screens = ['introScreen', 'startScreen', 'pauseScreen', 'levelScreen', 'overScreen', 'endScreen'];
  setInterval(() => {
    const menu = screens.some((s) => !document.getElementById(s)?.classList.contains('hidden')) || document.querySelector('canvas[style*="z-index: 50"]');
    ui.classList.toggle('on', !menu);
  }, 250);
}
