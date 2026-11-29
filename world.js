/* ============================================================
   world.js — three.js scene, pet rig, particles, morph targets.
   Knows how the pet LOOKS, not how it plays.
   ============================================================ */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, lerp, STAGES } from './config.js';

const canvas = document.getElementById('scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x1a1626, 16, 34);

export const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 3.1, 7.6);

export const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4;
controls.maxDistance = 14;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = Math.PI / 2.05;
controls.enablePan = false;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.35;

/* ---------------- lights ---------------- */
scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x2a1f3d, 0.85));

const key = new THREE.DirectionalLight(0xfff3e0, 2.1);
key.position.set(5, 9, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 1;
key.shadow.camera.far = 30;
key.shadow.camera.left = -8;
key.shadow.camera.right = 8;
key.shadow.camera.top = 8;
key.shadow.camera.bottom = -8;
key.shadow.bias = -0.0005;
key.shadow.radius = 3;
scene.add(key);

const rim = new THREE.DirectionalLight(0x8fb0ff, 1.0);
rim.position.set(-6, 4, -6);
scene.add(rim);

const warm = new THREE.PointLight(0xffd0a0, 0.6, 12);
warm.position.set(0, 0.4, 3);
scene.add(warm);

/* ---------------- environment ---------------- */
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(22, 64),
  new THREE.MeshStandardMaterial({ color: 0x2a2340, roughness: 0.95 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(44, 44, 0x6f5cff, 0x3a3055);
grid.material.transparent = true;
grid.material.opacity = 0.16;
grid.position.y = 0.002;
scene.add(grid);

const platTop = new THREE.Mesh(
  new THREE.CylinderGeometry(2.85, 3.05, 0.34, 64),
  new THREE.MeshStandardMaterial({ color: 0x4a3f78, roughness: 0.55, metalness: 0.05 }),
);
platTop.position.y = 0.17;
platTop.receiveShadow = true;
platTop.castShadow = true;
scene.add(platTop);

export const platRing = new THREE.Mesh(
  new THREE.TorusGeometry(2.86, 0.055, 12, 90),
  new THREE.MeshStandardMaterial({
    color: 0xff7bb0, emissive: 0xff3f86, emissiveIntensity: 1.6, roughness: 0.4,
  }),
);
platRing.rotation.x = Math.PI / 2;
platRing.position.y = 0.35;
scene.add(platRing);

/* floating dust */
const dustCount = 220;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  const r = 3.4 + Math.random() * 7;
  const a = Math.random() * Math.PI * 2;
  dustPos[i * 3] = Math.cos(a) * r;
  dustPos[i * 3 + 1] = Math.random() * 7;
  dustPos[i * 3 + 2] = Math.sin(a) * r;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({
    color: 0xffd6ec, size: 0.055, transparent: true, opacity: 0.75, depthWrite: false,
  }),
);
scene.add(dust);

/* ============================================================
   Pet rig
   ============================================================ */
export const petGroup = new THREE.Group();
scene.add(petGroup);

const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff9ecb, roughness: 0.34 });
export const body = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 40), bodyMat);
body.scale.set(1, 0.86, 1);
body.position.y = 1.02;
body.castShadow = true;
body.receiveShadow = true;
petGroup.add(body);

const belly = new THREE.Mesh(
  new THREE.SphereGeometry(0.99, 40, 32),
  new THREE.MeshStandardMaterial({ color: 0xfff0f7, roughness: 0.6 }),
);
belly.scale.set(0.66, 0.5, 0.55);
belly.position.set(0, 0.86, 0.36);
petGroup.add(belly);

/* antennae */
const earMat = new THREE.MeshStandardMaterial({ color: 0xff7bb0, roughness: 0.4 });
function makeEar(side) {
  const g = new THREE.Group();
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.34, 12), earMat);
  stalk.position.y = 0.17;
  stalk.castShadow = true;
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffd36e, emissive: 0xff9f1a, emissiveIntensity: 0.55, roughness: 0.35,
  });
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), bulbMat);
  tip.position.y = 0.36;
  tip.castShadow = true;
  g.add(stalk, tip);
  g.position.set(side * 0.52, 1.72, 0.05);
  g.rotation.z = -side * 0.28;
  g.userData = { bulbMat, stalk, tip, side, baseY: 1.72 };
  return g;
}
export const ears = [makeEar(-1), makeEar(1)];
petGroup.add(...ears);

/* eyes */
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1b1626, roughness: 0.15, metalness: 0.1 });
const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
function makeEye(x) {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.175, 28, 24), eyeMat);
  ball.scale.z = 0.55;
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), shineMat);
  shine.position.set(0.06, 0.07, 0.1);
  g.add(ball, shine);
  g.position.set(x, 1.16, 0.86);
  g.userData = { ball, shine, baseX: x };
  return g;
}
export const eyes = [makeEye(-0.34), makeEye(0.34)];
petGroup.add(...eyes);

/* blush */
const blushMat = new THREE.MeshBasicMaterial({ color: 0xff5f9e, transparent: true, opacity: 0.45 });
export const blush = [-0.62, 0.62].map((x) => {
  const b = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), blushMat);
  b.position.set(x, 0.98, 0.83);
  b.rotation.set(0, x < 0 ? 0.5 : -0.5, 0);
  petGroup.add(b);
  return b;
});

/* mouth */
export const mouth = new THREE.Mesh(
  new THREE.TorusGeometry(0.15, 0.035, 10, 24, Math.PI),
  new THREE.MeshStandardMaterial({ color: 0x2a1420, roughness: 0.5 }),
);
mouth.position.set(0, 0.95, 0.88);
mouth.rotation.z = Math.PI;
petGroup.add(mouth);

/* feet */
const footMat = new THREE.MeshStandardMaterial({ color: 0xff7bb0, roughness: 0.45 });
export const feet = [-0.38, 0.38].map((x) => {
  const f = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), footMat);
  f.scale.set(1, 0.55, 1.25);
  f.position.set(x, 0.28, 0.22);
  f.castShadow = true;
  f.userData = { baseX: x };
  petGroup.add(f);
  return f;
});

/* arms */
export const arms = [-1, 1].map((s) => {
  const a = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), bodyMat);
  a.scale.set(0.8, 1.1, 0.8);
  a.position.set(s * 0.95, 0.9, 0.18);
  a.castShadow = true;
  a.userData = { rest: a.position.clone(), side: s };
  petGroup.add(a);
  return a;
});

/* zzz */
const zzzMat = new THREE.MeshBasicMaterial({ color: 0xd6e4ff, transparent: true, opacity: 0.9 });
export const zzz = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.02), zzzMat);
  m.position.set(0.55 + i * 0.16, 1.9 + i * 0.28, 0.6);
  m.userData.phase = i * 0.9;
  zzz.add(m);
}
zzz.visible = false;
petGroup.add(zzz);

/* sickness indicator (floating sick emoji-ish disc) */
const sickIcon = new THREE.Mesh(
  new THREE.CircleGeometry(0.2, 24),
  new THREE.MeshBasicMaterial({ color: 0x8fe36b, transparent: true, opacity: 0.9 }),
);
sickIcon.position.set(-0.85, 2.05, 0.5);
sickIcon.visible = false;
petGroup.add(sickIcon);

/* egg shell — only visible during the egg stage */
export const eggShell = new THREE.Group();
const shellOuter = new THREE.Mesh(
  new THREE.SphereGeometry(1.02, 40, 32),
  new THREE.MeshStandardMaterial({ color: 0xfff3e4, roughness: 0.55 }),
);
shellOuter.scale.set(0.86, 1.08, 0.86);
shellOuter.position.y = 1.05;
shellOuter.castShadow = true;
shellOuter.receiveShadow = true;
eggShell.add(shellOuter);
// speckles
for (let i = 0; i < 14; i++) {
  const s = new THREE.Mesh(
    new THREE.SphereGeometry(0.05 + Math.random() * 0.05, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd9b0, roughness: 0.7 }),
  );
  const a = Math.random() * Math.PI * 2;
  const y = 0.6 + Math.random() * 1.4;
  const r = 0.87 * Math.sqrt(Math.max(0.05, 1 - Math.pow((y - 1.05) / 1.1, 2)));
  s.position.set(Math.cos(a) * r * 0.86, y, Math.sin(a) * r * 0.86);
  eggShell.add(s);
}
eggShell.visible = false;
petGroup.add(eggShell);

/* contact shadow */
const blobShadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.95, 40),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }),
);
blobShadow.rotation.x = -Math.PI / 2;
blobShadow.position.y = 0.35;
scene.add(blobShadow);

/* ============================================================
   Particle FX
   ============================================================ */
const fx = [];

const heartShape = new THREE.Shape();
{
  const s = 0.1;
  heartShape.moveTo(0, 0.5 * s);
  heartShape.bezierCurveTo(0, 0.9 * s, -1.2 * s, 1.4 * s, -1.4 * s, 0.4 * s);
  heartShape.bezierCurveTo(-1.6 * s, -0.4 * s, 0, -1.2 * s, 0, -1.4 * s);
  heartShape.bezierCurveTo(0, -1.2 * s, 1.6 * s, -0.4 * s, 1.4 * s, 0.4 * s);
  heartShape.bezierCurveTo(1.2 * s, 1.4 * s, 0, 0.9 * s, 0, 0.5 * s);
}
const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
  depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2,
});
heartGeo.center();

const M = {
  heart: new THREE.MeshStandardMaterial({
    color: 0xff4d8d, emissive: 0xff2f75, emissiveIntensity: 0.5, roughness: 0.3,
  }),
  spark: new THREE.MeshBasicMaterial({ color: 0xfff3b0 }),
  sparkBlue: new THREE.MeshBasicMaterial({ color: 0xa8ecff }),
  sparkGreen: new THREE.MeshBasicMaterial({ color: 0xa8ffca }),
  food: new THREE.MeshStandardMaterial({
    color: 0xffb64d, roughness: 0.5, emissive: 0xff8a00, emissiveIntensity: 0.25,
  }),
  ball: new THREE.MeshStandardMaterial({
    color: 0x7f96ff, roughness: 0.3, emissive: 0x3b4bd8, emissiveIntensity: 0.3,
  }),
  poop: new THREE.MeshStandardMaterial({ color: 0x6b5030, roughness: 0.9 }),
  coin: new THREE.MeshStandardMaterial({
    color: 0xffd34d, roughness: 0.25, metalness: 0.7, emissive: 0xff9d00, emissiveIntensity: 0.35,
  }),
};

const G = {
  spark: new THREE.BoxGeometry(0.07, 0.07, 0.07),
  food: new THREE.IcosahedronGeometry(0.16, 0),
  ball: new THREE.IcosahedronGeometry(0.2, 2),
  coin: new THREE.CylinderGeometry(0.13, 0.13, 0.04, 18),
};

function spawnParticle(o) {
  const mesh = new THREE.Mesh(o.geo, o.mat);
  mesh.position.copy(o.pos);
  mesh.scale.setScalar(o.scale ?? 1);
  if (o.rot) mesh.rotation.set(o.rot.x, o.rot.y, o.rot.z);
  scene.add(mesh);
  fx.push({
    mesh,
    life: 0,
    ttl: o.ttl ?? 1.1,
    vel: o.vel.clone(),
    spin: (Math.random() - 0.5) * 6,
    gravity: o.gravity ?? -1.1,
    baseScale: o.scale ?? 1,
    grow: o.grow ?? 1,
    fadeIn: !!o.fadeIn,
  });
}

export function hearts(n = 3) {
  for (let i = 0; i < n; i++) {
    spawnParticle({
      geo: heartGeo, mat: M.heart, scale: 1.2,
      pos: new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.9 + Math.random() * 0.4, 0.7),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.7, 1.2 + Math.random() * 0.6, 0.15),
      ttl: 1.3, gravity: -0.25, grow: 1.5,
    });
  }
}

export function sparkles(n = 10, color = 'gold') {
  const mat = color === 'blue' ? M.sparkBlue : color === 'green' ? M.sparkGreen : M.spark;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.5 + Math.random() * 1.1;
    spawnParticle({
      geo: G.spark, mat,
      pos: new THREE.Vector3(Math.cos(a) * r, 0.7 + Math.random() * 1.2, Math.sin(a) * r),
      vel: new THREE.Vector3(Math.cos(a) * 1.4, 1.1 + Math.random(), Math.sin(a) * 1.4),
      ttl: 0.85, gravity: -2.4, grow: 0.5,
    });
  }
}

export function throwFood() {
  spawnParticle({
    geo: G.food, mat: M.food,
    pos: new THREE.Vector3(3.4, 3.6, 1.7),
    vel: new THREE.Vector3(-2.8, -1.0, -0.95),
    ttl: 0.95, gravity: -7, grow: 1,
  });
}

export function bounceBall() {
  spawnParticle({
    geo: G.ball, mat: M.ball,
    pos: new THREE.Vector3(-2.4, 0.7, 1.4),
    vel: new THREE.Vector3(3.4, 3.2, -0.4),
    ttl: 1.6, gravity: -9, grow: 1,
  });
}

export function coinBurst(n = 5) {
  for (let i = 0; i < n; i++) {
    spawnParticle({
      geo: G.coin, mat: M.coin, scale: 1,
      pos: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.6 + Math.random() * 0.5, 0.8),
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 2.2 + Math.random(), 0.3),
      ttl: 1.1, gravity: -6, grow: 1,
      rot: { x: Math.PI / 2, y: Math.random() * 3, z: 0 },
    });
  }
}

/* ------------------------------------------------------------
   Poop piles on the platform
   ------------------------------------------------------------ */
export const poopGroup = new THREE.Group();
scene.add(poopGroup);

export function spawnPoop(angle) {
  const g = new THREE.Group();
  [[0.19, 0.13], [0.13, 0.31], [0.08, 0.44]].forEach(([r, y], i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), M.poop);
    m.position.y = y;
    if (i === 0) m.scale.y = 0.7;
    m.castShadow = true;
    g.add(m);
  });
  const a = angle ?? Math.random() * Math.PI * 2;
  const rad = 1.25 + Math.random() * 0.6;
  g.position.set(Math.cos(a) * rad, 0.35, Math.sin(a) * rad);
  g.rotation.y = Math.random() * Math.PI;
  g.scale.setScalar(0.001);
  g.userData.grow = 0;
  poopGroup.add(g);
  return g;
}

export function clearPoops() {
  poopGroup.clear();
}

export function clearFx() {
  fx.forEach((p) => scene.remove(p.mesh));
  fx.length = 0;
}

/* ============================================================
   Stage morphing — tween the rig toward a stage's proportions
   ============================================================ */
const morph = {
  scale: 1, squash: 0.88, ear: 1, eyes: 1, eyeBase: 0.92, sat: 0.8, light: 0.72,
  target: null,
};

export function setStageTarget(stage) {
  morph.target = {
    scale: stage.scale,
    squash: stage.squash,
    ear: stage.ear,
    eyes: stage.eyes,
    eyeBase: stage.eyeBase,
    sat: stage.sat,
    light: stage.light,
  };
}

/* Snap instantly (used on load so we don't animate from defaults). */
export function snapStage(stage) {
  setStageTarget(stage);
  if (!morph.target) return;
  Object.assign(morph, morph.target);
  applyMorph();
}

function applyMorph() {
  const isEgg = morph.ear < 0.05;
  petGroup.scale.setScalar(morph.scale);

  body.scale.set(1, 0.86 * morph.squash, 1);
  belly.scale.set(0.66, 0.5 * morph.squash, 0.55);

  ears.forEach((e) => {
    e.visible = !isEgg && morph.ear > 0.08;
    e.scale.setScalar(Math.max(0.001, morph.ear));
    e.position.y = e.userData.baseY;
  });

  eyes.forEach((e) => {
    e.visible = !isEgg;
    e.scale.setScalar(Math.max(0.001, morph.eyes));
  });

  blush.forEach((b) => { b.visible = !isEgg; });
  mouth.visible = !isEgg;
  arms.forEach((a) => { a.visible = !isEgg; });
  feet.forEach((f) => { f.visible = !isEgg; });

  eggShell.visible = isEgg;
  sickIcon.visible = false; // driven per-frame instead
}

function stepMorph(dt) {
  if (!morph.target) return;
  const t = Math.min(1, dt * 3.2);
  let moving = false;
  for (const k of Object.keys(morph.target)) {
    const d = morph.target[k] - morph[k];
    if (Math.abs(d) > 0.0005) moving = true;
    morph[k] += d * t;
  }
  if (moving) applyMorph();
}

/* ============================================================
   Per-frame world update
   ============================================================ */
export function updateWorld(dt, time, view) {
  stepMorph(dt);

  // particles
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i];
    p.life += dt;
    const t = p.life / p.ttl;
    if (t >= 1) {
      scene.remove(p.mesh);
      fx.splice(i, 1);
      continue;
    }
    p.vel.y += p.gravity * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += p.spin * dt;
    p.mesh.rotation.y += p.spin * 0.7 * dt;
    p.mesh.scale.setScalar(p.baseScale * (1 + (p.grow - 1) * t) * (1 - t * 0.35));
    if (!p.mesh.material.transparent) {
      p.mesh.material.transparent = true;
    }
    p.mesh.material.opacity = 1 - t * t;
  }

  dust.rotation.y += dt * 0.03;
  dust.position.y = Math.sin(time * 0.4) * 0.15;

  platRing.material.emissiveIntensity = 1.2 + Math.sin(time * 2.2) * 0.5;

  // poop spawn-in pop
  poopGroup.children.forEach((g) => {
    if (g.scale.x < 1) {
      g.userData.grow = Math.min(1, g.userData.grow + dt * 2.2);
      const e = 1 - Math.pow(1 - g.userData.grow, 3);
      g.scale.setScalar(e);
    }
  });

  // zzz float
  if (zzz.visible) {
    zzz.children.forEach((m) => {
      const ph = (time * 0.9 + m.userData.phase) % 2.6;
      m.position.y = 1.9 + ph * 0.45;
      m.material.opacity = Math.max(0, 0.9 - ph * 0.34);
      m.rotation.z = Math.sin(time * 1.4 + m.userData.phase) * 0.35;
    });
  }

  // sickness marker bobs
  if (view && view.sick) {
    sickIcon.visible = true;
    sickIcon.position.y = 2.0 + Math.sin(time * 3) * 0.08;
    sickIcon.rotation.y = time * 2;
  } else {
    sickIcon.visible = false;
  }

  // pet body colour from wellbeing + stage palette
  if (view) {
    const c = body.material.color;
    const mood = clamp(view.mood, 0, 1);
    const hue = 0.92 - (1 - mood) * 0.33;
    const sat = lerp(morph.sat * 0.55, morph.sat, mood);
    const light = lerp(morph.light - 0.16, morph.light + 0.04, mood);
    c.setHSL(hue, clamp(sat, 0, 1), clamp(light, 0, 1));
    if (view.dead) c.setHSL(0.7, 0.05, 0.45);
    else if (view.sick) c.lerp(new THREE.Color(0x9fce7a), 0.45);
  }
}

/* Tear down helpers used by main.js on reset */
export function resetWorld() {
  idle.pop = 0;
  idle.squash = 0;
  idle.chew = 0;
  idle.wiggle = 0;
  idle.blink = 0;
  idle.nextBlink = 2;
  zzz.visible = false;
}

/* Shared animation state driven by main.js */
export const idle = {
  pop: 0, squash: 0, chew: 0, wiggle: 0,
  blink: 0, nextBlink: 2, sleepEase: 0,
};
