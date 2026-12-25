// Balance, layout, goals and model slots. Everything you would tune lives here.

export const SHOPS = [
  { id: 'burger',  name: 'Burger Bar',    item: 'burger', price: 4,   cook: 2.6, unlock: 0,      color: '#e5362b' },
  { id: 'taco',    name: 'Taco Stand',    item: 'taco',   price: 10,  cook: 3.0, unlock: 300,    color: '#f18f1c' },
  { id: 'pizza',   name: 'Pizza Oven',    item: 'pizza',  price: 26,  cook: 3.4, unlock: 1500,   color: '#2f9e58' },
  { id: 'ramen',   name: 'Ramen House',   item: 'bowl',   price: 64,  cook: 3.9, unlock: 9000,   color: '#2f6fd0' },
  { id: 'sushi',   name: 'Sushi Counter', item: 'set',    price: 160, cook: 4.5, unlock: 45000,  color: '#8a4fd3' },
  { id: 'dessert', name: 'Sundae Parlor', item: 'sundae', price: 400, cook: 5.0, unlock: 220000, color: '#e2569c' },
];

export const MAX = { counters: 3, train: 10, menu: 25, ads: 25, tables: 8, tips: 7 };

// Costs. n = index of the thing being bought (0-based), L = current level.
export const counterCost = (s, n) => Math.round(s.price * [0, 25, 70][n]);
export const chefCost = (s, n) => Math.round(s.price * [6, 20, 55][n]);
export const trainCost = (s, L) => Math.round(s.price * 15 * Math.pow(1.6, L));
export const menuCost = (s, L) => Math.round(s.price * 12 * Math.pow(1.45, L));
export const adsCost = (L) => Math.round(120 * Math.pow(1.55, L));
export const tableCost = (n) => Math.round(150 * Math.pow(1.9, n));
export const tipsCost = (L) => Math.round(400 * Math.pow(2.2, L));

// Effects.
export const orderPrice = (s, menuL) => Math.max(1, Math.round(s.price * (1 + 0.25 * menuL)));
export const cookTime = (s, trainL) => s.cook / (1 + 0.2 * trainL);
export const spawnInterval = (adsL) => 3.6 / (1 + 0.22 * adsL);
export const tipRate = (L) => 0.3 + 0.1 * L;

export const RUSH = { length: 30, cooldown: 150, arrivals: 2, cooking: 1.5 };
export const AWAY = { minSeconds: 45, capSeconds: 2 * 3600, share: 0.5 };
export const EAT_SECONDS = 4.5;
export const MAX_CUSTOMERS = 70;

// World layout, in metres. +x is right, +z is toward the camera (south). Shops face south.
export const L = {
  shopX: [-4, 4],
  rowZ: [4, -3, -10],
  counterDX: [-1.7, 0, 1.7],
  chefDZ: -0.95,
  serveDZ: 0.95,
  queueStep: 0.85,
  queueLen: 3,
  walkDZ: 3.9,
  aisleUp: 0.45,
  aisleDown: -0.45,
  laneZ: 11.4,
  tables: [[-2.9, 10.1], [2.9, 10.1], [-2.9, 12.7], [2.9, 12.7], [-5.3, 10.1], [5.3, 10.1], [-5.3, 12.7], [5.3, 12.7]],
  seatDX: 0.85,
  doorZ: 14.7,
  spawnZ: 18.2,
  hall: { minX: -7.6, maxX: 7.6, minZ: -12.8, maxZ: 15 },
};

export const shopPos = (i) => ({ x: L.shopX[i % 2], z: L.rowZ[Math.floor(i / 2)] });
export const counterPos = (i, k) => {
  const p = shopPos(i);
  return { x: p.x + L.counterDX[k], z: p.z };
};

export const GOALS = [
  { text: 'Hire a chef for the Burger Bar', reward: 30, value: (s) => s.shops[0].chefs, target: 1 },
  { text: 'Serve 5 customers', reward: 40, value: (s) => s.served, target: 5 },
  { text: 'Upgrade the Burger Bar menu', reward: 60, value: (s) => s.shops[0].menu, target: 1 },
  { text: 'Buy advertising', reward: 100, value: (s) => s.ads, target: 1 },
  { text: 'Add a second burger counter', reward: 80, value: (s) => s.shops[0].counters, target: 2 },
  { text: 'Hire a second burger chef', reward: 120, value: (s) => s.shops[0].chefs, target: 2 },
  { text: 'Open the Taco Stand', reward: 200, value: (s) => (s.shops[1].unlocked ? 1 : 0), target: 1 },
  { text: 'Put out a dining table', reward: 150, value: (s) => s.tables, target: 1 },
  { text: 'Train your burger chefs', reward: 200, value: (s) => s.shops[0].train, target: 1 },
  { text: 'Serve 100 customers', reward: 500, value: (s) => s.served, target: 100 },
  { text: 'Open the Pizza Oven', reward: 1500, value: (s) => (s.shops[2].unlocked ? 1 : 0), target: 1 },
  { text: 'Staff 6 counters', reward: 3000, value: (s) => s.shops.reduce((a, b) => a + b.chefs, 0), target: 6 },
  { text: 'Open the Ramen House', reward: 8000, value: (s) => (s.shops[3].unlocked ? 1 : 0), target: 1 },
  { text: 'Serve 1,000 customers', reward: 20000, value: (s) => s.served, target: 1000 },
  { text: 'Open the Sushi Counter', reward: 40000, value: (s) => (s.shops[4].unlocked ? 1 : 0), target: 1 },
  { text: 'Open the Sundae Parlor', reward: 200000, value: (s) => (s.shops[5].unlocked ? 1 : 0), target: 1 },
  { text: 'Staff all 18 counters', reward: 1000000, value: (s) => s.shops.reduce((a, b) => a + b.chefs, 0), target: 18 },
];

// Every model in the game is a slot. A slot shows a built-in stand-in until a GLB is loaded into it.
// fit = the box (width, height, depth in metres) a loaded model is scaled to fit inside.
const STYLE = 'Stylized low-poly mobile game asset, chunky toy proportions, bright flat colors, smooth simple shapes, single object, no base, no background.';
const BODY = 'full body, standing in A-pose, big round head, short body';

export const MODEL_SLOTS = [
  { id: 'chef', label: 'Chef', group: 'People', fit: [Infinity, 1.5, Infinity], person: true,
    prompt: `Cute chibi cartoon chef, ${BODY}, white double-breasted chef jacket, tall white chef hat, red neckerchief, black trousers, friendly smile. ${STYLE}` },
  { id: 'customer1', label: 'Customer A', group: 'People', fit: [Infinity, 1.3, Infinity], person: true,
    prompt: `Cute chibi cartoon young woman, ${BODY}, yellow hoodie, blue jeans, white sneakers, brown hair in a bun. ${STYLE}` },
  { id: 'customer2', label: 'Customer B', group: 'People', fit: [Infinity, 1.3, Infinity], person: true,
    prompt: `Cute chibi cartoon man, ${BODY}, teal t-shirt, grey shorts, red baseball cap, sneakers. ${STYLE}` },
  { id: 'counter', label: 'Food counter', group: 'Furniture', fit: [1.62, 1.2, 0.95],
    prompt: `Retro diner food counter, straight rectangular waist-high service counter, cream body with red and white vertical stripes on the front, dark wooden top, small cash register on one end. ${STYLE}` },
  { id: 'table', label: 'Table with two stools', group: 'Furniture', fit: [2.2, 1.1, 1.2],
    prompt: `Round cafe table with two round stools on opposite sides, cream tabletop, single metal pedestal leg, red cushioned stools. ${STYLE}` },
  { id: 'plant', label: 'Potted plant', group: 'Furniture', fit: [0.9, 1.4, 0.9],
    prompt: `Potted plant in a round orange ceramic pot with big rounded green leaves. ${STYLE}` },
  { id: 'burger', label: 'Burger', group: 'Food', fit: [0.44, 0.44, 0.44],
    prompt: `Cheeseburger with sesame bun, beef patty, melted cheese, lettuce and tomato. ${STYLE}` },
  { id: 'taco', label: 'Taco', group: 'Food', fit: [0.44, 0.44, 0.44],
    prompt: `Single hard-shell taco filled with beef, lettuce, tomato and cheese. ${STYLE}` },
  { id: 'pizza', label: 'Pizza', group: 'Food', fit: [0.5, 0.44, 0.5],
    prompt: `Whole round pepperoni pizza with a thick golden crust and melted cheese. ${STYLE}` },
  { id: 'ramen', label: 'Ramen', group: 'Food', fit: [0.44, 0.44, 0.44],
    prompt: `Bowl of ramen in a dark red bowl with noodles, half a soft-boiled egg, narutomaki, green onions, and chopsticks resting on the rim. ${STYLE}` },
  { id: 'sushi', label: 'Sushi', group: 'Food', fit: [0.5, 0.44, 0.5],
    prompt: `Sushi set on a small wooden board, two salmon nigiri and one maki roll. ${STYLE}` },
  { id: 'dessert', label: 'Sundae', group: 'Food', fit: [0.44, 0.5, 0.44],
    prompt: `Ice cream sundae in a glass cup with pink, vanilla and chocolate scoops, whipped cream, a cherry on top and a wafer. ${STYLE}` },
];

export const slotById = (id) => MODEL_SLOTS.find((s) => s.id === id);
