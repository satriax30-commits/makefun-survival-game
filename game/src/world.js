// Emberholm — the world and its rules. World gen, the day-night clock,
// gathering, crafting, wolves, hunger and health, and the win/lose checks.
// Every step is a pure function of the state and the player's input, at a
// fixed 1/60 s step, so a recorded session replays byte for byte.
import {
  DAY_FRACTION, DAY_LENGTH, FOOD, HEAL_AT_LEANTO_PER_SECOND, PLAYER,
  PYRE_LIGHT_SECONDS, RECIPES, RESOURCE, STEP, WIN_DAY, WOLF, WORLD,
} from './config.js';
import { intBetween, stream } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_WIN = 2;
export const EVENT_PICKUP = 4;
export const EVENT_CRAFT = 8;
export const EVENT_HIT = 16;
export const EVENT_HURT = 32;
export const EVENT_NIGHT = 64;
export const EVENT_DAWN = 128;
export const EVENT_WOLF_DOWN = 256;

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_MUSHROOM = 'mushroom';
export const KIND_FIBER = 'fiber';

/** A fresh world for a seed: the clearing, its resources, and a day-one Wren. */
export function createWorld(seed) {
  const world = {
    seed,
    time: 0, // seconds since dawn of day 1
    day: 1,
    state: 'title',
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2,
      vx: 0, vy: 0, face: 1, moving: false,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      swing: 0, swingCooldown: 0, hurtFlash: 0, torch: false, axe: false,
    },
    inventory: { wood: 0, stone: 0, fiber: 0, berry: 0, mushroom: 0, meal: 0 },
    resources: [],
    fires: [], // campfires {x, y, lit}
    shelters: [], // lean-tos {x, y}
    pyre: null, // {x, y, lit, lightProgress}
    wolves: [],
    floaters: [], // floating pickup text {x, y, text, life, color}
    messages: [], // {text, life}
    stats: { gathered: 0, crafted: 0, wolvesDown: 0, meals: 0, nights: 0 },
    endCause: '',
    endStats: null,
    nightSpawned: 0,
    wasNight: false,
    pyreLitAt: -1,
  };
  scatter(world, seed);
  return world;
}

function scatter(world, seed) {
  const rng = stream(seed, 7);
  const placed = [];
  const clearOf = (x, y, r) => placed.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > (p.r + r) ** 2);
  const put = (kind, count, radius) => {
    let made = 0;
    let guard = 0;
    while (made < count && guard < count * 40) {
      guard += 1;
      const x = 120 + rng() * (WORLD.width - 240);
      const y = 120 + rng() * (WORLD.height - 240);
      if (Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) < 190) continue;
      if (!clearOf(x, y, radius)) continue;
      placed.push({ x, y, r: radius });
      const node = {
        kind, x, y, radius,
        hitsLeft: RESOURCE[kind].hits,
        maxHits: RESOURCE[kind].hits,
        wobble: rng() * Math.PI * 2,
        regrow: RESOURCE[kind].regrow,
        goneUntil: 0,
      };
      if (kind === KIND_TREE) node.height = 74 + rng() * 36;
      if (kind === KIND_ROCK) node.height = 26 + rng() * 14;
      world.resources.push(node);
      made += 1;
    }
  };
  put(KIND_TREE, 46, 34);
  put(KIND_ROCK, 20, 30);
  put(KIND_BUSH, 26, 28);
  put(KIND_MUSHROOM, 22, 22);
  put(KIND_FIBER, 26, 22);
  // A few decorative pines far from the spawn, purely for the look.
  world.decor = [];
  for (let i = 0; i < 60; i += 1) {
    const x = 60 + rng() * (WORLD.width - 120);
    const y = 60 + rng() * (WORLD.height - 120);
    if (Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) < 220) continue;
    world.decor.push({ x, y, height: 60 + rng() * 44, shade: rng() });
  }
}

/** Reset a world to a fresh dawn of day 1, same seed. */
export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

export function isNight(world) {
  return (world.time % DAY_LENGTH) / DAY_LENGTH >= DAY_FRACTION;
}

export function daylight(world) {
  // 1 at noon, 0 in the deep night; smooth at the edges.
  const t = (world.time % DAY_LENGTH) / DAY_LENGTH;
  if (t < DAY_FRACTION) {
    const u = t / DAY_FRACTION; // 0 dawn -> 1 dusk
    return 0.55 + 0.45 * Math.sin(u * Math.PI);
  }
  const u = (t - DAY_FRACTION) / (1 - DAY_FRACTION); // 0 dusk -> 1 dawn
  return 0.12 + 0.18 * Math.sin(u * Math.PI);
}

export function clockLabel(world) {
  const t = (world.time % DAY_LENGTH) / DAY_LENGTH;
  if (t < 0.06) return 'Dawn';
  if (t < DAY_FRACTION - 0.12) return 'Day';
  if (t < DAY_FRACTION) return 'Dusk';
  if (t < DAY_FRACTION + 0.12) return 'Nightfall';
  if (t > 0.94) return 'Pre-dawn';
  return 'Night';
}

export function objective(world) {
  if (!world.pyre) {
    if (world.fires.length > 0) return 'Campfire burning — gather for the signal pyre: 12 wood + 6 stone';
    return 'Gather wood + stone — build a campfire before dark';
  }
  if (!world.pyre.lit) return 'Signal pyre built — light it and hold till dawn';
  return 'The pyre burns — survive till dawn of day 4';
}

function say(world, text) {
  world.messages.push({ text, life: 5 });
  if (world.messages.length > 3) world.messages.shift();
}

function float(world, x, y, text, color) {
  world.floaters.push({ x, y, text, life: 1.1, color: color || '#ffd166' });
}

function nearFire(world, x, y, range) {
  return world.fires.some((f) => Math.hypot(f.x - x, f.y - y) < range);
}

function nearPyre(world, x, y, range) {
  return world.pyre && Math.hypot(world.pyre.x - x, world.pyre.y - y) < range;
}

/** Can the player afford this recipe right now (and its fire condition)? */
export function canCraft(world, id) {
  const recipe = RECIPES[id];
  if (!recipe) return false;
  if (id === 'axe' && world.player.axe) return false;
  if (id === 'torch' && world.player.torch) return false;
  if (id === 'pyre' && world.pyre) return false;
  if (recipe.near === 'fire' && !nearFire(world, world.player.x, world.player.y, 130)) return false;
  return Object.entries(recipe.cost).every(([item, n]) => (world.inventory[item] || 0) >= n);
}

function pay(world, cost) {
  for (const [item, n] of Object.entries(cost)) world.inventory[item] -= n;
}

/** Craft a recipe. Returns true when something was built. */
export function craft(world, id) {
  if (!canCraft(world, id)) return false;
  const recipe = RECIPES[id];
  const p = world.player;
  pay(world, recipe.cost);
  world.stats.crafted += 1;
  if (id === 'campfire') {
    world.fires.push({ x: p.x + 44 * p.face, y: p.y + 30, lit: true });
    say(world, 'Campfire lit — its light keeps the wolves back');
  } else if (id === 'torch') {
    p.torch = true;
    say(world, 'Torch lit — a small circle of safety follows you');
  } else if (id === 'leanto') {
    world.shelters.push({ x: p.x + 60 * p.face, y: p.y + 44 });
    say(world, 'Lean-to raised — rest beside it to mend your hurts');
  } else if (id === 'axe') {
    p.axe = true;
    say(world, 'Stone axe hafted — you gather twice as fast');
  } else if (id === 'meal') {
    world.inventory.meal += 1;
    world.stats.meals += 1;
    say(world, 'Cooked a hearty meal over the fire');
  } else if (id === 'pyre') {
    world.pyre = { x: p.x + 70 * p.face, y: p.y + 52, lit: false, lightProgress: 0 };
    say(world, 'Signal pyre stacked — light it and hold till dawn');
  }
  float(world, p.x, p.y - 30, recipe.label, '#8fce6e');
  return true;
}

/** Eat the best food on hand. Returns true when something was eaten. */
export function eat(world) {
  const p = world.player;
  if (world.inventory.meal > 0) {
    world.inventory.meal -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.meal);
    float(world, p.x, p.y - 30, `+${FOOD.meal} hunger`, '#8fce6e');
    return true;
  }
  if (world.inventory.berry > 0) {
    world.inventory.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berry);
    float(world, p.x, p.y - 30, `+${FOOD.berry} hunger`, '#8fce6e');
    return true;
  }
  if (world.inventory.mushroom > 0) {
    world.inventory.mushroom -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.mushroom);
    float(world, p.x, p.y - 30, `+${FOOD.mushroom} hunger`, '#8fce6e');
    return true;
  }
  return false;
}

function nearestResource(world, kind) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const node of world.resources) {
    if (node.kind !== kind) continue;
    if (node.hitsLeft <= 0) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best ? { node: best, dist: bestD } : null;
}

function nearestWolf(world) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const wolf of world.wolves) {
    if (wolf.hp <= 0) continue;
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d < bestD) { bestD = d; best = wolf; }
  }
  return best ? { wolf: best, dist: bestD } : null;
}

/** The player's swing: chops the nearest resource or strikes the nearest wolf. */
function swing(world) {
  const p = world.player;
  if (p.swingCooldown > 0) return EVENT_NONE;
  p.swingCooldown = PLAYER.swingCooldown;
  p.swing = 0.22;
  let events = EVENT_NONE;
  const wolfHit = nearestWolf(world);
  if (wolfHit && wolfHit.dist < PLAYER.swingRange + WOLF.radius) {
    const damage = p.axe ? 2 : 1;
    wolfHit.wolf.hp -= damage;
    wolfHit.wolf.flash = 0.18;
    wolfHit.wolf.x += ((wolfHit.wolf.x - p.x) / (wolfHit.dist || 1)) * 26;
    wolfHit.wolf.y += ((wolfHit.wolf.y - p.y) / (wolfHit.dist || 1)) * 26;
    float(world, wolfHit.wolf.x, wolfHit.wolf.y - 24, 'hit!', '#ffd166');
    events |= EVENT_HIT;
    if (wolfHit.wolf.hp <= 0) {
      world.stats.wolvesDown += 1;
      world.inventory.fiber += 2;
      float(world, wolfHit.wolf.x, wolfHit.wolf.y - 40, '+2 fiber', '#c9b458');
      say(world, 'Wolf driven off — its pelt makes good fiber');
      events |= EVENT_WOLF_DOWN;
    }
    return events;
  }
  let target = null;
  let targetD = Infinity;
  for (const node of world.resources) {
    if (node.hitsLeft <= 0) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < PLAYER.gatherRange + node.radius && d < targetD) { targetD = d; target = node; }
  }
  if (!target) return events;
  const chop = p.axe ? 2 : 1;
  target.hitsLeft -= chop;
  target.wobble += 0.35;
  events |= EVENT_HIT;
  if (target.hitsLeft <= 0) {
    const gains = RESOURCE[target.kind].yield;
    for (const [item, n] of Object.entries(gains)) {
      world.inventory[item] += n;
      world.stats.gathered += n;
      float(world, target.x, target.y - 30, `+${n} ${item}`, '#ffd166');
    }
    if (target.regrow) target.goneUntil = world.time + DAY_LENGTH;
    events |= EVENT_PICKUP;
  }
  return events;
}

/** Spawn the night's wolves at the world's edge, away from firelight. */
function spawnWolves(world, count) {
  const rng = stream(world.seed, 100 + world.day * 13);
  const p = world.player;
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const dist = 620 + rng() * 260;
    const x = Math.min(WORLD.width - 60, Math.max(60, p.x + Math.cos(angle) * dist));
    const y = Math.min(WORLD.height - 60, Math.max(60, p.y + Math.sin(angle) * dist));
    world.wolves.push({
      x, y, hp: WOLF.hp, bite: 0, flash: 0, phase: rng() * Math.PI * 2,
      stalk: 0.4 + rng() * 0.5,
    });
  }
}

function finish(world, won, cause) {
  world.state = won ? 'win' : 'over';
  world.endCause = cause;
  world.endStats = {
    day: world.day,
    gathered: world.stats.gathered,
    crafted: world.stats.crafted,
    wolvesDown: world.stats.wolvesDown,
    meals: world.stats.meals,
    nights: world.stats.nights,
  };
}

/** One fixed step of the live game. `input` is {mx, my, swing, eat, craft}. */
export function stepWorld(world, input) {
  if (world.state !== 'play') return EVENT_NONE;
  let events = EVENT_NONE;
  const p = world.player;
  const night = isNight(world);

  // Day / night edges: spawn wolves at nightfall, count the dawn.
  if (night && !world.wasNight) {
    world.nightSpawned = WOLF.spawnPerNight + Math.min(2, world.day - 1);
    spawnWolves(world, world.nightSpawned);
    say(world, 'Night falls — ember-wolves are out hunting');
    events |= EVENT_NIGHT;
  }
  if (!night && world.wasNight) {
    world.stats.nights += 1;
    world.wolves = world.wolves.filter((w) => w.hp > 0 && Math.hypot(w.x - p.x, w.y - p.y) > 700);
    say(world, `Dawn of day ${world.day} — you lived through the night`);
    events |= EVENT_DAWN;
    for (const node of world.resources) {
      if (node.regrow && node.hitsLeft <= 0 && world.time >= node.goneUntil) {
        node.hitsLeft = node.maxHits;
      }
    }
  }
  world.wasNight = night;

  // Clock.
  world.time += STEP;
  const newDay = Math.floor(world.time / DAY_LENGTH) + 1;
  if (newDay !== world.day) world.day = newDay;

  // Movement.
  const len = Math.hypot(input.mx, input.my);
  p.moving = len > 0.05;
  if (p.moving) {
    const nx = p.x + (input.mx / (len || 1)) * PLAYER.speed * STEP;
    const ny = p.y + (input.my / (len || 1)) * PLAYER.speed * STEP;
    p.x = Math.min(WORLD.width - 40, Math.max(40, nx));
    p.y = Math.min(WORLD.height - 40, Math.max(40, ny));
    p.face = input.mx >= 0 ? 1 : -1;
  }
  if (p.swing > 0) p.swing -= STEP;
  if (p.swingCooldown > 0) p.swingCooldown -= STEP;
  if (p.hurtFlash > 0) p.hurtFlash -= STEP;
  if (input.swing) events |= swing(world);
  if (input.eat) {
    if (eat(world)) events |= EVENT_PICKUP;
  }
  if (input.craft) {
    if (craft(world, input.craft)) events |= EVENT_CRAFT;
  }

  // Hunger and health.
  p.hunger -= PLAYER.hungerPerSecond * STEP;
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.health -= PLAYER.starvePerSecond * STEP;
  }
  const nearShelter = world.shelters.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 130);
  if (nearShelter && p.health < PLAYER.maxHealth) {
    p.health = Math.min(PLAYER.maxHealth, p.health + HEAL_AT_LEANTO_PER_SECOND * STEP);
  }

  // Lighting the pyre: stand beside it and hold still a few seconds.
  if (world.pyre && !world.pyre.lit) {
    if (nearPyre(world, p.x, p.y, 110)) {
      world.pyre.lightProgress += STEP;
      if (world.pyre.lightProgress >= PYRE_LIGHT_SECONDS) {
        world.pyre.lit = true;
        world.pyreLitAt = world.time;
        say(world, 'The pyre catches — a column of smoke climbs for the rescue boats');
        events |= EVENT_CRAFT;
      }
    } else {
      world.pyre.lightProgress = Math.max(0, world.pyre.lightProgress - STEP * 2);
    }
  }

  // Wolves: stalk, circle the firelight, bite when close.
  const fireKeep = p.torch ? WOLF.keepAwayFromTorch : 0;
  for (const wolf of world.wolves) {
    if (wolf.hp <= 0) continue;
    if (wolf.flash > 0) wolf.flash -= STEP;
    if (wolf.bite > 0) wolf.bite -= STEP;
    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const d = Math.hypot(dx, dy) || 1;
    let keepAway = 0;
    for (const f of world.fires) {
      const fd = Math.hypot(f.x - wolf.x, f.y - wolf.y);
      if (fd < WOLF.keepAwayFromFire) keepAway = Math.max(keepAway, WOLF.keepAwayFromFire - fd);
    }
    if (world.pyre && world.pyre.lit) {
      const pd = Math.hypot(world.pyre.x - wolf.x, world.pyre.y - wolf.y);
      if (pd < WOLF.keepAwayFromPyre) keepAway = Math.max(keepAway, WOLF.keepAwayFromPyre - pd);
    }
    const speed = (night ? WOLF.nightSpeed : WOLF.speed) * (keepAway > 0 ? 0.55 : 1);
    let mx = dx / d;
    let my = dy / d;
    if (keepAway > 0) {
      // Circle the firelight instead of charging through it.
      const tx = -my;
      const ty = mx;
      const side = wolf.phase > Math.PI ? 1 : -1;
      mx = tx * side * 0.8 + mx * 0.2;
      my = ty * side * 0.8 + my * 0.2;
    }
    if (fireKeep > 0 && d < fireKeep) {
      mx = -dx / d;
      my = -dy / d;
    }
    wolf.x = Math.min(WORLD.width - 40, Math.max(40, wolf.x + mx * speed * STEP));
    wolf.y = Math.min(WORLD.height - 40, Math.max(40, wolf.y + my * speed * STEP));
    if (d < PLAYER.radius + WOLF.radius + 6) {
      if (wolf.bite <= 0) {
        wolf.bite = WOLF.biteCooldown;
        p.health -= WOLF.biteDamage;
        p.hurtFlash = 0.35;
        float(world, p.x, p.y - 34, `-${WOLF.biteDamage}`, '#e4572e');
        events |= EVENT_HURT;
        if (p.health <= 0) {
          p.health = 0;
          finish(world, false, 'The ember-wolves caught Wren in the dark');
          return events | EVENT_OVER;
        }
      }
    }
  }
  world.wolves = world.wolves.filter((w) => w.hp > 0);

  // Win: pyre lit and dawn of the rescue day arrives.
  if (world.pyre && world.pyre.lit && world.day >= WIN_DAY && !night) {
    finish(world, true, 'Rescued at dawn — the boats saw the smoke');
    return events | EVENT_WIN;
  }

  // Floaters and messages fade.
  for (const f of world.floaters) { f.y -= 26 * STEP; f.life -= STEP; }
  world.floaters = world.floaters.filter((f) => f.life > 0);
  for (const m of world.messages) m.life -= STEP;
  world.messages = world.messages.filter((m) => m.life > 0);
  return events;
}

/** A plain snapshot of the world for a save or a test. */
export function describe(world) {
  return {
    day: world.day,
    state: world.state,
    time: Math.round(world.time * 100) / 100,
    health: Math.round(world.player.health),
    hunger: Math.round(world.player.hunger),
    inventory: { ...world.inventory },
    wolves: world.wolves.length,
    fires: world.fires.length,
    pyre: world.pyre ? { lit: world.pyre.lit } : null,
  };
}

export { nearestResource, nearestWolf };
