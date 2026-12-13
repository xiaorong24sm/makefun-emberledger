// EMBERLEDGER enemy AI — twelve behaviours (kite, hunter, guard, support,
// igniter, raiser, duelist, boss...) sharing tile scoring and attack
// choice, plus escort pathing and the animated enemy-phase step list.
import { typeById, typeOf } from './data.js'; import { dist, terrainAt, unitAt, moveRange, canAttack, attackPreview, doMove, doAttack,
 startTurn, checkEnd, objectiveTiles, log, key, aliveUnits, unitName, byId,
 dijkstra, DIRS, inBounds } from './sim.js'; function pickTarget(state, unit) {
 const foes = state.units.filter((u) => u.alive && u.side !== 'enemy'); if (!foes.length) return null;
 const ai = typeOf(unit).ai; const escort = foes.find((u) => u.side === 'escort'); if (ai === 'hunter') {
  if (escort && unit.typeId === 'hound') return escort;
  return [...foes].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || dist(unit, a) - dist(unit, b))[0];
 }
 if (ai === 'duelist' || ai === 'boss')
  return [...foes].filter((u) => u.side === 'player')
   .sort((a, b) => b.atk - a.atk || dist(unit, a) - dist(unit, b))[0] || foes[0];
 return [...foes].sort((a, b) => dist(unit, a) - dist(unit, b))[0];
}
function tileScore(state, unit, tile, target) {
 const ai = typeOf(unit).ai; const d = Math.abs(tile.x - target.x) + Math.abs(tile.y - target.y);
 const t = terrainAt(state, tile.x, tile.y); let score = 0; if (ai === 'kite') {
  score -= Math.abs(d - unit.rMax) * 3;         // stay at max range
  if (d < unit.rMin) score -= 20;
 } else {
  score -= d * 3; if (d >= unit.rMin && d <= unit.rMax) score += 12;
 }
 score += { high: 4, forest: 3, fire: -15, water: -6, ley: -2 }[t] || 0;
 return score;
}
function bestAttack(state, unit) {
 let best = null; for (const foe of state.units) {
  if (!foe.alive || foe.side === 'enemy') continue; if (!canAttack(state, unit, foe)) continue; const p = attackPreview(state, unit, foe);
  const value = p.dmg * p.hit / 100 + (p.lethal ? 30 : 0) + (foe.side === 'escort' ? 8 : 0); if (!best || value > best.value) best = { foe, value };
 }
 return best;
}
// ---- enemy specials: planSpecial is pure (forecast reads it), trySpecial
// applies the same plan. Heal (support) outranks reshaping the field.
const SPECIAL_TERRAIN = { igniter: ['plain', 'forest'], raiser: ['plain', 'forest'],
 support: ['plain', 'forest', 'fire'] };
const SPECIAL_KIND = { igniter: 'ignite', raiser: 'raise', support: 'flood' };
function planSpecial(state, unit, assumeAp) { // forecast assumes fresh 2 AP (upkeep resets)
 if (unit.specialUsed || (assumeAp ?? unit.ap) < 1) return null; const ai = typeOf(unit).ai;
 if (ai === 'support') {
  const hurt = aliveUnits(state, 'enemy')
   .filter((u) => u.hp < u.maxHp * 0.6 && dist(unit, u) <= 3)
   .sort((a, b) => a.hp - b.hp)[0];
  if (hurt) return { kind: 'heal', targetId: hurt.id, tx: hurt.x, ty: hurt.y, amount: 8 };
 }
 if (!SPECIAL_KIND[ai]) return null;
 const players = aliveUnits(state, 'player'); if (!players.length) return null;
 const near = [...players].sort((a, b) => dist(unit, a) - dist(unit, b))[0];
 if (dist(unit, near) > 4) return null;
 for (const [dx, dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
  const x = near.x + dx, y = near.y + dy;
  if (x < 0 || y < 0 || x > 9 || y > 7 || unitAt(state, x, y)) continue;
  if (SPECIAL_TERRAIN[ai].includes(terrainAt(state, x, y)))
   return { kind: SPECIAL_KIND[ai], tx: x, ty: y };
 }
 return null;
}
function trySpecial(state, unit) {
 const plan = planSpecial(state, unit); if (!plan) return null;
 unit.specialUsed = true; unit.ap -= 1;
 if (plan.kind === 'heal') {
  const hurt = byId(state, plan.targetId);
  hurt.hp = Math.min(hurt.maxHp, hurt.hp + plan.amount);
  log(state, 'Tide Shaman mends ' + unitName(hurt) + ' for 8.');
  return [{ type: 'heal', unitId: hurt.id, amount: plan.amount, x: hurt.x, y: hurt.y }];
 }
 state.grid[plan.ty][plan.tx] = { ignite: 'fire', flood: 'water', raise: 'wall' }[plan.kind];
 log(state, unitName(unit) + ' reshapes the field.');
 return [{ type: 'reshape', reshapeId: plan.kind, x: plan.tx, y: plan.ty, cost: 0,
  banner: unitName(unit).toUpperCase() + ' REDRAWS THE FIELD' }];
}
// Best move tile by tileScore (null = stay), shared by enemyAct + forecast.
function bestMoveTile(state, unit, target, rush) {
 let bestTile = null, bestScore = -Infinity;
 const stayScore = tileScore(state, unit, unit, target);
 for (const tile of moveRange(state, unit).values()) {
  const sc = tileScore(state, unit, tile, target) +
   (rush && terrainAt(state, tile.x, tile.y) === 'shrine' ? 50 : 0);
  if (sc > bestScore) { bestScore = sc; bestTile = tile; }
 }
 return bestTile && bestScore > stayScore ? bestTile : null;
}
// ---- per-foe turn: special behaviour, move, attack ----
function enemyAct(state, unit) {
 if (!unit.alive || unit.ap < 1 || state.result) return []; const ai = typeOf(unit).ai;
 const shrineRush = state.battle.objective === 'defend' &&
  unit.typeId === 'raider'; const special = trySpecial(state, unit); if (special && unit.ap < 1) return special;
 const events = special || []; const atk = bestAttack(state, unit);
 if (atk && !shrineRush) return events.concat(doAttack(state, unit, atk.foe)); const target = shrineRush
  ? (objectiveTiles(state, 'shrine')[0] || pickTarget(state, unit))
  : pickTarget(state, unit); if (!target) return events; if (ai === 'guard' && dist(unit, target) > 4 && !atk) { unit.ap = 0; return events; }
 const dest = bestMoveTile(state, unit, target, shrineRush);
 if (dest) events.push(...doMove(state, unit, dest.x, dest.y)); else unit.ap -= 1;
 if (unit.ap >= 1 && !state.result) {
  const atk2 = bestAttack(state, unit); if (atk2) events.push(...doAttack(state, unit, atk2.foe));
 }
 return events;
}
export function exitDistanceField(state) {
 const best = dijkstra(objectiveTiles(state, 'exit').map((e) => ({ ...e, cost: 0 })),
  (cur, relax) => {
   for (const [dx, dy] of DIRS) {
    const x = cur.x + dx, y = cur.y + dy; if (!inBounds(x, y)) continue;
    const t = terrainAt(state, x, y); if (t === 'wall') continue;
    relax(x, y, cur.cost + ({ fire: 6, water: 2, forest: 2, high: 2 }[t] || 1));
   }
  });
 return new Map([...best].map(([k, v]) => [k, v.cost]));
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
 const steps = [{ label: 'enemy-upkeep', run: () => startTurn(state, 'enemy') },
  ...state.units.filter((u) => u.side === 'enemy')
   .map((unit) => ({ label: 'enemy-act', unitId: unit.id, run: () => enemyAct(state, unit) })),
  { label: 'escort', run: () => moveEscort(state) }, { label: 'next-turn', run: () => {
  if (state.result) return []; state.turn++; state.phase = 'player'; const events = startTurn(state, 'player');
  checkEnd(state, events); return events;
 } }]; return steps;
}
export function runEnemyPhase(state) {
 const all = []; for (const step of enemySteps(state)) {
  all.push(...step.run()); if (state.result) break;
 }
 return all;
}


// ---- intent forecast (pure, no mutation): mirrors enemyAct — special
// first (planSpecial: ignite/raise/flood/heal), then attack in place, else
// best move tile (raiders rush shrine), then attack from there. A special
// spends 1 AP, so after one a foe can attack in place OR move, not both.
// [{unitId, kind:attack|shrine|advance|hold, tx, ty, targetId?, hit?, dmg?,
//   special?: {kind:ignite|raise|flood|heal, tx, ty, targetId?, amount?}}]
export function forecastIntents(state) {
 const out = []; if (state.result) return out;
 for (const unit of aliveUnits(state, 'enemy')) {
  const ai = typeOf(unit).ai, rush = state.battle.objective === 'defend' && unit.typeId === 'raider';
  const special = planSpecial(state, unit, 2);
  // Probe with the special applied: a raised wall blocks movement/LOS and
  // ignited/flooded tiles change tile scores, so attack + move choices
  // must see the redrawn field. Restored before the next foe (pure).
  const savedTile = special && special.kind !== 'heal' ? state.grid[special.ty][special.tx] : null;
  if (savedTile !== null)
   state.grid[special.ty][special.tx] = { ignite: 'fire', flood: 'water', raise: 'wall' }[special.kind];
  const base = { ...(special ? { special } : {}), unitId: unit.id };
  const atk = rush ? null : bestAttack(state, unit);
  let intent = null;
  if (atk) {
   const p = attackPreview(state, unit, atk.foe);
   intent = { ...base, kind: 'attack', tx: atk.foe.x, ty: atk.foe.y,
    targetId: atk.foe.id, hit: p.hit, dmg: p.dmg, lethal: p.lethal };
  } else {
   const target = rush ? (objectiveTiles(state, 'shrine')[0] || pickTarget(state, unit))
    : pickTarget(state, unit);
   if (!target || (ai === 'guard' && dist(unit, target) > 4)) {
    if (target || special) intent = { ...base, kind: 'hold', tx: unit.x, ty: unit.y };
   } else {
    const dest = bestMoveTile(state, unit, target, rush) || unit;
    if (rush) intent = { ...base, kind: 'shrine', tx: target.x, ty: target.y, dx: dest.x, dy: dest.y };
    else if (special) // AP spent on the special: move only, no attack after
     intent = { ...base, kind: 'advance', tx: target.x, ty: target.y, dx: dest.x, dy: dest.y };
    else {
     const ox = unit.x, oy = unit.y; unit.x = dest.x; unit.y = dest.y; // probe, then restore
     const atk2 = bestAttack(state, unit), p2 = atk2 ? attackPreview(state, unit, atk2.foe) : null;
     unit.x = ox; unit.y = oy;
     intent = atk2 ? { ...base, kind: 'attack', tx: atk2.foe.x, ty: atk2.foe.y,
       targetId: atk2.foe.id, hit: p2.hit, dmg: p2.dmg, lethal: p2.lethal, dx: dest.x, dy: dest.y }
      : { ...base, kind: 'advance', tx: target.x, ty: target.y, dx: dest.x, dy: dest.y };
    }
   }
  }
  if (savedTile !== null) state.grid[special.ty][special.tx] = savedTile;
  if (intent) out.push(intent);
 }
 return out;
}
