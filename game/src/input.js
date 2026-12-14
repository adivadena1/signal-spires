// Signal Spires — mouse and keyboard input, translated into engine actions.
import { BOARD, BUTTONS, VIEW } from './render.js';
import { COLS, ROWS } from './data.js';
import { heroes, enemies, selected, unitAt, moveRange, pathTo, dist, lineBlocked,
  attack, tuneTower, useAbility, endPlayerTurn, chooseUpgrade, planIntents, log, towerPulse, undoMove } from './engine.js';
import { sounds } from './audio.js';

export function makeInput(canvas, game) {
  const ui = { hover: null, hoverCard: -1, abilityMode: false, help: false };
  const toView = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * VIEW.w / r.width, y: (ev.clientY - r.top) * VIEW.h / r.height };
  };
  const toTile = (p) => {
    const x = Math.floor((p.x - BOARD.x) / BOARD.tile);
    const y = Math.floor((p.y - BOARD.y) / BOARD.tile);
    return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
  };
  const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

  function afterAction() {
    const s = game.state;
    planIntents(s);
    if (s.phase === 'draft' || s.phase === 'campaignWon') sounds.win();
    const next = heroes(s).find((h) => !h.acted);
    if (next && selected(s)?.acted) s.selectedId = next.id;
    game.save();
  }

  function clickTile(tile) {
    const s = game.state;
    if (s.phase !== 'player' || !tile) return;
    s.cursor = tile;
    const sel = selected(s);
    const unit = unitAt(s, tile.x, tile.y);
    const tower = s.towers.find((t) => t.x === tile.x && t.y === tile.y);
    if (ui.abilityMode && sel && !sel.acted && sel.cooldown === 0) {
      const target = sel.kind === 'relay'
        ? (unit && unit.side === 'hero' && dist(sel, unit) <= 1 ? unit : null)
        : (unit && unit.side === 'enemy' && dist(sel, unit) <= (sel.kind === 'jammer' ? 3 : 4) ? unit : null);
      if (target) { useAbility(s, sel, target); ui.abilityMode = false; sounds.ability(); afterAction(); return; }
      ui.abilityMode = false;
    }
    if (unit && unit.side === 'hero') { s.selectedId = unit.id; sounds.move(); return; }
    if (tower && tower.owner === 'hero' && tower.charge >= 2 && !s.pulseUsed) {
      if (towerPulse(s) !== null) { s.shake = 0.7; sounds.ability(); afterAction(); return; }
    }
    if (!sel || sel.acted) return;
    if (tower && tower.owner !== 'hero' && dist(sel, tower) === 1) {
      tuneTower(s, sel, tower); sounds.tune(); afterAction(); return;
    }
    if (unit && unit.side === 'enemy' && dist(sel, unit) <= sel.range && !lineBlocked(s, sel, unit)) {
      attack(s, sel, unit); s.shake = 0.6; sounds.hit(); afterAction(); return;
    }
    if (!sel.moved) {
      const range = moveRange(s, sel);
      const cell = range.get(tile.x + ',' + tile.y);
      if (cell && !(tile.x === sel.x && tile.y === sel.y)) {
        game.animateMove(sel, pathTo(range, tile.x, tile.y));
        s.lastMove = { id: sel.id, x: sel.x, y: sel.y };
        sel.x = tile.x; sel.y = tile.y; sel.moved = true;
        sounds.move(); planIntents(s); game.save();
      }
    }
  }

  canvas.addEventListener('mousemove', (ev) => {
    const p = toView(ev);
    ui.hover = toTile(p);
    ui.hoverCard = -1;
    if (game.state.phase === 'draft') {
      game.state.draft.forEach((u, i) => {
        if (inRect(p, { x: 190 + i * 310, y: 250, w: 280, h: 240 })) ui.hoverCard = i;
      });
    }
  });
  canvas.addEventListener('click', (ev) => {
    const p = toView(ev);
    const s = game.state;
    if (s.phase === 'draft') {
      if (ui.hoverCard >= 0) { game.state = chooseUpgrade(s, s.draft[ui.hoverCard]); sounds.tune(); game.save(); }
      return;
    }
    if (s.phase === 'campaignWon' || s.phase === 'lost') {
      if (inRect(p, { x: VIEW.w / 2 - 150, y: 400, w: 300, h: 56 })) game.restart();
      return;
    }
    if (inRect(p, BUTTONS.endTurn)) { endTurn(); return; }
    if (inRect(p, BUTTONS.ability)) { pressAbility(); return; }
    clickTile(toTile(p));
  });

  function pressAbility() {
    const s = game.state, sel = selected(s);
    if (!sel || sel.acted || sel.cooldown > 0 || s.phase !== 'player') return;
    if (sel.kind === 'bulwark') { useAbility(s, sel, null); sounds.ability(); afterAction(); }
    else { ui.abilityMode = !ui.abilityMode; log(s, sel.ability + ': click a highlighted target.'); }
  }
  function endTurn() {
    const s = game.state;
    if (s.phase !== 'player') return;
    ui.abilityMode = false;
    endPlayerTurn(s);
    sounds.turn();
    if (s.phase === 'draft' || s.phase === 'campaignWon') sounds.win();
    game.save();
  }

  window.addEventListener('keydown', (ev) => {
    const s = game.state;
    const k = ev.key.toLowerCase();
    if (k === 'h') { ui.help = !ui.help; return; }
    if (k === 'r' && (s.phase === 'campaignWon' || s.phase === 'lost')) { game.restart(); return; }
    if (s.phase === 'draft' && ['1', '2', '3'].includes(k)) {
      const u = s.draft[Number(k) - 1];
      if (u) { game.state = chooseUpgrade(s, u); sounds.tune(); game.save(); }
      return;
    }
    if (s.phase !== 'player') return;
    if (k === 'e') endTurn();
    else if (k === 'p') { if (towerPulse(s) !== null) { s.shake = 0.7; sounds.ability(); afterAction(); } }
    else if (k === 'u') { if (undoMove(s)) { sounds.move(); game.save(); } }
    else if (k === 'tab') {
      ev.preventDefault();
      const ready = heroes(s).filter((h) => !h.acted);
      if (ready.length) {
        const i = ready.findIndex((h) => h.id === s.selectedId);
        s.selectedId = ready[(i + 1) % ready.length].id;
      }
    } else if (['1', '2', '3', '4'].includes(k)) {
      const h = heroes(s)[Number(k) - 1];
      if (h) s.selectedId = h.id;
    } else if (k === ' ') { ev.preventDefault(); pressAbility(); }
    else if (k === 'escape') ui.abilityMode = false;
    else if (k === 'enter') clickTile(s.cursor);
    else {
      const d = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
        arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
      if (d) {
        ev.preventDefault();
        s.cursor = { x: Math.min(COLS - 1, Math.max(0, s.cursor.x + d[0])),
                     y: Math.min(ROWS - 1, Math.max(0, s.cursor.y + d[1])) };
        ui.hover = s.cursor;
      }
    }
  });
  return ui;
}
