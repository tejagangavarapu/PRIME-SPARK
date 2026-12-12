import * as THREE from 'three';
import { makeRival } from './extras.js';

const R = 14;
const C = new THREE.Vector3(300, 0, 0);

export function createDuel({ scene, camera, p1, model, animateP1, onHit, cast, exit }) {
  const arena = new THREE.Group();
  arena.position.copy(C);
  arena.visible = false;
  scene.add(arena);
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.85, flatShading: true });
  const glow = (color) => new THREE.MeshBasicMaterial({ color });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 1.5, 1.2, 56), stone);
  floor.position.y = -0.6;
  arena.add(floor);
  const flat = (radius, thick, color, y) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, thick, 8, 96), glow(color));
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    arena.add(m);
  };
  flat(R - 0.1, 0.1, 0x45e0ff, 0.02);
  [3, 6.5, 10].forEach((r) => flat(r, 0.03, 0x1d6f8c, 0.02));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, h = 5 + (i % 3) * 2;
    if (Math.sin(a) > 0.4) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, h, 6), stone);
    post.position.set(Math.cos(a) * (R + 2.5), h / 2 - 1, Math.sin(a) * (R + 2.5));
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), glow(i % 2 ? 0x45e0ff : 0xff8a4a));
    gem.position.set(post.position.x, h - 0.2, post.position.z);
    arena.add(post, gem);
  }

  const rival = makeRival();
  rival.group.visible = false;
  scene.add(rival.group);

  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;inset:0;z-index:5;pointer-events:none;display:none;color:#fff;font:700 13px Inter,sans-serif;letter-spacing:2px;text-shadow:0 0 10px #000';
  const bar = (side, color) => `<div style="position:absolute;top:22px;${side}:4%;width:38%;text-align:${side}"><div id="n${side}"></div>
    <div style="height:14px;background:#0008;border:1px solid #8cefff;margin-top:6px"><div id="b${side}" style="height:100%;width:100%;background:${color};${side === 'right' ? 'margin-left:auto' : ''}"></div></div><div id="w${side}" style="margin-top:6px;font-size:18px"></div></div>`;
  const btn = 'min-width:160px;padding:12px 24px;margin:6px;border:1px solid #8cefff;border-radius:30px;background:#0b3a4dcc;color:#fff;font:700 12px Inter,sans-serif;letter-spacing:3px;cursor:pointer';
  hud.innerHTML = bar('left', '#35e0ff') + bar('right', '#ff8a4a') + `
    <div id="dBanner" style="position:absolute;top:30%;width:100%;text-align:center;font-size:clamp(28px,6vw,70px);font-weight:800;letter-spacing:6px;text-shadow:0 0 30px #35dfff"></div>
    <div id="dEnd" style="position:absolute;top:50%;width:100%;text-align:center;pointer-events:auto;display:none"><button id="dAgain" style="${btn}">REMATCH</button><button id="dMenu" style="${btn}">MENU</button></div>
    <div id="dHelp" style="position:absolute;bottom:22px;width:100%;text-align:center;font-size:11px;color:#bfeaff"></div>`;
  document.body.appendChild(hud);
  const $h = (id) => hud.querySelector('#' + id);

  const down = {};
  const onDown = (e) => { down[e.code] = true; if (e.code === 'Escape') exit(); if (e.code.startsWith('Arrow')) e.preventDefault(); };
  const onUp = (e) => { down[e.code] = false; };
  const boltGeo = new THREE.SphereGeometry(0.28, 10, 8);
  const boltMat = [0x35e0ff, 0xff8a4a].map((color) => new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true }));

  const KEYS = [
    { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'KeyE', dash: 'KeyQ' },
    { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', fire: 'Enter', dash: 'ShiftRight' }
  ];
  const fighters = [
    { obj: p1, turn: (a) => { model.rotation.y = a; }, anim: (t, dt, s) => animateP1(t, dt, s, false) },
    { obj: rival.group, turn: (a) => { rival.group.rotation.y = a; }, anim: (t, dt, s) => rival.animate(t, s) }
  ];
  let bolts = [], bot = false, active = false, phase = 'ready', timer = 0, round = 1;
  const wins = [0, 0];

  function resetRound() {
    fighters.forEach((f, i) => Object.assign(f, {
      pos: new THREE.Vector3(i ? 6 : -6, 0, 0), vel: new THREE.Vector3(), hp: 100, cd: 0, dashCd: 0, dashT: 0,
      dashDir: new THREE.Vector3(), inv: 0, falling: false, fvel: 0, speed: 0, face: i ? -Math.PI / 2 : Math.PI / 2
    }));
    bolts.forEach((b) => scene.remove(b.mesh));
    bolts = [];
    phase = 'ready';
    timer = 1.3;
    $h('dBanner').textContent = `ROUND ${round} - FIGHT!`;
    $h('dEnd').style.display = 'none';
  }

  function botInput(me, foe, time) {
    const dx = foe.pos.x - me.pos.x, dz = foe.pos.z - me.pos.z, dist = Math.hypot(dx, dz) || 1;
    const push = dist > 9 ? 1 : dist < 6 ? -1 : 0, side = Math.sin(time * 1.3) * 0.9;
    let mx = push * dx / dist - side * dz / dist, mz = push * dz / dist + side * dx / dist;
    const rr = Math.hypot(me.pos.x, me.pos.z);
    if (rr > R - 3) { mx -= me.pos.x / rr * 1.5; mz -= me.pos.z / rr * 1.5; }
    const incoming = bolts.some((b) => b.owner === 0 && Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z) < 3.5);
    return { mx, mz, fire: Math.random() < 0.025, dash: incoming && Math.random() < 0.25 };
  }

  function humanInput(i) {
    const k = KEYS[i];
    return { mx: (down[k.right] ? 1 : 0) - (down[k.left] ? 1 : 0), mz: (down[k.down] ? 1 : 0) - (down[k.up] ? 1 : 0), fire: down[k.fire], dash: down[k.dash] };
  }

  function shoot(i) {
    const me = fighters[i], mesh = new THREE.Mesh(boltGeo, boltMat[i]);
    const dir = new THREE.Vector3(Math.sin(me.face), 0, Math.cos(me.face));
    const pos = me.pos.clone().addScaledVector(dir, 0.8);
    pos.y = 1.2;
    scene.add(mesh);
    bolts.push({ mesh, pos, dir, owner: i, life: 2 });
    me.cd = 0.55;
    if (i === 0) cast();
  }

  function endRound(winner) {
    wins[winner]++;
    phase = 'between';
    timer = 2.2;
    $h('dBanner').textContent = `${winner ? (bot ? 'BOT' : 'PLAYER 2') : 'PLAYER 1'} WINS THE ROUND`;
  }

  function update(dt, time) {
    if (!active) return;
    timer -= dt;
    if (phase === 'ready' && timer <= 0) { phase = 'fight'; $h('dBanner').textContent = ''; }
    if (phase === 'between' && timer <= 0) {
      if (wins[0] >= 2 || wins[1] >= 2) {
        phase = 'over';
        $h('dBanner').textContent = `${wins[0] >= 2 ? 'PLAYER 1' : bot ? 'BOT' : 'PLAYER 2'} WINS THE DUEL`;
        $h('dEnd').style.display = 'block';
      } else { round++; resetRound(); }
    }
    const live = phase === 'fight';
    fighters.forEach((me, i) => {
      const foe = fighters[1 - i];
      const input = !live || me.hp <= 0 ? { mx: 0, mz: 0 } : bot && i ? botInput(me, foe, time) : humanInput(i);
      const len = Math.hypot(input.mx, input.mz);
      me.cd -= dt; me.dashCd -= dt; me.inv -= dt; me.dashT -= dt;
      if (live && me.hp > 0 && !me.falling) {
        if (input.fire && me.cd <= 0) shoot(i);
        if (input.dash && me.dashCd <= 0 && len > 0.1) { me.dashT = 0.16; me.dashCd = 1; me.inv = 0.22; me.dashDir.set(input.mx / len, 0, input.mz / len); }
      }
      const run = len > 0.1 && !me.falling;
      if (me.dashT > 0) me.pos.addScaledVector(me.dashDir, 17 * dt);
      else if (run) me.pos.addScaledVector(new THREE.Vector3(input.mx / len, 0, input.mz / len), 6.5 * dt);
      me.pos.addScaledVector(me.vel, dt);
      me.vel.multiplyScalar(Math.exp(-6 * dt));
      me.speed += ((run ? 1 : 0) - me.speed) * Math.min(dt * 10, 1);
      if (Math.hypot(me.pos.x, me.pos.z) > R) me.falling = true;
      if (me.falling) { me.fvel -= 25 * dt; me.pos.y += me.fvel * dt; }
      const aim = Math.atan2(foe.pos.x - me.pos.x, foe.pos.z - me.pos.z);
      me.face += Math.atan2(Math.sin(aim - me.face), Math.cos(aim - me.face)) * Math.min(dt * 12, 1);
      me.obj.position.set(C.x + me.pos.x, me.pos.y, C.z + me.pos.z);
      me.turn(me.face);
      me.anim(time, dt, me.speed);
      me.obj.visible = me.inv <= 0 || Math.floor(time * 20) % 2 === 0 || me.dashT > 0;
    });
    bolts = bolts.filter((b) => {
      b.life -= dt;
      b.pos.addScaledVector(b.dir, 20 * dt);
      b.mesh.position.set(C.x + b.pos.x, b.pos.y, C.z + b.pos.z);
      const foe = fighters[1 - b.owner];
      let alive = b.life > 0;
      if (alive && live && foe.inv <= 0 && !foe.falling && Math.hypot(b.pos.x - foe.pos.x, b.pos.z - foe.pos.z) < 0.85) {
        foe.hp -= 18; foe.inv = 0.35; foe.vel.addScaledVector(b.dir, 11);
        onHit();
        alive = false;
      }
      if (!alive) scene.remove(b.mesh);
      return alive;
    });
    if (live) {
      const out = fighters.map((f) => f.hp <= 0 || f.pos.y < -7);
      if (out[0] !== out[1]) endRound(out[0] ? 1 : 0);
      else if (out[0] && out[1]) { phase = 'between'; timer = 2; $h('dBanner').textContent = 'DRAW'; }
    }
    const mid = fighters[0].pos.clone().add(fighters[1].pos).multiplyScalar(0.5), sep = fighters[0].pos.distanceTo(fighters[1].pos);
    camera.position.lerp(new THREE.Vector3(C.x + mid.x, 6.5 + sep * 0.4, C.z + mid.z + 12 + sep * 0.65), 1 - Math.exp(-4 * dt));
    camera.lookAt(C.x + mid.x, 1.2, C.z + mid.z);
    ['left', 'right'].forEach((side, i) => {
      $h('b' + side).style.width = Math.max(fighters[i].hp, 0) + '%';
      $h('w' + side).textContent = '\u25CF'.repeat(wins[i]) + '\u25CB'.repeat(2 - wins[i]);
    });
  }

  $h('dMenu').onclick = exit;
  $h('dAgain').onclick = () => { wins[0] = wins[1] = 0; round = 1; resetRound(); };
  return {
    center: C,
    update,
    start(vsBot) {
      bot = vsBot; active = true; wins[0] = wins[1] = 0; round = 1;
      arena.visible = rival.group.visible = model.visible = p1.visible = true;
      camera.fov = 55; camera.updateProjectionMatrix();
      camera.position.set(C.x, 9, C.z + 18);
      hud.style.display = 'block';
      $h('nleft').textContent = 'PLAYER 1';
      $h('nright').textContent = bot ? 'BOT' : 'PLAYER 2';
      $h('dHelp').textContent = bot
        ? 'W A S D move  -  E fire  -  Q dash  -  push the bot off the arena or drain its light. ESC = menu'
        : 'P1: W A S D move, E fire, Q dash     P2: ARROWS move, ENTER fire, RIGHT SHIFT dash     ESC = menu';
      addEventListener('keydown', onDown);
      addEventListener('keyup', onUp);
      resetRound();
    }
  };
}
