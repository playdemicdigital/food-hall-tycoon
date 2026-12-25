// The hall: renderer, top-down camera, lights, floor, walls, shops, tables.
import * as THREE from '../vendor/three.module.min.js';
import { RoomEnvironment } from '../vendor/addons/environments/RoomEnvironment.js';
import { SHOPS, L, MAX, shopPos } from './config.js';
import { paintMat, part, fuse, box, cyl, sph, cone } from './models.js';
import { clamp, lerp } from './util.js';

const PITCH = THREE.MathUtils.degToRad(57); // camera tilt: steep top-down
const FOV = 30;
const INK = '#1d1a16';
const CREAM = '#fff1d6';
const DARK = '#3a2f2a';
const DISPLAY_FONT = "Bungee, 'Arial Black', Impact, sans-serif";

const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.redraw = () => {
    draw(c.getContext('2d'), w, h);
    tex.needsUpdate = true;
  };
  tex.userData.redraw();
  return tex;
}

function checker(a, b) {
  const tex = canvasTexture(64, 64, (g) => {
    g.fillStyle = a;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = b;
    g.fillRect(0, 0, 32, 32);
    g.fillRect(32, 32, 32, 32);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

function fitText(g, text, maxWidth, size) {
  do {
    g.font = `${size}px ${DISPLAY_FONT}`;
    size -= 2;
  } while (g.measureText(text).width > maxWidth && size > 12);
}

function signTexture(text, bg, fg) {
  return canvasTexture(512, 116, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 6;
    g.strokeRect(11, 11, w - 22, h - 22);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, text, w - 70, 62);
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

function stripeTexture(color) {
  return canvasTexture(256, 16, (g, w, h) => {
    g.fillStyle = '#fff6e4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = color;
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 16, h);
  });
}

export class World {
  constructor(canvas, models, state) {
    this.canvas = canvas;
    this.models = models;
    this.state = state;
    this.onTap = null;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#22333a');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
    pmrem.dispose();
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
    this.view = { x: -3.3, z: 5.6, width: 9.6 };
    this.tween = null;
    this.w = 1;
    this.h = 1;

    scene.add(new THREE.HemisphereLight('#fff7e6', '#6f9b96', 0.85));
    const sun = new THREE.DirectionalLight('#fff0d4', 2.3);
    sun.position.set(-10, 22, 9);
    sun.target.position.set(0, 0, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -15;
    sc.right = 15;
    sc.top = 19;
    sc.bottom = -19;
    sc.near = 1;
    sc.far = 70;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    this.sun = sun;
    this.quality = 0;

    this.signTextures = [];
    this.shopTex = SHOPS.map((def) => {
      const sign = signTexture(def.name.toUpperCase(), def.color, '#fff6e4');
      const lease = signTexture('FOR LEASE', '#38464c', '#ffc52e');
      this.signTextures.push(sign, lease);
      return { sign, lease, stripes: stripeTexture(def.color) };
    });

    this._buildHall();
    this.shopGroups = SHOPS.map(() => {
      const g = new THREE.Group();
      scene.add(g);
      return g;
    });
    this.tableGroup = new THREE.Group();
    this.decorGroup = new THREE.Group();
    scene.add(this.tableGroup, this.decorGroup);
    this.mascots = SHOPS.map(() => null);
    this.rebuild();

    this._bindInput();
    this.resize();
    // On a wide screen the first shop would start under the HUD: begin a little further back.
    if (this.w > this.h) {
      this.view.x = -2.4;
      this.view.z = 3.2;
      this._applyCamera();
    }
  }

  /* ---------- static hall ---------- */

  _static(parts, receive = true) {
    const mesh = new THREE.Mesh(fuse(parts), paintMat);
    mesh.castShadow = true;
    mesh.receiveShadow = receive;
    mesh.userData.own = true;
    return mesh;
  }

  _buildHall() {
    const h = L.hall;
    const w = h.maxX - h.minX;
    const d = h.maxZ - h.minZ;
    const cz = (h.maxZ + h.minZ) / 2;

    const street = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: '#2a3d45', roughness: 1 }));
    street.rotation.x = -Math.PI / 2;
    street.position.set(0, -0.03, 0);
    street.receiveShadow = true;

    const floorTex = checker('#2b938c', '#27867f');
    floorTex.repeat.set(w / 2, d / 2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, cz);
    floor.receiveShadow = true;

    const rugTex = checker('#f6ead0', '#ecdcba');
    rugTex.repeat.set(7, 2.5);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, L.laneZ);
    rug.receiveShadow = true;

    const P = [];
    const wallH = 1.1;
    const wall = (x, z, sx, sz) => {
      P.push(part(box(sx, wallH, sz), CREAM, [x, wallH / 2, z]));
      P.push(part(box(sx + 0.06, 0.12, sz + 0.06), '#e5362b', [x, wallH + 0.06, z]));
    };
    wall(0, h.minZ, w + 0.3, 0.3);
    wall(h.minX, cz, 0.3, d);
    wall(h.maxX, cz, 0.3, d);
    const doorHalf = 1.7;
    const sideLen = (w - doorHalf * 2) / 2;
    wall(h.minX + sideLen / 2, h.maxZ, sideLen + 0.3, 0.3);
    wall(h.maxX - sideLen / 2, h.maxZ, sideLen + 0.3, 0.3);
    for (const sx of [-doorHalf, doorHalf]) {
      P.push(part(box(0.42, 2.0, 0.42), '#e5362b', [sx, 1.0, h.maxZ]));
      P.push(part(sph(0.24, 12, 10), '#ffc52e', [sx, 2.2, h.maxZ]));
    }
    P.push(part(box(2.6, 0.03, 1.1), '#e5362b', [0, 0.015, h.maxZ - 0.9]));
    P.push(part(box(2.2, 0.035, 0.7), '#c42a20', [0, 0.018, h.maxZ - 0.9]));
    // pavement outside the door and a dashed guide down the aisle
    P.push(part(box(5.4, 0.02, 4.4), '#3f555d', [0, -0.01, h.maxZ + 2.3]));
    for (let z = -11.2; z < 8.6; z += 1.5) P.push(part(box(0.09, 0.012, 0.6), '#ffc52e', [0, 0.008, z]));
    const walls = this._static(P);

    const banner = signTexture('FOOD HALL', INK, '#ffc52e');
    this.signTextures.push(banner);
    const side = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.8 });
    const face = new THREE.MeshStandardMaterial({ map: banner, roughness: 0.8 });
    const arch = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.76, 0.12), [side, side, side, side, face, side]);
    arch.position.set(0, 2.25, h.maxZ);
    arch.rotation.x = -0.45;
    arch.castShadow = true;

    this.scene.add(street, floor, rug, walls, arch);
  }

  /* ---------- things that change as you buy ---------- */

  _clear(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse((o) => {
        if (!o.userData.own) return;
        o.geometry?.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m !== paintMat) m.dispose();
      });
    }
  }

  _ghost(x, z, w, d) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ color: '#fff6e4', transparent: true, opacity: 0.22, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.03, z);
    m.userData.own = true;
    return m;
  }

  buildShop(i) {
    const g = this.shopGroups[i];
    this._clear(g);
    this.mascots[i] = null;
    const s = this.state.shops[i];
    const def = SHOPS[i];
    const tex = this.shopTex[i];
    const p = shopPos(i);
    g.position.set(p.x, 0, p.z);
    const P = [];

    if (!s.unlocked) {
      P.push(part(box(5.9, 0.02, 4.6), '#3b4d54', [0, 0.01, 0.2]));
      for (const [cx, cz] of [[-2.6, -1.7], [2.6, -1.7], [-2.6, 2.1], [2.6, 2.1]]) {
        P.push(part(box(0.36, 0.04, 0.36), '#f18f1c', [cx, 0.04, cz]));
        P.push(part(cone(0.16, 0.42, 10), '#f18f1c', [cx, 0.27, cz]));
        P.push(part(cyl(0.062, 0.092, 0.07, 10), '#fff6e4', [cx, 0.3, cz]));
      }
      P.push(part(box(0.08, 1.0, 0.08), DARK, [-1.0, 0.5, -0.45]), part(box(0.08, 1.0, 0.08), DARK, [1.0, 0.5, -0.45]));
      g.add(this._static(P));
      const side = new THREE.MeshStandardMaterial({ color: '#38464c', roughness: 0.8 });
      const face = new THREE.MeshStandardMaterial({ map: tex.lease, roughness: 0.8 });
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.66, 0.08), [side, side, side, side, face, side]);
      board.position.set(0, 1.2, -0.45);
      board.rotation.x = -0.5;
      board.castShadow = true;
      board.userData.own = true;
      g.add(board);
      return;
    }

    // floor pad, back wall, side fins
    P.push(part(box(5.9, 0.02, 3.3), mix(def.color, '#fff6e4', 0.7), [0, 0.01, -0.55]));
    P.push(part(box(5.9, 1.5, 0.25), CREAM, [0, 0.75, -2.1]));
    P.push(part(box(5.94, 0.34, 0.29), def.color, [0, 0.17, -2.1]));
    P.push(part(box(5.94, 0.08, 0.31), def.color, [0, 1.54, -2.1]));
    for (const sx of [-2.95, 2.95]) {
      P.push(part(box(0.2, 1.0, 1.7), CREAM, [sx, 0.5, -1.2]));
      P.push(part(box(0.24, 0.08, 1.74), def.color, [sx, 1.04, -1.2]));
    }
    // a stove behind every counter
    for (let k = 0; k < s.counters; k++) {
      const x = L.counterDX[k];
      P.push(part(box(1.1, 0.8, 0.55), '#5a5f66', [x, 0.4, -1.65]));
      P.push(part(box(1.14, 0.05, 0.59), '#2b2f33', [x, 0.825, -1.65]));
      P.push(part(cyl(0.14, 0.14, 0.02, 12), INK, [x + 0.25, 0.86, -1.6]));
      P.push(part(cyl(0.16, 0.14, 0.17, 12), '#c9ced6', [x - 0.25, 0.94, -1.62]));
      P.push(part(box(0.26, 0.03, 0.04), INK, [x - 0.25, 1.0, -1.42]));
    }
    P.push(part(box(0.08, 0.5, 0.08), DARK, [-0.8, 1.8, -2.15]), part(box(0.08, 0.5, 0.08), DARK, [1.8, 1.8, -2.15]));
    P.push(part(cyl(0.32, 0.38, 0.14, 12), def.color, [-2.3, 1.65, -2.1]));
    g.add(this._static(P));

    const awning = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.05, 0.8), new THREE.MeshStandardMaterial({ map: tex.stripes, roughness: 0.9 }));
    awning.position.set(0, 1.53, -1.62);
    awning.rotation.x = 0.28;
    awning.castShadow = true;
    awning.userData.own = true;
    g.add(awning);

    const side = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.8 });
    const face = new THREE.MeshStandardMaterial({ map: tex.sign, roughness: 0.8 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.75, 0.1), [side, side, side, side, face, side]);
    sign.position.set(0.5, 2.3, -2.15);
    sign.rotation.x = -0.5;
    sign.castShadow = true;
    sign.userData.own = true;
    g.add(sign);

    const mascot = this.models.make(def.id).object;
    mascot.position.set(-2.3, 1.72, -2.1);
    mascot.scale.setScalar(2.4);
    g.add(mascot);
    this.mascots[i] = mascot;

    for (let k = 0; k < s.counters; k++) {
      const counter = this.models.make('counter', { color: def.color }).object;
      counter.position.set(L.counterDX[k], 0, 0);
      g.add(counter);
    }
    if (s.counters < MAX.counters) g.add(this._ghost(L.counterDX[s.counters], 0, 1.5, 0.8));
  }

  buildTables() {
    this._clear(this.tableGroup);
    for (let n = 0; n < this.state.tables; n++) {
      const t = this.models.make('table').object;
      t.position.set(L.tables[n][0], 0, L.tables[n][1]);
      this.tableGroup.add(t);
    }
    if (this.state.tables < MAX.tables) {
      const [x, z] = L.tables[this.state.tables];
      this.tableGroup.add(this._ghost(x, z, 1.9, 1.0));
    }
  }

  buildDecor() {
    this._clear(this.decorGroup);
    const h = L.hall;
    const spots = [[h.minX + 0.75, h.maxZ - 0.75], [h.maxX - 0.75, h.maxZ - 0.75], [h.minX + 0.75, 8.6], [h.maxX - 0.75, 8.6], [0, h.minZ + 0.8], [h.minX + 0.75, h.minZ + 0.8], [h.maxX - 0.75, h.minZ + 0.8]];
    for (const [x, z] of spots) {
      const plant = this.models.make('plant').object;
      plant.position.set(x, 0, z);
      plant.scale.setScalar(1.25);
      this.decorGroup.add(plant);
    }
  }

  rebuild() {
    SHOPS.forEach((_, i) => this.buildShop(i));
    this.buildTables();
    this.buildDecor();
  }

  // Signs are drawn with the display font; call again once it has loaded.
  redrawSigns() {
    for (const t of this.signTextures) t.userData.redraw();
  }

  // 0 = full, 1 = lighter, 2 = lightest. main.js steps this down if the phone cannot keep up.
  setQuality(level) {
    this.quality = level;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, [2, 1.5, 1][level]));
    this.sun.castShadow = level < 2;
    if (level === 1) {
      this.sun.shadow.mapSize.set(1024, 1024);
      if (this.sun.shadow.map) this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this.resize();
  }

  /* ---------- camera ---------- */

  resize() {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._applyCamera();
  }

  _applyCamera() {
    const v = this.view;
    v.width = clamp(v.width, 6, 20);
    v.x = clamp(v.x, -6.8, 6.8);
    v.z = clamp(v.z, -11.5, 15.5);
    const t = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const aspect = this.w / this.h;
    const dist = Math.max(v.width / (2 * t * aspect), (v.width * 1.15) / (2 * t));
    this.unitsPerPixel = (2 * dist * t * aspect) / this.w;
    this.camera.position.set(v.x, dist * Math.sin(PITCH), v.z + dist * Math.cos(PITCH));
    this.camera.lookAt(v.x, 0, v.z);
    this.camera.updateMatrixWorld();
  }

  // How much ground depth the screen shows, for placing things above a bottom sheet.
  get groundDepth() {
    return (this.unitsPerPixel * this.h) / Math.sin(PITCH);
  }

  focus(x, z, width = this.view.width, lift = 0) {
    const target = { x, z: z + lift * this.groundDepth * (width / this.view.width), width };
    this.tween = { from: { ...this.view }, to: target, t: 0 };
  }

  pan(dxPixels, dyPixels) {
    this.tween = null;
    this.view.x -= dxPixels * this.unitsPerPixel;
    this.view.z -= (dyPixels * this.unitsPerPixel) / Math.sin(PITCH);
    this._applyCamera();
  }

  zoom(factor) {
    this.tween = null;
    this.view.width /= factor;
    this._applyCamera();
  }

  // Screen pixel -> point on the plane at height y.
  groundPoint(px, py, y = 0) {
    const v = new THREE.Vector3((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1, 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const k = (y - this.camera.position.y) / dir.y;
    return { x: this.camera.position.x + dir.x * k, z: this.camera.position.z + dir.z * k };
  }

  // World point -> screen pixel.
  project(x, y, z, out) {
    _v.set(x, y, z).project(this.camera);
    out.x = (_v.x * 0.5 + 0.5) * this.w;
    out.y = (-_v.y * 0.5 + 0.5) * this.h;
    out.visible = _v.z < 1 && _v.x > -1.2 && _v.x < 1.2 && _v.y > -1.2 && _v.y < 1.2;
    return out;
  }

  _bindInput() {
    const el = this.canvas;
    const pts = new Map();
    let moved = 0;
    let downAt = 0;
    let lastGap = 0;
    const local = (e) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    el.addEventListener('pointerdown', (e) => {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
      pts.set(e.pointerId, local(e));
      if (pts.size === 1) {
        moved = 0;
        downAt = performance.now();
      } else {
        moved = 99;
        const [a, b] = [...pts.values()];
        lastGap = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    el.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const now = local(e);
      const dx = now.x - prev.x;
      const dy = now.y - prev.y;
      pts.set(e.pointerId, now);
      if (pts.size === 1) {
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 8) this.pan(dx, dy);
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastGap > 0 && gap > 0) this.zoom(gap / lastGap);
        lastGap = gap;
        this.pan(dx / 2, dy / 2);
      }
    });
    const up = (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      pts.delete(e.pointerId);
      if (e.type === 'pointerup' && pts.size === 0 && moved <= 8 && performance.now() - downAt < 400 && this.onTap) {
        this.onTap(this.groundPoint(p.x, p.y, 0.4));
      }
      lastGap = 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
  }

  update(dt) {
    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / 0.45);
      const e = 1 - Math.pow(1 - tw.t, 3);
      this.view.x = lerp(tw.from.x, tw.to.x, e);
      this.view.z = lerp(tw.from.z, tw.to.z, e);
      this.view.width = lerp(tw.from.width, tw.to.width, e);
      this._applyCamera();
      if (tw.t >= 1) this.tween = null;
    }
    for (const m of this.mascots) if (m) m.rotation.y += dt * 0.7;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

const _v = new THREE.Vector3();
