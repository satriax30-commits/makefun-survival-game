// Emberholm — the game itself. The loop, the screens, and the wiring:
// input into the world step, the world's event bits into sound, the world
// into the renderer. In shot mode (?shot=title|day|night|dawn) it stages
// one deterministic scene and draws exactly one frame, for screenshots.
import { STEP, VIEW } from './config.js';
import { attachInput, createInput, takeActions } from './input.js';
import { playCue, unlockAudio } from './audio.js';
import { render, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import {
  EVENT_CRAFT, EVENT_DAWN, EVENT_HIT, EVENT_HURT, EVENT_NIGHT, EVENT_PICKUP,
  EVENT_WOLF_DOWN, createWorld, stepWorld,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot');
const world = createWorld(seed);
const input = attachInput(createInput(), canvas);
let screen = SCREEN_TITLE;
let menuOpen = false;
let paused = false;

/** Turn the world's event bits for one step into sounds. */
function soundFor(events) {
  if (events & EVENT_PICKUP) playCue('pickup');
  else if (events & EVENT_HIT) playCue('chop');
  if (events & EVENT_CRAFT) playCue('craft');
  if (events & EVENT_HURT) playCue('hurt');
  if (events & EVENT_WOLF_DOWN) playCue('wolfdown');
  if (events & EVENT_NIGHT) playCue('night');
  if (events & EVENT_DAWN) playCue('dawn');
}

function startGame() {
  const fresh = createWorld(seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
  world.state = 'play';
  screen = SCREEN_PLAY;
  menuOpen = false;
  paused = false;
}

function frame() {
  const actions = takeActions(input);
  if (actions.confirm && screen !== SCREEN_PLAY) startGame();
  if (actions.pause && screen === SCREEN_PLAY) paused = !paused;
  if (actions.menu && screen === SCREEN_PLAY) menuOpen = !menuOpen;
  if (screen === SCREEN_PLAY && !paused) {
    unlockAudio();
    const events = stepWorld(world, {
      mx: actions.mx, my: actions.my,
      swing: actions.swing, eat: actions.eat, craft: actions.craft,
    });
    soundFor(events);
    if (world.state === 'over') { screen = SCREEN_OVER; playCue('over'); }
    if (world.state === 'win') { screen = SCREEN_WIN; playCue('win'); }
    // Clicking a craft row in the open menu crafts it.
    if (menuOpen && actions.click) {
      const row = craftRowAt(actions.click.x, actions.click.y);
      if (row) stepWorld(world, { mx: 0, my: 0, swing: false, eat: false, craft: row });
    }
  }
  render(ctx, world, screen, menuOpen && screen === SCREEN_PLAY);
  requestAnimationFrame(frame);
}

/** Which craft row, if any, a click at canvas coordinates lands on. */
function craftRowAt(x, y) {
  const w = 460;
  const h = 44 + 6 * 44;
  const rx = (VIEW.width - w) / 2;
  const ry = (VIEW.height - h) / 2;
  if (x < rx || x > rx + w || y < ry + 48) return null;
  const row = Math.floor((y - (ry + 48)) / 44);
  return ['campfire', 'torch', 'leanto', 'axe', 'meal', 'pyre'][row] || null;
}

// Shot mode: one staged frame, then stop. No loop, no clock, no sound.
if (shotName) {
  world.state = 'play';
  const staged = stageShot(shotName, world);
  render(ctx, world, staged.screen, false);
  document.title = `Emberholm — shot ${shotName}`;
  // Expose the staged state so a screenshot driver can check it.
  window.__emberholmShot = {
    shot: shotName, screen: staged.screen, state: world.state,
    day: world.day, wolves: world.wolves.length, fires: world.fires.length,
    health: Math.round(world.player.health), hunger: Math.round(world.player.hunger),
    inventory: { ...world.inventory },
  };
} else {
  document.title = 'Emberholm — Three Nights in the Ashwood';
  render(ctx, world, SCREEN_TITLE, false);
  requestAnimationFrame(frame);
}
