// The living part: customers walk in, queue, get served, eat, tip and leave. Chefs cook.
import * as THREE from '../vendor/three.module.min.js';
import {
  SHOPS, L, RUSH, EAT_SECONDS, MAX_CUSTOMERS, counterPos, shopPos, orderPrice, cookTime, spawnInterval, tipRate,
} from './config.js';
import { rand, clamp, shortestAngle, pick } from './util.js';

const NORTH = Math.PI; // facing the counters
const barBack = new THREE.MeshBasicMaterial({ color: '#1d1a16', depthTest: false, transparent: true, toneMapped: false });
const barFill = new THREE.MeshBasicMaterial({ color: '#ffc52e', depthTest: false, transparent: true, toneMapped: false });
const barBackGeo = new THREE.PlaneGeometry(0.98, 0.18);
const barFillGeo = new THREE.PlaneGeometry(0.88, 0.09);

export class Sim {
  constructor(world, models, state, hooks) {
    this.world = world;
    this.models = models;
    this.state = state;
    this.hooks = hooks; // { earn(amount, point, kind), served() }
    this.group = new THREE.Group();
    world.scene.add(this.group);

    this.customers = [];
    this.counters = [];
    SHOPS.forEach((_, i) => {
      for (let k = 0; k < 3; k++) {
        const p = counterPos(i, k);
        this.counters.push({ i, k, x: p.x, z: p.z, queue: [], phase: 'idle', t: 0, dur: 1, staffed: false, chef: null, bar: null, food: null });
      }
    });
    this.seats = [];
    this.spawnT = 0;
    this.windowT = 0;
    this.windowEarned = 0;
    this.windowLost = 0;
    this.lostRate = 0;
    this.idleShare = 0;
    this.sync();
  }

  /* ---------- keeping visuals in step with the save game ---------- */

  sync() {
    for (const ct of this.counters) {
      const s = this.state.shops[ct.i];
      const staffed = s.unlocked && ct.k < s.chefs;
      if (staffed && !ct.chef) this._staff(ct);
      if (!staffed && ct.chef) this._unstaff(ct);
      ct.staffed = staffed;
    }
    while (this.seats.length < this.state.tables * 2) {
      const n = Math.floor(this.seats.length / 2);
      const side = this.seats.length % 2 ? 1 : -1;
      const [tx, tz] = L.tables[n];
      this.seats.push({ x: tx + side * L.seatDX, z: tz, face: side > 0 ? -Math.PI / 2 : Math.PI / 2, taken: null });
    }
  }

  _staff(ct) {
    const chef = this.models.make('chef');
    chef.object.position.set(ct.x, 0, ct.z + L.chefDZ);
    this.group.add(chef.object);
    if (chef.clips) {
      const action = chef.clips.idle || (chef.clips.onlyWalk ? null : chef.clips.walk);
      if (action) action.play();
      else chef.clips = null; // a walk cycle on the spot looks wrong; use the built-in bounce
    }
    ct.chef = chef;

    const bar = new THREE.Group();
    const back = new THREE.Mesh(barBackGeo, barBack);
    const fill = new THREE.Mesh(barFillGeo, barFill);
    back.renderOrder = 10;
    fill.renderOrder = 11;
    bar.add(back, fill);
    bar.position.set(ct.x, 2.3, ct.z - 0.6);
    bar.quaternion.copy(this.world.camera.quaternion);
    bar.visible = false;
    bar.userData.fill = fill;
    this.group.add(bar);
    ct.bar = bar;

    const counterTop = this.models.custom.counter ? this.models.custom.counter.size.y : 0.96;
    const food = this.models.make(SHOPS[ct.i].id).object;
    food.position.set(ct.x - 0.25, counterTop, ct.z + 0.08);
    food.visible = ct.phase === 'cook';
    this.group.add(food);
    ct.food = food;
  }

  _unstaff(ct) {
    this.group.remove(ct.chef.object, ct.bar, ct.food);
    ct.chef = ct.bar = ct.food = null;
  }

  // Called when a model slot changes: rebuild everything that shows a model.
  refreshModels() {
    for (const ct of this.counters) if (ct.chef) this._unstaff(ct);
    this.sync();
    for (const c of this.customers) this._dress(c);
  }

  reset() {
    for (const c of this.customers) this.group.remove(c.m.object);
    this.customers.length = 0;
    for (const ct of this.counters) {
      if (ct.chef) this._unstaff(ct);
      ct.queue.length = 0;
      ct.phase = 'idle';
      ct.t = 0;
      ct.staffed = false;
    }
    this.seats.length = 0;
    this.spawnT = 0;
    this.sync();
  }

  /* ---------- customers ---------- */

  _dress(c) {
    if (c.m) this.group.remove(c.m.object);
    c.m = this.models.make(c.slot);
    c.wasMoving = null;
    this.group.add(c.m.object);
    if (c.carry) this._giveFood(c);
    this._place(c, 0, true);
  }

  _giveFood(c) {
    const food = this.models.make(c.carry).object;
    food.scale.setScalar(0.62);
    food.position.set(0, c.m.custom ? c.m.size.y * 0.5 : 0.6, c.m.custom ? 0.36 : 0.3);
    c.m.object.add(food);
    c.food = food;
  }

  _queueSpot(ct, q) {
    return [ct.x, ct.z + L.serveDZ + q * L.queueStep];
  }

  // The shop a new customer heads for: fancier shops pull harder, full queues are skipped.
  _pickCounter() {
    const options = [];
    let total = 0;
    SHOPS.forEach((_, i) => {
      const s = this.state.shops[i];
      if (!s.unlocked || !s.chefs) return;
      let best = null;
      for (let k = 0; k < s.chefs; k++) {
        const ct = this.counters[i * 3 + k];
        if (ct.queue.length < L.queueLen && (!best || ct.queue.length < best.queue.length)) best = ct;
      }
      if (best) {
        const weight = Math.pow(i + 1, 1.3);
        options.push([best, weight]);
        total += weight;
      }
    });
    if (!options.length) return null;
    let r = Math.random() * total;
    for (const [ct, weight] of options) if ((r -= weight) <= 0) return ct;
    return options[options.length - 1][0];
  }

  _spawn() {
    const ct = this._pickCounter();
    if (!ct) {
      this.state.lost++;
      this.windowLost++;
      return;
    }
    const jx = rand(-0.14, 0.14);
    const c = {
      slot: Math.random() < 0.5 ? 'customer1' : 'customer2',
      x: rand(-0.6, 0.6), z: L.spawnZ, heading: NORTH, rot: NORTH, speed: rand(2.3, 2.9), phase: rand(0, 6.28),
      state: 'in', counter: ct, path: [], seat: null, timer: 0, carry: null, food: null, paid: 0, m: null, jx, wasMoving: null,
    };
    ct.queue.push(c);
    const walkZ = shopPos(ct.i).z + L.walkDZ + jx;
    const ax = L.aisleUp + jx;
    c.path = [[ax, L.doorZ], [ax, walkZ], [ct.x, walkZ], this._queueSpot(ct, ct.queue.length - 1)];
    this._dress(c);
    this.customers.push(c);
  }

  // Someone ahead left: everybody in this queue moves up one.
  _retarget(ct) {
    ct.queue.forEach((c, q) => {
      const spot = this._queueSpot(ct, q);
      if (c.state === 'in' && c.path.length) c.path[c.path.length - 1] = spot;
      else c.path = [spot];
    });
  }

  _advance(c, distance) {
    while (distance > 0 && c.path.length) {
      const [tx, tz] = c.path[0];
      const dx = tx - c.x;
      const dz = tz - c.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.0001) c.heading = Math.atan2(dx, dz);
      if (d <= distance) {
        c.x = tx;
        c.z = tz;
        distance -= d;
        c.path.shift();
      } else {
        c.x += (dx / d) * distance;
        c.z += (dz / d) * distance;
        distance = 0;
      }
    }
  }

  _place(c, dt, snap = false) {
    const moving = c.path.length > 0;
    const v = c.m.object;
    let bob = 0;
    let tilt = 0;
    if (c.m.clips) {
      const cl = c.m.clips;
      if (moving !== c.wasMoving) {
        if (moving) {
          if (cl.idle) cl.idle.stop();
          cl.walk.paused = false;
          cl.walk.play();
        } else if (cl.idle) {
          cl.walk.stop();
          cl.idle.play();
        } else {
          cl.walk.paused = true;
        }
        c.wasMoving = moving;
      }
      c.m.mixer.update(dt);
    } else if (moving) {
      c.phase += dt * 11;
      bob = Math.abs(Math.sin(c.phase)) * 0.06;
      tilt = Math.sin(c.phase) * 0.07;
    }
    c.rot = snap ? c.heading : c.rot + shortestAngle(c.rot, c.heading) * Math.min(1, dt * 12);
    v.position.set(c.x, (c.state === 'eat' ? 0.2 : 0) + bob, c.z);
    v.rotation.set(0, c.rot, tilt);
  }

  _leavePath(c, fromX, fromZ) {
    const down = L.aisleDown + c.jx;
    return [[down, fromZ], [down, L.doorZ], [rand(-0.8, 0.8), L.spawnZ]];
  }

  _earn(amount, x, y, z, kind) {
    this.state.money += amount;
    this.state.earned += amount;
    this.windowEarned += amount;
    this.hooks.earn(amount, { x, y, z }, kind);
  }

  _serve(ct) {
    const c = ct.queue.shift();
    const def = SHOPS[ct.i];
    const amount = orderPrice(def, this.state.shops[ct.i].menu);
    this._earn(amount, ct.x, 1.6, ct.z + 0.3, 'sale');
    this.state.served++;
    c.paid = amount;
    c.carry = def.id;
    this._giveFood(c);
    this._retarget(ct);

    // step out sideways between the queues, then down to the walkway
    const exitX = ct.x + (ct.k === 2 ? -0.85 : 0.85);
    const walkZ = shopPos(ct.i).z + L.walkDZ + c.jx;
    const down = L.aisleDown + c.jx;
    c.path = [[exitX, ct.z + L.serveDZ + 0.15], [exitX, walkZ], [down, walkZ]];
    const free = this.seats.filter((s) => !s.taken);
    if (free.length) {
      const seat = pick(free);
      seat.taken = c;
      c.seat = seat;
      c.state = 'toSeat';
      const laneZ = L.laneZ + c.jx;
      c.path.push([down, laneZ], [seat.x, laneZ], [seat.x, seat.z]);
    } else {
      c.state = 'out';
      c.path.push([down, L.doorZ], [rand(-0.8, 0.8), L.spawnZ]);
    }

    ct.phase = 'idle';
    ct.t = 0;
    ct.food.visible = false;
    ct.bar.visible = false;
    if (this.hooks.served) this.hooks.served();
  }

  startRush() {
    if (this.state.rushLeft > 0 || this.state.rushCool > 0) return false;
    this.state.rushLeft = RUSH.length;
    return true;
  }

  /* ---------- one step of game time ---------- */

  update(dt) {
    const st = this.state;
    const rush = st.rushLeft > 0;
    if (rush) {
      st.rushLeft = Math.max(0, st.rushLeft - dt);
      if (st.rushLeft === 0) st.rushCool = RUSH.cooldown;
    } else if (st.rushCool > 0) {
      st.rushCool = Math.max(0, st.rushCool - dt);
    }

    // arrivals
    let staffed = 0;
    let idle = 0;
    for (const ct of this.counters) {
      if (!ct.staffed) continue;
      staffed++;
      if (ct.phase === 'idle' && !ct.queue.length) idle++;
    }
    if (staffed) {
      this.spawnT += dt * (rush ? RUSH.arrivals : 1);
      const every = spawnInterval(st.ads);
      while (this.spawnT >= every) {
        this.spawnT -= every;
        if (this.customers.length < MAX_CUSTOMERS) this._spawn();
      }
    }

    // chefs and counters
    const cookSpeed = rush ? RUSH.cooking : 1;
    for (const ct of this.counters) {
      if (!ct.staffed) continue;
      const chef = ct.chef;
      if (ct.phase === 'idle') {
        const c = ct.queue[0];
        if (c && c.state === 'queue' && !c.path.length) {
          ct.phase = 'cook';
          ct.t = 0;
          ct.dur = cookTime(SHOPS[ct.i], st.shops[ct.i].train);
          ct.food.visible = true;
          ct.bar.visible = true;
        }
        chef.object.position.y = 0;
        chef.object.rotation.z = 0;
      }
      if (ct.phase === 'cook') {
        ct.t += dt * cookSpeed;
        const p = clamp(ct.t / ct.dur, 0, 1);
        const fill = ct.bar.userData.fill;
        fill.scale.x = Math.max(p, 0.001);
        fill.position.x = -0.44 * (1 - p);
        ct.food.scale.setScalar(0.35 + 0.65 * p);
        if (!chef.clips) {
          const w = ct.t * 16;
          chef.object.position.y = Math.abs(Math.sin(w)) * 0.035;
          chef.object.rotation.z = Math.sin(w) * 0.05;
        }
        if (p >= 1) this._serve(ct);
      }
      if (chef.mixer) chef.mixer.update(dt);
    }

    // customers
    const walk = rush ? 1.25 : 1;
    for (let n = this.customers.length - 1; n >= 0; n--) {
      const c = this.customers[n];
      if (c.path.length) this._advance(c, c.speed * walk * dt);
      const arrived = !c.path.length;
      if (c.state === 'in' && arrived) {
        c.state = 'queue';
        c.heading = NORTH;
      } else if (c.state === 'queue' && arrived) {
        c.heading = NORTH;
      } else if (c.state === 'toSeat' && arrived) {
        c.state = 'eat';
        c.timer = EAT_SECONDS;
        c.heading = c.seat.face;
      } else if (c.state === 'eat') {
        c.timer -= dt;
        if (c.timer <= 0) {
          this._earn(Math.max(1, Math.round(c.paid * tipRate(st.tips))), c.x, 1.5, c.z, 'tip');
          c.seat.taken = null;
          const laneZ = L.laneZ + c.jx;
          c.path = [[c.seat.x, laneZ], ...this._leavePath(c, c.seat.x, laneZ)];
          c.seat = null;
          if (c.food) c.m.object.remove(c.food);
          c.food = null;
          c.carry = null;
          c.state = 'out';
        }
      } else if (c.state === 'out' && arrived) {
        this.group.remove(c.m.object);
        this.customers.splice(n, 1);
        continue;
      }
      this._place(c, dt);
    }

    // rolling numbers for the HUD and for earnings while away
    this.windowT += dt;
    if (this.windowT >= 4) {
      const inst = this.windowEarned / this.windowT;
      st.rate = st.rate > 0 ? st.rate * 0.75 + inst * 0.25 : inst;
      this.lostRate = this.windowLost;
      this.idleShare = this.idleShare * 0.6 + (staffed ? idle / staffed : 0) * 0.4;
      this.windowT = 0;
      this.windowEarned = 0;
      this.windowLost = 0;
    }
  }
}
