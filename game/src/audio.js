// Signal Spires — tiny WebAudio blips, no audio files.
let ctx = null;
export function blip(freq = 660, dur = 0.09, type = 'sine', gain = 0.05) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}
export const sounds = {
  move: () => blip(520, 0.07),
  hit: () => blip(180, 0.14, 'square', 0.06),
  tune: () => { blip(880, 0.12); setTimeout(() => blip(1320, 0.16), 90); },
  ability: () => blip(740, 0.12, 'triangle', 0.06),
  turn: () => blip(440, 0.1, 'triangle'),
  win: () => [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => blip(f, 0.18), i * 120)),
};
