// Rules for spending money: what each purchase costs right now, and what buying it does.
import { SHOPS, MAX, GOALS, counterCost, chefCost, trainCost, menuCost, adsCost, tableCost, tipsCost } from './config.js';

export function makeGame({ state, world, sim }) {
  // Price of the next purchase of this kind, or null when there is nothing left to buy.
  function offer(kind, i) {
    const def = SHOPS[i];
    const s = state.shops[i];
    switch (kind) {
      case 'unlock': return s.unlocked ? null : def.unlock;
      case 'counter': return !s.unlocked || s.counters >= MAX.counters ? null : counterCost(def, s.counters);
      case 'chef': return !s.unlocked || s.chefs >= s.counters ? null : chefCost(def, s.chefs);
      case 'train': return !s.unlocked || s.train >= MAX.train ? null : trainCost(def, s.train);
      case 'menu': return !s.unlocked || s.menu >= MAX.menu ? null : menuCost(def, s.menu);
      case 'ads': return state.ads >= MAX.ads ? null : adsCost(state.ads);
      case 'table': return state.tables >= MAX.tables ? null : tableCost(state.tables);
      case 'tips': return state.tips >= MAX.tips ? null : tipsCost(state.tips);
      default: return null;
    }
  }

  // Returns 'ok', 'poor' (not enough money) or 'max' (nothing to buy).
  function buy(kind, i) {
    const cost = offer(kind, i);
    if (cost == null) return 'max';
    if (state.money < cost) return 'poor';
    state.money -= cost;
    const s = state.shops[i];
    switch (kind) {
      case 'unlock':
        s.unlocked = true;
        s.counters = 1;
        world.buildShop(i);
        break;
      case 'counter':
        s.counters++;
        world.buildShop(i);
        break;
      case 'chef':
        s.chefs++;
        break;
      case 'train':
        s.train++;
        break;
      case 'menu':
        s.menu++;
        break;
      case 'ads':
        state.ads++;
        break;
      case 'table':
        state.tables++;
        world.buildTables();
        break;
      case 'tips':
        state.tips++;
        break;
    }
    sim.sync();
    return 'ok';
  }

  function goal() {
    const g = GOALS[state.goal];
    if (!g) return null;
    const value = Math.min(g.value(state), g.target);
    return { text: g.text, reward: g.reward, value, target: g.target, done: value >= g.target };
  }

  function claimGoal() {
    const g = goal();
    if (!g || !g.done) return 0;
    state.money += g.reward;
    state.earned += g.reward;
    state.goal++;
    return g.reward;
  }

  const chefs = () => state.shops.reduce((n, s) => n + s.chefs, 0);

  return { offer, buy, goal, claimGoal, chefs };
}
