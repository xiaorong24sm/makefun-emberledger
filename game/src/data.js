// EMBERLEDGER data tables — terrain, reshapes, 24 unit types, 12 battles,
export const GRID_W = 10, GRID_H = 8;
// Terrain rows: 'id|name|moveCost|def|cover%|glyph'.
export const TERRAIN = Object.fromEntries([
 'plain|Plain|1|0|0|','forest|Forest|2|1|20|tree',
 'high|High Ground|2|1|0|peak','water|Water|2|0|0|wave',
 'fire|Burning|2|0|0|flame','wall|Wall|99|0|0|block',
 'ley|Ley Tile|1|0|0|rune','gate|Gate|1|1|0|gate',
 'shrine|Shrine|1|1|0|shrine','exit|Exit|1|0|0|exit',
].map((row) => { const [id, name, cost, def, cover, glyph] = row.split('|');
 return [id, { name, cost: +cost, def: +def, cover: +cover, glyph }]; }));
export const CHAR_TERRAIN = { '.': 'plain', f: 'forest', '^': 'high', '~': 'water', '*': 'fire',
 '#': 'wall', L: 'ley', G: 'gate', S: 'shrine', X: 'exit' };
// Reshape verbs: 'id|name|momentumCost|verb|desc'.
export const RESHAPES = [
 'raise|RAISE|3|Raise a wall|Plain/ley becomes a wall: blocks movement and line of sight.',
 'flood|FLOOD|3|Flood a tile|Plain/forest/fire becomes water: slows, douses fire, conducts lightning (+40% hit).',
 'ignite|IGNITE|2|Ignite a tile|Plain/forest becomes burning: 3 damage to anyone standing in it each turn.',
].map((row) => { const [id, name, cost, verb, desc] = row.split('|');
 return { id, name, cost: +cost, verb, desc }; });
export const MOMENTUM_CAP = 10; export const MOMENTUM_START = 4;
// Unit rows (classes + foes): [id, name, hp, atk, def, move, rMin, rMax,
// color, shape, extra, codex]; extra = ability tuple (classes) or ai (foes).
const unitRow = (extra) => ([id, name, hp, atk, def, move, rMin, rMax, color, shape, x, codex]) =>
 ({ id, name, hp, atk, def, move, rMin, rMax, color, shape, codex, ...extra(x) });
export const CLASSES = [
 ['vanguard','Vanguard',26,8,4,4,1,1,'#e8b34b','shield',['Shield Wall',2,'shield',6,0,'Gain a 6-point shield until next turn.'],'Holds the line while the map is rewritten.'],
 ['lancer','Lancer',22,9,3,5,1,1,'#f2762e','spear',['Piercing Charge',3,'pierce',5,3,'Strike every foe in a straight line for 5 damage.'],'Charges along ruled lines, through whoever stands there.'],
 ['archer','Archer',17,8,1,4,2,3,'#7ec850','bow',['Volley',3,'volley',4,3,'Rain arrows on a 3x3 area: 4 damage to every foe inside.'],'Flooded ground makes easy marks for her arrows.'],
 ['pyromancer','Pyromancer',16,9,1,4,1,2,'#e63b2e','flame',['Kindle',1,'ignite',0,3,'Ignite a tile within 3 for only 1 Momentum.'],'Burning tiles are sentences foes must not stand in.'],
 ['hydromancer','Hydromancer',17,8,2,4,1,2,'#3e9be6','drop',['Surge',1,'flood',0,3,'Flood a tile within 3 for only 1 Momentum.'],'Water slows boots and carries lightning.'],
 ['stormcaller','Stormcaller',16,9,1,4,1,3,'#b78ef0','bolt',['Chain Lightning',4,'chain',6,3,'6 damage, arcing to foes beside the target. Double in water.'],'Debts standing in water are collected twice.'],
 ['warden','Warden',24,7,5,3,1,1,'#4fc3a1','tower',['Bulwark',2,'raise',0,2,'Raise a wall within 2 for only 2 Momentum.'],'Raises stone instantly, to great effect.'],
 ['skirmisher','Skirmisher',19,7,2,6,1,1,'#f2d13d','dagger',['Slipstream',2,'dash',3,0,'Dash up to 3 extra tiles. Attacking does not end the turn.'],'Strikes, steps away, strikes again.'],
 ['cleric','Cleric',18,6,2,4,1,2,'#f5f0e1','cross',['Mend',2,'heal',9,3,'Restore 9 HP to an ally within 3.'],'Balances the books of the wounded.'],
 ['geomancer','Geomancer',20,8,3,4,1,2,'#c98a4b','gem',['Quake',4,'quake',4,2,'4 damage and slow to every foe within 2 tiles.'],'Feels the field through her boots, then moves it.'],
 ['duelist','Duelist',20,10,2,5,1,1,'#e65a8a','rapier',['First Blood',2,'duel',6,1,'6 damage, doubled against a foe at full HP.'],'Crosses out the proudest name first.'],
 ['banneret','Banneret',21,7,3,4,1,1,'#5ad0e6','banner',['Rally',0,'rally',3,0,'Gain 3 Momentum. Once per turn, free.'],'The banner stands; payable in Momentum.'],
].map(unitRow((ab) => ({ ability: { name: ab[0], cost: ab[1], kind: ab[2],
 power: ab[3], range: ab[4], desc: ab[5] } })));
// Enemy types: same columns, ai behaviour name in the extra slot.
export const FOES = [
 ['raider','Raider',18,7,2,5,1,1,'#a33b3b','axe','aggressive','Shrine-first rusher. Counter: wall or flood his lane.'],
 ['brute','Brute',34,10,3,3,1,1,'#7a4a2b','maul','aggressive','Slow, enormous. Counter: flood him, focus fire, kite.'],
 ['slinger','Slinger',14,7,1,5,2,3,'#8a8f5a','sling','kite','Kites at range. Counter: flood his footing, close fast.'],
 ['cultist','Ember Cultist',15,8,1,4,1,2,'#c22e4a','flame','igniter','Ignites your formation. Counter: spread out, douse fire.'],
 ['hound','Ash Hound',13,7,0,7,1,1,'#5a5a66','fang','hunter','Hunts the wounded. Counter: screen low-HP allies.'],
 ['golem','Ledger Golem',34,9,5,2,1,1,'#6b7a8f','tower','guard','Guards its post. Counter: bypass it or burn it down.'],
 ['wraith','Ink Wraith',16,9,1,6,1,1,'#3a3f66','ghost','hunter','Ignores forest cover. Counter: walls, not trees.'],
 ['sapper','Sapper',17,6,2,4,1,1,'#96702e','pick','raiser','Raises splitting walls. Counter: rush him early.'],
 ['crossbowman','Crossbowman',16,9,2,4,2,4,'#546e4a','bow','kite','Long range on heights. Counter: break line of sight.'],
 ['shaman','Tide Shaman',17,7,2,4,1,2,'#2e7a8a','drop','support','Mends and floods lanes. Counter: focus him first.'],
 ['revenant','Revenant',24,10,3,5,1,1,'#8f2e5a','rapier','duelist','Duels your strongest. Counter: bait him, gang up.'],
 ['warlord','Ash Warlord',44,11,4,4,1,1,'#1f1f26','crown','boss','Crowned in ash. Counter: flood his lane, spend it all.'],
].map(unitRow((ai) => ({ ai })));
export const ALL_TYPES = [...CLASSES, ...FOES];
export const typeById = (id) => ALL_TYPES.find((t) => t.id === id);
export const typeOf = (unit) => typeById(unit.typeId);

// Campaign rows: [name, objective, par, unlock, brief, map, spawns, foes,
// extra] — map 'row/row/...', spawns 'x,y ...', foes 'id@x,y ...',
// extra 'turnsN startN escortx,y' (any subset) decode below.
export const BATTLES = [
 ['Ashes on the Ledger','rout',5,4,'Rout the raiders. Spend Momentum, redraw the field.','........../.ff....ff./.ff..L..../.~~....~~./.~~..^^.../....^^^^../.f......f./..........','1,7 2,7 3,7 4,7 5,7 6,7','raider@8,1 raider@7,2 slinger@9,0 hound@8,3','start6'],
 ['The Flooded Ford','seize',6,5,'Seize the gate across the river; water slows everyone.','....~~..G./.ff.~~.ff./....~~..../..L.~~.^^./....~~.^^./.ff.~~..../....~~..f./....~~....','0,3 0,4 1,3 1,4 0,2 1,5','raider@7,3 slinger@8,1 cultist@8,5 hound@9,4','start6'],
 ['Shrine of Embers','defend',5,6,'Defend the shrine 5 turns. Stand ON its tiles to block raiders, or raise walls. A foe must hold it through two of your turns.','.f......f./f.ff..ff.f/....##..../.f..SS..f./....SS..../..L....L../.ff....ff./..........','3,5 6,5 4,6 5,6 2,4 7,4','raider@0,0 raider@9,0 hound@0,7 slinger@5,0','turns5 start6'],
 ['Escort the Auditor','escort',7,7,'Escort the Auditor to the exit; keep her alive.','........../.####.ff../......ff../.ff..L..../....####../..~~....../.ff.~~.ffX/..........','0,2 1,2 0,4 1,4 0,5 1,5','raider@5,1 slinger@8,2 hound@6,6 cultist@4,5 raider@8,5 hound@5,3','escort0,3'],
 ['High Ground Audit','rout',6,8,'Crossbowmen hold the heights. Flood, ignite, climb.','..^^..^^../.^^^^^^^../..^^..^^../.ff....ff./....LL..../.~~....~~./........../..f....f..','2,7 4,7 5,7 7,7 3,6 6,6','crossbowman@3,1 crossbowman@6,1 brute@4,2 slinger@1,1 shaman@5,0',''],
 ['The Burning Stacks','survive',7,9,'Survive 7 turns in the burning stacks.','.f.*..*.f./....##..../.*..LL..*./.f......f./....##..../.*..ff..*./........../.f......f.','4,6 5,6 3,6 6,6 4,7 5,7','cultist@1,1 cultist@8,1 brute@0,3 brute@9,3 hound@5,0 wraith@2,0 hound@9,6','turns7'],
 ['Golem Vault','seize',7,10,'Seize the vault gate past the golems.','....##..G./.ff.##.ff./....##..../..L....L../.~~.##.~~./....##..../.f......f./..........','0,7 1,7 2,7 3,7 0,6 1,6','golem@6,3 golem@7,5 sapper@8,2 slinger@9,4 raider@6,6 shaman@8,6',''],
 ['Wraith Margin','rout',6,11,'Ink wraiths hunt the wounded; shelter them behind walls.','.ff....ff./........../..~~..~~../.f..LL..f./..~~..~~../........../.ff....ff./....^^....','3,7 4,7 5,7 6,7 4,6 5,6','wraith@1,1 wraith@8,1 wraith@5,0 revenant@5,2 hound@0,4 revenant@9,4',''],
 ['Floodgate Ledger','seize',7,-1,'Seize the floodgate; conduct the shaman\'s flood back.','....~~..G./.ff.~~..../....~~.^^./..L.~~.^^./....~~..../.ff.~~.ff./....~~..../....~~..L.','0,3 0,4 1,3 1,4 0,2 1,5','shaman@7,2 crossbowman@8,1 brute@7,4 cultist@6,6 slinger@9,5 raider@7,7 hound@6,1',''],
 ['Sapper Lines','defend',7,-1,'Defend the shrine 7 turns. Stand ON shrine tiles to block raiders; flood sapper walls.','........../..f....f../....##..../.f..SS..f./....SS..../..L....L../..f....f../..........','3,5 6,5 4,6 5,6 2,4 7,4','sapper@0,1 sapper@9,1 raider@0,6 raider@9,6 hound@5,0 cultist@5,7 brute@0,2','turns7 start6'],
 ['The Revenant Court','rout',7,-1,'Revenants duel your strongest.','..^....^../.ff.##.ff./....LL..../.~~....~~./....##..../.f......f./..^....^../..........','2,7 4,7 5,7 7,7 3,6 6,6','revenant@2,1 revenant@7,1 wraith@5,0 golem@5,3 shaman@1,3 crossbowman@8,3',''],
 ['Close the Ledger','rout',8,-1,'The Ash Warlord. Red arrows forecast foe attacks: flood his lane, spend every point.','....LL..../.ff.##.ff./..^....^../.~~.GG.~~./....##..../.f..LL..f./..^....^../..........','2,7 4,7 5,7 7,7 3,6 6,6','warlord@6,1 revenant@3,1 revenant@7,1 cultist@1,3 shaman@8,3 golem@6,3 hound@0,5 hound@9,5 slinger@5,0','start6'],
].map(([name, objective, par, unlock, brief, map, spawns, foes, extra]) => {
 const b = { name, objective, par, unlock, brief, map: map.split('/'),
  spawns: spawns.split(' ').map((t) => t.split(',').map(Number)),
  foes: foes.split(' ').map((t) => { const [id, xy] = t.split('@');
   const [x, y] = xy.split(',').map(Number); return [id, x, y]; }) };
 for (const t of extra.split(' ').filter(Boolean)) {
  if (t.startsWith('turns')) b.turns = +t.slice(5);
  else if (t.startsWith('start')) b.startMomentum = +t.slice(5);
  else b.escort = t.slice(6).split(',').map(Number);
 } return b;
});
// Relics: 'id|name|hook|desc' rows — hooks interpreted in sim.js/save.js.
export const RELICS = [
 'ember-seal|Ember Seal|cap+2|Momentum cap +2.',
 'first-entry|First Entry|start+2|Start each battle with +2 Momentum.',
 'cheap-ink|Cheap Ink|reshape-1|Reshapes cost 1 less Momentum (min 1).',
 'floodgate-key|Floodgate Key|flood-1|FLOOD costs 1 less Momentum.',
 'kindling|Dry Kindling|ignite-1|IGNITE costs 1 less Momentum.',
 'masons-rule|Mason\'s Rule|raise-1|RAISE costs 1 less Momentum.',
 'ley-lens|Ley Lens|ley+1|Ley tiles grant +1 extra Momentum.',
 'blood-ledger|Blood Ledger|kill+1|Kills grant +1 extra Momentum.',
 'iron-binding|Iron Binding|def+1|Your whole squad gains +1 DEF.',
 'sharpened-quill|Sharpened Quill|atk+1|Your whole squad gains +1 ATK.',
 'swift-margins|Swift Margins|move+1|Your whole squad gains +1 MOVE.',
 'thick-pages|Thick Pages|hp+4|Your whole squad gains +4 max HP.',
 'forest-pass|Forest Pass|forest-free|Forest costs 1 to enter for your squad.',
 'waders|Waders|water-free|Water costs 1 and never slows your squad.',
 'ember-cloak|Ember Cloak|fire-immune|Your squad takes no burning-tile damage.',
 'high-ledger|High Ledger|high+10|High-ground hit bonus +10% more.',
 'counter-seal|Counter Seal|counter+20|Your counters deal +20% damage.',
 'steady-hand|Steady Hand|hit+5|Your squad gains +5% hit chance.',
 'second-ink|Second Ink|ability-1|Abilities cost 1 less Momentum (min 0).',
 'medics-margin|Medic\'s Margin|heal+4|Healing restores +4 more HP.',
 'storm-rod|Storm Rod|chain+3|Chain Lightning deals +3 damage.',
 'gate-tax|Gate Tax|objective+2|Seizing or defending grants +2 Momentum per turn.',
 'par-ribbon|Par Ribbon|par+1|Par counts as 1 turn longer for stars.',
 'closing-seal|Closing Seal|all+1|+1 ATK, +1 DEF, Momentum cap +1.',
].map((row) => { const [id, name, hook, desc] = row.split('|');
 return { id, name, hook, desc }; });
// Medals: 'name|stat|goal' rows — progress bars in the collection.
export const MEDALS = [
 'First Entry|wins|1','Ledger Open|wins|3','Half Balanced|wins|6',
 'Ledger Closed|wins|12','Rout Master|routs|4','Gate Keeper|seizes|3',
 'Shrine Warden|defends|2','Safe Passage|escorts|1','Endurance|survives|1',
 'Under Par|parWins|3','Par Perfect|parWins|8','Three Stars|stars|12',
 'Star Ledger|stars|24','Flawless Page|flawless|3','No Names Lost|flawless|8',
 'Redrawn|reshapes|10','Cartographer|reshapes|40','Master of Maps|reshapes|100',
 'Flood Warden|floods|10','Arsonist Clerk|ignites|10','Wall Builder|raises|10',
 'Momentum Spent|momentumSpent|50','Big Spender|momentumSpent|150','First Blood|kills|10',
 'Crossed Out|kills|50','Final Audit|kills|120','Counter Signed|counters|10',
 'Field Medic|heals|10','Ley Walker|leyTurns|10','Relic Hunter|relics|6',
 'Relic Vault|relics|16','Codex Scribe|codex|12','Full Codex|codex|24',
 'Daily Auditor|dailies|1','Daily Habit|dailies|5','Endless Margin|endlessWave|5',
].map((row, i) => { const [name, stat, goal] = row.split('|');
 return { id: 'medal-' + i, name, stat, goal: +goal }; });
export const COLLECTION_TOTAL = 24 + 24 + 36; // codex + relics + medals = 84
export const SPEC_LINE = '12 BATTLES · 24 UNIT TYPES · 84 COLLECTION = 24 CODEX + 24 RELICS + 36 MEDALS · DAILY + ENDLESS';
export const TITLE_LINE = 'EMBERLEDGER — Spend Momentum, Redraw the Battlefield';


