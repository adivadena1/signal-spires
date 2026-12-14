// Signal Spires — unit classes, terrain, the 5-map campaign and the upgrade pool.
// Title promise, kept honest: 5 maps, 4 crew, 3 upgrade choices after every map.

export const COLS = 11;
export const ROWS = 7;
export const TURN_LIMIT = 12;

export const HEROES = [
  { key: 'relay',   name: 'Relay',   role: 'Runner',  hp: 15, move: 4, range: 1, dmg: 5, color: '#ffd166',
    ability: 'Overclock', abilityText: 'Adjacent ally gains +2 move this turn', cooldown: 2 },
  { key: 'jammer',  name: 'Jammer',  role: 'Disruptor', hp: 11, move: 3, range: 3, dmg: 3, color: '#c77dff',
    ability: 'Static Burst', abilityText: 'Enemy in range 3 skips its next action', cooldown: 3 },
  { key: 'spotter', name: 'Spotter', role: 'Marksman', hp: 10, move: 3, range: 4, dmg: 4, color: '#4cc9f0',
    ability: 'Paint Target', abilityText: 'Enemy in range 4 takes +2 damage from every hit', cooldown: 2 },
  { key: 'bulwark', name: 'Bulwark', role: 'Anchor',  hp: 21, move: 2, range: 1, dmg: 6, color: '#80ed99',
    ability: 'Aegis Field', abilityText: 'Self and adjacent allies gain 4 shield', cooldown: 3 },
];

export const ENEMIES = {
  hound:  { name: 'Hound', hp: 8,  move: 4, range: 1, dmg: 3, color: '#ff6b6b' },
  lancer: { name: 'Lancer',   hp: 10, move: 3, range: 2, dmg: 4, color: '#f4845f' },
  siphon: { name: 'Siphon',       hp: 12, move: 2, range: 3, dmg: 3, color: '#e5484d' },
  brute:  { name: 'Brute', hp: 24, move: 2, range: 1, dmg: 7, color: '#d00000' },
};

// Terrain legend in map rows: . plain, ^ high ground (+1 dmg dealt), s scrub (cover, -1 dmg taken),
// # rock (impassable, blocks shots), ~ interference (impassable, kills signal link), T signal tower.
export const TERRAIN = {
  '.': { name: 'Open ground', passable: true },
  '^': { name: 'High ground', passable: true, dmgBonus: 1 },
  's': { name: 'Scrub cover', passable: true, cover: 1 },
  '#': { name: 'Rock', passable: false, blocksShot: true },
  '~': { name: 'Interference', passable: false },
  'T': { name: 'Signal tower', passable: false },
};

export const MAPS = [
  { name: 'Map 1 · First Light Ridge', brief: 'Tune both towers or rout the pack. High ground hits harder.',
    rows: [
      '....^...s..',
      '.s....#....',
      '...T....T..',
      '....ss.....',
      '..#....^...',
      '.....s...s.',
      '.s....#....',
    ],
    heroes: [[1, 5], [2, 6], [0, 3], [1, 2]],
    foes: [['hound', 8, 1], ['hound', 9, 4], ['lancer', 7, 3], ['hound', 10, 6]] },
  { name: 'Map 2 · Scrubwire Flats', brief: 'Scrub cover blunts every hit. Siphons drain your towers — jam them.',
    rows: [
      '.ss....ss..',
      '....##.....',
      '.T..ss...T.',
      '....~~.....',
      '..s.~~..s..',
      '.....##....',
      '.ss....^...',
    ],
    heroes: [[0, 6], [1, 5], [0, 2], [2, 6]],
    foes: [['hound', 9, 0], ['siphon', 8, 3], ['lancer', 10, 5], ['hound', 7, 6], ['hound', 10, 1]] },
  { name: 'Map 3 · The Broken Relay', brief: 'Three towers, one interference wall. Signal links add +1 damage.',
    rows: [
      '...^.~..s..',
      '.s...~.....',
      '..T..~..T..',
      '.....~.....',
      '.#...~...#.',
      '....s~..^..',
      '..T....s...',
    ],
    heroes: [[2, 4], [0, 5], [1, 1], [2, 3]],
    foes: [['lancer', 9, 2], ['hound', 8, 5], ['siphon', 10, 3], ['hound', 7, 0], ['lancer', 10, 6], ['hound', 6, 4]] },
  { name: 'Map 4 · Dead-Air Canyon', brief: 'Rocks block shots. Paint a target, then focus it down together.',
    rows: [
      '..#....#...',
      '.s..^^...s.',
      '....##..T..',
      '.T......#..',
      '...##......',
      '.s..^^..s..',
      '..#....#...',
    ],
    heroes: [[0, 3], [1, 5], [0, 1], [2, 3]],
    foes: [['brute', 9, 3], ['lancer', 8, 1], ['lancer', 8, 5], ['hound', 10, 0], ['hound', 10, 6], ['siphon', 7, 3]] },
  { name: 'Map 5 · The Last Spire', brief: 'Hold every tower before turn 12. The Brute guards the summit.',
    rows: [
      's...^....s.',
      '...#...#...',
      '.T...T...T.',
      '....sss....',
      '..#.....#..',
      '.s..^^^..s.',
      '....s.s....',
    ],
    heroes: [[1, 6], [2, 5], [0, 4], [3, 6]],
    foes: [['brute', 5, 1], ['siphon', 9, 3], ['lancer', 8, 0], ['lancer', 8, 6], ['hound', 10, 2], ['hound', 10, 4], ['hound', 6, 3]] },
];

export const UPGRADES = [
  { key: 'plating',  name: 'Hardened Plating', text: 'Every crew member +4 max HP, healed 4' },
  { key: 'boots',    name: 'Trail Boots',      text: 'Every crew member +1 move' },
  { key: 'amplifier',name: 'Signal Amplifier', text: 'Tower signal link grants +2 damage instead of +1' },
  { key: 'capacitor',name: 'Capacitor Bank',   text: 'Abilities recharge 1 turn faster (min 1)' },
  { key: 'scope',    name: 'Long Scope',       text: 'Jammer and Spotter +1 range' },
  { key: 'medkit',   name: 'Field Medkit',     text: 'Heal the whole crew to full between maps' },
];
