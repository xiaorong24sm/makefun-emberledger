import { GRID_W, GRID_H, TERRAIN, RESHAPES, CLASSES, FOES, BATTLES, RELICS, MEDALS,
SPEC_LINE, typeById } from './data.js'; import { terrainAt, unitAt, moveRange, canAttack, attackPreview, abilityTargets, abilityCost,
reshapeCost, canReshape, hasLos, dist } from './sim.js'; import { collectionCount, collectionPct } from './save.js'; export const W = 1280, H = 720;
export const BOARD = { x: 24, y: 52, tile: 74 }; BOARD.w = BOARD.tile * GRID_W; BOARD.h = BOARD.tile * GRID_H;
const RAIL_X = BOARD.x + BOARD.w + 16; const RAIL_W = W - RAIL_X - 16;
const INK = '#f5ecd7', DIM = '#b8a888', GOLD = '#e8b34b', EMBER = '#f2762e', RED = '#e63b2e',
BLUE = '#3e9be6', PANEL = '#1c1712', PANEL2 = '#2a2118', LINE = '#4a3a26'; const OUTLINE = 'rgba(12,8,4,0.85)'; function rr(ctx, x, y, w, h, r) {
ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = PANEL) {
ctx.fillStyle = fill; rr(ctx, x, y, w, h, 10); ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size = 15, color = INK, align = 'left', weight = 600) {
ctx.fillStyle = color; ctx.font = weight + ' ' + size + 'px Georgia, "Times New Roman", serif';
ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size = 14, color = DIM, lh = 19) {
ctx.font = '600 ' + size + 'px Georgia, serif'; const words = str.split(' '); let line = '', cy = y; for (const word of words) {
 if (ctx.measureText(line + word).width > maxW && line) {
 text(ctx, line.trim(), x, cy, size, color); cy += lh; line = '';
 }
 line += word + ' ';
}
if (line.trim()) text(ctx, line.trim(), x, cy, size, color); return cy + lh;
}
function button(G, ctx, x, y, w, h, label, action, opts = {}) {
const hover = G.hover && G.hover.x >= x && G.hover.x <= x + w && G.hover.y >= y && G.hover.y <= y + h;
ctx.fillStyle = opts.disabled ? '#241d15' : opts.active ? '#7a4a1a' : hover ? '#3d2f1e' : PANEL2; rr(ctx, x, y, w, h, 8); ctx.fill();
ctx.strokeStyle = opts.active ? GOLD : LINE; ctx.lineWidth = opts.active ? 2.5 : 1.5; ctx.stroke();
text(ctx, label, x + w / 2, y + h / 2 - (opts.sub ? 8 : 0), opts.size || 15,
 opts.disabled ? '#6b5d45' : opts.color || INK, 'center', 700);
if (opts.sub) text(ctx, opts.sub, x + w / 2, y + h / 2 + 12, 11.5, opts.disabled ? '#5a4e3a' : GOLD, 'center', 700);
if (!opts.disabled) G.buttons.push({ x, y, w, h, action });
}
function specStrip(G, ctx) {
ctx.fillStyle = '#120e09'; ctx.fillRect(0, H - 26, W, 26); const p = G.profile;
text(ctx, SPEC_LINE + ' · COLLECTION ' + collectionCount(p) + '/84 (' + collectionPct(p) + '%)',
 W / 2, H - 13, 14, GOLD, 'center', 700);
}
function topBar(G, ctx, title) {
ctx.fillStyle = '#171209'; ctx.fillRect(0, 0, W, 48); text(ctx, 'EMBERLEDGER', 24, 24, 22, GOLD, 'left', 800);
text(ctx, title, 232, 25, 16, INK, 'left', 600); const p = G.profile;
text(ctx, 'Collection ' + collectionCount(p) + '/84 (' + collectionPct(p) + '%)', W - 250, 24, 15, DIM, 'right');
button(G, ctx, W - 236, 8, 64, 32, 'Help', 'help', { size: 14 });
button(G, ctx, W - 164, 8, 72, 32, G.muted ? 'Muted' : 'Sound', 'mute', { size: 14 });
button(G, ctx, W - 84, 8, 68, 32, 'Menu', 'menu', { size: 14 });
}
function shade(hex, f) {
const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; if (f < 1) { r *= f; g *= f; b *= f; }
else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
}
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const tileCenter = (x, y) => ({ x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
y:BOARD.y + y * BOARD.tile + BOARD.tile / 2 });
const TERRAIN_COLORS = {
plain:['#453a26', '#4e422c'], forest: ['#243d27', '#2b4a2e'], high: ['#5f4e36', '#6b583d'],
water:['#1b4a6e', '#22608c'], fire: ['#571f12', '#66261a'], wall: ['#4c4c55', '#585862'],
ley:['#3a2f52', '#463a63'], gate: ['#5c4a1e', '#6e5824'], shrine: ['#54402a', '#63502f'],
exit:['#1e4a3a', '#25604a'],
}; function pine(ctx, cx, cy, s, dark, light) {
ctx.fillStyle = '#3a2a18'; ctx.fillRect(cx - 2, cy + s * 0.55, 4, s * 0.45); for (let i = 0; i < 3; i++) {
 const w = s * (1 - i * 0.26), y = cy + s * (0.62 - i * 0.42); ctx.fillStyle = i % 2 ? light : dark;
 ctx.beginPath(); ctx.moveTo(cx, y - s * 0.62); ctx.lineTo(cx - w / 2, y); ctx.lineTo(cx + w / 2, y);
 ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke();
}
ctx.fillStyle = 'rgba(190,255,170,0.5)'; ctx.beginPath(); ctx.arc(cx - s * 0.12, cy - s * 0.72, 2.2, 0, 7); ctx.fill();
}
function drawTerrain(ctx, t, gx, gy, time) {
const s = BOARD.tile; const x = BOARD.x + gx * s, y = BOARD.y + gy * s; const cx = x + s / 2, cy = y + s / 2;
const [a, b] = TERRAIN_COLORS[t]; const grad = ctx.createLinearGradient(x, y, x, y + s);
grad.addColorStop(0, (gx + gy) % 2 === 0 ? b : a); grad.addColorStop(1, (gx + gy) % 2 === 0 ? a : b);
ctx.fillStyle = grad; ctx.fillRect(x, y, s, s); for (let i = 0; i < 7; i++) {
 const px = x + 6 + hash(gx * 7 + i, gy * 13) * (s - 12); const py = y + 6 + hash(gx * 3, gy * 11 + i) * (s - 12);
 ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,240,200,0.07)';
 ctx.beginPath(); ctx.arc(px, py, 1.6 + hash(i, gx + gy) * 2.2, 0, 7); ctx.fill();
}
ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1); ctx.strokeStyle = 'rgba(255,240,200,0.06)';
ctx.beginPath(); ctx.moveTo(x + 1, y + 1.5); ctx.lineTo(x + s - 1, y + 1.5); ctx.stroke();
if (t === 'plain' || t === 'ley' || t === 'gate' || t === 'shrine' || t === 'exit') {
 ctx.strokeStyle = t === 'plain' ? 'rgba(140,170,90,0.55)' : 'rgba(200,190,150,0.35)'; ctx.lineWidth = 1.6; for (let i = 0; i < 3; i++) {
 const px = x + 12 + hash(gx + i * 5, gy) * (s - 24); const py = y + s - 10 - hash(gx, gy + i * 7) * 16; for (let k = -1; k <= 1; k++) {
  ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + k * 3, py - 6, px + k * 5, py - 10); ctx.stroke();
 }
 }
 if (hash(gx * 3, gy * 7) > 0.62) {
 ctx.fillStyle = 'rgba(150,140,120,0.5)';
 ctx.beginPath(); ctx.ellipse(x + 16 + hash(gx, gy) * 40, y + 18 + hash(gy, gx) * 36, 5, 3.4, 0.4, 0, 7); ctx.fill();
 }
}
if (t === 'forest') {
 pine(ctx, cx - 18, cy + 12, 26, '#17301c', '#1f4226'); pine(ctx, cx + 17, cy + 14, 22, '#1a3620', '#24502c');
 pine(ctx, cx + 1, cy + 2, 32, '#14301b', '#2a5a33'); const glow = 0.35 + 0.3 * Math.sin(time / 500 + gx * 2 + gy);
 ctx.fillStyle = 'rgba(190,255,150,' + glow + ')'; ctx.beginPath(); ctx.arc(cx + Math.sin(time / 700 + gy) * 14, cy - 16, 2.4, 0, 7); ctx.fill();
} else if (t === 'high') {
 ctx.fillStyle = '#4a3a26'; ctx.beginPath(); ctx.moveTo(x + 7, y + s - 6); ctx.lineTo(x + 7, y + 26); ctx.lineTo(x + 18, y + 12);
 ctx.lineTo(x + s - 18, y + 12); ctx.lineTo(x + s - 7, y + 26); ctx.lineTo(x + s - 7, y + s - 6);
 ctx.closePath(); ctx.fill(); const top = ctx.createLinearGradient(x, y + 8, x, y + 34);
 top.addColorStop(0, '#8a7350'); top.addColorStop(1, '#6e5a3e'); ctx.fillStyle = top; ctx.beginPath();
 ctx.moveTo(x + 18, y + 12); ctx.lineTo(x + s - 18, y + 12); ctx.lineTo(x + s - 7, y + 26); ctx.lineTo(x + 7, y + 26); ctx.closePath(); ctx.fill();
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; for (const fy of [38, 50, 61]) {
 ctx.beginPath(); ctx.moveTo(x + 10, y + fy); ctx.lineTo(x + s - 10, y + fy + (hash(gx, fy) * 4 - 2)); ctx.stroke();
 }
 ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(cx - 8, y + 20); ctx.lineTo(cx, y + 10); ctx.lineTo(cx + 8, y + 20);
 ctx.lineTo(cx, y + 24); ctx.closePath(); ctx.fill(); text(ctx, '+HIT', cx, y + s - 11, 10, 'rgba(245,236,215,0.75)', 'center', 800);
} else if (t === 'water') {
 const deep = ctx.createLinearGradient(x, y, x, y + s); deep.addColorStop(0, '#256a99'); deep.addColorStop(1, '#173f5e');
 ctx.fillStyle = deep; ctx.fillRect(x + 1, y + 1, s - 2, s - 2); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; for (let i = 0; i < 3; i++) {
 ctx.strokeStyle = i === 1 ? 'rgba(170,225,255,0.85)' : 'rgba(124,196,238,0.55)'; ctx.beginPath(); for (let px = -28; px <= 28; px += 4) {
  const py = cy - 18 + i * 18 + Math.sin(px / 9 + time / 380 + i * 2.1 + gx) * 3.2; px === -28 ? ctx.moveTo(cx + px, py) : ctx.lineTo(cx + px, py);
 }
 ctx.stroke();
 }
 const spark = hash(gx, gy + Math.floor(time / 900)); if (spark > 0.45) {
 ctx.fillStyle = 'rgba(255,255,255,0.75)'; const sx = x + 14 + spark * 44, sy = y + 14 + hash(gy, gx) * 44;
 ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, 7); ctx.fill();
 }
 ctx.strokeStyle = 'rgba(220,245,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 3, y + 4); ctx.lineTo(x + s - 3, y + 4); ctx.stroke();
} else if (t === 'fire') {
 ctx.strokeStyle = 'rgba(242,118,46,0.8)'; ctx.lineWidth = 1.8; for (let i = 0; i < 3; i++) {
 const px = x + 12 + hash(gx + i, gy) * 48, py = y + 16 + hash(gx, gy + i) * 44;
 ctx.beginPath(); ctx.moveTo(px - 8, py); ctx.lineTo(px, py + 4); ctx.lineTo(px + 9, py - 2); ctx.stroke();
 }
 for (const [ox, sc] of [[-16, 0.85], [14, 1.05], [0, 0.7]]) {
 const flick = 1 + Math.sin(time / 120 + ox * 2 + gx) * 0.16; ctx.fillStyle = '#c33d14'; ctx.beginPath(); ctx.moveTo(cx + ox - 12 * sc, cy + 22);
 ctx.quadraticCurveTo(cx + ox - 14 * sc, cy - 2, cx + ox + Math.sin(time / 90 + ox) * 3, cy - 26 * sc * flick);
 ctx.quadraticCurveTo(cx + ox + 14 * sc, cy - 2, cx + ox + 12 * sc, cy + 22); ctx.closePath(); ctx.fill();
 ctx.fillStyle = '#f2762e'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + 12, 7 * sc, 13 * sc * flick, 0, 0, 7); ctx.fill();
 ctx.fillStyle = '#f2d13d'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + 16, 3.6 * sc, 7 * sc * flick, 0, 0, 7); ctx.fill();
 }
 for (let i = 0; i < 3; i++) {
 const rise = ((time / 14 + i * 37 + gx * 21) % 46); ctx.fillStyle = 'rgba(255,180,80,' + (0.85 - rise / 60) + ')'; ctx.beginPath();
 ctx.arc(cx - 14 + i * 14 + Math.sin(time / 200 + i) * 4, cy + 16 - rise, 2, 0, 7); ctx.fill();
 }
} else if (t === 'wall') {
 ctx.fillStyle = '#3a3a42'; ctx.beginPath(); ctx.moveTo(x + s - 6, y + 14); ctx.lineTo(x + s - 6, y + s - 4);
 ctx.lineTo(x + s - 16, y + s - 12); ctx.lineTo(x + s - 16, y + 22); ctx.closePath(); ctx.fill();
 ctx.fillStyle = '#5d5d68'; ctx.fillRect(x + 6, y + 22, s - 22, s - 34); const topG = ctx.createLinearGradient(x, y + 6, x, y + 22);
 topG.addColorStop(0, '#8b8b96'); topG.addColorStop(1, '#6d6d78'); ctx.fillStyle = topG; ctx.beginPath();
 ctx.moveTo(x + 6, y + 22); ctx.lineTo(x + 16, y + 8); ctx.lineTo(x + s - 6, y + 8);
 ctx.lineTo(x + s - 16, y + 22); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4;
 ctx.strokeRect(x + 6, y + 22, s - 22, s - 34); ctx.strokeStyle = 'rgba(20,20,26,0.65)'; ctx.lineWidth = 1.6; for (const fy of [36, 50]) {
 ctx.beginPath(); ctx.moveTo(x + 6, y + fy); ctx.lineTo(x + s - 16, y + fy); ctx.stroke();
 }
 for (const [vx, vy] of [[22, 22], [40, 36], [22, 50], [40, 22]]) {
 ctx.beginPath(); ctx.moveTo(x + vx, y + vy); ctx.lineTo(x + vx, y + vy + 14); ctx.stroke();
 }
 ctx.fillStyle = 'rgba(110,160,90,0.5)'; ctx.beginPath(); ctx.ellipse(x + 16, y + s - 14, 7, 3.4, 0, 0, 7); ctx.fill();
} else if (t === 'ley') {
 const pulse = 0.55 + 0.3 * Math.sin(time / 420 + gx); ctx.save(); ctx.shadowColor = '#b78ef0'; ctx.shadowBlur = 14 * pulse;
 ctx.strokeStyle = 'rgba(183,142,240,' + (0.65 + pulse * 0.35) + ')'; ctx.lineWidth = 2.6; ctx.setLineDash([9, 6]); ctx.lineDashOffset = -time / 60;
 ctx.beginPath(); ctx.arc(cx, cy, 21, 0, 7); ctx.stroke(); ctx.setLineDash([]);
 ctx.strokeStyle = 'rgba(217,194,255,0.9)'; ctx.beginPath(); ctx.arc(cx, cy, 12, 0, 7); ctx.stroke();
 ctx.fillStyle = '#e9dcff'; ctx.beginPath(); ctx.arc(cx, cy, 4.4, 0, 7); ctx.fill(); ctx.restore(); for (let i = 0; i < 3; i++) {
 const ang = time / 700 + i * 2.1; ctx.fillStyle = 'rgba(217,194,255,0.9)';
 ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * 21, cy + Math.sin(ang) * 21, 2.2, 0, 7); ctx.fill();
 }
 ctx.fillStyle = 'rgba(18,12,30,0.85)'; rr(ctx, cx + 12, cy - 32, 26, 17, 6); ctx.fill();
 text(ctx, '+1', cx + 25, cy - 23, 12, '#d9c2ff', 'center', 800);
} else if (t === 'gate' || t === 'shrine' || t === 'exit') {
 const col = t === 'exit' ? '#5ad0a0' : GOLD; const portal = ctx.createLinearGradient(x, y + 8, x, y + s - 8);
 portal.addColorStop(0, t === 'exit' ? 'rgba(90,208,160,0.5)' : 'rgba(232,179,75,0.5)');
 portal.addColorStop(1, 'rgba(20,14,6,0.15)'); ctx.fillStyle = portal; ctx.beginPath();
 ctx.moveTo(cx - 17, cy + 24); ctx.lineTo(cx - 17, cy - 8); ctx.arc(cx, cy - 8, 17, Math.PI, 0);
 ctx.lineTo(cx + 17, cy + 24); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#6b5a40';
 ctx.fillRect(cx - 24, cy - 10, 9, 34); ctx.fillRect(cx + 15, cy - 10, 9, 34); ctx.fillStyle = '#7d6a4c';
 ctx.fillRect(cx - 26, cy - 14, 13, 7); ctx.fillRect(cx + 13, cy - 14, 13, 7); ctx.strokeStyle = '#7d6a4c'; ctx.lineWidth = 8;
 ctx.beginPath(); ctx.arc(cx, cy - 8, 20, Math.PI, 0); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 2.4;
 ctx.beginPath(); ctx.arc(cx, cy - 8, 20, Math.PI, 0); ctx.stroke(); const pulse = 0.6 + 0.4 * Math.sin(time / 360 + gx); ctx.save();
 ctx.shadowColor = col; ctx.shadowBlur = 12 * pulse; ctx.fillStyle = col;
 ctx.beginPath(); ctx.arc(cx, cy - 28, 5.5, 0, 7); ctx.fill(); ctx.restore(); if (t === 'shrine') {
 ctx.fillStyle = EMBER; ctx.beginPath(); ctx.moveTo(cx - 6, cy + 18);
 ctx.quadraticCurveTo(cx, cy - 2 - pulse * 6, cx + 6, cy + 18); ctx.closePath(); ctx.fill();
 }
 ctx.fillStyle = 'rgba(18,12,6,0.85)'; rr(ctx, cx - 27, cy + 24, 54, 16, 6); ctx.fill();
 text(ctx, t.toUpperCase(), cx, cy + 32, 11, col, 'center', 800);
}
}
function drawGlyph(ctx, shape, cx, cy, s, color) {
 ctx.strokeStyle=color; ctx.fillStyle=color; ctx.lineWidth=Math.max(1.6,s/9); ctx.lineCap='round'; ctx.lineJoin='round'; const u=s/20;
 const L=(pts)=>{ctx.beginPath();pts.forEach(([a,b],i)=>i?ctx.lineTo(cx+a*u,cy+b*u):ctx.moveTo(cx+a*u,cy+b*u));ctx.stroke();};
 const P=(pts)=>{ctx.beginPath();pts.forEach(([a,b],i)=>i?ctx.lineTo(cx+a*u,cy+b*u):ctx.moveTo(cx+a*u,cy+b*u));ctx.closePath();ctx.fill();};
 const shapes={shield:[[-8,-9],[8,-9],[8,2],[0,11],[-8,2]],flame:[[0,-12],[7,-1],[5,9],[0,12],[-5,9],[-7,-1]],
  drop:[[0,-12],[7,2],[4,10],[0,12],[-4,10],[-7,2]],bolt:[[3,-12],[-6,2],[-1,2],[-3,12],[7,-3],[1,-3]],
  tower:[[-7,11],[-7,-6],[-3,-6],[-3,-11],[3,-11],[3,-6],[7,-6],[7,11]],
  cross:[[-3,-11],[3,-11],[3,-3],[9,-3],[9,3],[3,3],[3,11],[-3,11],[-3,3],[-9,3],[-9,-3],[-3,-3]],
  gem:[[0,-11],[9,-2],[0,12],[-9,-2]],crown:[[-10,8],[-10,-6],[-4,1],[0,-11],[4,1],[10,-6],[10,8]],
  ghost:[[-8,11],[-8,-3],[0,-12],[8,-3],[8,11],[4,6],[0,11],[-4,6]]}; if(shapes[shape]){P(shapes[shape]);
  if(shape==='ghost'){ctx.fillStyle='#171209'; ctx.beginPath();ctx.arc(cx-3.5*u,cy-3*u,1.8*u,0,7);ctx.fill();
   ctx.beginPath();ctx.arc(cx+3.5*u,cy-3*u,1.8*u,0,7);ctx.fill();}
  return;}
 switch(shape){
  case 'spear': L([[0,11],[0,-6]]); P([[-4,-6],[4,-6],[0,-13]]); break;
  case 'bow': ctx.beginPath();ctx.arc(cx+3*u,cy,10*u,-1.2,1.2);ctx.stroke(); L([[7,-9],[7,9]]); L([[-9,0],[9,0]]); break;
  case 'dagger': L([[-7,9],[5,-5]]); P([[2,-9],[9,-11],[7,-3]]); L([[-9,5],[-4,10]]); break;
  case 'rapier': L([[-8,10],[7,-8]]); P([[4,-11],[10,-10],[8,-4]]); ctx.beginPath();ctx.arc(cx-5*u,cy+6*u,4*u,0,7);ctx.stroke(); break;
  case 'banner': L([[-7,12],[-7,-12]]); P([[-7,-12],[10,-8],[-7,-3]]); break;
  case 'axe': L([[-6,11],[4,-7]]); P([[0,-12],[11,-8],[8,2],[1,-2]]); break;
  case 'maul': L([[-7,11],[3,-3]]); P([[-2,-11],[10,-7],[6,3],[-5,-1]]); break;
  case 'sling': ctx.beginPath();ctx.arc(cx,cy+2*u,9*u,0.3,2.8);ctx.stroke(); ctx.beginPath();ctx.arc(cx+8*u,cy-8*u,4*u,0,7);ctx.fill(); break;
  case 'fang': P([[-8,-9],[-3,-9],[-5,6]]); P([[3,-9],[8,-9],[5,6]]); L([[-9,-9],[9,-9]]); break;
  case 'pick': ctx.beginPath();ctx.arc(cx,cy-2*u,11*u,Math.PI*1.05,Math.PI*1.95);ctx.stroke(); L([[0,-4],[0,12]]); break;
  default: ctx.beginPath();ctx.arc(cx,cy,8*u,0,7);ctx.fill();
 }
}
export const UNIT_ART = {
vanguard:{body:'armor',head:'plume',weapon:'shieldSword',extra:'cape'},
lancer:{body:'armor',head:'helm',weapon:'spear',extra:'pennant'},
archer:{body:'cloak',head:'hood',weapon:'bow',extra:'quiver'},
pyromancer:{ body: 'robe',  head: 'hood',   weapon: 'staffFlame',  extra: 'emberTrim' },
hydromancer:{ body: 'robe',  head: 'hood',   weapon: 'staffDrop',   extra: 'waveTrim' },
stormcaller:{ body: 'robe',  head: 'spiky',  weapon: 'staffBolt',   extra: 'tornCloak' },
warden:{body:'armor',head:'tower',weapon:'maceShield',extra:'bulky'},
skirmisher:{body:'cloak',head:'mask',weapon:'daggers',extra:'slim'},
cleric:{ body: 'robe',  head: 'circlet', weapon: 'crossStaff', extra: 'halo' },
geomancer:{ body: 'robe',  head: 'hood',   weapon: 'staffGem',    extra: 'stones' },
duelist:{body:'cloak',head:'feather',weapon:'rapier',extra:'cape'},
banneret:{body:'armor',head:'helm',weapon:'banner',extra:'cape'},
raider:{body:'cloak',head:'horns',weapon:'axe',extra:'fur'},
brute:{body:'armor',head:'bare',weapon:'maul',extra:'bulky'},
slinger:{body:'cloak',head:'cap',weapon:'sling',extra:'slim'},
cultist:{ body: 'robe',  head: 'mask',   weapon: 'daggerFlame', extra: 'emberTrim' },
hound:{body:'beast',head:'beast',weapon:'fangs',extra:'tail'},
golem:{body:'stone',head:'stone',weapon:'fists',extra:'bulky'},
wraith:{body:'ghost',head:'void',weapon:'claws',extra:'tornCloak'},
sapper:{body:'cloak',head:'cap',weapon:'pick',extra:'pack'},
crossbowman:{body:'cloak',head:'hood',weapon:'crossbow',extra:'quiver'},
shaman:{ body: 'robe',  head: 'antlers', weapon: 'staffWave',  extra: 'waveTrim' },
revenant:{body:'cloak',head:'skull',weapon:'rapier',extra:'tornCloak'},
warlord:{body:'armor',head:'crown',weapon:'greatsword',extra:'spikes'},
}; function pp(ctx, pts, fill, stroke = true) {
ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath();
ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke(); }
}
function dc(ctx, x, y, r, fill, stroke = true) {
ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill();
if (stroke) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke(); }
}
function lm(ctx, x0, y0, x1, y1, w, color) {
ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1;
}
function drawWeapon(ctx, weapon, t, atk, time) {
const sh=(f)=>shade(t.color,f); const steel = '#cfd6dd', steelD = '#8f979f', wood = '#6e4a26';
const sway = Math.sin(time / 600) * 1.5; const thrust = atk * 9; ctx.save(); ctx.translate(thrust, -atk * 2); switch (weapon) {
 case 'shieldSword': case 'maceShield': {
 const big = weapon === 'maceShield'; pp(ctx, [[10, -44], [24, -44], [24, -22], [17, -12], [10, -22]],
  shade(t.color, big ? 0.75 : 1.05)); pp(ctx, [[13, -41], [21, -41], [21, -24], [17, -17], [13, -24]], sh(0.55), false);
 dc(ctx, 17, -32, 3.4, GOLD); if (big) { // mace raised behind
  lm(ctx, -12, -40, -20, -54, 4, wood); dc(ctx, -21, -57, 6.5, steelD); for (let i = 0; i < 6; i++) {
  const a = i * Math.PI / 3; lm(ctx, -21 + Math.cos(a) * 5, -57 + Math.sin(a) * 5,
   -21 + Math.cos(a) * 9, -57 + Math.sin(a) * 9, 2.4, steelD);
  }
 } else { // sword up behind shield
  lm(ctx, -10, -38, -16, -50, 4.4, wood); pp(ctx, [[-19, -50], [-13, -50], [-12, -66], [-16, -70], [-19, -64]], steel);
 }
 break;
 }
 case 'spear': {
 lm(ctx, 13, -18, 15, -68, 3.6, wood); pp(ctx, [[10, -66], [20, -66], [15, -78]], steel);
 pp(ctx, [[15, -64], [27, -60 + sway], [15, -55]], t.color); // pennant
 break;
 }
 case 'bow': {
 ctx.strokeStyle = wood; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(16, -36, 17, -1.25, 1.25); ctx.stroke();
 ctx.strokeStyle = 'rgba(245,236,215,0.8)'; ctx.lineWidth = 1.2; const ex = 16 + Math.cos(1.25) * 17, ey = Math.sin(1.25) * 17;
 ctx.beginPath(); ctx.moveTo(ex, -36 - ey); ctx.lineTo(ex - atk * 7, -36); ctx.lineTo(ex, -36 + ey); ctx.stroke();
 lm(ctx, ex - 16, -36, ex + 6, -36, 2.2, wood); pp(ctx, [[ex + 6, -38.4], [ex + 12, -36], [ex + 6, -33.6]], steel, false); break;
 }
 case 'crossbow': {
 lm(ctx, 4, -36, 30, -36, 5, wood); ctx.strokeStyle = steelD; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
 ctx.beginPath(); ctx.arc(26, -36, 13, -1.35, 1.35); ctx.stroke(); ctx.strokeStyle = 'rgba(245,236,215,0.8)'; ctx.lineWidth = 1.2;
 ctx.beginPath(); ctx.moveTo(29.5, -48.7); ctx.lineTo(22, -36); ctx.lineTo(29.5, -23.3); ctx.stroke(); lm(ctx, 14, -36, 34, -36, 2.2, steel); break;
 }
 case 'staffFlame': case 'staffDrop': case 'staffBolt': case 'staffGem':
 case 'staffWave': case 'crossStaff': {
 lm(ctx, 14, -14, 16, -62, 3.8, wood); const orbY = -66 + sway * 0.6; if (weapon === 'crossStaff') {
  ctx.fillStyle = GOLD; ctx.fillRect(13.4, -76, 5.2, 20); ctx.fillRect(8, -70, 16, 5.2);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.strokeRect(13.4, -76, 5.2, 20);
 } else if (weapon === 'staffGem') {
  pp(ctx, [[16, orbY - 10], [24, orbY], [16, orbY + 11], [8, orbY]], t.color); pp(ctx, [[16, orbY - 10], [24, orbY], [16, orbY]], sh(1.35), false);
 } else {
  ctx.save(); ctx.shadowColor = t.color; ctx.shadowBlur = 12; dc(ctx, 16, orbY, 7, t.color); ctx.restore();
  dc(ctx, 13.6, orbY - 2.6, 2.4, 'rgba(255,255,255,0.85)', false); if (weapon === 'staffFlame') {
  pp(ctx, [[16, orbY - 17], [21, orbY - 6], [11, orbY - 6]], EMBER, false);
  } else if (weapon === 'staffBolt') {
  pp(ctx, [[19, orbY - 14], [12, orbY - 2], [16.5, orbY - 2], [13, orbY + 8],
   [21, orbY - 4], [16.5, orbY - 4]], '#f2d13d', false);
  } else if (weapon === 'staffWave') {
  ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(16, orbY - 8, 8, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  }
 }
 break;
 }
 case 'daggers': case 'daggerFlame': {
 pp(ctx, [[14, -40], [27, -48], [24, -36], [15, -33]], steel); lm(ctx, 10, -34, 15, -38, 4, wood); if (weapon === 'daggers') {
  pp(ctx, [[-12, -36], [-24, -30], [-14, -27]], steel); lm(ctx, -8, -32, -13, -33, 4, wood);
 } else {
  ctx.save(); ctx.shadowColor = EMBER; ctx.shadowBlur = 10; pp(ctx, [[-14, -52], [-8, -38], [-20, -38]], EMBER, false); ctx.restore();
 }
 break;
 }
 case 'rapier': {
 lm(ctx, 12, -36, 34, -46 - atk * 4, 2.6, steel); pp(ctx, [[34, -49 - atk * 4], [40, -47 - atk * 4], [34, -43 - atk * 4]], steel, false);
 ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(11, -35, 5, 0, 7); ctx.stroke(); break;
 }
 case 'banner': {
 lm(ctx, 14, -8, 16, -80, 3.8, wood); dc(ctx, 16, -82, 3.6, GOLD); const wave = Math.sin(time / 320) * 3;
 pp(ctx, [[16, -80], [44, -74 + wave], [40, -58 + wave], [16, -56]], t.color);
 pp(ctx, [[16, -80], [44, -74 + wave], [42, -66 + wave], [16, -68]], sh(1.3), false); dc(ctx, 27, -67 + wave * 0.6, 4.6, GOLD, false); break;
 }
 case 'axe': {
 lm(ctx, 10, -30, 22, -56, 4.2, wood); pp(ctx, [[18, -62], [34, -58], [32, -42], [20, -46]], steel);
 pp(ctx, [[18, -62], [26, -60], [24, -47], [20, -46]], steelD, false); break;
 }
 case 'maul': {
 lm(ctx, 8, -32, 24, -58, 5, wood); ctx.save(); ctx.translate(27, -62); ctx.rotate(0.5); ctx.fillStyle = steelD; ctx.fillRect(-13, -8, 26, 16);
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.strokeRect(-13, -8, 26, 16);
 ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-13, -8, 26, 5); ctx.restore(); break;
 }
 case 'sling': {
 ctx.strokeStyle = wood; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
 ctx.beginPath(); ctx.arc(14, -52, 11, -0.4, 2.6); ctx.stroke(); dc(ctx, 24, -60 + sway, 4.6, '#9a8f7a'); break;
 }
 case 'pick': {
 lm(ctx, 10, -30, 18, -56, 4.2, wood); ctx.strokeStyle = steelD; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
 ctx.beginPath(); ctx.arc(18, -52, 14, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke(); break;
 }
 case 'greatsword': {
 lm(ctx, 10, -34, 16, -48, 4.6, wood); pp(ctx, [[12, -48], [21, -50], [26, -78], [19, -82], [13, -66]], steel);
 ctx.fillStyle = GOLD; ctx.fillRect(8, -50, 15, 4); dc(ctx, 15, -44, 3.4, RED); break;
 }
 case 'fists': {
 dc(ctx, 20, -34, 9, sh(0.8)); dc(ctx, -19, -30, 8, sh(0.7)); break;
 }
 case 'claws': {
 for (const [hx, hy] of [[17, -36], [-16, -32]]) {
  for (let i = -1; i <= 1; i++)
  lm(ctx, hx, hy, hx + (hx > 0 ? 11 : -11), hy + i * 6 + 3, 2.6, '#d9c2ff');
 }
 break;
 }
 default:break;
}
ctx.restore();
}
function drawHead(ctx, head, t, side, time) {
const sh=(f)=>shade(t.color,f); const skin = side === 'enemy' ? '#c98a6a' : '#eec39a'; const cy = -52; if (head === 'skull') {
 dc(ctx, 1, cy, 9.5, '#e8e0cc'); ctx.fillStyle = '#e8e0cc'; ctx.fillRect(-4, cy + 6, 11, 6);
 dc(ctx, 4.5, cy - 1, 3, '#171209', false); dc(ctx, -3.5, cy - 1, 2.6, '#171209', false);
 ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(4.5, cy - 1, 1.3, 0, 7); ctx.fill();
 ctx.strokeStyle = 'rgba(23,18,9,0.6)'; ctx.lineWidth = 1.2; for (let i = 0; i < 3; i++) {
 ctx.beginPath(); ctx.moveTo(0 + i * 3.4, cy + 7); ctx.lineTo(0 + i * 3.4, cy + 12); ctx.stroke();
 }
 return;
}
if (head === 'stone') {
 ctx.fillStyle = sh(0.85); ctx.fillRect(-9, cy - 11, 19, 20); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.strokeRect(-9, cy - 11, 19, 20);
 ctx.fillStyle = sh(1.15); ctx.fillRect(-9, cy - 11, 19, 6); ctx.save(); ctx.shadowColor = GOLD; ctx.shadowBlur = 8; ctx.fillStyle = GOLD;
 ctx.fillRect(2, cy - 3, 6, 3); ctx.fillRect(-7, cy - 3, 5, 3); ctx.restore();
 ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-3, cy + 5, 9, 2.6); return;
}
if (head === 'void') {
 pp(ctx, [[-11, cy + 10], [-11, cy - 4], [0, cy - 15], [12, cy - 4], [12, cy + 10]],
 sh(0.7)); dc(ctx, 1, cy + 1, 8, '#0d0a18', false);
 ctx.save(); ctx.shadowColor = '#b78ef0'; ctx.shadowBlur = 7; dc(ctx, 4.6, cy, 1.9, '#d9c2ff', false);
 dc(ctx, -2.4, cy, 1.7, '#d9c2ff', false); ctx.restore(); return;
}
dc(ctx, 1, cy, 9, skin); dc(ctx, 5.4, cy - 0.6, 1.5, '#241a10', false); // eye toward facing
if (head === 'bare') {
 ctx.fillStyle = '#3a2a18'; ctx.beginPath(); ctx.arc(0, cy - 3, 9, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
 ctx.fillStyle = 'rgba(90,50,30,0.8)'; ctx.beginPath(); ctx.ellipse(3, cy + 6.4, 5.4, 3.6, 0, 0, Math.PI); ctx.fill(); // beard
 ctx.strokeStyle = 'rgba(160,60,40,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-5, cy - 6); ctx.lineTo(-1, cy + 1); ctx.stroke(); // scar
} else if (head === 'hood') {
 pp(ctx, [[-11, cy + 11], [-12, cy - 5], [-3, cy - 15], [7, cy - 13], [12, cy - 3], [10, cy + 9], [6, cy + 2], [7, cy - 7], [0, cy - 10], [-6, cy - 6], [-6, cy + 4]],
 sh(0.72)); dc(ctx, 5.4, cy - 0.6, 1.5, '#241a10', false);
} else if (head === 'mask') {
 pp(ctx, [[-11, cy + 11], [-12, cy - 5], [-3, cy - 15], [7, cy - 13], [12, cy - 3], [10, cy + 9], [6, cy + 2], [7, cy - 7], [0, cy - 10], [-6, cy - 6], [-6, cy + 4]],
 sh(0.6)); ctx.fillStyle = '#e8e0cc'; ctx.beginPath(); ctx.ellipse(2.5, cy + 1, 7, 8.4, 0, 0, 7); ctx.fill();
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke(); dc(ctx, 5.6, cy - 1.6, 1.9, '#171209', false);
 dc(ctx, -1.4, cy - 1.6, 1.7, '#171209', false); ctx.strokeStyle = RED; ctx.lineWidth = 1.6;
 ctx.beginPath(); ctx.moveTo(5.6, cy + 1); ctx.lineTo(5.6, cy + 5.4); ctx.stroke();
} else if (head === 'helm' || head === 'plume' || head === 'tower' || head === 'horns' || head === 'crown') {
 const metal = head === 'crown' ? '#2b2b33' : '#9aa2ab'; ctx.fillStyle = metal;
 ctx.beginPath(); ctx.arc(0, cy - 1, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
 ctx.fillRect(-10, cy - 3, 20, 4.4); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5;
 ctx.beginPath(); ctx.arc(0, cy - 1, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
 ctx.fillStyle = shade(metal === '#2b2b33' ? '#4a4a55' : '#c3cad1', 1); ctx.fillRect(-2.4, cy - 2, 4.4, 10); // nose guard
 dc(ctx, 5.4, cy - 0.6, 1.5, '#241a10', false); if (head === 'plume') {
 ctx.strokeStyle = t.color; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(9, cy - 9);
 ctx.quadraticCurveTo(0, cy - 19, -13, cy - 13 + Math.sin(time / 400) * 2); ctx.stroke();
 } else if (head === 'tower') {
 ctx.fillStyle = metal; for (const bx of [-10, -3.4, 3.4]) ctx.fillRect(bx, cy - 17, 5.4, 8);
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; for (const bx of [-10, -3.4, 3.4]) ctx.strokeRect(bx, cy - 17, 5.4, 8);
 } else if (head === 'horns' || head === 'crown') {
 for (const sgn of [-1, 1]) {
  pp(ctx, [[sgn * 8, cy - 8], [sgn * 19, cy - 16], [sgn * 17, cy - 5], [sgn * 9, cy - 2]],
  '#e8dcc0');
 }
 if (head === 'crown') {
  ctx.fillStyle = GOLD; pp(ctx, [[-8, cy - 12], [-8, cy - 20], [-3.6, cy - 14], [0.6, cy - 22],
  [4.6, cy - 14], [9, cy - 20], [9, cy - 12]], GOLD); dc(ctx, 0.6, cy - 15, 2.2, RED, false);
 }
 }
} else if (head === 'spiky') {
 pp(ctx, [[-9, cy - 4], [-11, cy - 15], [-5, cy - 9], [-3, cy - 19], [1.6, cy - 10],
 [6, cy - 18], [8.4, cy - 8], [11, cy - 13], [10, cy - 3]], sh(0.8)); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
 ctx.beginPath(); ctx.arc(0.6, cy - 3.4, 9.2, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); dc(ctx, 8.6, cy - 7.6, 2, '#b78ef0', false);
} else if (head === 'circlet') {
 ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.arc(-0.6, cy - 2.6, 9.4, Math.PI * 0.92, Math.PI * 2.02); ctx.fill();
 ctx.fillRect(-10, cy - 3, 4.6, 13); // hair fall
 ctx.strokeStyle = GOLD; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.arc(0.6, cy - 3.6, 9.4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
 dc(ctx, 8.8, cy - 6.6, 2.4, GOLD, false);
} else if (head === 'feather') {
 ctx.fillStyle = sh(0.8); ctx.beginPath(); ctx.ellipse(0.6, cy - 8.4, 13, 4.2, -0.1, 0, 7); ctx.fill();
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke(); ctx.beginPath(); ctx.arc(0.6, cy - 8.6, 8.6, Math.PI, 0); ctx.fill();
 ctx.strokeStyle = '#f5f0e1'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-6, cy - 13);
 ctx.quadraticCurveTo(-16, cy - 22, -20, cy - 30 + Math.sin(time / 450) * 2); ctx.stroke();
} else if (head === 'cap') {
 ctx.fillStyle = sh(0.78); ctx.beginPath(); ctx.arc(0.4, cy - 3.4, 9.6, Math.PI * 0.96, Math.PI * 2.04); ctx.fill();
 ctx.fillRect(4, cy - 5.6, 11, 3.6); // brim toward facing
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0.4, cy - 3.4, 9.6, Math.PI * 0.96, Math.PI * 2.04); ctx.stroke();
} else if (head === 'antlers') {
 ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3; ctx.lineCap = 'round'; for (const sgn of [-1, 1]) {
 ctx.beginPath(); ctx.moveTo(sgn * 6, cy - 8); ctx.quadraticCurveTo(sgn * 13, cy - 18, sgn * 12, cy - 27); ctx.stroke();
 ctx.beginPath(); ctx.moveTo(sgn * 10.4, cy - 17); ctx.lineTo(sgn * 17, cy - 22); ctx.stroke();
 }
 ctx.fillStyle = sh(0.8); ctx.beginPath(); ctx.arc(-0.6, cy - 2.6, 9.4, Math.PI * 0.92, Math.PI * 2.02); ctx.fill();
 ctx.fillRect(-10.4, cy - 3, 5, 15); dc(ctx, 5.4, cy - 0.6, 1.5, '#241a10', false);
}
}
export function drawCharacter(ctx, t, cx, baseY, scale, opts = {}) {
const art = UNIT_ART[t.id] || { body: 'cloak', head: 'hood', weapon: 'daggers' };
const side = opts.side || 'player'; const facing = opts.facing || (side === 'enemy' ? -1 : 1);
const time = opts.time || 0; const bob = opts.bob || 0; const team = side === 'player' ? GOLD : side === 'escort' ? '#5ad0e6' : RED; ctx.save();
if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha; if (opts.plinth !== false) {
 ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(cx, baseY + 3 * scale, 25 * scale, 7.5 * scale, 0, 0, 7); ctx.fill();
 ctx.fillStyle = side === 'enemy' ? '#33150f' : side === 'escort' ? '#12303a' : '#33270f';
 ctx.beginPath(); ctx.ellipse(cx, baseY, 24 * scale, 7 * scale, 0, 0, 7); ctx.fill();
 ctx.strokeStyle = opts.ring || team; ctx.lineWidth = (opts.selected ? 3.6 : 2.4) * scale; ctx.stroke(); if (opts.selected) {
 const pulse = 0.55 + 0.45 * Math.sin(time / 240); ctx.strokeStyle = 'rgba(255,220,130,' + pulse + ')'; ctx.lineWidth = 2 * scale;
 ctx.beginPath(); ctx.ellipse(cx, baseY, (28 + pulse * 3) * scale, 9 * scale, 0, 0, 7); ctx.stroke();
 }
}
ctx.translate(cx, baseY + bob * scale); ctx.scale(facing * scale, scale); const sh=(f)=>shade(t.color,f);
const bulk = art.extra === 'bulky' ? 1.16 : art.extra === 'slim' ? 0.88 : 1;
const walkSwing = opts.walk !== null && opts.walk !== undefined ? Math.sin(opts.walk) : 0;
const main = t.color, dark = sh(0.62), light = sh(1.28); if (art.body === 'beast') {
 const legSwing = walkSwing * 5; for (const [lx, ph] of [[-13, 1], [11, -1]]) {
 lm(ctx, lx, -14, lx + legSwing * ph, -1, 5, dark); lm(ctx, lx + 5, -14, lx + 5 - legSwing * ph, -1, 5, sh(0.5));
 }
 ctx.strokeStyle = dark; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-19, -26);
 ctx.quadraticCurveTo(-30, -34 + Math.sin(time / 300) * 3, -27, -44); ctx.stroke(); ctx.fillStyle = main;
 ctx.beginPath(); ctx.ellipse(-1, -24, 21, 11.5, -0.06, 0, 7); ctx.fill();
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke(); ctx.fillStyle = sh(0.78);
 ctx.beginPath(); ctx.ellipse(-2, -18.4, 16, 6, 0, 0, Math.PI); ctx.fill(); ctx.strokeStyle = 'rgba(242,118,46,0.85)'; ctx.lineWidth = 1.8;
 ctx.beginPath(); ctx.moveTo(-12, -28); ctx.lineTo(-5, -23); ctx.lineTo(-9, -18); ctx.stroke();
 ctx.beginPath(); ctx.moveTo(2, -30); ctx.lineTo(7, -24); ctx.stroke(); dc(ctx, 17, -33, 9.4, main);
 pp(ctx, [[22, -38], [34, -33], [33, -27], [22, -27]], sh(0.85)); dc(ctx, 33, -31.4, 2.2, '#171209', false);
 pp(ctx, [[28, -27], [31, -27], [29.4, -21]], '#f5f0e1', false); // fang
 pp(ctx, [[11, -40], [9, -52], [17, -43]], dark); pp(ctx, [[19, -42], [21, -53], [25, -42]], dark);
 ctx.save(); ctx.shadowColor = EMBER; ctx.shadowBlur = 7; dc(ctx, 20.4, -35, 2, EMBER, false); ctx.restore();
 ctx.strokeStyle = RED; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.arc(12.4, -29, 8.6, 0.5, 2.4); ctx.stroke();
} else if (art.body === 'ghost') {
 const sway = Math.sin(time / 500) * 2; ctx.globalAlpha *= 0.92; pp(ctx, [[-14, -44], [14, -44], [16 + sway, -8], [9, -15], [3, -6], [-3, -14],
 [-9, -6], [-15 + sway, -12]], sh(1.15)); pp(ctx, [[-14, -44], [0, -44], [-2, -10], [-9, -6], [-15 + sway, -12]],
 sh(0.85), false); lm(ctx, 11, -38, 19, -36, 6, sh(1.05)); lm(ctx, -11, -38, -18, -32, 6, sh(0.95));
 drawWeapon(ctx, art.weapon, t, opts.attack || 0, time); drawHead(ctx, art.head, t, side, time);
} else if (art.body === 'stone') {
 lm(ctx, -8, -16, -9 + walkSwing * 2, -1, 10, dark); lm(ctx, 8, -16, 9 - walkSwing * 2, -1, 10, sh(0.72));
 ctx.fillStyle = main; ctx.fillRect(-17, -46, 34, 32); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(-17, -46, 34, 32);
 ctx.fillStyle = light; ctx.fillRect(-17, -46, 34, 8); ctx.fillStyle = dark; ctx.fillRect(-17, -24, 34, 10);
 ctx.fillStyle = GOLD; ctx.fillRect(-3, -46, 6, 32); dc(ctx, 0, -30, 4.6, GOLD); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.6;
 ctx.beginPath(); ctx.moveTo(-14, -36); ctx.lineTo(-7, -29); ctx.lineTo(-12, -22); ctx.stroke();
 lm(ctx, 15, -42, 21, -34, 11, sh(0.8)); lm(ctx, -15, -42, -20, -30, 11, sh(0.68));
 drawWeapon(ctx, art.weapon, t, opts.attack || 0, time); drawHead(ctx, art.head, t, side, time);
} else {
 const cloakCol = side === 'escort' ? '#2e7a8a' : dark;
 if (art.body === 'cloak' || art.extra === 'cape' || art.extra === 'tornCloak' || art.extra === 'fur') {
 const hem = art.extra === 'tornCloak'
  ? [[-13, -46], [-19, -6], [-12, -13], [-6, -4], [-2, -12], [3, -44]]
  : [[-13, -46], [-20, -4], [-8, -2], [0, -44]]; pp(ctx, hem, art.extra === 'fur' ? '#5a4030' : cloakCol);
 ctx.strokeStyle = team; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-19, -6); ctx.lineTo(-8, -3.4); ctx.stroke();
 }
 if (art.extra === 'pack') {
 ctx.fillStyle = '#7a5a34'; ctx.fillRect(-19, -44, 10, 17);
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.strokeRect(-19, -44, 10, 17); dc(ctx, -14, -35.4, 2.6, GOLD, false);
 }
 if (art.extra === 'quiver') {
 ctx.save(); ctx.translate(-13, -40); ctx.rotate(0.35); ctx.fillStyle = '#6e4a26'; ctx.fillRect(-3.4, -8, 7, 19);
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.3; ctx.strokeRect(-3.4, -8, 7, 19); for (const qx of [-1.6, 1.6]) {
  lm(ctx, qx, -8, qx, -17, 2, '#cfd6dd'); pp(ctx, [[qx - 2.6, -17], [qx + 2.6, -17], [qx, -12]], RED, false);
 }
 ctx.restore();
 }
 if (art.body === 'robe') {
 pp(ctx, [[-11 * bulk, -40], [11 * bulk, -40], [15 * bulk, -2], [6, -5], [0, -1.6],
  [-6, -5], [-15 * bulk, -2]], main); pp(ctx, [[-11 * bulk, -40], [0, -40], [-2, -2], [-15 * bulk, -2]], dark, false);
 ctx.strokeStyle = art.extra === 'emberTrim' ? EMBER
  : art.extra === 'waveTrim' ? '#bfe9ff' : GOLD; ctx.lineWidth = 2.2;
 ctx.beginPath(); ctx.moveTo(-13.6 * bulk, -6); ctx.lineTo(13.6 * bulk, -6); ctx.stroke(); if (art.extra === 'stones') {
  for (const [sx, sy] of [[-8, -16], [7, -22], [0, -10]]) dc(ctx, sx, sy, 2.8, '#c98a4b', false);
 }
 } else {
 const legCol = art.body === 'armor' ? sh(0.55) : '#4a3a28'; lm(ctx, -5.4, -22, -6.4 + walkSwing * 5, -2, 6.4, legCol);
 lm(ctx, 5.4, -22, 6.4 - walkSwing * 5, -2, 6.4, shade(legCol === '#4a3a28' ? '#5a4630' : t.color, 0.72));
 ctx.fillStyle = '#2e2114'; ctx.fillRect(-10 + walkSwing * 5, -4.4, 9, 4.2); ctx.fillRect(2 - walkSwing * 5, -4.4, 9, 4.2);
 }
 if (art.body === 'armor') {
 pp(ctx, [[-12 * bulk, -46], [12 * bulk, -46], [10 * bulk, -22], [-10 * bulk, -22]], main);
 pp(ctx, [[-12 * bulk, -46], [0, -46], [-1, -22], [-10 * bulk, -22]], dark, false); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
 ctx.beginPath(); ctx.moveTo(-9 * bulk, -43); ctx.lineTo(9 * bulk, -43); ctx.stroke(); dc(ctx, -12.4 * bulk, -45, 6.4, light); // pauldrons
 dc(ctx, 12.4 * bulk, -45, 6.4, sh(1.12)); if (art.extra === 'spikes') {
  for (const sgn of [-1, 1])
  pp(ctx, [[sgn * 10, -50], [sgn * 19, -58], [sgn * 17, -44]], '#3a3a42');
 }
 ctx.fillStyle = '#3a2a18'; ctx.fillRect(-10 * bulk, -26, 20 * bulk, 4.6); dc(ctx, 0, -23.6, 2.8, GOLD, false);
 pp(ctx, [[-10 * bulk, -22], [-1, -22], [-3, -13], [-9 * bulk, -14]], dark);
 pp(ctx, [[1, -22], [10 * bulk, -22], [9 * bulk, -14], [3, -13]], sh(0.75));
 } else if (art.body === 'robe') {
 pp(ctx, [[-11 * bulk, -46], [11 * bulk, -46], [11 * bulk, -36], [-11 * bulk, -36]], light); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
 ctx.beginPath(); ctx.moveTo(-8, -46); ctx.lineTo(0, -38); ctx.lineTo(8, -46); ctx.stroke();
 ctx.fillStyle = '#3a2a18'; ctx.fillRect(-11 * bulk, -38.4, 22 * bulk, 4); dc(ctx, 0, -36.4, 2.8, GOLD, false);
 } else { // cloak body: tunic + chest strap
 pp(ctx, [[-11 * bulk, -46], [11 * bulk, -46], [9 * bulk, -21], [-9 * bulk, -21]], main);
 pp(ctx, [[-11 * bulk, -46], [0, -46], [-1, -21], [-9 * bulk, -21]], dark, false); ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 4.4;
 ctx.beginPath(); ctx.moveTo(-9 * bulk, -44); ctx.lineTo(8 * bulk, -27); ctx.stroke();
 ctx.fillStyle = '#3a2a18'; ctx.fillRect(-9.4 * bulk, -25.4, 18.8 * bulk, 4.4); dc(ctx, 0, -23.2, 2.7, GOLD, false); if (art.extra === 'fur') {
  ctx.fillStyle = '#6e5138'; ctx.beginPath(); ctx.ellipse(0, -45, 13, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke();
 }
 }
 const sleeve = art.body === 'robe' ? dark : sh(0.8); lm(ctx, -10.4 * bulk, -43, -14 - walkSwing * 3, -29, 6, sleeve);
 dc(ctx, -14 - walkSwing * 3, -28, 3.2, '#eec39a'); lm(ctx, 10.4 * bulk, -43, 14 + (opts.attack || 0) * 5, -35, 6, sh(0.9));
 dc(ctx, 14 + (opts.attack || 0) * 5, -34.4, 3.2, '#eec39a'); if (side === 'escort') {
 ctx.save(); ctx.translate(-13, -30); ctx.rotate(-0.16); ctx.fillStyle = '#7a2e1e'; ctx.fillRect(-6, -8, 13, 16);
 ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8; ctx.strokeRect(-6, -8, 13, 16); ctx.fillStyle = GOLD; ctx.fillRect(-1.4, -8, 2.8, 16); ctx.restore();
 }
 drawWeapon(ctx, art.weapon, t, opts.attack || 0, time); drawHead(ctx, art.head, t, side, time); if (art.extra === 'halo') {
 ctx.strokeStyle = 'rgba(255,230,160,' + (0.65 + 0.3 * Math.sin(time / 420)) + ')'; ctx.lineWidth = 2.6;
 ctx.beginPath(); ctx.ellipse(0.6, -66 + Math.sin(time / 500) * 1.6, 9.4, 3.4, 0, 0, 7); ctx.stroke();
 }
}
ctx.restore(); if (opts.flash > 0) {
 ctx.save(); ctx.globalAlpha = Math.min(0.75, opts.flash); ctx.fillStyle = '#ffffff';
 ctx.beginPath(); ctx.ellipse(cx, baseY - 30 * scale, 19 * scale, 32 * scale, 0, 0, 7); ctx.fill(); ctx.restore();
}
if (opts.dim) {
 ctx.save(); ctx.fillStyle = 'rgba(10,8,5,0.42)';
 ctx.beginPath(); ctx.ellipse(cx, baseY - 28 * scale, 21 * scale, 33 * scale, 0, 0, 7); ctx.fill(); ctx.restore();
}
if (opts.badge) {
 const bx = cx + 21 * scale, by = baseY - 3 * scale; dc(ctx, bx, by, 9.4 * scale, '#171209');
 ctx.strokeStyle = team; ctx.lineWidth = 1.8 * scale; ctx.beginPath(); ctx.arc(bx, by, 9.4 * scale, 0, 7); ctx.stroke();
 drawGlyph(ctx, t.shape, bx, by, 13.4 * scale, t.color);
}
}
function drawUnit(G, ctx, unit, time) {
const t = typeById(unit.typeId); const off = G.animOffsets.get(unit.id) || { x: 0, y: 0 };
const c = tileCenter(unit.x, unit.y); const cx = c.x + off.x, baseY = c.y + 26 + off.y; const moving = G.animOffsets.has(unit.id) && off.path;
const bob = G.reducedMotion ? 0 : moving ? -Math.abs(Math.sin(time / 90 + unit.id)) * 3
 : Math.sin(time / 460 + unit.id * 1.7) * 1.7; const flashAt = G.flash && G.flash.get(unit.id);
const flash = flashAt && time - flashAt < 240 ? 0.75 * (1 - (time - flashAt) / 240) : 0;
const hovered = G.hoverTile && G.hoverTile.x === unit.x && G.hoverTile.y === unit.y; drawCharacter(ctx, t, cx, baseY, 0.98, {
 side:unit.side, time, bob,
 facing:(G.facing && G.facing.get(unit.id)) || (unit.side === 'enemy' ? -1 : 1),
 walk:moving && !G.reducedMotion ? time / 95 + unit.id : null,
 attack:off.lunge ? Math.sin(Math.min(1, (time - off.born) / off.dur) * Math.PI) : 0,
 flash, badge: true,
 selected:G.selectedId === unit.id,
 ring:hovered && G.selectedId !== unit.id ? '#ffffff' : undefined,
 dim:unit.ap === 0 && unit.side === 'player' && G.battle && !G.battle.result &&
 G.battle.phase === 'player',
}); const bw = 52, bx = cx - bw / 2, by = baseY + 6; ctx.fillStyle = 'rgba(10,8,5,0.88)';
rr(ctx, bx - 1.5, by - 1.5, bw + 3, 13, 5); ctx.fill(); const frac = Math.max(0, unit.hp / unit.maxHp);
ctx.fillStyle = '#3a2f1e'; rr(ctx, bx, by, bw, 10, 4); ctx.fill(); ctx.fillStyle = frac > 0.5 ? '#7ec850' : frac > 0.25 ? GOLD : RED;
if (frac > 0) { rr(ctx, bx, by, Math.max(9, bw * frac), 10, 4); ctx.fill(); }
text(ctx, unit.hp + '/' + unit.maxHp, cx, by + 5.4, 10.5, '#fff', 'center', 800); if (unit.side === 'player') {
 for (let i = 0; i < 2; i++) {
 ctx.fillStyle = i < unit.ap ? GOLD : '#4a3a26'; ctx.beginPath(); ctx.arc(cx - 9 + i * 18, by + 19, 4.2, 0, 7); ctx.fill();
 ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke();
 }
}
if (unit.shield > 0) chip(ctx, cx + 27, baseY - 62, 'SH ' + unit.shield, BLUE, 11);
if (unit.slow > 0) chip(ctx, cx - 27, baseY - 62, 'SLOW', BLUE, 10);
if (unit.side === 'escort') chip(ctx, cx, baseY - 76, 'AUDITOR', '#5ad0e6', 10.5);
}
function chip(ctx, cx, cy, label, color, size = 13) {
ctx.font = '800 ' + size + 'px Georgia, serif'; const w = ctx.measureText(label).width + 18;
ctx.fillStyle = 'rgba(16,11,6,0.92)'; rr(ctx, cx - w / 2, cy - size * 0.82, w, size * 1.64, 7); ctx.fill();
ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.stroke(); text(ctx, label, cx, cy + 0.5, size, color, 'center', 800); return w;
}
function tileRect(ctx, x, y, fill, stroke, lw = 2) {
const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
if (fill) { ctx.fillStyle = fill; ctx.fillRect(px + 2.5, py + 2.5, BOARD.tile - 5, BOARD.tile - 5); }
if (stroke) {
 ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeRect(px + 2.5, py + 2.5, BOARD.tile - 5, BOARD.tile - 5);
}
}
function cornerBrackets(ctx, x, y, color, inset = 1.5, len = 15) {
const px = BOARD.x + x * BOARD.tile + inset, py = BOARD.y + y * BOARD.tile + inset;
const s = BOARD.tile - inset * 2; ctx.strokeStyle = color; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
 ctx.beginPath(); ctx.moveTo(px + sx * s + dx * len, py + sy * s); ctx.lineTo(px + sx * s, py + sy * s);
 ctx.lineTo(px + sx * s, py + sy * s + dy * len); ctx.stroke();
}
}
export function objectiveLine(state) {
const b = state.battle; const foes = state.units.filter((u) => u.alive && u.side === 'enemy').length;
if (b.objective === 'rout') return 'Rout all foes (' + foes + ' left)'; if (b.objective === 'seize') return 'Seize the GATE (or rout all foes)';
if (b.objective === 'defend') return 'Defend the SHRINE — turn ' + state.turn + '/' + b.turns;
if (b.objective === 'escort') return 'Escort the Auditor to the EXIT'; return 'Survive — turn ' + state.turn + '/' + b.turns;
}
function drawOverlays(G, ctx, selected, time) {
const state = G.battle; const hover = G.hoverTile; const active = state.phase === 'player' && !G.busy && !state.result;
if (selected && selected.side === 'player' && active && selected.ap >= 1) {
 if (G.mode === 'move' || G.mode === 'attack') {
 for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
  const d = Math.abs(x - selected.x) + Math.abs(y - selected.y); if (d < selected.rMin || d > selected.rMax) continue;
  if (d > 1 && !hasLos(state, selected, { x, y })) continue; tileRect(ctx, x, y, G.mode === 'attack' ? 'rgba(230,59,46,0.20)' : null,
  'rgba(255,90,70,0.55)', 1.8);
 }
 if (G.mode === 'move') {
  for (const tile of moveRange(state, selected).values()) {
  const isHover = hover && hover.x === tile.x && hover.y === tile.y; tileRect(ctx, tile.x, tile.y,
   isHover ? 'rgba(62,155,230,0.55)' : 'rgba(62,155,230,0.34)',
   isHover ? '#bfe2ff' : 'rgba(120,190,245,0.5)', isHover ? 2.6 : 1.4);
  const c = tileCenter(tile.x, tile.y); ctx.fillStyle = 'rgba(220,242,255,0.9)'; ctx.beginPath(); ctx.arc(c.x, c.y + 24, 3.6, 0, 7); ctx.fill();
  if (isHover) chip(ctx, c.x, c.y - 34, 'MOVE ' + tile.cost, '#bfe2ff', 12.5);
  }
 }
 for (const foe of state.units) {
  if (!foe.alive || foe.side !== 'enemy' || !canAttack(state, selected, foe)) continue; tileRect(ctx, foe.x, foe.y, 'rgba(230,59,46,0.16)', RED, 3);
 }
}
 if (G.mode === 'ability') {
 const ab = typeById(selected.typeId).ability; for (const tile of abilityTargets(state, selected)) {
  const isHover = hover && hover.x === tile.x && hover.y === tile.y; tileRect(ctx, tile.x, tile.y,
  isHover ? 'rgba(183,142,240,0.55)' : 'rgba(183,142,240,0.32)',
  isHover ? '#e9dcff' : 'rgba(183,142,240,0.6)', isHover ? 2.6 : 1.6); if (isHover && ab) {
  const c = tileCenter(tile.x, tile.y); chip(ctx, c.x, c.y - 34, ab.name.toUpperCase() + '  -' + abilityCost(state, selected),
   '#d9c2ff', 12.5);
  }
 }
 }
}
if (G.mode.startsWith('reshape:') && active) {
 const rid = G.mode.split(':')[1]; const reshape = RESHAPES.find((r) => r.id === rid);
 for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
 if (!canReshape(state, rid, x, y)) continue; const isHover = hover && hover.x === x && hover.y === y;
 tileRect(ctx, x, y, isHover ? 'rgba(232,179,75,0.42)' : 'rgba(232,179,75,0.16)',
  isHover ? GOLD : 'rgba(232,179,75,0.4)', isHover ? 3 : 1.4); if (!isHover) cornerBrackets(ctx, x, y, 'rgba(232,179,75,0.65)', 5, 10);
 }
 if (hover && hover.x >= 0 && hover.x < GRID_W && hover.y >= 0 && hover.y < GRID_H) {
 const c = tileCenter(hover.x, hover.y); if (canReshape(state, rid, hover.x, hover.y)) {
  chip(ctx, c.x, c.y - 34, reshape.name + '  -' + reshapeCost(state, rid) + ' MOMENTUM', GOLD, 14);
  ctx.save(); ctx.globalAlpha = 0.85; const ghost = rid === 'raise' ? 'wall' : rid === 'flood' ? 'water' : 'fire';
  ctx.translate(c.x, c.y + 8); ctx.scale(0.62, 0.62); ctx.translate(-c.x, -c.y); drawTerrainGhost(ctx, ghost, hover.x, hover.y, time); ctx.restore();
 } else if (!unitAt(state, hover.x, hover.y)) {
  chip(ctx, c.x, c.y - 34, 'CANNOT ' + reshape.name + ' HERE', '#ffb3a3', 12);
 }
 }
}
if (G.stagedChip) {
 const c = tileCenter(G.stagedChip.x, G.stagedChip.y); chip(ctx, c.x, c.y + 30, G.stagedChip.text, GOLD, 13.5);
}
if (selected) cornerBrackets(ctx, selected.x, selected.y, GOLD, 1.5, 16); const cursor = G.cursor || hover;
if (cursor && cursor.x >= 0 && cursor.x < GRID_W && cursor.y >= 0 && cursor.y < GRID_H &&
 !(selected && cursor.x === selected.x && cursor.y === selected.y)) {
 cornerBrackets(ctx, cursor.x, cursor.y, 'rgba(255,255,255,0.9)', 1.5, 14);
}
}
function drawTerrainGhost(ctx, t, gx, gy, time) {
ctx.save(); ctx.beginPath(); ctx.rect(BOARD.x + gx * BOARD.tile + 3, BOARD.y + gy * BOARD.tile + 3,
 BOARD.tile - 6, BOARD.tile - 6); ctx.clip(); drawTerrain(ctx, t, gx, gy, time); ctx.restore();
}
function drawTargetPreview(G, ctx, selected, time) {
 const state=G.battle, hover=G.hoverTile; if(!selected || selected.side!=='player' || state.phase!=='player' || G.busy || state.result) return;
 if(selected.ap<1 || (G.mode!=='move' && G.mode!=='attack')) return; for(const foe of state.units){
  if(!foe.alive || foe.side!=='enemy' || !canAttack(state,selected,foe)) continue; const isHover=hover && hover.x===foe.x && hover.y===foe.y;
  if(G.mode==='attack' || isHover){
   const p=attackPreview(state,selected,foe), c=tileCenter(foe.x,foe.y); chip(ctx,c.x,c.y-52,p.hit+'% · '+p.dmg+' DMG'+(p.lethal?' · KILL +2':'')+
    (p.counter?' · CTR '+p.counter.dmg:''),p.lethal?GOLD:'#ffb3a3',13);
  }
 }
 const hoverFoe=hover?unitAt(state,hover.x,hover.y):null; if(hoverFoe && hoverFoe.side==='enemy' && canAttack(state,selected,hoverFoe)){
  const a=tileCenter(selected.x,selected.y), b=tileCenter(hoverFoe.x,hoverFoe.y);
  const mx=(a.x+b.x)/2, my=Math.min(a.y,b.y)-52-Math.abs(b.x-a.x)*0.12; ctx.save(); ctx.strokeStyle=GOLD; ctx.lineWidth=3.6; ctx.lineCap='round';
  ctx.setLineDash([9,6]); ctx.lineDashOffset=G.reducedMotion?0:-time/28; ctx.shadowColor='rgba(232,179,75,0.8)'; ctx.shadowBlur=8;
  ctx.beginPath(); ctx.moveTo(a.x,a.y-40); ctx.quadraticCurveTo(mx,my,b.x,b.y-46); ctx.stroke(); ctx.setLineDash([]);
  const ang=Math.atan2(b.y-46-my,b.x-mx); ctx.fillStyle=GOLD; ctx.beginPath(); ctx.moveTo(b.x,b.y-46);
  ctx.lineTo(b.x-Math.cos(ang-0.42)*17,b.y-46-Math.sin(ang-0.42)*17); ctx.lineTo(b.x-Math.cos(ang+0.42)*17,b.y-46-Math.sin(ang+0.42)*17);
  ctx.closePath(); ctx.fill(); ctx.restore();
 }
}
function drawFx(G, ctx, time) {
for (const fx of G.tileFx || []) {
 const age = (time - fx.born) / 620; if (age < 0 || age > 1) continue; const c = tileCenter(fx.x, fx.y);
 const col = fx.kind === 'flood' ? '#7cc4ee' : fx.kind === 'ignite' ? EMBER : '#cfd6dd'; ctx.save();
 ctx.globalAlpha = 1 - age; ctx.fillStyle = col; const flip = Math.abs(Math.cos(age * Math.PI));
 ctx.fillRect(c.x - 34 * flip, c.y - 34, 68 * flip, 68); ctx.globalAlpha = (1 - age) * 0.9; ctx.strokeStyle = col; ctx.lineWidth = 3.4;
 ctx.beginPath(); ctx.arc(c.x, c.y, 14 + age * 52, 0, 7); ctx.stroke(); for (let i = 0; i < 7; i++) {
 const a = i / 7 * Math.PI * 2 + fx.x; ctx.fillStyle = col; ctx.beginPath();
 ctx.arc(c.x + Math.cos(a) * (10 + age * 40), c.y + Math.sin(a) * (10 + age * 40) - age * 18,
  2.6, 0, 7); ctx.fill();
 }
 ctx.restore();
}
for (const fx of G.deathFx || []) {
 const age = (time - fx.born) / 780; if (age < 0 || age > 1) continue; const c = tileCenter(fx.x, fx.y);
 drawCharacter(ctx, typeById(fx.typeId), c.x, c.y + 26 - age * 14, 0.98, {
 side:fx.side, time, facing: fx.facing, alpha: (1 - age) * 0.9, plinth: false }); ctx.save(); for (let i = 0; i < 9; i++) {
 const px = c.x + (hash(i, fx.x * 3) - 0.5) * 52; const py = c.y + 20 - age * (46 + hash(fx.y, i) * 40);
 ctx.globalAlpha = 1 - age; ctx.fillStyle = i % 3 ? EMBER : GOLD; ctx.beginPath(); ctx.arc(px, py, 2.4, 0, 7); ctx.fill();
 }
 ctx.restore();
}
for (const p of G.projectiles || []) {
 const age = (time - p.born) / p.dur; if (age < 0 || age > 1) continue; const x = p.x0 + (p.x1 - p.x0) * age;
 const y = p.y0 + (p.y1 - p.y0) * age - Math.sin(age * Math.PI) * p.arc;
 const ang = Math.atan2((p.y1 - p.y0) - Math.cos(age * Math.PI) * p.arc * Math.PI / Math.max(1, Math.abs(p.x1 - p.x0)) * Math.sign(p.x1 - p.x0 || 1), p.x1 - p.x0);
 ctx.save(); ctx.translate(x, y); if (p.kind === 'arrow' || p.kind === 'bolt') {
 ctx.rotate(ang); ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
 ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(9, 0); ctx.stroke(); ctx.fillStyle = '#cfd6dd';
 ctx.beginPath(); ctx.moveTo(9, -3.4); ctx.lineTo(16, 0); ctx.lineTo(9, 3.4); ctx.closePath(); ctx.fill(); ctx.fillStyle = p.color;
 ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -4.6); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4.6); ctx.closePath(); ctx.fill();
 } else if (p.kind === 'stone') {
 dc(ctx, 0, 0, 5, '#9a8f7a');
 } else {
 ctx.shadowColor = p.color; ctx.shadowBlur = 14; dc(ctx, 0, 0, p.kind === 'flame' ? 7.4 : 6, p.color, false);
 dc(ctx, -2, -2, 2.4, 'rgba(255,255,255,0.9)', false); ctx.globalAlpha = 0.4; dc(ctx, -(p.x1 - p.x0) * 0.03, 2, 4.4, p.color, false);
 }
 ctx.restore();
}
for (const s of G.slashes || []) {
 const age = (time - s.born) / 300; if (age < 0 || age > 1) continue; ctx.save(); ctx.globalAlpha = 1 - age;
 ctx.strokeStyle = s.color; ctx.lineWidth = 5 - age * 2.4; ctx.lineCap = 'round'; ctx.shadowColor = s.color; ctx.shadowBlur = 9; ctx.beginPath();
 ctx.arc(s.x, s.y, 30, s.dir > 0 ? -1.9 + age * 2.2 : Math.PI + 1.9 - age * 2.2,
 s.dir > 0 ? -0.7 + age * 2.2 : Math.PI + 0.7 - age * 2.2, s.dir < 0); ctx.stroke(); ctx.restore();
}
for (const b of G.bolts || []) {
 const age = (time - b.born) / 340; if (age < 0 || age > 1) continue; ctx.save(); ctx.globalAlpha = 1 - age;
 ctx.strokeStyle = b.color; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.shadowColor = b.color; ctx.shadowBlur = 12; ctx.beginPath();
 b.pts.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)); ctx.stroke();
 ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.3; ctx.stroke(); ctx.restore();
}
for (const r of G.rings || []) {
 const age = (time - r.born) / 560; if (age < 0 || age > 1) continue; ctx.save(); ctx.globalAlpha = (1 - age) * 0.9;
 ctx.strokeStyle = r.color; ctx.lineWidth = 4 - age * 2; ctx.beginPath(); ctx.arc(r.x, r.y, 12 + age * r.maxR, 0, 7); ctx.stroke();
 ctx.beginPath(); ctx.arc(r.x, r.y, 6 + age * r.maxR * 0.62, 0, 7); ctx.stroke(); ctx.restore();
}
}
function drawBattle(G, ctx, time) {
const state = G.battle; topBar(G, ctx, state.battle.name); ctx.save(); if (G.shakeUntil && time < G.shakeUntil && !G.reducedMotion) {
 const left = (G.shakeUntil - time) / 320; const mag = (G.shakeMag || 5) * left;
 ctx.translate(Math.sin(time / 17) * mag, Math.cos(time / 23) * mag * 0.7);
}
ctx.fillStyle = '#120e09'; rr(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.w + 12, BOARD.h + 12, 12); ctx.fill();
ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.stroke(); for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++)
 drawTerrain(ctx, terrainAt(state, x, y), x, y, time); for (let x = 0; x < GRID_W; x++)
 text(ctx, 'ABCDEFGHJK'[x], BOARD.x + x * BOARD.tile + 10, BOARD.y + 11, 10, 'rgba(245,236,215,0.45)', 'center', 700);
for (let y = 0; y < GRID_H; y++)
 text(ctx, (y + 1) + '', BOARD.x + 9, BOARD.y + y * BOARD.tile + BOARD.tile - 9, 10, 'rgba(245,236,215,0.45)', 'center', 700);
const selected = state.units.find((u) => u.id === G.selectedId && u.alive); drawOverlays(G, ctx, selected, time);
const units = state.units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
for (const unit of units) drawUnit(G, ctx, unit, time); drawTargetPreview(G, ctx, selected, time); drawFx(G, ctx, time);
drawBannerAndFloats(G, ctx, time); ctx.restore(); drawRail(G, ctx, selected, time);
drawActionBar(G, ctx, selected); if (G.screen === 'settlement') drawSettlement(G, ctx);
}
function drawRail(G, ctx, selected, time) {
const state = G.battle, p = G.profile; let y = BOARD.y; panel(ctx, RAIL_X, y, RAIL_W, 108);
text(ctx, 'MOMENTUM', RAIL_X + 16, y + 20, 14, DIM, 'left', 800); for (let i = 0; i < state.cap; i++) {
 ctx.fillStyle = i < state.momentum ? GOLD : '#3a2f1e'; ctx.beginPath(); ctx.arc(RAIL_X + 24 + i * 26, y + 48, 10, 0, 7); ctx.fill();
 if (i < state.momentum) { ctx.fillStyle = '#7a4a1a'; ctx.beginPath(); ctx.arc(RAIL_X + 24 + i * 26, y + 48, 4.5, 0, 7); ctx.fill(); }
}
text(ctx, state.momentum + '/' + state.cap, RAIL_X + RAIL_W - 16, y + 48, 22, GOLD, 'right', 800);
text(ctx, 'Turn ' + state.turn + ' · Par ' + state.battle.par +
 (state.turn <= state.battle.par ? ' (under par)' : ' (+' + (state.turn - state.battle.par) + ' over)'),
 RAIL_X + 16, y + 78, 15, state.turn <= state.battle.par ? '#7ec850' : EMBER, 'left', 700);
text(ctx, objectiveLine(state), RAIL_X + 16, y + 97, 14.5, INK, 'left', 600); y += 118; panel(ctx, RAIL_X, y, RAIL_W, 178); if (selected) {
 const t = typeById(selected.typeId); ctx.fillStyle = '#241a10'; rr(ctx, RAIL_X + 12, y + 12, 86, 118, 9); ctx.fill();
 ctx.strokeStyle = LINE; ctx.lineWidth = 1.4; ctx.stroke(); ctx.save();
 rr(ctx, RAIL_X + 12, y + 12, 86, 118, 9); ctx.clip(); drawCharacter(ctx, t, RAIL_X + 55, y + 122, 1.28, {
 side:selected.side, time, facing: 1, badge: true,
 bob:G.reducedMotion ? 0 : Math.sin(time / 460 + selected.id) * 1.6 }); ctx.restore();
 text(ctx, t.name + (selected.side === 'enemy' ? ' (foe)' : selected.side === 'escort' ? ' (escort)' : ''),
 RAIL_X + 112, y + 30, 21, INK, 'left', 800);
 text(ctx, 'HP ' + selected.hp + '/' + selected.maxHp + ' · ATK ' + selected.atk + ' · DEF ' + selected.def,
 RAIL_X + 112, y + 56, 15, DIM); text(ctx, 'MOVE ' + selected.move + ' · RANGE ' + selected.rMin + '-' + selected.rMax +
 (selected.side === 'player' ? ' · AP ' + selected.ap + '/2' : ''),
 RAIL_X + 112, y + 78, 15, DIM); const terr = terrainAt(state, selected.x, selected.y);
 wrap(ctx, 'On ' + TERRAIN[terr].name + (terr === 'forest' ? ' (-20% to be hit)' :
 terr === 'high' ? ' (+10% hit, +1 dmg)' : terr === 'water' ? ' (+40% to be hit, slow)' :
 terr === 'ley' ? ' (+Momentum each turn)' : terr === 'fire' ? ' (burns 3/turn)' : ''),
 RAIL_X + 112, y + 102, RAIL_W - 128, 14, GOLD, 17); if (t.ability) {
 text(ctx, t.ability.name + ' — ' + abilityCost(state, selected) + ' Momentum',
  RAIL_X + 16, y + 142, 15.5, '#d9c2ff', 'left', 700); wrap(ctx, t.ability.desc, RAIL_X + 16, y + 162, RAIL_W - 32, 13.5, DIM, 16);
 } else if (t.ai) {
 wrap(ctx, t.codex, RAIL_X + 16, y + 146, RAIL_W - 32, 13.5, DIM, 17);
 }
} else {
 text(ctx, 'Select a unit', RAIL_X + 16, y + 30, 19, INK, 'left', 700);
 wrap(ctx, 'Click a gold-ringed ally. Blue = movement, red diamond = weapon range. ' +
 'Hover a foe for the preview, or spend Momentum below to redraw the field.',
 RAIL_X + 16, y + 60, RAIL_W - 32, 14.5, DIM, 20);
}
y += 188; const hoverFoe = G.hoverTile ? unitAt(state, G.hoverTile.x, G.hoverTile.y) : null; panel(ctx, RAIL_X, y, RAIL_W, 104);
if (selected && hoverFoe && hoverFoe.side === 'enemy' && canAttack(state, selected, hoverFoe)) {
 const pv = attackPreview(state, selected, hoverFoe); text(ctx, 'ATTACK PREVIEW', RAIL_X + 16, y + 20, 13, DIM, 'left', 800);
 text(ctx, pv.hit + '% hit · ' + pv.dmg + ' damage' + (pv.lethal ? ' · KILL +2 Momentum' : ''),
 RAIL_X + 16, y + 46, 18, pv.lethal ? GOLD : INK, 'left', 800);
 text(ctx, pv.counter ? 'Counter: ' + pv.counter.hit + '% for ' + pv.counter.dmg + ' damage'
 : 'No counterattack', RAIL_X + 16, y + 72, 15, pv.counter ? EMBER : '#7ec850');
 text(ctx, 'Click the foe to confirm. Esc cancels.', RAIL_X + 16, y + 92, 12.5, DIM);
} else {
 text(ctx, 'TURN ORDER', RAIL_X + 16, y + 20, 13, DIM, 'left', 800); const order = [...state.units.filter((u) => u.alive)]
 .sort((a, b) => (a.side === 'enemy') - (b.side === 'enemy') || b.move - a.move); order.slice(0, 12).forEach((u, i) => {
 const cx = RAIL_X + 28 + i * 37; drawCharacter(ctx, typeById(u.typeId), cx, y + 76, 0.56, {
  side:u.side, time, badge: false,
  dim:u.side === 'player' && u.ap === 0 && state.phase === 'player' });
 }); text(ctx, state.phase === 'player' ? 'Your phase — foes act after End Turn' : 'Enemy phase…',
 RAIL_X + 16, y + 93, 13, DIM);
}
y += 114; panel(ctx, RAIL_X, y, RAIL_W, BOARD.y + BOARD.h - y); text(ctx, 'LEDGER LOG', RAIL_X + 16, y + 18, 13, DIM, 'left', 800);
text(ctx, 'Collection ' + collectionCount(p) + '/84 (' + collectionPct(p) + '%)',
 RAIL_X + RAIL_W - 16, y + 18, 13, GOLD, 'right', 700); const lines = state.log.slice(-6); lines.forEach((line, i) => {
 const trimmed = line.length > 58 ? line.slice(0, 57) + '…' : line;
 text(ctx, trimmed, RAIL_X + 16, y + 42 + i * 20, 13.5, i === lines.length - 1 ? INK : DIM);
});
}
function drawActionBar(G, ctx, selected) {
const state = G.battle; const y = BOARD.y + BOARD.h + 8; const h = 36; let x = BOARD.x; const reshapeBtn = (r) => {
 const cost = reshapeCost(state, r.id); const afford = state.momentum >= cost && state.reshapesThisTurn < 2 && state.phase === 'player' && !G.busy;
 button(G, ctx, x, y, 150, h, r.name, 'reshape:' + r.id, {
 sub:'-' + cost + ' MOMENTUM', active: G.mode === 'reshape:' + r.id,
 disabled:!afford, color: afford ? GOLD : undefined, size: 16 }); x += 158;
}; RESHAPES.forEach(reshapeBtn); const canAct = selected && selected.side === 'player' && selected.ap >= 1 && state.phase === 'player' && !G.busy;
button(G, ctx, x, y, 104, h, 'MOVE', 'mode:move', { sub: '1 AP', active: G.mode === 'move', disabled: !canAct, size: 15 }); x += 112;
button(G, ctx, x, y, 104, h, 'ATTACK', 'mode:attack', { sub: 'ends turn', active: G.mode === 'attack', disabled: !canAct, size: 15 }); x += 112;
const ab = selected ? typeById(selected.typeId).ability : null; const abCost = selected ? abilityCost(state, selected) : 0;
button(G, ctx, x, y, 196, h, ab ? ab.name.toUpperCase().slice(0, 18) : 'ABILITY', 'mode:ability',
 { sub: ab ? '-' + abCost + ' MOMENTUM · 1 AP' : 'select a unit', active: G.mode === 'ability',
 disabled:!canAct || !ab || state.momentum < abCost, color: '#d9c2ff', size: 14 }); x += 204;
button(G, ctx, x, y, 132, h, 'WAIT', 'wait', { sub: 'end unit', disabled: !canAct, size: 15 }); x += 140;
button(G, ctx, x, y, W - x - 16, h, 'END TURN ▸', 'endTurn',
 { sub: 'foes act · turn ' + (state.turn + 1), disabled: state.phase !== 'player' || G.busy || !!state.result,
 color:'#7ec850', size: 17 });
}
function drawBannerAndFloats(G, ctx, time) {
if (G.banner && time < G.banner.until) {
 const remain = G.banner.until - time; const alpha = Math.min(1, remain / 350, (G.banner.dur - remain) / 150 + 0.2); ctx.save();
 ctx.globalAlpha = Math.max(0, Math.min(1, alpha)); const slide = G.reducedMotion ? 0 : Math.max(0, 26 * (1 - (G.banner.dur - remain) / 220));
 ctx.font = '800 34px Georgia, serif'; const w = Math.min(BOARD.w - 24, Math.max(400, ctx.measureText(G.banner.text).width + 64));
 const cx = BOARD.x + BOARD.w / 2; const by = BOARD.y + 12 - slide; ctx.fillStyle = 'rgba(18,12,6,0.9)';
 rr(ctx, cx - w / 2, by, w, G.banner.sub ? 72 : 58, 14); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
 ctx.strokeStyle = 'rgba(232,179,75,0.35)'; ctx.lineWidth = 1.4;
 rr(ctx, cx - w / 2 + 5, by + 5, w - 10, (G.banner.sub ? 72 : 58) - 10, 10); ctx.stroke();
 text(ctx, G.banner.text, cx, by + (G.banner.sub ? 27 : 30), 34, GOLD, 'center', 800);
 if (G.banner.sub) text(ctx, G.banner.sub, cx, by + 56, 15.5, INK, 'center', 700); ctx.restore();
}
for (const f of G.floats) {
 const age = (time - f.born) / 1150; if (age < 0 || age > 1) continue;
 const pop = age < 0.16 ? 0.7 + age / 0.16 * 0.45 : 1.15 - Math.min(0.15, (age - 0.16) * 0.4); ctx.save();
 ctx.globalAlpha = age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1; ctx.font = '800 ' + ((f.size || 20) * pop) + 'px Georgia, serif';
 ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = 'rgba(12,8,4,0.9)'; ctx.lineWidth = 4.4; const fy = f.y - age * 46;
 ctx.strokeText(f.text, f.x, fy); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, fy); ctx.restore();
}
if (G.toast && time < G.toast.until) {
 ctx.fillStyle = 'rgba(18,12,6,0.92)'; const w = 90 + G.toast.text.length * 8.4;
 rr(ctx, W / 2 - w / 2, 58, w, 38, 10); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
 text(ctx, G.toast.text, W / 2, 77, 16, GOLD, 'center', 700);
}
}
function drawSettlement(G, ctx) {
const state = G.battle, s = G.settlement; ctx.fillStyle = 'rgba(8,6,3,0.72)';
ctx.fillRect(0, 48, W, H - 48 - 26); const x = W / 2 - 330, y = 118, w = 660, h = 452;
panel(ctx, x, y, w, h, '#211910'); const win = state.result === 'victory';
text(ctx, win ? 'VICTORY — PAGE BALANCED' : 'DEFEAT — LEDGER BLEEDS', W / 2, y + 48, 34,
 win ? GOLD : RED, 'center', 800); if (win) {
 for (let i = 0; i < 3; i++) {
 const cx = W / 2 - 70 + i * 70; ctx.fillStyle = i < s.stars ? GOLD : '#3a2f1e'; ctx.beginPath(); for (let k = 0; k < 10; k++) {
  const ang = -Math.PI / 2 + k * Math.PI / 5; const rad = k % 2 ? 13 : 30;
  const px = cx + Math.cos(ang) * rad, py = y + 108 + Math.sin(ang) * rad; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
 }
 ctx.closePath(); ctx.fill();
 }
}
const rows = [
 ['Turns', state.turn + ' (par ' + state.battle.par + ')'],
 ['Foes crossed out', state.delta.kills + ''],
 ['Battlefield redraws', state.delta.reshapes + ' (raise ' + state.delta.raises +
 ' · flood ' + state.delta.floods + ' · ignite ' + state.delta.ignites + ')'],
 ['Momentum spent', state.delta.momentumSpent + ''],
 ['Allies lost', state.deaths + ''],
 ['Collection', collectionCount(G.profile) + '/84 (' + collectionPct(G.profile) + '%)'],
]; rows.forEach(([label, value], i) => {
 text(ctx, label, x + 70, y + 168 + i * 32, 17, DIM); text(ctx, value, x + w - 70, y + 168 + i * 32, 17, INK, 'right', 700);
}); let ly = y + 168 + rows.length * 32 + 8; if (s.unlockedClass) {
 text(ctx, 'New class unlocked: ' + s.unlockedClass.name, W / 2, ly, 17, '#7ec850', 'center', 800); ly += 28;
}
if (s.newMedals && s.newMedals.length) {
 text(ctx, 'Medals: ' + s.newMedals.map((m) => m.name).join(' · '), W / 2, ly, 15, GOLD, 'center', 700); ly += 26;
}
if (s.newCodex && s.newCodex.length) {
 text(ctx, 'Codex +' + s.newCodex.length + ' new entries', W / 2, ly, 15, '#d9c2ff', 'center', 700); ly += 26;
}
if (win && G.draft && G.draft.length) {
 button(G, ctx, W / 2 - 170, y + h - 66, 340, 48, 'DRAFT A RELIC (1 OF 3) ▸', 'toDraft',
 { color: GOLD, size: 17 });
} else if (win && state.mode === 'endless') {
 button(G, ctx, W / 2 - 330, y + h - 66, 320, 48, 'NEXT WAVE ' + (state.wave + 1) + ' ▸', 'nextWave', { color: GOLD, size: 17 });
 button(G, ctx, W / 2 + 10, y + h - 66, 320, 48, 'CAMPAIGN ATLAS', 'atlas', { size: 17 });
} else {
 button(G, ctx, W / 2 - 330, y + h - 66, 320, 48, win ? 'CAMPAIGN ATLAS' : 'TRY AGAIN', win ? 'atlas' : 'retry', { color: GOLD, size: 17 });
 button(G, ctx, W / 2 + 10, y + h - 66, 320, 48, 'TITLE', 'menu', { size: 17 });
}
}
function backdrop(ctx, time) {
const grad = ctx.createLinearGradient(0, 0, 0, H);
grad.addColorStop(0, '#241a10'); grad.addColorStop(0.6, '#1a130c'); grad.addColorStop(1, '#120d08');
ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'rgba(232,179,75,0.07)'; ctx.lineWidth = 1;
for (let x = 0; x < W; x += 74) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
for (let y = 0; y < H; y += 74) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
for (let i = 0; i < 26; i++) {
 const px = (i * 173 + Math.sin(time / 900 + i) * 22) % W; const py = (i * 97 + time / 60 * (1 + (i % 3) * 0.4)) % H;
 ctx.fillStyle = 'rgba(242,118,46,' + (0.25 + (i % 4) * 0.12) + ')'; ctx.beginPath(); ctx.arc(px, H - py, 2 + (i % 3), 0, 7); ctx.fill();
}
}
function drawTitle(G, ctx, time) {
backdrop(ctx, time); const p = G.profile; text(ctx, 'EMBERLEDGER', W / 2, 104, 84, GOLD, 'center', 800);
text(ctx, 'Spend Momentum. Redraw the battlefield.', W / 2, 158, 27, INK, 'center', 600);
text(ctx, 'Raise walls, flood roads, ignite forests — every reshape priced, every attack previewed.',
 W / 2, 194, 17, DIM, 'center'); const cast = ['vanguard', 'archer', 'stormcaller', 'hydromancer', 'skirmisher', 'banneret'];
cast.forEach((id, i) => {
 drawCharacter(ctx, typeById(id), W / 2 - 275 + i * 110, 306, 1.06, {
 side:'player', time, facing: 1, badge: true,
 bob:G.reducedMotion ? 0 : Math.sin(time / 460 + i * 1.3) * 2 });
}); RESHAPES.forEach((r, i) => {
 const x = W / 2 - 390 + i * 268, y = 330; panel(ctx, x, y, 252, 104, PANEL2); text(ctx, r.name, x + 126, y + 27, 25, GOLD, 'center', 800);
 text(ctx, '-' + r.cost + ' MOMENTUM', x + 126, y + 53, 15.5, EMBER, 'center', 800); wrap(ctx, r.desc, x + 18, y + 78, 216, 12.5, DIM, 15);
}); const cleared = p.cleared.length;
button(G, ctx, W / 2 - 210, 452, 420, 54, cleared ? 'CONTINUE — BATTLE ' + Math.min(12, cleared + 1) + '/12 ▸' : 'BEGIN THE CAMPAIGN ▸',
 'atlas', { color: GOLD, size: 19 }); button(G, ctx, W / 2 - 420, 520, 270, 48, 'DAILY LEDGER', 'daily', { sub: G.dailyLabel, size: 16 });
button(G, ctx, W / 2 - 135, 520, 270, 48, 'ENDLESS MARGIN', 'endless',
 { sub: p.endlessBest ? 'best wave ' + p.endlessBest : 'waves without end', size: 16 });
button(G, ctx, W / 2 + 150, 520, 270, 48, 'COLLECTION ' + collectionCount(p) + '/84', 'collection',
 { sub: collectionPct(p) + '% complete', size: 16 }); button(G, ctx, W / 2 - 135, 580, 270, 42, 'HOW TO PLAY', 'help', { size: 16 });
text(ctx, 'Campaign ' + cleared + '/12 · Stars ' + Object.values(p.stars).reduce((a, b) => a + b, 0) + '/36 · ' +
 'Codex ' + p.codex.length + '/24 · Relics ' + p.relics.length + '/24 · Medals ' + p.medals.length + '/36',
 W / 2, 650, 16, DIM, 'center');
}
function drawAtlas(G, ctx, time) {
backdrop(ctx, time); topBar(G, ctx, 'Campaign Atlas — 12 battles, 5 objectives'); const p = G.profile; const nodes = BATTLES.map((b, i) => {
 const col = i % 6, row = Math.floor(i / 6); const x = 120 + (row === 0 ? col : 5 - col) * 128; const y = 150 + row * 150; return { x, y, b, i };
}); ctx.strokeStyle = 'rgba(232,179,75,0.4)'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.beginPath();
nodes.forEach((n, i) => i ? ctx.lineTo(n.x, n.y) : ctx.moveTo(n.x, n.y)); ctx.stroke(); ctx.setLineDash([]);
const nextIdx = BATTLES.findIndex((_, i) => !p.cleared.includes(i)); for (const n of nodes) {
 const done = p.cleared.includes(n.i); const locked = n.i > 0 && !p.cleared.includes(n.i - 1) && !done;
 const isNext = n.i === nextIdx; ctx.fillStyle = done ? '#4a3a14' : isNext ? '#7a4a1a' : '#241c10';
 ctx.beginPath(); ctx.arc(n.x, n.y, 40, 0, 7); ctx.fill();
 ctx.strokeStyle = locked ? '#4a3a26' : GOLD; ctx.lineWidth = isNext ? 4 : 2.5; ctx.stroke();
 text(ctx, (n.i + 1) + '', n.x, n.y - 10, 26, locked ? DIM : INK, 'center', 800);
 text(ctx, n.b.objective.toUpperCase(), n.x, n.y + 14, 11, locked ? DIM : GOLD, 'center', 800); const stars = p.stars[n.i] || 0;
 text(ctx, '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), n.x, n.y + 56, 16, GOLD, 'center');
 if (!locked) G.buttons.push({ x: n.x - 44, y: n.y - 44, w: 88, h: 88, action: 'battle:' + n.i });
}
const focus = G.atlasFocus !== null && G.atlasFocus !== undefined ? G.atlasFocus : Math.max(0, nextIdx);
const fb = BATTLES[focus]; panel(ctx, 872, 96, 384, 330);
text(ctx, 'BATTLE ' + (focus + 1) + '/12', 896, 126, 14, DIM, 'left', 800); text(ctx, fb.name, 896, 154, 24, INK, 'left', 800);
text(ctx, 'Objective: ' + fb.objective.toUpperCase() + ' · Par ' + fb.par + ' turns · ' + fb.foes.length + ' foes',
 896, 184, 15, GOLD); wrap(ctx, fb.brief, 896, 214, 336, 15, DIM, 20);
const foeIds = [...new Set(fb.foes.map(([id]) => id))]; foeIds.slice(0, 7).forEach((id, i) => {
 drawCharacter(ctx, typeById(id), 922 + i * 49, 324, 0.66, {
 side:'enemy', time, facing: -1, badge: false,
 bob:G.reducedMotion ? 0 : Math.sin(time / 460 + i) * 1.4 });
}); const foeNames = foeIds.map((id) => typeById(id).name).join(' · '); wrap(ctx, 'Foes: ' + foeNames, 896, 344, 336, 13.5, DIM, 17);
if (fb.unlock >= 0) text(ctx, 'Victory unlocks: ' + CLASSES[fb.unlock].name, 896, 378, 14.5, '#7ec850', 'left', 700);
const locked = focus > 0 && !p.cleared.includes(focus - 1) && !p.cleared.includes(focus);
button(G, ctx, 896, 388, 336, 36, locked ? 'LOCKED — CLEAR BATTLE ' + focus : 'FIGHT ▸',
 'battle:' + focus, { color: GOLD, size: 18, disabled: locked }); panel(ctx, 24, 452, 1232, 196);
text(ctx, 'YOUR SQUAD — click to field up to 6 (' + p.squad.length + ' chosen) · ' +
 p.unlockedClasses + '/12 classes unlocked', 48, 480, 16, INK, 'left', 700); CLASSES.forEach((c, i) => {
 const x = 48 + (i % 6) * 200, y = 500 + Math.floor(i / 6) * 68; const unlocked = i < p.unlockedClasses;
 const inSquad = p.squad.includes(c.id); ctx.fillStyle = inSquad ? '#4a3a14' : '#1c1712'; rr(ctx, x, y, 188, 58, 9); ctx.fill();
 ctx.strokeStyle = inSquad ? GOLD : LINE; ctx.lineWidth = inSquad ? 2.5 : 1.5; ctx.stroke(); if (unlocked) {
 ctx.save(); rr(ctx, x, y, 188, 58, 9); ctx.clip();
 drawCharacter(ctx, c, x + 26, y + 54, 0.68, { side: 'player', time, badge: false }); ctx.restore();
 text(ctx, c.name, x + 56, y + 20, 16, INK, 'left', 700);
 text(ctx, 'HP ' + c.hp + ' ATK ' + c.atk + ' RNG ' + c.rMin + '-' + c.rMax, x + 56, y + 40, 12.5, DIM);
 G.buttons.push({ x, y, w: 188, h: 58, action: 'squad:' + c.id });
 } else {
 text(ctx, '???', x + 94, y + 20, 16, DIM, 'center', 700); text(ctx, 'win battle ' + (i - 3), x + 94, y + 40, 12.5, DIM, 'center');
 }
}); button(G, ctx, 872, 436, 180, 40, 'DAILY', 'daily', { size: 15 }); button(G, ctx, 1064, 436, 192, 40, 'ENDLESS', 'endless', { size: 15 });
}
function drawCollection(G, ctx, time) {
backdrop(ctx, time); const p = G.profile; topBar(G, ctx, 'Collection — ' + collectionCount(p) + '/84 (' + collectionPct(p) + '%)');
const tabs = [['codex', 'CODEX ' + p.codex.length + '/24'], ['relics', 'RELICS ' + p.relics.length + '/24'],
 ['medals', 'MEDALS ' + p.medals.length + '/36']]; tabs.forEach(([id, label], i) => {
 button(G, ctx, 24 + i * 250, 62, 238, 44, label, 'tab:' + id,
 { active: G.collectionTab === id, size: 16, color: GOLD });
}); text(ctx, '24 codex + 24 relics + 36 medals = 84', W - 24, 84, 15, DIM, 'right'); if (G.collectionTab === 'codex') {
 [...CLASSES, ...FOES].forEach((t, i) => {
 const x = 24 + (i % 4) * 312, y = 120 + Math.floor(i / 4) * 85; const owned = p.codex.includes(t.id);
 panel(ctx, x, y, 300, 78, owned ? PANEL2 : '#171209'); if (owned) {
  ctx.save(); rr(ctx, x, y, 300, 78, 10); ctx.clip(); drawCharacter(ctx, t, x + 31, y + 74, 0.88, {
  side:i < 12 ? 'player' : 'enemy', time, badge: true,
  bob:G.reducedMotion ? 0 : Math.sin(time / 460 + i * 1.1) * 1.4 }); ctx.restore(); text(ctx, t.name, x + 70, y + 22, 17, INK, 'left', 800);
  text(ctx, 'HP ' + t.hp + ' ATK ' + t.atk + ' DEF ' + t.def + ' MOVE ' + t.move + ' RNG ' + t.rMin + '-' + t.rMax,
  x + 70, y + 43, 12.5, DIM); wrap(ctx, t.codex, x + 70, y + 61, 218, 11, DIM, 13);
 } else {
  text(ctx, '???', x + 150, y + 30, 20, DIM, 'center', 800); text(ctx, i < 12 ? 'field this class in battle' : 'defeat this foe in battle',
  x + 150, y + 56, 13, DIM, 'center');
 }
 });
} else if (G.collectionTab === 'relics') {
 RELICS.forEach((r, i) => {
 const x = 24 + (i % 4) * 312, y = 120 + Math.floor(i / 4) * 85; const owned = p.relics.includes(r.id);
 panel(ctx, x, y, 300, 78, owned ? '#2e2410' : '#171209'); text(ctx, owned ? '◆' : '◇', x + 30, y + 32, 26, owned ? GOLD : DIM, 'center', 800);
 text(ctx, owned ? r.name : 'Undrafted relic', x + 56, y + 26, 16.5, owned ? INK : DIM, 'left', 800);
 wrap(ctx, owned ? r.desc : 'Draft 1 of 3 after a victory to claim it.', x + 56, y + 50, 232, 13, DIM, 16);
 });
} else {
 MEDALS.forEach((m, i) => {
 const x = 24 + (i % 4) * 312, y = 120 + Math.floor(i / 4) * 57; const owned = p.medals.includes(m.id);
 const progress = Math.min(m.goal, p.stats[m.stat] || 0); panel(ctx, x, y, 300, 50, owned ? '#2e2410' : '#171209');
 text(ctx, owned ? '★' : '☆', x + 28, y + 26, 24, owned ? GOLD : DIM, 'center', 800);
 text(ctx, m.name, x + 52, y + 19, 15.5, owned ? INK : DIM, 'left', 700); text(ctx, progress + '/' + m.goal, x + 52, y + 39, 13, owned ? GOLD : DIM);
 ctx.fillStyle = '#3a2f1e'; ctx.fillRect(x + 150, y + 34, 130, 7); ctx.fillStyle = GOLD; ctx.fillRect(x + 150, y + 34, 130 * progress / m.goal, 7);
 });
}
button(G, ctx, W / 2 - 140, H - 84, 280, 46, 'BACK', 'back', { size: 16 });
}
function drawDraft(G, ctx, time) {
backdrop(ctx, time); topBar(G, ctx, 'Relic draft — choose 1 of 3');
text(ctx, 'The ledger offers three seals. Choose one; it shapes every battle after.',
 W / 2, 130, 19, INK, 'center'); (G.draft || []).forEach((r, i) => {
 const x = W / 2 - 510 + i * 350, y = 190; panel(ctx, x, y, 320, 320, '#2a2110');
 text(ctx, '◆', x + 160, y + 70, 64, GOLD, 'center', 800); text(ctx, r.name, x + 160, y + 140, 27, INK, 'center', 800);
 wrap(ctx, r.desc, x + 36, y + 186, 248, 17, DIM, 23); button(G, ctx, x + 40, y + 252, 240, 48, 'CLAIM', 'draft:' + r.id, { color: GOLD, size: 18 });
}); text(ctx, 'Relics owned: ' + G.profile.relics.length + '/24 · Collection ' +
 collectionCount(G.profile) + '/84', W / 2, 580, 16, DIM, 'center');
}
function drawHelp(G, ctx, time) {
backdrop(ctx, time); topBar(G, ctx, 'How to play'); panel(ctx, 190, 78, 900, 560); const lines = [
 ['THE CORE VERB', 'Spend shared Momentum to redraw the battlefield: RAISE a wall (-3), FLOOD a tile (-3), IGNITE a tile (-2). Hover a tile to see its price chip and terrain ghost. Max 2 per turn.'],
 ['MOMENTUM', 'Start with 4 (6 in the first three battles). Earn +2 per kill, +1 per ally ending the turn on a ley tile (max +2), +3 from the Banneret Rally. Cap 10.'],
 ['UNITS', 'Each unit has 2 AP: move + attack, move + ability, or move twice. Attacking ends the turn (Skirmisher excepted). Blue = movement, red diamond = weapon range; hover a foe for hit %, damage, counter and KILL marker.'],
 ['TERRAIN', 'Forest: -20% to be hit. High ground: +10% hit, +1 damage. Water: +40% to be hit, slows, douses fire, conducts lightning. Fire: 3/turn. Walls block movement and sight.'],
 ['OBJECTIVES', 'Rout, seize the gate, defend the shrine (a foe must hold it through two of your turns), escort the Auditor, survive. Beat par with no losses for 3 stars.'],
 ['COLLECTION', '84 = 24 codex + 24 relics (draft 1 of 3 after victories) + 36 medals. Daily and Endless feed the same collection.'],
 ['KEYS', 'Arrows/WASD cursor · Enter confirm · Tab next unit · 1/2/3 reshape · M move · F attack · Q ability · E end turn · Esc cancel · H help.'],
]; let y = 122; for (const [head, body] of lines) {
 text(ctx, head, 240, y, 16, GOLD, 'left', 800); y = wrap(ctx, body, 240, y + 26, 800, 15.5, INK, 21) + 14;
}
button(G, ctx, W / 2 - 140, H - 84, 280, 46, 'BACK', 'back', { size: 16 });
}
export function render(G, ctx, time) {
G.buttons = []; ctx.fillStyle = '#120d08'; ctx.fillRect(0, 0, W, H); if (G.screen === 'title') drawTitle(G, ctx, time);
else if (G.screen === 'atlas') drawAtlas(G, ctx, time);
else if (G.screen === 'collection') drawCollection(G, ctx, time);
else if (G.screen === 'draft') drawDraft(G, ctx, time);
else if (G.screen === 'help') drawHelp(G, ctx, time);
else drawBattle(G, ctx, time); specStrip(G, ctx);
}


