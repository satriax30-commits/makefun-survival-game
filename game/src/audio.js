// Emberholm — sound. A few synthesized blips from the Web Audio API, no
// audio files at all. Silent until the first key press, as browsers require.
let ctx = null;
let muted = false;

function audio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  } catch {
    return null;
  }
}

function blip(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = audio();
  if (!ac || ac.state === 'suspended') return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.08, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  } catch {
    // Sound is garnish; a blocked context never breaks the game.
  }
}

/** Play one named cue. The world step's event bits map to cues in main.js. */
export function playCue(name) {
  if (name === 'pickup') blip(660, 0.12, 'sine', 0.07, 990);
  else if (name === 'chop') blip(180, 0.08, 'square', 0.05, 120);
  else if (name === 'craft') { blip(440, 0.1, 'triangle', 0.07); setTimeout(() => blip(660, 0.14, 'triangle', 0.07), 90); }
  else if (name === 'hurt') blip(220, 0.25, 'sawtooth', 0.09, 90);
  else if (name === 'wolfdown') { blip(330, 0.1, 'square', 0.06, 520); }
  else if (name === 'night') { blip(196, 0.5, 'sine', 0.06, 130); }
  else if (name === 'dawn') { blip(392, 0.2, 'sine', 0.06, 587); setTimeout(() => blip(587, 0.3, 'sine', 0.06, 784), 160); }
  else if (name === 'win') {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'triangle', 0.08), i * 150));
  } else if (name === 'over') {
    [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'sine', 0.07), i * 180));
  }
}

/** Resume the context after a user gesture; called once per key press. */
export function unlockAudio() {
  const ac = audio();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}

export function setMuted(value) { muted = value; }
