// Emberholm — the screenshot scenes behind ?shot=title|day|night|dawn.
// Each scene plays the real rules forward from a fresh world for a fixed
// time, steered by a simple policy (walk to the nearest thing it needs,
// swing when close, craft when it can afford it, stand by the fire at
// night), so every frame is what a short game really looks like — and the
// same seed always gives the same frame.
import { DAY_LENGTH, STEP } from './config.js';
import { isNight, nearestResource, nearestWolf, resetWorld, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

/** A movement vector toward a point, or zero when already there. */
function toward(world, x, y) {
  const dx = x - world.player.x;
  const dy = y - world.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) return { mx: 0, my: 0 };
  return { mx: dx / d, my: dy / d };
}

/** Move toward the nearest resource of a kind; swing when in reach. */
function seek(world, kind, range) {
  const found = nearestResource(world, kind);
  if (!found) return { mx: 0, my: 0, swing: false, eat: false, craft: null };
  const move = toward(world, found.node.x, found.node.y);
  return { ...move, swing: found.dist < range, eat: false, craft: null };
}

function stepFor(world, seconds, policy) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (world.state !== 'play') break;
    // stepWorld itself applies swing, eat and craft from the input.
    stepWorld(world, policy(world));
  }
}

/**
 * Stage the named scene on a fresh world and return the screen to draw.
 * The world must already be in 'play' when stepping starts.
 */
export function stageShot(name, world) {
  resetWorld(world);
  world.state = 'play';
  if (name === 'day') return stageDay(world);
  if (name === 'night') return stageNight(world);
  if (name === 'dawn') return stageDawn(world);
  return stageTitle(world);
}

function stageTitle(world) {
  stepFor(world, 5, () => ({ mx: 0, my: 0, swing: false, eat: false, craft: null }));
  return { screen: SCREEN_TITLE };
}

function stageDay(world) {
  // Midday: fell a tree, pick berries, crack a rock — inventory filling up.
  stepFor(world, 30, (w) => {
    const inv = w.inventory;
    if (inv.wood < 9) return seek(w, 'tree', 74);
    if (inv.berry < 4) return seek(w, 'bush', 74);
    if (inv.stone < 4) return seek(w, 'rock', 74);
    return seek(w, 'fiber', 74);
  });
  return { screen: SCREEN_PLAY };
}

function stageNight(world) {
  // Day one: gather, raise a campfire before dusk, then hold beside it
  // while the first wolves close in. The scene ends early in the night,
  // while the pack is still circling the firelight — the threat on screen.
  stepFor(world, DAY_LENGTH * 0.58 + 11, (w) => {
    const p = w.player;
    const inv = w.inventory;
    if (isNight(w)) {
      const fire = w.fires[0];
      if (fire) {
        const move = toward(w, fire.x, fire.y - 40);
        const wolf = nearestWolf(w);
        const swing = wolf && wolf.dist < 100;
        if (p.hunger < 55) return { ...move, swing, eat: true, craft: null };
        return { ...move, swing, eat: false, craft: null };
      }
      return { mx: 0, my: 0, swing: false, eat: p.hunger < 40, craft: null };
    }
    if (inv.wood >= 6 && inv.stone >= 4 && w.fires.length === 0) {
      return { mx: 0, my: 0, swing: false, eat: false, craft: 'campfire' };
    }
    if (inv.wood < 9) return seek(w, 'tree', 74);
    if (inv.stone < 6) return seek(w, 'rock', 74);
    if (inv.berry < 4) return seek(w, 'bush', 74);
    return seek(w, 'mushroom', 74);
  });
  return { screen: world.state === 'over' ? SCREEN_OVER : SCREEN_PLAY };
}

function stageDawn(world) {
  // The full arc: three days of gathering, an axe, a campfire every dusk,
  // the signal pyre on day three, lit — then dawn of day four, rescued.
  // The policy is one state machine over inventory, clock and pyre.
  const deadline = DAY_LENGTH * 3 + 40;
  let steps = 0;
  const maxSteps = Math.round(deadline / SAMPLE);
  while (steps < maxSteps && world.state === 'play') {
    steps += 1;
    const w = world;
    const p = w.player;
    const inv = w.inventory;
    let input = { mx: 0, my: 0, swing: false, eat: false, craft: null };
    if (p.hunger < 50 && (inv.meal > 0 || inv.berry > 0 || inv.mushroom > 0)) {
      input.eat = true;
    }
    if (isNight(w)) {
      // Hold by the fire (or the burning pyre) and swing at anything close.
      const anchor = (w.pyre && w.pyre.lit) ? w.pyre : w.fires[0];
      if (anchor) {
        const move = toward(w, anchor.x, anchor.y - 46);
        const wolf = nearestWolf(w);
        input = { ...move, swing: Boolean(wolf && wolf.dist < 100), eat: input.eat, craft: null };
      }
    } else if (w.pyre && !w.pyre.lit) {
      // Stand by the pyre until it catches.
      const move = toward(w, w.pyre.x, w.pyre.y - 40);
      input = { ...move, swing: false, eat: input.eat, craft: null };
    } else if (!w.pyre && inv.wood >= 12 && inv.stone >= 6 && w.day >= 3) {
      input.craft = 'pyre';
    } else if (!p.axe && inv.stone >= 4 && inv.wood >= 2) {
      input.craft = 'axe';
    } else if (w.fires.length === 0 && inv.wood >= 6 && inv.stone >= 4) {
      input.craft = 'campfire';
    } else if (!p.torch && inv.wood >= 2 && inv.fiber >= 2 && inv.wood > 8) {
      input.craft = 'torch';
    } else if (inv.berry >= 1 && inv.mushroom >= 1 && w.fires.length > 0
      && Math.hypot(w.fires[0].x - p.x, w.fires[0].y - p.y) < 130) {
      input.craft = 'meal';
    } else if (inv.wood < (w.day >= 3 ? 14 : 10)) {
      input = { ...seek(w, 'tree', 74), eat: input.eat };
    } else if (inv.stone < (w.day >= 3 ? 8 : 6)) {
      input = { ...seek(w, 'rock', 74), eat: input.eat };
    } else if (inv.berry < 4) {
      input = { ...seek(w, 'bush', 74), eat: input.eat };
    } else if (inv.mushroom < 2) {
      input = { ...seek(w, 'mushroom', 74), eat: input.eat };
    } else if (inv.fiber < 4) {
      input = { ...seek(w, 'fiber', 74), eat: input.eat };
    } else {
      input = { ...seek(w, 'tree', 74), eat: input.eat };
    }
    // stepWorld applies swing, eat and craft from the input itself.
    stepWorld(w, input);
  }
  if (world.state === 'win') return { screen: SCREEN_WIN };
  if (world.state === 'over') return { screen: SCREEN_OVER };
  return { screen: SCREEN_PLAY };
}
