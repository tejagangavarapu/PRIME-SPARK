// PRIME SPARK - online play with team codes. Talks to server.js over a WebSocket.
import * as THREE from 'three';
import { makeRival } from './extras.js';

const NAME_KEY = 'primeSparkName', ROOM_KEY = 'primeSparkRoom';
const wsUrl = () => (location.protocol === 'https:' ? 'wss://' : 'ws://') + (location.port === '5173' ? `${location.hostname}:3000` : location.host) + '/ws';
const colorOf = (h) => new THREE.Color().setHSL(h / 8, 0.8, 0.65);

const CSS = `
#netOverlay { position: fixed; inset: 0; z-index: 70; display: none; align-items: center; justify-content: center; background: #020a12d9; font-family: 'Inter', sans-serif; color: #fff; pointer-events: auto; }
#netOverlay.open { display: flex; }
#netPanel { width: min(420px, 94vw); max-height: 92vh; overflow-y: auto; padding: 24px 26px; background: linear-gradient(#0b2233f2, #06121cf2); border: 2px solid #c9a75e; border-radius: 18px; text-align: center; box-shadow: 0 10px 50px #000c; }
#netPanel h2 { letter-spacing: 6px; font-size: 20px; text-shadow: 0 0 20px #35dfff; }
#netPanel p, #netStatus { font-size: 12px; color: #b9e9f7; margin: 10px 0; min-height: 16px; }
#netPanel input { width: 100%; padding: 11px 14px; margin: 6px 0; border-radius: 10px; border: 1px solid #8cefff88; background: #04101bcc; color: #fff; font: 700 14px 'Inter', sans-serif; text-align: center; letter-spacing: 2px; text-transform: none; }
#netPanel button { width: 100%; padding: 12px; margin: 6px 0; border: 1px solid #8cefff; border-radius: 30px; background: #0b3a4d99; color: #fff; font: 700 12px 'Inter', sans-serif; letter-spacing: 3px; cursor: pointer; }
#netPanel button:hover { background: #1b7894; }
#netCode { font-size: 40px; font-weight: 800; letter-spacing: 10px; color: #ffd88a; margin: 8px 0; user-select: text; }
#netList { text-align: left; font-size: 13px; margin: 10px 0; line-height: 1.9; }
#netHud { position: fixed; left: 18px; top: 18px; z-index: 4; display: none; pointer-events: none; color: #fff; font: 700 11px 'Inter', sans-serif; letter-spacing: 1.5px; line-height: 1.7; text-shadow: 0 0 8px #000; }
#netHud small { color: #ffd88a; letter-spacing: 3px; }`;

export function createNet(c) {
  const remotes = new Map();
  let ws = null, code = null, token = null, myId = null, roster = [], tries = 0, leaving = false, retry = null, sendT = 0, lastSent = null;
  const savedName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const overlay = document.createElement('div');
  overlay.id = 'netOverlay';
  overlay.innerHTML = `<div id="netPanel"><h2>ONLINE</h2>
    <div id="netStatus"></div>
    <div id="netHome"><input id="netName" maxlength="16" placeholder="Your name" />
      <button id="netCreate">CREATE ROOM</button><p>or join friends</p>
      <input id="netJoinCode" maxlength="5" placeholder="TEAM CODE" /><button id="netJoin">JOIN ROOM</button></div>
    <div id="netRoom" style="display:none"><p>Share this team code with friends (any device):</p><div id="netCode"></div>
      <button id="netCopy">COPY CODE</button><div id="netList"></div><button id="netLeave">LEAVE ROOM</button></div>
    <button id="netClose">CLOSE</button></div>`;
  document.body.appendChild(overlay);
  const hud = document.createElement('div');
  hud.id = 'netHud';
  document.body.appendChild(hud);
  const $ = (id) => overlay.querySelector('#' + id);
  $('netName').value = savedName();

  const setStatus = (text) => { $('netStatus').textContent = text; };
  const name = () => {
    const n = $('netName').value.trim().slice(0, 16) || 'Player';
    try { localStorage.setItem(NAME_KEY, n); } catch {}
    return n;
  };
  const say = (text) => c.say(text);
  const post = (obj) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  function drawRoster() {
    const inRoom = !!code;
    $('netHome').style.display = inRoom ? 'none' : 'block';
    $('netRoom').style.display = inRoom ? 'block' : 'none';
    hud.style.display = inRoom ? 'block' : 'none';
    if (!inRoom) return;
    $('netCode').textContent = code;
    const row = (p) => {
      const r = remotes.get(p.i), dot = `<span style="color:#${colorOf(p.h).getHexString()}">\u25CF</span>`;
      const where = r && r.lvl >= 0 && r.lvl !== c.level() ? ` (level ${r.lvl + 1})` : '';
      return `${dot} ${p.n.replace(/</g, '&lt;')}${p.i === myId ? ' (you)' : ''}${p.on ? '' : ' - reconnecting...'}${where}`;
    };
    $('netList').innerHTML = roster.map(row).join('<br>');
    hud.innerHTML = `<small>TEAM ${code} &nbsp; ${roster.length}/8</small><br>${roster.map(row).join('<br>')}`;
  }

  function addRemote(p) {
    const rival = makeRival(colorOf(p.h).getHex());
    rival.group.visible = false;
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    g.font = '700 30px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 8;
    g.fillText(p.n, 128, 42);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
    tag.scale.set(2.4, 0.6, 1);
    tag.position.y = 2.7;
    rival.group.add(tag);
    c.scene.add(rival.group);
    remotes.set(p.i, { rival, tag, lvl: -1, speed: 0, goal: null, prev: null });
  }
  function dropRemote(id) {
    const r = remotes.get(id);
    if (!r) return;
    c.scene.remove(r.rival.group);
    r.rival.group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    remotes.delete(id);
  }
  function applyRoster(list) {
    roster = list;
    const ids = new Set(list.map((p) => p.i));
    remotes.forEach((_, id) => { if (!ids.has(id)) dropRemote(id); });
    list.forEach((p) => { if (p.i !== myId && !remotes.has(p.i)) { addRemote(p); say(`${p.n} joined the team`); } });
    drawRoster();
  }
  function reset(text) {
    code = null; token = null; myId = null; roster = [];
    [...remotes.keys()].forEach(dropRemote);
    try { sessionStorage.removeItem(ROOM_KEY); } catch {}
    setStatus(text || '');
    drawRoster();
  }

  function handle(m) {
    if (m.t === 'ok') {
      code = m.code; token = m.token; myId = m.id;
      try { sessionStorage.setItem(ROOM_KEY, JSON.stringify({ code, token })); } catch {}
      setStatus('Connected. Your friends can join with the code.');
      applyRoster(m.players);
    } else if (m.t === 'err') {
      setStatus(m.msg);
      if (!code && ws) { leaving = true; ws.close(); }
    } else if (m.t === 'roster') applyRoster(m.players);
    else if (m.t === 'snap') {
      m.p.forEach((s) => {
        const r = remotes.get(s.i);
        if (!r) return;
        r.goal = s; r.lvl = s.l; r.moving = s.m;
        if (!r.prev) { r.rival.group.position.set(s.x, s.y, s.z); r.prev = true; }
      });
    }
  }

  function connect(first) {
    clearTimeout(retry);
    leaving = false;
    try { ws = new WebSocket(wsUrl()); } catch { return setStatus('Could not connect.'); }
    const mine = ws;
    setStatus('Connecting...');
    mine.onopen = () => { tries = 0; mine.send(JSON.stringify(first)); };
    mine.onmessage = (e) => { try { handle(JSON.parse(e.data)); } catch {} };
    mine.onclose = () => {
      if (ws === mine) ws = null;
      if (leaving) return;
      if (!code) return setStatus('Could not reach the game server. Is it running?');
      if (tries++ < 15) { setStatus('Connection lost. Reconnecting...'); retry = setTimeout(() => connect({ t: 'join', code, token, name: name() }), 2000); }
      else reset('Could not reconnect. Create or join a room again.');
    };
  }

  function leave() {
    leaving = true;
    post({ t: 'leave' });
    ws?.close();
    ws = null;
    reset('You left the room.');
  }

  const open = () => { overlay.classList.add('open'); drawRoster(); };
  const close = () => overlay.classList.remove('open');
  $('netCreate').onclick = () => { if (!ws) connect({ t: 'create', name: name() }); };
  $('netJoin').onclick = () => {
    const cd = $('netJoinCode').value.trim().toUpperCase();
    if (cd.length !== 5) return setStatus('The team code has 5 letters or numbers.');
    if (!ws) connect({ t: 'join', code: cd, name: name() });
  };
  $('netCopy').onclick = () => { navigator.clipboard?.writeText(code).then(() => setStatus('Code copied!'), () => {}); };
  $('netLeave').onclick = leave;
  $('netClose').onclick = close;
  overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) close(); });
  overlay.querySelectorAll('input').forEach((el) => el.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing must not move the character
    if (e.key === 'Escape') close();
    if (e.key === 'Enter') (el.id === 'netName' ? $('netCreate') : $('netJoin')).click();
  }));
  $('netJoinCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase(); });
  ['onlineButton', 'pauseOnlineButton'].forEach((id) => document.getElementById(id)?.addEventListener('click', open));

  try { // after a page refresh, slip back into the same room
    const saved = JSON.parse(sessionStorage.getItem(ROOM_KEY));
    if (saved?.code && saved?.token) { code = saved.code; token = saved.token; connect({ t: 'join', code, token, name: name() }); }
  } catch {}

  let hudT = 0;
  return {
    update(dt, time) {
      const me = c.local(), lvl = c.level();
      remotes.forEach((r) => {
        const g = r.rival.group;
        r.rival.group.visible = !!r.goal && r.lvl === lvl;
        if (!r.goal) return;
        const k = 1 - Math.exp(-12 * dt), prevX = g.position.x, prevZ = g.position.z;
        g.position.x += (r.goal.x - g.position.x) * k;
        g.position.y += (r.goal.y - g.position.y) * k;
        g.position.z += (r.goal.z - g.position.z) * k;
        g.rotation.y += Math.atan2(Math.sin(r.goal.r - g.rotation.y), Math.cos(r.goal.r - g.rotation.y)) * k;
        r.speed += ((Math.hypot(g.position.x - prevX, g.position.z - prevZ) / Math.max(dt, 0.001) > 0.8 ? 1 : 0) - r.speed) * Math.min(dt * 8, 1);
        r.rival.animate(time, r.speed);
      });
      hudT += dt;
      if (hudT > 1) { hudT = 0; if (code) drawRoster(); }
      sendT += dt;
      if (sendT < 0.083 || !code || !ws || ws.readyState !== 1 || c.state() !== 'playing') return;
      sendT = 0;
      const moved = !lastSent || Math.hypot(me.x - lastSent.x, me.z - lastSent.z) > 0.04;
      lastSent = { x: me.x, z: me.z };
      post({ t: 's', x: me.x, y: me.y, z: me.z, r: me.r, m: moved ? 1 : 0, l: lvl });
    }
  };
}
