// HUD: money, goal ticket, price tags pinned in the hall, the bottom sheets, toasts.
import { SHOPS, MAX, MODEL_SLOTS, L, shopPos, counterPos, orderPrice, cookTime, spawnInterval, tipRate } from './config.js';
import { money, secs } from './util.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = (v) => Math.round(v * 100) + '%';
const TITLES = { shops: 'Shops', upgrades: 'Upgrades', models: 'Models', settings: 'Settings' };
const P = { x: 0, y: 0, visible: false };

function row(title, sub, kind, i, cost, maxLabel = 'Max') {
  const button = cost == null
    ? `<span class="buy max">${maxLabel}</span>`
    : `<button type="button" class="buy" data-buy="${kind}" data-i="${i ?? ''}" data-cost="${cost}">${money(cost)}</button>`;
  return `<div class="row"><div class="row-text"><b>${title}</b><span>${sub}</span></div>${button}</div>`;
}

export class UI {
  constructor({ state, world, sim, models, game, sfx, onReset }) {
    Object.assign(this, { state, world, sim, models, game, sfx, onReset });
    this.sheet = null;
    this.tags = new Map();
    this.shown = state.money;
    this.moneyText = '';
    this.slow = 1;
    this.popCount = 0;
    this.loadSlot = null;
    this.toastTimer = 0;
    this.resetArmed = 0;
    this.modalOk = null;
    this._bind();
    this.refresh();
  }

  _bind() {
    for (const type of ['pointerup', 'click']) document.addEventListener(type, () => this.sfx.unlock(), true);

    for (const b of document.querySelectorAll('#tabs button')) {
      b.addEventListener('click', () => (this.sheet === b.dataset.sheet ? this.closeSheet() : this.openSheet(b.dataset.sheet)));
    }
    $('open-settings').addEventListener('click', () => (this.sheet === 'settings' ? this.closeSheet() : this.openSheet('settings')));
    $('close-sheet').addEventListener('click', () => this.closeSheet());

    $('goal').addEventListener('click', () => {
      const reward = this.game.claimGoal();
      if (reward) {
        this.sfx.goal();
        this.toast(`Goal complete. ${money(reward)} collected.`);
        this.refresh();
      } else if (this.game.goal()) {
        this.toast('Finish the goal to collect its reward.');
      }
    });

    $('rush').addEventListener('click', () => {
      if (!this.game.chefs()) return this.toast('Hire a chef first.');
      if (this.sim.startRush()) {
        this.sfx.rush();
        this.toast('Rush hour. Twice the customers for 30 seconds.');
      } else if (this.state.rushLeft <= 0) {
        this.toast('The crowd needs a breather before the next rush.');
      }
    });

    $('tags').addEventListener('click', (e) => {
      const el = e.target.closest('.tag');
      if (el) this._buy(el.dataset.kind, el.dataset.i === '' ? undefined : +el.dataset.i, el);
    });

    $('sheet-body').addEventListener('click', (e) => this._sheetClick(e));

    $('glb-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      const slot = MODEL_SLOTS.find((s) => s.id === this.loadSlot);
      if (!file || !slot) return;
      this.toast(`Reading ${slot.label.toLowerCase()} model…`);
      this.models.importFile(slot.id, file).then(({ tris, kept }) => {
        let msg = `${slot.label} model loaded.`;
        if (tris > 20000) msg += ` ${tris.toLocaleString('en-US')} triangles is heavy for a phone.`;
        if (!kept) msg += ' This browser could not store it, so it lasts until you close the game.';
        this.toast(msg, 4200);
      }).catch((err) => this.toast(err && err.message ? err.message : 'That file could not be read.', 4200));
    });

    $('modal-ok').addEventListener('click', () => {
      $('modal').hidden = true;
      const fn = this.modalOk;
      this.modalOk = null;
      if (fn) fn();
    });
  }

  /* ---------- buying ---------- */

  _buy(kind, i, el) {
    const cost = this.game.offer(kind, i);
    const result = this.game.buy(kind, i);
    if (result === 'ok') {
      this.sfx.buy();
      if (kind === 'unlock') this.toast(`${SHOPS[i].name} is open. Hire a chef for it.`);
      this.refresh();
    } else if (result === 'poor') {
      this.sfx.deny();
      if (el) {
        el.classList.remove('no');
        void el.offsetWidth;
        el.classList.add('no');
      }
      this.toast(`You need ${money(Math.ceil(cost - this.state.money))} more.`);
    }
  }

  _sheetClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.buy) return this._buy(d.buy, d.i === '' ? undefined : +d.i, t);
    if (d.load) {
      this.loadSlot = d.load;
      const input = $('glb-file');
      input.value = '';
      input.click();
    } else if (d.turn) {
      this.models.turn(d.turn);
    } else if (d.clear) {
      this.models.clear(d.clear);
    } else if (d.copy) {
      const slot = MODEL_SLOTS.find((s) => s.id === d.copy);
      const done = () => this.toast('Prompt copied. Paste it into Tripo.');
      const failed = () => this.toast('Copy is blocked here. Press and hold the prompt text to copy it.', 3600);
      try {
        navigator.clipboard.writeText(slot.prompt).then(done, failed);
      } catch {
        failed();
      }
    } else if (d.sound) {
      this.state.sound = !this.state.sound;
      this.render();
    } else if (d.reset) {
      if (performance.now() < this.resetArmed) {
        this.resetArmed = 0;
        this.onReset();
        this.toast('Started over with $50.');
      } else {
        this.resetArmed = performance.now() + 3500;
        t.textContent = 'Tap again';
        t.classList.add('warn');
      }
    }
  }

  /* ---------- sheets ---------- */

  openSheet(name, shopIndex) {
    this.sheet = name;
    $('sheet').hidden = false;
    $('sheet-title').textContent = TITLES[name];
    for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-pressed', String(b.dataset.sheet === name));
    this.render();
    const body = $('sheet-body');
    body.scrollTop = 0;
    if (name === 'shops' && shopIndex != null) {
      const card = $('shop-card-' + shopIndex);
      body.scrollTop = card.offsetTop - body.offsetTop;
      card.classList.add('flash');
      const p = shopPos(shopIndex);
      this.world.focus(p.x, p.z + 0.4, Math.min(this.world.view.width, 11), 0.22);
    }
  }

  closeSheet() {
    this.sheet = null;
    $('sheet').hidden = true;
    for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-pressed', 'false');
  }

  render() {
    if (!this.sheet) return;
    const body = $('sheet-body');
    const top = body.scrollTop;
    body.innerHTML = this['_' + this.sheet]();
    body.scrollTop = top;
    this._afford();
  }

  _shops() {
    const st = this.state;
    return SHOPS.map((def, i) => {
      const s = st.shops[i];
      if (!s.unlocked) {
        return `<article class="card" id="shop-card-${i}" style="--c:${def.color}"><header><h3>${def.name}</h3><span>For lease</span></header>` +
          row('Open this shop', `A ${def.item} sells for ${money(def.price)}. Comes with one counter.`, 'unlock', i, def.unlock) + '</article>';
      }
      const price = orderPrice(def, s.menu);
      const cook = cookTime(def, s.train);
      const o = (kind) => this.game.offer(kind, i);
      const rows = [
        s.counters < MAX.counters
          ? row(`Food counter ${s.counters + 1} of ${MAX.counters}`, 'One more queue for customers', 'counter', i, o('counter'))
          : row('Food counters', `All ${MAX.counters} are built`, 'counter', i, null),
        s.chefs < s.counters
          ? row(`Hire chef ${s.chefs + 1}`, 'A counter is waiting for a chef', 'chef', i, o('chef'))
          : row('Chefs', s.counters < MAX.counters ? 'Every counter has a chef. Add a counter to hire more.' : 'Every counter has a chef', 'chef', i, null, 'Full'),
        s.train < MAX.train
          ? row(`Train chefs · level ${s.train + 1}`, `Cooks in ${secs(cook)} → ${secs(cookTime(def, s.train + 1))}`, 'train', i, o('train'))
          : row('Chef training', `Cooks in ${secs(cook)}`, 'train', i, null),
        s.menu < MAX.menu
          ? row(`Better menu · level ${s.menu + 1}`, `${money(price)} → ${money(orderPrice(def, s.menu + 1))} an order`, 'menu', i, o('menu'))
          : row('Menu', `${money(price)} an order`, 'menu', i, null),
      ];
      return `<article class="card" id="shop-card-${i}" style="--c:${def.color}"><header><h3>${def.name}</h3><span>${money(price)} an order · ${secs(cook)} cook</span></header>${rows.join('')}</article>`;
    }).join('');
  }

  _advice() {
    if (!this.game.chefs()) return 'Hire a chef and customers start walking in.';
    if (this.sim.lostRate > 0) return 'Customers are walking away from full queues. Add counters, hire chefs or train them.';
    if (this.sim.idleShare > 0.5) return 'Chefs are standing around. Buy advertising to bring in more customers.';
    return 'The hall is keeping up with its customers.';
  }

  _upgrades() {
    const st = this.state;
    const o = (kind) => this.game.offer(kind);
    const tip = tipRate(st.tips);
    const rows = [
      st.ads < MAX.ads
        ? row(`Advertising · level ${st.ads + 1}`, `A customer every ${secs(spawnInterval(st.ads))} → ${secs(spawnInterval(st.ads + 1))}`, 'ads', '', o('ads'))
        : row('Advertising', `A customer every ${secs(spawnInterval(st.ads))}`, 'ads', '', null),
      st.tables < MAX.tables
        ? row(`Dining table ${st.tables + 1} of ${MAX.tables}`, `Two seats. Diners eat, then tip ${pct(tip)}.`, 'table', '', o('table'))
        : row('Dining tables', `All ${MAX.tables} are out`, 'table', '', null),
      st.tips < MAX.tips
        ? row(`Tip jar · level ${st.tips + 1}`, `Tips ${pct(tip)} → ${pct(tipRate(st.tips + 1))} of the order` + (st.tables ? '' : '. Needs a table.'), 'tips', '', o('tips'))
        : row('Tip jar', `Tips ${pct(tip)} of the order`, 'tips', '', null),
    ];
    return `<div class="card">${rows.join('')}</div><p class="note">${this._advice()}</p><dl class="stats">` +
      `<div><dt>Served</dt><dd>${st.served.toLocaleString('en-US')}</dd></div>` +
      `<div><dt>Walked away</dt><dd>${st.lost.toLocaleString('en-US')}</dd></div>` +
      `<div><dt>Earned so far</dt><dd>${money(st.earned)}</dd></div>` +
      `<div><dt>A minute</dt><dd>${money(st.rate * 60)}</dd></div></dl>`;
  }

  _models() {
    let html = '<p class="note">Every model in the game is a slot. Make one in Tripo, export it as GLB, then load it here. It replaces the built-in stand-in right away and stays on this device.</p>' +
      '<p class="note">For a phone, turn on Smart Low Poly in Tripo and keep each model under about 10,000 faces.</p>';
    let group = '';
    for (const slot of MODEL_SLOTS) {
      if (slot.group !== group) {
        group = slot.group;
        html += `<h3 class="group-title">${group}</h3>`;
      }
      const info = this.models.info(slot.id);
      const status = info
        ? `${esc(info.name)} · ${info.tris.toLocaleString('en-US')} triangles${info.animated ? ' · animated' : ''}`
        : 'Built-in stand-in';
      html += `<div class="slot"><div class="row-text"><b>${slot.label}</b><span>${status}</span></div><div class="slot-btns">` +
        `<button type="button" class="ghost solid" data-load="${slot.id}">Load GLB</button>` +
        (info ? `<button type="button" class="ghost" data-turn="${slot.id}">Turn 90°</button>` : '') +
        (info && info.source === 'device' ? `<button type="button" class="ghost" data-clear="${slot.id}">Remove</button>` : '') +
        `</div><details><summary>Tripo prompt</summary><p>${esc(slot.prompt)}</p><button type="button" class="ghost" data-copy="${slot.id}">Copy prompt</button></details></div>`;
    }
    return html;
  }

  _settings() {
    return '<div class="card">' +
      `<div class="row"><div class="row-text"><b>Sound</b><span>Coins, purchases and goals</span></div><button type="button" class="buy${this.state.sound ? ' can' : ''}" data-sound="1">${this.state.sound ? 'On' : 'Off'}</button></div>` +
      '<div class="row"><div class="row-text"><b>Start over</b><span>Erases your money, shops and upgrades on this device. Loaded models stay.</span></div><button type="button" class="buy" data-reset="1">Erase</button></div>' +
      '</div><p class="note">Your progress saves on this device as you play.</p>' +
      '<p class="note">To install it as an app, the game needs its own web address. Open that address in Safari, tap Share, then Add to Home Screen. Installed, it runs full screen and works offline.</p>';
  }

  /* ---------- price tags in the hall ---------- */

  _tags() {
    const st = this.state;
    const want = [];
    SHOPS.forEach((def, i) => {
      const s = st.shops[i];
      const p = shopPos(i);
      if (!s.unlocked) {
        want.push({ key: 'unlock' + i, kind: 'unlock', i, label: 'Open ' + def.name, x: p.x, y: 2.0, z: p.z - 0.45 });
        return;
      }
      if (s.chefs < s.counters) {
        const c = counterPos(i, s.chefs);
        want.push({ key: 'chef' + i, kind: 'chef', i, label: 'Hire chef', x: c.x, y: 1.25, z: c.z + L.chefDZ });
      }
      if (s.counters < MAX.counters) {
        const c = counterPos(i, s.counters);
        want.push({ key: 'counter' + i, kind: 'counter', i, label: 'Counter', x: c.x, y: 0.35, z: c.z });
      }
    });
    if (st.tables < MAX.tables) {
      const [x, z] = L.tables[st.tables];
      want.push({ key: 'table', kind: 'table', i: '', label: 'Table', x, y: 0.35, z });
    }

    const keep = new Set(want.map((w) => w.key));
    for (const [key, tag] of this.tags) {
      if (!keep.has(key)) {
        tag.el.remove();
        this.tags.delete(key);
      }
    }
    for (const w of want) {
      let tag = this.tags.get(w.key);
      if (!tag) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'tag';
        el.innerHTML = '<span class="tag-in"><small></small><b></b></span>';
        $('tags').append(el);
        tag = { el };
        this.tags.set(w.key, tag);
      }
      const cost = this.game.offer(w.kind, w.i === '' ? undefined : w.i);
      Object.assign(tag, w);
      tag.el.dataset.kind = w.kind;
      tag.el.dataset.i = w.i;
      tag.el.dataset.cost = cost;
      tag.el.querySelector('small').textContent = w.label;
      tag.el.querySelector('b').textContent = money(cost);
    }
  }

  _afford() {
    const cash = this.state.money;
    for (const el of document.querySelectorAll('[data-cost]')) el.classList.toggle('can', cash >= +el.dataset.cost);
  }

  _goal() {
    const g = this.game.goal();
    const el = $('goal');
    if (!g) {
      el.className = 'goal all';
      $('goal-text').textContent = 'Every goal is done. The hall is yours.';
      return;
    }
    el.className = 'goal' + (g.done ? ' done' : '');
    $('goal-text').textContent = g.done ? 'Done. Tap to collect.' : g.text + (g.target > 1 ? ` (${g.value.toLocaleString('en-US')}/${g.target.toLocaleString('en-US')})` : '');
    $('goal-fill').style.width = pct(g.value / g.target);
    $('goal-reward').textContent = '+' + money(g.reward);
  }

  _slowTick() {
    const st = this.state;
    this._afford();
    this._goal();
    $('rate').textContent = this.game.chefs() ? `+${money(st.rate * 60)} a minute` : 'Hire a chef to open';
    const rush = $('rush');
    const sub = $('rush-sub');
    if (st.rushLeft > 0) {
      rush.className = 'rush on';
      sub.textContent = Math.ceil(st.rushLeft) + 's';
    } else if (st.rushCool > 0) {
      rush.className = 'rush cooling';
      const s = Math.ceil(st.rushCool);
      sub.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    } else {
      rush.className = 'rush';
      sub.textContent = 'Ready';
    }
  }

  refresh() {
    this._tags();
    this._slowTick();
    this.render();
  }

  /* ---------- feedback ---------- */

  pop(amount, point, kind) {
    if (this.popCount >= 16) return;
    this.world.project(point.x, point.y, point.z, P);
    if (!P.visible) return;
    const el = document.createElement('span');
    el.className = kind === 'tip' ? 'pop tip' : 'pop';
    el.textContent = (kind === 'tip' ? 'tip +' : '+') + money(amount);
    el.style.transform = `translate(${P.x.toFixed(0)}px, ${P.y.toFixed(0)}px) translate(-50%, -50%)`;
    $('pops').append(el);
    this.popCount++;
    setTimeout(() => {
      el.remove();
      this.popCount--;
    }, 950);
  }

  toast(text, ms = 2400) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  modal({ title, text, amount, button, onOk }) {
    $('modal-title').textContent = title;
    $('modal-text').textContent = text;
    $('modal-amount').textContent = amount;
    $('modal-ok').textContent = button;
    this.modalOk = onOk;
    $('modal').hidden = false;
  }

  /* ---------- every frame ---------- */

  update(dt) {
    const target = this.state.money;
    this.shown += (target - this.shown) * Math.min(1, dt * 12);
    if (Math.abs(target - this.shown) < 0.5) this.shown = target;
    const text = money(this.shown);
    if (text !== this.moneyText) {
      this.moneyText = text;
      $('money').textContent = text;
    }

    for (const tag of this.tags.values()) {
      this.world.project(tag.x, tag.y, tag.z, P);
      tag.el.style.display = P.visible ? '' : 'none';
      if (P.visible) tag.el.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px) translate(-50%, -100%)`;
    }

    this.slow += dt;
    if (this.slow >= 0.25) {
      this.slow = 0;
      this._slowTick();
    }
  }
}
