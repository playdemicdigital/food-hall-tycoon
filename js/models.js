// Model library. Each slot (chef, counter, burger…) gives you a built-in low-poly stand-in
// until a GLB is loaded into it — from models/index.json (shipped with the game) or from a
// file picked on this device (kept in IndexedDB).
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from '../vendor/addons/utils/SkeletonUtils.js';
import { MODEL_SLOTS, slotById } from './config.js';
import { pick } from './util.js';

export const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });

/* ---------- tiny kit for building stand-ins out of primitives ---------- */

const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _eul = new THREE.Euler();
const _mat = new THREE.Matrix4();
const _col = new THREE.Color();

// One coloured primitive, moved into place. Returns a geometry ready to merge.
export function part(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  _mat.compose(_pos.set(p[0], p[1], p[2]), _quat.setFromEuler(_eul.set(r[0], r[1], r[2])), _scl.set(s[0], s[1], s[2]));
  g.applyMatrix4(_mat);
  _col.set(color);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = _col.r;
    colors[i * 3 + 1] = _col.g;
    colors[i * 3 + 2] = _col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export function fuse(parts) {
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const sph = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
export const dome = (r, ws = 14) => new THREE.SphereGeometry(r, ws, 7, 0, Math.PI * 2, 0, Math.PI / 2);
export const cone = (r, h, seg = 12) => new THREE.ConeGeometry(r, h, seg);
const torus = (R, r, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, 8, 16, arc);

const C = {
  ink: '#1d1a16', cream: '#fff1d6', white: '#fbf7ee', ketchup: '#e5362b', mustard: '#ffc52e',
  wood: '#7a4f35', steel: '#8d9299', dark: '#3a2f2a', bun: '#d99a4e', leaf: '#58b84a',
};
const SKIN = ['#f6cfa6', '#e8b48a', '#c98f62', '#8f5a3c', '#f9dcc0'];
const HAIR = ['#2b2622', '#5a3a26', '#a8642e', '#e3b34d', '#7d7f86', '#b33a2f'];
const SHIRT = ['#ffc52e', '#7bd3c8', '#e2569c', '#2f6fd0', '#f18f1c', '#8a4fd3', '#fff6e4', '#9bd66b', '#e5362b', '#38424a'];
const PANTS = ['#30465c', '#3a2f2a', '#6b7280', '#22577a', '#4a3b5c'];

function personGeo(o) {
  const P = [];
  const leg = cyl(0.085, 0.085, 0.26, 10);
  P.push(part(leg, o.pants, [-0.11, 0.15, 0]), part(leg, o.pants, [0.11, 0.15, 0]));
  const shoe = box(0.16, 0.07, 0.24);
  P.push(part(shoe, o.shoes, [-0.11, 0.035, 0.03]), part(shoe, o.shoes, [0.11, 0.035, 0.03]));
  P.push(part(cyl(0.2, 0.26, 0.44, 14), o.shirt, [0, 0.48, 0]));
  const arm = cyl(0.065, 0.07, 0.3, 8);
  P.push(part(arm, o.shirt, [-0.275, 0.5, 0], [0, 0, -0.22]), part(arm, o.shirt, [0.275, 0.5, 0], [0, 0, 0.22]));
  const hand = sph(0.07, 8, 6);
  P.push(part(hand, o.skin, [-0.315, 0.34, 0]), part(hand, o.skin, [0.315, 0.34, 0]));
  P.push(part(sph(0.26, 16, 12), o.skin, [0, 0.93, 0]));
  const eye = sph(0.032, 6, 5);
  P.push(part(eye, C.ink, [-0.095, 0.95, 0.238]), part(eye, C.ink, [0.095, 0.95, 0.238]));
  if (o.chef) {
    P.push(part(cyl(0.21, 0.2, 0.16, 14), C.white, [0, 1.21, 0]));
    P.push(part(sph(0.25, 14, 10), C.white, [0, 1.37, 0], [0, 0, 0], [1, 0.6, 1]));
    P.push(part(cyl(0.21, 0.235, 0.07, 12), C.ketchup, [0, 0.705, 0]));
    const button = sph(0.025, 6, 5);
    P.push(part(button, C.ink, [0.06, 0.56, 0.225]), part(button, C.ink, [0.06, 0.44, 0.245]));
  } else {
    P.push(part(dome(0.278), o.hair, [0, 0.955, -0.025], [-0.28, 0, 0]));
    if (o.top === 'bun') P.push(part(sph(0.1, 10, 8), o.hair, [0, 1.2, -0.12]));
    if (o.top === 'cap') {
      P.push(part(dome(0.288), o.cap, [0, 0.975, 0]));
      P.push(part(cyl(0.17, 0.17, 0.03, 12), o.cap, [0, 0.99, 0.25]));
    }
    if (o.top === 'long') P.push(part(box(0.44, 0.3, 0.12), o.hair, [0, 0.82, -0.2]));
  }
  return fuse(P);
}

function counterGeo(color) {
  const P = [];
  P.push(part(box(1.5, 0.86, 0.78), C.cream, [0, 0.43, 0]));
  for (let i = 0; i < 5; i++) P.push(part(box(0.15, 0.62, 0.02), color, [-0.6 + i * 0.3, 0.47, 0.395]));
  P.push(part(box(1.52, 0.1, 0.8), C.dark, [0, 0.05, 0]));
  P.push(part(box(1.62, 0.08, 0.92), C.wood, [0, 0.9, 0]));
  P.push(part(box(0.3, 0.2, 0.26), C.ink, [0.52, 1.04, -0.1]));
  P.push(part(box(0.24, 0.15, 0.02), '#9be7d8', [0.52, 1.12, 0.03], [-0.5, 0, 0]));
  P.push(part(cyl(0.25, 0.25, 0.02, 16), C.cream, [-0.25, 0.95, 0.08]));
  return fuse(P);
}

function tableGeo() {
  const P = [];
  P.push(part(cyl(0.3, 0.32, 0.04, 14), '#6f7177', [0, 0.02, 0]));
  P.push(part(cyl(0.06, 0.06, 0.68, 8), C.steel, [0, 0.36, 0]));
  P.push(part(cyl(0.6, 0.6, 0.05, 22), C.ketchup, [0, 0.71, 0]));
  P.push(part(cyl(0.5, 0.5, 0.05, 22), C.white, [0, 0.74, 0]));
  for (const sx of [-0.85, 0.85]) {
    P.push(part(cyl(0.16, 0.17, 0.03, 12), '#6f7177', [sx, 0.015, 0]));
    P.push(part(cyl(0.045, 0.045, 0.4, 8), C.steel, [sx, 0.22, 0]));
    P.push(part(cyl(0.2, 0.2, 0.08, 14), C.ketchup, [sx, 0.44, 0]));
  }
  return fuse(P);
}

function plantGeo() {
  const P = [];
  P.push(part(cyl(0.26, 0.2, 0.34, 12), '#e0703a', [0, 0.17, 0]));
  P.push(part(cyl(0.24, 0.24, 0.02, 12), C.dark, [0, 0.34, 0]));
  P.push(part(sph(0.24, 10, 8), '#2f9e58', [0, 0.66, 0]));
  P.push(part(sph(0.18, 10, 8), '#4cbf6b', [-0.17, 0.52, 0.08]));
  P.push(part(sph(0.18, 10, 8), '#4cbf6b', [0.16, 0.54, -0.06]));
  P.push(part(sph(0.16, 10, 8), '#2a8a4c', [0.04, 0.88, 0.05]));
  return fuse(P);
}

const FOOD = {
  burger() {
    return [
      part(cyl(0.19, 0.17, 0.07), C.bun, [0, 0.035, 0]),
      part(cyl(0.2, 0.2, 0.06), '#5b3524', [0, 0.1, 0]),
      part(box(0.36, 0.02, 0.36), C.mustard, [0, 0.14, 0], [0, Math.PI / 4, 0]),
      part(cyl(0.215, 0.215, 0.025, 9), C.leaf, [0, 0.165, 0]),
      part(cyl(0.18, 0.18, 0.03), C.ketchup, [0, 0.19, 0]),
      part(dome(0.2), C.bun, [0, 0.205, 0], [0, 0, 0], [1, 0.75, 1]),
    ];
  },
  taco() {
    const P = [part(torus(0.1, 0.03, Math.PI), '#e8b04a', [0, 0.135, 0], [Math.PI, 0, 0], [1, 1, 6.5])];
    const meat = sph(0.06, 8, 6);
    P.push(part(meat, '#6b3d24', [0, 0.1, -0.1]), part(meat, '#6b3d24', [0.01, 0.1, 0.02]), part(meat, '#6b3d24', [-0.01, 0.1, 0.13]));
    const leaf = sph(0.055, 8, 6);
    P.push(part(leaf, C.leaf, [-0.03, 0.15, -0.14]), part(leaf, C.leaf, [0.03, 0.16, -0.03]), part(leaf, C.leaf, [-0.02, 0.15, 0.08]), part(leaf, C.leaf, [0.02, 0.15, 0.16]));
    const tom = sph(0.04, 8, 6);
    P.push(part(tom, C.ketchup, [0.03, 0.18, -0.09]), part(tom, C.ketchup, [-0.03, 0.18, 0.02]), part(tom, C.ketchup, [0.02, 0.18, 0.11]));
    P.push(part(box(0.05, 0.02, 0.05), C.mustard, [0, 0.2, -0.02]), part(box(0.05, 0.02, 0.05), C.mustard, [0, 0.2, 0.06]));
    return P;
  },
  pizza() {
    const P = [part(cyl(0.25, 0.25, 0.04, 18), C.bun, [0, 0.02, 0]), part(cyl(0.21, 0.21, 0.046, 18), '#ffd257', [0, 0.024, 0])];
    const pep = cyl(0.045, 0.045, 0.05, 8);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      P.push(part(pep, '#c8321f', [Math.cos(a) * 0.125, 0.026, Math.sin(a) * 0.125]));
    }
    P.push(part(pep, '#c8321f', [0, 0.026, 0]));
    const basil = sph(0.022, 6, 5);
    P.push(part(basil, C.leaf, [0.07, 0.052, 0.02]), part(basil, C.leaf, [-0.06, 0.052, -0.05]), part(basil, C.leaf, [-0.02, 0.052, 0.08]));
    return P;
  },
  ramen() {
    return [
      part(cyl(0.21, 0.12, 0.15, 16), '#b3262b', [0, 0.075, 0]),
      part(cyl(0.185, 0.185, 0.02, 16), '#e9b96a', [0, 0.146, 0]),
      part(dome(0.05, 10), C.white, [0.07, 0.155, 0.04]),
      part(sph(0.024, 6, 5), '#ffb52e', [0.07, 0.19, 0.04]),
      part(cyl(0.042, 0.042, 0.02, 10), C.white, [-0.07, 0.162, 0.06]),
      part(cyl(0.02, 0.02, 0.024, 8), '#f58fb8', [-0.07, 0.162, 0.06]),
      part(box(0.03, 0.012, 0.03), C.leaf, [0, 0.162, -0.03]),
      part(box(0.03, 0.012, 0.03), C.leaf, [-0.05, 0.162, -0.07]),
      part(box(0.03, 0.012, 0.03), C.leaf, [0.05, 0.162, -0.09]),
      part(box(0.12, 0.11, 0.012), '#1f3d2b', [0, 0.2, -0.14], [-0.3, 0, 0]),
      part(box(0.014, 0.014, 0.4), C.wood, [0.14, 0.166, 0], [0, 0.25, 0]),
      part(box(0.014, 0.014, 0.4), C.wood, [0.17, 0.166, 0], [0, 0.32, 0]),
    ];
  },
  sushi() {
    const P = [part(box(0.44, 0.035, 0.24), '#b9824f', [0, 0.0175, 0])];
    for (const x of [-0.13, 0.02]) {
      P.push(part(box(0.12, 0.06, 0.08), C.white, [x, 0.065, 0.02]));
      P.push(part(box(0.14, 0.03, 0.09), '#ff8a5b', [x, 0.108, 0.02]));
    }
    P.push(part(cyl(0.055, 0.055, 0.07, 10), '#1d2a22', [0.155, 0.07, -0.02]));
    P.push(part(cyl(0.044, 0.044, 0.074, 10), C.white, [0.155, 0.07, -0.02]));
    P.push(part(cyl(0.02, 0.02, 0.078, 8), C.leaf, [0.155, 0.07, -0.02]));
    return P;
  },
  dessert() {
    const scoop = sph(0.085, 10, 8);
    return [
      part(cyl(0.09, 0.09, 0.02, 12), '#bfe6f2', [0, 0.01, 0]),
      part(cyl(0.025, 0.025, 0.07, 8), '#bfe6f2', [0, 0.055, 0]),
      part(cyl(0.15, 0.07, 0.18, 12), '#bfe6f2', [0, 0.17, 0]),
      part(scoop, '#f58fb8', [-0.06, 0.28, 0.03]),
      part(scoop, '#fff1c9', [0.06, 0.28, 0.03]),
      part(scoop, '#7a4a2e', [0, 0.29, -0.06]),
      part(sph(0.06, 10, 8), C.white, [0, 0.37, 0]),
      part(sph(0.035, 8, 6), C.ketchup, [0, 0.43, 0]),
      part(box(0.02, 0.16, 0.07), '#e0a85a', [0.09, 0.38, -0.03], [0, 0, -0.3]),
    ];
  },
};

/* ---------- loaded GLBs ---------- */

// Tripo exports 2K and 4K textures. A phone does not need them at this size on screen.
function shrinkTextures(root, max) {
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
        const t = m && m[key];
        if (!t || !t.image || seen.has(t.source)) continue;
        seen.add(t.source);
        const w = t.image.width;
        const h = t.image.height;
        if (!w || !h || Math.max(w, h) <= max) continue;
        try {
          const k = max / Math.max(w, h);
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k));
          c.height = Math.max(1, Math.round(h * k));
          c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height);
          if (typeof t.image.close === 'function') t.image.close();
          t.image = c;
          t.needsUpdate = true;
        } catch {
          /* keep the original texture */
        }
      }
    }
  });
}

function countTriangles(root) {
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return Math.round(n);
}

function disposeTree(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
      m.dispose();
    }
  });
}

const DB = 'food-hall-tycoon';
const STORE = 'models';
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function dbRun(mode, fn) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const out = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
async function dbAll() {
  const rows = [];
  await dbRun('readonly', (store) => {
    const req = store.openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      rows.push({ slot: cur.key, ...cur.value });
      cur.continue();
    };
  });
  return rows;
}

export class Models {
  constructor(turns) {
    this.turns = turns; // slot id -> quarter turns, lives in the save game
    this.custom = {}; // slot id -> loaded GLB
    this.bundled = {}; // slot id -> file name in models/
    this.onchange = null;
    this.loader = new GLTFLoader();
    this.cache = new Map();

    const variants = (seedTops) =>
      seedTops.map((top, i) =>
        personGeo({
          shirt: SHIRT[(i * 3 + (seedTops.length > 5 ? 1 : 0) + seedTops.length) % SHIRT.length],
          pants: pick(PANTS), shoes: i % 2 ? C.ink : '#f4f1ea', skin: SKIN[i % SKIN.length], hair: HAIR[(i * 2 + 1) % HAIR.length],
          top, cap: SHIRT[(i * 5 + 2) % SHIRT.length],
        }),
      );
    this.people = {
      chef: [personGeo({ shirt: C.white, pants: C.ink, shoes: C.ink, skin: SKIN[1], chef: true })],
      customer1: variants(['bun', 'long', 'bun', 'none', 'long']),
      customer2: variants(['cap', 'none', 'cap', 'none', 'cap', 'none']),
    };
  }

  _geo(key, build) {
    if (!this.cache.has(key)) this.cache.set(key, build());
    return this.cache.get(key);
  }

  _standIn(slot, opts) {
    let geo;
    if (this.people[slot]) geo = pick(this.people[slot]);
    else if (slot === 'counter') geo = this._geo('counter' + opts.color, () => counterGeo(opts.color || C.ketchup));
    else if (slot === 'table') geo = this._geo('table', tableGeo);
    else if (slot === 'plant') geo = this._geo('plant', plantGeo);
    else geo = this._geo(slot, () => fuse(FOOD[slot]()));
    const mesh = new THREE.Mesh(geo, paintMat);
    mesh.castShadow = true;
    mesh.receiveShadow = slot === 'counter' || slot === 'table';
    return mesh;
  }

  isCustom(slot) {
    return !!this.custom[slot];
  }

  // A fresh instance of a slot: { object, size, custom, mixer, clips }.
  make(slot, opts = {}) {
    const object = new THREE.Group();
    const c = this.custom[slot];
    if (!c) {
      const mesh = this._standIn(slot, opts);
      object.add(mesh);
      const bb = mesh.geometry.boundingBox;
      return { object, custom: false, mixer: null, clips: null, size: { x: bb.max.x - bb.min.x, y: bb.max.y, z: bb.max.z - bb.min.z } };
    }
    const inner = c.skinned ? cloneSkinned(c.scene) : c.scene.clone(true);
    // The quarter-turn fix sits on its own group so callers are free to rotate `object`.
    const spin = new THREE.Group();
    spin.rotation.y = ((this.turns[slot] || 0) * Math.PI) / 2;
    spin.add(inner);
    object.add(spin);
    let mixer = null;
    let clips = null;
    if (c.clips.length) {
      mixer = new THREE.AnimationMixer(inner);
      const find = (re) => c.clips.find((clip) => re.test(clip.name));
      const walk = find(/walk|run|jog|move/i);
      const idle = find(/idle|stand|breath|wait/i);
      clips = {
        walk: mixer.clipAction(walk || c.clips[0]),
        idle: idle ? mixer.clipAction(idle) : null,
        onlyWalk: !!walk && !idle,
      };
    }
    return { object, custom: true, mixer, clips, size: c.size };
  }

  info(slot) {
    const c = this.custom[slot];
    return c ? { name: c.name, tris: c.tris, source: c.source, animated: c.clips.length > 0 } : null;
  }

  _parse(buffer) {
    return new Promise((resolve, reject) => this.loader.parse(buffer, '', resolve, reject));
  }

  _install(slotId, gltf, meta) {
    const slot = slotById(slotId);
    const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!slot || !root) throw new Error('This file has no 3D scene in it.');
    let skinned = false;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
      if (o.isSkinnedMesh) {
        skinned = true;
        o.frustumCulled = false;
      }
    });
    shrinkTextures(root, 1024);
    root.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(root);
    const size = bb.getSize(new THREE.Vector3());
    const k = Math.min(slot.fit[0] / size.x, slot.fit[1] / size.y, slot.fit[2] / size.z);
    if (bb.isEmpty() || !Number.isFinite(k) || k <= 0) throw new Error('This model has no visible shape.');
    const center = bb.getCenter(new THREE.Vector3());
    root.position.x -= center.x;
    root.position.y -= bb.min.y;
    root.position.z -= center.z;
    const scene = new THREE.Group();
    scene.add(root);
    scene.scale.setScalar(k);
    if (this.custom[slotId]) disposeTree(this.custom[slotId].scene);
    this.custom[slotId] = {
      scene, skinned, clips: gltf.animations || [], tris: countTriangles(root),
      size: { x: size.x * k, y: size.y * k, z: size.z * k }, name: meta.name, source: meta.source,
    };
  }

  async _loadBundled(slot) {
    const file = this.bundled[slot];
    const res = await fetch('models/' + file);
    if (!res.ok) throw new Error('missing ' + file);
    this._install(slot, await this._parse(await res.arrayBuffer()), { name: file, source: 'game' });
  }

  // Load shipped models, then anything imported on this device (which wins).
  async init() {
    let any = false;
    try {
      const res = await fetch('models/index.json', { cache: 'no-cache' });
      if (res.ok) {
        const map = await res.json();
        for (const [slot, file] of Object.entries(map)) {
          if (!slotById(slot) || typeof file !== 'string') continue;
          this.bundled[slot] = file;
          try {
            await this._loadBundled(slot);
            any = true;
          } catch (e) {
            console.warn('Model not loaded:', slot, e);
          }
        }
      }
    } catch {
      /* no shipped models */
    }
    try {
      for (const row of await dbAll()) {
        try {
          this._install(row.slot, await this._parse(row.buf), { name: row.name, source: 'device' });
          any = true;
        } catch (e) {
          console.warn('Saved model not loaded:', row.slot, e);
        }
      }
    } catch {
      /* no storage in this browser */
    }
    if (any && this.onchange) this.onchange();
  }

  // Returns { tris, kept } — kept is false when the browser would not store the file.
  async importFile(slot, file) {
    const buf = await file.arrayBuffer();
    const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
    if (String.fromCharCode(...head) !== 'glTF') throw new Error('That file is not a GLB. In Tripo, export the model as GLB.');
    let gltf;
    try {
      gltf = await this._parse(buf);
    } catch {
      throw new Error('This GLB could not be read. If it uses Draco or Meshopt compression, export it again without compression.');
    }
    this._install(slot, gltf, { name: file.name || 'model.glb', source: 'device' });
    let kept = true;
    try {
      await dbRun('readwrite', (store) => store.put({ name: file.name || 'model.glb', buf }, slot));
    } catch {
      kept = false;
    }
    if (this.onchange) this.onchange();
    return { tris: this.custom[slot].tris, kept };
  }

  async clear(slot) {
    const c = this.custom[slot];
    if (!c) return;
    disposeTree(c.scene);
    delete this.custom[slot];
    try {
      await dbRun('readwrite', (store) => store.delete(slot));
    } catch {
      /* nothing stored */
    }
    if (this.bundled[slot]) {
      try {
        await this._loadBundled(slot);
      } catch {
        /* fall back to the stand-in */
      }
    }
    if (this.onchange) this.onchange();
  }

  turn(slot) {
    this.turns[slot] = ((this.turns[slot] || 0) + 1) % 4;
    if (this.onchange) this.onchange();
  }
}

export const SLOT_IDS = MODEL_SLOTS.map((s) => s.id);
