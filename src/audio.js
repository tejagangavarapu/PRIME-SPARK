// PRIME SPARK - audio: original music and sound effects, all made with code (no audio files).
// The browser only allows sound after the player clicks or presses a key, so everything
// starts on the first click/keypress.

import { settings, onSettings } from './settings.js';

const AudioCtx = window.AudioContext || window.webkitAudioContext;

let ctx = null;
let master, musicIn, musicFilter, musicBus, sfxBus, noiseBuf;
let mVerb, sVerb; // reverb inputs for music and for effects
const layer = {}; // pad, arp, drums, tension buses
let ambience = null;
let timer = null;

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const midi = (m) => 440 * 2 ** ((m - 69) / 12);

// ============================================
// MUSIC THEMES - one per world
// ============================================

const THEMES = [
  // story worlds
  { name: 'Ashen Reach', root: 45, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4], tempo: 58, pad: 'sawtooth', padCut: 650, arp: 'triangle', arpOdds: 0.3, drum: 0.6 },
  { name: 'Mistwater Vale', root: 50, scale: [0, 2, 3, 5, 7, 9, 10], prog: [0, 3, 5, 4], tempo: 66, pad: 'sawtooth', padCut: 900, arp: 'triangle', arpOdds: 0.45, drum: 0.7 },
  { name: 'Elderroot Crown', root: 48, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 4, 5, 3], tempo: 72, pad: 'triangle', padCut: 1500, arp: 'sine', arpOdds: 0.55, drum: 0.8 },
  // endless worlds
  { name: 'Emerald Forest', root: 52, scale: [0, 2, 4, 7, 9], prog: [0, 2, 3, 1], tempo: 76, pad: 'triangle', padCut: 1400, arp: 'sine', arpOdds: 0.6, drum: 0.8 },
  { name: 'Blossom Valley', root: 50, scale: [0, 2, 3, 7, 8], prog: [0, 3, 2, 4], tempo: 70, pad: 'triangle', padCut: 1800, arp: 'triangle', arpOdds: 0.55, drum: 0.7 },
  { name: 'Golden Highlands', root: 55, scale: [0, 2, 4, 5, 7, 9, 10], prog: [0, 6, 3, 4], tempo: 84, pad: 'sawtooth', padCut: 1300, arp: 'triangle', arpOdds: 0.6, drum: 1 },
  { name: 'Crystal Snow', root: 57, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 2, 4, 2], tempo: 60, pad: 'sine', padCut: 2600, arp: 'sine', arpOdds: 0.5, drum: 0.5 },
  { name: 'Violet Dream', root: 47, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 1, 4, 0], tempo: 68, pad: 'sawtooth', padCut: 800, arp: 'triangle', arpOdds: 0.5, drum: 0.9 }
];

// How loud each layer is in each mood
const MOODS = {
  menu: { pad: 0.9, arp: 0.35, drums: 0, tension: 0, tempo: 1, cut: 2400 },
  explore: { pad: 0.8, arp: 0.7, drums: 0, tension: 0, tempo: 1, cut: 7000 },
  action: { pad: 0.55, arp: 1, drums: 1, tension: 0.8, tempo: 1.22, cut: 9000 },
  victory: { pad: 1, arp: 0.9, drums: 0, tension: 0, tempo: 1, cut: 9000 },
  calm: { pad: 0.6, arp: 0.12, drums: 0, tension: 0, tempo: 1, cut: 500 },
  silent: { pad: 0, arp: 0, drums: 0, tension: 0, tempo: 1, cut: 800 }
};

let themeIndex = 0;
let pendingTheme = 0;
let moodName = 'menu';
let mood = MOODS.menu;
let tempoNow = 1;
let nextTime = 0;
let step = 0;
let tension = null;
let introOn = false;

function note(theme, degree, octave = 0) {
  const n = theme.scale.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return midi(theme.root + theme.scale[idx] + 12 * (oct + octave));
}

// ============================================
// SMALL SOUND BUILDING BLOCKS
// ============================================

function makeReverb(seconds) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, length, rate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.6;
  }
  const convolver = ctx.createConvolver();
  convolver.buffer = buffer;
  return convolver;
}

// One tone with a volume envelope. Returns nothing - it cleans itself up.
function tone({ type = 'sine', freq, to = null, t = ctx.currentTime, attack = 0.01, dur = 0.3, vol = 0.2,
  bus = sfxBus, send = 0, filter = null, detune = 0 }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = osc;
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = filter.type || 'lowpass';
    f.frequency.value = filter.freq;
    f.Q.value = filter.q || 0.7;
    osc.connect(f);
    out = f;
  }
  out.connect(gain);
  gain.connect(bus);
  if (send > 0) {
    const s = ctx.createGain();
    s.gain.value = send;
    gain.connect(s);
    s.connect(bus === sfxBus ? sVerb : mVerb);
  }
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

// A burst of filtered noise (footsteps, whooshes, thumps)
function noise({ t = ctx.currentTime, dur = 0.1, vol = 0.2, type = 'bandpass', freq = 1000, to = null, q = 1, attack = 0.004, bus = sfxBus }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(Math.max(to, 20), t + dur);
  f.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(gain);
  gain.connect(bus);
  src.start(t, rnd(0, 1.5));
  src.stop(t + dur + 0.05);
}

function bell(freq, t, vol = 0.06, dur = 2.4, bus = layer.arp, send = 0.8) {
  tone({ freq, t, dur, vol, attack: 0.005, bus, send });
  tone({ freq: freq * 2.01, t, dur: dur * 0.6, vol: vol * 0.35, attack: 0.005, bus, send });
  tone({ freq: freq * 3.99, t, dur: dur * 0.25, vol: vol * 0.15, attack: 0.005, bus, send });
}

// ============================================
// MUSIC SCHEDULER
// ============================================

const stepLength = () => 60 / (THEMES[themeIndex].tempo * tempoNow) / 4;

function playStep(s, t) {
  const pos = s % 16;
  if (pos === 0 && pendingTheme !== themeIndex) { // change worlds on a bar line so it sounds natural
    themeIndex = pendingTheme;
    retuneTension();
    noise({ t, dur: 1.6, vol: 0.12, type: 'bandpass', freq: 300, to: 4000, q: 0.8, bus: layer.pad });
  }
  const theme = THEMES[themeIndex];
  const bar = Math.floor(s / 16) % theme.prog.length;
  const root = theme.prog[bar];
  const sl = stepLength();
  const active = mood.pad + mood.arp > 0.05;
  if (!active) return;

  if (pos === 0) {
    const length = sl * 16;
    [0, 2, 4].forEach((offset, i) => {
      const f = note(theme, root + offset, 1);
      [-7, 7].forEach((d) => tone({
        type: theme.pad, freq: f, t, attack: 1.4, dur: length * 1.15, vol: 0.05 - i * 0.008,
        bus: layer.pad, detune: d, filter: { freq: theme.padCut, q: 0.5 }, send: 0.35
      }));
    });
    tone({ type: 'sine', freq: note(theme, root, -1), t, attack: 0.6, dur: length * 1.05, vol: 0.22, bus: layer.pad });
  }

  // plucked arpeggio
  const arpEvery = moodName === 'action' ? 1 : moodName === 'menu' || moodName === 'calm' ? 4 : 2;
  if (mood.arp > 0.05 && pos % arpEvery === 0 && Math.random() < theme.arpOdds + (moodName === 'action' ? 0.3 : 0)) {
    const pattern = [0, 2, 4, 7, 4, 2, 5, 3];
    const degree = root + pattern[(s >> (arpEvery > 1 ? 1 : 0)) % pattern.length];
    tone({
      type: theme.arp, freq: note(theme, degree, moodName === 'action' ? 1 : 2), t, attack: 0.004, dur: 0.55, vol: 0.075,
      bus: layer.arp, filter: { freq: 3200, q: 0.4 }, send: 0.5
    });
  }

  // slow bell melody
  if ((pos === 0 || pos === 8) && mood.arp > 0.05 && moodName !== 'action' && Math.random() < (moodName === 'victory' ? 0.9 : 0.5)) {
    bell(note(theme, root + [0, 2, 4, 5, 7][Math.floor(Math.random() * 5)], 3), t);
  }

  // pulsing bass in action
  if (moodName === 'action' && pos % 2 === 0) {
    tone({ type: 'sawtooth', freq: note(theme, root, -1), t, attack: 0.005, dur: sl * 1.8, vol: 0.1, bus: layer.arp, filter: { freq: 380, q: 1 } });
  }

  // war drums
  if (mood.drums > 0.05) {
    const v = theme.drum * mood.drums;
    if (pos === 0 || pos === 10 || (pos === 6 && bar % 2)) {
      tone({ freq: 130, to: 40, t, dur: 0.5, vol: 0.5 * v, attack: 0.003, bus: layer.drums });
      noise({ t, dur: 0.12, vol: 0.25 * v, type: 'lowpass', freq: 500, bus: layer.drums });
    }
    if (pos === 4 || pos === 12) {
      tone({ freq: 220, to: 110, t, dur: 0.3, vol: 0.22 * v, attack: 0.003, bus: layer.drums });
      noise({ t, dur: 0.16, vol: 0.2 * v, type: 'bandpass', freq: 1800, q: 0.7, bus: layer.drums });
    }
    if (bar === theme.prog.length - 1 && pos >= 12) {
      tone({ freq: 160 - (pos - 12) * 15, to: 70, t, dur: 0.2, vol: 0.2 * v, attack: 0.003, bus: layer.drums });
    }
  }
}

function scheduler() {
  if (!ctx || ctx.state !== 'running') return;
  tempoNow += (mood.tempo - tempoNow) * 0.08;
  while (nextTime < ctx.currentTime + 0.3) {
    playStep(step, nextTime);
    nextTime += stepLength();
    step += 1;
  }
}

function retuneTension() {
  if (!tension) return;
  const theme = THEMES[themeIndex];
  const now = ctx.currentTime;
  tension.a.frequency.setTargetAtTime(midi(theme.root), now, 0.4);
  tension.b.frequency.setTargetAtTime(midi(theme.root + 6) * 0.5, now, 0.4);
}

function setMood(name) {
  if (name === moodName) return;
  const previous = moodName;
  moodName = name;
  mood = MOODS[name];
  const now = ctx.currentTime;
  layer.pad.gain.setTargetAtTime(mood.pad, now, 1.2);
  layer.arp.gain.setTargetAtTime(mood.arp, now, 0.9);
  layer.drums.gain.setTargetAtTime(mood.drums, now, 0.25);
  layer.tension.gain.setTargetAtTime(mood.tension * 0.05, now, 0.6);
  musicFilter.frequency.setTargetAtTime(mood.cut, now, 0.5);
  if (name === 'action' && previous !== 'action') { // danger sting
    tone({ freq: 70, to: 35, dur: 1.2, vol: 0.4, attack: 0.01, bus: layer.drums });
    noise({ dur: 1, vol: 0.15, type: 'bandpass', freq: 200, to: 3000, q: 1, bus: layer.drums });
  }
}

// ============================================
// SOUND EFFECTS
// ============================================

const EFFECTS = {
  ui: () => tone({ freq: 760, to: 1180, dur: 0.09, vol: 0.09, attack: 0.004 }),
  uiHover: () => tone({ freq: 1500, dur: 0.03, vol: 0.025, attack: 0.002 }),

  step: ({ run, green }) => {
    const t = ctx.currentTime;
    noise({ t, dur: run ? 0.08 : 0.1, vol: run ? 0.16 : 0.11, type: 'bandpass', freq: (green ? 380 : 900) * rnd(0.85, 1.2), q: 0.9 });
    noise({ t, dur: 0.05, vol: green ? 0.05 : 0.09, type: 'highpass', freq: green ? 3200 : 1800 });
    tone({ freq: rnd(80, 100), to: 50, dur: 0.1, vol: 0.07, attack: 0.002 });
  },
  jump: () => {
    tone({ freq: 230, to: 560, dur: 0.2, vol: 0.14, attack: 0.01 });
    noise({ dur: 0.22, vol: 0.07, type: 'bandpass', freq: 500, to: 2200, q: 0.6 });
  },
  land: () => {
    tone({ freq: 95, to: 45, dur: 0.2, vol: 0.32, attack: 0.003 });
    noise({ dur: 0.14, vol: 0.18, type: 'lowpass', freq: 600 });
  },
  pulse: () => {
    const t = ctx.currentTime;
    tone({ freq: 160, to: 900, dur: 0.55, vol: 0.2, attack: 0.02, send: 0.5 });
    tone({ freq: 70, to: 35, dur: 0.6, vol: 0.3, attack: 0.01 });
    noise({ dur: 0.7, vol: 0.12, type: 'bandpass', freq: 400, to: 5000, q: 0.7 });
    [1, 1.5, 2, 3].forEach((r, i) => tone({ freq: 520 * r, t: t + 0.05 + i * 0.04, dur: 1.4, vol: 0.05, send: 0.8 }));
  },
  bolt: () => {
    tone({ type: 'sawtooth', freq: 1000, to: 220, dur: 0.14, vol: 0.09, attack: 0.003, filter: { freq: 3000 } });
    noise({ dur: 0.1, vol: 0.06, type: 'highpass', freq: 3000 });
  },
  hit: () => {
    noise({ dur: 0.15, vol: 0.25, type: 'bandpass', freq: 1400, q: 0.6 });
    tone({ freq: 320, to: 70, dur: 0.2, vol: 0.25, attack: 0.002 });
  },
  flower: () => {
    const t = ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => bell(f, t + i * 0.09, 0.07, 1.8, sfxBus, 0.8));
    noise({ t, dur: 0.5, vol: 0.05, type: 'highpass', freq: 4500 });
  },
  stone: () => {
    const t = ctx.currentTime;
    tone({ freq: 98, dur: 2, vol: 0.3, attack: 0.05, send: 0.7 });
    tone({ freq: 147, dur: 1.6, vol: 0.14, attack: 0.1, send: 0.7 });
    bell(440, t + 0.1, 0.1, 2.4, sfxBus, 0.9);
    noise({ t, dur: 0.9, vol: 0.1, type: 'lowpass', freq: 300 });
  },
  bridge: () => {
    const t = ctx.currentTime;
    for (let i = 0; i < 9; i++) {
      noise({ t: t + i * 0.09, dur: 0.07, vol: 0.18, type: 'bandpass', freq: 450 + i * 40, q: 1.4 });
      tone({ freq: 180 + i * 18, to: 120, t: t + i * 0.09, dur: 0.1, vol: 0.14, attack: 0.002 });
    }
    noise({ t, dur: 1.2, vol: 0.1, type: 'bandpass', freq: 300, to: 2500, q: 0.6 });
    tone({ freq: 261, to: 523, t: t + 0.7, dur: 1, vol: 0.1, attack: 0.1, send: 0.7 });
  },
  water: () => {
    const t = ctx.currentTime;
    noise({ t, dur: 2.2, vol: 0.22, type: 'bandpass', freq: 600, to: 1600, q: 0.5, attack: 0.5 });
    for (let i = 0; i < 8; i++) tone({ freq: rnd(900, 2200), t: t + i * 0.14, dur: 0.25, vol: 0.04, send: 0.6 });
  },
  heart: () => {
    const t = ctx.currentTime;
    [0, 0.22].forEach((d) => tone({ freq: 70, to: 38, t: t + d, dur: 0.35, vol: 0.45, attack: 0.005 }));
    bell(330, t + 0.1, 0.07, 2, sfxBus, 0.9);
  },
  objective: () => {
    const t = ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', freq: f, t: t + i * 0.08, dur: 1.4, vol: 0.1, send: 0.6 }));
    tone({ freq: 131, dur: 1.5, vol: 0.2, attack: 0.02 });
  },
  collect: () => {
    const t = ctx.currentTime;
    [1319, 1760].forEach((f, i) => tone({ freq: f, t: t + i * 0.07, dur: 0.5, vol: 0.09, send: 0.5 }));
  },
  unlock: () => {
    const t = ctx.currentTime;
    [261, 329, 392, 523, 659].forEach((f, i) => {
      tone({ freq: f, t, dur: 3, vol: 0.07, attack: 0.9, send: 0.9, detune: i % 2 ? 6 : -6 });
      tone({ type: 'triangle', freq: f * 2, t: t + 0.3, dur: 2.5, vol: 0.04, attack: 0.8, send: 0.9 });
    });
    [1047, 1319, 1568, 2093].forEach((f, i) => bell(f, t + 0.8 + i * 0.12, 0.06, 2.6, sfxBus, 0.9));
    tone({ freq: 65, to: 98, dur: 2.5, vol: 0.3, attack: 0.2 });
  },
  fanfare: () => {
    const t = ctx.currentTime;
    [[392, 0], [494, 0.18], [587, 0.36], [784, 0.54]].forEach(([f, d]) => {
      tone({ type: 'sawtooth', freq: f, t: t + d, dur: 1.6, vol: 0.07, attack: 0.04, filter: { freq: 1800 }, send: 0.6 });
      tone({ type: 'sawtooth', freq: f / 2, t: t + d, dur: 1.6, vol: 0.05, attack: 0.04, filter: { freq: 900 }, send: 0.6 });
    });
    tone({ freq: 90, to: 45, t: t + 0.54, dur: 1, vol: 0.4, attack: 0.004 });
  },
  hurt: () => {
    tone({ freq: 220, to: 55, dur: 0.4, vol: 0.3, attack: 0.004 });
    tone({ type: 'sawtooth', freq: 140, to: 100, dur: 0.35, vol: 0.1, filter: { freq: 600 } });
    noise({ dur: 0.25, vol: 0.25, type: 'lowpass', freq: 1200 });
  },
  gameover: () => {
    const t = ctx.currentTime;
    [392, 330, 262, 196].forEach((f, i) => tone({ type: 'sawtooth', freq: f, t: t + i * 0.3, dur: 1.2, vol: 0.08, attack: 0.03, filter: { freq: 700 }, send: 0.8 }));
    tone({ freq: 60, to: 30, t: t + 0.9, dur: 2, vol: 0.45, attack: 0.02 });
  },
  detect: (distance = 10) => { // a shadow noticed you
    const v = clamp(1.2 - distance / 14, 0.25, 1);
    tone({ type: 'sawtooth', freq: 110, to: 48, dur: 0.8, vol: 0.2 * v, attack: 0.03, filter: { freq: 450, q: 2 } });
    tone({ type: 'sawtooth', freq: 190, to: 90, dur: 0.6, vol: 0.08 * v, attack: 0.03, filter: { freq: 700, q: 3 } });
    tone({ type: 'square', freq: 1480, to: 1400, dur: 0.18, vol: 0.05 * v, attack: 0.005 });
    tone({ type: 'square', freq: 1568, to: 1480, t: ctx.currentTime + 0.12, dur: 0.18, vol: 0.05 * v, attack: 0.005 });
  },
  growl: (distance = 10) => {
    const v = clamp(1.1 - distance / 18, 0.1, 0.8);
    tone({ type: 'sawtooth', freq: rnd(70, 95), to: 45, dur: 0.9, vol: 0.14 * v, attack: 0.1, filter: { freq: 350, q: 2 } });
    noise({ dur: 0.7, vol: 0.05 * v, type: 'bandpass', freq: 250, q: 1.5, attack: 0.1 });
  },
  stun: () => {
    noise({ dur: 0.35, vol: 0.2, type: 'bandpass', freq: 3000, to: 300, q: 0.6 });
    tone({ freq: 500, to: 80, dur: 0.4, vol: 0.2, attack: 0.003 });
  },
  beat: () => { // heartbeat when a shadow is very close
    const t = ctx.currentTime;
    [0, 0.14].forEach((d) => tone({ freq: 62, to: 40, t: t + d, dur: 0.22, vol: 0.28, attack: 0.004 }));
  },
  trap: () => {
    noise({ dur: 0.15, vol: 0.2, type: 'bandpass', freq: 2500, q: 1 });
    tone({ freq: 400, to: 150, dur: 0.15, vol: 0.12 });
  }
};

// ---- NEW SOUND PACK: glassy hologram sounds, and a scary set for the shadows ----
Object.assign(EFFECTS, {
  ui: () => {
    tone({ freq: 1250, dur: 0.07, vol: 0.07, attack: 0.003 });
    tone({ freq: 1870, t: ctx.currentTime + 0.05, dur: 0.1, vol: 0.06, attack: 0.003, send: 0.3 });
  },
  jump: () => {
    tone({ type: 'triangle', freq: 280, to: 760, dur: 0.17, vol: 0.12, attack: 0.004 });
    noise({ dur: 0.1, vol: 0.05, type: 'highpass', freq: 2500 });
  },
  pulse: () => {
    tone({ freq: 150, to: 55, dur: 0.55, vol: 0.38, attack: 0.004 });
    noise({ dur: 0.5, vol: 0.12, type: 'bandpass', freq: 400, to: 4500, q: 0.8, attack: 0.05 });
    [1320, 1760].forEach((f, k) => bell(f, ctx.currentTime + k * 0.06, 0.06, 1.4, sfxBus, 0.6));
  },
  hurt: () => {
    tone({ type: 'sawtooth', freq: 260, to: 50, dur: 0.5, vol: 0.2, attack: 0.003, filter: { freq: 900 } });
    tone({ freq: 90, to: 35, dur: 0.45, vol: 0.45, attack: 0.003 });
    noise({ dur: 0.3, vol: 0.3, type: 'lowpass', freq: 1800, to: 200 });
  },
  // ONLY when YOU damage a shadow: a crystal crack, a screech and a heavy thump
  enemyHit: () => {
    const t = ctx.currentTime;
    tone({ type: 'sawtooth', freq: 1100, to: 260, dur: 0.38, vol: 0.2, attack: 0.002, filter: { freq: 2600, q: 4 } });
    tone({ type: 'square', freq: 640, to: 160, dur: 0.22, vol: 0.09, attack: 0.002 });
    noise({ dur: 0.22, vol: 0.3, type: 'bandpass', freq: 2200, to: 500, q: 0.8 });
    tone({ freq: 110, to: 38, dur: 0.45, vol: 0.5, attack: 0.002 });
    [1760, 2349].forEach((f, k) => bell(f, t + k * 0.05, 0.07, 0.9, sfxBus, 0.5));
  },
  // a shadow sees you: a dissonant scream
  detect: (distance = 10) => {
    const v = clamp(1.25 - distance / 14, 0.3, 1);
    tone({ type: 'sawtooth', freq: 740, to: 1400, dur: 0.9, vol: 0.13 * v, attack: 0.05, filter: { type: 'bandpass', freq: 1800, q: 5 } });
    tone({ type: 'sawtooth', freq: 1048, to: 1980, dur: 0.9, vol: 0.09 * v, attack: 0.05, filter: { type: 'bandpass', freq: 2200, q: 5 } });
    tone({ type: 'sawtooth', freq: 100, to: 42, dur: 1, vol: 0.25 * v, attack: 0.03, filter: { freq: 400, q: 2 } });
    noise({ dur: 0.7, vol: 0.12 * v, type: 'highpass', freq: 4000, attack: 0.15 });
  },
  growl: (distance = 10) => {
    const v = clamp(1.2 - distance / 18, 0.15, 0.9);
    tone({ type: 'sawtooth', freq: rnd(55, 80), to: 32, dur: 1.3, vol: 0.2 * v, attack: 0.15, filter: { freq: 300, q: 3 } });
    noise({ dur: 1, vol: 0.08 * v, type: 'bandpass', freq: 180, to: 90, q: 2, attack: 0.2 });
  },
  whisper: (distance = 10) => {
    const v = clamp(1.1 - distance / 14, 0.15, 0.8);
    noise({ dur: 1.4, vol: 0.06 * v, type: 'bandpass', freq: rnd(2500, 4500), to: rnd(1500, 3500), q: 6, attack: 0.4 });
  },
  beat: () => {
    const t = ctx.currentTime;
    [0, 0.15].forEach((d) => tone({ freq: 58, to: 36, t: t + d, dur: 0.26, vol: 0.45, attack: 0.004 }));
  }
});

// ---- Opening film soundtrack, timed to the 10 second picture ----
function startIntro() {
  if (!ctx) return null;
  if (ctx.state === 'suspended') ctx.resume();
  introOn = true;
  const out = ctx.createGain();
  out.connect(sfxBus);
  const t0 = ctx.currentTime + 0.05, at = (s) => t0 + s;
  const T = (o, s) => tone({ bus: out, t: at(s), ...o });
  const N = (o, s) => noise({ bus: out, t: at(s), ...o });
  T({ freq: 55, to: 82, dur: 3.4, vol: 0.3, attack: 1.4 }, 0);
  [0.4, 0.9, 1.4].forEach((s) => T({ type: 'square', freq: 1400, dur: 0.05, vol: 0.04, attack: 0.003 }, s));
  N({ dur: 3.2, vol: 0.14, type: 'bandpass', freq: 300, to: 7000, q: 1.2, attack: 2.7 }, 1.2);
  T({ type: 'sawtooth', freq: 110, to: 880, dur: 3.3, vol: 0.07, attack: 2.8, filter: { freq: 1800 } }, 1.2);
  [0, 2, 4, 7, 9, 12, 14, 16, 19, 21].forEach((d, k) => bell(midi(69 + d), at(1.6 + k * 0.25), 0.05, 1.6, out, 0.7));
  T({ freq: 220, to: 440, dur: 1, vol: 0.1, attack: 0.5 }, 2.6);
  for (let k = 0; k < 40; k++) T({ freq: 900 + k * 35, dur: 0.03, vol: 0.035, attack: 0.002 }, 3.6 + k * 0.05);
  T({ freq: 70, to: 28, dur: 2.4, vol: 0.55, attack: 0.01 }, 5.6);
  N({ dur: 1.3, vol: 0.3, type: 'lowpass', freq: 1800, to: 100 }, 5.6);
  [0, 4, 7, 12].forEach((d) => bell(midi(76 + d), at(5.75), 0.05, 2.6, out, 0.8));
  for (let k = 0; k < 11; k++) {
    N({ dur: 0.06, vol: 0.1, type: 'highpass', freq: 2500 }, 6.2 + k * 0.12);
    T({ type: 'square', freq: 600 + (k % 4) * 200, dur: 0.05, vol: 0.05, attack: 0.002 }, 6.2 + k * 0.12);
  }
  [110, 165, 220, 262, 330].forEach((f) => T({ type: 'sawtooth', freq: f, dur: 3.2, vol: 0.05, attack: 0.7, filter: { freq: 900 }, send: 0.7 }, 6.8));
  [1320, 1760, 1976].forEach((f, k) => bell(f, at(8 + k * 0.15), 0.05, 1.8, out, 0.8));
  N({ dur: 0.8, vol: 0.15, type: 'bandpass', freq: 300, to: 8000, q: 1, attack: 0.75 }, 9.2);
  T({ freq: 60, to: 25, dur: 1.6, vol: 0.5, attack: 0.005 }, 9.95);
  N({ dur: 0.5, vol: 0.3, type: 'lowpass', freq: 3000, to: 200 }, 9.95);
  return () => {
    introOn = false;
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => out.disconnect(), 800);
  };
}

function sfx(name, arg) {
  if (!ctx || ctx.state !== 'running') return;
  const fn = EFFECTS[name];
  if (fn) fn(arg);
}

// ============================================
// SETUP
// ============================================

function applyVolumes() {
  if (!ctx) return;
  const now = ctx.currentTime;
  musicBus.gain.setTargetAtTime(settings.muted ? 0 : settings.music * 0.9, now, 0.08);
  sfxBus.gain.setTargetAtTime(settings.muted ? 0 : settings.sfx, now, 0.08);
}

function loopNoise(filterType, freq, q) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filterType;
  f.frequency.value = freq;
  f.Q.value = q;
  const mod = ctx.createGain();
  mod.gain.value = 1;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(f);
  f.connect(mod);
  mod.connect(gain);
  gain.connect(sfxBus);
  src.start();
  return { filter: f, gain, mod };
}

function lfo(rate, depth, param) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.value = rate;
  g.gain.value = depth;
  osc.connect(g);
  g.connect(param);
  osc.start();
}

function build() {
  ctx = new AudioCtx();

  master = ctx.createGain();
  master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  master.connect(comp);
  comp.connect(ctx.destination);

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  musicIn = ctx.createGain();
  musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = MOODS.menu.cut;
  musicBus = ctx.createGain();
  musicIn.connect(musicFilter);
  musicFilter.connect(musicBus);
  musicBus.connect(master);

  sfxBus = ctx.createGain();
  sfxBus.connect(master);

  mVerb = ctx.createGain();
  const mConv = makeReverb(3.2);
  mVerb.connect(mConv);
  mConv.connect(musicIn);
  sVerb = ctx.createGain();
  const sConv = makeReverb(2);
  sVerb.connect(sConv);
  sConv.connect(sfxBus);

  ['pad', 'arp', 'drums', 'tension'].forEach((name) => {
    layer[name] = ctx.createGain();
    layer[name].gain.value = 0;
    layer[name].connect(musicIn);
  });

  // low, uneasy drone used when enemies are near
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  lp.connect(layer.tension);
  tension = { a: ctx.createOscillator(), b: ctx.createOscillator() };
  tension.a.type = tension.b.type = 'sawtooth';
  tension.a.connect(lp);
  tension.b.connect(lp);
  tension.a.start();
  tension.b.start();
  lfo(0.2, 200, lp.frequency);
  retuneTension();

  // wind, water, leaves and the rumble of approaching shadows
  ambience = {
    wind: loopNoise('bandpass', 500, 0.6),
    water: loopNoise('bandpass', 900, 0.4),
    leaves: loopNoise('highpass', 3500, 0.5),
    rumble: loopNoise('lowpass', 140, 1)
  };
  lfo(0.13, 220, ambience.wind.filter.frequency);
  lfo(0.09, 0.3, ambience.wind.mod.gain);
  lfo(6.5, 0.4, ambience.leaves.mod.gain);

  applyVolumes();
  nextTime = ctx.currentTime + 0.2;
  timer = setInterval(scheduler, 90);
  setMood(moodName === 'menu' ? 'explore' : moodName); // force the layers to take their levels
  setMood('menu');
}

let started = false;

function start() {
  if (!AudioCtx) return;
  if (!ctx) build();
  else if (ctx.state === 'suspended') ctx.resume();
  started = true;
}

// Browsers block sound until the player does something - start on the first click, tap or key
['pointerdown', 'keydown', 'touchend'].forEach((name) => window.addEventListener(name, () => {
  if (!started || ctx?.state === 'suspended') start();
}, { passive: true, capture: true }));

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else ctx.resume();
});

onSettings(applyVolumes);

// Click and hover sounds for every button in the game
document.addEventListener('click', (e) => { if (e.target.closest?.('button')) sfx('ui'); }, true);
document.addEventListener('mouseover', (e) => {
  const b = e.target.closest?.('button');
  if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) sfx('uiHover');
}, true);

// ============================================
// PER-FRAME UPDATE (called by the game)
// ============================================

let stepTimer = 0;
let actionHold = 0;
let beatTimer = 0;
let growlTimer = 4;
let whisperTimer = 3;
let lastLife = 0;

function update(dt, i) {
  if (!ctx || ctx.state !== 'running') return;
  lastLife = i.life ?? 0;
  pendingTheme = clamp(Math.round(i.theme ?? 0), 0, THEMES.length - 1);

  let next = 'explore';
  if (i.state === 'intro' || i.state === 'menu') next = 'menu';
  else if (i.state === 'paused') next = 'calm';
  else if (i.state === 'over') next = 'silent';
  else if (i.state === 'level' || i.state === 'end') next = 'victory';
  else if (i.state === 'playing') {
    actionHold = i.chasing > 0 ? 3 : actionHold - dt;
    if (actionHold > 0) next = 'action';
  }
  if (introOn) next = 'silent'; // the opening film has its own soundtrack
  setMood(next);

  const playing = i.state === 'playing';
  const calm = i.state === 'paused' ? 0.35 : 1;
  const now = ctx.currentTime;
  const set = (node, value, speed = 0.4) => node.gain.gain.setTargetAtTime(value, now, speed);
  set(ambience.wind, clamp(i.wind ?? 0.3) * 0.11 * calm);
  set(ambience.water, clamp(i.water ?? 0) * 0.15 * calm);
  set(ambience.leaves, playing ? clamp(i.leaves ?? 0) * 0.05 : 0);
  const close = playing && i.nearest < 16 ? clamp(1 - i.nearest / 16) : 0;
  set(ambience.rumble, close * (i.chasing > 0 ? 0.28 : 0.1), 0.25);

  if (!playing) return;

  if (i.chasing > 0 && i.nearest < 6) { // heartbeat gets faster as the shadow gets closer
    beatTimer -= dt;
    if (beatTimer <= 0) {
      sfx('beat');
      beatTimer = 0.45 + i.nearest * 0.1;
    }
  }
  growlTimer -= dt;
  if (growlTimer <= 0) {
    growlTimer = rnd(5, 10);
    if (i.nearest < 18) sfx('growl', i.nearest);
  }
  whisperTimer -= dt;
  if (whisperTimer <= 0) {
    whisperTimer = rnd(3, 6);
    if (i.nearest < 14) sfx('whisper', i.nearest);
  }
}

function footsteps(dt, walking, running) {
  if (!walking) {
    stepTimer = 0.12;
    return;
  }
  stepTimer -= dt;
  if (stepTimer <= 0) {
    stepTimer = running ? 0.26 : 0.42;
    sfx('step', { run: running, green: lastLife > 0.45 });
  }
}

export const sound = {
  start,
  sfx,
  intro: startIntro,
  update,
  footsteps,
  get ctx() { return ctx; },
  get sfxBus() { return sfxBus; }
};
