// EMBERLEDGER profile — fuzz-safe load/store, collection accounting
// (24 codex + 24 relics + 36 medals = 84), medal awards, battle-result
// bookkeeping and the post-victory relic draft (choose 1 of 3).
import { CLASSES, FOES, RELICS, MEDALS, BATTLES, COLLECTION_TOTAL } from './data.js'; const SAVE_KEY = 'emberledger-save-v1';
export const STAT_KEYS = ['wins','routs','seizes','defends','escorts','survives','parWins','stars',
 'flawless','reshapes','floods','ignites','raises','momentumSpent','kills','counters','heals',
 'leyTurns','relics','codex','dailies','endlessWave','battles']; export function defaultProfile() {
 return {
  cleared: [],            // battle indexes won
  stars: {},              // battleIndex -> best stars
  unlockedClasses: 4,     // first N classes available
  squad: CLASSES.slice(0, 4).map((c) => c.id),
  relics: [], codex: [], medals: [],
  stats: Object.fromEntries(STAT_KEYS.map((k) => [k, 0])),
  dailyDone: [], endlessBest: 0, muted: false, speed: 1,
 };
}
const cleanList = (v, valid) => Array.isArray(v)
 ? [...new Set(v.filter((x) => valid.includes(x)))] : []; const cleanNum = (v, lo, hi, dflt) =>
 (typeof v === 'number' && Number.isFinite(v)) ? Math.max(lo, Math.min(hi, Math.floor(v))) : dflt; export function sanitizeProfile(raw) {
 const p = defaultProfile(); if (!raw || typeof raw !== 'object') return p;
 p.cleared = cleanList(raw.cleared, BATTLES.map((_, i) => i)); if (raw.stars && typeof raw.stars === 'object') {
  for (const [k, v] of Object.entries(raw.stars)) {
   const idx = Number(k); if (Number.isInteger(idx) && idx >= 0 && idx < BATTLES.length)
    p.stars[idx] = cleanNum(v, 0, 3, 0);
  }
 }
 p.unlockedClasses = cleanNum(raw.unlockedClasses, 4, CLASSES.length, 4);
 const classIds = CLASSES.slice(0, p.unlockedClasses).map((c) => c.id); p.squad = cleanList(raw.squad, classIds).slice(0, 6);
 if (p.squad.length < 3) p.squad = classIds.slice(0, Math.min(6, classIds.length)); p.relics = cleanList(raw.relics, RELICS.map((r) => r.id));
 p.codex = cleanList(raw.codex, [...CLASSES, ...FOES].map((t) => t.id));
 p.medals = cleanList(raw.medals, MEDALS.map((m) => m.id)); if (raw.stats && typeof raw.stats === 'object')
  for (const k of STAT_KEYS) p.stats[k] = cleanNum(raw.stats[k], 0, 1e9, 0); const validDate = (d) => { const m = typeof d === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
   if (!m) return false; const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
   return dt.getUTCFullYear() === +m[1] && dt.getUTCMonth() === +m[2] - 1 && dt.getUTCDate() === +m[3]; };
  p.dailyDone = Array.isArray(raw.dailyDone)
  ? [...new Set(raw.dailyDone.filter(validDate))].slice(-60) : []; p.endlessBest = cleanNum(raw.endlessBest, 0, 999, 0); p.muted = raw.muted === true; p.speed = raw.speed === 2 ? 2 : 1; p.stats.relics = p.relics.length;
 p.stats.codex = p.codex.length; p.stats.dailies = p.dailyDone.length; p.stats.stars = Object.values(p.stars).reduce((a, b) => a + b, 0);
 p.stats.endlessWave = Math.max(p.stats.endlessWave, p.endlessBest); return p;
}
// ---- load/store and collection accounting ----
export function loadProfile(storage) {
 try {
  const raw = storage.getItem(SAVE_KEY); return sanitizeProfile(raw ? JSON.parse(raw) : null);
 } catch { return defaultProfile(); }
}
export function storeProfile(storage, profile) {
 try { storage.setItem(SAVE_KEY, JSON.stringify(profile)); } catch { /* private mode */ }
}
export function collectionCount(p) {
 return p.codex.length + p.relics.length + p.medals.length;
}
export function collectionPct(p) {
 return Math.round(collectionCount(p) / COLLECTION_TOTAL * 100);
}
export function awardMedals(p) {
 const fresh = []; for (const m of MEDALS) {
  if (!p.medals.includes(m.id) && (p.stats[m.stat] || 0) >= m.goal) {
   p.medals.push(m.id); fresh.push(m);
  }
 }
 return fresh;
}
// ---- results, medals, relic draft ----
export function applyBattleResult(p, state, battleIndex, stars, dateStr) {
 const d = state.delta; p.stats.battles++;
 for (const k of ['kills','reshapes','floods','ignites','raises','momentumSpent','counters','heals','leyTurns'])
  p.stats[k] += d[k] || 0; const newCodex = []; for (const id of [...state.fielded, ...state.defeated]) {
  if (!p.codex.includes(id)) { p.codex.push(id); newCodex.push(id); }
 }
 p.stats.codex = p.codex.length; let unlockedClass = null; if (state.result === 'victory') {
  p.stats.wins++; const obj = state.battle.objective; if (obj === 'rout') p.stats.routs++;
  if (obj === 'seize') p.stats.seizes++; if (obj === 'defend') p.stats.defends++; if (obj === 'escort') p.stats.escorts++;
  if (obj === 'survive') p.stats.survives++; if (state.turn <= state.battle.par) p.stats.parWins++;
  if (state.deaths === 0) p.stats.flawless++; if (state.mode === 'campaign' && battleIndex >= 0) {
   if (!p.cleared.includes(battleIndex)) p.cleared.push(battleIndex); p.stars[battleIndex] = Math.max(p.stars[battleIndex] || 0, stars);
   p.stats.stars = Object.values(p.stars).reduce((a, b) => a + b, 0); const unlock = state.battle.unlock;
   if (unlock >= 0 && unlock + 1 > p.unlockedClasses) {
    p.unlockedClasses = unlock + 1; unlockedClass = CLASSES[unlock];
   }
  }
  if (state.mode === 'daily' && dateStr && !p.dailyDone.includes(dateStr)) {
   p.dailyDone.push(dateStr); p.stats.dailies = p.dailyDone.length;
  }
  if (state.mode === 'endless') {
   p.endlessBest = Math.max(p.endlessBest, state.wave); p.stats.endlessWave = p.endlessBest;
  }
 }
 const newMedals = awardMedals(p); return { newCodex, newMedals, unlockedClass };
}
export function draftChoices(p, seed) {
 const pool = RELICS.filter((r) => !p.relics.includes(r.id)); if (!pool.length) return []; let s = (seed >>> 0) || 7;
 const rnd = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; }; const picks = []; const copy = [...pool];
 while (picks.length < Math.min(3, copy.length)) {
  picks.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
 }
 return picks;
}

