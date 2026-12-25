// Boot: load the save, build the hall, wire everything, run the loop.
import { SHOPS, AWAY, shopPos } from './config.js';
import { freshState, sanitize, loadState, saveState, clearState } from './state.js';
import { Models } from './models.js';
import { World } from './world.js';
import { Sim } from './sim.js';
import { UI } from './ui.js';
import { Sfx } from './audio.js';
import { makeGame } from './game.js';
import { money } from './util.js';

const hot = window.claude && window.claude.hot; // carries state across a republish when hosted on claude.ai
let started = false;

function start(snapshot) {
  if (started) return;
  started = true;

  const saved = loadState();
  const snap = snapshot && Array.isArray(snapshot.shops) ? snapshot : null;
  const raw = snap && (!saved || (snap.lastSeen || 0) >= (saved.lastSeen || 0)) ? snap : saved;
  const state = sanitize(raw);
  const awayAtBoot = raw ? (Date.now() - state.lastSeen) / 1000 : 0;

  const boot = document.getElementById('boot');
  const models = new Models(state.turns);
  let world;
  try {
    world = new World(document.getElementById('scene'), models, state);
  } catch (err) {
    console.error(err);
    boot.textContent = 'This game needs WebGL, and this browser has it switched off. Try another browser, or turn on hardware acceleration.';
    return;
  }

  const sfx = new Sfx(state);
  let ui = null;
  const sim = new Sim(world, models, state, {
    earn(amount, point, kind) {
      if (ui) ui.pop(amount, point, kind);
      sfx.coin();
    },
  });
  const game = makeGame({ state, world, sim });

  const save = () => saveState(state);
  ui = new UI({
    state, world, sim, models, game, sfx,
    onReset() {
      const keep = { sound: state.sound, turns: state.turns };
      Object.assign(state, freshState(), keep);
      clearState();
      sim.reset();
      world.rebuild();
      ui.shown = state.money;
      ui.refresh();
      save();
    },
  });

  // Tap a shop in the hall to open its card; tap anywhere else to put the sheet away.
  world.onTap = (pt) => {
    const hit = SHOPS.findIndex((_, i) => {
      const p = shopPos(i);
      return Math.abs(pt.x - p.x) <= 3.05 && pt.z >= p.z - 2.4 && pt.z <= p.z + 3.0;
    });
    if (hit >= 0) ui.openSheet('shops', hit);
    else if (ui.sheet) ui.closeSheet();
  };

  // A model slot changed: rebuild whatever shows a model.
  models.onchange = () => {
    world.rebuild();
    sim.refreshModels();
    ui.refresh();
    save();
  };
  models.init();

  // Signs are painted with the display font, which may arrive after the first frame.
  if (document.fonts && document.fonts.load) {
    document.fonts.load("40px 'Bungee'").then(() => world.redrawSigns()).catch(() => {});
  }

  function welcomeBack(seconds) {
    state.rushCool = Math.max(0, state.rushCool - seconds);
    if (seconds < AWAY.minSeconds || !game.chefs() || state.rate <= 0) return;
    const counted = Math.min(seconds, AWAY.capSeconds);
    const amount = Math.floor(state.rate * counted * AWAY.share);
    if (amount < 1) return;
    const mins = Math.round(counted / 60);
    const span = mins < 1 ? 'under a minute' : mins < 60 ? `${mins} minute${mins === 1 ? '' : 's'}` : `${(counted / 3600).toFixed(1)} hours`;
    ui.modal({
      title: 'While you were out',
      text: `Your chefs kept cooking at half speed for ${span}.`,
      amount: '+' + money(amount),
      button: 'Collect',
      onOk() {
        state.money += amount;
        state.earned += amount;
        sfx.goal();
        ui.refresh();
        save();
      },
    });
  }

  const tick = (dt) => {
    sim.update(dt);
    world.update(dt);
    ui.update(dt);
  };

  let last = performance.now();
  let perfTime = -2; // skip the first two seconds: shaders are still compiling
  let perfFrames = 0;
  function frame(now) {
    const raw = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.1, raw);
    last = now;
    // Step the graphics down if this device cannot hold about 40 frames a second.
    if (raw < 0.5 && world.quality < 2) {
      perfTime += raw;
      if (perfTime >= 0) perfFrames++;
      if (perfTime >= 3) {
        if (perfFrames / perfTime < 38) world.setQuality(world.quality + 1);
        perfTime = 0;
        perfFrames = 0;
      }
    }
    tick(dt);
    world.render();
    requestAnimationFrame(frame);
  }

  new ResizeObserver(() => world.resize()).observe(document.getElementById('app'));

  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      save();
    } else if (hiddenAt) {
      welcomeBack((Date.now() - hiddenAt) / 1000);
      hiddenAt = 0;
      last = performance.now();
    }
  });
  window.addEventListener('pagehide', save);
  setInterval(save, 8000);
  if (hot && typeof hot.snapshot === 'function') {
    hot.snapshot(() => {
      state.lastSeen = Date.now();
      return JSON.parse(JSON.stringify(state));
    });
  }

  boot.remove();
  welcomeBack(awayAtBoot);

  // A handle for the console and for automated play-tests.
  window.foodHall = { state, world, sim, ui, models, game, tick, render: () => world.render(), save };
  if (window.FOOD_HALL_NO_LOOP) {
    tick(0);
    world.render();
  } else {
    requestAnimationFrame((now) => {
      last = now;
      requestAnimationFrame(frame);
    });
  }
}

if (hot && typeof hot.ready === 'function') {
  hot.ready((data) => start(data));
  setTimeout(() => start(null), 1500);
} else {
  start(hot && hot.data ? hot.data : null);
}

// Offline play once the game is installed from its own address. Skipped inside frames such as the claude.ai viewer.
if ('serviceWorker' in navigator && window.top === window.self && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
