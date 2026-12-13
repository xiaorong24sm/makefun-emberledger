// EMBERLEDGER data tables — terrain, reshapes, 24 unit types, 12 battles,
// 24 relics, 36 medals. Tuple rows keep the tables compact; each table's
// column legend sits directly above it. Numbers here are the spec strip.
export const GRID_W = 10; export const GRID_H = 8;
// Terrain table: [id, name, moveCost, def, cover%, glyph]
export const TERRAIN = Object.fromEntries([
 ['plain','Plain',1,0,0,''],
 ['forest','Forest',2,1,20,'tree'],
 ['high','High Ground',2,1,0,'peak'],
 ['water','Water',2,0,0,'wave'],
 ['fire','Burning',2,0,0,'flame'],
 ['wall','Wall',99,0,0,'block'],
 ['ley','Ley Tile',1,0,0,'rune'],
 ['gate','Gate',1,1,0,'gate'],
 ['shrine','Shrine',1,1,0,'shrine'],
 ['exit','Exit',1,0,0,'exit'],
].map(([id, name, cost, def, cover, glyph]) => [id, { name, cost, def, cover, glyph }]));
export const CHAR_TERRAIN = { '.': 'plain', f: 'forest', '^': 'high', '~': 'water', '*': 'fire',
 '#': 'wall', L: 'ley', G: 'gate', S: 'shrine', X: 'exit' };
// Reshape verbs: [id, name, momentumCost, verb, desc]
export const RESHAPES = [
 ['raise','RAISE',3,'Raise a wall','Plain/ley becomes a wall: blocks movement and line of sight.'],
 ['flood','FLOOD',3,'Flood a tile','Plain/forest/fire becomes water: slows, douses fire, conducts lightning (+40% hit).'],
 ['ignite','IGNITE',2,'Ignite a tile','Plain/forest becomes burning: 3 damage to anyone standing in it each turn.'],
].map(([id, name, cost, verb, desc]) => ({ id, name, cost, verb, desc }));
export const MOMENTUM_CAP = 10; export const MOMENTUM_START = 4;
// Player classes: [id, name, hp, atk, def, move, rMin, rMax, color, shape,
 // [abilityName, cost, kind, power, range, desc], codex]
export const CLASSES = [
 ['vanguard','Vanguard',26,8,4,4,1,1,'#e8b34b','shield',['Shield Wall',2,'shield',6,0,'Gain a 6-point shield until next turn.'],'Hold the line while the map is rewritten around them.'],
 ['lancer','Lancer',22,9,3,5,1,1,'#f2762e','spear',['Piercing Charge',3,'pierce',5,3,'Strike every foe in a straight line for 5 damage.'],'Charges along the ruled lines, through whoever stands on them.'],
 ['archer','Archer',17,8,1,4,2,3,'#7ec850','bow',['Volley',3,'volley',4,3,'Rain arrows on a 3x3 area: 4 damage to every foe inside.'],'Reads wind and water; flooded ground makes easy marks.'],
 ['pyromancer','Pyromancer',16,9,1,4,1,2,'#e63b2e','flame',['Kindle',1,'ignite',0,3,'Ignite a tile within 3 for only 1 Momentum.'],'Writes in ember ink; burning tiles are sentences foes must not stand in.'],
 ['hydromancer','Hydromancer',17,8,2,4,1,2,'#3e9be6','drop',['Surge',1,'flood',0,3,'Flood a tile within 3 for only 1 Momentum.'],'Turns dry pages wet; water slows boots and carries lightning.'],
 ['stormcaller','Stormcaller',16,9,1,4,1,3,'#b78ef0','bolt',['Chain Lightning',4,'chain',6,3,'6 damage, arcing to foes beside the target. Double in water.'],'Audits the sky. Debts standing in water are collected twice.'],
 ['warden','Warden',24,7,5,3,1,1,'#4fc3a1','tower',['Bulwark',2,'raise',0,2,'Raise a wall within 2 for only 2 Momentum.'],'Raises stone instantly, and to great effect.'],
 ['skirmisher','Skirmisher',19,7,2,6,1,1,'#f2d13d','dagger',['Slipstream',2,'dash',3,0,'Dash up to 3 extra tiles. Attacking does not end the turn.'],'Never where the ledger says. Strikes, steps away, strikes again.'],
 ['cleric','Cleric',18,6,2,4,1,2,'#f5f0e1','cross',['Mend',2,'heal',9,3,'Restore 9 HP to an ally within 3.'],'Balances the books of the wounded, one entry at a time.'],
 ['geomancer','Geomancer',20,8,3,4,1,2,'#c98a4b','gem',['Quake',4,'quake',4,2,'4 damage and slow to every foe within 2 tiles.'],'Feels the battlefield through her boots, then moves it.'],
 ['duelist','Duelist',20,10,2,5,1,1,'#e65a8a','rapier',['First Blood',2,'duel',6,1,'6 damage, doubled against a foe at full HP.'],'Challenges the proudest name and crosses it out first.'],
 ['banneret','Banneret',21,7,3,4,1,1,'#5ad0e6','banner',['Rally',0,'rally',3,0,'Gain 3 Momentum. Once per turn, free.'],'The banner is proof the company stands, payable in Momentum.'],
].map(([id, name, hp, atk, def, move, rMin, rMax, color, shape, ab, codex]) => ({ id, name, hp, atk, def,
 move, rMin, rMax, color, shape, codex,
 ability: { name: ab[0], cost: ab[1], kind: ab[2], power: ab[3], range: ab[4], desc: ab[5] } }));
// Enemy types: same columns, with ai behaviour name instead of the ability tuple.
export const FOES = [
 ['raider','Raider',18,7,2,5,1,1,'#a33b3b','axe','aggressive','Burns ledgers for warmth; rushes the nearest name.'],
 ['brute','Brute',34,10,3,3,1,1,'#7a4a2b','maul','aggressive','A walking overdue notice: slow, enormous, unignorable.'],
 ['slinger','Slinger',14,7,1,5,2,3,'#8a8f5a','sling','kite','Keeps his distance; flood his footing and he slows.'],
 ['cultist','Ember Cultist',15,8,1,4,1,2,'#c22e4a','flame','igniter','Sets the ground alight under your formation.'],
 ['hound','Ash Hound',13,7,0,7,1,1,'#5a5a66','fang','hunter','Smells weakness; runs for your most wounded ally.'],
 ['golem','Ledger Golem',34,9,5,2,1,1,'#6b7a8f','tower','guard','Stone in iron clasps; guards its post, barely moves.'],
 ['wraith','Ink Wraith',16,9,1,6,1,1,'#3a3f66','ghost','hunter','A smudged entry that walks; ignores forest cover.'],
 ['sapper','Sapper',17,6,2,4,1,1,'#96702e','pick','raiser','Raises walls to split your squad; break him with flood and fire.'],
 ['crossbowman','Crossbowman',16,9,2,4,2,4,'#546e4a','bow','kite','Long range, longer patience; deadly on high ground.'],
 ['shaman','Tide Shaman',17,7,2,4,1,2,'#2e7a8a','drop','support','Mends allies and floods your charge lanes.'],
 ['revenant','Revenant',24,10,3,5,1,1,'#8f2e5a','rapier','duelist','A debt that refused to die; duels your strongest.'],
 ['warlord','Ash Warlord',44,11,4,4,1,1,'#1f1f26','crown','boss','Burned the first ledger and crowned himself with ash.'],
].map(([id, name, hp, atk, def, move, rMin, rMax, color, shape, ai, codex]) =>
 ({ id, name, hp, atk, def, move, rMin, rMax, color, shape, ai, codex }));
export const ALL_TYPES = [...CLASSES, ...FOES];
export const typeById = (id) => ALL_TYPES.find((t) => t.id === id);

// Campaign: 12 battles, five objective kinds, par + unlock chain.
// spawns:'x,y ...' and foes:'id@x,y ...' decode to arrays below.
export const BATTLES = [
 { name:'Ashes on the Ledger', objective:'rout', par:5, startMomentum:6, unlock:4,
  brief:'Rout the raiders. Spend Momentum, redraw the field.',
  map:['..........','.ff....ff.','.ff..L....','.~~....~~.','.~~..^^...','....^^^^..','.f......f.','..........'],
  spawns:'1,7 2,7 3,7 4,7 5,7 6,7', foes:'raider@8,1 raider@7,2 slinger@9,0 hound@8,3' },
 { name:'The Flooded Ford', objective:'seize', par:6, startMomentum:6, unlock:5,
  brief:'Seize the gate across the river; water slows everyone.',
  map:['....~~..G.','.ff.~~.ff.','....~~....','..L.~~.^^.','....~~.^^.','.ff.~~....','....~~..f.','....~~....'],
  spawns:'0,3 0,4 1,3 1,4 0,2 1,5', foes:'raider@7,3 slinger@8,1 cultist@8,5 hound@9,4' },
 { name:'Shrine of Embers', objective:'defend', par:5, turns:5, startMomentum:6, unlock:6,
  brief:'Defend the shrine for 5 turns. Raiders rush it; raise walls. A foe must hold the shrine through two of your turns to desecrate it.',
  map:['.f......f.','f.ff..ff.f','....##....','.f..SS..f.','....SS....','..L....L..','.ff....ff.','..........'],
  spawns:'3,5 6,5 4,6 5,6 2,4 7,4', foes:'raider@0,0 raider@9,0 hound@0,7 slinger@5,0' },
 { name:'Escort the Auditor', objective:'escort', par:7, unlock:7,
  brief:'Escort the Auditor to the exit; keep her alive.',
  map:['..........','.####.ff..','......ff..','.ff..L....','....####..','..~~......','.ff.~~.ffX','..........'],
  spawns:'0,2 1,2 0,4 1,4 0,5 1,5', escort:[0,3],
  foes:'raider@5,1 slinger@8,2 hound@6,6 cultist@4,5 raider@8,5 hound@5,3' },
 { name:'High Ground Audit', objective:'rout', par:6, unlock:8,
  brief:'Crossbowmen hold the heights. Flood, ignite, climb.',
  map:['..^^..^^..','.^^^^^^^..','..^^..^^..','.ff....ff.','....LL....','.~~....~~.','..........','..f....f..'],
  spawns:'2,7 4,7 5,7 7,7 3,6 6,6', foes:'crossbowman@3,1 crossbowman@6,1 brute@4,2 slinger@1,1 shaman@5,0' },
 { name:'The Burning Stacks', objective:'survive', par:7, turns:7, unlock:9,
  brief:'Survive 7 turns in the burning stacks.',
  map:['.f.*..*.f.','....##....','.*..LL..*.','.f......f.','....##....','.*..ff..*.','..........','.f......f.'],
  spawns:'4,6 5,6 3,6 6,6 4,7 5,7', foes:'cultist@1,1 cultist@8,1 brute@0,3 brute@9,3 hound@5,0 wraith@2,0 hound@9,6' },
 { name:'Golem Vault', objective:'seize', par:7, unlock:10,
  brief:'Seize the vault gate past the golems.',
  map:['....##..G.','.ff.##.ff.','....##....','..L....L..','.~~.##.~~.','....##....','.f......f.','..........'],
  spawns:'0,7 1,7 2,7 3,7 0,6 1,6', foes:'golem@6,3 golem@7,5 sapper@8,2 slinger@9,4 raider@6,6 shaman@8,6' },
 { name:'Wraith Margin', objective:'rout', par:6, unlock:11,
  brief:'Ink wraiths hunt the wounded; shelter them behind walls.',
  map:['.ff....ff.','..........','..~~..~~..','.f..LL..f.','..~~..~~..','..........','.ff....ff.','....^^....'],
  spawns:'3,7 4,7 5,7 6,7 4,6 5,6', foes:'wraith@1,1 wraith@8,1 wraith@5,0 revenant@5,2 hound@0,4 revenant@9,4' },
 { name:'Floodgate Ledger', objective:'seize', par:7, unlock:-1,
  brief:'Seize the floodgate; conduct the shaman\'s flood back.',
  map:['....~~..G.','.ff.~~....','....~~.^^.','..L.~~.^^.','....~~....','.ff.~~.ff.','....~~....','....~~..L.'],
  spawns:'0,3 0,4 1,3 1,4 0,2 1,5', foes:'shaman@7,2 crossbowman@8,1 brute@7,4 cultist@6,6 slinger@9,5 raider@7,7 hound@6,1' },
 { name:'Sapper Lines', objective:'defend', par:7, turns:7, unlock:-1,
  brief:'Defend the shrine 7 turns; sappers wall your routes.',
  map:['..........','..f....f..','....##....','.f..SS..f.','....SS....','..L....L..','..f....f..','..........'],
  spawns:'3,5 6,5 4,6 5,6 2,4 7,4', foes:'sapper@0,1 sapper@9,1 raider@0,6 raider@9,6 hound@5,0 cultist@5,7 brute@0,3' },
 { name:'The Revenant Court', objective:'rout', par:7, unlock:-1,
  brief:'Revenants duel your strongest.',
  map:['..^....^..','.ff.##.ff.','....LL....','.~~....~~.','....##....','.f......f.','..^....^..','..........'],
  spawns:'2,7 4,7 5,7 7,7 3,6 6,6', foes:'revenant@2,1 revenant@7,1 wraith@5,0 golem@5,3 shaman@1,3 crossbowman@8,3' },
 { name:'Close the Ledger', objective:'rout', par:8, unlock:-1,
  brief:'The Ash Warlord. Spend every point of Momentum.',
  map:['....LL....','.ff.##.ff.','..^....^..','.~~.GG.~~.','....##....','.f..LL..f.','..^....^..','..........'],
  spawns:'2,7 4,7 5,7 7,7 3,6 6,6', foes:'warlord@6,1 revenant@3,1 revenant@7,1 cultist@1,3 shaman@8,3 golem@6,4 hound@0,5 hound@9,5 slinger@5,0' },
].map((b) => ({ ...b, // decode compact spawn/foe strings to [x,y] / [id,x,y] rows
 spawns: b.spawns.split(' ').map((t) => t.split(',').map(Number)),
 foes: b.foes.split(' ').map((t) => { const [id, xy] = t.split('@');
  const [x, y] = xy.split(',').map(Number); return [id, x, y]; }) }));
// Relics: [id, name, effectHook, desc] — hooks are interpreted in sim.js/save.js.
export const RELICS = [
 ['ember-seal','Ember Seal','cap+2','Momentum cap +2.'],
 ['first-entry','First Entry','start+2','Start each battle with +2 Momentum.'],
 ['cheap-ink','Cheap Ink','reshape-1','Reshapes cost 1 less Momentum (min 1).'],
 ['floodgate-key','Floodgate Key','flood-1','FLOOD costs 1 less Momentum.'],
 ['kindling','Dry Kindling','ignite-1','IGNITE costs 1 less Momentum.'],
 ['masons-rule','Mason\'s Rule','raise-1','RAISE costs 1 less Momentum.'],
 ['ley-lens','Ley Lens','ley+1','Ley tiles grant +1 extra Momentum.'],
 ['blood-ledger','Blood Ledger','kill+1','Kills grant +1 extra Momentum.'],
 ['iron-binding','Iron Binding','def+1','Your whole squad gains +1 DEF.'],
 ['sharpened-quill','Sharpened Quill','atk+1','Your whole squad gains +1 ATK.'],
 ['swift-margins','Swift Margins','move+1','Your whole squad gains +1 MOVE.'],
 ['thick-pages','Thick Pages','hp+4','Your whole squad gains +4 max HP.'],
 ['forest-pass','Forest Pass','forest-free','Forest costs 1 to enter for your squad.'],
 ['waders','Waders','water-free','Water costs 1 and never slows your squad.'],
 ['ember-cloak','Ember Cloak','fire-immune','Your squad takes no burning-tile damage.'],
 ['high-ledger','High Ledger','high+10','High-ground hit bonus +10% more.'],
 ['counter-seal','Counter Seal','counter+20','Your counters deal +20% damage.'],
 ['steady-hand','Steady Hand','hit+5','Your squad gains +5% hit chance.'],
 ['second-ink','Second Ink','ability-1','Abilities cost 1 less Momentum (min 0).'],
 ['medics-margin','Medic\'s Margin','heal+4','Healing restores +4 more HP.'],
 ['storm-rod','Storm Rod','chain+3','Chain Lightning deals +3 damage.'],
 ['gate-tax','Gate Tax','objective+2','Seizing or defending grants +2 Momentum per turn.'],
 ['par-ribbon','Par Ribbon','par+1','Par counts as 1 turn longer for stars.'],
 ['closing-seal','Closing Seal','all+1','+1 ATK, +1 DEF, Momentum cap +1.'],
].map(([id, name, hook, desc]) => ({ id, name, hook, desc }));
// Medals: [name, lifetime stat, goal] — progress bars in the collection.
export const MEDALS = [
 ['First Entry','wins',1],['Ledger Open','wins',3],['Half Balanced','wins',6],['Ledger Closed','wins',12],
 ['Rout Master','routs',4],['Gate Keeper','seizes',3],['Shrine Warden','defends',2],['Safe Passage','escorts',1],
 ['Endurance','survives',1],['Under Par','parWins',3],['Par Perfect','parWins',8],['Three Stars','stars',12],
 ['Star Ledger','stars',24],['Flawless Page','flawless',3],['No Names Lost','flawless',8],
 ['Redrawn','reshapes',10],['Cartographer','reshapes',40],['Master of Maps','reshapes',100],
 ['Flood Warden','floods',10],['Arsonist Clerk','ignites',10],['Wall Builder','raises',10],
 ['Momentum Spent','momentumSpent',50],['Big Spender','momentumSpent',150],
 ['First Blood','kills',10],['Crossed Out','kills',50],['Final Audit','kills',120],
 ['Counter Signed','counters',10],['Field Medic','heals',10],['Ley Walker','leyTurns',10],
 ['Relic Hunter','relics',6],['Relic Vault','relics',16],['Codex Scribe','codex',12],['Full Codex','codex',24],
 ['Daily Auditor','dailies',1],['Daily Habit','dailies',5],['Endless Margin','endlessWave',5],
].map(([name, stat, goal], i) => ({ id: 'medal-' + i, name, stat, goal }));
export const COLLECTION_TOTAL = 24 + 24 + 36; // codex + relics + medals = 84
export const SPEC_LINE = '12 BATTLES · 24 UNIT TYPES · 84 COLLECTION = 24 CODEX + 24 RELICS + 36 MEDALS · DAILY + ENDLESS';
export const TITLE_LINE = 'EMBERLEDGER — Spend Momentum, Redraw the Battlefield';


