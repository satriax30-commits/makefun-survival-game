// Emberholm — tuning constants. One file, one job: every number the game
// balances on lives here, so a balance pass touches nothing else.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2600, height: 1800 };
export const STEP = 1 / 60;

export const DAY_LENGTH = 150; // seconds per full day+night
export const DAY_FRACTION = 0.58; // share of the cycle that is daylight
export const WIN_DAY = 4; // dawn of day 4, pyre lit, is the rescue

export const PLAYER = {
  radius: 16,
  speed: 185,
  maxHealth: 100,
  maxHunger: 100,
  hungerPerSecond: 100 / 165,
  starvePerSecond: 4,
  gatherRange: 74,
  swingRange: 86,
  swingArc: 1.9,
  swingCooldown: 0.42,
};

export const WOLF = {
  radius: 15,
  speed: 148,
  nightSpeed: 168,
  biteDamage: 12,
  biteCooldown: 1.1,
  hp: 3,
  spawnPerNight: 3,
  keepAwayFromFire: 240,
  keepAwayFromTorch: 110,
  keepAwayFromPyre: 300,
};

export const RESOURCE = {
  tree: { hits: 3, yield: { wood: 3 }, regrow: false },
  rock: { hits: 3, yield: { stone: 2 }, regrow: false },
  bush: { hits: 1, yield: { berry: 2 }, regrow: true },
  mushroom: { hits: 1, yield: { mushroom: 1 }, regrow: true },
  fiber: { hits: 1, yield: { fiber: 2 }, regrow: true },
};

// Craft recipes. `near` means the craft only works beside a campfire.
export const RECIPES = {
  campfire: { label: 'Campfire', cost: { wood: 6, stone: 4 }, key: '1' },
  torch: { label: 'Torch', cost: { wood: 2, fiber: 2 }, key: '2' },
  leanto: { label: 'Lean-to', cost: { wood: 8, fiber: 4 }, key: '3' },
  axe: { label: 'Stone axe', cost: { stone: 4, wood: 2 }, key: '4' },
  meal: { label: 'Cooked meal', cost: { berry: 1, mushroom: 1 }, key: '5', near: 'fire' },
  pyre: { label: 'Signal pyre', cost: { wood: 12, stone: 6 }, key: '6' },
};
export const RECIPE_ORDER = ['campfire', 'torch', 'leanto', 'axe', 'meal', 'pyre'];

export const FOOD = { berry: 12, mushroom: 9, meal: 45 };
export const HEAL_AT_LEANTO_PER_SECOND = 6;
export const PYRE_LIGHT_SECONDS = 6; // standing by the pyre to light it

export const COLORS = {
  grassDay: '#5d7d43',
  grassNight: '#2c3a2e',
  pine: '#2f5d33',
  pineDark: '#24492a',
  trunk: '#6b4a2f',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#c94f6d',
  mushroomCap: '#d8d3c8',
  mushroomSpot: '#c94f6d',
  fiber: '#c9b458',
  fireCore: '#ffd166',
  fireMid: '#ef8354',
  fireEdge: '#bc4b1f',
  wolf: '#3a3a44',
  wolfEye: '#ffb347',
  playerCloak: '#7a4a2b',
  playerHood: '#5d3620',
  skin: '#e8b98a',
  hudPanel: 'rgba(12, 16, 12, 0.72)',
  hudText: '#f2e8d5',
  hudDim: '#b8ab8d',
  accent: '#ffd166',
  danger: '#e4572e',
  good: '#8fce6e',
};
