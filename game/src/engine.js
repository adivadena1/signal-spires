// Signal Spires — battle state, movement, damage maths, enemy intent and AI.
// Pure logic, no DOM: the same functions drive the canvas game and the node tests.
import { COLS, ROWS, TURN_LIMIT, HEROES, ENEMIES, MAPS, TERRAIN, UPGRADES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

let nextId = 1;
function makeUnit(kind, spec, x, y, side) {
  return { id: nextId++, kind, side, name: spec.name, role: spec.role || '', x, y,
    hp: spec.hp, maxHp: spec.hp, move: spec.move, range: spec.range, dmg: spec.dmg,
    color: spec.color, ability: spec.ability || '', abilityText: spec.abilityText || '',
    cooldownMax: spec.cooldown || 0, cooldown: 0, shield: 0, marked: false, jammed: false,
    moved: false, acted: false, bonusMove: 0, flash: 0 };
}

export function newCampaign() {
  return { mapIndex: 0, upgrades: [], wins: 0, stats: { dealt: 0, taken: 0, tuned: 0 } };
}

export function startMap(campaign) {
  const map = MAPS[campaign.mapIndex];
  const state = {
    campaign, map, turn: 1, phase: 'player', // player | enemy | won | lost | draft | campaignWon
    tiles: map.rows.map((r) => r.split('')),
    towers: [], units: [], log: [], selectedId: null, hover: null, cursor: { x: 1, y: 3 },
    floaters: [], beams: [], shake: 0, message: map.brief, draft: null,
    pulseUsed: false, reinforced: false, lastMove: null,
    stats: campaign.stats || (campaign.stats = { dealt: 0, taken: 0, tuned: 0 }), // cumulative across the campaign
  };
  map.rows.forEach((row, y) => row.split('').forEach((t, x) => {
    if (t === 'T') state.towers.push({ x, y, owner: null, charge: 0 });
  }));
  HEROES.forEach((spec, i) => {
    const u = makeUnit(spec.key, spec, map.heroes[i][0], map.heroes[i][1], 'hero');
    applyUpgrades(u, campaign);
    state.units.push(u);
  });
  map.foes.forEach(([kind, x, y]) => state.units.push(makeUnit(kind, ENEMIES[kind], x, y, 'enemy')));
  state.selectedId = state.units[0].id;
  planIntents(state);
  log(state, map.name + ' — tune ' + state.towers.length + ' towers or rout ' + map.foes.length + ' enemies by turn ' + TURN_LIMIT + '.');
  return state;
}

function applyUpgrades(u, campaign) {
  for (const k of campaign.upgrades) {
    if (k === 'plating') { u.maxHp += 4; u.hp += 4; }
    if (k === 'boots') u.move += 1;
    if (k === 'capacitor') u.cooldownMax = Math.max(1, u.cooldownMax - 1);
    if (k === 'scope' && (u.kind === 'jammer' || u.kind === 'spotter')) u.range += 1;
  }
}

export const heroes = (s) => s.units.filter((u) => u.side === 'hero' && u.hp > 0);
export const enemies = (s) => s.units.filter((u) => u.side === 'enemy' && u.hp > 0);
export const unitAt = (s, x, y) => s.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
export const selected = (s) => s.units.find((u) => u.id === s.selectedId) || null;
export function log(s, text) { s.log.unshift(text); s.log = s.log.slice(0, 6); }

// BFS movement range; returns Map key -> {x,y,cost,prev}
export function moveRange(s, unit) {
  const budget = unit.move + unit.bonusMove;
  const seen = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.cost >= budget) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy, k = key(x, y);
      if (!inBounds(x, y) || seen.has(k)) continue;
      if (!TERRAIN[s.tiles[y][x]].passable) continue;
      const occ = unitAt(s, x, y);
      if (occ && occ.id !== unit.id) continue;
      seen.set(k, { x, y, cost: cur.cost + 1, prev: key(cur.x, cur.y) });
      queue.push({ x, y, cost: cur.cost + 1 });
    }
  }
  return seen;
}

export function pathTo(range, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && range.has(k)) { const n = range.get(k); path.unshift({ x: n.x, y: n.y }); k = n.prev; }
  return path;
}

// Straight-ish shot check: rocks on the Bresenham line block the shot.
export function lineBlocked(s, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy, guard = 0;
  while (!(x === b.x && y === b.y) && guard++ < 40) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === b.x && y === b.y) break;
    if (TERRAIN[s.tiles[y][x]].blocksShot) return true;
  }
  return false;
}

export function signalLinked(s, unit) {
  if (unit.side !== 'hero') return false;
  return s.towers.some((t) => t.owner === 'hero' && dist(t, unit) <= 3 &&
    !lineHasInterference(s, t, unit));
}
function lineHasInterference(s, a, b) {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(a.x + (b.x - a.x) * i / steps);
    const y = Math.round(a.y + (b.y - a.y) * i / steps);
    if (s.tiles[y][x] === '~') return true;
  }
  return false;
}

// Full damage breakdown so the preview panel can show its working.
export function damagePreview(s, attacker, defender) {
  const parts = [{ label: attacker.name + ' base', value: attacker.dmg }];
  if (s.tiles[attacker.y][attacker.x] === '^') parts.push({ label: 'High ground', value: 1 });
  if (signalLinked(s, attacker)) {
    const amp = s.campaign.upgrades.includes('amplifier') ? 2 : 1;
    parts.push({ label: 'Signal link', value: amp });
  }
  if (defender.marked) parts.push({ label: 'Painted target', value: 2 });
  if (s.tiles[defender.y][defender.x] === 's') parts.push({ label: 'Scrub cover', value: -1 });
  const total = Math.max(1, parts.reduce((n, p) => n + p.value, 0));
  // Melee knockback: Relay/Bulwark shove the defender one tile; a blocked shove crashes for +2.
  let knock = null;
  if (attacker.side === 'hero' && attacker.range === 1 && dist(attacker, defender) === 1) {
    const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
    const tx = defender.x + dx, ty = defender.y + dy;
    const blocked = !inBounds(tx, ty) || !TERRAIN[s.tiles[ty][tx]].passable || !!unitAt(s, tx, ty);
    knock = { x: tx, y: ty, blocked, crash: blocked ? 2 : 0 };
    if (blocked) parts.push({ label: 'Crash into obstacle', value: 2 });
  }
  const grand = total + (knock ? knock.crash : 0);
  // Counter is exact post-shove: a clean shove out of defender range dodges it entirely.
  const postShove = knock && !knock.blocked ? knock : defender;
  const counter = defender.hp > grand && dist(attacker, postShove) <= defender.range &&
    !lineBlocked(s, postShove, attacker)
    ? Math.max(1, Math.floor(defender.dmg / 2)) : 0;
  return { parts, total: grand, counter, knock, kills: grand >= defender.hp + defender.shield };
}

export function applyDamage(s, attacker, defender, amount) {
  const soaked = Math.min(defender.shield, amount);
  defender.shield -= soaked;
  const dealt = amount - soaked;
  defender.hp -= dealt;
  defender.flash = 1;
  s.floaters.push({ x: defender.x, y: defender.y, text: '-' + amount, color: defender.side === 'hero' ? '#ff8fa3' : '#ffe066', life: 1 });
  if (attacker && attacker.side === 'hero') s.stats.dealt += amount;
  if (defender.side === 'hero') s.stats.taken += amount;
  if (defender.hp <= 0) {
    defender.hp = 0;
    s.floaters.push({ x: defender.x, y: defender.y, text: 'DOWN', color: '#ffffff', life: 1.4 });
    log(s, defender.name + ' is down.');
  }
  return dealt;
}

export function attack(s, attacker, defender) {
  const preview = damagePreview(s, attacker, defender);
  s.beams.push({ x1: attacker.x, y1: attacker.y, x2: defender.x, y2: defender.y, color: attacker.color, life: 0.35 });
  applyDamage(s, attacker, defender, preview.total);
  log(s, attacker.name + ' hits ' + defender.name + ' for ' + preview.total + '.');
  if (preview.knock && defender.hp > 0 && !preview.knock.blocked) {
    defender.x = preview.knock.x; defender.y = preview.knock.y;
    s.floaters.push({ x: defender.x, y: defender.y, text: 'SHOVED', color: '#ffd166', life: 1.2 });
    log(s, attacker.name + ' shoves ' + defender.name + ' back a tile.');
  } else if (preview.knock && preview.knock.blocked && defender.hp > 0) {
    log(s, defender.name + ' crashes into the obstacle (+2).');
  }
  if (preview.counter > 0 && defender.hp > 0 && dist(attacker, defender) <= defender.range) {
    applyDamage(s, defender, attacker, preview.counter);
    log(s, defender.name + ' counters for ' + preview.counter + '.');
  }
  attacker.acted = true;
  checkEnd(s);
  return preview;
}

export function tuneTower(s, hero, tower) {
  tower.owner = 'hero';
  tower.charge = 1;
  hero.acted = true;
  s.stats.tuned++;
  s.floaters.push({ x: tower.x, y: tower.y, text: 'TUNED', color: '#7bf1a8', life: 1.4 });
  log(s, hero.name + ' tunes a signal tower (' + s.towers.filter((t) => t.owner === 'hero').length + '/' + s.towers.length + ').');
  checkEnd(s);
}

export function useAbility(s, hero, target) {
  hero.cooldown = hero.cooldownMax;
  hero.acted = true;
  if (hero.kind === 'relay' && target) { target.bonusMove += 2; target.moved = false; log(s, 'Overclock: ' + target.name + ' +2 move.'); }
  if (hero.kind === 'jammer' && target) { target.jammed = true; log(s, 'Static Burst jams ' + target.name + ' — it will skip its action.'); }
  if (hero.kind === 'spotter' && target) { target.marked = true; log(s, 'Paint Target: ' + target.name + ' takes +2 from every hit.'); }
  if (hero.kind === 'bulwark') {
    for (const ally of heroes(s)) if (dist(ally, hero) <= 1) ally.shield += 4;
    log(s, 'Aegis Field: nearby crew +4 shield.');
  }
  planIntents(s);
}

// Tower Pulse: a tuned tower with charge >= 2 can discharge once per turn,
// dealing 3 to every enemy within 2 tiles; charge falls back to 1.
export function pulseReady(s) {
  return s.towers.filter((t) => t.owner === 'hero' && t.charge >= 2)
    .sort((a, b) => b.charge - a.charge)[0] || null;
}
export function towerPulse(s) {
  const t = pulseReady(s);
  if (!t || s.pulseUsed || s.phase !== 'player') return null;
  s.pulseUsed = true; t.charge = 1;
  const hit = enemies(s).filter((e) => dist(e, t) <= 2);
  for (const e of hit) {
    s.beams.push({ x1: t.x, y1: t.y, x2: e.x, y2: e.y, color: '#7bf1a8', life: 0.45 });
    applyDamage(s, null, e, 3);
  }
  s.floaters.push({ x: t.x, y: t.y, text: 'PULSE!', color: '#7bf1a8', life: 1.5 });
  s.stats.dealt += 3 * hit.length;
  log(s, 'Tower pulse hits ' + hit.length + ' enemies for 3.');
  planIntents(s); checkEnd(s);
  return hit.length;
}

// Undo the last move, only before that crew member acts.
export function undoMove(s) {
  const m = s.lastMove;
  if (!m || s.phase !== 'player') return false;
  const u = s.units.find((v) => v.id === m.id);
  if (!u || u.acted || unitAt(s, m.x, m.y)) return false;
  u.x = m.x; u.y = m.y; u.moved = false; s.lastMove = null; s.selectedId = u.id;
  log(s, u.name + ' steps back (move undone).');
  planIntents(s);
  return true;
}

export const REINFORCE_TURN = 7;
function spawnReinforcements(s) {
  let spawned = 0;
  for (const [x, y] of [[10, 0], [10, 6], [9, 0], [9, 6], [10, 3]]) {
    if (spawned >= 2) break;
    if (!TERRAIN[s.tiles[y][x]].passable || unitAt(s, x, y)) continue;
    s.units.push(makeUnit('hound', ENEMIES.hound, x, y, 'enemy'));
    spawned++;
  }
  if (spawned) log(s, 'Reinforcements! ' + spawned + ' Hounds arrive from the east.');
  return spawned;
}

// Enemy intent, recomputed whenever the board changes: what each enemy will do next,
// shown with an icon and a dashed line so the player can plan around it.
export function planIntents(s) {
  for (const e of enemies(s)) {
    if (e.jammed) { e.intent = { type: 'jammed', text: 'JAMMED — skips action' }; continue; }
    const targets = heroes(s).filter((h) => dist(e, h) <= e.move + e.range && !lineBlocked(s, e, h));
    targets.sort((a, b) => (a.hp + a.shield) - (b.hp + b.shield));
    if (e.kind === 'siphon') {
      const tower = s.towers.filter((t) => t.owner === 'hero' && dist(e, t) <= e.move + e.range)
        .sort((a, b) => dist(e, a) - dist(e, b))[0];
      if (tower) { e.intent = { type: 'drain', x: tower.x, y: tower.y, text: 'DRAIN tower charge' }; continue; }
    }
    if (targets.length) {
      const t = targets[0];
      e.intent = { type: 'attack', targetId: t.id, x: t.x, y: t.y,
        text: 'ATTACK ' + t.name + ' for ' + Math.max(1, e.dmg - (s.tiles[t.y][t.x] === 's' ? 1 : 0)) };
    } else {
      const nearest = heroes(s).sort((a, b) => dist(e, a) - dist(e, b))[0];
      e.intent = nearest
        ? { type: 'advance', x: nearest.x, y: nearest.y, text: 'ADVANCE on ' + nearest.name }
        : { type: 'wait', text: 'WAIT' };
    }
  }
}

export function endPlayerTurn(s) {
  if (s.phase !== 'player') return [];
  s.phase = 'enemy';
  const events = [];
  for (const e of enemies(s)) {
    if (s.phase !== 'enemy') break;
    if (e.jammed) { e.jammed = false; events.push(e.name + ' is jammed and skips its action.'); continue; }
    if (e.kind === 'siphon') {
      const tower = s.towers.filter((t) => t.owner === 'hero' && dist(e, t) <= e.range + e.move)
        .sort((a, b) => dist(e, a) - dist(e, b))[0];
      if (tower && dist(e, tower) > e.range) moveToward(s, e, tower);
      if (tower && dist(e, tower) <= e.range) {
        tower.charge = Math.max(0, tower.charge - 1);
        if (tower.charge === 0) tower.owner = null;
        s.beams.push({ x1: e.x, y1: e.y, x2: tower.x, y2: tower.y, color: '#e5484d', life: 0.4 });
        events.push('Siphon drains a tower' + (tower.owner ? '.' : ' — it falls silent!'));
        continue;
      }
    }
    const targets = heroes(s).filter((h) => dist(e, h) <= e.range && !lineBlocked(s, e, h));
    if (!targets.length) {
      const nearest = heroes(s).sort((a, b) => dist(e, a) - dist(e, b))[0];
      if (nearest) moveToward(s, e, nearest);
    }
    const inRange = heroes(s).filter((h) => dist(e, h) <= e.range && !lineBlocked(s, e, h))
      .sort((a, b) => (a.hp + a.shield) - (b.hp + b.shield));
    if (inRange.length) {
      const t = inRange[0];
      const dmg = Math.max(1, e.dmg - (s.tiles[t.y][t.x] === 's' ? 1 : 0));
      s.beams.push({ x1: e.x, y1: e.y, x2: t.x, y2: t.y, color: e.color, life: 0.35 });
      applyDamage(s, e, t, dmg);
      events.push(e.name + ' hits ' + t.name + ' for ' + dmg + '.');
    }
    checkEnd(s);
  }
  events.forEach((t) => log(s, t));
  if (s.phase === 'enemy') {
    s.turn++;
    s.pulseUsed = false; s.lastMove = null;
    if (s.turn === REINFORCE_TURN && !s.reinforced) { s.reinforced = true; spawnReinforcements(s); }
    for (const t of s.towers) if (t.owner === 'hero') t.charge = Math.min(3, t.charge + 1);
    for (const h of heroes(s)) {
      h.moved = false; h.acted = false; h.bonusMove = 0;
      if (h.cooldown > 0) h.cooldown--;
    }
    s.phase = 'player';
    const first = heroes(s).find((h) => !h.acted) || heroes(s)[0];
    if (first) s.selectedId = first.id;
    planIntents(s);
    if (s.turn > TURN_LIMIT) { s.phase = 'lost'; s.message = 'The signal window closed at turn ' + TURN_LIMIT + '.'; }
  }
  return events;
}

function moveToward(s, unit, goal) {
  const range = moveRange(s, unit);
  let best = null, bestScore = Infinity;
  for (const cell of range.values()) {
    if (cell.x === unit.x && cell.y === unit.y) continue;
    const score = dist(cell, goal) * 10 + cell.cost;
    if (score < bestScore) { bestScore = score; best = cell; }
  }
  if (best && dist(best, goal) < dist(unit, goal)) { unit.x = best.x; unit.y = best.y; }
}

export function checkEnd(s) {
  if (s.phase === 'won' || s.phase === 'lost' || s.phase === 'draft' || s.phase === 'campaignWon') return;
  const allTowers = s.towers.every((t) => t.owner === 'hero');
  if (allTowers || enemies(s).length === 0) {
    s.campaign.wins++;
    if (s.campaign.mapIndex >= MAPS.length - 1) {
      s.phase = 'campaignWon';
      s.message = 'Every spire sings. The valley hears you again.';
    } else {
      s.phase = 'draft';
      s.draft = draftChoices(s.campaign);
      s.message = 'Map cleared in ' + s.turn + ' turns. Choose 1 of 3 upgrades.';
    }
    log(s, allTowers ? 'All towers tuned — map won.' : 'Enemy routed — map won.');
  } else if (heroes(s).length === 0) {
    s.phase = 'lost';
    s.message = 'The crew is down and the spires fall silent.';
  }
}

export function draftChoices(campaign) {
  const pool = UPGRADES.filter((u) => u.key === 'medkit' || !campaign.upgrades.includes(u.key));
  const start = (campaign.mapIndex * 2 + campaign.wins) % pool.length;
  return [0, 1, 2].map((i) => pool[(start + i * 2) % pool.length])
    .filter((u, i, arr) => arr.indexOf(u) === i);
}

export function chooseUpgrade(s, upgrade) {
  s.campaign.upgrades.push(upgrade.key);
  s.campaign.mapIndex++;
  return startMap(s.campaign);
}
