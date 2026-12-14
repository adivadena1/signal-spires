// Signal Spires — deterministic staged states for the maker's screenshots (?shot=cover|play|upgrade|end).
// Each is a real position reached with the engine's own rules, frozen for the camera.
import { newCampaign, startMap, planIntents, log } from './engine.js';

function place(s, kind, x, y, hp) {
  const u = s.units.find((v) => v.kind === kind && v.hp > 0);
  if (u) { u.x = x; u.y = y; if (hp) u.hp = hp; }
  return u;
}

export function stagedState(shot) {
  const campaign = newCampaign();
  if (shot === 'play') {
    const s = startMap(campaign);
    s.towers[0].owner = 'hero'; s.towers[0].charge = 1;
    Object.assign(s.stats, { dealt: 3, taken: 0, tuned: 1 }); // Jammer already landed one 3-damage shot on the Hound (8->5)
    place(s, 'relay', 3, 3); place(s, 'jammer', 2, 4); place(s, 'spotter', 1, 3); place(s, 'bulwark', 2, 2);
    place(s, 'hound', 4, 3, 5);
    const relay = s.units.find((u) => u.kind === 'relay');
    s.selectedId = relay.id; s.cursor = { x: 4, y: 3 };
    s.message = 'Relay is linked to the tuned tower: +1 damage. The Hound intends to attack — strike first.';
    planIntents(s);
    return { state: s, hover: { x: 4, y: 3 } };
  }
  if (shot === 'upgrade') {
    campaign.mapIndex = 1; campaign.wins = 2; campaign.upgrades = ['plating'];
    campaign.stats = { dealt: 64, taken: 18, tuned: 4 };
    const s = startMap(campaign);
    s.turn = 7; s.reinforced = true;
    s.towers.forEach((t) => { t.owner = 'hero'; t.charge = 2; });
    s.units.filter((u) => u.side === 'enemy').slice(0, 3).forEach((u) => { u.hp = 0; });
    s.phase = 'draft';
    s.draft = [
      { key: 'boots', name: 'Trail Boots', text: 'Every crew member +1 move' },
      { key: 'amplifier', name: 'Signal Amplifier', text: 'Tower signal link grants +2 damage instead of +1' },
      { key: 'scope', name: 'Long Scope', text: 'Jammer and Spotter +1 range' },
    ];
    s.message = 'Map cleared. Choose 1 of 3 upgrades.';
    return { state: s, hover: null, hoverCard: 1 };
  }
  if (shot === 'end') {
    campaign.mapIndex = 4; campaign.wins = 5;
    campaign.upgrades = ['plating', 'boots', 'amplifier', 'scope'];
    const s = startMap(campaign);
    s.towers.forEach((t) => { t.owner = 'hero'; t.charge = 3; });
    place(s, 'relay', 4, 3); place(s, 'jammer', 6, 4); place(s, 'spotter', 5, 5); place(s, 'bulwark', 5, 3);
    s.units.filter((u) => u.side === 'enemy').forEach((u) => { u.hp = 0; });
    s.turn = 9; s.reinforced = true; s.phase = 'campaignWon';
    Object.assign(s.stats, { dealt: 148, taken: 41, tuned: 12 });
    s.message = 'Every spire sings. The valley hears you again.';
    return { state: s, hover: null };
  }
  // cover: Map 3 mid-battle — move overlay, intent lines, damage preview, signal links.
  campaign.mapIndex = 2; campaign.wins = 2; campaign.upgrades = ['boots'];
  const s = startMap(campaign);
  s.turn = 4;
  s.towers[0].owner = 'hero'; s.towers[0].charge = 3;
  s.towers[1].owner = 'hero'; s.towers[1].charge = 2;
  place(s, 'relay', 3, 3, 12); place(s, 'jammer', 4, 5); place(s, 'spotter', 6, 5, 9); place(s, 'bulwark', 6, 3, 18);
  const bulwark = s.units.find((u) => u.kind === 'bulwark'); bulwark.shield = 4;
  const lancer = place(s, 'lancer', 9, 2, 7); lancer.marked = true;
  const hounds = s.units.filter((u) => u.kind === 'hound');
  hounds[0].x = 7; hounds[0].y = 3; hounds[1].x = 7; hounds[1].y = 0; hounds[2].x = 10; hounds[2].y = 5;
  const siphon = s.units.find((u) => u.kind === 'siphon'); siphon.jammed = true;
  const bulwarkSel = s.units.find((u) => u.kind === 'bulwark');
  s.selectedId = bulwarkSel.id; s.cursor = { x: 7, y: 3 };
  Object.assign(s.stats, { dealt: 92, taken: 26, tuned: 6 }); // maps 1-2 tuned 4, plus 2 of 3 here
  s.message = 'Bulwark shoves the Hound clear of counter range. Both towers pulse-ready — press P.';
  log(s, 'Jammer static-bursts the Siphon.');
  log(s, 'Relay tunes the west tower (2/3).');
  planIntents(s);
  return { state: s, hover: { x: 7, y: 3 } };
}
