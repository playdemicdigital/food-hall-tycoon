// The save game: one plain JSON object, kept in localStorage on this device.
import { SHOPS, MAX } from './config.js';

const KEY = 'food-hall-tycoon.save.v1';

export function freshState() {
  return {
    v: 1,
    money: 50,
    earned: 0,
    served: 0,
    lost: 0,
    shops: SHOPS.map((_, i) => ({ unlocked: i === 0, counters: i === 0 ? 1 : 0, chefs: 0, train: 0, menu: 0 })),
    ads: 0,
    tables: 0,
    tips: 0,
    goal: 0,
    rushLeft: 0,
    rushCool: 0,
    rate: 0, // income per second, smoothed
    lastSeen: Date.now(),
    sound: true,
    turns: {}, // quarter turns per model slot
  };
}

const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : d);
const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

// Accept anything that was ever saved and return a state that is safe to run.
export function sanitize(raw) {
  const s = freshState();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.shops)) return s;
  s.money = num(raw.money, 0, 1e18, s.money);
  s.earned = num(raw.earned, 0, 1e18, 0);
  s.served = int(raw.served, 0, 1e12, 0);
  s.lost = int(raw.lost, 0, 1e12, 0);
  s.shops.forEach((shop, i) => {
    const r = raw.shops[i] || {};
    shop.unlocked = i === 0 || !!r.unlocked;
    shop.counters = shop.unlocked ? int(r.counters, 1, MAX.counters, 1) : 0;
    shop.chefs = int(r.chefs, 0, shop.counters, 0);
    shop.train = int(r.train, 0, MAX.train, 0);
    shop.menu = int(r.menu, 0, MAX.menu, 0);
  });
  s.ads = int(raw.ads, 0, MAX.ads, 0);
  s.tables = int(raw.tables, 0, MAX.tables, 0);
  s.tips = int(raw.tips, 0, MAX.tips, 0);
  s.goal = int(raw.goal, 0, 999, 0);
  s.rushLeft = num(raw.rushLeft, 0, 600, 0);
  s.rushCool = num(raw.rushCool, 0, 3600, 0);
  s.rate = num(raw.rate, 0, 1e15, 0);
  s.lastSeen = num(raw.lastSeen, 0, Date.now(), Date.now());
  s.sound = raw.sound !== false;
  if (raw.turns && typeof raw.turns === 'object') {
    for (const k of Object.keys(raw.turns)) s.turns[k] = int(raw.turns[k], 0, 3, 0);
  }
  return s;
}

export function loadState() {
  try {
    const text = localStorage.getItem(KEY);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export function saveState(state) {
  state.lastSeen = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}
