# Signal Spires — 5 Maps, 4 Crew, 3 Upgrades

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/adivadena1/signal-spires/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/adivadena1/signal-spires/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game about relighting a valley of signal towers, built for the
make.fun **Best Turn-Based Tactics Game** bounty.

![Cover](screenshots/1-cover.jpg)

## The game

- **5 maps**, each a hand-built 11×7 grid with its own terrain problem: high ground,
  scrub cover, shot-blocking rocks and interference walls that cut your signal.
- **4 crew**, each with a distinct silhouette and ability: Relay (Overclock),
  Jammer (Static Burst), Spotter (Paint Target), Bulwark (Aegis Field).
- **3 upgrade choices** after every cleared map — draft 1 of 3, keep it all campaign.
- Win a map by **tuning every signal tower** (stand beside it and click) or routing
  the enemy, before the 12-turn signal window closes.
- **Enemy intent is printed on the board**: ATK / ADV / DRN / JAM badges with dashed
  lines to the target, and the full list in the side panel.
- **Damage previews show their working**: base + high ground + signal link +
  painted target − scrub cover, plus the counterattack, before you commit.
- A tuned tower **links** crew within 3 tiles for +1 damage (green dashed lines);
  Siphons drain tower charge and can silence a tower again.
- **Melee shoves**: Relay and Bulwark knock enemies back 1 tile — a blocked shove
  **crashes for +2**, and a clean shove can dodge the counterattack. Previewed exactly.
- **Tower Pulse**: a tuned tower at charge 2+ discharges for 3 damage to every enemy
  within 2 tiles, once per turn (`P` or click the tower) — spend charge or save the link.
- **Reinforcements land on turn 7** from the east, counted down in the header from
  turn 1. `U` undoes a move before that crew member acts.

## Controls

Mouse: click a crew member, blue tiles to move, red-ringed enemies to attack,
adjacent towers to tune. Keyboard: `1–4` select crew, `Tab` next crew,
arrows/WASD move the cursor, `Enter` confirm, `Space` ability, `P` tower pulse, `U` undo move, `E` end turn,
`H` help, `Esc` cancel, `R` new campaign after the end screen.

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts        # serves game/ on http://localhost:8080
node tools/test.mjs  # engine tests (movement, damage, intent, AI, draft)
```

## Structure

- `game/src/data.js` — unit classes, terrain, the 5 maps, the upgrade pool
- `game/src/engine.js` — battle state, BFS movement, damage maths, enemy intent and AI (pure, tested)
- `game/src/render.js` — canvas board, silhouettes, overlays, intent lines, panels
- `game/src/input.js` — mouse and keyboard, translated into engine actions
- `game/src/shots.js` — deterministic staged states for the screenshots
- `game/src/audio.js` — WebAudio blips, no audio files
- `main.ts` — hands `game/` + `screenshots/` to the grader with the kit dossier

Original idea, art, names and code. MIT licensed.
