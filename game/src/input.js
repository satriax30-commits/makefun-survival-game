// Emberholm — input. Keyboard and mouse, read into one small object the
// world step consumes. No game logic lives here, only keys.
export function createInput() {
  return {
    keys: new Set(),
    mx: 0, // movement vector, -1..1
    my: 0,
    swingQueued: false,
    eatQueued: false,
    craftQueued: null, // recipe id or null
    menuQueued: false,
    confirmQueued: false,
    pauseQueued: false,
    mouse: { x: 0, y: 0, clicked: false },
  };
}

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const CRAFT_KEYS = {
  Digit1: 'campfire', Digit2: 'torch', Digit3: 'leanto',
  Digit4: 'axe', Digit5: 'meal', Digit6: 'pyre',
  Numpad1: 'campfire', Numpad2: 'torch', Numpad3: 'leanto',
  Numpad4: 'axe', Numpad5: 'meal', Numpad6: 'pyre',
};

/** Attach listeners to the window; returns the input object. */
export function attachInput(input, canvas) {
  const recompute = () => {
    let x = 0;
    let y = 0;
    for (const code of input.keys) {
      const v = MOVE_KEYS[code];
      if (v) { x += v[0]; y += v[1]; }
    }
    input.mx = Math.max(-1, Math.min(1, x));
    input.my = Math.max(-1, Math.min(1, y));
  };
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const code = event.code;
    if (MOVE_KEYS[code]) {
      input.keys.add(code);
      recompute();
      event.preventDefault();
    } else if (code === 'Space') {
      input.swingQueued = true;
      event.preventDefault();
    } else if (code === 'KeyE') {
      input.eatQueued = true;
    } else if (code === 'KeyC') {
      input.menuQueued = true;
    } else if (code === 'Enter') {
      input.confirmQueued = true;
    } else if (code === 'KeyP' || code === 'Escape') {
      input.pauseQueued = true;
    } else if (CRAFT_KEYS[code]) {
      input.craftQueued = CRAFT_KEYS[code];
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    recompute();
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    recompute();
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    input.mouse.clicked = true;
    if (event.button === 0) input.swingQueued = true;
    event.preventDefault();
  });
  return input;
}

/** Pull the queued one-shot actions for this step, then clear them. */
export function takeActions(input) {
  const actions = {
    mx: input.mx,
    my: input.my,
    swing: input.swingQueued,
    eat: input.eatQueued,
    craft: input.craftQueued,
    menu: input.menuQueued,
    confirm: input.confirmQueued,
    pause: input.pauseQueued,
    click: input.mouse.clicked ? { x: input.mouse.x, y: input.mouse.y } : null,
  };
  input.swingQueued = false;
  input.eatQueued = false;
  input.craftQueued = null;
  input.menuQueued = false;
  input.confirmQueued = false;
  input.pauseQueued = false;
  input.mouse.clicked = false;
  return actions;
}
