import * as THREE from 'three';
import { makeRival } from './extras.js';

// Player 2 joins the SAME world (press J). Press K for a duel inside the world.
export function createPartner(c) {
  const rival = makeRival();
  rival.group.visible = false;
  c.scene.add(rival.group);
  const pos = rival.group.position, vel = new THREE.Vector3(), down = {};
  const geo = new THREE.SphereGeometry(0.26, 10, 8);
  const mats = [0x35e0ff, 0xff8a4a].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending }));
  const hp = [100, 100], score = [0, 0], cd = [0, 0];
  let bolts = [], vy = 0, speed = 0, face = 0;
  const me = { active: false, duel: false, pos, get x() { return pos.x; }, get z() { return pos.z; } };

  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:24px;top:20px;z-index:4;pointer-events:none;color:#fff;font:700 12px Inter,sans-serif;letter-spacing:2px;line-height:1.7;text-shadow:0 0 10px #000;display:none';
  document.body.appendChild(hud);
  const btnJoin = document.getElementById('partnerButton'), btnDuel = document.getElementById('duelButton');

  function refresh() {
    hud.style.display = me.active ? 'block' : 'none';
    btnJoin.textContent = `PLAYER 2: ${me.active ? 'ON' : 'OFF'} (J)`;
    btnJoin.classList.toggle('on', me.active);
    btnDuel.style.display = me.active ? 'block' : 'none';
    btnDuel.textContent = `DUEL: ${me.duel ? 'ON' : 'OFF'} (K)`;
    btnDuel.classList.toggle('on', me.duel);
    hud.innerHTML = me.duel
      ? `DUEL &nbsp; P1 ${Math.max(hp[0], 0)}% &nbsp; ${score[0]} - ${score[1]} &nbsp; P2 ${Math.max(hp[1], 0)}%<br><small>P1: F fire &nbsp; P2: ARROWS + ENTER &nbsp; first to 3</small>`
      : 'PLAYER 2 JOINED<br><small>P2: ARROWS move, ENTER fire (stuns shadows) &nbsp; P1: F fire &nbsp; K = duel</small>';
  }

  function place() {
    const s = c.spirit.position;
    for (let i = 0; i < 12; i++) {
      const a = i * 0.9, x = s.x + Math.cos(a) * 2.2, z = s.z + Math.sin(a) * 2.2;
      if (c.ground(x, z) && !c.solidAt(x, z)) { pos.set(x, 0, z); break; }
    }
    vy = 0; vel.set(0, 0, 0); pos.y = 0;
  }

  function join(on) {
    me.active = on;
    rival.group.visible = on;
    if (on) place(); else { me.duel = false; bolts.forEach((b) => c.scene.remove(b.mesh)); bolts = []; }
    refresh();
    c.say(on ? 'Player 2 joined the world!' : 'Player 2 left.');
  }

  function toggleDuel() {
    me.duel = !me.duel;
    hp[0] = hp[1] = 100;
    score[0] = score[1] = 0;
    refresh();
    c.say(me.duel ? 'DUEL! Hit your rival with light. First to 3 wins.' : 'Duel off. Work together!');
  }

  function lost(i) {
    if (me.duel) {
      score[1 - i]++;
      hp[0] = hp[1] = 100;
      const name = i ? 'PLAYER 1' : 'PLAYER 2';
      if (score[1 - i] >= 3) { c.say(`${name} WINS THE DUEL!`); score[0] = score[1] = 0; }
      else c.say(`${name} scores! ${score[0]} - ${score[1]}`);
      refresh();
    } else c.say('Player 2 is back beside you.');
    place();
  }

  function hit(i, dir) {
    hp[i] -= 20;
    if (i === 0) c.push(dir.x * 1.5, dir.z * 1.5); else vel.addScaledVector(dir, 9);
    c.onHit();
    if (hp[i] <= 0) lost(i); else refresh();
  }

  function fire(i) {
    if (cd[i] > 0) return;
    cd[i] = 0.5;
    const from = i ? pos : c.spirit.position, other = i ? c.spirit.position : pos;
    const dir = new THREE.Vector3(-Math.sin(c.yaw()), 0, -Math.cos(c.yaw()));
    if (me.duel) dir.set(other.x - from.x, 0, other.z - from.z);
    else {
      let best = 14;
      c.enemies.forEach((en) => {
        const d = Math.hypot(en.group.position.x - from.x, en.group.position.z - from.z);
        if (en.group.visible && d < best) { best = d; dir.set(en.group.position.x - from.x, 0, en.group.position.z - from.z); }
      });
    }
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    const mesh = new THREE.Mesh(geo, mats[i]);
    mesh.position.set(from.x + dir.x * 0.8, 1.2, from.z + dir.z * 0.8);
    c.scene.add(mesh);
    bolts.push({ mesh, dir, owner: i, life: 1.8 });
    if (i === 0) c.cast();
  }

  addEventListener('keydown', (e) => {
    down[e.code] = true;
    if (e.repeat || c.state() !== 'playing') return;
    if (e.code === 'KeyJ') join(!me.active);
    if (e.code === 'KeyK' && me.active) toggleDuel();
    if (e.code === 'KeyF' && me.active) fire(0);
  });
  addEventListener('keyup', (e) => { down[e.code] = false; });
  btnJoin.onclick = () => { if (c.state() === 'playing') join(!me.active); };
  btnDuel.onclick = () => { if (me.active) toggleDuel(); };

  me.update = (dt, time) => {
    if (!me.active || c.state() !== 'playing') return;
    cd[0] -= dt; cd[1] -= dt;
    const f = (down.ArrowUp ? 1 : 0) - (down.ArrowDown ? 1 : 0), s = (down.ArrowRight ? 1 : 0) - (down.ArrowLeft ? 1 : 0), yaw = c.yaw();
    let dx = -Math.sin(yaw) * f + Math.cos(yaw) * s, dz = -Math.cos(yaw) * f - Math.sin(yaw) * s;
    const len = Math.hypot(dx, dz), sp = c.spirit.position;
    if (down.Enter) fire(1);
    if (len > 0.01) {
      dx /= len; dz /= len;
      const nx = pos.x + dx * 5.5 * dt, nz = pos.z + dz * 5.5 * dt;
      if (!c.blocked(nx, pos.z, pos.x, pos.z)) pos.x = nx;
      if (!c.blocked(pos.x, nz, pos.x, pos.z)) pos.z = nz;
      face = Math.atan2(dx, dz);
    } else face = Math.atan2(sp.x - pos.x, sp.z - pos.z);
    pos.x += vel.x * dt; pos.z += vel.z * dt;
    vel.multiplyScalar(Math.exp(-6 * dt));
    if (c.ground(pos.x, pos.z) && pos.y >= 0) { pos.y = 0; vy = 0; } else { vy -= 25 * dt; pos.y += vy * dt; }
    if (pos.y < -9) lost(1);
    if (Math.hypot(pos.x - sp.x, pos.z - sp.z) > 34) place();
    speed += ((len > 0.01 ? 1 : 0) - speed) * Math.min(dt * 8, 1);
    rival.group.rotation.y = face;
    rival.animate(time, speed);

    bolts = bolts.filter((b) => {
      const p = b.mesh.position;
      b.life -= dt;
      p.addScaledVector(b.dir, 18 * dt);
      let alive = b.life > 0 && !c.solidAt(p.x, p.z);
      c.enemies.forEach((en) => {
        if (alive && en.group.visible && Math.hypot(en.group.position.x - p.x, en.group.position.z - p.z) < 1.3) { c.stun(en); alive = false; }
      });
      if (alive && me.duel) {
        const t = b.owner ? sp : pos;
        if (Math.hypot(t.x - p.x, t.z - p.z) < 0.9) { hit(1 - b.owner, b.dir); alive = false; }
      }
      if (!alive) c.scene.remove(b.mesh);
      return alive;
    });
  };
  refresh();
  return me;
}
