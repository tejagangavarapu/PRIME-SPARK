import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const rand = (a, b) => a + Math.random() * (b - a);
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};

// ---------- Film look: contrast, warm light, dark edges ----------
export const gradePass = () => new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 0.92);
      c = mix(c, c*c*(3.0-2.0*c), 0.35);
      c *= mix(vec3(0.9, 0.98, 1.08), vec3(1.1, 1.01, 0.88), smoothstep(0.15, 0.8, l));
      c *= 1.0 - smoothstep(0.35, 0.85, distance(vUv, vec2(0.5))) * 0.55;
      gl_FragColor = vec4(c, 1.0);
    }`
});

// ---------- Misty mountains, temples and a sea of clouds ----------
export function makeLandscape(scene) {
  const far = new THREE.Group();
  const rock = std(0x34444a, { fog: false });
  const pine = std(0x1f3b30, { fog: false });
  const roof = std(0x7a2a1c, { fog: false, emissive: 0x2a0b05 });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rand(-0.08, 0.08);
    const d = rand(105, 155), h = rand(35, 85), w = rand(5, 13);
    const geo = new THREE.CylinderGeometry(w * 0.45, w, h, 9, 8);
    const p = geo.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const k = 1 + Math.sin(p.getY(j) * 0.35 + p.getX(j) + i) * 0.18 + Math.sin(p.getZ(j) * 1.3) * 0.1;
      p.setX(j, p.getX(j) * k);
      p.setZ(j, p.getZ(j) * k);
    }
    geo.computeVertexNormals();
    const x = Math.cos(a) * d, z = Math.sin(a) * d, top = h - 45;
    add(far, geo, rock, x, h / 2 - 45, z);
    for (let t = 0; t < 3; t++) add(far, new THREE.ConeGeometry(w * 0.55 - t, 3, 8), pine, x + rand(-2, 2), top + t * 1.6, z);
    if (i % 7 === 0) {
      for (let t = 0; t < 4; t++) add(far, new THREE.ConeGeometry(6 - t, 2.2, 4), roof, x, top + 5 + t * 3, z);
    }
  }
  far.traverse((o) => { o.userData.far = true; });
  scene.add(far);

  const uniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color() }, uShift: { value: new THREE.Vector2() } };
  const clouds = add(scene, new THREE.PlaneGeometry(380, 380), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform vec2 uShift; varying vec2 vP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 p = (vP + uShift)*0.035 + uTime*0.03;
        float c = n(p)*0.6 + n(p*2.3)*0.3 + n(p*5.1)*0.1;
        gl_FragColor = vec4(uColor*(0.8+c), smoothstep(0.3,0.75,c)*0.85*(1.0-smoothstep(120.0,190.0,length(vP))));
      }`
  }), 0, -24, 0);
  clouds.rotation.x = -Math.PI / 2;

  return (time, at, fogColor) => {
    far.position.set(at.x, 0, at.z);
    clouds.position.set(at.x, -24, at.z);
    uniforms.uTime.value = time;
    uniforms.uShift.value.set(at.x, -at.z);
    uniforms.uColor.value.copy(fogColor);
    [rock, pine].forEach((m) => m.emissive.copy(fogColor).multiplyScalar(0.45));
  };
}

// ---------- Stone and chain bridge with temple gates ----------
export function makeBridge(ax, az, bx, bz) {
  const g = new THREE.Group();
  const length = Math.hypot(bx - ax, bz - az);
  const deck = new THREE.Group();
  deck.position.set(ax, 0, az);
  deck.rotation.y = Math.atan2(bx - ax, bz - az);
  g.add(deck);
  const stone = std(0x8d8272), dark = std(0x4c443c), red = std(0x8e2f1f, { emissive: 0x240804 });
  const gold = std(0xffc45a, { emissive: 0xff9a1f, emissiveIntensity: 1.8 });
  for (let z = 0.3; z < length; z += 0.62) {
    add(deck, new THREE.BoxGeometry(rand(2.5, 2.8), 0.18, 0.54), stone, rand(-0.05, 0.05), 0, z).rotation.y = rand(-0.03, 0.03);
  }
  const curve = (points, r, mat) => add(deck, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, r, 6), mat);
  const posts = Math.max(2, Math.round(length / 2.6));
  for (const x of [-1.45, 1.45]) {
    const chain = [];
    for (let i = 0; i <= posts; i++) {
      const z = (i / posts) * length;
      add(deck, new THREE.CylinderGeometry(0.1, 0.14, 0.8, 6), dark, x, 0.4, z);
      add(deck, new THREE.OctahedronGeometry(0.13), gold, x, 0.95, z);
      chain.push(new THREE.Vector3(x, 0.7, z));
      if (i < posts) chain.push(new THREE.Vector3(x, 0.4, z + length / posts / 2));
    }
    curve(chain, 0.035, dark);
    curve([0, 0.25, 0.5, 0.75, 1].map((t) => new THREE.Vector3(x * 0.8, -0.2 - (1 - Math.sin(t * Math.PI)) * 2.6, t * length)), 0.22, dark);
  }
  for (const z of [0, length]) {
    for (const x of [-1.8, 1.8]) add(deck, new THREE.CylinderGeometry(0.16, 0.2, 3.6, 8), red, x, 1.8, z);
    add(deck, new THREE.BoxGeometry(5, 0.28, 0.4), red, 0, 3.7, z);
    add(deck, new THREE.BoxGeometry(4.2, 0.18, 0.3), dark, 0, 3.15, z);
  }
  return g;
}

// ---------- Monsters: a different design for each level ----------
export const MONSTER_NAMES = ['Horned Demon', 'Night Spider', 'Bat Wraith', 'Stone Golem', 'Watcher Eye'];
// kind 0..4. Every design returns { group, tails }, and tails are the parts that wave.
export function makeMonster(kind = 0) {
  if (kind === 0) return makeDemon();
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(1.25);
  group.add(body);
  const glow = (c) => std(c, { emissive: c, emissiveIntensity: 4 });
  const part = () => { const p = new THREE.Group(); body.add(p); return p; };
  let tails;
  if (kind === 1) { // spider
    const skin = std(0x14101c, { emissive: 0x12051f }), eye = glow(0x8dff2a);
    add(body, new THREE.IcosahedronGeometry(0.55, 1), skin, 0, -0.1, -0.35).scale.set(1, 0.8, 1.2);
    add(body, new THREE.DodecahedronGeometry(0.36), skin, 0, -0.1, 0.35);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) add(body, new THREE.SphereGeometry(0.075 - i * 0.015, 8, 6), eye, s * (0.09 + i * 0.09), 0.02 + i * 0.07, 0.66 - i * 0.06);
      add(body, new THREE.ConeGeometry(0.06, 0.34, 5), std(0xd8ffb0), s * 0.13, -0.36, 0.62).rotation.x = Math.PI;
    }
    tails = [];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const leg = part();
      leg.position.set(s * 0.3, -0.05, 0.4 - i * 0.28);
      leg.rotation.y = s * (i - 1.5) * 0.3;
      add(leg, new THREE.CylinderGeometry(0.05, 0.07, 0.75, 5), skin, s * 0.3, 0.2, 0).rotation.z = -s * 1.0;
      add(leg, new THREE.CylinderGeometry(0.015, 0.05, 1.1, 5), skin, s * 0.76, -0.14, 0).rotation.z = s * 0.3;
      tails.push(leg);
    }
  } else if (kind === 2) { // bat
    const skin = std(0x24102e, { emissive: 0x1c0630 }), wing = std(0x3a1450, { emissive: 0x25083a, side: THREE.DoubleSide }), eye = glow(0xc44dff);
    add(body, new THREE.ConeGeometry(0.42, 1.5, 7), skin, 0, -0.25, 0).rotation.x = Math.PI;
    add(body, new THREE.DodecahedronGeometry(0.34), skin, 0, 0.65, 0.05);
    for (const s of [-1, 1]) {
      add(body, new THREE.ConeGeometry(0.11, 0.6, 4), skin, s * 0.22, 1.1, 0);
      add(body, new THREE.SphereGeometry(0.09, 8, 6), eye, s * 0.13, 0.68, 0.34).scale.y = 0.5;
    }
    tails = [-1, 1].map((s) => {
      const w = part();
      w.position.set(s * 0.25, 0.25, -0.1);
      const shape = new THREE.Shape();
      [[0, 0.25], [1.5, 0.75], [1.35, -0.1], [0.95, 0.05], [0.75, -0.5], [0.4, -0.2], [0, -0.45]].forEach(([px, py], i) => shape[i ? 'lineTo' : 'moveTo'](px * s, py));
      add(w, new THREE.ShapeGeometry(shape), wing);
      add(w, new THREE.CylinderGeometry(0.03, 0.05, 1.58, 5), skin, s * 0.75, 0.5, 0).rotation.z = -s * 1.25;
      return w;
    });
  } else if (kind === 3) { // golem
    const rock = std(0x4a4248), lava = glow(0xff7a12);
    add(body, new THREE.DodecahedronGeometry(0.7), rock, 0, 0.1, 0).scale.set(1.2, 1, 0.85);
    add(body, new THREE.BoxGeometry(0.5, 0.42, 0.45), rock, 0, 0.93, 0.1);
    add(body, new THREE.BoxGeometry(0.34, 0.07, 0.05), lava, 0, 0.95, 0.34);
    add(body, new THREE.OctahedronGeometry(0.24), lava, 0, 0.12, 0.62);
    for (const s of [-1, 1]) {
      add(body, new THREE.BoxGeometry(0.32, 0.55, 0.36), rock, s * 0.32, -0.72, 0);
      add(body, new THREE.ConeGeometry(0.2, 0.65, 4), lava, s * 0.68, 0.85, -0.1).rotation.z = -s * 0.4;
    }
    tails = [-1, 1].map((s) => {
      const arm = part();
      arm.position.set(s * 0.82, 0.45, 0);
      add(arm, new THREE.BoxGeometry(0.28, 0.75, 0.3), rock, s * 0.2, -0.35, 0);
      add(arm, new THREE.DodecahedronGeometry(0.33), rock, s * 0.24, -0.95, 0.05);
      return arm;
    });
  } else { // one giant eye with tentacles
    const skin = std(0x0d2a30, { emissive: 0x04181c }), white = std(0xe8e0d0, { emissive: 0x332a20 }), iris = glow(0xff2a6a);
    add(body, new THREE.IcosahedronGeometry(0.68, 1), skin, 0, 0.35, -0.12);
    add(body, new THREE.SphereGeometry(0.45, 18, 14), white, 0, 0.35, 0.27);
    add(body, new THREE.SphereGeometry(0.2, 14, 10), iris, 0, 0.35, 0.66).scale.z = 0.4;
    add(body, new THREE.SphereGeometry(0.08, 8, 8), std(0x000000), 0, 0.35, 0.76).scale.set(0.5, 1.6, 0.4);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(body, new THREE.ConeGeometry(0.09, 0.45, 5), skin, Math.cos(a) * 0.68, 0.35 + Math.sin(a) * 0.68, -0.1).rotation.z = a - Math.PI / 2;
    }
    tails = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2, t = part();
      t.position.set(Math.cos(a) * 0.35, -0.1, Math.sin(a) * 0.35 - 0.1);
      add(t, new THREE.ConeGeometry(0.11, 1.1, 6), skin, 0, -0.55, 0).rotation.x = Math.PI;
      return t;
    });
  }
  return { group, tails };
}

function makeDemon() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(1.25);
  group.add(body);
  const flesh = std(0x1a0d12, { emissive: 0x16030a }), bone = std(0xb9a98c);
  const ember = std(0xff3b1f, { emissive: 0xff2200, emissiveIntensity: 5 });
  const cone = (r, h, mat, x, y, z, rx = 0, rz = 0) => {
    const m = add(body, new THREE.ConeGeometry(r, h, 6), mat, x, y, z);
    m.rotation.set(rx, 0, rz);
    return m;
  };
  add(body, new THREE.IcosahedronGeometry(0.6, 1), flesh).scale.set(1.25, 1, 0.85);
  add(body, new THREE.OctahedronGeometry(0.17), ember, 0, -0.05, 0.52);
  add(body, new THREE.DodecahedronGeometry(0.34), flesh, 0, 0.6, 0.28);
  add(body, new THREE.BoxGeometry(0.38, 0.12, 0.26), flesh, 0, 0.32, 0.48).rotation.x = 0.35;
  add(body, new THREE.BoxGeometry(0.3, 0.05, 0.05), ember, 0, 0.42, 0.62);
  for (let i = -2; i <= 2; i++) add(body, new THREE.ConeGeometry(0.02, 0.09, 4), bone, i * 0.06, 0.46, 0.62);
  for (const s of [-1, 1]) {
    add(body, new THREE.SphereGeometry(0.1, 8, 6), ember, s * 0.13, 0.66, 0.57).scale.y = 0.45;
    cone(0.13, 0.55, bone, s * 0.34, 0.95, 0.2, 0, -s * 0.7);
    cone(0.07, 0.45, bone, s * 0.54, 1.28, 0.2, 0, s * 0.15);
    cone(0.22, 0.6, bone, s * 0.72, 0.45, 0, 0, -s * 0.9);
    for (let i = 0; i < 3; i++) cone(0.035, 0.17, bone, s * (0.04 + i * 0.06), 0.43, 0.6, Math.PI);
  }
  for (let i = 0; i < 4; i++) cone(0.11, 0.55, bone, 0, 0.55 - i * 0.28, -0.52, -1.2);
  const tails = [-1, 1].map((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.65, 0.25, 0);
    add(arm, new THREE.CylinderGeometry(0.17, 0.09, 0.9, 6), flesh, s * 0.25, -0.35, 0.1).rotation.z = s * 0.6;
    add(arm, new THREE.DodecahedronGeometry(0.17), flesh, s * 0.52, -0.75, 0.1);
    for (let i = -1; i <= 1; i++) add(arm, new THREE.ConeGeometry(0.045, 0.42, 5), bone, s * 0.52 + i * 0.11, -1, 0.2).rotation.x = Math.PI - 0.4;
    body.add(arm);
    return arm;
  });
  for (let i = 0; i < 6; i++) cone(0.2, rand(0.7, 1.2), flesh, rand(-0.45, 0.45), -0.8, rand(-0.3, 0.2), Math.PI);
  return { group, tails };
}

// ---------- Traps: thorns, fire geysers, swinging blade ----------
export function makeTraps(scene) {
  let list = [];
  const iron = std(0x9a9aa6, { metalness: 0.7, roughness: 0.35 });
  const thorn = std(0x3b1a12, { emissive: 0x5a1004 });
  const fire = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });

  function create(type, x, z, angle) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = angle;
    const moving = new THREE.Group();
    const warn = new THREE.MeshBasicMaterial({ color: 0xff3a14, transparent: true, side: THREE.DoubleSide });
    if (type === 'blade') {
      moving.position.y = 6;
      add(moving, new THREE.CylinderGeometry(0.06, 0.06, 5, 6), iron, 0, -2.5, 0);
      add(moving, new THREE.CylinderGeometry(0.9, 0.9, 0.1, 6), iron, 0, -5.2, 0).rotation.x = Math.PI / 2;
    } else {
      add(group, new THREE.RingGeometry(1.1, 1.35, 32), warn, 0, 0.05, 0).rotation.x = -Math.PI / 2;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, d = i ? 0.35 + (i % 3) * 0.3 : 0;
        add(moving, new THREE.ConeGeometry(type === 'thorn' ? 0.13 : 0.3, type === 'thorn' ? 1.1 : 3.2, 6),
          type === 'thorn' ? thorn : fire, Math.cos(a) * d, type === 'thorn' ? 0.55 : 1.6, Math.sin(a) * d);
      }
    }
    group.add(moving);
    scene.add(group);
    return { type, x, z, angle, group, moving, warn, phase: rand(0, 3) };
  }

  return {
    get list() { return list; },
    setup(number, island, free, bridge) {
      list.forEach((t) => {
        scene.remove(t.group);
        t.group.traverse((o) => o.geometry?.dispose());
      });
      list = [];
      const count = Math.min(2 + number * 2, 14);
      for (let tries = 0; list.length < count && tries < 400; tries++) {
        const a = rand(0, Math.PI * 2), d = rand(6, island.r - 3);
        const x = island.x + Math.cos(a) * d, z = island.z + Math.sin(a) * d;
        if (free(x, z) && list.every((t) => Math.hypot(x - t.x, z - t.z) > 4)) {
          list.push(create(list.length % 2 && number > 1 ? 'fire' : 'thorn', x, z, 0));
        }
      }
      if (bridge) {
        const { ax, az, bx, bz } = bridge;
        list.push(create('blade', (ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az)));
      }
    },
    // returns the type of trap that is touching the player
    update(time, p, height) {
      let hit = null;
      list.forEach((t) => {
        if (t.type === 'blade') {
          const swing = Math.sin(time * 2) * 0.7;
          t.moving.rotation.z = swing;
          const off = Math.sin(swing) * 5.2;
          const bx = t.x + Math.cos(t.angle) * off, bz = t.z - Math.sin(t.angle) * off;
          if (Math.hypot(p.x - bx, p.z - bz) < 0.8 && height < 1.4) hit = t.type;
          return;
        }
        const c = (time + t.phase) % 3.4;
        const up = c < 1.2;
        t.moving.scale.y += ((up ? 1 : 0.02) - t.moving.scale.y) * 0.25;
        t.moving.visible = t.moving.scale.y > 0.06;
        t.warn.opacity = up ? 1 : c > 2.5 ? 0.4 + 0.5 * Math.sin(time * 18) ** 2 : 0.2;
        if (up && Math.hypot(p.x - t.x, p.z - t.z) < 1.2 && height < (t.type === 'thorn' ? 0.9 : 2.8)) hit = t.type;
      });
      return hit;
    }
  };
}

// ---------- Map icons ----------
const ICONS = {
  '\u{1F338}': ['#e8669f', '❀'], '\u{1F333}': ['#2f9e62', '♣'], '\u{1F4A7}': ['#2b86d6', '≈'],
  '\u{1F5FF}': ['#7d7468', '▲'], '\u2B50': ['#e0a526', '✦'], '\u{1F47F}': ['#b3201c', 'Ψ'], trap: ['#d4561c', '!'], p2: ['#ff8a4a', '2']
};
export function drawIcon(g, key, x, y, size) {
  const [color, mark] = ICONS[key];
  const r = size * 0.55;
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  g.strokeStyle = '#f3d58c';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = `700 ${r}px serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(mark, 0, 2);
  g.restore();
}

// ---------- The globe ----------
const NAMES = ['Ashen Reach', 'Mistwater Vale', 'Elderroot Crown', 'Jade Canopy',
  'Petal Hollow', 'Sunforge Heights', 'Frostglass Tundra', 'Dreamveil Expanse'];
export const regionName = (i) => NAMES[i % 8] + (i >= 8 ? ` ${Math.floor(i / 8) + 1}` : '');

export function showGlobe(screen, unlocked) {
  const canvas = screen.querySelector('.globe');
  const g = canvas.getContext('2d');
  const size = (canvas.width = canvas.height = 240);
  const image = g.createImageData(size, size);
  const point = (lat, lon) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
  const seeds = NAMES.map((_, i) => point([0.5, -0.2, 0.15, -0.6, 0.7, -0.1, 0.9, -0.8][i], i * 0.85));
  const colors = [[150, 130, 115], [60, 150, 170], [90, 170, 80], [30, 140, 95], [220, 120, 160], [215, 150, 55], [180, 215, 235], [135, 95, 200]];
  const newest = (unlocked - 1) % 8;
  const turn = newest * 0.85;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px / size) * 2 - 1, y = 1 - (py / size) * 2;
      if (x * x + y * y > 1) continue;
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const v = [x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn)];
      const wob = Math.sin(v[0] * 13) * Math.sin(v[1] * 11) * Math.sin(v[2] * 12) * 0.06;
      const score = seeds.map((s, i) => v[0] * s[0] + v[1] * s[1] + v[2] * s[2] + (i % 2 ? wob : -wob));
      const best = score.indexOf(Math.max(...score));
      const edge = score.filter((s) => s > score[best] - 0.015).length > 1;
      const base = best < unlocked || unlocked > 8 ? colors[best] : [34, 44, 56];
      const light = 0.35 + z * 0.75 + (edge ? 0.5 : 0);
      image.data.set([base[0] * light, base[1] * light, base[2] * light, 255], (py * size + px) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  screen.querySelector('.region').textContent = `Unlocked: ${regionName(unlocked - 1)}`;
}

// ---------- Hologram body: glowing contour rings ----------
export const holoTime = { value: 0 };
export function hologram(color, power = 1, opacity = 0.9) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uOpacity: { value: opacity }, uTime: holoTime },
    vertexShader: `varying vec3 vW; varying vec3 vN;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
        gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uPower; uniform float uOpacity; uniform float uTime; varying vec3 vW; varying vec3 vN;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float rim = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
        float ring = smoothstep(0.6, 0.9, sin(vW.y*120.0 - uTime*1.5)*0.5 + 0.5);
        float dash = step(0.25, fract((vW.x + vW.z)*40.0 + vW.y*3.0));
        float a = ring*(0.5 + 0.5*dash) + rim*0.3 + 0.02;
        gl_FragColor = vec4(uColor*a*uPower, a*uOpacity);
      }`
  });
}

// ---------- Natural shapes: lumpy rocks, gnarled trees ----------
const hash = (x, y, z, s) => Math.sin(x * s + 1.3) * Math.sin(y * s * 1.1 + 2.1) * Math.sin(z * s * 0.9 + 0.7);
export function lumpy(geo, amount, seed = 0, merge = true) {
  let g = geo;
  if (merge) { g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); }
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash(x + seed, y, z, 2.2) * 0.55 + hash(x, y + seed, z, 5.3) * 0.3 + hash(x, y, z + seed, 11) * 0.15) * amount;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
function paint(g) {
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const shade = 0.5 + 0.3 * hash(p.getX(i), p.getY(i), p.getZ(i), 7);
    c.setRGB(0.52 * shade, 0.49 * shade, 0.46 * shade);
    c.lerp(new THREE.Color(0x3d6a2a), THREE.MathUtils.smoothstep(n.getY(i), 0.55, 0.9) * 0.8);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
export function makeRock(mat, size) {
  const g = lumpy(new THREE.IcosahedronGeometry(1, 3), 0.42, rand(0, 20));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.35) p.setY(i, -0.35 + (p.getY(i) + 0.35) * 0.25);
  g.computeVertexNormals();
  paint(g);
  const m = new THREE.Mesh(g, mat);
  m.scale.set(size * rand(1, 1.4), size * rand(0.6, 0.95), size * rand(0.9, 1.3));
  m.position.y = 0.32 * m.scale.y;
  m.userData.radius = size * 1.2;
  return m;
}
export function makePillar(mat, h) {
  const g = lumpy(new THREE.CylinderGeometry(0.42, 0.52, h, 12, 8), 0.1, rand(0, 20), false);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > h / 2 - 0.01) p.setY(i, h / 2 - 0.2 - (hash(p.getX(i), 0, p.getZ(i), 6) + 1) * 0.12);
  g.computeVertexNormals();
  paint(g);
  const m = new THREE.Mesh(g, mat);
  m.position.y = h / 2;
  m.userData.radius = 0.55;
  return m;
}
const blobs = [];
function blobGeo(i) {
  if (!blobs[i]) {
    const g = lumpy(new THREE.IcosahedronGeometry(1, 2), 0.32, i * 7.1);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let k = 0; k < p.count; k++) {
      c.setHSL(0.3 + hash(p.getX(k), p.getY(k), p.getZ(k), 4) * 0.03, 0.55, 0.3 + (p.getY(k) + 1) * 0.2);
      col.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    blobs[i] = g;
  }
  return blobs[i];
}
export function makeTree(bark, leaf, s = 1) {
  const group = new THREE.Group(), clumps = [];
  const tg = lumpy(new THREE.CylinderGeometry(0.1, 0.3, 2.4, 10, 8), 0.12, rand(0, 9), false);
  const tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const t = (tp.getY(i) + 1.2) / 2.4, k = 1 + Math.pow(1 - t, 4) * 0.9;
    tp.setX(i, tp.getX(i) * k + Math.sin(t * 3) * 0.1);
    tp.setZ(i, tp.getZ(i) * k);
  }
  tg.computeVertexNormals();
  add(group, tg, bark, 0, 1.2, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + rand(-0.3, 0.3);
    add(group, new THREE.ConeGeometry(0.1, 0.7, 5), bark, Math.cos(a) * 0.3, 0.15, Math.sin(a) * 0.3).rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1);
  }
  const tips = [[0, 2.9, 0, 0.9]];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + rand(0, 0.8), y = rand(1.5, 2.1), len = rand(0.9, 1.3), tilt = rand(0.7, 1);
    const dx = Math.sin(a) * Math.sin(tilt) * len, dz = Math.cos(a) * Math.sin(tilt) * len, dy = Math.cos(tilt) * len;
    add(group, new THREE.CylinderGeometry(0.03, 0.08, len, 6), bark, dx / 2, y + dy / 2, dz / 2).rotation.set(Math.cos(a) * tilt, 0, -Math.sin(a) * tilt);
    tips.push([dx, y + dy, dz, rand(0.55, 0.75)]);
  }
  for (let i = 0; i < 3; i++) tips.push([rand(-0.6, 0.6), rand(2.4, 3.2), rand(-0.6, 0.6), rand(0.7, 1)]);
  tips.forEach(([x, y, z, r], i) => {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    group.add(holder);
    const m = add(holder, blobGeo(i % 3), leaf);
    m.scale.set(r, r * 0.85, r);
    m.rotation.y = rand(0, 6);
    holder.userData.delay = rand(0.3, 0.75);
    clumps.push(holder);
  });
  group.scale.setScalar(s);
  return { group, clumps };
}

// ---------- Rival fighter (hologram, orange) ----------
export function makeRival(color = 0xffa86a) {
  const group = new THREE.Group();
  const body = hologram(color, 0.6), core = hologram(0xffffff, 1.5);
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  group.add(hips);
  add(hips, new THREE.CapsuleGeometry(0.2, 0.45, 4, 12), body, 0, 0.35, 0).scale.z = 0.7;
  add(hips, new THREE.OctahedronGeometry(0.08), core, 0, 0.4, 0.15);
  const head = add(hips, new THREE.SphereGeometry(0.2, 16, 12), body, 0, 0.98, 0);
  for (const s of [-1, 1]) add(head, new THREE.ConeGeometry(0.05, 0.3, 5), body, s * 0.12, 0.22, -0.02).rotation.z = -s * 0.5;
  const limb = (x, y, len, r) => {
    const j = new THREE.Group();
    j.position.set(x, y, 0);
    hips.add(j);
    add(j, new THREE.CapsuleGeometry(r, len, 4, 8), body, 0, -len / 2 - r, 0);
    return j;
  };
  const arms = [limb(-0.32, 0.72, 0.5, 0.06), limb(0.32, 0.72, 0.5, 0.06)];
  const legs = [limb(-0.12, -0.05, 0.6, 0.085), limb(0.12, -0.05, 0.6, 0.085)];
  return {
    group,
    animate(time, speed) {
      const s = Math.sin(time * 10) * speed * 0.9;
      legs[0].rotation.x = s; legs[1].rotation.x = -s;
      arms[0].rotation.x = -s; arms[1].rotation.x = s;
      hips.position.y = 0.95 + Math.abs(Math.cos(time * 10)) * 0.05 * speed + (1 - speed) * (0.04 + Math.sin(time * 2.2) * 0.02);
    }
  };
}

// ---------- Futuristic opening film (2D canvas) ----------
export function playFilm(onDone, onStart) {
  const c = document.createElement('canvas');
  Object.assign(c.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 50, background: '#000', cursor: 'pointer' });
  document.body.appendChild(c);
  const g = c.getContext('2d'), dpr = Math.min(window.devicePixelRatio, 1.5);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const ps = Array.from({ length: 700 }, () => ({ a: rand(0, 6.283), r: rand(0.5, 1.4), s: rand(0.4, 1), h: Math.random() }));
  const DUR = 10, clamp = (x) => Math.min(Math.max(x, 0), 1), seg = (t, a, b) => clamp((t - a) / (b - a)), ease = (x) => x * x * (3 - 2 * x);
  let t0 = null, done = false, armed = false, stopSound = null;
  const finish = () => { if (done) return; done = true; stopSound?.(); removeEventListener('keydown', skip, true); c.remove(); onDone(); };
  const begin = () => { armed = true; t0 = null; stopSound = onStart?.() || null; }; // the first click starts picture AND sound
  const skip = (e) => { e.stopImmediatePropagation(); if (armed) finish(); else begin(); };
  addEventListener('keydown', skip, true);
  c.addEventListener('pointerdown', () => (armed ? finish() : begin()));
  const body = (tt) => tt < 0.13 ? [[0, 0.052 * Math.sqrt(Math.max(0, 1 - ((tt - 0.065) / 0.065) ** 2))]]
    : tt < 0.17 ? [[0, 0.025]]
    : tt < 0.5 ? [[0, 0.14 - 0.065 * ease((tt - 0.17) / 0.33)], ...(tt > 0.19 && tt < 0.47 ? [[-0.19, 0.022], [0.19, 0.022]] : [])]
    : tt < 0.56 ? [[0, 0.1]] : [[-0.045, 0.04 * (1 - (tt - 0.56) * 0.6)], [0.045, 0.04 * (1 - (tt - 0.56) * 0.6)]];
  function frame(now) {
    if (done) return;
    requestAnimationFrame(frame);
    if (!armed) {
      g.fillStyle = '#020810';
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = `rgba(140,230,255,${0.5 + 0.4 * Math.sin(now / 300)})`;
      g.font = `700 ${Math.min(c.width, c.height) * 0.03}px Inter, sans-serif`;
      g.textAlign = 'center';
      g.fillText('CLICK OR PRESS ANY KEY TO START', c.width / 2, c.height / 2);
      g.textAlign = 'left';
      return;
    }
    t0 ??= now;
    const t = (now - t0) / 1000;
    if (t > DUR) return finish();
    const W = c.width, H = c.height, cx = W / 2, cy = H / 2, u = Math.min(W, H);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(2,8,16,0.28)';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    const fadeOut = 1 - seg(t, 6.6, 8);
    g.strokeStyle = `rgba(60,200,255,${0.25 * seg(t, 0.3, 2) * fadeOut})`;
    g.lineWidth = dpr;
    for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(cx + i * u * 0.02, cy + u * 0.06); g.lineTo(cx + i * u * 0.28, H); g.stroke(); }
    for (let k = 1; k <= 10; k++) { const y = cy + u * 0.06 + Math.pow((k + (t * 0.8) % 1) / 10, 2.2) * (H - cy); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const conv = ease(seg(t, 1.2, 4.2));
    ps.forEach((p) => {
      const ang = p.a + t * p.s * (1 + conv * 3), rad = p.r * u * 0.9 * (1 - conv * 0.93) + u * 0.02;
      g.fillStyle = `hsla(${180 + p.h * 50},100%,${60 + p.h * 30}%,${0.8 * seg(t, 0.5, 1.5) * (1 - seg(t, 5.5, 6.5))})`;
      g.fillRect(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 0.55, 2 * dpr, 2 * dpr);
    });
    const coreR = u * (0.012 + 0.03 * conv + 0.006 * Math.sin(t * 9)), halo = g.createRadialGradient(cx, cy, 0, cx, cy, coreR * 5);
    const hf = seg(t, 0.2, 1) * (1 - seg(t, 5.6, 6.4) * 0.85);
    halo.addColorStop(0, `rgba(255,255,255,${hf})`); halo.addColorStop(0.3, `rgba(90,220,255,${0.5 * hf})`); halo.addColorStop(1, 'rgba(0,80,160,0)');
    g.fillStyle = halo; g.fillRect(cx - coreR * 5, cy - coreR * 5, coreR * 10, coreR * 10);
    g.strokeStyle = `rgba(120,230,255,${0.7 * seg(t, 2.5, 3.5) * (1 - seg(t, 6, 7))})`;
    g.lineWidth = 2 * dpr;
    for (let i = 0; i < 3; i++) { g.save(); g.translate(cx, cy); g.rotate(t * 0.6 + i * 1.05); g.beginPath(); g.ellipse(0, 0, u * 0.3, u * 0.09, 0, 0, 6.283); g.stroke(); g.restore(); }
    const scan = ease(seg(t, 3.6, 5.6)), Hf = u * 0.62, top = cy - Hf * 0.55, fig = 1 - seg(t, 6, 7);
    for (let i = 0; i <= 46; i++) {
      const tt = i / 46, y = top + tt * Hf;
      if (y < top + Hf * (1 - scan)) continue;
      g.strokeStyle = `rgba(190,240,255,${0.85 * fig})`;
      body(tt).forEach(([ox, hw]) => { g.beginPath(); g.ellipse(cx + ox * Hf, y, hw * Hf, hw * Hf * 0.22 + dpr, 0, 0, 6.283); g.stroke(); });
    }
    if (scan > 0 && scan < 1) { g.fillStyle = 'rgba(160,240,255,0.8)'; g.fillRect(cx - u * 0.25, top + Hf * (1 - scan), u * 0.5, 2 * dpr); }
    const title = 'PRIME SPARK', size = u * 0.1;
    g.font = `800 ${size}px Inter, sans-serif`;
    g.textBaseline = 'middle';
    const widths = [...title].map((ch) => g.measureText(ch).width + size * 0.12), total = widths.reduce((a, b) => a + b, 0);
    let x = cx - total / 2;
    const glitch = (1 - seg(t, 7.5, 8.5)) * u * 0.012;
    [...title].forEach((ch, i) => {
      const a = seg(t, 6.2 + i * 0.12, 6.6 + i * 0.12);
      for (const [dx, col] of [[-glitch, '255,60,90'], [glitch, '60,220,255'], [0, '255,255,255']]) { g.fillStyle = `rgba(${col},${a * (dx ? 0.6 : 1)})`; g.fillText(ch, x + dx * (Math.random() * 2), cy); }
      x += widths[i];
    });
    g.font = `600 ${u * 0.022}px Inter, sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = `rgba(160,235,255,${seg(t, 8, 8.8)})`;
    g.fillText('EVERY UNIVERSE BEGINS WITH SOMETHING SMALL', cx, cy + size * 0.9);
    g.textAlign = 'left';
    g.fillStyle = 'rgba(120,220,255,0.7)';
    g.font = `600 ${u * 0.018}px monospace`;
    ['SYS // BOOT', 'CORE: ' + (t > 4 ? 'ONLINE' : 'CHARGING'), 'LIGHT KEEPER: ' + (t > 5.6 ? 'READY' : 'SCANNING')].forEach((s, i) => g.fillText(s.slice(0, Math.floor(s.length * seg(t, 0.4 + i * 0.5, 1.4 + i * 0.5))), u * 0.04, u * (0.05 + i * 0.03)));
    g.textAlign = 'right';
    g.fillText('PRESS ANY KEY TO SKIP', W - u * 0.04, H - u * 0.04);
    g.textAlign = 'left';
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = `rgba(255,255,255,${seg(t, 9.3, 9.95)})`;
    g.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(frame);
}
