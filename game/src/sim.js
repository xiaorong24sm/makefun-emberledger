// EMBERLEDGER simulation core — pure battle rules, no rendering or input:
// setup, movement/LOS, attack previews, Momentum reshapes and abilities,
// turn flow, objectives, Daily/Endless generators. Returns event lists
// that main.js presents; ai.js drives foes through the same verbs.
import { GRID_W, GRID_H, TERRAIN, CHAR_TERRAIN, RESHAPES, MOMENTUM_CAP, MOMENTUM_START,
 CLASSES, BATTLES, RELICS, typeById } from './data.js'; export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y); export function makeRng(seed) {
 let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let nextId = 1; export function makeUnit(typeId, side, x, y, relicHooks = []) {
 const t = typeById(typeId); const bonus = (hook) => side === 'player' && relicHooks.includes(hook);
 const hp = t.hp + (bonus('hp+4') ? 4 : 0); return { id: nextId++, typeId, side, x, y, hp, maxHp: hp,
  atk: t.atk + (bonus('atk+1') ? 1 : 0) + (bonus('all+1') ? 1 : 0),
  def: t.def + (bonus('def+1') ? 1 : 0) + (bonus('all+1') ? 1 : 0),
  move: t.move + (bonus('move+1') ? 1 : 0),
  rMin: t.rMin, rMax: t.rMax, ap: 2, alive: true,
  shield: 0, slow: 0, burn: 0, rallied: false };
}
export function relicHooks(relicIds) {
 return RELICS.filter((r) => relicIds.includes(r.id)).map((r) => r.hook);
}
// ---- battle setup ----
export function createBattle(opts) {
 const { battle = null, squadIds = CLASSES.slice(0, 4).map((c) => c.id),
  relicIds = [], seed = 1, mode = 'campaign', wave = 0 } = opts; const hooks = relicHooks(relicIds);
 const cap = MOMENTUM_CAP + (hooks.includes('cap+2') ? 2 : 0) + (hooks.includes('all+1') ? 1 : 0);
 const grid = battle.map.map((row) => [...row].map((ch) => CHAR_TERRAIN[ch] || 'plain')); const units = []; squadIds.forEach((id, i) => {
  let [x, y] = battle.spawns[i % battle.spawns.length]; if (units.some((u) => u.x === x && u.y === y)) {
   outer: for (let yy = GRID_H - 1; yy >= 0; yy--) for (let xx = 0; xx < GRID_W; xx++) {
    if (grid[yy][xx] !== 'wall' && !units.some((u) => u.x === xx && u.y === yy)) {
     x = xx; y = yy; break outer;
    }
   }
  }
  units.push(makeUnit(id, 'player', x, y, hooks));
 }); for (const [typeId, x, y] of battle.foes) units.push(makeUnit(typeId, 'enemy', x, y)); let escortId = null;
 if (battle.objective === 'escort' && battle.escort) {
  const e = makeUnit('cleric', 'escort', battle.escort[0], battle.escort[1]); e.hp = e.maxHp = 20; e.atk = 0; units.push(e); escortId = e.id;
 }
 const state = {
  grid, units, mode, wave, battle, seed, rng: makeRng(seed),
  turn: 1, phase: 'player', reshapesThisTurn: 0,
  momentum: Math.min(cap, (battle.startMomentum ?? MOMENTUM_START) + (hooks.includes('start+2') ? 2 : 0)), cap,
  hooks, relicIds: [...relicIds], escortId, result: null, deaths: 0,
  log: [], delta: { kills: 0, reshapes: 0, floods: 0, ignites: 0, raises: 0,
   momentumSpent: 0, counters: 0, heals: 0, leyTurns: 0 },
  fielded: [...squadIds], defeated: [],
 }; log(state, battle.name + ' — ' + battle.brief); if (battle.objective === 'defend')
  log(state, 'Block the shrine: stand on its tiles — foes cannot take what you occupy.');
 state.stale = 0; state.lastSig = progressSignature(state); return state;
}
export function log(state, text) {
 state.log.push(text); if (state.log.length > 40) state.log.shift();
}
export const has = (state, hook) => state.hooks.includes(hook); export const terrainAt = (state, x, y) => state.grid[y][x];
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;
export const foesOf = (state, unit) => state.units.filter((u) => u.alive &&
 (unit.side === 'enemy' ? u.side !== 'enemy' : u.side === 'enemy'));
export const alliesOf = (state, unit) => state.units.filter((u) => u.alive && u.side === unit.side);
export const unitName = (u) => typeById(u.typeId).name;
export const aliveUnits = (state, side) => state.units.filter((u) => u.alive && (!side || u.side === side));
// ---- movement, line of sight, attack previews ----
export function enterCost(state, unit, x, y) {
 const t = terrainAt(state, x, y); if (t === 'wall') return 99; if (unit.side === 'player') {
  if (t === 'forest' && has(state, 'forest-free')) return 1; if (t === 'water' && has(state, 'water-free')) return 1;
 }
 return TERRAIN[t].cost;
}
export function moveRange(state, unit) {
 const budget = Math.max(1, unit.move - (unit.slow > 0 ? 2 : 0));
 const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
 const queue = [{ x: unit.x, y: unit.y, cost: 0 }]; while (queue.length) {
  queue.sort((a, b) => a.cost - b.cost); const cur = queue.shift(); if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
  for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
   const x = cur.x + dx, y = cur.y + dy; if (!inBounds(x, y)) continue; const occ = unitAt(state, x, y);
   if (occ && occ.id !== unit.id) continue; const step = enterCost(state, unit, x, y); if (step >= 99) continue;
   const cost = cur.cost + step; if (cost > budget) continue; const k = key(x, y); if (!best.has(k) || cost < best.get(k).cost) {
    best.set(k, { x, y, cost, from: key(cur.x, cur.y) }); queue.push({ x, y, cost });
   }
  }
 }
 best.delete(key(unit.x, unit.y)); return best;
}
export function pathTo(range, x, y) {
 const path = []; let k = key(x, y); const seen = new Set(); while (k && range.has(k) && !seen.has(k)) {
  seen.add(k); const node = range.get(k); path.unshift({ x: node.x, y: node.y }); k = node.from;
 }
 return path;
}
export function hasLos(state, a, b) {
 let x0 = a.x, y0 = a.y; const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
 const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1; let err = dx - dy, guard = 0; while (guard++ < 40) {
  if (x0 === b.x && y0 === b.y) return true;
  if (!(x0 === a.x && y0 === a.y) && terrainAt(state, x0, y0) === 'wall') return false; const e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; }
  if (e2 < dx) { err += dx; y0 += sy; }
 }
 return true;
}
export function canAttack(state, att, def) {
 if (!att.alive || !def.alive) return false; const d = dist(att, def); if (d < att.rMin || d > att.rMax) return false;
 if (d > 1 && !hasLos(state, att, def)) return false; return true;
}
export function attackPreview(state, att, def, isCounter = false) {
 const attT = terrainAt(state, att.x, att.y), defT = terrainAt(state, def.x, def.y); let hit = 85;
 if (attT === 'high' && defT !== 'high') hit += 10 + (att.side === 'player' && has(state, 'high+10') ? 10 : 0);
 if (defT === 'high' && attT !== 'high') hit -= 10; if (defT === 'forest' && att.typeId !== 'wraith') hit -= TERRAIN.forest.cover;
 if (defT === 'water') hit += 40; // flooded ground: easy mark, conducts
 if (att.side === 'player' && has(state, 'hit+5')) hit += 5; if (isCounter) hit -= 15; hit = Math.max(35, Math.min(98, hit));
 let dmg = Math.max(1, att.atk - def.def - TERRAIN[defT].def); if (attT === 'high' && defT !== 'high') dmg += 1;
 if (isCounter) dmg = Math.max(1, Math.round(dmg * (att.side === 'player' && has(state, 'counter+20') ? 0.8 : 0.6)));
 const lethal = dmg >= def.hp + def.shield; let counter = null; if (!isCounter && !lethal && canAttack(state, def, att)) {
  counter = attackPreview(state, def, att, true);
 }
 return { hit, dmg, lethal, counter };
}
function gainMomentum(state, n, events, why) {
 const before = state.momentum; state.momentum = Math.min(state.cap, state.momentum + n);
 const gained = state.momentum - before; if (gained > 0 && events) events.push({ type: 'momentum', amount: gained, why }); return gained;
}
function hurt(state, unit, dmg, events, source) {
 let left = dmg; if (unit.shield > 0) { const absorbed = Math.min(unit.shield, left); unit.shield -= absorbed; left -= absorbed; }
 unit.hp -= left; events.push({ type: 'damage', unitId: unit.id, amount: dmg, x: unit.x, y: unit.y, source }); if (unit.hp <= 0 && unit.alive) {
  unit.alive = false; unit.hp = 0; events.push({ type: 'kill', unitId: unit.id, x: unit.x, y: unit.y });
  log(state, unitName(unit) + ' is crossed out.'); if (unit.side === 'enemy') {
   state.delta.kills++; state.defeated.push(unit.typeId); gainMomentum(state, 2 + (has(state, 'kill+1') ? 1 : 0), events, 'kill');
  }
  if (unit.side === 'player') state.deaths++;
 }
}
// ---- player verbs: move, attack, reshape, ability ----
export function doMove(state, unit, x, y) {
 const events = []; if (unit.ap < 1 || !unit.alive) return events; const range = moveRange(state, unit);
 if (!range.has(key(x, y))) return events; const path = pathTo(range, x, y); const from = { x: unit.x, y: unit.y }; unit.x = x; unit.y = y; unit.ap -= 1; const t = terrainAt(state, x, y);
 if (t === 'water' && !(unit.side === 'player' && has(state, 'water-free'))) unit.slow = Math.max(unit.slow, 1);
 events.push({ type: 'move', unitId: unit.id, path, from, x, y }); log(state, unitName(unit) + ' moves to ' + t + '.');
 checkEnd(state, events); return events;
}
export function doAttack(state, att, def) {
 const events = []; if (att.ap < 1 || !canAttack(state, att, def)) return events;
 const preview = attackPreview(state, att, def); const roll = state.rng() * 100;
 att.ap = att.typeId === 'skirmisher' ? att.ap - 1 : 0; if (roll < preview.hit) {
  events.push({ type: 'hit', attId: att.id, defId: def.id, hit: preview.hit, dmg: preview.dmg });
  log(state, unitName(att) + ' hits ' + unitName(def) + ' for ' + preview.dmg + ' (' + preview.hit + '%).');
  hurt(state, def, preview.dmg, events, 'attack');
 } else {
  events.push({ type: 'miss', attId: att.id, defId: def.id, hit: preview.hit, x: def.x, y: def.y });
  log(state, unitName(att) + ' misses (' + preview.hit + '%).');
 }
 if (def.alive && preview.counter) {
  const cRoll = state.rng() * 100; if (cRoll < preview.counter.hit) {
   state.delta.counters += att.side === 'enemy' ? 1 : 0; events.push({ type: 'counter', attId: def.id, defId: att.id, dmg: preview.counter.dmg });
   log(state, unitName(def) + ' counters for ' + preview.counter.dmg + '.'); hurt(state, att, preview.counter.dmg, events, 'counter');
  } else {
   events.push({ type: 'miss', attId: def.id, defId: att.id, hit: preview.counter.hit, x: att.x, y: att.y });
  }
 }
 checkEnd(state, events); return events;
}
export function reshapeCost(state, reshapeId) {
 const base = RESHAPES.find((r) => r.id === reshapeId)?.cost ?? 99; let cost = base; if (has(state, 'reshape-1')) cost -= 1;
 if (has(state, reshapeId + '-1')) cost -= 1; return Math.max(1, cost);
}
export function canReshape(state, reshapeId, x, y) {
 if (!inBounds(x, y) || unitAt(state, x, y)) return false; const t = terrainAt(state, x, y);
 if (reshapeId === 'raise') return t === 'plain' || t === 'ley' || t === 'forest';
 if (reshapeId === 'flood') return ['plain', 'forest', 'fire', 'ley'].includes(t);
 if (reshapeId === 'ignite') return t === 'plain' || t === 'forest' || t === 'ley'; return false;
}
const RESHAPE_RESULT = { raise: 'wall', flood: 'water', ignite: 'fire' }; export function doReshape(state, reshapeId, x, y, freeCost = null) {
 const events = []; const cost = freeCost !== null ? Math.max(0, freeCost) : reshapeCost(state, reshapeId);
 if (state.momentum < cost || !canReshape(state, reshapeId, x, y)) return events;
 if (freeCost === null && state.reshapesThisTurn >= 2) return events; state.momentum -= cost;
 state.delta.momentumSpent += cost; state.delta.reshapes++; state.delta[{ raise: 'raises', flood: 'floods', ignite: 'ignites' }[reshapeId]]++;
 if (freeCost === null) state.reshapesThisTurn++; state.grid[y][x] = RESHAPE_RESULT[reshapeId];
 const verb = RESHAPES.find((r) => r.id === reshapeId).name; events.push({ type: 'reshape', reshapeId, x, y, cost,
  banner: verb + '  -' + cost + ' MOMENTUM' }); log(state, verb + ' at ' + (x + 1) + ',' + (y + 1) + ' for ' + cost + ' Momentum.'); return events;
}
export function abilityCost(state, unit) {
 const ab = typeById(unit.typeId).ability; if (!ab) return 99; return Math.max(0, ab.cost - (has(state, 'ability-1') ? 1 : 0));
}
export function abilityTargets(state, unit) {
 const ab = typeById(unit.typeId).ability; if (!ab) return []; const tiles = []; for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
  const d = Math.abs(x - unit.x) + Math.abs(y - unit.y); if (ab.kind === 'shield' || ab.kind === 'dash' || ab.kind === 'rally') {
   if (x === unit.x && y === unit.y) tiles.push({ x, y });
  } else if (ab.kind === 'heal') {
   const u = unitAt(state, x, y); if (u && u.side !== 'enemy' && d <= ab.range && u.hp < u.maxHp) tiles.push({ x, y });
  } else if (ab.kind === 'ignite') {
   if (d <= ab.range && canReshape(state, 'ignite', x, y)) tiles.push({ x, y });
  } else if (ab.kind === 'flood') {
   if (d <= ab.range && canReshape(state, 'flood', x, y)) tiles.push({ x, y });
  } else if (ab.kind === 'raise') {
   if (d <= ab.range && canReshape(state, 'raise', x, y)) tiles.push({ x, y });
  } else if (ab.kind === 'pierce') {
   if (d >= 1 && d <= ab.range && (x === unit.x || y === unit.y)) tiles.push({ x, y });
  } else if (['volley', 'chain', 'duel'].includes(ab.kind)) {
   const u = unitAt(state, x, y); if (u && u.side === 'enemy' && d <= ab.range && hasLos(state, unit, u)) tiles.push({ x, y });
  } else if (ab.kind === 'quake') {
   if (x === unit.x && y === unit.y) tiles.push({ x, y });
  }
 }
 return tiles;
}
export function doAbility(state, unit, x, y) {
 const events = []; const ab = typeById(unit.typeId).ability; if (!ab || unit.ap < 1) return events;
 if (ab.kind === 'rally' && unit.rallied) return events; // Rally: once per turn
 const cost = abilityCost(state, unit); if (state.momentum < cost) return events;
 if (!abilityTargets(state, unit).some((t) => t.x === x && t.y === y)) return events; state.momentum -= cost;
 state.delta.momentumSpent += cost; unit.ap -= 1; const name = unitName(unit);
 events.push({ type: 'ability', unitId: unit.id, kind: ab.kind, x, y, cost,
  banner: ab.name.toUpperCase() + (cost ? '  -' + cost + ' MOMENTUM' : '') });
 log(state, name + ' uses ' + ab.name + (cost ? ' (-' + cost + ' Momentum)' : '') + '.');
 const hitFoe = (u, dmg, src) => { if (u && u.side === 'enemy') hurt(state, u, dmg, events, src); }; switch (ab.kind) {
  case 'shield': unit.shield = Math.max(unit.shield, ab.power); break;
  case 'rally': unit.rallied = true; gainMomentum(state, ab.power, events, 'rally'); break;
  case 'dash': unit.move += ab.power; unit.dashTurn = state.turn; break;
  case 'heal': {
   const u = unitAt(state, x, y); const amount = ab.power + (has(state, 'heal+4') ? 4 : 0);
   u.hp = Math.min(u.maxHp, u.hp + amount); state.delta.heals++; events.push({ type: 'heal', unitId: u.id, amount, x, y }); break;
  }
  case 'ignite': state.grid[y][x] = 'fire'; state.delta.ignites++; state.delta.reshapes++; break;
  case 'flood': state.grid[y][x] = 'water'; state.delta.floods++; state.delta.reshapes++; break;
  case 'raise': state.grid[y][x] = 'wall'; state.delta.raises++; state.delta.reshapes++; break;
  case 'pierce': {
   const dx = Math.sign(x - unit.x), dy = Math.sign(y - unit.y); for (let i = 1; i <= ab.range; i++) {
    const tx = unit.x + dx * i, ty = unit.y + dy * i; if (!inBounds(tx, ty) || terrainAt(state, tx, ty) === 'wall') break;
    hitFoe(unitAt(state, tx, ty), ab.power, 'pierce');
   }
   break;
  }
  case 'volley':
   for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
    if (inBounds(x + dx, y + dy)) hitFoe(unitAt(state, x + dx, y + dy), ab.power, 'volley'); break;
  case 'chain': {
   const target = unitAt(state, x, y); const base = ab.power + (has(state, 'chain+3') ? 3 : 0);
   const wet = (u) => terrainAt(state, u.x, u.y) === 'water'; hitFoe(target, wet(target) ? base * 2 : base, 'chain');
   for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const u = inBounds(x + dx, y + dy) ? unitAt(state, x + dx, y + dy) : null;
    if (u && u.side === 'enemy') hitFoe(u, wet(u) ? base : Math.ceil(base / 2), 'chain');
   }
   break;
  }
  case 'quake':
   for (const u of state.units) {
    if (u.alive && u.side === 'enemy' && dist(unit, u) <= ab.range) {
     u.slow = Math.max(u.slow, 2); hurt(state, u, ab.power, events, 'quake'); // 2: survives enemy upkeep tick
    }
   }
   break;
  case 'duel': {
   const u = unitAt(state, x, y); hitFoe(u, u.hp >= u.maxHp ? ab.power * 2 : ab.power, 'duel'); break;
  }
 }
 checkEnd(state, events); return events;
}
// ---- turn flow and objectives ----
export function startTurn(state, side) {
 const events = []; if (side === 'enemy' && state.battle.objective === 'defend' &&
   (state.shrineWarned || 0) >= 2 &&
   state.units.some((u) => u.alive && u.side === 'enemy' &&
    terrainAt(state, u.x, u.y) === 'shrine')) {
  state.shrineDesecrated = true; log(state, 'The shrine is desecrated.');
 }
 for (const u of state.units) {
  if (!u.alive || (side === 'player' ? u.side === 'enemy' : u.side !== 'enemy')) continue; u.ap = 2; u.shield = 0; u.rallied = false;
  if (u.dashTurn !== undefined && u.dashTurn < state.turn) {
   u.move = typeById(u.typeId).move + (u.side === 'player' && has(state, 'move+1') ? 1 : 0); delete u.dashTurn;
  }
  if (terrainAt(state, u.x, u.y) === 'fire' &&
    !(u.side === 'player' && has(state, 'fire-immune'))) {
   log(state, unitName(u) + ' burns for 3.'); hurt(state, u, 3, events, 'fire');
  }
  if (u.slow > 0 && terrainAt(state, u.x, u.y) !== 'water') u.slow--;
 }
 if (side === 'player') {
  state.reshapesThisTurn = 0; if (state.battle.objective === 'defend') {
   const foeOnShrine = state.units.some((u) => u.alive && u.side === 'enemy' &&
    terrainAt(state, u.x, u.y) === 'shrine'); if (foeOnShrine) {
    state.shrineWarned = (state.shrineWarned || 0) + 1; log(state, state.shrineWarned >= 2
     ? 'The shrine is about to fall! Drive them off NOW!'
     : 'A foe stands on the shrine! Drive them off within two turns!'); events.push({ type: 'shrine-warning', count: state.shrineWarned });
   } else state.shrineWarned = 0;
  }
  const onLey = aliveUnits(state, 'player').filter((u) =>
   terrainAt(state, u.x, u.y) === 'ley').length; if (onLey > 0) {
   state.delta.leyTurns += onLey; gainMomentum(state, Math.min(2, onLey) + (has(state, 'ley+1') ? 1 : 0), events, 'ley');
   log(state, 'Ley tiles grant Momentum.');
  }
  if (['seize', 'defend'].includes(state.battle.objective) && has(state, 'objective+2'))
   gainMomentum(state, 2, events, 'gate-tax');
  const sig = progressSignature(state); // stalemate: same signature as last player turn?
  state.stale = sig === state.lastSig ? (state.stale || 0) + 1 : 0; state.lastSig = sig;
  if (state.stale === 3) { log(state, stalemateHint(state)); events.push({ type: 'stalemate' }); }
 }
 checkEnd(state, events); return events;
}
export function objectiveTiles(state, kind) {
 const tiles = []; for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++)
  if (state.grid[y][x] === kind) tiles.push({ x, y }); return tiles;
}
export function checkEnd(state, events = []) {
 if (state.result) return state.result; const playersAlive = state.units.some((u) => u.alive && u.side === 'player');
 const enemiesAlive = state.units.some((u) => u.alive && u.side === 'enemy'); const b = state.battle; let result = null;
 if (!playersAlive) result = 'defeat';
 else if (b.objective === 'rout' && !enemiesAlive) result = 'victory';
 else if (b.objective === 'seize') {
  const onGate = state.units.some((u) => u.alive && u.side === 'player' &&
   terrainAt(state, u.x, u.y) === 'gate'); if (onGate) result = 'victory';
  else if (!enemiesAlive) result = 'victory';
 } else if (b.objective === 'escort') {
  const esc = byId(state, state.escortId); if (!esc || !esc.alive) result = 'defeat';
  else if (terrainAt(state, esc.x, esc.y) === 'exit') result = 'victory';
  else if (!enemiesAlive) result = 'victory';
 } else if (b.objective === 'defend') {
  if (state.shrineDesecrated) result = 'defeat';
  else if (state.turn > b.turns || !enemiesAlive) result = 'victory';
 } else if (b.objective === 'survive') {
  if (state.turn > b.turns || !enemiesAlive) result = 'victory';
 }
 if (result) {
  state.result = result; events.push({ type: 'end', result });
  log(state, result === 'victory' ? 'Victory. The page is balanced.' : 'Defeat. The ledger bleeds.');
 }
 return result;
}
export function starsFor(state) {
 if (state.result !== 'victory') return 0; const par = state.battle.par + (has(state, 'par+1') ? 1 : 0); let stars = 1;
 if (state.turn <= par + 2) stars++; if (state.turn <= par && state.deaths === 0) stars++; return stars;
}
// ---- stalemate detection: no HP/objective progress for 3 player turns ----
export function progressSignature(state) {
 const hp = (side) => aliveUnits(state, side).reduce((n, u) => n + u.hp, 0);
 const esc = byId(state, state.escortId); const timed = ['defend', 'survive'].includes(state.battle.objective);
 return [hp('enemy'), hp('player'), esc ? esc.x + ',' + esc.y : '-', timed ? state.turn : 0,
  state.shrineWarned || 0].join('|');
}
export function stalemateHint(state) {
 const o = state.battle.objective; return 'No progress in 3 turns. ' + (o === 'seize'
  ? 'Flood the gate guard or wall a lane past them — standing on GATE wins.'
  : o === 'defend' ? 'Stand on shrine tiles to block raiders; flood sapper walls open.'
  : o === 'escort' ? 'Clear or wall off the Auditor lane; she paths around walls.'
  : 'Reshape: flood foes (+40% to be hit), ignite cover, wall their line.');
}
export function surrender(state) {
 if (state.result) return []; state.result = 'defeat';
 log(state, 'You close the ledger and surrender the page.');
 return [{ type: 'end', result: 'defeat' }];
}
// ---- Daily Ledger and Endless Margin generators ----
export function dailyBattle(dateStr) {
 let h = 0; for (const ch of dateStr) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const rng = makeRng(h);
 const base = BATTLES[Math.floor(rng() * BATTLES.length)];
 const foePool = ['raider','brute','slinger','cultist','hound','golem','wraith','sapper','crossbowman','shaman','revenant'];
 const foes = base.foes.map(([, x, y]) => [foePool[Math.floor(rng() * foePool.length)], x, y]);
 return { ...base, name: 'Daily Ledger ' + dateStr, objective: 'rout', foes, unlock: -1, par: base.par };
}
export function endlessBattle(wave) {
 const rng = makeRng(9000 + wave * 137);
 const pool = ['raider','slinger','hound','cultist','brute','wraith','crossbowman','shaman','sapper','revenant','golem'];
 const count = Math.min(9, 4 + wave); const spots = [[8,0],[9,1],[7,2],[9,3],[8,4],[7,5],[9,6],[8,7],[6,1],[6,6]];
 const foes = []; for (let i = 0; i < count; i++) foes.push([pool[Math.floor(rng() * pool.length)], spots[i][0], spots[i][1]]);
 return { name: 'Endless Margin — Wave ' + wave, objective: 'rout', par: 6 + wave, unlock: -1,
  brief: 'Wave ' + wave + '. Rout them all; the margin never ends.',
  map: ['..........','.ff....ff.','....LL....','.~~....~~.','.~~.^^.~~.','....^^....','.ff....ff.','..........'],
  spawns: [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]], foes };
}


