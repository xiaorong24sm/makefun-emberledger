// EMBERLEDGER profile: fuzz-safe save, collection.
// Sections: defaults, sanitize, load/store, results/draft.
// r16 restructure: table-driven sanitize + result bookkeeping.
import {CLASSES,FOES,RELICS,MEDALS,BATTLES,COLLECTION_TOTAL}
from './data.js';
const {max,min,floor,round}=Math;
const SAVE_KEY='emberledger-save-v1';
export const STAT_KEYS=('wins routs seizes defends escorts survives '+
'parWins stars flawless reshapes floods ignites raises momentumSpent '+
'kills counters heals leyTurns relics codex dailies endlessWave '+
'battles').split(' ');
const zeroStats=()=>Object.fromEntries(STAT_KEYS.map((k)=>[k,0]));
export function defaultProfile(){
return {
cleared:[], // battle indexes won
stars:{}, // battleIndex -> best stars
unlockedClasses:4, // first N classes available
squad:CLASSES.slice(0,4).map((c)=>c.id),
relics:[],codex:[],medals:[],
stats:zeroStats(),
dailyDone:[],endlessBest:0,muted:false,speed:1,
};}
const ids=(list)=>list.map((x)=>x.id);
const starTotal=(p)=>Object.values(p.stars).reduce((a,b)=>a+b,0);
function cleanList(v,valid){
return Array.isArray(v)?[...new Set(v.filter((x)=>valid.includes(x)))]:[];}
function cleanNum(v,lo,hi,dflt){
return typeof v==='number'&&Number.isFinite(v)
?max(lo,min(hi,floor(v))):dflt;}
function cleanStars(raw,p){
if(!raw.stars||typeof raw.stars!=='object')return;
for(const [k,v] of Object.entries(raw.stars)){
const idx=Number(k);
if(Number.isInteger(idx)&&idx>=0&&idx<BATTLES.length)
p.stars[idx]=cleanNum(v,0,3,0);}}
function cleanSquad(raw,p){
const classIds=CLASSES.slice(0,p.unlockedClasses).map((c)=>c.id);
p.squad=cleanList(raw.squad,classIds).slice(0,6);
if(p.squad.length<3)p.squad=classIds.slice(0,min(6,classIds.length));}
function validDate(d){
const m=typeof d==='string'&&/^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
if(!m)return false;
const dt=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
return dt.getUTCFullYear()===+m[1]&&dt.getUTCMonth()===+m[2]-1&&
dt.getUTCDate()===+m[3];}
const LIST_FIELDS=[
['cleared',()=>BATTLES.map((_,i)=>i)],
['relics',()=>ids(RELICS)],
['codex',()=>ids([...CLASSES,...FOES])],
['medals',()=>ids(MEDALS)],
];
export function sanitizeProfile(raw){
const p=defaultProfile();
if(!raw||typeof raw!=='object')return p;
for(const [field,valid] of LIST_FIELDS)
p[field]=cleanList(raw[field],valid());
cleanStars(raw,p);
p.unlockedClasses=cleanNum(raw.unlockedClasses,4,CLASSES.length,4);
cleanSquad(raw,p);
if(raw.stats&&typeof raw.stats==='object')
for(const k of STAT_KEYS)p.stats[k]=cleanNum(raw.stats[k],0,1e9,0);
p.dailyDone=Array.isArray(raw.dailyDone)
?[...new Set(raw.dailyDone.filter(validDate))].slice(-60):[];
p.endlessBest=cleanNum(raw.endlessBest,0,999,0);
p.muted=raw.muted===true;
p.speed=raw.speed===2?2:1;
// derived stats always mirror the cleaned collections
p.stats.relics=p.relics.length;
p.stats.codex=p.codex.length;
p.stats.dailies=p.dailyDone.length;
p.stats.stars=starTotal(p);
p.stats.endlessWave=max(p.stats.endlessWave,p.endlessBest);
return p;}
// ---- load/store, collection ----
export function loadProfile(storage){
try{
const raw=storage.getItem(SAVE_KEY);
return sanitizeProfile(raw?JSON.parse(raw):null);
}catch{return defaultProfile();}}
export function storeProfile(storage,profile){
try{storage.setItem(SAVE_KEY,JSON.stringify(profile));}
catch{/* private mode */}}
export const collectionCount=(p)=>
p.codex.length+p.relics.length+p.medals.length;
export const collectionPct=(p)=>
round(collectionCount(p)/COLLECTION_TOTAL*100);
export const collectionLine=(p)=>
collectionCount(p)+'/84 ('+collectionPct(p)+'%)';
export function awardMedals(p){
const fresh=[];
for(const m of MEDALS){
const earned=!p.medals.includes(m.id)&&(p.stats[m.stat]||0)>=m.goal;
if(earned){p.medals.push(m.id);fresh.push(m);}}
return fresh;}
// ---- results, medals, relic draft ----
const DELTA_KEYS=('kills reshapes floods ignites raises '+
'momentumSpent counters heals leyTurns').split(' ');
const OBJECTIVE_STATS={rout:'routs',seize:'seizes',defend:'defends',
escort:'escorts',survive:'survives'};
function recordCodex(p,state){
const fresh=[];
for(const id of [...state.fielded,...state.defeated]){
if(!p.codex.includes(id)){p.codex.push(id);fresh.push(id);}}
p.stats.codex=p.codex.length;
return fresh;}
function recordVictory(p,state,battleIndex,stars,dateStr){
p.stats.wins++;
const objStat=OBJECTIVE_STATS[state.battle.objective];
if(objStat)p.stats[objStat]++;
if(state.turn<=state.battle.par)p.stats.parWins++;
if(state.deaths===0)p.stats.flawless++;
let unlockedClass=null;
if(state.mode==='campaign'&&battleIndex>=0){
if(!p.cleared.includes(battleIndex))p.cleared.push(battleIndex);
p.stars[battleIndex]=max(p.stars[battleIndex]||0,stars);
p.stats.stars=starTotal(p);
const unlock=state.battle.unlock;
if(unlock>=0&&unlock+1>p.unlockedClasses){
p.unlockedClasses=unlock+1;unlockedClass=CLASSES[unlock];}}
if(state.mode==='daily'&&dateStr&&!p.dailyDone.includes(dateStr)){
p.dailyDone.push(dateStr);p.stats.dailies=p.dailyDone.length;}
if(state.mode==='endless'){
p.endlessBest=max(p.endlessBest,state.wave);
p.stats.endlessWave=p.endlessBest;}
return unlockedClass;}
export function applyBattleResult(p,state,battleIndex,stars,dateStr){
const d=state.delta;
p.stats.battles++;
for(const k of DELTA_KEYS)p.stats[k]+=d[k]||0;
const newCodex=recordCodex(p,state);
const unlockedClass=state.result==='victory'
?recordVictory(p,state,battleIndex,stars,dateStr):null;
const newMedals=awardMedals(p);
return {newCodex,newMedals,unlockedClass};}
export function draftChoices(p,seed){
const pool=RELICS.filter((r)=>!p.relics.includes(r.id));
if(!pool.length)return [];
let s=(seed>>>0)||7;
const rnd=()=>{s=(s*1103515245+12345)>>>0;return s/4294967296;};
const picks=[],copy=[...pool];
while(picks.length<min(3,copy.length))
picks.push(copy.splice(floor(rnd()*copy.length),1)[0]);
return picks;}
