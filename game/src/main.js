// EMBERLEDGER shell — input, screen flow and presentation: turns sim
// event lists into animation, floats, banners and sound; owns keyboard
// and mouse, battle lifecycle, and the screenshot staging used for shots.
import { BATTLES, CLASSES, FOES, RELICS, MEDALS, typeById } from './data.js';
import { createBattle, doMove, doAttack, doAbility, doReshape, canAttack, unitAt,
 starsFor, dailyBattle, endlessBattle, reshapeCost, key, aliveUnits, surrender, stalemateHint } from './sim.js'; import { enemySteps } from './ai.js';
import { loadProfile, storeProfile, applyBattleResult, draftChoices, sanitizeProfile } from './save.js';
import { render, BOARD, W, H, objectiveLine } from './render.js'; import { sfx, setMuted, unlockAudio } from './audio.js';
const canvas = document.getElementById('game'); canvas.width = W; canvas.height = H; const ctx = canvas.getContext('2d');
const nowMs = () => performance.now();
const statusEl = document.getElementById('status'); const params = new URLSearchParams(location.search);
const shotMode = params.get('shot'); const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches; const todayStr = () => {
 const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
  String(d.getDate()).padStart(2, '0');
}; const G = {
 screen: 'title', profile: loadProfile(localStorage), battle: null, battleIndex: -1,
 selectedId: null, mode: 'move', hover: null, hoverTile: null, cursor: null,
 buttons: [], banner: null, toast: null, floats: [], animOffsets: new Map(), flash: new Map(),
 facing: new Map(), projectiles: [], slashes: [], bolts: [], rings: [], deathFx: [],
 tileFx: [], stagedChip: null, shakeUntil: 0, shakeMag: 0,
 busy: false, queue: [], nextStepAt: 0, draft: null, settlement: null,
 collectionTab: 'codex', atlasFocus: null, backTo: 'title',
 dailyLabel: todayStr(), muted: false, reducedMotion, applied: false, undo: null, speed: 1,
}; G.muted = G.profile.muted; setMuted(G.muted); G.speed = G.profile.speed === 2 ? 2 : 1; function save() { if (!shotMode) storeProfile(localStorage, G.profile); }
function announce(msg) { if (statusEl) statusEl.textContent = msg; }
function toast(text, ms = 2600) { G.toast = { text, until: nowMs() + ms }; }
function banner(text, sub = '', ms = 1500) {
 G.banner = { text, sub, until: nowMs() + ms, dur: ms };
}
function floatAt(x, y, text, color = '#f5ecd7', size = 20) {
 G.floats.push({ x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + y * BOARD.tile + 18, text, color, size, born: nowMs() });
}
const PROJECTILE_KIND = { archer: 'arrow', crossbowman: 'bolt', slinger: 'stone',
 pyromancer: 'flame', cultist: 'flame', hydromancer: 'drop', shaman: 'drop',
 stormcaller: 'bolt', cleric: 'light', geomancer: 'stone' }; const tilePx = (x, y) => ({ x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
 y: BOARD.y + y * BOARD.tile + BOARD.tile / 2 }); function shake(mag) {
 if (reducedMotion) return; G.shakeMag = Math.max(G.shakeMag, mag); G.shakeUntil = nowMs() + 320;
}
function faceToward(unit, x) {
 if (unit && x !== unit.x) G.facing.set(unit.id, x > unit.x ? 1 : -1);
}
function launchProjectile(att, def) {
 const a = tilePx(att.x, att.y), b = tilePx(def.x, def.y); const kind = PROJECTILE_KIND[att.typeId] || 'spark';
 G.projectiles.push({ x0: a.x, y0: a.y - 34, x1: b.x, y1: b.y - 30,
  born: nowMs(), dur: 300 + Math.abs(def.x - att.x) * 55,
  arc: kind === 'arrow' || kind === 'stone' ? 44 : 16,
  kind, color: typeById(att.typeId).color }); sfx.shoot();
}
// ---- event presentation: animation, floats, banners, sound ----
function present(events) {
 for (const ev of events) {
  if (ev.type === 'move') {
   sfx.move(); const unit = G.battle.units.find((u) => u.id === ev.unitId); if (unit && ev.path && ev.path.length && !reducedMotion) {
    const pts = [tilePx(ev.from.x, ev.from.y), ...ev.path.map((pt) => tilePx(pt.x, pt.y))]; G.animOffsets.set(unit.id, { x: 0, y: 0, path: pts,
     dest: tilePx(unit.x, unit.y), born: nowMs(),
     dur: Math.max(140, pts.length * 150 / G.speed) }); faceToward(unit, ev.path[ev.path.length - 1].x);
   }
  } else if (ev.type === 'hit' || ev.type === 'counter' || ev.type === 'miss') {
   const att = G.battle.units.find((u) => u.id === ev.attId); const def = G.battle.units.find((u) => u.id === ev.defId);
   if (ev.type === 'miss') { sfx.miss(); floatAt(ev.x, ev.y, 'MISS ' + ev.hit + '%', '#b8a888', 17); }
   else if (ev.type === 'counter') {
    sfx.counter(); if (att) floatAt(att.x, att.y, 'COUNTER', '#f2762e', 16);
   } else sfx.hit(); if (att && def) {
    faceToward(att, def.x); const d = Math.abs(att.x - def.x) + Math.abs(att.y - def.y); if (!reducedMotion && d > 1) launchProjectile(att, def);
    else if (!reducedMotion) {
     const c = tilePx(def.x, def.y); G.slashes.push({ x: c.x, y: c.y - 28, born: nowMs(),
      dir: def.x >= att.x ? 1 : -1, color: typeById(att.typeId).color }); sfx.slash(); G.animOffsets.set(att.id, { x: 0, y: 0,
      sx: Math.sign(def.x - att.x) * 20, sy: Math.sign(def.y - att.y) * 20,
      born: nowMs(), dur: 260, lunge: true });
    }
    if (ev.type !== 'miss') G.flash.set(def.id, nowMs());
   }
  }
  else if (ev.type === 'damage') {
   floatAt(ev.x, ev.y, '-' + ev.amount, ev.source === 'fire' ? '#f2762e' : '#ffb3a3',
    ev.amount >= 9 ? 27 : 22); if (ev.amount >= 9) shake(6);
  } else if (ev.type === 'kill') {
   sfx.kill(); shake(5); floatAt(ev.x, ev.y, 'CROSSED OUT', '#e8b34b', 17); const dead = G.battle.units.find((u) => u.id === ev.unitId);
   if (dead && !reducedMotion) G.deathFx.push({ typeId: dead.typeId, side: dead.side,
    x: ev.x, y: ev.y, born: nowMs(),
    facing: G.facing.get(dead.id) || (dead.side === 'enemy' ? -1 : 1) });
  }
  else if (ev.type === 'heal') {
   sfx.heal(); floatAt(ev.x, ev.y, '+' + ev.amount + ' HP', '#7ec850', 20); const c = tilePx(ev.x, ev.y);
   G.rings.push({ x: c.x, y: c.y - 16, born: nowMs(), color: '#7ec850', maxR: 46 });
  } else if (ev.type === 'reshape') {
   sfx[ev.reshapeId] && sfx[ev.reshapeId](); if (ev.banner) banner(ev.banner, ev.reshapeId === 'flood' ? 'Flooded foes: +40% to be hit, slowed' :
    ev.reshapeId === 'ignite' ? 'Burning tile: 3 damage per turn' : 'Wall blocks movement and sight');
   if (ev.cost) floatAt(ev.x, ev.y, '-' + ev.cost, '#e8b34b', 20);
   if (!reducedMotion) G.tileFx.push({ x: ev.x, y: ev.y, kind: ev.reshapeId, born: nowMs() }); if (ev.reshapeId === 'raise') shake(4);
  } else if (ev.type === 'ability') {
   if (ev.kind === 'chain') sfx.chain(); else sfx.ability(); if (ev.banner) banner(ev.banner);
   const unit = G.battle.units.find((u) => u.id === ev.unitId); const c = tilePx(ev.x, ev.y); if (!reducedMotion && unit) {
    const a = tilePx(unit.x, unit.y); if (ev.kind === 'chain' || ev.kind === 'pierce') {
     const pts = [{ x: a.x, y: a.y - 40 }]; for (let i = 1; i < 5; i++) {
      const k = i / 5; pts.push({ x: a.x + (c.x - a.x) * k + (i % 2 ? 12 : -12),
       y: a.y - 40 + (c.y - 30 - (a.y - 40)) * k + (i % 2 ? -10 : 8) });
     }
     pts.push({ x: c.x, y: c.y - 30 }); G.bolts.push({ pts, born: nowMs(),
      color: ev.kind === 'chain' ? '#b78ef0' : '#f2762e' }); shake(4);
    } else if (ev.kind === 'volley') {
     for (let i = 0; i < 6; i++) {
      const tx = ev.x + (i % 3) - 1, ty = ev.y + Math.floor(i / 3) - 1; const b = tilePx(tx, ty);
      G.projectiles.push({ x0: a.x, y0: a.y - 44, x1: b.x, y1: b.y - 8,
       born: nowMs() + i * 45, dur: 380, arc: 90,
       kind: 'arrow', color: '#7ec850' });
     }
     sfx.shoot();
    } else if (ev.kind === 'quake') {
     G.rings.push({ x: a.x, y: a.y, born: nowMs(), color: '#c98a4b', maxR: 165 }); shake(7);
    } else if (ev.kind === 'duel') {
     G.slashes.push({ x: c.x, y: c.y - 28, born: nowMs(), dir: 1, color: '#e65a8a' }); sfx.slash();
    } else if (['ignite', 'flood', 'raise'].includes(ev.kind)) {
     G.tileFx.push({ x: ev.x, y: ev.y, kind: ev.kind, born: nowMs() });
    } else {
     G.rings.push({ x: a.x, y: a.y - 18, born: nowMs(),
      color: typeById(unit.typeId).color, maxR: 52 });
    }
   }
  } else if (ev.type === 'momentum') { sfx.momentum(); toast('+' + ev.amount + ' Momentum (' + ev.why + ')', 1600); }
  else if (ev.type === 'shrine-warning') banner('SHRINE THREATENED',
   ev.count >= 2 ? 'Drive them off NOW or the shrine falls!' : 'Drive the foe off within two turns!', 1800);
  else if (ev.type === 'stalemate') banner('STALEMATE', stalemateHint(G.battle), 2600);
  else if (ev.type === 'end') { if (ev.result === 'defeat') shake(7); onBattleEnd(ev.result); }
 }
}
// ---- battle lifecycle ----
function startBattle(battleDef, battleIndex, mode, wave = 0) {
 const seed = mode === 'daily' ? Number(todayStr().replaceAll('-', ''))
  : (Date.now() % 1000000000) + battleIndex * 7919 + wave * 104729; G.battle = createBattle({ battle: battleDef, squadIds: G.profile.squad,
  relicIds: G.profile.relics, seed: shotMode ? 20261214 : seed, mode, wave }); G.battleIndex = battleIndex;
 G.screen = 'battle'; G.selectedId = G.battle.units.find((u) => u.side === 'player')?.id ?? null; G.mode = 'move';
 G.applied = false; G.settlement = null; G.draft = null; G.queue = []; G.busy = false; G.undo = null;
 banner(battleDef.name.toUpperCase(), battleDef.brief, 2100); announce(battleDef.name + '. ' + battleDef.brief);
}
function onBattleEnd(result) {
 if (G.applied) return; G.applied = true; const stars = starsFor(G.battle);
 const applied = applyBattleResult(G.profile, G.battle, G.battleIndex, stars, todayStr());
 G.settlement = { stars, ...applied }; G.draft = result === 'victory' && G.battle.mode !== 'endless'
  ? draftChoices(G.profile, Date.now() % 100000) : []; save(); if (result === 'victory') sfx.victory(); else sfx.defeat();
 if (applied.unlockedClass) setTimeout(() => sfx.unlock(), 500);
 setTimeout(() => { if (G.screen === 'battle' && G.battle?.result) { G.banner = null; G.screen = 'settlement'; } }, reducedMotion ? 60 : 900);
 announce(result === 'victory' ? 'Victory.' : 'Defeat.');
}
function endTurn() {
 if (!G.battle || G.busy || G.battle.phase !== 'player' || G.battle.result) return; sfx.endTurn(); G.battle.phase = 'enemy';
 G.mode = 'move'; G.queue = enemySteps(G.battle); G.busy = true; G.nextStepAt = nowMs() + (reducedMotion ? 30 : 350 / G.speed); G.undo = null;
 banner('ENEMY PHASE', '', 800);
}
function selected() {
 return G.battle?.units.find((u) => u.id === G.selectedId && u.alive) || null;
}
// ---- input: tile clicks, buttons, keyboard ----
function tileAction(x, y) {
 const state = G.battle; if (!state || G.busy || state.phase !== 'player' || state.result) return;
 const clicked = unitAt(state, x, y); if (G.mode.startsWith('reshape:')) {
  const rid = G.mode.split(':')[1]; const events = doReshape(state, rid, x, y); if (events.length) { G.undo = null;
   present(events); if (state.momentum < reshapeCost(state, rid) || state.reshapesThisTurn >= 2) G.mode = 'move';
  } else toast('Cannot reshape there, or not enough Momentum.'); return;
 }
 const sel = selected(); if (sel && sel.side === 'player' && G.mode === 'ability') {
  const events = doAbility(state, sel, x, y); if (events.length) { G.undo = null; present(events); G.mode = sel.ap >= 1 ? 'move' : 'move'; return; }
 }
 if (sel && sel.side === 'player' && G.mode === 'attack' && clicked && clicked.side === 'enemy') {
  if (canAttack(state, sel, clicked)) { G.undo = null; present(doAttack(state, sel, clicked)); G.mode = 'move'; return; }
  toast('Out of range or no line of sight.'); return;
 }
 if (clicked) {
  G.selectedId = clicked.id; G.mode = clicked.side === 'player' && clicked.ap >= 1 ? 'move' : 'move'; sfx.select(); return;
 }
 if (sel && sel.side === 'player' && G.mode === 'move' && sel.ap >= 1) {
  const snap = { unitId: sel.id, x: sel.x, y: sel.y, ap: sel.ap, slow: sel.slow, logLen: state.log.length };
  const events = doMove(state, sel, x, y);
  if (events.length) { G.undo = state.result ? null : snap; present(events); }
  else toast('That tile is out of movement range.');
 }
}
function handleAction(action) {
 const p = G.profile; if (action === 'menu') { G.screen = 'title'; G.battle = null; G.busy = false; G.queue = []; }
 else if (action === 'help') { if (G.screen === 'help') G.screen = G.backTo || 'title';
  else { G.backTo = G.screen; G.screen = 'help'; } }
 else if (action === 'back') { G.screen = G.backTo === 'help' ? 'title' : G.backTo; }
 else if (action === 'mute') { G.muted = !G.muted; p.muted = G.muted; setMuted(G.muted); save(); }
 else if (action === 'atlas') { G.screen = 'atlas'; }
 else if (action === 'collection') { G.backTo = G.screen; G.screen = 'collection'; }
 else if (action.startsWith('tab:')) G.collectionTab = action.slice(4);
 else if (action.startsWith('battle:')) {
  const i = Number(action.slice(7)); startBattle(BATTLES[i], i, 'campaign');
 } else if (action.startsWith('squad:')) {
  const id = action.slice(6); if (p.squad.includes(id)) {
   if (p.squad.length > 3) p.squad = p.squad.filter((s) => s !== id);
   else toast('Field at least 3 units.');
  } else if (p.squad.length < 6) p.squad.push(id);
  else toast('Squad is full (6). Remove someone first.'); sfx.select(); save();
 } else if (action === 'daily') startBattle(dailyBattle(todayStr()), -1, 'daily');
 else if (action === 'endless') startBattle(endlessBattle(1), -1, 'endless', 1);
 else if (action === 'nextWave') startBattle(endlessBattle(G.battle.wave + 1), -1, 'endless', G.battle.wave + 1);
 else if (action === 'retry') {
  if (G.battle.mode === 'campaign') startBattle(BATTLES[G.battleIndex], G.battleIndex, 'campaign');
  else if (G.battle.mode === 'daily') startBattle(dailyBattle(todayStr()), -1, 'daily');
  else startBattle(endlessBattle(G.battle.wave), -1, 'endless', G.battle.wave);
 } else if (action === 'toDraft') G.screen = 'draft';
 else if (action.startsWith('draft:')) {
  const id = action.slice(6); if (!p.relics.includes(id)) p.relics.push(id); p.stats.relics = p.relics.length; G.draft = [];
  sfx.draft(); toast('Relic claimed: ' + RELICS.find((r) => r.id === id).name, 3200); save(); G.screen = 'atlas';
 } else if (action.startsWith('reshape:')) {
  G.mode = G.mode === action ? 'move' : action; sfx.select();
 } else if (action.startsWith('mode:')) { G.mode = action.slice(5); sfx.select(); }
 else if (action === 'wait') {
  const sel = selected(); if (sel) { sel.ap = 0; G.undo = null; sfx.select(); advanceSelection(); }
 } else if (action === 'undo') undoMove();
 else if (action === 'surrender') {
  if (G.battle && !G.busy && (G.battle.stale || 0) >= 3) { G.undo = null; present(surrender(G.battle)); }
 }
 else if (action === 'speed') { G.speed = G.speed === 2 ? 1 : 2; p.speed = G.speed; save();
  toast('Battle speed ' + G.speed + 'x'); }
 else if (action === 'endTurn') endTurn();
}
function undoMove() { // take back last move, only before attack/ability/reshape
 const u = G.undo, state = G.battle;
 if (!u || !state || G.busy || state.result || state.phase !== 'player') return;
 const unit = state.units.find((x) => x.id === u.unitId);
 if (!unit || !unit.alive || unitAt(state, u.x, u.y)) { G.undo = null; return; }
 unit.x = u.x; unit.y = u.y; unit.ap = u.ap; unit.slow = u.slow;
 state.log.length = Math.min(state.log.length, u.logLen);
 state.log.push(typeById(unit.typeId).name + ' steps back (move undone).');
 G.animOffsets.delete(unit.id); G.selectedId = unit.id; G.mode = 'move'; G.undo = null; sfx.select();
}
function advanceSelection() {
 const next = G.battle.units.find((u) => u.alive && u.side === 'player' && u.ap >= 1); if (next) { G.selectedId = next.id; G.mode = 'move'; }
}
function canvasPos(ev) {
 const rect = canvas.getBoundingClientRect(); return { x: (ev.clientX - rect.left) / rect.width * W, y: (ev.clientY - rect.top) / rect.height * H };
}
canvas.addEventListener('pointermove', (ev) => {
 G.hover = canvasPos(ev); const tx = Math.floor((G.hover.x - BOARD.x) / BOARD.tile); const ty = Math.floor((G.hover.y - BOARD.y) / BOARD.tile);
 G.hoverTile = tx >= 0 && tx < 10 && ty >= 0 && ty < 8 ? { x: tx, y: ty } : null; if (G.screen === 'atlas') {
  const btn = G.buttons.find((b) => b.action.startsWith('battle:') &&
   G.hover.x >= b.x && G.hover.x <= b.x + b.w && G.hover.y >= b.y && G.hover.y <= b.y + b.h); if (btn) G.atlasFocus = Number(btn.action.slice(7));
 }
}); canvas.addEventListener('pointerdown', (ev) => {
 if (ev.isTrusted) unlockAudio(); const pos = canvasPos(ev); const btn = [...G.buttons].reverse().find((b) =>
  pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h); if (btn) { handleAction(btn.action); return; }
 if (G.screen === 'battle') { // act on the pressed tile, not stale hover (touch/pen)
  const tx = Math.floor((pos.x - BOARD.x) / BOARD.tile), ty = Math.floor((pos.y - BOARD.y) / BOARD.tile);
  if (tx >= 0 && tx < 10 && ty >= 0 && ty < 8) { G.hoverTile = { x: tx, y: ty }; tileAction(tx, ty); }
 }
}); document.addEventListener('keydown', (ev) => {
 if (ev.isTrusted) unlockAudio(); const k = ev.key.toLowerCase(); if (k === 'h') { handleAction('help'); return; }
 if (G.screen !== 'battle' || !G.battle) { // keyboard path through every screen
  if (k === 'escape') handleAction('back');
  else if (G.screen === 'draft' && ['1', '2', '3'].includes(k) && G.draft?.[+k - 1])
   handleAction('draft:' + G.draft[+k - 1].id);
  else if (k === 'enter' || k === ' ') {
   if (G.screen === 'title') handleAction('atlas');
   else if (G.screen === 'atlas') handleAction('battle:' + (G.atlasFocus || 0));
   else if (G.screen === 'settlement') handleAction(G.draft?.length ? 'toDraft'
    : G.battle?.mode === 'endless' && G.battle.result === 'victory' ? 'nextWave'
    : G.battle?.result === 'defeat' ? 'retry' : 'atlas');
   else if (G.screen === 'draft' && G.draft?.[0]) handleAction('draft:' + G.draft[0].id);
   else handleAction('back');
   ev.preventDefault();
  }
  return;
 }
 if (!G.cursor) { const s = selected(); G.cursor = s ? { x: s.x, y: s.y } : { x: 0, y: 0 }; }
 const moves = { arrowup: [0,-1], w: [0,-1], arrowdown: [0,1], s: [0,1],
  arrowleft: [-1,0], a: [-1,0], arrowright: [1,0], d: [1,0] }; if (moves[k]) {
  G.cursor.x = Math.max(0, Math.min(9, G.cursor.x + moves[k][0]));
  G.cursor.y = Math.max(0, Math.min(7, G.cursor.y + moves[k][1])); G.hoverTile = { ...G.cursor }; ev.preventDefault();
 } else if (k === 'enter' || k === ' ') { tileAction(G.cursor.x, G.cursor.y); ev.preventDefault(); }
 else if (G.busy) return; // mode/selection keys wait out the enemy phase
 else if (k === 'tab') {
  const allies = aliveUnits(G.battle, 'player');
  const idx = allies.findIndex((u) => u.id === G.selectedId); const next = allies[(idx + 1) % allies.length];
  if (next) { G.selectedId = next.id; G.cursor = { x: next.x, y: next.y }; G.mode = 'move'; }
  ev.preventDefault();
 } else if (k === '1') handleAction('reshape:raise');
 else if (k === '2') handleAction('reshape:flood');
 else if (k === '3') handleAction('reshape:ignite');
 else if (k === 'm') G.mode = 'move';
 else if (k === 'f') G.mode = 'attack';
 else if (k === 'q') G.mode = 'ability';
 else if (k === 'e') endTurn();
 else if (k === 'u') undoMove();
 else if (k === 'x') handleAction('speed');
 else if (k === 'escape') G.mode = 'move';
});
// ---- screenshot staging and the frame loop ----
function stageShot(shot) {
 const p = sanitizeProfile({
  cleared: [0,1,2,3,4,5,6,7],
  stars: { 0:3, 1:3, 2:2, 3:3, 4:2, 5:3, 6:2, 7:3 },
  unlockedClasses: 12,
  squad: ['vanguard','archer','stormcaller','hydromancer','skirmisher','banneret'],
  relics: ['sharpened-quill','iron-binding','thick-pages','steady-hand','blood-ledger','ley-lens','forest-pass','waders','ember-cloak','high-ledger','counter-seal'],
  codex: [...CLASSES.map((c) => c.id), ...FOES.slice(0, 8).map((f) => f.id)],
  medals: MEDALS.slice(0, 18).map((m) => m.id),
  stats: { wins: 8, kills: 64, reshapes: 47, floods: 16, ignites: 15, raises: 16,
   momentumSpent: 132, parWins: 6, flawless: 4, counters: 12, heals: 9, leyTurns: 14,
   routs: 3, seizes: 2, defends: 1, escorts: 1, survives: 1, dailies: 2, endlessWave: 4 },
  endlessBest: 4,
 }); G.profile = p; if (shot === 'atlas') { G.screen = 'atlas'; G.atlasFocus = 8; return; }
 if (shot === 'collection') { G.screen = 'collection'; G.collectionTab = 'codex'; return; }
 startBattle(BATTLES[8], 8, 'campaign'); const state = G.battle; state.turn = 5; state.momentum = 7;
 const spots = [[2,6],[2,2],[3,4],[1,5],[6,4],[2,3]]; state.units.filter((u) => u.side === 'player').forEach((u, i) => {
  u.x = spots[i][0]; u.y = spots[i][1]; u.hp = Math.max(6, u.maxHp - [4, 3, 2, 0, 5, 1][i]); G.facing.set(u.id, 1);
 }); state.grid[5][6] = 'wall';   // a wall the Warden raised last turn
 state.grid[3][6] = 'fire';   // cultist's ignited tile
 const foes = state.units.filter((u) => u.side === 'enemy'); const foeSpots = [[7,3],[8,2],[5,4],[6,6],[9,5],[7,7],[6,2]];
 foes.forEach((u, i) => { u.x = foeSpots[i][0]; u.y = foeSpots[i][1]; u.hp = Math.max(4, u.maxHp - [6, 4, 9, 3, 5, 7, 2][i]);
  G.facing.set(u.id, -1); }); state.delta = { kills: 3, reshapes: 4, floods: 2, ignites: 1, raises: 1,
  momentumSpent: 11, counters: 2, heals: 1, leyTurns: 3 };
 state.log = ['Battle 9/12 — Floodgate Ledger', 'Stormcaller chains lightning through floodwater.',
  'FLOOD at 6,5 for 3 Momentum.', 'Raider is crossed out. +2 Momentum (kill).',
  'Ley tiles grant Momentum.', 'Stormcaller preview: 98% hit, 7 damage.']; const storm = state.units.find((u) => u.typeId === 'stormcaller');
 const brute = state.units.find((u) => u.typeId === 'brute'); G.selectedId = storm.id; if (shot === 'cover') {
  G.mode = 'move'; G.hoverTile = { x: brute.x, y: brute.y };
  G.undo = { unitId: storm.id, x: 3, y: 5, ap: 2, slow: 0, logLen: state.log.length };
  G.banner = { text: 'FLOOD  -3 MOMENTUM', sub: 'Brute flooded: +40% to be hit · Turn 5 vs par 7 · Battle 9/12',
   until: nowMs() + 60000, dur: 60000 }; G.stagedChip = { x: 4, y: 4, text: 'FLOOD -3' };
  G.tileFx.push({ x: brute.x, y: brute.y, kind: 'flood', born: nowMs() + 2850 });
  const a = tilePx(storm.x, storm.y), b = tilePx(brute.x, brute.y); G.projectiles.push({ x0: a.x, y0: a.y - 34, x1: b.x, y1: b.y - 30,
   born: nowMs() + 2850, dur: 640, arc: 16, kind: 'bolt', color: '#b78ef0' });
  floatAt(brute.x, brute.y, '-7', '#ffb3a3', 24); G.floats[G.floats.length - 1].born += 2850; G.floats[G.floats.length - 1].y += 58; G.floats[G.floats.length - 1].x += 42;
 } else if (shot === 'settlement') {
  state.result = 'victory'; state.turn = 6; G.applied = true; G.settlement = { stars: 3, newCodex: ['shaman'], newMedals: [MEDALS[17]],
   unlockedClass: null }; G.draft = draftChoices(p, 4242); G.banner = null; G.screen = 'settlement';
 }
}
if (shotMode) stageShot(shotMode);
function frame(now) {
 if (G.screen === 'battle' && G.busy && G.queue.length && now >= G.nextStepAt) { // Help/Menu pause the phase
  const step = G.queue.shift(); present(step.run()); if (!G.queue.length || (G.battle && G.battle.result)) {
   G.busy = false; G.queue = []; advanceSelection(); if (G.battle && !G.battle.result && G.battle.phase === 'player') {
    banner('YOUR TURN', 'Turn ' + G.battle.turn + ' · ' + objectiveLine(G.battle), 1150); sfx.turn();
   }
  } else {
   G.nextStepAt = now + (reducedMotion ? 40 : 430 / G.speed);
  }
 }
 for (const [id, off] of G.animOffsets) {
  const age = (now - off.born) / off.dur; if (age >= 1) { G.animOffsets.delete(id); continue; }
  if (off.lunge) { const k = Math.sin(age * Math.PI); off.x = off.sx * k; off.y = off.sy * k; }
  else if (off.path) {
   const segs = off.path.length - 1; const pos = Math.min(segs - 0.0001, age * segs); const i = Math.floor(pos), k = pos - i;
   const a = off.path[i], b = off.path[i + 1]; off.x = a.x + (b.x - a.x) * k - off.dest.x;
   off.y = a.y + (b.y - a.y) * k - off.dest.y; if (b.x !== a.x) G.facing.set(id, b.x > a.x ? 1 : -1);
  }
 }
 G.floats = G.floats.filter((f) => now - f.born < 1150); G.projectiles = G.projectiles.filter((p) => now - p.born < p.dur + 60);
 G.slashes = G.slashes.filter((p) => now - p.born < 320); G.bolts = G.bolts.filter((p) => now - p.born < 360);
 G.rings = G.rings.filter((p) => now - p.born < 580); G.deathFx = G.deathFx.filter((p) => now - p.born < 800);
 G.tileFx = G.tileFx.filter((p) => now - p.born < 640); if (now >= G.shakeUntil) G.shakeMag = 0; render(G, ctx, now); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);


