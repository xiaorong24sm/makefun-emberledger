// EMBERLEDGER enemy AI — twelve behaviours (kite, hunter, guard, support,
// igniter, raiser, duelist, boss...) sharing tile scoring and attack
// choice, plus escort pathing and the animated enemy-phase step list.
import { typeById } from './data.js'; import { dist, terrainAt, unitAt, moveRange, canAttack, attackPreview, doMove, doAttack,
 startTurn, checkEnd, objectiveTiles, log, key, aliveUnits, unitName } from './sim.js'; function pickTarget(state, unit) {
 const foes = state.units.filter((u) => u.alive && u.side !== 'enemy'); if (!foes.length) return null;
 const ai = typeById(unit.typeId).ai; const escort = foes.find((u) => u.side === 'escort'); if (ai === 'hunter') {
  if (escort && unit.typeId === 'hound') return escort;
  return [...foes].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || dist(unit, a) - dist(unit, b))[0];
 }
 if (ai === 'duelist' || ai === 'boss')
  return [...foes].filter((u) => u.side === 'player')
   .sort((a, b) => b.atk - a.atk || dist(unit, a) - dist(unit, b))[0] || foes[0]; return [...foes].sort((a, b) => dist(unit, a) - dist(unit, b))[0];
}
function tileScore(state, unit, tile, target) {
 const ai = typeById(unit.typeId).ai; const d = Math.abs(tile.x - target.x) + Math.abs(tile.y - target.y);
 const t = terrainAt(state, tile.x, tile.y); let score = 0; if (ai === 'kite') {
  score -= Math.abs(d - unit.rMax) * 3;         // stay at max range
  if (d < unit.rMin) score -= 20;
 } else {
  score -= d * 3; if (d >= unit.rMin && d <= unit.rMax) score += 12;
 }
 if (t === 'high') score += 4; if (t === 'forest') score += 3; if (t === 'fire') score -= 15; if (t === 'water') score -= 6;
 if (t === 'ley') score -= 2; // deny nothing, just avoid wasting the tile
 return score;
}
function bestAttack(state, unit) {
 let best = null; for (const foe of state.units) {
  if (!foe.alive || foe.side === 'enemy') continue; if (!canAttack(state, unit, foe)) continue; const p = attackPreview(state, unit, foe);
  const value = p.dmg * p.hit / 100 + (p.lethal ? 30 : 0) + (foe.side === 'escort' ? 8 : 0); if (!best || value > best.value) best = { foe, value };
 }
 return best;
}
function trySpecial(state, unit) {
 if (unit.specialUsed || unit.ap < 1) return null; const ai = typeById(unit.typeId).ai; const events = []; if (ai === 'support') {
  const hurt = state.units.filter((u) => u.alive && u.side === 'enemy' &&
   u.hp < u.maxHp * 0.6 && dist(unit, u) <= 3)
   .sort((a, b) => a.hp - b.hp)[0]; if (hurt) {
   hurt.hp = Math.min(hurt.maxHp, hurt.hp + 8); unit.specialUsed = true; unit.ap -= 1;
   events.push({ type: 'heal', unitId: hurt.id, amount: 8, x: hurt.x, y: hurt.y });
   log(state, 'Tide Shaman mends ' + unitName(hurt) + ' for 8.'); return events;
  }
 }
 const players = aliveUnits(state, 'player'); if (!players.length) return null;
 const near = [...players].sort((a, b) => dist(unit, a) - dist(unit, b))[0]; if (dist(unit, near) > 4) return null;
 for (const [dx, dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
  const x = near.x + dx, y = near.y + dy; if (x < 0 || y < 0 || x > 9 || y > 7 || unitAt(state, x, y)) continue;
  const t = terrainAt(state, x, y); if (ai === 'igniter' && (t === 'plain' || t === 'forest')) {
   state.grid[y][x] = 'fire';
  } else if (ai === 'support' && ['plain', 'forest', 'fire'].includes(t)) {
   state.grid[y][x] = 'water';
  } else if (ai === 'raiser' && (t === 'plain' || t === 'forest')) {
   state.grid[y][x] = 'wall';
  } else continue; unit.specialUsed = true; unit.ap -= 1;
  events.push({ type: 'reshape', reshapeId: ai === 'igniter' ? 'ignite' : ai === 'support' ? 'flood' : 'raise',
   x, y, cost: 0, banner: unitName(unit).toUpperCase() + ' REDRAWS THE FIELD' });
  log(state, unitName(unit) + ' reshapes the field.'); return events;
 }
 return null;
}
// ---- per-foe turn: special behaviour, move, attack ----
function enemyAct(state, unit) {
 if (!unit.alive || unit.ap < 1 || state.result) return []; const ai = typeById(unit.typeId).ai;
 const shrineRush = state.battle.objective === 'defend' &&
  unit.typeId === 'raider'; const special = trySpecial(state, unit); if (special && unit.ap < 1) return special;
 const events = special || []; const atk = bestAttack(state, unit);
 if (atk && !shrineRush) return events.concat(doAttack(state, unit, atk.foe)); const target = shrineRush
  ? (objectiveTiles(state, 'shrine')[0] || pickTarget(state, unit))
  : pickTarget(state, unit); if (!target) return events; if (ai === 'guard' && dist(unit, target) > 4 && !atk) { unit.ap = 0; return events; }
 const range = moveRange(state, unit); let bestTile = null, bestScore = -Infinity;
 const stayScore = tileScore(state, unit, unit, target); for (const tile of range.values()) {
  const s = tileScore(state, unit, tile, target) +
   (shrineRush && terrainAt(state, tile.x, tile.y) === 'shrine' ? 50 : 0); if (s > bestScore) { bestScore = s; bestTile = tile; }
 }
 if (bestTile && bestScore > stayScore) {
  events.push(...doMove(state, unit, bestTile.x, bestTile.y));
 } else {
  unit.ap -= 1;
 }
 if (unit.ap >= 1 && !state.result) {
  const atk2 = bestAttack(state, unit); if (atk2) events.push(...doAttack(state, unit, atk2.foe));
 }
 return events;
}
export function exitDistanceField(state) {
 const exits = objectiveTiles(state, 'exit'); const field = new Map(); const queue = [];
 for (const e of exits) { field.set(key(e.x, e.y), 0); queue.push({ ...e, cost: 0 }); }
 while (queue.length) {
  queue.sort((a, b) => a.cost - b.cost); const cur = queue.shift(); if (cur.cost > field.get(key(cur.x, cur.y))) continue;
  for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
   const x = cur.x + dx, y = cur.y + dy; if (x < 0 || y < 0 || x > 9 || y > 7) continue; const t = terrainAt(state, x, y);
   if (t === 'wall') continue; const step = t === 'fire' ? 6 : t === 'water' || t === 'forest' || t === 'high' ? 2 : 1;
   const cost = cur.cost + step; const k = key(x, y); if (!field.has(k) || cost < field.get(k)) {
    field.set(k, cost); queue.push({ x, y, cost });
   }
  }
 }
 return field;
}
// ---- escort pathing and the enemy phase ----
export function moveEscort(state) {
 const esc = state.units.find((u) => u.id === state.escortId); if (!esc || !esc.alive || state.result) return [];
 const field = exitDistanceField(state); if (!field.size) return []; const curD = field.get(key(esc.x, esc.y));
 if (curD === undefined || curD === 0) return []; const ghost = { ...esc, move: 4, slow: 0 };
 const range = moveRange(state, ghost); let best = null, bestScore = Infinity; for (const tile of range.values()) {
  const d = field.get(key(tile.x, tile.y)); if (d === undefined) continue; const t = terrainAt(state, tile.x, tile.y);
  const score = d * 10 + (t === 'fire' ? 50 : t === 'water' ? 4 : 0) + tile.cost * 0.1 +
   (esc.prevPos && tile.x === esc.prevPos.x && tile.y === esc.prevPos.y ? 3 : 0); if (score < bestScore) { bestScore = score; best = tile; }
 }
 if (!best) return []; const bestD = field.get(key(best.x, best.y)); if (bestD > curD) return [];
 if (bestD === curD && terrainAt(state, best.x, best.y) === 'fire') return []; esc.prevPos = { x: esc.x, y: esc.y };
 esc.ap = 2; const events = doMove(state, esc, best.x, best.y);
 if (events.length) log(state, 'The Auditor advances toward the exit.'); return events;
}
export function enemySteps(state) {
 const steps = []; steps.push({ label: 'enemy-upkeep', run: () => startTurn(state, 'enemy') });
 for (const unit of state.units.filter((u) => u.side === 'enemy')) {
  steps.push({ label: 'enemy-act', unitId: unit.id, run: () => enemyAct(state, unit) });
 }
 steps.push({ label: 'escort', run: () => moveEscort(state) }); steps.push({ label: 'next-turn', run: () => {
  if (state.result) return []; state.turn++; state.phase = 'player'; const events = startTurn(state, 'player');
  checkEnd(state, events); return events;
 } }); return steps;
}
export function runEnemyPhase(state) {
 const all = []; for (const step of enemySteps(state)) {
  all.push(...step.run()); if (state.result) break;
 }
 return all;
}


// ---- intent forecast (pure, no mutation): mirrors enemyAct — attack in
// place, else best move tile (raiders rush shrine), then attack from there.
// [{unitId, kind:attack|shrine|advance|hold, tx, ty, targetId?, hit?, dmg?}]
export function forecastIntents(state) {
 const out = []; if (state.result) return out;
 for (const unit of aliveUnits(state, 'enemy')) {
  const ai = typeById(unit.typeId).ai, rush = state.battle.objective === 'defend' && unit.typeId === 'raider';
  const atk = rush ? null : bestAttack(state, unit);
  if (atk) { const p = attackPreview(state, unit, atk.foe);
   out.push({ unitId: unit.id, kind: 'attack', tx: atk.foe.x, ty: atk.foe.y, targetId: atk.foe.id,
    hit: p.hit, dmg: p.dmg, lethal: p.lethal }); continue; }
  const target = rush ? (objectiveTiles(state, 'shrine')[0] || pickTarget(state, unit)) : pickTarget(state, unit);
  if (!target) continue;
  if (ai === 'guard' && dist(unit, target) > 4) { out.push({ unitId: unit.id, kind: 'hold', tx: unit.x, ty: unit.y }); continue; }
  let bestTile = null, bestScore = -Infinity; const stay = tileScore(state, unit, unit, target);
  for (const tile of moveRange(state, unit).values()) {
   const sc = tileScore(state, unit, tile, target) + (rush && terrainAt(state, tile.x, tile.y) === 'shrine' ? 50 : 0);
   if (sc > bestScore) { bestScore = sc; bestTile = tile; } }
  const dest = bestTile && bestScore > stay ? bestTile : unit;
  if (rush) { out.push({ unitId: unit.id, kind: 'shrine', tx: target.x, ty: target.y, dx: dest.x, dy: dest.y }); continue; }
  const ox = unit.x, oy = unit.y; unit.x = dest.x; unit.y = dest.y; // probe attack, then restore
  const atk2 = bestAttack(state, unit), p2 = atk2 ? attackPreview(state, unit, atk2.foe) : null;
  unit.x = ox; unit.y = oy;
  out.push(atk2 ? { unitId: unit.id, kind: 'attack', tx: atk2.foe.x, ty: atk2.foe.y, targetId: atk2.foe.id,
    hit: p2.hit, dmg: p2.dmg, lethal: p2.lethal, dx: dest.x, dy: dest.y }
   : { unitId: unit.id, kind: 'advance', tx: target.x, ty: target.y, dx: dest.x, dy: dest.y });
 }
 return out;
}
