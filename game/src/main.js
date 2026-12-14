// Signal Spires — boot, game loop, campaign save. 5 maps, 4 crew, 3 upgrades.
import { newCampaign, startMap } from './engine.js';
import { draw, VIEW } from './render.js';
import { makeInput } from './input.js';
import { stagedState } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w; canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const game = {
  state: null,
  anim: null,
  save() {
    if (shot) return;
    try { localStorage.setItem('signal-spires-campaign', JSON.stringify(this.state.campaign)); } catch { /* private mode */ }
  },
  restart() {
    this.state = startMap(newCampaign());
    this.save();
  },
  animateMove(unit, path) {
    if (path.length > 1) this.anim = { unit, path, t: 0 };
  },
};

if (shot) {
  const staged = stagedState(shot);
  game.state = staged.state;
  game.stagedHover = staged.hover;
  game.stagedCard = staged.hoverCard ?? -1;
} else {
  let campaign = newCampaign();
  try {
    const saved = JSON.parse(localStorage.getItem('signal-spires-campaign') || 'null');
    if (saved && Number.isInteger(saved.mapIndex) && saved.mapIndex >= 0 && saved.mapIndex < 5) campaign = saved;
  } catch { /* fresh campaign */ }
  game.state = startMap(campaign);
}

const ui = makeInput(canvas, game);
if (shot) { ui.hover = game.stagedHover; ui.hoverCard = game.stagedCard; }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const s = game.state;
  if (game.anim) {
    const a = game.anim;
    a.t += dt * 7;
    const i = Math.min(a.path.length - 1, Math.floor(a.t));
    const frac = Math.min(1, a.t - i);
    const from = a.path[i], to = a.path[Math.min(a.path.length - 1, i + 1)];
    a.unit.drawX = from.x + (to.x - from.x) * frac;
    a.unit.drawY = from.y + (to.y - from.y) * frac;
    if (a.t >= a.path.length - 1) { delete a.unit.drawX; delete a.unit.drawY; game.anim = null; }
  }
  s.floaters = s.floaters.filter((f) => (f.life -= dt) > 0);
  s.beams = s.beams.filter((b) => (b.life -= dt) > 0);
  s.shake = Math.max(0, s.shake - dt * 2.4);
  for (const u of s.units) u.flash = Math.max(0, u.flash - dt * 3);
  draw(ctx, s, ui);
  status.textContent = s.map.name + ', turn ' + s.turn + '. ' + s.message;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
