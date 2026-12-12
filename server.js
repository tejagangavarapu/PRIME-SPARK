// PRIME SPARK - online server. Serves the built game AND runs the team-code rooms (WebSocket).
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const PORT = process.env.PORT || 3000, MAX = 8, GRACE = 30000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  let url = '/';
  try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch {}
  const file = path.normalize(path.join(root, url === '/' ? 'index.html' : url));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) {
      return fs.readFile(path.join(root, 'index.html'), (e2, page) => {
        if (e2) { res.writeHead(404); return res.end('Game not built yet. Run: npm run build'); }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(page);
      });
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
const rooms = new Map();
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => {
  let code;
  do { code = Array.from(crypto.randomBytes(5), (b) => ALPHA[b % ALPHA.length]).join(''); } while (rooms.has(code));
  return code;
};
const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || 'Player';
const num = (v, limit) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit ? v : null);
const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const roster = (room) => [...room.players.values()].map((p) => ({ i: p.id, n: p.name, h: p.hue, on: !!p.ws }));
const broadcast = (room) => { const msg = { t: 'roster', players: roster(room) }; room.players.forEach((p) => send(p.ws, msg)); };

function makePlayer(room, name) {
  const id = ++room.seq;
  const p = { id, token: crypto.randomBytes(12).toString('hex'), name: clean(name), hue: (id - 1) % 8, ws: null, st: null, dirty: false, offlineAt: 0 };
  room.players.set(id, p);
  return p;
}

wss.on('connection', (ws) => {
  let room = null, me = null, count = 0, windowStart = Date.now();
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  const enter = (r, p) => {
    room = r; me = p; p.ws = ws; p.offlineAt = 0;
    send(ws, { t: 'ok', code: r.code, id: p.id, token: p.token, max: MAX, players: roster(r) });
    broadcast(r);
  };
  const leave = () => {
    if (!room) return;
    room.players.delete(me.id);
    if (!room.players.size) rooms.delete(room.code); else broadcast(room);
    room = null; me = null;
  };

  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - windowStart > 1000) { windowStart = now; count = 0; }
    if (++count > 40) return; // too many messages per second
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;

    if (m.t === 'create' && !room) {
      if (rooms.size >= 500) return send(ws, { t: 'err', msg: 'Server is busy. Try again soon.' });
      const r = { code: newCode(), players: new Map(), seq: 0 };
      rooms.set(r.code, r);
      enter(r, makePlayer(r, m.name));
    } else if (m.t === 'join' && !room) {
      const r = rooms.get(String(m.code || '').toUpperCase());
      if (!r) return send(ws, { t: 'err', msg: 'Room not found. Check the team code.' });
      const old = m.token ? [...r.players.values()].find((p) => p.token === m.token) : null;
      if (old) { if (old.ws && old.ws !== ws) old.ws.close(); return enter(r, old); } // reconnect
      if (r.players.size >= MAX) return send(ws, { t: 'err', msg: 'Room is full.' });
      enter(r, makePlayer(r, m.name));
    } else if (m.t === 's' && me) {
      const x = num(m.x, 3000), y = num(m.y, 500), z = num(m.z, 3000), r = num(m.r, 10), l = num(m.l, 999);
      if ([x, y, z, r, l].includes(null)) return;
      me.st = { i: me.id, x, y, z, r, m: m.m ? 1 : 0, l: Math.floor(l) };
      me.dirty = true;
    } else if (m.t === 'leave') leave();
  });
  ws.on('close', () => { if (me && room) { me.ws = null; me.offlineAt = Date.now(); broadcast(room); } });
  ws.on('error', () => {});
});

setInterval(() => { // 10 position updates per second
  rooms.forEach((room, code) => {
    const now = Date.now();
    room.players.forEach((p, id) => { if (!p.ws && p.offlineAt && now - p.offlineAt > GRACE) { room.players.delete(id); broadcast(room); } });
    if (!room.players.size) return rooms.delete(code);
    if (![...room.players.values()].some((p) => p.dirty)) return;
    room.players.forEach((p) => {
      const others = [...room.players.values()].filter((o) => o !== p && o.st && o.ws).map((o) => o.st);
      if (others.length) send(p.ws, { t: 'snap', p: others });
    });
    room.players.forEach((p) => { p.dirty = false; });
  });
}, 100);

setInterval(() => wss.clients.forEach((ws) => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); }), 25000);

server.listen(PORT, () => console.log(`PRIME SPARK server on port ${PORT}`));
