// Signal Spires — canvas rendering: board, silhouettes, overlays, intent lines, panels.
import { COLS, ROWS, TURN_LIMIT } from './data.js';
import { heroes, enemies, selected, moveRange, damagePreview, signalLinked, dist, key, pulseReady, REINFORCE_TURN } from './engine.js';

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { x: 24, y: 104, tile: 72 };
export const PANEL = { x: 832, y: 104, w: 424, h: 508 };
export const BUTTONS = {
  ability: { x: 848, y: 512, w: 188, h: 44, label: 'ABILITY' },
  endTurn: { x: 1052, y: 512, w: 188, h: 44, label: 'END TURN  (E)' },
};
export const tileCenter = (x, y) => ({ x: BOARD.x + x * BOARD.tile + BOARD.tile / 2, y: BOARD.y + y * BOARD.tile + BOARD.tile / 2 });

const INK = '#eef2ff', DIM = '#9fb3d9', PANEL_BG = 'rgba(13,20,38,0.92)';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

export function draw(ctx, s, ui) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#0b1026'); g.addColorStop(0.55, '#14213d'); g.addColorStop(1, '#1d3557');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawStars(ctx);
  ctx.save();
  if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake * 8, (Math.random() - 0.5) * s.shake * 8);
  drawHeader(ctx, s);
  drawBoard(ctx, s, ui);
  drawPanel(ctx, s, ui);
  drawBottom(ctx, s);
  ctx.restore();
  if (s.phase === 'draft') drawDraft(ctx, s, ui);
  if (s.phase === 'campaignWon' || s.phase === 'lost') drawEnd(ctx, s);
  if (ui.help) drawHelp(ctx);
}

function drawStars(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 173) % VIEW.w, y = (i * 97) % 120;
    ctx.globalAlpha = 0.25 + (i % 5) * 0.12;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawHeader(ctx, s) {
  text(ctx, 'SIGNAL SPIRES', 24, 30, 30, '#ffffff', 'left', '800');
  text(ctx, '5 maps · 4 crew · 3 upgrades — shove, pulse and tune every tower', 24, 58, 15, DIM);
  text(ctx, s.map.name, 1256, 26, 19, '#ffd166', 'right', '800');
  const tuned = s.towers.filter((t) => t.owner === 'hero').length;
  text(ctx, 'Turn ' + Math.min(s.turn, TURN_LIMIT) + '/' + TURN_LIMIT +
    '   Towers ' + tuned + '/' + s.towers.length +
    '   Enemies ' + enemies(s).length +
    (s.reinforced ? '' : '   ⚠ Reinforcements turn ' + REINFORCE_TURN), 1256, 54, 16, INK, 'right');
  // Turn order strip: crew first, then enemies, dimmed when spent.
  let x = 24;
  text(ctx, 'TURN ORDER', x, 86, 12, DIM, 'left', '800'); x += 96;
  for (const u of [...heroes(s), ...enemies(s)]) {
    const active = s.phase === 'player' && u.side === 'hero' && !u.acted;
    ctx.globalAlpha = u.side === 'hero' && u.acted ? 0.35 : 1;
    rr(ctx, x, 72, 100, 28, 7);
    ctx.fillStyle = active ? 'rgba(255,209,102,0.25)' : 'rgba(255,255,255,0.07)'; ctx.fill();
    ctx.strokeStyle = u.color; ctx.lineWidth = active ? 2.5 : 1.2; ctx.stroke();
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(x + 14, 86, 7, 0, 7); ctx.fill();
    text(ctx, u.name.split(' ').pop() + ' ' + u.hp, x + 24, 86, 12.5, INK);
    ctx.globalAlpha = 1;
    x += 104;
    if (x > 1180) break;
  }
}

function drawBoard(ctx, s, ui) {
  const sel = selected(s);
  const range = sel && s.phase === 'player' && !sel.moved && !sel.acted ? moveRange(s, sel) : null;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, s, x, y);
  // Signal links under units.
  for (const t of s.towers) if (t.owner === 'hero') {
    for (const h of heroes(s)) if (signalLinked(s, h) && dist(t, h) <= 3) {
      const a = tileCenter(t.x, t.y), b = tileCenter(h.x, h.y);
      ctx.strokeStyle = 'rgba(123,241,168,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (range) {
    for (const cell of range.values()) {
      if (cell.x === sel.x && cell.y === sel.y) continue;
      const c = tileCenter(cell.x, cell.y);
      ctx.fillStyle = 'rgba(76,201,240,0.20)';
      ctx.fillRect(BOARD.x + cell.x * BOARD.tile + 3, BOARD.y + cell.y * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6);
      ctx.fillStyle = 'rgba(160,230,255,0.9)';
      ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, 7); ctx.fill();
    }
  }
  // Attackable enemies get a red ring; ability targets a violet ring.
  if (sel && s.phase === 'player' && !sel.acted) {
    for (const e of enemies(s)) {
      const inRange = dist(sel, e) <= sel.range;
      if (inRange || ui.abilityMode) {
        const c = tileCenter(e.x, e.y);
        ctx.strokeStyle = ui.abilityMode ? '#c77dff' : '#ff5964'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(c.x, c.y, 30, 0, 7); ctx.stroke();
      }
    }
    // Tune prompt ring on adjacent untuned towers.
    for (const t of s.towers) if (t.owner !== 'hero' && dist(sel, t) === 1) {
      const c = tileCenter(t.x, t.y);
      ctx.strokeStyle = '#7bf1a8'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(c.x, c.y, 33, 0, 7); ctx.stroke();
      text(ctx, 'CLICK TO TUNE', c.x, c.y - 44, 13, '#7bf1a8', 'center', '800');
    }
  }
  drawIntents(ctx, s);
  for (const t of s.towers) drawTower(ctx, s, t);
  for (const u of s.units) if (u.hp > 0) drawUnit(ctx, s, u, sel);
  // Hover / keyboard cursor.
  const cur = ui.hover || s.cursor;
  if (cur) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD.x + cur.x * BOARD.tile + 2, BOARD.y + cur.y * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
  }
  for (const b of s.beams) {
    const a = tileCenter(b.x1, b.y1), c = tileCenter(b.x2, b.y2);
    ctx.strokeStyle = b.color; ctx.lineWidth = 4; ctx.globalAlpha = Math.min(1, b.life * 3);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); ctx.globalAlpha = 1;
  }
  for (const f of s.floaters) {
    const c = tileCenter(f.x, f.y);
    ctx.globalAlpha = Math.min(1, f.life);
    text(ctx, f.text, c.x, c.y - 34 - (1.4 - f.life) * 22, 21, f.color, 'center', '800');
    ctx.globalAlpha = 1;
  }
}

function drawTile(ctx, s, x, y) {
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
  const t = s.tiles[y][x];
  const base = { '.': '#22355c', '^': '#3d4a7a', 's': '#1e4638', '#': '#2b2d42', '~': '#3a1c4d', 'T': '#274156' }[t];
  ctx.fillStyle = base; ctx.fillRect(px, py, BOARD.tile, BOARD.tile);
  ctx.fillStyle = 'rgba(255,255,255,' + (0.02 + (hash(x, y) % 4) * 0.012) + ')';
  ctx.fillRect(px, py, BOARD.tile, BOARD.tile / 2);
  ctx.strokeStyle = 'rgba(160,190,255,0.16)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, BOARD.tile - 1, BOARD.tile - 1);
  const c = tileCenter(x, y);
  if (t === '^') { // high-ground chevrons
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    for (const dy of [-8, 4]) { ctx.beginPath(); ctx.moveTo(c.x - 13, c.y + dy + 8); ctx.lineTo(c.x, c.y + dy - 4); ctx.lineTo(c.x + 13, c.y + dy + 8); ctx.stroke(); }
    text(ctx, '+1 DMG', c.x, py + 62, 11, '#ffd166', 'center', '800');
  }
  if (t === 's') {
    ctx.strokeStyle = '#57cc99'; ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(c.x + i * 9, c.y + 14); ctx.quadraticCurveTo(c.x + i * 9 + 4, c.y, c.x + i * 9 + (i % 2 ? 7 : -3), c.y - 13); ctx.stroke(); }
    text(ctx, 'COVER -1', c.x, py + 62, 11, '#95d5b2', 'center', '800');
  }
  if (t === '#') {
    ctx.fillStyle = '#4a4e69';
    ctx.beginPath(); ctx.moveTo(px + 10, py + 58); ctx.lineTo(px + 26, py + 22); ctx.lineTo(px + 44, py + 34);
    ctx.lineTo(px + 56, py + 16); ctx.lineTo(px + 64, py + 58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6c7299'; ctx.beginPath(); ctx.moveTo(px + 26, py + 22); ctx.lineTo(px + 38, py + 40); ctx.lineTo(px + 20, py + 44); ctx.closePath(); ctx.fill();
  }
  if (t === '~') {
    ctx.strokeStyle = '#e0aaff'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let px2 = 0; px2 <= 52; px2 += 4) {
        const yy = c.y - 14 + i * 14 + Math.sin(px2 / 7 + i) * 4;
        px2 === 0 ? ctx.moveTo(px + 10 + px2, yy) : ctx.lineTo(px + 10 + px2, yy);
      }
      ctx.stroke();
    }
    text(ctx, 'NO SIGNAL', c.x, py + 62, 11, '#e0aaff', 'center', '800');
  }
}

function drawTower(ctx, s, t) {
  const c = tileCenter(t.x, t.y);
  const owned = t.owner === 'hero';
  ctx.strokeStyle = owned ? '#7bf1a8' : '#8d99ae'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(c.x - 16, c.y + 26); ctx.lineTo(c.x, c.y - 24); ctx.lineTo(c.x + 16, c.y + 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(c.x - 10, c.y + 8); ctx.lineTo(c.x + 10, c.y + 8); ctx.stroke();
  ctx.fillStyle = owned ? '#7bf1a8' : '#adb5bd';
  ctx.beginPath(); ctx.arc(c.x, c.y - 27, 6, 0, 7); ctx.fill();
  if (owned) {
    ctx.strokeStyle = 'rgba(123,241,168,0.65)'; ctx.lineWidth = 2.5;
    for (const r of [13, 21]) { ctx.beginPath(); ctx.arc(c.x, c.y - 27, r, -2.4, -0.7); ctx.stroke(); ctx.beginPath(); ctx.arc(c.x, c.y - 27, r, 0.7, 2.4); ctx.stroke(); }
  }
  text(ctx, owned ? 'TOWER ' + '▮'.repeat(t.charge) : 'TOWER ○', c.x, c.y + 34, 12, owned ? '#7bf1a8' : '#ced4da', 'center', '800');
  if (owned && t.charge >= 2 && !s.pulseUsed) {
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(c.x, c.y, 34, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    rr(ctx, c.x - 52, c.y - 58, 104, 20, 6); ctx.fillStyle = '#7f4f24'; ctx.fill();
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, '⚡ PULSE READY (P)', c.x, c.y - 47, 12, '#ffe066', 'center', '800');
  }
}

function drawUnit(ctx, s, u, sel) {
  const c = tileCenter(u.drawX ?? u.x, u.drawY ?? u.y);
  const spent = u.side === 'hero' && u.acted;
  ctx.globalAlpha = spent ? 0.45 : 1;
  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(c.x, c.y + 24, 24, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#4cc9f0' : '#ff5964'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(c.x, c.y + 24, 24, 7, 0, 0, 7); ctx.stroke();
  if (sel && u.id === sel.id) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(c.x, c.y, 32, 0, 7); ctx.stroke();
  }
  ctx.fillStyle = u.flash > 0.4 ? '#ffffff' : u.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
  const shape = (pts) => { ctx.beginPath(); pts.forEach(([dx, dy], i) => i ? ctx.lineTo(c.x + dx, c.y + dy) : ctx.moveTo(c.x + dx, c.y + dy)); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  if (u.kind === 'relay') { shape([[0, -26], [17, 8], [7, 24], [-7, 24], [-17, 8]]); ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(c.x, c.y - 26); ctx.lineTo(c.x, c.y - 36); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x, c.y - 38, 4, 0, 7); ctx.fill(); }
  else if (u.kind === 'jammer') { shape([[0, -24], [20, -10], [20, 14], [0, 26], [-20, 14], [-20, -10]]); ctx.strokeStyle = '#fff'; for (const r of [7, 13]) { ctx.beginPath(); ctx.arc(c.x, c.y, r, 0.6, 2.5); ctx.stroke(); } }
  else if (u.kind === 'spotter') { shape([[0, -28], [19, 22], [-19, 22]]); ctx.fillStyle = '#0b1026'; ctx.beginPath(); ctx.arc(c.x, c.y + 2, 8, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(c.x - 13, c.y + 2); ctx.lineTo(c.x + 13, c.y + 2); ctx.moveTo(c.x, c.y - 11); ctx.lineTo(c.x, c.y + 15); ctx.stroke(); }
  else if (u.kind === 'bulwark') { shape([[-19, -22], [19, -22], [19, 6], [0, 27], [-19, 6]]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c.x, c.y - 14); ctx.lineTo(c.x, c.y + 16); ctx.moveTo(c.x - 11, c.y - 4); ctx.lineTo(c.x + 11, c.y - 4); ctx.stroke(); }
  else if (u.kind === 'hound') { shape([[-22, 6], [-12, -8], [8, -12], [22, -20], [18, -4], [22, 12], [8, 12], [4, 24], [-6, 12], [-14, 24]]); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x + 13, c.y - 12, 3, 0, 7); ctx.fill(); }
  else if (u.kind === 'lancer') { shape([[0, -30], [8, 4], [20, 24], [-20, 24], [-8, 4]]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c.x + 16, c.y - 26); ctx.lineTo(c.x + 4, c.y + 18); ctx.stroke(); }
  else if (u.kind === 'siphon') { ctx.beginPath(); ctx.arc(c.x, c.y, 20, 0, 7); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); for (let a = 0; a < 12; a += 0.4) { const r = a * 1.4; const px = c.x + Math.cos(a) * r, py = c.y + Math.sin(a) * r; a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } ctx.stroke(); }
  else { shape([[-24, -18], [-14, -30], [-6, -18], [6, -18], [14, -30], [24, -18], [22, 24], [-22, 24]]); ctx.fillStyle = '#fff'; ctx.fillRect(c.x - 13, c.y - 6, 8, 5); ctx.fillRect(c.x + 5, c.y - 6, 8, 5); }
  // HP bar + shield + status pips.
  const w = 48, frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(c.x - w / 2, c.y + 28, w, 7);
  ctx.fillStyle = frac > 0.5 ? '#7bf1a8' : frac > 0.25 ? '#ffd166' : '#ff5964';
  ctx.fillRect(c.x - w / 2 + 1, c.y + 29, (w - 2) * frac, 5);
  ctx.font = '800 12.5px system-ui, sans-serif';
  const nameW = ctx.measureText(u.name).width + 12;
  const labelY = u.y === 0 ? c.y + 46 : c.y - 52;
  rr(ctx, c.x - nameW / 2, labelY, nameW, 17, 5);
  ctx.fillStyle = 'rgba(5,8,20,0.72)'; ctx.fill();
  text(ctx, u.name, c.x, labelY + 9, 12.5, '#ffffff', 'center', '800');
  const badges = [];
  if (u.shield > 0) badges.push('SHIELD ' + u.shield);
  if (u.marked) badges.push('MARKED');
  if (u.jammed) badges.push('JAMMED');
  if (signalLinked(s, u)) badges.push('LINKED');
  if (badges.length) text(ctx, badges.join(' '), c.x, c.y + 44, 11.5, '#ffe8a3', 'center', '800');
  ctx.globalAlpha = 1;
}

function drawIntents(ctx, s) {
  for (const e of enemies(s)) {
    if (!e.intent) continue;
    const c = tileCenter(e.x, e.y);
    const icon = { attack: 'ATK', advance: 'ADV', drain: 'DRN', jammed: 'JAM', wait: 'WAIT' }[e.intent.type];
    if (e.intent.x !== undefined && e.intent.type !== 'jammed') {
      const t = tileCenter(e.intent.x, e.intent.y);
      ctx.strokeStyle = e.intent.type === 'attack' ? 'rgba(255,89,100,0.75)' : 'rgba(255,183,3,0.55)';
      ctx.lineWidth = 2.5; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(t.x, t.y); ctx.stroke(); ctx.setLineDash([]);
    }
    rr(ctx, c.x + 12, c.y - 40, 38, 24, 6);
    ctx.fillStyle = e.intent.type === 'jammed' ? '#6c757d' : '#9d0208'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, icon, c.x + 31, c.y - 27, 13, '#ffffff', 'center', '800');
  }
}

function drawPanel(ctx, s, ui) {
  rr(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 14);
  ctx.fillStyle = PANEL_BG; ctx.fill();
  ctx.strokeStyle = 'rgba(140,170,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  const sel = selected(s);
  let y = PANEL.y + 30;
  if (sel) {
    ctx.fillStyle = sel.color; ctx.beginPath(); ctx.arc(PANEL.x + 34, y + 8, 17, 0, 7); ctx.fill();
    text(ctx, sel.name + ' · ' + sel.role, PANEL.x + 62, y, 23, '#ffffff', 'left', '800');
    text(ctx, 'HP ' + sel.hp + '/' + sel.maxHp + (sel.shield ? '  shield ' + sel.shield : '') +
      '   Move ' + (sel.move + sel.bonusMove) + '   Range ' + sel.range + '   Damage ' + sel.dmg,
      PANEL.x + 62, y + 28, 15, DIM);
    y += 66;
    const status = sel.acted ? 'Spent — pick another crew member (Tab).'
      : sel.moved ? 'Moved. Attack, tune a tower, use ability, or wait.'
      : 'Blue tiles = move. Red ring = attack. Then act.';
    text(ctx, status, PANEL.x + 20, y, 15.5, '#ffd166'); y += 30;
    text(ctx, sel.ability + (sel.cooldown ? ' (ready in ' + sel.cooldown + ')' : ' — ready'), PANEL.x + 20, y, 16, '#c77dff', 'left', '800'); y += 22;
    text(ctx, sel.abilityText, PANEL.x + 20, y, 14.5, DIM); y += 34;
  }
  // Damage preview for the hovered enemy, else the enemy-intent list.
  const hoverUnit = ui.hover ? s.units.find((u) => u.hp > 0 && u.x === ui.hover.x && u.y === ui.hover.y) : null;
  if (sel && hoverUnit && hoverUnit.side === 'enemy' && dist(sel, hoverUnit) <= sel.range && !sel.acted) {
    const p = damagePreview(s, sel, hoverUnit);
    rr(ctx, PANEL.x + 16, y - 16, PANEL.w - 32, 96 + p.parts.length * 21, 10);
    ctx.fillStyle = 'rgba(255,89,100,0.14)'; ctx.fill();
    ctx.strokeStyle = '#ff5964'; ctx.stroke();
    text(ctx, 'DAMAGE PREVIEW — ' + sel.name + ' → ' + hoverUnit.name, PANEL.x + 30, y + 4, 16, '#ffffff', 'left', '800');
    let py = y + 30;
    for (const part of p.parts) {
      text(ctx, part.label, PANEL.x + 30, py, 15, DIM);
      text(ctx, (part.value >= 0 ? '+' : '') + part.value, PANEL.x + PANEL.w - 44, py, 15, INK, 'right', '800');
      py += 21;
    }
    text(ctx, '= ' + p.total + ' damage' + (p.kills ? ' — KILL' : ' · ' + hoverUnit.name + ' left on ' + Math.max(0, hoverUnit.hp + hoverUnit.shield - p.total) + ' HP') +
      (p.counter ? ' · counter ' + p.counter : ' · no counter'), PANEL.x + 30, py + 4, 16.5, '#ffe066', 'left', '800');
    if (p.knock && !p.kills) text(ctx, p.knock.blocked ? '↪ crash: no room to shove (+2 included)' : p.counter ? '↪ shoves ' + hoverUnit.name + ' back 1 tile — still in counter range' : '↪ shoves ' + hoverUnit.name + ' back 1 tile — dodges counter', PANEL.x + 30, py + 26, 14.5, '#ffd166', 'left', '800');
    y += 108 + p.parts.length * 21;
  } else {
    text(ctx, 'ENEMY INTENT — next enemy turn', PANEL.x + 20, y, 15, '#ff8fa3', 'left', '800'); y += 26;
    for (const e of enemies(s).slice(0, 7)) {
      ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(PANEL.x + 30, y, 7, 0, 7); ctx.fill();
      text(ctx, e.name + ' ' + e.hp + 'hp', PANEL.x + 46, y, 15, INK);
      text(ctx, e.intent ? e.intent.text : '', PANEL.x + PANEL.w - 20, y, 14.5, '#ffb703', 'right', '700');
      y += 25;
    }
    y += 8;
  }
  text(ctx, 'LOG', PANEL.x + 20, Math.max(y, 428), 13, DIM, 'left', '800');
  let ly = Math.max(y, 428) + 22;
  for (const line of s.log.slice(0, 3)) { text(ctx, truncate(ctx, '· ' + line, PANEL.w - 40, 13.5), PANEL.x + 20, ly, 13.5, DIM); ly += 19; }
  for (const [name, b] of Object.entries(BUTTONS)) {
    const disabled = name === 'ability' && (!sel || sel.acted || sel.cooldown > 0);
    rr(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = disabled ? 'rgba(255,255,255,0.08)' : name === 'endTurn' ? '#b5179e' : ui.abilityMode ? '#7b2cbf' : '#3a506b';
    ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
    text(ctx, name === 'ability' && sel ? sel.ability.toUpperCase() : b.label, b.x + b.w / 2, b.y + b.h / 2, 16, disabled ? DIM : '#ffffff', 'center', '800');
  }
  text(ctx, 'Click move/attack · P pulse · U undo · E end turn · H help', PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 18, 13.5, DIM, 'center');
}

function drawBottom(ctx, s) {
  rr(ctx, 24, 624, 792, 80, 12);
  ctx.fillStyle = PANEL_BG; ctx.fill();
  ctx.strokeStyle = 'rgba(140,170,255,0.3)'; ctx.stroke();
  text(ctx, s.message, 44, 648, 17, '#ffffff', 'left', '700');
  const ups = s.campaign.upgrades.length ? 'Upgrades: ' + s.campaign.upgrades.join(', ') : 'No upgrades yet — clear a map to draft 1 of 3.';
  text(ctx, ups + '   ·   Damage dealt ' + s.stats.dealt + ' · taken ' + s.stats.taken + ' · towers tuned ' + s.stats.tuned, 44, 680, 14.5, DIM);
}

function drawDraft(ctx, s, ui) {
  ctx.fillStyle = 'rgba(5,8,20,0.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, 'MAP CLEARED — CHOOSE 1 OF 3 UPGRADES', VIEW.w / 2, 150, 36, '#ffffff', 'center', '800');
  text(ctx, 'It stays with the crew for every map that follows. Next: ' + 'Map ' + (s.campaign.mapIndex + 2) + ' of 5.', VIEW.w / 2, 192, 18, DIM, 'center');
  s.draft.forEach((u, i) => {
    const x = 190 + i * 310, y = 250, w = 280, h = 240;
    const hot = ui.hoverCard === i;
    rr(ctx, x, y, w, h, 16);
    ctx.fillStyle = hot ? '#24365e' : '#16213c'; ctx.fill();
    ctx.strokeStyle = hot ? '#ffd166' : '#4cc9f0'; ctx.lineWidth = hot ? 4 : 2; ctx.stroke();
    text(ctx, ['◆', '▲', '●'][i], x + w / 2, y + 52, 44, '#ffd166', 'center', '800');
    text(ctx, u.name, x + w / 2, y + 112, 23, '#ffffff', 'center', '800');
    wrap(ctx, u.text, x + w / 2, y + 152, w - 44, 17, DIM);
    text(ctx, 'Press ' + (i + 1) + ' or click', x + w / 2, y + h - 28, 14, DIM, 'center');
  });
}

function wrap(ctx, str, cx, y, maxW, size, color) {
  ctx.font = '600 ' + size + 'px system-ui, sans-serif';
  const words = str.split(' '); let line = '', ly = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { text(ctx, line, cx, ly, size, color, 'center'); ly += size + 6; line = w; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, cx, ly, size, color, 'center');
}

function drawEnd(ctx, s) {
  ctx.fillStyle = 'rgba(5,8,20,0.66)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const won = s.phase === 'campaignWon';
  text(ctx, won ? '📡 ALL 5 SPIRES SING' : 'THE SIGNAL DIES', VIEW.w / 2, 250, 52, won ? '#7bf1a8' : '#ff5964', 'center', '800');
  text(ctx, s.message, VIEW.w / 2, 308, 21, INK, 'center');
  text(ctx, 'Maps cleared ' + s.campaign.wins + '/5 · upgrades ' + s.campaign.upgrades.length +
    ' · damage dealt ' + s.stats.dealt + ' · towers tuned ' + s.stats.tuned, VIEW.w / 2, 352, 18, DIM, 'center');
  rr(ctx, VIEW.w / 2 - 150, 400, 300, 56, 12);
  ctx.fillStyle = '#b5179e'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke();
  text(ctx, 'NEW CAMPAIGN (R)', VIEW.w / 2, 428, 20, '#ffffff', 'center', '800');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(5,8,20,0.78)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  rr(ctx, 290, 110, 700, 500, 16); ctx.fillStyle = '#101a30'; ctx.fill();
  ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HOW TO PLAY', 640, 150, 32, '#ffffff', 'center', '800');
  const lines = [
    'Goal: tune every signal tower (stand beside it, click it) or rout the enemy, by turn 12.',
    'Each crew member moves once (blue tiles) and acts once: attack (red ring),',
    'tune a tower, or use their ability. Tab cycles crew, E ends the turn.',
    'Enemy intent is printed on the board: ⚔ attack, ➜ advance, ◎ drain, ✕ jammed.',
    'High ground +1 damage · scrub cover -1 taken · rocks block shots.',
    'A tuned tower links crew within 3 tiles: +1 damage, shown as a green dashed line.',
    'Interference (~) is impassable and cuts the signal link.',
    'Hover an enemy in range to preview exact damage and the counterattack.',
    'Relay & Bulwark melee shoves enemies 1 tile; blocked shove crashes for +2.',
    'Tuned tower charge 2+ : press P (or click it) to PULSE — 3 damage, radius 2, once/turn.',
    'Reinforcements arrive turn 7 from the east — the header counts them down. U undoes a move.',
    'Clear a map, draft 1 of 3 upgrades, keep them for the rest of the 5-map campaign.',
    'Keys: 1-4 select crew · arrows/WASD cursor · Enter confirm · Esc cancel · H help · R restart.',
  ];
  lines.forEach((l, i) => text(ctx, l, 640, 205 + i * 36, 17.5, INK, 'center'));
}

function truncate(ctx, str, maxW, size) {
  ctx.font = '600 ' + size + 'px system-ui, sans-serif';
  if (ctx.measureText(str).width <= maxW) return str;
  while (str.length && ctx.measureText(str + '…').width > maxW) str = str.slice(0, -1);
  return str + '…';
}
