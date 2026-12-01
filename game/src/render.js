// Emberholm — everything the eye sees. Terrain, trees and rocks, the fire
// and the dark, Wren and the wolves, and every HUD panel and end screen.
// Drawing reads the world only; it never changes it, and its flicker is
// driven by the world's own clock, so a frame replays exactly.
import { COLORS, DAY_LENGTH, FOOD, PLAYER, RECIPES, RECIPE_ORDER, VIEW, WORLD } from './config.js';
import { canCraft, clockLabel, daylight, isNight, objective } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const ITEM_LABELS = {
  wood: 'Wood', stone: 'Stone', fiber: 'Fiber',
  berry: 'Berry', mushroom: 'Mushroom', meal: 'Meal',
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, back) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = back;
  ctx.fill();
  if (frac > 0.005) {
    roundRect(ctx, x, y, Math.max(h, w * frac), h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function cameraFor(world) {
  const p = world.player;
  return {
    x: clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
    y: clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
  };
}

function drawGround(ctx, world, cam) {
  const light = daylight(world);
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, mix(COLORS.grassDay, COLORS.grassNight, 1 - light));
  g.addColorStop(1, mix(COLORS.grassDay, COLORS.grassNight, 1 - light));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Mown patches and stones, fixed by a hash of their grid cell.
  const cell = 130;
  const x0 = Math.floor(cam.x / cell) * cell;
  const y0 = Math.floor(cam.y / cell) * cell;
  for (let gx = x0; gx < cam.x + VIEW.width + cell; gx += cell) {
    for (let gy = y0; gy < cam.y + VIEW.height + cell; gy += cell) {
      const h = hash(gx * 31 + gy * 17);
      if (h < 0.4) {
        ctx.fillStyle = light > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.03)';
        ctx.beginPath();
        ctx.ellipse(gx - cam.x + 40 + h * 60, gy - cam.y + 50 + h * 40, 46 + h * 30, 26 + h * 16, h * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (h > 0.86) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath();
        ctx.arc(gx - cam.x + 70, gy - cam.y + 80, 3 + h * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // World edge: a ring of dark pines hems the clearing in.
  ctx.strokeStyle = 'rgba(20, 32, 20, 0.9)';
  ctx.lineWidth = 26;
  ctx.strokeRect(13 - cam.x, 13 - cam.y, WORLD.width - 26, WORLD.height - 26);
}

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

function drawTree(ctx, node, cam) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  const wob = Math.sin(node.wobble) * 2;
  const h = node.height || 90;
  ctx.fillStyle = COLORS.trunk;
  ctx.fillRect(x - 5, y - 8, 10, 26);
  const layers = 3;
  for (let i = 0; i < layers; i += 1) {
    const ly = y - 14 - i * (h / 3.4);
    const lw = 34 - i * 8 + wob * 0.3;
    ctx.fillStyle = i === 0 ? COLORS.pineDark : COLORS.pine;
    ctx.beginPath();
    ctx.moveTo(x - lw, ly + 22);
    ctx.lineTo(x + wob, ly - 12);
    ctx.lineTo(x + lw, ly + 22);
    ctx.closePath();
    ctx.fill();
  }
  // A chopped tree wobbles; the lean shows the damage, no label needed.
}

function drawRock(ctx, node, cam) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  ctx.fillStyle = COLORS.rockDark;
  ctx.beginPath();
  ctx.ellipse(x, y + 4, node.radius + 4, (node.height || 30) * 0.55, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = COLORS.rock;
  ctx.beginPath();
  ctx.ellipse(x - 3, y, node.radius, (node.height || 30) * 0.5, -0.2, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.ellipse(x - 9, y - 6, 8, 4, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBush(ctx, node, cam) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  ctx.fillStyle = '#3d6b2f';
  for (const [dx, dy, r] of [[-12, 2, 13], [10, 4, 14], [0, -6, 15]]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.berry;
  const spots = [[-8, -4], [6, -8], [12, 4], [-2, 6]];
  for (const [dx, dy] of spots) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMushroom(ctx, node, cam) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  ctx.fillStyle = '#e8dcc0';
  ctx.fillRect(x - 2, y - 2, 4, 12);
  ctx.fillStyle = COLORS.mushroomCap;
  ctx.beginPath();
  ctx.arc(x, y - 2, 11, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = COLORS.mushroomSpot;
  for (const [dx, dy] of [[-5, -7], [3, -10], [6, -5]]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFiber(ctx, node, cam) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  ctx.strokeStyle = COLORS.fiber;
  ctx.lineWidth = 2.5;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 5, y + 8);
    ctx.quadraticCurveTo(x + i * 7, y - 8, x + i * 10, y - 16 - Math.abs(i));
    ctx.stroke();
  }
}

function drawResource(ctx, node, cam) {
  if (node.kind === 'tree') drawTree(ctx, node, cam);
  else if (node.kind === 'rock') drawRock(ctx, node, cam);
  else if (node.kind === 'bush') drawBush(ctx, node, cam);
  else if (node.kind === 'mushroom') drawMushroom(ctx, node, cam);
  else drawFiber(ctx, node, cam);
}

function drawLeanTo(ctx, s, cam) {
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath();
  ctx.moveTo(x - 34, y + 16);
  ctx.lineTo(x + 30, y - 26);
  ctx.lineTo(x + 38, y - 18);
  ctx.lineTo(x - 26, y + 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5d4122';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x - 26 + i * 16, y + 12 - i * 9);
    ctx.lineTo(x - 18 + i * 16, y - 6 - i * 9);
    ctx.stroke();
  }
}

function drawFire(ctx, x, y, scale, t) {
  const flick = Math.sin(t * 9) * 0.5 + Math.sin(t * 23 + 1.7) * 0.3;
  const s = scale * (1 + flick * 0.08);
  // Stone ring.
  ctx.fillStyle = COLORS.rockDark;
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20 * s, y + Math.sin(a) * 12 * s + 6, 5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#4a2f1a';
  ctx.lineWidth = 5 * s;
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y + 8);
  ctx.lineTo(x + 12 * s, y + 2);
  ctx.moveTo(x - 12 * s, y + 2);
  ctx.lineTo(x + 12 * s, y + 8);
  ctx.stroke();
  // Flames, three tongues.
  const flames = [
    { dx: 0, h: 30, w: 13, c: COLORS.fireEdge },
    { dx: -3, h: 22, w: 10, c: COLORS.fireMid },
    { dx: 3, h: 16, w: 7, c: COLORS.fireCore },
  ];
  for (const f of flames) {
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.moveTo(x + f.dx - f.w * s, y + 6);
    ctx.quadraticCurveTo(x + f.dx - f.w * 0.4 * s, y - f.h * 0.6 * s, x + f.dx + flick * 2, y - f.h * s);
    ctx.quadraticCurveTo(x + f.dx + f.w * 0.4 * s, y - f.h * 0.6 * s, x + f.dx + f.w * s, y + 6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPyre(ctx, pyre, cam, t) {
  const x = pyre.x - cam.x;
  const y = pyre.y - cam.y;
  ctx.fillStyle = '#6b4a2f';
  for (let i = 0; i < 5; i += 1) {
    ctx.save();
    ctx.translate(x, y + 10 - i * 7);
    ctx.rotate((i % 2 === 0 ? 0.5 : -0.5) + (i - 2) * 0.08);
    ctx.fillRect(-26, -4, 52, 8);
    ctx.restore();
  }
  ctx.fillStyle = '#8d8d94';
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 30, y + 12 + Math.sin(a) * 8, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pyre.lit) {
    drawFire(ctx, x, y - 12, 1.9, t);
    // Smoke column.
    ctx.fillStyle = 'rgba(200,200,200,0.35)';
    for (let i = 0; i < 5; i += 1) {
      const sy = y - 60 - i * 26;
      const sx = x + Math.sin(t * 0.8 + i) * (8 + i * 4);
      ctx.beginPath();
      ctx.arc(sx, sy, 12 + i * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pyre.lightProgress > 0) {
    const frac = pyre.lightProgress / 6;
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Lighting… ${Math.round(frac * 100)}%`, x, y - 52);
  }
}

function drawWolf(ctx, wolf, cam, t) {
  const x = wolf.x - cam.x;
  const y = wolf.y - cam.y;
  const bob = Math.sin(t * 6 + wolf.phase) * 2;
  const alpha = wolf.flash > 0 ? 0.55 : 1;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = wolf.flash > 0 ? '#8a6a6a' : COLORS.wolf;
  // Body, head, ears, tail.
  ctx.beginPath();
  ctx.ellipse(x, y + bob, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  const dir = wolf.x < 0 ? -1 : 1;
  ctx.beginPath();
  ctx.arc(x + 18, y - 6 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 12, y - 14 + bob);
  ctx.lineTo(x + 15, y - 24 + bob);
  ctx.lineTo(x + 19, y - 14 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 20, y - 2 + bob);
  ctx.quadraticCurveTo(x - 34, y - 10 + bob, x - 30, y + 4 + bob);
  ctx.quadraticCurveTo(x - 24, y + 2 + bob, x - 20, y + 2 + bob);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = COLORS.wolf;
  ctx.lineWidth = 4;
  const legSwing = Math.sin(t * 10 + wolf.phase) * 4;
  for (const lx of [-12, 12]) {
    ctx.beginPath();
    ctx.moveTo(x + lx, y + 6 + bob);
    ctx.lineTo(x + lx + legSwing, y + 16);
    ctx.stroke();
  }
  // Glowing eyes, big enough to read at night.
  ctx.fillStyle = COLORS.wolfEye;
  ctx.beginPath();
  ctx.arc(x + 21, y - 8 + bob, 3, 0, Math.PI * 2);
  ctx.arc(x + 15, y - 8 + bob, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, world, cam, t) {
  const p = world.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.sin(t * 11) * 2 : Math.sin(t * 2) * 0.8;
  ctx.save();
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 40);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 14, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  ctx.fillStyle = COLORS.playerCloak;
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 12);
  ctx.quadraticCurveTo(x - 14, y - 8 + bob, x, y - 12 + bob);
  ctx.quadraticCurveTo(x + 14, y - 8 + bob, x + 12, y + 12);
  ctx.closePath();
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = COLORS.playerHood;
  ctx.beginPath();
  ctx.arc(x, y - 12 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.skin;
  ctx.beginPath();
  ctx.arc(x + p.face * 3, y - 11 + bob, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Axe in hand when owned, mid-swing arc when swinging.
  if (p.axe) {
    const ang = p.swing > 0 ? -1.2 + (0.22 - p.swing) * 9 : 0.5;
    ctx.save();
    ctx.translate(x + p.face * 12, y + 2 + bob);
    ctx.rotate(ang * p.face);
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -18);
    ctx.stroke();
    ctx.fillStyle = '#b9bec9';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(9, -12);
    ctx.lineTo(0, -8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 34, -0.6, 0.9);
    ctx.stroke();
  }
  // Torch glow handled in the lighting pass; the torch itself:
  if (p.torch) {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(x - p.face * 14, y - 6 + bob, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloaters(ctx, world, cam) {
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1;
}

function drawLighting(ctx, world, cam) {
  const light = daylight(world);
  const night = isNight(world);
  // Warm glow pools first (additive), then the dark.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, a) => {
    const g = ctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, `rgba(255, 170, 60, ${a})`);
    g.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const f of world.fires) glow(f.x - cam.x, f.y - cam.y, 250, 0.5);
  if (world.pyre && world.pyre.lit) glow(world.pyre.x - cam.x, world.pyre.y - cam.y, 320, 0.55);
  if (world.player.torch) glow(world.player.x - cam.x, world.player.y - cam.y, 170, 0.32);
  ctx.restore();
  if (night || light < 0.95) {
    const darkness = night ? 0.46 : (1 - light) * 0.4;
    ctx.fillStyle = `rgba(8, 10, 26, ${darkness})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Stars at night.
    if (night) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 70; i += 1) {
        const sx = hash(i * 7.3) * VIEW.width;
        const sy = hash(i * 13.7) * VIEW.height * 0.55;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(world.time * 0.7 + i));
        ctx.globalAlpha = tw * 0.8;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }
}

function drawHud(ctx, world, screen) {
  const p = world.player;
  ctx.textAlign = 'left';
  // Top-left: day + clock.
  roundRect(ctx, 14, 12, 210, 64, 10);
  ctx.fillStyle = COLORS.hudPanel;
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(`Day ${world.day} of 3`, 28, 36);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText(clockLabel(world), 28, 58);
  // Day dial: a small sun/moon arc.
  const frac = (world.time % DAY_LENGTH) / DAY_LENGTH;
  const cx = 196;
  const cy = 44;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, Math.PI, 0);
  ctx.stroke();
  const a = Math.PI + frac * Math.PI;
  const px = cx + Math.cos(a) * 15;
  const py = cy + Math.sin(a) * 15;
  ctx.fillStyle = isNight(world) ? '#e8e4d8' : '#ffd166';
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();

  // Top-right: health + hunger.
  roundRect(ctx, VIEW.width - 264, 12, 250, 64, 10);
  ctx.fillStyle = COLORS.hudPanel;
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Health', VIEW.width - 250, 32);
  bar(ctx, VIEW.width - 190, 22, 160, 12, p.health / PLAYER.maxHealth, p.health < 30 ? COLORS.danger : COLORS.good, 'rgba(255,255,255,0.15)');
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText('Hunger', VIEW.width - 250, 58);
  bar(ctx, VIEW.width - 190, 48, 160, 12, p.hunger / PLAYER.maxHunger, p.hunger < 30 ? COLORS.danger : '#e8a34c', 'rgba(255,255,255,0.15)');

  // Top-centre: objective.
  ctx.font = 'bold 15px sans-serif';
  const obj = objective(world);
  const ow = ctx.measureText(obj).width + 28;
  roundRect(ctx, (VIEW.width - ow) / 2, 12, ow, 34, 10);
  ctx.fillStyle = COLORS.hudPanel;
  ctx.fill();
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = 'center';
  ctx.fillText(obj, VIEW.width / 2, 34);
  ctx.textAlign = 'left';

  // Bottom: inventory slots.
  const items = ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'meal'];
  const slot = 58;
  const totalW = items.length * slot + (items.length - 1) * 8;
  const startX = (VIEW.width - totalW) / 2;
  const y = VIEW.height - 78;
  items.forEach((item, i) => {
    const x = startX + i * (slot + 8);
    roundRect(ctx, x, y, slot, slot, 8);
    ctx.fillStyle = COLORS.hudPanel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    drawItemIcon(ctx, item, x + slot / 2, y + 24);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(world.inventory[item] || 0), x + slot / 2, y + 50);
    ctx.textAlign = 'left';
  });
  // Axe + torch badges.
  let bx = startX + totalW + 16;
  if (world.player.axe) {
    roundRect(ctx, bx, y + 10, 92, 38, 8);
    ctx.fillStyle = COLORS.hudPanel;
    ctx.fill();
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Axe', bx + 10, y + 34);
    bx += 100;
  }
  if (world.player.torch) {
    roundRect(ctx, bx, y + 10, 92, 38, 8);
    ctx.fillStyle = COLORS.hudPanel;
    ctx.fill();
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Torch', bx + 10, y + 34);
  }

  // Messages.
  ctx.font = '14px sans-serif';
  world.messages.forEach((m, i) => {
    ctx.globalAlpha = clamp(m.life, 0, 1);
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText(m.text, 28, VIEW.height - 108 - i * 22);
  });
  ctx.globalAlpha = 1;

  // Controls hint.
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText('WASD move · Space chop & fight · E eat · C craft menu · 1–6 craft · P pause', 14, VIEW.height - 14);
  if (screen === SCREEN_PLAY) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('Tip: press E to eat when hunger runs low', VIEW.width - 330, VIEW.height - 14);
  }
}

function drawItemIcon(ctx, item, x, y) {
  if (item === 'wood') {
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect(x - 9, y - 4, 18, 8);
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.arc(x + 9, y, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'stone') {
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'fiber') {
    ctx.strokeStyle = COLORS.fiber;
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 6, y + 6);
      ctx.lineTo(x + i * 8, y - 8);
      ctx.stroke();
    }
  } else if (item === 'berry') {
    ctx.fillStyle = COLORS.berry;
    for (const [dx, dy] of [[-4, 0], [4, 0], [0, -5]]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item === 'mushroom') {
    ctx.fillStyle = COLORS.mushroomCap;
    ctx.beginPath();
    ctx.arc(x, y - 2, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(x - 2, y - 2, 4, 7);
  } else if (item === 'meal') {
    ctx.fillStyle = '#d8c9a3';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c94f6d';
    ctx.beginPath();
    ctx.arc(x - 3, y - 1, 3, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCraftMenu(ctx, world) {
  const w = 460;
  const h = 44 + RECIPE_ORDER.length * 44;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(10, 14, 10, 0.88)';
  ctx.fill();
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Craft — press 1–6, C to close', VIEW.width / 2, y + 30);
  ctx.textAlign = 'left';
  RECIPE_ORDER.forEach((id, i) => {
    const recipe = RECIPES[id];
    const ry = y + 48 + i * 44;
    const ok = canCraft(world, id);
    ctx.fillStyle = ok ? COLORS.hudText : 'rgba(255,255,255,0.4)';
    ctx.font = '15px sans-serif';
    const cost = Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ');
    ctx.fillText(`[${recipe.key}] ${recipe.label}`, x + 20, ry + 5);
    ctx.fillStyle = ok ? COLORS.good : 'rgba(255,255,255,0.4)';
    ctx.textAlign = 'right';
    ctx.fillText(cost + (recipe.near === 'fire' ? ' · near fire' : ''), x + w - 20, ry + 5);
    ctx.textAlign = 'left';
  });
}

function panel(ctx, title, lines, accent) {
  const w = 560;
  const h = 150 + lines.length * 26;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(10, 14, 10, 0.86)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW.width / 2, y + 52);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '16px sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 92 + i * 26));
  ctx.textAlign = 'left';
}

/** Draw one frame. `screen` is title/play/over/win; `menuOpen` draws the craft panel. */
export function render(ctx, world, screen, menuOpen) {
  const t = world.time;
  const cam = cameraFor(world);
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawGround(ctx, world, cam);
  // Decor pines behind the resources.
  for (const d of world.decor || []) {
    const x = d.x - cam.x;
    const y = d.y - cam.y;
    if (x < -80 || x > VIEW.width + 80 || y < -100 || y > VIEW.height + 80) continue;
    ctx.fillStyle = d.shade > 0.5 ? COLORS.pine : COLORS.pineDark;
    ctx.beginPath();
    ctx.moveTo(x - 22, y + 10);
    ctx.lineTo(x, y - d.height);
    ctx.lineTo(x + 22, y + 10);
    ctx.closePath();
    ctx.fill();
  }
  const drawables = [];
  for (const node of world.resources) {
    if (node.hitsLeft <= 0) continue;
    drawables.push({ y: node.y, draw: () => drawResource(ctx, node, cam) });
  }
  for (const s of world.shelters) drawables.push({ y: s.y, draw: () => drawLeanTo(ctx, s, cam) });
  for (const f of world.fires) drawables.push({ y: f.y, draw: () => drawFire(ctx, f.x - cam.x, f.y - cam.y, 1, t) });
  if (world.pyre) drawables.push({ y: world.pyre.y, draw: () => drawPyre(ctx, world.pyre, cam, t) });
  for (const wolf of world.wolves) {
    if (wolf.hp <= 0) continue;
    drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, wolf, cam, t) });
  }
  drawables.push({ y: world.player.y, draw: () => drawPlayer(ctx, world, cam, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawFloaters(ctx, world, cam);
  drawLighting(ctx, world, cam);
  if (screen === SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERHOLM', VIEW.width / 2, 190);
    ctx.fillStyle = '#f2e8d5';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText('Three nights in the Ashwood', VIEW.width / 2, 232);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#e8dcc0';
    ctx.fillText('Gather by day. Build by dusk. The ember-wolves hunt at night.', VIEW.width / 2, 300);
    ctx.fillText('Raise the signal pyre and hold it till the dawn of day four.', VIEW.width / 2, 328);
    ctx.font = 'bold 19px sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('Press ENTER to begin', VIEW.width / 2, 410);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#b8ab8d';
    ctx.fillText('WASD move · Space chop & fight · E eat · C craft · 1–6 recipes', VIEW.width / 2, 452);
    ctx.fillText('Wood, stone, fiber, berries, mushrooms — a meal by the fire heals hunger best', VIEW.width / 2, 478);
    ctx.textAlign = 'left';
    drawHud(ctx, world, screen);
    return;
  }
  drawHud(ctx, world, screen);
  if (menuOpen) drawCraftMenu(ctx, world);
  if (screen === SCREEN_OVER) {
    const s = world.endStats || {};
    panel(ctx, 'Wren did not make it', [
      world.endCause || '',
      `Survived to day ${s.day || 1} · gathered ${s.gathered || 0} · crafted ${s.crafted || 0} · wolves driven off ${s.wolvesDown || 0}`,
      'The Ashwood keeps its own. Press ENTER to try again.',
    ], COLORS.danger);
  }
  if (screen === SCREEN_WIN) {
    const s = world.endStats || {};
    panel(ctx, 'Rescued at dawn', [
      world.endCause || '',
      `Survived ${s.nights || 3} nights · gathered ${s.gathered || 0} · crafted ${s.crafted || 0} · wolves driven off ${s.wolvesDown || 0}`,
      'Wren goes home. Press ENTER to play again.',
    ], COLORS.accent);
  }
}
