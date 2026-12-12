import './style.css';
import { gradePass, makeLandscape, makeBridge, makeMonster, makeTraps, drawIcon, regionName, showGlobe, hologram, holoTime, playFilm, makeTree, makeRock, makePillar, lumpy } from './extras.js';
import { createNet } from './net.js';
import { settings, onSettings, openSettings } from './settings.js';
import { sound } from './audio.js';
import { setupTouch } from './touch.js';
import { setupTutorial } from './tutorial.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ============================================
// PRIME SPARK
// ============================================

const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x071725, 0.015);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.75, 0.55, 0.7);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = gradePass();
composer.addPass(grade);
const landscape = makeLandscape(scene);
const traps = makeTraps(scene);
const solids = [{ x: 0, z: -12, r: 1.5 }];

// ============================================
// SKY AND LIGHT
// ============================================

const skyUniforms = {
  uTime: { value: 0 },
  uTop: { value: new THREE.Color(0x030914) },
  uBottom: { value: new THREE.Color(0x0d2c45) }
};

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(180, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform float uTime;
      varying vec3 vPos;
      void main() {
        float h = clamp(normalize(vPos).y * 1.5 + 0.25, 0.0, 1.0);
        vec3 d = normalize(vPos);
        float a = atan(d.x, d.z);
        float curtain = sin(a * 6.0 + sin(a * 3.0 + uTime * 0.3) * 2.0 + uTime * 0.2);
        float rays = 0.6 + 0.4 * sin(a * 60.0 + sin(a * 13.0) * 4.0 + uTime);
        float band = exp(-pow((d.y - 0.32 - curtain * 0.08) * 8.0, 2.0));
        vec3 aurora = mix(vec3(0.05, 0.7, 0.5), vec3(0.35, 0.2, 0.8), 0.5 + 0.5 * curtain);
        gl_FragColor = vec4(mix(uBottom, uTop, h) + aurora * band * rays * 0.35, 1.0);
      }`
  })
);
scene.add(sky);

const hemi = new THREE.HemisphereLight(0x7fbfe6, 0x0c1a26, 1.1);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0x9bcfff, 1.6);
sun.position.set(-8, 14, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

// Stars and moon
const starGeometry = new THREE.BufferGeometry();
const starPositions = new Float32Array(1200 * 3);
for (let i = 0; i < 1200; i++) {
  const a = rand(0, Math.PI * 2);
  const h = rand(0.05, 1);
  const r = Math.sqrt(1 - h * h) * 170;
  starPositions.set([Math.cos(a) * r, h * 170, Math.sin(a) * r], i * 3);
}
starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
const starMaterial = new THREE.PointsMaterial({
  color: 0xdcefff, size: 1.4, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false
});
sky.add(new THREE.Points(starGeometry, starMaterial));

const moon = new THREE.Mesh(
  new THREE.SphereGeometry(7, 32, 24),
  new THREE.MeshBasicMaterial({ color: 0xdbe9ff, fog: false })
);
moon.position.set(-60, 75, -130);
sky.add(moon);

// Natural surface detail, painted in code
function noiseTexture(repeat) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d');
  g.fillStyle = '#cccccc';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const shade = Math.floor(rand(130, 255));
    g.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    g.beginPath();
    g.arc(rand(0, 512), rand(0, 512), Math.pow(Math.random(), 3) * 18 + 1, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
const soilTexture = noiseTexture(4);
const stoneTexture = noiseTexture(2);

// ============================================
// GLOWING PARTICLES (smoke, bubbles, dust)
// ============================================

function makePoints(count, color, ring = false) {
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uRing: { value: ring ? 1 : 0 } },
    vertexShader: `
      attribute float size;
      attribute float alpha;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * (420.0 / -mv.z);
        vAlpha = alpha;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uRing;
      varying float vAlpha;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        float soft = smoothstep(0.5, 0.0, d);
        soft *= soft;
        float bubble = smoothstep(0.5, 0.42, d) * smoothstep(0.26, 0.44, d)
                     + smoothstep(0.1, 0.0, length(p + vec2(0.14, 0.14)));
        gl_FragColor = vec4(uColor, mix(soft, bubble, uRing) * vAlpha);
      }`
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  return { points, geometry, position, size, alpha };
}

function flagPoints(p) {
  p.geometry.attributes.position.needsUpdate = true;
  p.geometry.attributes.size.needsUpdate = true;
  p.geometry.attributes.alpha.needsUpdate = true;
}

// ============================================
// ISLANDS
// ============================================

const MAIN = { x: 0, z: 0, r: 28 };
const FAR = { x: 0, z: -48, r: 13 };

const groundMaterial = new THREE.MeshStandardMaterial({
  color: 0x24363f, roughness: 1, map: soilTexture, bumpMap: soilTexture, bumpScale: 2
});
const rockMaterial = new THREE.MeshStandardMaterial({
  color: 0x30495a, roughness: 0.95, flatShading: true, map: stoneTexture, bumpMap: stoneTexture, bumpScale: 3
});

function makeIsland({ x, z, r }) {
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 1, 72), groundMaterial);
  top.position.set(x, -0.5, z);
  scene.add(top);

  const cone = new THREE.ConeGeometry(r * 0.93, r * 0.95, 14, 5);
  const p = cone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const wave = 1 + Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7 + p.getY(i) * 2.9) * 0.13;
    p.setX(i, p.getX(i) * wave);
    p.setZ(i, p.getZ(i) * wave);
  }
  cone.computeVertexNormals();
  const base = new THREE.Mesh(cone, rockMaterial);
  base.rotation.x = Math.PI;
  base.position.set(x, -1 - r * 0.475, z);
  scene.add(base);

  for (let i = 0; i < r * 5; i++) {
    const a = rand(0, Math.PI * 2);
    const d = r - rand(0.1, 1.1);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.1, 0.35)), rockMaterial);
    stone.position.set(x + Math.cos(a) * d, 0.02, z + Math.sin(a) * d);
    stone.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    scene.add(stone);
  }
}

makeIsland(MAIN);
makeIsland(FAR);

// Crystals
const crystals = [];
for (let i = 0; i < 30; i++) {
  const a = (i / 30) * Math.PI * 2 + 0.1;
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(rand(0.25, 0.55)),
    new THREE.MeshStandardMaterial({ color: 0x7bcfff, emissive: 0x1d5fbf, emissiveIntensity: 1.6, roughness: 0.15 })
  );
  crystal.scale.y = 1.9;
  crystal.position.set(Math.cos(a) * 25.5, 0.6, Math.sin(a) * 25.5);
  if (Math.abs(crystal.position.x) < 4 && crystal.position.z < 0) continue;
  scene.add(crystal);
  crystals.push(crystal);
}

// Random free spot on the main island
function spot(minR = 3, maxR = 26) {
  const a = rand(0, Math.PI * 2);
  const d = Math.sqrt(rand(minR * minR, maxR * maxR));
  return V(Math.cos(a) * d, 0, Math.sin(a) * d);
}

// ============================================
// NATURE THAT GROWS AS THE WORLD WAKES
// ============================================

const dummy = new THREE.Object3D();

function scatter(geometry, material, count, from, to, height) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  const items = [];
  for (let i = 0; i < count; i++) {
    items.push({ p: spot(1.5, 27), turn: rand(0, 6), s: rand(0.6, 1.3), delay: rand(from, to), h: height });
  }
  scene.add(mesh);
  return { mesh, items };
}

const windTime = { value: 0 };
const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x55d98a, emissive: 0x0a3a22, roughness: 0.8 });
grassMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uWind = windTime;
  shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
     transformed.x += sin(uWind * 2.0 + instanceMatrix[3][0] + instanceMatrix[3][2]) * (position.y + 0.2) * 0.3;`
  );
};

const grass = scatter(new THREE.ConeGeometry(0.02, 0.4, 3), grassMaterial, 14000, 0.02, 0.6, 0.17);

const blooms = scatter(
  new THREE.IcosahedronGeometry(0.09, 0),
  new THREE.MeshStandardMaterial({ color: 0xff9fd6, emissive: 0xa02c78, emissiveIntensity: 0.9 }),
  550, 0.2, 0.8, 0.25
);

function growScatter({ mesh, items }, life) {
  items.forEach((item, i) => {
    const g = THREE.MathUtils.clamp((life - item.delay) * 5, 0, 1) * item.s;
    dummy.position.set(item.p.x, item.h * g, item.p.z);
    dummy.rotation.set(0, item.turn, 0);
    dummy.scale.setScalar(g + 0.0001);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

// Small trees: bare at first, leaves appear later
const barkMaterial = new THREE.MeshStandardMaterial({
  color: 0x5a4a44, roughness: 1, map: stoneTexture, bumpMap: stoneTexture, bumpScale: 4
});
const leafMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff, vertexColors: true, emissive: 0x0b3a2c, roughness: 0.85
});
const leaves = [];

[[-22, -11], [-15, -20], [15, -20], [23, -7], [22, 11], [11, 22], [-11, 23], [-24, 6], [-20, 17], [19, 19],
  [-8, -23], [9, -23], [25, 2], [-25, -3], [-8, -50], [9, -49], [-5, -57], [7, -56]]
  .forEach(([x, z]) => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    solids.push({ x, z, r: 0.65 });
    const built = makeTree(barkMaterial, leafMaterial, rand(0.9, 1.35));
    built.group.rotation.y = rand(0, 6);
    tree.add(built.group);
    built.clumps.forEach((leaf) => leaves.push(leaf));
    scene.add(tree);
  });

// Ruins and boulders
const rockPaint = rockMaterial.clone();
rockPaint.vertexColors = true;
rockPaint.color.set(0xffffff);
for (let i = 0; i < 26; i++) {
  const p = spot(8, 25);
  if ((Math.abs(p.x) < 4 && p.z < 0) || Math.hypot(p.x + 11, p.z - 3) < 2.5) continue;
  const tall = i % 2 === 0;
  const ruin = tall ? makePillar(rockPaint, rand(1.2, 4)) : makeRock(rockPaint, rand(0.5, 1.2));
  ruin.position.set(p.x, ruin.position.y, p.z);
  ruin.rotation.y = rand(0, 6);
  scene.add(ruin);
  solids.push({ x: p.x, z: p.z, r: ruin.userData.radius + 0.25 });
}

// Glowing mushrooms
const capMaterial = new THREE.MeshStandardMaterial({ color: 0x7ff0ff, emissive: 0x1b9ec2, emissiveIntensity: 1.3 });
for (let i = 0; i < 70; i++) {
  const p = spot(4, 26);
  const size = rand(0.1, 0.28);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), capMaterial);
  cap.position.set(p.x, size * 1.4, p.z);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.2, size * 0.3, size * 1.4, 6), capMaterial);
  stalk.position.set(p.x, size * 0.7, p.z);
  scene.add(cap, stalk);
}

// Magical dust in the air
const dust = makePoints(800, 0x9be8ff);
const dustData = [];
for (let i = 0; i < 800; i++) {
  dustData.push({ p: V(rand(-32, 32), rand(0.3, 11), rand(-62, 32)), phase: rand(0, 6) });
  dust.size[i] = rand(0.05, 0.14);
}

// Mist around the islands
const mist = makePoints(160, 0x2b6485);
for (let i = 0; i < 160; i++) {
  const a = rand(0, Math.PI * 2);
  const d = rand(28, 48);
  mist.position.set([Math.cos(a) * d, rand(-5, 0), Math.sin(a) * d - 12], i * 3);
  mist.size[i] = rand(5, 10);
  mist.alpha[i] = 0.16;
}
flagPoints(mist);

// ============================================
// AETHER - A YOUNG LIGHT KEEPER
// ============================================

const spirit = new THREE.Group();
scene.add(spirit);

const model = new THREE.Group();
spirit.add(model);

const surface = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
const skin = hologram(0xb9e6ff, 0.55);
const hair = hologram(0x7fb8ff, 0.4);
const tunic = hologram(0xa8dcff, 0.5);
const trim = hologram(0xffffff, 1.5);
const trousers = hologram(0x9ad0ff, 0.5);
const leather = hologram(0x8cc8ff, 0.45);

function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function joint(parent, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

const hips = joint(model, 0, 0.9, 0);
const torso = joint(hips, 0, 0, 0);

part(torso, new THREE.CylinderGeometry(0.25, 0.19, 0.6, 20), tunic, 0, 0.34, 0).scale.z = 0.7;
part(torso, new THREE.SphereGeometry(0.25, 20, 14), tunic, 0, 0.62, 0).scale.set(1, 0.55, 0.7);
part(torso, new THREE.CylinderGeometry(0.2, 0.25, 0.24, 20), tunic, 0, -0.04, 0).scale.z = 0.75;
part(torso, new THREE.CylinderGeometry(0.205, 0.205, 0.07, 20), leather, 0, 0.07, 0).scale.z = 0.75;
part(torso, new THREE.OctahedronGeometry(0.07), trim, 0, 0.44, 0.18);
part(torso, new THREE.CylinderGeometry(0.08, 0.09, 0.14, 12), skin, 0, 0.74, 0);

const head = joint(torso, 0, 0.98, 0);
part(head, new THREE.SphereGeometry(0.22, 32, 24), skin).scale.set(0.92, 1.05, 0.95);
part(head, new THREE.SphereGeometry(0.235, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.03, -0.015)
  .rotation.x = -0.42;
for (let i = 0; i < 7; i++) {
  const lock = part(head, new THREE.ConeGeometry(0.07, 0.17, 6), hair, (i - 3) * 0.05, 0.19, 0.11 - Math.abs(i - 3) * 0.02);
  lock.rotation.set(1.9, 0, (i - 3) * -0.14);
}
const eyeWhite = surface(0xffffff, { roughness: 0.3 });
const iris = new THREE.MeshBasicMaterial({ color: 0x35cfff });
const eyes = [-1, 1].map((side) => {
  const eye = joint(head, side * 0.075, 0.01, 0.193);
  part(eye, new THREE.SphereGeometry(0.04, 16, 12), eyeWhite).scale.set(1.2, 0.85, 0.5);
  part(eye, new THREE.SphereGeometry(0.022, 12, 10), iris, 0, 0, 0.019).scale.z = 0.5;
  part(head, new THREE.BoxGeometry(0.085, 0.016, 0.02), hair, side * 0.077, 0.065, 0.2);
  part(head, new THREE.SphereGeometry(0.045, 10, 8), skin, side * 0.205, -0.01, 0).scale.x = 0.5;
  return eye;
});
part(head, new THREE.ConeGeometry(0.025, 0.07, 8), skin, 0, -0.035, 0.215).rotation.x = Math.PI / 2.3;
part(head, new THREE.BoxGeometry(0.07, 0.014, 0.012), hologram(0xffffff, 1.0), 0, -0.1, 0.19);

const arms = [-1, 1].map((side) => {
  const shoulder = joint(torso, side * 0.31, 0.6, 0);
  part(shoulder, new THREE.CapsuleGeometry(0.075, 0.22, 4, 10), tunic, 0, -0.16, 0);
  const elbow = joint(shoulder, 0, -0.33, 0);
  part(elbow, new THREE.CapsuleGeometry(0.058, 0.2, 4, 10), skin, 0, -0.14, 0);
  part(elbow, new THREE.CylinderGeometry(0.068, 0.062, 0.09, 12), trim, 0, -0.21, 0);
  part(elbow, new THREE.SphereGeometry(0.068, 12, 10), skin, 0, -0.32, 0);
  return { shoulder, elbow, side };
});

const legs = [-1, 1].map((side) => {
  const hip = joint(hips, side * 0.12, -0.08, 0);
  part(hip, new THREE.CapsuleGeometry(0.095, 0.24, 4, 10), trousers, 0, -0.18, 0);
  const knee = joint(hip, 0, -0.39, 0);
  part(knee, new THREE.CapsuleGeometry(0.078, 0.22, 4, 10), trousers, 0, -0.16, 0);
  part(knee, new THREE.CylinderGeometry(0.09, 0.082, 0.18, 12), leather, 0, -0.33, 0);
  part(knee, new THREE.BoxGeometry(0.17, 0.1, 0.27), leather, 0, -0.39, 0.05);
  return { hip, knee };
});

// Flowing cape
const capeGeometry = new THREE.PlaneGeometry(0.55, 0.95, 8, 12);
capeGeometry.translate(0, -0.475, 0);
const capeRest = Float32Array.from(capeGeometry.attributes.position.array || []);
const cape = part(torso, capeGeometry, hologram(0x6fc2ff, 0.25, 0.5), 0, 0.68, -0.2);

function animateHuman(time, dt, speed, running) {
  stride += dt * (running ? 13 : 9) * speed;
  const air = jumpHeight > 0 ? 1 : 0;
  const reach = (running ? 1.0 : 0.6) * speed * (1 - air);
  const breathe = Math.sin(time * 2) * 0.012;

  legs.forEach((leg, i) => {
    const phase = stride + i * Math.PI;
    leg.hip.rotation.x = -Math.sin(phase) * reach - air * (i ? 0.2 : 0.8);
    leg.knee.rotation.x = Math.max(Math.cos(phase), 0) * reach * 1.4 + air * 1.1;
  });
  arms.forEach((arm, i) => {
    const phase = stride + i * Math.PI;
    const casting = Math.max(1 - pulseTime / 0.7, 0);
    arm.shoulder.rotation.x = Math.sin(phase) * reach * 0.9 - casting * 2.4;
    arm.shoulder.rotation.z = arm.side * (0.12 + air * 0.9 + casting * 0.5);
    arm.elbow.rotation.x = -0.18 - speed * (running ? 1.2 : 0.35);
  });

  hips.position.y = 0.9 + Math.abs(Math.cos(stride)) * 0.06 * speed;
  torso.scale.y = 1 + breathe;
  torso.rotation.y = Math.sin(stride) * 0.1 * speed;
  head.rotation.y = Math.sin(time * 0.7) * 0.2 * (1 - speed);
  head.rotation.x = -0.22 * (1 - speed);
  hips.position.y += (1 - speed) * (0.05 + Math.sin(time * 2.2) * 0.02);

  const points = capeGeometry.attributes.position.array;
  if (points && capeRest.length) {
    for (let i = 0; i < points.length; i += 3) {
      const down = -capeRest[i + 1];
      points[i + 2] = -down * (0.1 + speed * 0.75) + Math.sin(time * (3 + speed * 7) - down * 6) * 0.07 * down;
    }
    capeGeometry.attributes.position.needsUpdate = true;
    capeGeometry.computeVertexNormals();
  }
}

let stride = 0;

const spiritLight = new THREE.PointLight(0x80f5ff, 8, 9);
spiritLight.position.set(0, 1.6, 0.8);
spirit.add(spiritLight);

// ============================================
// VISUAL EFFECTS
// ============================================

function makeEffect(count, color) {
  const cloud = makePoints(count, color);
  const data = Array.from({ length: count }, () => ({ age: 9, life: 1, v: V(), size: 0.2, gravity: 0 }));
  return { cloud, data, next: 0, busy: false };
}

const fxBlue = makeEffect(1400, 0x6fe6ff);
const fxGold = makeEffect(900, 0xffd36b);
const fxRed = makeEffect(700, 0xff3466);
const fxWhite = makeEffect(700, 0xdff4ff);

function spawn(fx, x, y, z, vx, vy, vz, size, life, gravity = 0) {
  const i = fx.next;
  fx.next = (i + 1) % fx.data.length;
  fx.cloud.position.set([x, y, z], i * 3);
  const d = fx.data[i];
  d.age = 0;
  d.life = life;
  d.size = size;
  d.gravity = gravity;
  d.v.set(vx, vy, vz);
  fx.busy = true;
}

function burst(fx, at, count, power, gravity = 4) {
  for (let n = 0; n < count; n++) {
    const a = rand(0, Math.PI * 2);
    const up = rand(-0.3, 1);
    const flat = Math.sqrt(1 - up * up) * rand(0.4, 1) * power;
    spawn(fx, at.x, at.y, at.z, Math.cos(a) * flat, up * power, Math.sin(a) * flat,
      rand(0.1, 0.35), rand(0.6, 1.6), gravity);
  }
}

function updateEffect(fx, dt) {
  if (!fx.busy) return;
  let alive = false;
  const { position, size, alpha } = fx.cloud;
  fx.data.forEach((d, i) => {
    d.age += dt;
    const t = d.age / d.life;
    if (t >= 1) {
      alpha[i] = 0;
      return;
    }
    alive = true;
    d.v.y -= d.gravity * dt;
    position[i * 3] += d.v.x * dt;
    position[i * 3 + 1] += d.v.y * dt;
    position[i * 3 + 2] += d.v.z * dt;
    size[i] = d.size * (1.2 - t * 0.7);
    alpha[i] = (1 - t) * 0.9;
  });
  fx.busy = alive;
  flagPoints(fx.cloud);
}

// Shooting stars
const meteors = Array.from({ length: 3 }, () => ({ p: V(), v: V(), t: 0, wait: rand(0, 4) }));
let shake = 0;
let auraWait = 0;

function updateEffects(dt, time, moving, running) {
  // light that rises around Aether
  auraWait += dt * (moving ? (running ? 90 : 35) : 10);
  while (auraWait >= 1) {
    auraWait -= 1;
    spawn(fxBlue, spirit.position.x + rand(-0.3, 0.3), spirit.position.y + rand(0, moving ? 0.5 : 1.4),
      spirit.position.z + rand(-0.3, 0.3), rand(-0.2, 0.2), rand(0.2, 0.9), rand(-0.2, 0.2),
      rand(0.05, 0.16), rand(0.5, 1.2));
  }

  // dark flames behind the shadows
  enemies.forEach((enemy) => {
    if (!enemy.group.visible || Math.random() > dt * 28) return;
    const p = enemy.group.position;
    spawn(fxRed, p.x + rand(-0.4, 0.4), p.y + rand(-0.8, 0.2), p.z + rand(-0.4, 0.4),
      0, rand(0.3, 1.1), 0, rand(0.15, 0.4), rand(0.5, 1));
  });

  meteors.forEach((m) => {
    m.wait -= dt;
    if (m.wait < 0 && m.t <= 0) {
      m.p.set(spirit.position.x + rand(-60, 60), rand(25, 45), spirit.position.z - rand(40, 70));
      m.v.set(rand(-30, 30), rand(-14, -7), rand(-5, 5));
      m.t = 1.3;
    }
    if (m.t <= 0) return;
    m.t -= dt;
    if (m.t <= 0) m.wait = rand(1.5, 6);
    for (let n = 0; n < 3; n++) {
      const back = (n / 3) * dt;
      spawn(fxWhite, m.p.x - m.v.x * back, m.p.y - m.v.y * back, m.p.z - m.v.z * back,
        0, 0, 0, rand(0.5, 0.9), 0.5);
    }
    m.p.set(m.p.x + m.v.x * dt, m.p.y + m.v.y * dt, m.p.z + m.v.z * dt);
  });

  [fxBlue, fxGold, fxRed, fxWhite].forEach((fx) => updateEffect(fx, dt));
}

// ============================================
// MINI MAP
// ============================================

const mapCanvas = $('minimap');
mapCanvas.width = mapCanvas.height = 680;
const map = mapCanvas.getContext('2d');
const SCALE = 6.8;
let viewX = 0;
let viewZ = -16.5;
const mapX = (x) => 340 + (x - viewX) * SCALE;
const mapZ = (z) => 340 + (z - viewZ) * SCALE;
let bigMap = false;

// M key or a click switches between the corner map and the full map
function toggleMap() {
  bigMap = !bigMap;
  Object.assign(mapCanvas.style, bigMap
    ? { top: '50%', right: '50%', width: '86vmin', height: '86vmin', transform: 'translate(50%, -50%)' }
    : { top: '20px', right: '20px', width: 'min(300px, 38vmin)', height: 'min(300px, 38vmin)', transform: 'none' });
}

function land(x, z, radius) {
  const cx = mapX(x), cy = mapZ(z), r = radius * SCALE;
  map.fillStyle = 'rgba(0,0,0,0.35)';
  map.beginPath(); map.arc(cx + 5, cy + 8, r, 0, Math.PI * 2); map.fill();
  const paint = map.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  paint.addColorStop(0, '#5fae76');
  paint.addColorStop(0.8, '#3a7a55');
  paint.addColorStop(0.93, '#2c5f48');
  paint.addColorStop(1, '#d9c690');
  map.fillStyle = paint;
  map.beginPath(); map.arc(cx, cy, r, 0, Math.PI * 2); map.fill();
  map.strokeStyle = '#f4e6b8'; map.lineWidth = 3;
  map.beginPath(); map.arc(cx, cy, r - 2, 0, Math.PI * 2); map.stroke();
}

function span(ax, az, bx, bz, open) {
  map.strokeStyle = open ? '#e6c27d' : 'rgba(230,194,125,0.3)';
  map.lineWidth = 16;
  map.setLineDash(open ? [] : [10, 12]);
  map.beginPath(); map.moveTo(mapX(ax), mapZ(az)); map.lineTo(mapX(bx), mapZ(bz)); map.stroke();
  if (open) {
    map.strokeStyle = '#7a5530'; map.lineWidth = 3;
    map.beginPath();
    map.moveTo(mapX(ax) - 8, mapZ(az)); map.lineTo(mapX(bx) - 8, mapZ(bz));
    map.moveTo(mapX(ax) + 8, mapZ(az)); map.lineTo(mapX(bx) + 8, mapZ(bz));
    map.stroke();
  }
  map.setLineDash([]);
}

function icon(symbol, position, size) {
  const inside = (v) => Math.min(Math.max(v, 36), 644);
  drawIcon(map, symbol, inside(mapX(position.x)), inside(mapZ(position.z)), size);
}

function drawMap() {
  viewX = endless ? spirit.position.x : 0;
  viewZ = endless ? spirit.position.z : -16.5;
  const sea = map.createRadialGradient(340, 340, 60, 340, 340, 480);
  sea.addColorStop(0, '#12456a');
  sea.addColorStop(1, '#061726');
  map.fillStyle = sea;
  map.fillRect(0, 0, 680, 680);
  map.strokeStyle = 'rgba(160,220,255,0.10)';
  map.lineWidth = 2;
  for (let g = -80; g <= 80; g += 10) {
    map.beginPath(); map.moveTo(mapX(g), 0); map.lineTo(mapX(g), 680);
    map.moveTo(0, mapZ(g)); map.lineTo(680, mapZ(g)); map.stroke();
  }

  span(0, -27.4, 0, -35.8, bridgeOpen);
  land(MAIN.x, MAIN.z, MAIN.r);
  land(FAR.x, FAR.z, FAR.r);
  worlds.forEach((w) => {
    if (w.bridge) span(w.bridge.ax, w.bridge.az, w.bridge.bx, w.bridge.bz, true);
    land(w.x, w.z, w.r);
  });

  traps.list.forEach((t) => icon('trap', t, 24));
  if (endless) {
    endless.world.buds.forEach((bud) => icon('\u{1F338}', bud.group.position, 30));
  } else {
    icon('\u{1F333}', heartTree.position, 50);
    icon('\u{1F4A7}', spring.position, 34);
    stones.forEach((stone) => icon('\u{1F5FF}', stone.group.position, 36));
    [firstFlower, ...buds].forEach((flower) => icon('\u{1F338}', flower.group.position, 30));
  }
  if (!finished) {
    missions[current].targets().forEach((target) => {
      const pulse = (time * 0.9) % 1;
      map.strokeStyle = `rgba(255,214,102,${1 - pulse})`;
      map.lineWidth = 5;
      map.beginPath();
      map.arc(mapX(target.x), mapZ(target.z), 22 + pulse * 34, 0, Math.PI * 2);
      map.stroke();
      icon('\u2B50', target, 40);
    });
  }
  enemies.forEach((enemy) => {
    if (enemy.group.visible) icon('\u{1F47F}', enemy.group.position, 38);
  });

  map.save();
  map.translate(mapX(spirit.position.x), mapZ(spirit.position.z));
  map.rotate(Math.PI - facing);
  map.fillStyle = 'rgba(255,230,150,0.18)';
  map.beginPath(); map.moveTo(0, 0); map.lineTo(-70, -130); map.lineTo(70, -130); map.closePath(); map.fill();
  map.fillStyle = '#ffc233';
  map.strokeStyle = '#ffffff';
  map.lineWidth = 4;
  map.beginPath();
  map.moveTo(0, -24); map.lineTo(16, 16); map.lineTo(0, 7); map.lineTo(-16, 16);
  map.closePath(); map.fill(); map.stroke();
  map.restore();

  // frame: compass and region name
  map.fillStyle = '#f4e6b8';
  map.font = '700 30px Inter, sans-serif';
  map.textAlign = 'center';
  map.fillText('N', 340, 40);
  map.beginPath(); map.moveTo(340, 48); map.lineTo(331, 66); map.lineTo(349, 66); map.closePath(); map.fill();
  map.textAlign = 'left';
  map.font = '700 24px Inter, sans-serif';
  map.fillText(regionName(level), 24, 656);
}

mapCanvas.addEventListener('click', toggleMap);
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM' && !event.repeat) toggleMap();
});

// ============================================
// MISSION OBJECTS
// ============================================

function glow(color, intensity = 1.5) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.3 });
}

// 1. The first spark
const sparkPos = V(-11, 1.1, 3);
const firstSpark = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 2), glow(0xfff2b0, 3));
firstSpark.position.copy(sparkPos);
scene.add(firstSpark);

// Flowers (mission 2 and 5)
function makeFlower(x, z, color, scale) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.06, 0.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x3f6b52 })
  );
  stem.position.y = 0.4;
  group.add(stem);

  const material = new THREE.MeshStandardMaterial({ color: 0x59707a, roughness: 0.4 });
  const petals = [];
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group();
    pivot.position.y = 0.82;
    pivot.rotation.y = (i / 7) * Math.PI * 2;
    const hinge = new THREE.Group();
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), material);
    petal.scale.set(0.7, 0.2, 1.5);
    petal.position.z = 0.27;
    hinge.rotation.x = -1.25;
    hinge.add(petal);
    pivot.add(hinge);
    group.add(pivot);
    petals.push(hinge);
  }

  const center = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), glow(0x556066, 0.2));
  center.position.y = 0.86;
  group.add(center);
  scene.add(group);

  return { group, petals, material, center, color, awake: false, open: 0 };
}

const firstFlower = makeFlower(11, 4, 0x4fd8ff, 1.4);
const buds = [
  makeFlower(-13, 15, 0xff7fc4, 1),
  makeFlower(15, 13, 0xffc34d, 1),
  makeFlower(-19, 1, 0xb18cff, 1),
  makeFlower(19, -2, 0xff8a6b, 1)
];

function wake(flower) {
  flower.awake = true;
  flower.material.color.set(flower.color);
  flower.material.emissive.set(flower.color);
  flower.material.emissiveIntensity = 0.7;
  flower.center.material.color.set(0xfff6cc);
  flower.center.material.emissive.set(0xfff6cc);
  flower.center.material.emissiveIntensity = 2.5;
}

// 3. Ancient stones and bridge
const stones = [[-18, -11], [18, -13], [2, 21]].map(([x, z]) => {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 2.2, 6), rockMaterial);
  pillar.position.y = 1.1;
  group.add(pillar);
  const rune = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 8, 32), glow(0x3a4c58, 0.2));
  rune.position.y = 1.5;
  rune.rotation.x = Math.PI / 2;
  group.add(rune);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), rune.material);
  gem.position.y = 2.65;
  group.add(gem);
  scene.add(group);
  solids.push({ x, z, r: 0.85 });
  return { group, rune, gem, awake: false };
});

const planks = [makeBridge(0, -27.4, 0, -35.8)];
planks[0].position.y = -6;
planks[0].visible = false;
scene.add(planks[0]);
let bridgeOpen = false;

// 4. Water source
const spring = new THREE.Group();
spring.position.set(0, 0, -52);
const basin = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.32, 8, 12), rockMaterial);
basin.rotation.x = Math.PI / 2;
basin.position.y = 0.2;
spring.add(basin);
scene.add(spring);

const waterUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
const waterMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  uniforms: waterUniforms,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime;
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      float wave = sin(vUv.y * 28.0 + uTime * 4.0 + sin(vUv.x * 12.0) * 2.0);
      vec3 color = mix(vec3(0.02, 0.28, 0.5), vec3(0.5, 0.95, 1.1), smoothstep(0.55, 1.0, wave));
      gl_FragColor = vec4(color, uOpacity * 0.82);
    }`
});

const pool = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), waterMaterial);
pool.rotation.x = -Math.PI / 2;
pool.position.set(0, 0.22, -52);
scene.add(pool);

const stream = new THREE.Mesh(new THREE.PlaneGeometry(1, 9), waterMaterial);
stream.rotation.x = -Math.PI / 2;
stream.position.set(0, 0.03, -56.5);
scene.add(stream);

const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(1, 7), waterMaterial);
waterfall.position.set(0, -3.5, -61.05);
scene.add(waterfall);
let waterOn = false;

// 5. Butterflies
const wingGeometry = new THREE.CircleGeometry(0.16, 12);
wingGeometry.translate(0.15, 0, 0);
wingGeometry.rotateX(-Math.PI / 2);

const butterflies = Array.from({ length: 50 }, (_, i) => {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    color: [0xff9ad1, 0xffd666, 0x8ef5ff, 0xc3a6ff][i % 4],
    side: THREE.DoubleSide
  });
  const left = new THREE.Mesh(wingGeometry, material);
  const right = new THREE.Mesh(wingGeometry, material);
  right.rotation.y = Math.PI;
  group.add(left, right);
  group.visible = false;
  scene.add(group);
  return { group, left, right, home: spot(3, 22), r: rand(0.6, 2.2), s: rand(0.4, 1), phase: rand(0, 6) };
});
let butterfliesOn = false;

// 6. Heart tree
const heartTree = new THREE.Group();
heartTree.position.set(0, 0, -12);
scene.add(heartTree);

const giantTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.2, 5, 10), barkMaterial);
giantTrunk.position.y = 2.5;
heartTree.add(giantTrunk);

for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2;
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 2.6, 7), barkMaterial);
  limb.position.set(Math.cos(a), 5.1, Math.sin(a));
  limb.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
  heartTree.add(limb);
}

const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 2), glow(0x33454f, 0.3));
heart.position.set(0, 2.2, 0.95);
heartTree.add(heart);

const canopyMaterial = new THREE.MeshStandardMaterial({
  color: 0x56e0b0, emissive: 0x137a68, emissiveIntensity: 0.9, flatShading: true
});
const canopy = new THREE.Group();
canopy.position.y = 6.2;
for (let i = 0; i < 22; i++) {
  const clump = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(0.8, 1.4), 1), canopyMaterial);
  clump.position.set(rand(-2.8, 2.8), rand(-0.5, 1.8), rand(-2.4, 2.4));
  canopy.add(clump);
}
canopy.scale.setScalar(0.001);
heartTree.add(canopy);
let heartPower = 0;

// 7. Final seed
const seed = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 2), glow(0xffe07a, 3));
seed.position.set(0, 1, -7);
seed.visible = false;
scene.add(seed);

// Light beams that show where to go
const beacons = Array.from({ length: 8 }, () => {
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.4, 12, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x8ff5ff, transparent: true, opacity: 0.13,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    })
  );
  beacon.visible = false;
  scene.add(beacon);
  return beacon;
});

// ============================================
// MISSIONS
// ============================================

const missions = [
  {
    title: 'The Forgotten Whisper',
    text: 'Follow the beam of light and touch the first spark.',
    targets: () => [sparkPos]
  },
  {
    title: 'A Flower Remembers',
    text: 'Go to the sleeping flower and press E.',
    targets: () => [firstFlower.group.position]
  },
  {
    title: 'The Broken Memory',
    text: 'Press E near the three ancient stones to restore the bridge.',
    targets: () => stones.filter((s) => !s.awake).map((s) => s.group.position)
  },
  {
    title: 'The Last Drop',
    text: 'Cross the bridge and press E at the dry spring.',
    targets: () => [spring.position]
  },
  {
    title: 'The First Visitor',
    text: 'Wake the four sleeping flowers to call the butterflies.',
    targets: () => buds.filter((b) => !b.awake).map((b) => b.group.position)
  },
  {
    title: 'The Heart of Everything',
    text: 'Give the giant tree three energy pulses (E).',
    targets: () => [heartTree.position]
  },
  {
    title: 'The Infinite Beginning',
    text: 'Find the final seed and press E.',
    targets: () => [seed.position]
  }
];

let current = 0;
let finished = false;

const progress = $('progress');
missions.forEach(() => progress.appendChild(document.createElement('i')));

function showMessage(text) {
  $('message').textContent = text;
}

function updateHud() {
  const m = missions[current];
  $('missionLabel').textContent = `MEMORY ${current + 1} OF ${missions.length}`;
  $('missionTitle').textContent = m.title;
  $('missionText').textContent = m.text;
  [...progress.children].forEach((dot, i) => dot.classList.toggle('done', i < current || finished));
  $('worldLabel').textContent = current < 2
    ? 'A WORLD WAITING TO AWAKEN'
    : current < 5 ? 'THE WORLD IS AWAKENING' : 'A LIVING WORLD';
}

let audio = null;
let sfxBus = null;

function applyAudio() {
  // volumes are handled in audio.js
}

function chime(base) {
  if (!audio || !sfxBus) return;
  [1, 1.25, 1.5, 2].forEach((ratio, i) => {
    const start = audio.currentTime + i * 0.09;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = base * ratio;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.09, start + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1);
    osc.connect(gain).connect(sfxBus);
    osc.start(start);
    osc.stop(start + 1.05);
  });
}

function flashColor(color) {
  $('flash').style.background = color;
  $('flash').style.opacity = '0.35';
  setTimeout(() => { $('flash').style.opacity = '0'; }, 220);
}

function complete(message) {
  showMessage(message);
  flashColor('#a9f8ff');
  sound.sfx('objective');
  shake = 0.35;
  burst(fxGold, V(spirit.position.x, 2, spirit.position.z), 260, 9);
  for (let n = 0; n < 160; n++) {
    spawn(fxGold, spirit.position.x + rand(-0.7, 0.7), rand(0, 2), spirit.position.z + rand(-0.7, 0.7),
      0, rand(3, 12), 0, rand(0.15, 0.4), rand(0.8, 1.8));
  }
  if (current === 6) { // the story's last mission
    finished = true;
    state = 'end';
    enemies.forEach((enemy) => { enemy.group.visible = false; });
    releaseMouse();
    updateHud();
    showGlobe($('endScreen'), 3);
    sound.sfx('unlock');
    setTimeout(() => $('endScreen').classList.remove('hidden'), 3500);
    return;
  }
  current += 1;
  if (current === 6) seed.visible = true;
  updateHud();
  if (levels[level + 1] && current === levels[level + 1].first) {
    state = 'level';
    $('levelDone').textContent = `LEVEL ${level + 1} COMPLETE`;
    $('levelNext').textContent = `Next: ${regionName(level + 1)}. Less time, more danger.`;
    sound.sfx('unlock');
    showGlobe($('levelScreen'), level + 1);
    $('levelScreen').classList.remove('hidden');
    releaseMouse();
  }
}

// ============================================
// ENEMIES - SHADOW WRAITHS
// ============================================

const shadowMaterial = new THREE.MeshStandardMaterial({
  color: 0x12071c, emissive: 0x2b0630, roughness: 0.5, transparent: true, opacity: 0.94, flatShading: true
});
const redEye = new THREE.MeshBasicMaterial({ color: 0xff2440 });
redEye.color.multiplyScalar(2.5);

const enemies = Array.from({ length: 4 }, () => {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  return { group, tails: [], kind: -1, home: V(), stun: 0 };
});

function setDesign(enemy, kind) {
  if (enemy.kind === kind) return;
  enemy.group.children.slice().forEach((child) => {
    child.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    enemy.group.remove(child);
  });
  const monster = makeMonster(kind);
  monster.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  enemy.group.add(monster.group);
  enemy.tails = monster.tails;
  enemy.kind = kind;
}

// monsters grow with every level
const monsterSize = () => [1, 1.3, 1.6][level] ?? Math.min(1.7 + (level - 3) * 0.1, 2.3);

// ============================================
// LEVELS
// ============================================

const levels = [
  { name: 'DEAD WORLD', first: 0, time: 150, speed: 3.6, homes: [[-19, -13]] },
  { name: 'AWAKENING WORLD', first: 2, time: 135, speed: 4.5, homes: [[-19, -15], [21, 6], [4, -46]] },
  { name: 'LIVING WORLD', first: 5, time: 120, speed: 5.4, homes: [[-21, 0], [21, -6], [12, -21], [-10, 18]] }
];

let level = 0;
let timeLeft = levels[0].time;
let hearts = 3;
let safeTime = 0;

function setupLevel(index) {
  level = index;
  timeLeft = levels[level].time;
  hearts = 3;
  safeTime = 3;
  enemies.forEach((enemy, i) => {
    const home = levels[level].homes[i];
    enemy.group.visible = Boolean(home);
    if (!home) return;
    setDesign(enemy, level % 5);
    enemy.home.set(home[0], 1, home[1]);
    enemy.group.position.copy(enemy.home);
    enemy.stun = 0;
  });
  const island = endless ? endless.world : MAIN;
  const keep = [spirit.position, sparkPos, V(0, 0, 5), seed.position, ...[firstFlower, ...buds, ...stones, ...(endless ? endless.world.buds : [])].map((o) => o.group.position)];
  traps.setup(level + 1, island, (x, z) => keep.every((k) => Math.hypot(x - k.x, z - k.z) > 4.5) && solids.every((o) => Math.hypot(x - o.x, z - o.z) > 2),
    endless ? endless.world.bridge : level > 0 ? { ax: 0, az: -27.4, bx: 0, bz: -35.8 } : null);
  updateStats();
}

const STORY_TASKS = ['TOUCH THE LIGHT', 'WAKE THE FLOWER', 'WAKE 3 STONES', 'OPEN THE SPRING', 'WAKE 4 FLOWERS', 'PULSE THE TREE 3 TIMES', 'FIND THE SEED'];
const TASKS = {
  wake: { label: 'WAKE FLOWERS', help: (n) => `press E at all ${n} flowers.` },
  collect: { label: 'COLLECT SPARKS', help: (n) => `walk into all ${n} golden sparks.` },
  hunt: { label: 'STUN SHADOWS', help: (n) => `stun the shadows ${n} times with E.` },
  survive: { label: 'SURVIVE', help: () => 'stay alive until the timer ends.' }
};
const taskText = () => {
  if (!endless) return STORY_TASKS[current] || '';
  const t = TASKS[endless.task];
  return endless.task === 'survive' ? t.label : `${t.label} ${endless.done}/${endless.need}`;
};

function updateStats() {
  const seconds = Math.max(Math.ceil(timeLeft), 0);
  $('timer').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  $('timer').classList.toggle('danger', seconds <= 20);
  $('hearts').textContent = '\u2665'.repeat(hearts) + '\u2661'.repeat(3 - hearts);
  $('levelName').textContent = `LEVEL ${level + 1} \u00b7 ${regionName(level).toUpperCase()} \u00b7 ${taskText()}`;
}

function hurt(text) {
  if (safeTime > 0 || state !== 'playing') return;
  hearts -= 1;
  sound.sfx('hurt');
  safeTime = 2;
  shake = 0.6;
  flashColor('#ff2448');
  showMessage(text);
  updateStats();
  if (hearts <= 0) gameOver('A trap took your light.');
}

function gameOver(reason) {
  state = 'over';
  sound.sfx('gameover');
  $('overReason').textContent = reason;
  $('overScreen').classList.remove('hidden');
  releaseMouse();
}

function updateEnemies(dt, time) {
  safeTime -= dt;
  enemies.forEach((enemy, i) => {
    if (!enemy.group.visible) return;
    const pos = enemy.group.position;
    enemy.tails.forEach((tail, j) => { tail.rotation.z = Math.sin(time * 5 + j) * 0.35; });
    enemy.stun -= dt;
    const size = monsterSize();
    enemy.group.scale.setScalar(size * (enemy.stun > 0 ? 0.65 : 1 + Math.sin(time * 4 + i) * 0.06));
    pos.y = size + Math.sin(time * 2 + i * 2) * 0.2;
    if (state !== 'playing' || enemy.stun > 0) return;

    const away = Math.hypot(spirit.position.x - pos.x, spirit.position.z - pos.z);
    const chasing = away < 11;
    if (chasing && !enemy.aggro) sound.sfx('detect', away);
    enemy.aggro = chasing;
    const goalX = chasing ? spirit.position.x : enemy.home.x + Math.cos(time * 0.5 + i) * 3;
    const goalZ = chasing ? spirit.position.z : enemy.home.z + Math.sin(time * 0.5 + i) * 3;
    const dx = goalX - pos.x;
    const dz = goalZ - pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.1) {
      const step = Math.min(levels[level].speed * (chasing ? 1 : 0.6) * dt, d);
      pos.x += (dx / d) * step;
      pos.z += (dz / d) * step;
      enemy.group.rotation.y = Math.atan2(dx, dz);
    }

    if (away < 0.7 + size * 0.4 && jumpHeight < 0.9 && safeTime <= 0) {
      hearts -= 1;
      safeTime = 2.5;
      enemy.stun = 1.5;
      flashColor('#ff2448');
      shake = 0.6;
      burst(fxRed, V(spirit.position.x, 1.2, spirit.position.z), 200, 7);
      sound.sfx('hurt');
      showMessage('The shadow touched you! Run, or press E to stun it.');
      updateStats();
      if (hearts <= 0) gameOver('The shadows took your light.');
    }
  });
}

function stunEnemies() {
  let hit = false, fresh = 0;
  enemies.forEach((enemy) => {
    if (!enemy.group.visible || !near(enemy.group.position, 5)) return;
    if (enemy.stun <= 0) fresh += 1;
    const dx = enemy.group.position.x - spirit.position.x;
    const dz = enemy.group.position.z - spirit.position.z;
    const d = Math.hypot(dx, dz) || 1;
    enemy.group.position.x += (dx / d) * 2.5;
    enemy.group.position.z += (dz / d) * 2.5;
    enemy.stun = 4;
    sound.sfx('enemyHit');
    burst(fxRed, enemy.group.position, 90, 6);
    hit = true;
  });
  return { any: hit, fresh };
}

// ============================================
// ENERGY PULSE
// ============================================

const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.86, 1, 96),
  new THREE.MeshBasicMaterial({
    color: 0x91f5ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  })
);
ring.rotation.x = -Math.PI / 2;
scene.add(ring);

const wave = new THREE.Mesh(
  new THREE.SphereGeometry(1, 48, 24),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 3.0);
        gl_FragColor = vec4(0.35, 0.9, 1.0, rim * uOpacity);
      }`
  })
);
scene.add(wave);

let pulseTime = 9;

function near(target, range) {
  return Math.hypot(spirit.position.x - target.x, spirit.position.z - target.z) < range;
}

function pulse() {
  if (pulseTime < 0.9) return;
  pulseTime = 0;
  ring.position.set(spirit.position.x, 0.08, spirit.position.z);
  wave.position.set(spirit.position.x, 1, spirit.position.z);
  sound.sfx('pulse');
  shake = 0.18;
  burst(fxBlue, V(spirit.position.x, 1, spirit.position.z), 220, 8, 3);
  for (let n = 0; n < 90; n++) {
    const a = (n / 90) * Math.PI * 2;
    spawn(fxWhite, spirit.position.x, 0.15, spirit.position.z, Math.cos(a) * 7, 0, Math.sin(a) * 7, 0.25, 0.8);
  }
  if (finished) return;
  const hit = stunEnemies();
  if (endless?.task === 'hunt' && hit.fresh) return addProgress(hit.fresh);
  const say = (text) => showMessage(hit.any ? 'The shadow is stunned!' : text);
  if (endless) return pulseEndless(say);

  if (current === 1 && near(firstFlower.group.position, 3.5)) {
    wake(firstFlower);
    sound.sfx('flower');
    complete('A small beginning... the flower remembers!');
  } else if (current === 2) {
    const stone = stones.find((s) => !s.awake && near(s.group.position, 3.5));
    if (!stone) return say('Move closer to a sleeping stone.');
    stone.awake = true;
    sound.sfx('stone');
    stone.rune.material.color.set(0x8ff5ff);
    stone.rune.material.emissive.set(0x35dfff);
    stone.rune.material.emissiveIntensity = 2.5;
    const left = stones.filter((s) => !s.awake).length;
    if (left) return showMessage(`The stone wakes. ${left} more to find.`);
    bridgeOpen = true;
    planks.forEach((p) => { p.visible = true; });
    sound.sfx('bridge');
    complete('The bridge remembers its shape!');
  } else if (current === 3 && near(spring.position, 3.8)) {
    waterOn = true;
    sound.sfx('water');
    complete('Water flows again!');
  } else if (current === 4) {
    const bud = buds.find((b) => !b.awake && near(b.group.position, 3.5));
    if (!bud) return say('Move closer to a sleeping flower.');
    wake(bud);
    sound.sfx('flower');
    const left = buds.filter((b) => !b.awake).length;
    if (left) return showMessage(`A flower opens. ${left} more to wake.`);
    butterfliesOn = true;
    butterflies.forEach((b) => { b.group.visible = true; });
    complete('The butterflies have returned!');
  } else if (current === 5 && near(heartTree.position, 4.5)) {
    heartPower += 1;
    sound.sfx('heart');
    heart.material.color.set(0x9fffe0);
    heart.material.emissive.set(0x3cffc0);
    heart.material.emissiveIntensity = heartPower;
    if (heartPower < 3) return showMessage(`The heart beats... ${3 - heartPower} more.`);
    complete('The ancient tree is awake! A seed has appeared.');
  } else if (current === 6 && near(seed.position, 3)) {
    complete('Every universe begins with something small.');
  } else {
    say('Follow the beam of light, then press E.');
  }
}

// ============================================
// ENDLESS WORLDS - LEVEL 4 AND BEYOND
// ============================================

const themes = [
  { name: 'EMERALD FOREST', ground: 0x3f8a4c, leaf: 0x3fd68a, bloom: 0xfff08a, top: 0x1d4f9e, bottom: 0x9fe3c9 },
  { name: 'BLOSSOM VALLEY', ground: 0x5a8f55, leaf: 0xff9ccc, bloom: 0xffffff, top: 0x5b4fa8, bottom: 0xffb7c9 },
  { name: 'GOLDEN HIGHLANDS', ground: 0x9a8a3c, leaf: 0xffa63d, bloom: 0xff5f45, top: 0x2d5c9c, bottom: 0xffc56e },
  { name: 'CRYSTAL SNOW', ground: 0xb9d6e8, leaf: 0xbdf3ff, bloom: 0x7fb4ff, top: 0x163a72, bottom: 0xbfe4ff },
  { name: 'VIOLET DREAM', ground: 0x4b3f7d, leaf: 0xb07cff, bloom: 0x7ffff0, top: 0x0e0a35, bottom: 0x8a4fb0 }
];

const worlds = [];
let endless = null;

function addInstances(world, geometry, material, items, grows) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  world.group.add(mesh);
  const layer = { mesh, items, grows };
  world.layers.push(layer);
  placeInstances(layer, grows ? world.growth : 1);
}

function placeInstances({ mesh, items }, growth) {
  items.forEach((item, i) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(0, item.turn, 0);
    dummy.scale.setScalar(item.s * growth);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

function buildIsland(number) {
  const theme = themes[(number - 1) % themes.length];
  const previous = worlds.length ? worlds[worlds.length - 1] : FAR;
  const r = Math.min(17 + number * 2, 32);
  const angle = number === 1 ? 0.5 : rand(-0.8, 0.8);
  const distance = previous.r + r + 9;
  const x = previous.x + Math.sin(angle) * distance;
  const z = previous.z - Math.cos(angle) * distance;
  const ux = Math.sin(angle);
  const uz = -Math.cos(angle);

  const world = { x, z, r, theme, group: new THREE.Group(), layers: [], materials: [], growth: 0.15, shown: 0.15 };
  const material = (color, extra = {}) => {
    const made = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
    world.materials.push(made);
    return made;
  };
  const add = (geometry, mat, px, py, pz) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(px, py, pz);
    mesh.receiveShadow = true;
    world.group.add(mesh);
    return mesh;
  };

  add(new THREE.CylinderGeometry(r, r * 0.92, 1, 72), material(theme.ground, { map: soilTexture }), x, -0.5, z);
  add(new THREE.ConeGeometry(r * 0.93, r * 0.95, 16, 4), rockMaterial, x, -1 - r * 0.475, z).rotation.x = Math.PI;

  // bridge from the previous island
  const from = previous.r - 1.5;
  const to = distance - r + 1.5;
  world.bridge = {
    ax: previous.x + ux * from, az: previous.z + uz * from,
    bx: previous.x + ux * to, bz: previous.z + uz * to
  };
  world.bridgeMesh = makeBridge(world.bridge.ax, world.bridge.az, world.bridge.bx, world.bridge.bz);
  world.bridgeMesh.position.y = -0.08;
  world.group.add(world.bridgeMesh);

  const around = (count, min, max, y, sizeFrom, sizeTo) => Array.from({ length: count }, () => {
    const a = rand(0, Math.PI * 2);
    const d = Math.sqrt(rand(min * min, max * max));
    return { x: x + Math.cos(a) * d, y, z: z + Math.sin(a) * d, s: rand(sizeFrom, sizeTo), turn: rand(0, 6) };
  });
  const rich = Math.min(number, 8);

  addInstances(world, new THREE.ConeGeometry(0.025, 0.45, 3),
    material(theme.leaf, { emissive: theme.leaf, emissiveIntensity: 0.12 }),
    around(2500 + rich * 500, 0, r - 0.5, 0.18, 0.6, 1.4), true);
  addInstances(world, new THREE.IcosahedronGeometry(0.11, 0),
    material(theme.bloom, { emissive: theme.bloom, emissiveIntensity: 0.8 }),
    around(100 + rich * 70, 2, r - 1, 0.25, 0.6, 1.3), true);

  const trees = around(12 + rich * 4, 6, r - 1.5, 1.2, 0.8, 1.5);
  addInstances(world, lumpy(new THREE.CylinderGeometry(0.12, 0.28, 2.4, 8, 6), 0.14, 1, false), barkMaterial,
    trees.map((t) => ({ ...t, y: 1.2 * t.s })), false);
  addInstances(world, lumpy(new THREE.IcosahedronGeometry(1.05, 2), 0.35, 2),
    material(theme.leaf, { emissive: theme.leaf, emissiveIntensity: 0.18, flatShading: true }),
    trees.map((t) => ({ ...t, y: 2.8 * t.s })), true);

  world.solids = trees.map((t) => ({ x: t.x, z: t.z, r: 0.25 * t.s + 0.35 }));
  if (number >= 4) world.solids.push({ x, z, r: 2 });

  // every level adds something new on top of the earlier ones
  addInstances(world, new THREE.OctahedronGeometry(0.45),
    material(theme.bloom, { emissive: theme.bloom, emissiveIntensity: 1.2 }),
    around(8 + rich * 3, r - 4, r - 1, 0.7, 0.6, 1.6), false);
  addInstances(world, new THREE.DodecahedronGeometry(0.9), rockMaterial,
    around(18 + rich * 3, r + 3, r + 14, 0, 0.4, 1.8).map((i) => ({ ...i, y: rand(-3, 9) })), false);

  if (number >= 2) {
    addInstances(world, new THREE.SphereGeometry(0.18, 12, 10),
      material(0xffd36b, { emissive: 0xffb02e, emissiveIntensity: 2 }),
      around(20 + rich * 5, 3, r - 2, 0, 0.7, 1.3).map((i) => ({ ...i, y: rand(2.5, 6) })), true);
  }
  if (number >= 3) {
    [0xff5f6d, 0xffc45c, 0x6dff9e, 0x5cc8ff, 0xb37bff].forEach((color, i) => {
      const bow = add(new THREE.TorusGeometry(r * 0.8 - i * 0.7, 0.3, 8, 64, Math.PI),
        material(color, { emissive: color, emissiveIntensity: 0.6, transparent: true, opacity: 0.55 }),
        x + ux * r * 0.6, 0, z + uz * r * 0.6);
      bow.rotation.y = Math.atan2(ux, uz);
    });
  }
  if (number >= 4) {
    add(new THREE.CylinderGeometry(0.8, 1.7, 9, 10), barkMaterial, x, 4.5, z);
    add(new THREE.IcosahedronGeometry(4.5, 1),
      material(theme.leaf, { emissive: theme.leaf, emissiveIntensity: 0.5, flatShading: true }), x, 11, z);
  }
  if (number >= 5) {
    for (let i = 0; i < 3; i++) {
      const halo = add(new THREE.TorusGeometry(7 + i * 2, 0.09, 8, 90),
        material(theme.bloom, { emissive: theme.bloom, emissiveIntensity: 2 }), x, 14 + i, z);
      halo.rotation.x = Math.PI / 2 + (i - 1) * 0.3;
    }
  }

  const count = Math.min(3 + Math.floor(number / 2), 7);
  world.buds = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + rand(-0.2, 0.2);
    const d = r * rand(0.45, 0.8);
    return makeFlower(x + Math.cos(a) * d, z + Math.sin(a) * d, theme.bloom, 1.5);
  });

  scene.add(world.group);
  worlds.push(world);

  // forget very old islands so the game stays fast
  if (worlds.length > 4) {
    const old = worlds.shift();
    scene.remove(old.group);
    old.buds.forEach((bud) => scene.remove(bud.group));
    old.group.traverse((object) => { if (object.isMesh) object.geometry.dispose(); });
    old.materials.forEach((m) => m.dispose());
    worlds[0].bridge = null;
    worlds[0].bridgeMesh.visible = false;
  }
  return world;
}

missions.push({
  title: 'Endless Worlds',
  text: 'Wake every flower on the new island.',
  targets: () => {
    if (!endless || endless.task === 'survive') return [];
    if (endless.task === 'hunt') return enemies.filter((e) => e.group.visible).map((e) => e.group.position);
    return endless.world.buds.filter((b) => !b.awake).map((b) => b.group.position);
  }
});

function nextIsland() {
  const number = level - 1; // level index 3 is the first endless island
  const world = buildIsland(number);
  const speed = Math.min(5.8 + number * 0.2, 8);
  const homes = Array.from({ length: Math.min(1 + Math.ceil(number / 2), 4) }, (_, i) => [
    world.x + Math.cos(i * 1.7) * world.r * 0.65,
    world.z + Math.sin(i * 1.7) * world.r * 0.65
  ]);
  const task = ['wake', 'collect', 'hunt', 'survive'][(number - 1) % 4]; // a new kind of task each level
  const need = task === 'hunt' ? 3 + Math.floor(number / 4) : task === 'survive' ? 1 : world.buds.length;
  const time = task === 'survive' ? Math.min(40 + number * 2, 75) : Math.max(60, 115 - number * 5);
  levels[level + 1] = { name: world.theme.name, time, speed, homes };
  clearOrbs();
  endless = { world, start: spirit.position.clone(), task, need, done: 0 };
  setupLevel(level + 1);
  makeOrbs();
  updateHud();
  showMessage(`${world.theme.name}: cross the bridge and ${TASKS[task].help(need)}`);
}

// golden sparks for the collecting task
let orbs = [];
function clearOrbs() {
  orbs.forEach((orb) => { scene.remove(orb.mesh); orb.mesh.geometry.dispose(); orb.mesh.material.dispose(); });
  orbs = [];
}
function makeOrbs() {
  clearOrbs();
  if (endless.task !== 'collect') return;
  orbs = endless.world.buds.map((bud) => {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), new THREE.MeshStandardMaterial({ color: 0xffd35a, emissive: 0xffaa22, emissiveIntensity: 3 }));
    mesh.position.set(bud.group.position.x, 1.5, bud.group.position.z);
    scene.add(mesh);
    return { mesh, bud };
  });
}

function startEndless() {
  finished = false;
  current = 7;
  level = 2;
  $('endScreen').classList.add('hidden');
  nextIsland();
  play();
}

function pulseEndless(say) {
  if (endless.task !== 'wake') return say(TASKS[endless.task].help(endless.need).replace(/^./, (c) => c.toUpperCase()));
  const bud = endless.world.buds.find((b) => !b.awake && near(b.group.position, 4));
  if (!bud) return say('Follow the stars on your map, then press E.');
  wake(bud);
  burst(fxGold, V(bud.group.position.x, 1.5, bud.group.position.z), 200, 8);
  sound.sfx('flower');
  addProgress(1);
}

function addProgress(n) {
  if (state !== 'playing' || endless.done >= endless.need) return;
  endless.done = Math.min(endless.done + n, endless.need);
  endless.world.growth = 0.15 + 0.85 * (endless.done / endless.need);
  updateStats();
  const left = endless.need - endless.done;
  if (left) return showMessage(`The island grows. ${left} more to go.`);
  flashColor('#fff3c4');
  shake = 0.4;
  state = 'level';
  $('levelDone').textContent = `LEVEL ${level + 1} COMPLETE`;
  $('levelNext').textContent = 'A bigger world is waiting, with less time.';
  sound.sfx('unlock');
  showGlobe($('levelScreen'), level + 1);
  $('levelScreen').classList.remove('hidden');
  releaseMouse();
}

function retryEndless() {
  endless.done = 0;
  endless.world.buds.forEach((bud) => {
    bud.awake = false;
    bud.open = 0;
    bud.petals.forEach((hinge) => { hinge.rotation.x = -1.25; });
    bud.material.color.set(0x59707a);
    bud.material.emissiveIntensity = 0;
    bud.center.material.emissiveIntensity = 0.2;
  });
  endless.world.growth = 0.15;
  spirit.position.set(endless.start.x, 0, endless.start.z);
  jumpHeight = jumpSpeed = 0;
  $('overScreen').classList.add('hidden');
  setupLevel(level);
  makeOrbs();
  play();
}

function updateEndless(dt) {
  if (!endless) return;
  orbs.forEach((orb) => {
    orb.mesh.rotation.y += dt * 2.5;
    if (state !== 'playing' || !orb.mesh.visible || !near(orb.mesh.position, 1.6)) return;
    orb.mesh.visible = false;
    wake(orb.bud);
    burst(fxGold, orb.mesh.position, 120, 7);
    sound.sfx('flower');
    addProgress(1);
  });
  worlds.forEach((world) => {
    if (Math.abs(world.growth - world.shown) < 0.004) return;
    world.shown += (world.growth - world.shown) * Math.min(dt * 2, 1);
    world.layers.forEach((layer) => { if (layer.grows) placeInstances(layer, world.shown); });
  });
  const theme = endless.world.theme;
  const blend = Math.min(dt * 0.8, 1);
  skyUniforms.uTop.value.lerp(new THREE.Color(theme.top), blend);
  skyUniforms.uBottom.value.lerp(new THREE.Color(theme.bottom), blend);
  scene.fog.color.copy(skyUniforms.uBottom.value).multiplyScalar(0.7);
  scene.fog.density = 0.006;
}

// Brings back everything the story has already finished
function restoreStory(upToLevel) {
  wake(firstFlower);
  if (upToLevel < 2) return;
  stones.forEach((stone) => {
    stone.awake = true;
    stone.rune.material.color.set(0x8ff5ff);
    stone.rune.material.emissive.set(0x35dfff);
    stone.rune.material.emissiveIntensity = 2.5;
  });
  bridgeOpen = true;
  planks.forEach((plank) => { plank.visible = true; });
  waterOn = true;
  buds.forEach(wake);
  butterfliesOn = true;
  butterflies.forEach((b) => { b.group.visible = true; });
}

// ============================================
// INPUT, CAMERA, MENUS
// ============================================

const keys = {};
let state = 'intro';
let runOn = false;
let yaw = 0;
let pitch = 0.36;
let zoom = 9;
let dragging = false;
let jumpHeight = 0;
let jumpSpeed = 0;

let freeMouse = false;
const mouseLocked = () => document.pointerLockElement === renderer.domElement;

const isPhone = matchMedia('(pointer: coarse)').matches;

function lockMouse() {
  freeMouse = false;
  if (isPhone) return; // phones look by dragging
  const request = renderer.domElement.requestPointerLock?.();
  request?.catch?.(() => {}); // browser may refuse; clicking the game tries again
}

function releaseMouse() {
  Object.keys(keys).forEach((k) => { keys[k] = false; });
  if (mouseLocked()) document.exitPointerLock();
}

function play() {
  state = 'playing';
  ['startScreen', 'pauseScreen', 'levelScreen', 'endScreen'].forEach((id) => $(id).classList.add('hidden'));
  lockMouse();
}

function pause() {
  state = 'paused';
  $('pauseScreen').classList.remove('hidden');
  releaseMouse();
}

function toggleRun() {
  runOn = !runOn;
  $('runButton').textContent = runOn ? 'RUN: ON (R)' : 'RUN: OFF (R)';
  $('runButton').classList.toggle('on', runOn);
}

const KEYMAP = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD', w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD' };
const keyCode = (event) => KEYMAP[event.code] || KEYMAP[event.key?.toLowerCase()] || event.code;

window.addEventListener('keydown', (event) => {
  if (state === 'intro') return endIntro();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (event.code === 'Escape') {
    if (state === 'playing') pause();
    else if (state === 'paused') play();
    return;
  }
  if (state !== 'playing') return;
  if (event.code.startsWith('Control')) {
    if (event.repeat) return;
    if (mouseLocked()) {
      freeMouse = true;
      document.exitPointerLock();
      showMessage('Mouse is free. Press Ctrl or click the game to look again.');
    } else lockMouse();
    return;
  }
  if (event.ctrlKey) event.preventDefault();
  keys[keyCode(event)] = true;
  if (event.code === 'Space') {
    event.preventDefault();
    if (jumpHeight === 0) {
      jumpSpeed = 6;
      sound.sfx('jump');
    }
  }
  if (event.code === 'KeyE' && !event.repeat) pulse();
  if (event.code === 'KeyR' && !event.repeat) toggleRun();
});

window.addEventListener('beforeunload', (event) => { if (state === 'playing') event.preventDefault(); });
window.addEventListener('keyup', (event) => { keys[keyCode(event)] = false; });
window.addEventListener('focus', () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); });
window.addEventListener('blur', () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); });

// Free mouse look: click the game once, then just move the mouse
let lookId = null;
let touchPrev = null;
renderer.domElement.addEventListener('pointerdown', (event) => {
  dragging = true;
  if (event.pointerType === 'touch') { lookId = event.pointerId; touchPrev = { x: event.clientX, y: event.clientY }; }
  if (state !== 'playing') return;
  if (mouseLocked()) pulse();
  else if (event.pointerType !== 'touch') lockMouse();
});
const endLook = (event) => {
  if (event.pointerType !== 'touch' || event.pointerId === lookId) dragging = false;
};
window.addEventListener('pointerup', endLook);
window.addEventListener('pointercancel', endLook);
document.addEventListener('pointerlockchange', () => {
  if (!mouseLocked() && !freeMouse && state === 'playing') pause();
});
window.addEventListener('pointermove', (event) => {
  let moveX = event.movementX, moveY = event.movementY;
  if (event.pointerType === 'touch') {
    if (event.pointerId !== lookId) return;
    moveX = touchPrev ? event.clientX - touchPrev.x : 0;
    moveY = touchPrev ? event.clientY - touchPrev.y : 0;
    touchPrev = { x: event.clientX, y: event.clientY };
  }
  if (state !== 'playing' || !(mouseLocked() || dragging)) return;
  const sens = settings.camSens * (event.pointerType === 'touch' ? settings.touchSens : settings.mouseSens);
  yaw -= moveX * 0.003 * sens;
  pitch = THREE.MathUtils.clamp(pitch + moveY * 0.0025 * sens * (settings.invertY ? -1 : 1), event.pointerType === 'touch' ? -0.6 : 0.1, event.pointerType === 'touch' ? 1.4 : 1.1);
});
window.addEventListener('wheel', (event) => {
  zoom = THREE.MathUtils.clamp(zoom + event.deltaY * 0.01, 5, 16);
});

function onClick(id, action) {
  $(id).addEventListener('click', (event) => {
    event.target.blur();
    action();
  });
}

function reload(retryLevel) {
  try { sessionStorage.setItem('sparkLevel', retryLevel); sessionStorage.setItem('sparkMenu', '1'); } catch {} // no opening film after a restart
  window.location.reload();
}

function startAudio() {
  sound.start();
  audio = sound.ctx;
  sfxBus = sound.sfxBus;
}

onClick('startButton', () => {
  startAudio();
  play();
});
onClick('endlessButton', () => {
  startAudio();
  restoreStory(2);
  spirit.position.set(0, 0, -48);
  startEndless();
});
onClick('continueButton', startEndless);
onClick('resumeButton', play);
onClick('settingsButton', openSettings);
onClick('pauseSettingsButton', openSettings);
onClick('nextButton', () => {
  if (endless) nextIsland();
  else setupLevel(level + 1);
  play();
});
onClick('runButton', toggleRun);
onClick('skipButton', () => endIntro());
onClick('retryButton', () => (endless ? retryEndless() : reload(level)));
onClick('restartButton', () => reload(0));
onClick('overRestartButton', () => reload(0));
onClick('againButton', () => reload(0));

// ---------- Opening animation ----------
const shots = [
  { from: V(0, 40, 75), to: V(30, 26, 45), look: V(0, 0, -14), text: 'Long ago, this world lost its light.' },
  { from: V(19, 4, 12), to: V(15, 2.5, 8), look: V(11, 1, 4), text: 'The flowers fell asleep. The stones forgot.' },
  { from: V(-13, 3, -6), to: V(-16, 2, -9), look: V(-19, 1.2, -13), text: 'And the shadows came to feed on the silence.' },
  { from: V(5, 3, 15), to: V(1.5, 1.8, 9), look: V(0, 1.3, 5), text: 'Then one small spark fell from the sky.' },
  { from: V(1.6, 1.8, 8), to: V(-1.2, 1.7, 7.6), look: V(0, 1.3, 5), text: 'It became Aether, the keeper of light.' },
  { from: V(0, 6, 22), to: V(0, 22, 48), look: V(0, 3, -10), text: 'PRIME SPARK' }
];
const SHOT = 4.2;
let introTime = 0;
let lastShot = -1;
let landed = false;
let introWait = 0;

function endIntro() {
  if (state !== 'intro') return;
  state = 'menu';
  model.visible = true;
  $('caption').classList.remove('title');
  $('introScreen').classList.add('hidden');
  $('startScreen').classList.remove('hidden');
}

let filmOn = false;

function updateIntro(dt) {
  if (filmOn) return;
  introTime += dt;
  const index = Math.floor(introTime / SHOT);
  if (index >= shots.length) return endIntro();
  const shot = shots[index];
  const t = (introTime % SHOT) / SHOT;
  camera.position.copy(shot.from).lerp(shot.to, t * t * (3 - 2 * t));
  camera.lookAt(shot.look);
  lookAt.copy(shot.look);
  if (index !== lastShot) {
    lastShot = index;
    flashColor(index === 2 ? '#ff2448' : '#ffffff');
  }
  model.visible = index !== 3 || landed;
  introWait -= dt;

  if (index === 0 && introWait <= 0) {
    introWait = 0.25;
    burst(fxBlue, V(rand(-20, 20), rand(3, 10), rand(-30, 10)), 40, 4, 0);
  }
  if (index === 1 && introWait <= 0) {
    introWait = 0.12;
    burst(fxBlue, V(11, 1.2, 4), 14, 2, -1);
  }
  if (index === 2 && introWait <= 0) {
    introWait = rand(0.3, 0.8);
    shake = 0.3;
    flashColor('#7a1030');
    burst(fxRed, V(-19, 1.4, -13), 140, 7, 1);
  }
  if (index === 3 && !landed) {
    const fall = Math.min(t / 0.6, 1);
    const y = 24 * (1 - fall * fall) + 1;
    for (let n = 0; n < 8; n++) {
      spawn(fxGold, rand(-0.2, 0.2), y + rand(0, 1.2), 5 + rand(-0.2, 0.2),
        rand(-0.5, 0.5), rand(0, 2), rand(-0.5, 0.5), rand(0.2, 0.6), rand(0.3, 0.8));
    }
    if (fall >= 1) {
      landed = true;
      shake = 0.7;
      flashColor('#fff3c4');
      burst(fxGold, V(0, 1, 5), 450, 10);
      burst(fxBlue, V(0, 1, 5), 300, 7, 1);
    }
  }
  if (index === 4) {
    const a = introTime * 5;
    spawn(fxBlue, Math.cos(a) * 0.9, (introTime * 0.8) % 2.2, 5 + Math.sin(a) * 0.9, 0, 0.3, 0, 0.18, 1);
    spawn(fxGold, -Math.cos(a) * 0.9, (introTime * 0.8 + 1.1) % 2.2, 5 - Math.sin(a) * 0.9, 0, 0.3, 0, 0.18, 1);
  }
  if (index === 5 && introWait <= 0) {
    introWait = 0.3;
    burst(Math.random() > 0.5 ? fxGold : fxBlue, V(rand(-22, 22), rand(7, 16), rand(-25, 5)), 150, 8);
  }
  applyShake(dt);
  sky.position.copy(camera.position);
  $('caption').classList.toggle('title', index === shots.length - 1);
  $('caption').textContent = shot.text;
  $('caption').style.opacity = String(Math.min(Math.sin(t * Math.PI) * 2.5, 1));
}

// Where can Aether stand?
function onBridge(x, z, b) {
  const dx = b.bx - b.ax;
  const dz = b.bz - b.az;
  const t = THREE.MathUtils.clamp(((x - b.ax) * dx + (z - b.az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - b.ax - dx * t, z - b.az - dz * t) < 1.3;
}

function ground(x, z) {
  if (Math.hypot(x, z) < MAIN.r - 0.1) return true;
  if (bridgeOpen) {
    if (Math.abs(x) < 1.4 && z < -26.5 && z > -36.5) return true;
    if (Math.hypot(x - FAR.x, z - FAR.z) < FAR.r - 0.1) return true;
  }
  return worlds.some((w) => Math.hypot(x - w.x, z - w.z) < w.r - 0.1 || (w.bridge && onBridge(x, z, w.bridge)));
}

function solidAt(x, z) {
  return [...solids, ...worlds.flatMap((w) => w.solids)].some((o) => Math.hypot(x - o.x, z - o.z) < o.r);
}

function blocked(x, z, fx = spirit.position.x, fz = spirit.position.z) {
  if (worlds.some((w) => w.bridge && onBridge(x, z, w.bridge))) return false;
  return [...solids, ...worlds.flatMap((w) => w.solids)].some((o) => {
    const d = Math.hypot(x - o.x, z - o.z);
    return d < o.r && d < Math.hypot(fx - o.x, fz - o.z);
  });
}

spirit.position.set(0, 0, 5);

let speedAmount = 0;
let facing = 0;
const cameraGoal = V();
const lookAt = V(0, 1.4, 5);

function updatePlayer(dt, time) {
  const forward = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  let dx = -Math.sin(yaw) * forward + Math.cos(yaw) * side;
  let dz = -Math.cos(yaw) * forward - Math.sin(yaw) * side;
  const length = Math.hypot(dx, dz);
  const moving = length > 0.01;
  let targetFacing = yaw; // idle: look at the player
  const running = Boolean(runOn || keys.ShiftLeft || keys.ShiftRight);

  if (moving) {
    dx /= length;
    dz /= length;
    const step = (running ? 9.5 : 5) * dt;
    const x = spirit.position.x + dx * step;
    const z = spirit.position.z + dz * step;
    if (!blocked(x, spirit.position.z)) spirit.position.x = x;
    if (!blocked(spirit.position.x, z)) spirit.position.z = z;
    targetFacing = Math.atan2(dx, dz);
  }

  const turn = Math.atan2(Math.sin(targetFacing - facing), Math.cos(targetFacing - facing));
  facing += turn * Math.min(dt * 7, 1);
  model.rotation.y = facing;
  speedAmount += ((moving ? 1 : 0) - speedAmount) * Math.min(dt * 5, 1);
  model.rotation.x = speedAmount * (running ? 0.2 : 0.05);
  model.rotation.order = 'YXZ';

  const solid = ground(spirit.position.x, spirit.position.z);
  if (jumpHeight !== 0 || jumpSpeed !== 0 || !solid) {
    jumpSpeed -= 15 * dt;
    const next = jumpHeight + jumpSpeed * dt;
    if (solid && jumpHeight >= 0 && next <= 0) {
      if (jumpSpeed < -4) sound.sfx('land');
      jumpHeight = jumpSpeed = 0;
    }
    else jumpHeight = Math.max(next, -30);
  }
  if (jumpHeight < -9 && state === 'playing') {
    hearts = 0;
    updateStats();
    gameOver('You fell from the sky.');
  }
  spirit.position.y = jumpHeight;
  animateHuman(time, dt, speedAmount, running);
  return { moving, running: moving && running };
}

function applyShake(dt) {
  shake = Math.max(shake - dt * 1.4, 0);
  camera.position.x += rand(-shake, shake) * 0.5;
  camera.position.y += rand(-shake, shake) * 0.5;
}

function updateCamera(dt, time) {
  if (state === 'menu') yaw = Math.sin(time * 0.2) * 0.25;
  if (finished) yaw += dt * 0.18;
  const distance = finished ? 34 : zoom;
  const tilt = finished ? 0.38 : pitch;
  const focus = finished ? V(0, 3, -12) : V(spirit.position.x, 1.4 + jumpHeight * 0.4, spirit.position.z);
  const blend = 1 - Math.exp(-dt * (finished ? 1.2 : 30 - 26 * settings.smoothing));

  const orbit = Math.max(tilt, 0.1); // the camera never goes under the ground
  cameraGoal.set(
    focus.x + Math.sin(yaw) * Math.cos(orbit) * distance,
    focus.y + Math.sin(orbit) * distance,
    focus.z + Math.cos(yaw) * Math.cos(orbit) * distance
  );
  focus.y += (orbit - tilt) * distance; // looking up: aim above the player
  camera.position.lerp(cameraGoal, blend);
  lookAt.lerp(focus, blend);
  camera.lookAt(lookAt);
  applyShake(dt);
  sky.position.copy(camera.position);
}

// ============================================
// WORLD UPDATE
// ============================================

const mix = (from, to, t) => from.clone().lerp(to, t);
const palette = (a, b, c) => [new THREE.Color(a), new THREE.Color(b), new THREE.Color(c)];
const skyTop = palette(0x030914, 0x0b1c46, 0x2a62b0);
const skyBottom = palette(0x0d2c45, 0x2a5f86, 0xf0a9a0);
const groundColors = palette(0x24363f, 0x27564d, 0x3f8a4c);

function blend3(colors, t) {
  return t < 0.5 ? mix(colors[0], colors[1], t * 2) : mix(colors[1], colors[2], t * 2 - 1);
}

let life = 0;
let shownLife = -1;

function updateWorld(dt, time) {
  const goal = finished || endless ? 1 : current / 8;
  life += (goal - life) * Math.min(dt * 0.9, 1);

  if (Math.abs(life - shownLife) > 0.002) {
    shownLife = life;
    skyUniforms.uTop.value.copy(blend3(skyTop, life));
    skyUniforms.uBottom.value.copy(blend3(skyBottom, life));
    scene.fog.color.copy(skyUniforms.uBottom.value).multiplyScalar(0.7);
    scene.fog.density = 0.015 - life * 0.008;
    groundMaterial.color.copy(blend3(groundColors, life));
    hemi.intensity = 1.1 + life * 1.1;
    sun.intensity = 1.6 + life * 1.2;
    sun.color.set(0x9bcfff).lerp(new THREE.Color(0xffe2b8), life);
    growScatter(grass, life);
    growScatter(blooms, life);
    leaves.forEach((leaf) => {
      leaf.scale.setScalar(THREE.MathUtils.clamp((life - leaf.userData.delay) * 4, 0.001, 1));
    });
  }

  firstSpark.visible = current === 0;
  firstSpark.position.y = 1.1 + Math.sin(time * 2.4) * 0.2;
  firstSpark.rotation.y = time;

  [firstFlower, ...buds, ...worlds.flatMap((w) => w.buds)].forEach((flower) => {
    if (!flower.awake) return;
    flower.open = Math.min(flower.open + dt * 0.7, 1);
    flower.petals.forEach((hinge) => { hinge.rotation.x = -1.25 + flower.open * 0.95; });
  });

  stones.forEach((stone, i) => {
    stone.gem.rotation.y = time + i;
    stone.gem.position.y = 2.65 + (stone.awake ? Math.sin(time * 2 + i) * 0.15 : 0);
  });

  crystals.forEach((crystal, i) => {
    crystal.rotation.y += dt * 0.4;
    crystal.position.y = 0.6 + Math.sin(time * 1.4 + i) * 0.1;
  });

  if (bridgeOpen) {
    planks.forEach((plank, i) => {
      const goalY = -0.08;
      plank.position.y += (goalY - plank.position.y) * Math.min(dt * (3.5 - i * 0.14), 1);
    });
  }

  windTime.value = time;
  starMaterial.opacity = 1 - life * 0.85;
  waterUniforms.uTime.value = time;
  waterUniforms.uOpacity.value = Math.min(waterUniforms.uOpacity.value + (waterOn ? dt * 0.6 : 0), 1);

  if (butterfliesOn) {
    butterflies.forEach((b) => {
      const a = time * b.s + b.phase;
      b.group.position.set(
        b.home.x + Math.cos(a) * b.r,
        1.1 + Math.sin(a * 2.3) * 0.5,
        b.home.z + Math.sin(a) * b.r
      );
      b.group.rotation.y = -a;
      const flap = Math.sin(time * 14 + b.phase) * 1.0;
      b.left.rotation.z = flap;
      b.right.rotation.z = flap;
    });
  }

  const canopyGoal = current >= 6 ? 1 : 0.001;
  canopy.scale.setScalar(canopy.scale.x + (canopyGoal - canopy.scale.x) * Math.min(dt * 1.1, 1));
  heart.scale.setScalar(1 + Math.sin(time * 3) * 0.12 * heartPower);

  seed.visible = current === 6;
  seed.position.y = 1 + Math.sin(time * 2) * 0.2;
  seed.rotation.y = time;
  if (finished) canopyMaterial.emissiveIntensity = 1.4 + Math.sin(time * 2) * 0.4;

  const targets = state !== 'playing' ? [] : missions[current].targets();
  beacons.forEach((beacon, i) => {
    beacon.visible = i < targets.length;
    if (beacon.visible) beacon.position.set(targets[i].x, 6, targets[i].z);
  });

  dustData.forEach((d, i) => {
    // in endless worlds the dust travels with Aether
    const wrap = (value, centre) => (endless ? centre + ((((value - centre) % 64) + 96) % 64) - 32 : value);
    dust.position.set([
      wrap(d.p.x, spirit.position.x) + Math.sin(time * 0.3 + d.phase) * 0.6,
      d.p.y + Math.sin(time * 0.5 + d.phase * 2) * 0.4,
      wrap(d.p.z, spirit.position.z)
    ], i * 3);
    dust.alpha[i] = 0.35 + Math.sin(time * 1.5 + d.phase) * 0.3;
  });
  flagPoints(dust);
}

// ============================================
// GAME LOOP
// ============================================

const net = createNet({
  scene,
  state: () => state,
  level: () => level,
  local: () => ({ x: spirit.position.x, y: spirit.position.y, z: spirit.position.z, r: model.rotation.y }),
  say: (text) => showMessage(text)
});

const clock = new THREE.Clock();
let time = 0;

// Shadows on solid objects
scene.traverse((object) => {
  if (!object.isMesh || !object.material.isMeshStandardMaterial || object.userData.far) return;
  object.receiveShadow = true;
  if (!object.isInstancedMesh) object.castShadow = true;
});

// "Retry level" brings back everything finished before that level
let retry = 0;
try {
  retry = Number(sessionStorage.getItem('sparkLevel')) || 0;
  sessionStorage.removeItem('sparkLevel');
} catch {}

if (retry > 0) {
  current = levels[retry].first;
  restoreStory(retry);
}

setupLevel(retry);
updateHud();

let backToMenu = false;
try { backToMenu = !!sessionStorage.getItem('sparkMenu'); sessionStorage.removeItem('sparkMenu'); } catch {}
if (backToMenu) endIntro();
else if (retry === 0) {
  filmOn = true;
  playFilm(() => { filmOn = false; }, () => sound.intro());
}
camera.position.set(0, 4.5, 14);
if (retry > 0) endIntro();

// Tells the audio engine what is happening so music and ambience can follow the game
function audioTick(dt) {
  let nearest = 99;
  let chasing = 0;
  enemies.forEach((enemy) => {
    if (!enemy.group.visible) return;
    const d = Math.hypot(spirit.position.x - enemy.group.position.x, spirit.position.z - enemy.group.position.z);
    nearest = Math.min(nearest, d);
    if (d < 11 && enemy.stun <= 0) chasing += 1;
  });
  const themeIndex = endless ? Math.max(themes.indexOf(endless.world.theme), 0) : -1;
  const springDistance = Math.hypot(spirit.position.x - spring.position.x, spirit.position.z - spring.position.z);
  const clamp01 = (v) => THREE.MathUtils.clamp(v, 0, 1);
  const fear = document.getElementById('fear');
  if (fear) fear.style.opacity = state === 'playing' ? clamp01(1 - nearest / 9) * (chasing > 0 ? 1 : 0.45) : 0;
  sound.update(dt, {
    state,
    theme: endless ? 3 + themeIndex : Math.min(level, 2),
    life,
    chasing: state === 'playing' ? chasing : 0,
    nearest,
    wind: 0.25 + (1 - life) * 0.25 + (themeIndex === 3 ? 0.35 : 0),
    water: endless ? (themeIndex === 0 ? 0.25 : 0) : waterOn ? clamp01(1 - springDistance / 45) : 0,
    leaves: life
  });
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state === 'paused') {
    audioTick(dt);
    composer.render();
    return;
  }
  time += dt;

  const { moving, running } = updatePlayer(dt, time);
  audioTick(dt);
  sound.footsteps(dt, state === 'playing' && moving && jumpHeight === 0, running);
  net.update(dt, time);

  if (state === 'playing') {
    timeLeft -= dt;
    updateStats();
    if (timeLeft <= 0) {
      if (endless?.task === 'survive') addProgress(1);
      else gameOver('Time is up. The world stayed asleep.');
    }
  }
  updateEnemies(dt, time);
  const trap = traps.update(time, spirit.position, jumpHeight);
  if (trap) hurt({ thorn: 'Thorns! Jump over them.', fire: 'Fire geyser! Wait for it to sink.', blade: 'The blade! Time your crossing.' }[trap]);
  landscape(time, spirit.position, scene.fog.color);
  holoTime.value = time;
  if (Math.random() < dt * 14) {
    const petalAngle = rand(0, Math.PI * 2);
    spawn(fxGold, spirit.position.x + Math.cos(petalAngle) * rand(6, 16), rand(4, 9), spirit.position.z + Math.sin(petalAngle) * rand(6, 16), rand(0.4, 1.4), rand(-1, -0.5), rand(-0.4, 0.4), rand(0.04, 0.08), 6);
  }

  if (state === 'playing' && current === 0 && near(sparkPos, 1.3)) {
    complete('You found the first spark. Its light is now yours.');
  }

  pulseTime += dt;
  const p = Math.min(pulseTime / 0.9, 1);
  ring.scale.setScalar(0.3 + p * 6);
  ring.material.opacity = 0.9 * (1 - p);
  wave.scale.setScalar(0.5 + p * 4);
  wave.material.uniforms.uOpacity.value = 1 - p;
  ring.visible = wave.visible = p < 1;

  const blink = time % 4.2 > 4.05 ? 0.12 : 1;
  eyes.forEach((eye) => { eye.scale.y = blink; });
  spiritLight.intensity = 7 + Math.sin(time * 2.5) * 2 + Math.max(1 - pulseTime, 0) * 25;
  skyUniforms.uTime.value = time;

  const fov = settings.fov + (running && state === 'playing' ? 13 : 0);
  if (Math.abs(camera.fov - fov) > 0.1) {
    camera.fov += (fov - camera.fov) * Math.min(dt * 5, 1);
    camera.updateProjectionMatrix();
  }
  sun.position.set(spirit.position.x - 8, 18, spirit.position.z + 9);
  sun.target.position.set(spirit.position.x, 0, spirit.position.z);

  if (state !== 'intro') model.visible = !(state === 'playing' && safeTime > 0 && hearts < 3 && Math.floor(time * 10) % 2);
  updateEffects(dt, time, moving, running);
  drawMap();
  updateWorld(dt, time);
  updateEndless(dt);
  grass.mesh.visible = blooms.mesh.visible = spirit.position.z > -110;
  if (state === 'intro') updateIntro(dt);
  else updateCamera(dt, time);

  composer.render();
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

setupTouch();
setupTutorial();
