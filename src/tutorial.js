// PRIME SPARK - first-time tutorial. One short step at a time, skippable, replayable from Settings.
import { isTouch } from './settings.js';

const DONE = 'primeSparkTutorialDone';
const STEPS = [
  { title: 'Welcome, Light Keeper', text: 'The world has fallen asleep. You are Aether, the first spark. Let us learn the basics.' },
  { title: 'Move', text: isTouch ? 'Drag the left joystick to walk. Push it to the edge to run.' : 'Press W A S D to walk.', event: 'move' },
  { title: 'Look around', text: isTouch ? 'Drag your finger on the right side of the screen.' : 'Click the game once, then move the mouse. Ctrl frees the mouse.', event: 'look' },
  { title: 'Jump', text: isTouch ? 'Tap JUMP.' : 'Press Space.', event: 'jump' },
  { title: 'Run', text: isTouch ? 'Tap RUN to switch running on or off.' : 'Hold Shift, or press R to switch running on or off.', event: 'run' },
  { title: 'Energy pulse', text: isTouch ? 'Tap PULSE.' : 'Press E or click.', extra: ' It wakes flowers and stones, and stuns shadows.', event: 'pulse' },
  { title: 'The map', text: isTouch ? 'Tap MAP.' : 'Press M.', extra: ' The gold star is your goal. Diamonds show flowers, stones and traps.', event: 'map' },
  { title: 'Danger', text: 'Red-eyed shadows chase you. Thorns and fire geysers hurt, a swinging blade guards the bridge, and falling off an island ends the run.' },
  { title: 'You are ready', text: 'Wake the world, one small spark at a time. Press Esc, then PLAY ONLINE, to team up with friends using a code.' }
];
const HINTS = ['Stuck? Press E near flowers and stones to awaken them.', 'Follow the gold star on the map.', 'Shadows are slower than you. Run, or stun them with a pulse.', 'Jump over thorns and fire geysers.'];

let step = -1, card, timer = null, lastAction = Date.now();
const seen = () => { try { return !!localStorage.getItem(DONE); } catch { return false; } };

function build() {
  const style = document.createElement('style');
  style.textContent = `
    #tutorial { position: fixed; left: 50%; top: 22%; transform: translateX(-50%); width: min(440px, 90vw); z-index: 8; display: none;
      padding: 16px 20px 14px; border: 2px solid #c9a75e; border-radius: 16px; background: #061722e6; color: #fff;
      font-family: 'Inter', sans-serif; text-align: center; box-shadow: 0 8px 40px #000a, 0 0 30px #35dfff22; pointer-events: auto; }
    #tutorial small { color: #ffd88a; letter-spacing: 3px; font-size: 10px; font-weight: 700; }
    #tutorial h3 { font-size: 20px; margin: 6px 0; letter-spacing: 2px; text-shadow: 0 0 16px #35dfff; }
    #tutorial p { color: #d3e6f2; font-size: 14px; line-height: 1.6; }
    #tutorial .tRow { display: flex; gap: 10px; justify-content: center; margin-top: 12px; }
    #tutorial button { padding: 9px 18px; border: 1px solid #8cefff; border-radius: 30px; background: #0b3a4d99; color: #fff; font: 700 11px 'Inter', sans-serif; letter-spacing: 2px; cursor: pointer; }
    #tutorial .tHint { font-size: 11px; color: #8fb3c2; margin-top: 8px; }
    #tutorial.ok { border-color: #6dffb0; }`;
  document.head.appendChild(style);
  card = document.createElement('div');
  card.id = 'tutorial';
  document.body.appendChild(card);
}

function render() {
  const s = STEPS[step];
  card.className = '';
  card.style.display = 'block';
  card.innerHTML = `<small>STEP ${step + 1} OF ${STEPS.length}</small><h3>${s.title}</h3><p>${s.text}${s.extra || ''}</p>
    <div class="tRow">${s.event ? '' : '<button id="tNext">NEXT</button>'}<button id="tSkip">SKIP TUTORIAL</button></div>
    <div class="tHint">${isTouch ? '' : 'Press T to skip'}</div>`;
  card.querySelector('#tSkip').onclick = finish;
  const next = card.querySelector('#tNext');
  if (next) next.onclick = advance;
  clearTimeout(timer);
  if (!s.event) timer = setTimeout(advance, 9000);
}

function advance() {
  clearTimeout(timer);
  if (step < 0) return;
  step++;
  if (step >= STEPS.length) finish(); else render();
}

function finish() {
  clearTimeout(timer);
  step = -1;
  card.style.display = 'none';
  try { localStorage.setItem(DONE, '1'); } catch {}
}

function signal(name) {
  lastAction = Date.now();
  if (step < 0 || STEPS[step].event !== name) return;
  card.classList.add('ok');
  card.querySelector('h3').textContent = 'Nice!';
  clearTimeout(timer);
  timer = setTimeout(advance, 700);
}

export function startTutorial(from = 0) {
  if (!card) build();
  step = from;
  render();
}

export function setupTutorial() {
  build();
  const screens = ['introScreen', 'startScreen', 'pauseScreen', 'levelScreen', 'overScreen', 'endScreen'];
  const menuOpen = () => screens.some((s) => !document.getElementById(s)?.classList.contains('hidden'));
  ['startButton', 'endlessButton'].forEach((id) => document.getElementById(id)?.addEventListener('click', () => {
    if (!seen()) setTimeout(() => startTutorial(0), 1200);
  }));
  window.addEventListener('replayTutorial', () => startTutorial(0));
  window.addEventListener('keydown', (e) => {
    if (/^(KeyW|KeyA|KeyS|KeyD|Arrow\w+)$/.test(e.code)) signal('move');
    if (e.code === 'Space') signal('jump');
    if (/^(ShiftLeft|ShiftRight|KeyR)$/.test(e.code)) signal('run');
    if (e.code === 'KeyE') signal('pulse');
    if (e.code === 'KeyM') signal('map');
    if (e.code === 'KeyT' && step >= 0) finish();
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' ? e.target.tagName === 'CANVAS' : document.pointerLockElement && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) signal('look');
  });
  window.addEventListener('pointerdown', (e) => { if (document.pointerLockElement && e.target.tagName === 'CANVAS') signal('pulse'); });
  setInterval(() => {
    if (step >= 0) card.style.display = menuOpen() ? 'none' : 'block';
    else if (seen() && !menuOpen() && Date.now() - lastAction > 40000 && document.querySelector('#startScreen.hidden')) {
      lastAction = Date.now();
      card.className = '';
      card.innerHTML = `<small>HINT</small><p>${HINTS[Math.floor(Math.random() * HINTS.length)]}</p>`;
      card.style.display = 'block';
      setTimeout(() => { if (step < 0) card.style.display = 'none'; }, 6000);
    }
  }, 400);
}
