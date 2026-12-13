// EMBERLEDGER renderer — canvas only, reads game state G and registers
// click buttons. Layout: board left, info rail right, action bar below,
// spec strip on every screen. Sections: primitives, chrome, terrain,
// characters, board overlays, rail, screens. Helpers draw on module context C.
import { GRID_W, GRID_H, TERRAIN, RESHAPES, CLASSES, FOES, BATTLES, RELICS, MEDALS,
SPEC_LINE, typeById } from './data.js'; import { terrainAt, unitAt, moveRange, canAttack, attackPreview, abilityTargets, abilityCost,
reshapeCost, canReshape, hasLos, dist, aliveUnits, objectiveTiles } from './sim.js';
import { forecastIntents } from './ai.js'; import { collectionCount, collectionPct } from './save.js'; export const W = 1280, H = 720;
export const BOARD = { x: 24, y: 52, tile: 74 }; BOARD.w = BOARD.tile * GRID_W; BOARD.h = BOARD.tile * GRID_H;
const RAIL_X = BOARD.x + BOARD.w + 16; const RAIL_W = W - RAIL_X - 16; const TILE = BOARD.tile, RX = RAIL_X + 16; // rail text x
const INK = '#f5ecd7', DIM = '#b8a888', GOLD = '#e8b34b', EMBER = '#f2762e', RED = '#e63b2e',
BLUE = '#3e9be6', PANEL = '#1c1712', PANEL2 = '#2a2118', LINE = '#4a3a26'; const OUTLINE = 'rgba(12,8,4,0.85)'; let C; const { sin, cos, min, max, floor, abs, atan2, sign, PI } = Math;
const begin = () => C.beginPath(); // C = active canvas context, set by render()
// Shared draw primitives — every shape in this file is built from these:
// paint/pen set fill/stroke style, rect/disc/ell fill, ring/seg stroke, poly paths.
function paint(c) { C.fillStyle = c; }
function pen(c, w) { C.strokeStyle = c; if (w) C.lineWidth = w; }
function rect(x, y, w, h, c) { C.fillStyle = c; C.fillRect(x, y, w, h); }
function disc(x, y, r) { begin(); C.arc(x, y, r, 0, 7); C.fill(); }
function ring(x, y, r) { begin(); C.arc(x, y, r, 0, 7); C.stroke(); }
function ell(x, y, rx, ry, rot = 0) { begin(); C.ellipse(x, y, rx, ry, rot, 0, 7); C.fill(); }
function seg(x1, y1, x2, y2) { begin(); C.moveTo(x1, y1); C.lineTo(x2, y2); C.stroke(); }
function poly(pts) { begin(); pts.forEach(([x, y], i) => i ? C.lineTo(x, y) : C.moveTo(x, y)); C.closePath(); }
function vgrad(x, y0, y1, c0, c1) { const g = C.createLinearGradient(x, y0, x, y1);
 g.addColorStop(0, c0); g.addColorStop(1, c1); return g; } // vertical two-stop gradient
function ctext(str, x, y, size, color, weight = 800) { text(str, x, y, size, color, 'center', weight); }
 function rr(x, y, w, h, r) {
begin(); C.moveTo(x + r, y); C.arcTo(x + w, y, x + w, y + h, r);
C.arcTo(x + w, y + h, x, y + h, r); C.arcTo(x, y + h, x, y, r); C.arcTo(x, y, x + w, y, r); C.closePath();
}
function panel(x, y, w, h, fill = PANEL) {
paint(fill); rr(x, y, w, h, 10); C.fill(); pen(LINE, 1.5); C.stroke();
}
function text(str, x, y, size = 15, color = INK, align = 'left', weight = 600) {
paint(color); C.font = weight + ' ' + size + 'px Georgia, "Times New Roman", serif';
C.textAlign = align; C.textBaseline = 'middle'; C.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size = 14, color = DIM, lh = 19) {
C.font = '600 ' + size + 'px Georgia, serif'; const words = str.split(' '); let line = '', cy = y; for (const word of words) {
 if (C.measureText(line + word).width > maxW && line) {
 text(line.trim(), x, cy, size, color); cy += lh; line = '';
 }
 line += word + ' ';
}
if (line.trim()) text(line.trim(), x, cy, size, color); return cy + lh;
}
function button(G, x, y, w, h, label, action, opts = {}) {
const hover = G.hover && G.hover.x >= x && G.hover.x <= x + w && G.hover.y >= y && G.hover.y <= y + h;
paint(opts.disabled ? '#241d15' : opts.active ? '#7a4a1a' : hover ? '#3d2f1e' : PANEL2); rr(x, y, w, h, 8); C.fill();
pen(opts.active ? GOLD : LINE, opts.active ? 2.5 : 1.5); C.stroke();
ctext(label, x + w / 2, y + h / 2 - (opts.sub ? 8 : 0), opts.size || 15,
 opts.disabled ? '#6b5d45' : opts.color || INK, 700);
if (opts.sub) ctext(opts.sub, x + w / 2, y + h / 2 + 12, 11.5, opts.disabled ? '#5a4e3a' : GOLD, 700);
if (!opts.disabled) G.buttons.push({ x, y, w, h, action });
}
// ---- chrome: spec strip, top bar ----
function specStrip(G) {
rect(0, H - 26, W, 26, '#120e09'); const p = G.profile;
ctext(SPEC_LINE + ' · COLLECTION ' + collectionCount(p) + '/84 (' + collectionPct(p) + '%)',
 W / 2, H - 13, 14, GOLD, 700);
}
function topBar(G, title) {
rect(0, 0, W, 48, '#171209'); text('EMBERLEDGER', 24, 24, 22, GOLD, 'left', 800);
text(title, 232, 25, 16, INK, 'left', 600); const p = G.profile;
text('Collection ' + collectionCount(p) + '/84 (' + collectionPct(p) + '%)', W - 330, 24, 15, DIM, 'right');
button(G, W - 316, 8, 72, 32, 'Speed ' + (G.speed || 1) + 'x', 'speed', { size: 13.5 });
button(G, W - 236, 8, 64, 32, 'Help', 'help', { size: 14 });
button(G, W - 164, 8, 72, 32, G.muted ? 'Muted' : 'Sound', 'mute', { size: 14 });
button(G, W - 84, 8, 68, 32, 'Menu', 'menu', { size: 14 });
}
function shade(hex, f) {
const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; if (f < 1) { r *= f; g *= f; b *= f; }
else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
}
const hash = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); };
const tileCenter = (x, y) => ({ x: BOARD.x + x * TILE + TILE / 2,
y:BOARD.y + y * TILE + TILE / 2 });
const TERRAIN_COLORS = {
plain:['#453a26', '#4e422c'], forest: ['#243d27', '#2b4a2e'], high: ['#5f4e36', '#6b583d'],
water:['#1b4a6e', '#22608c'], fire: ['#571f12', '#66261a'], wall: ['#4c4c55', '#585862'],
ley:['#3a2f52', '#463a63'], gate: ['#5c4a1e', '#6e5824'], shrine: ['#54402a', '#63502f'],
exit:['#1e4a3a', '#25604a'],
}; function pine(cx, cy, s, dark, light) {
rect(cx - 2, cy + s * 0.55, 4, s * 0.45, '#3a2a18'); for (let i = 0; i < 3; i++) {
 const w = s * (1 - i * 0.26), y = cy + s * (0.62 - i * 0.42); paint(i % 2 ? light : dark);
 poly([[cx, y - s * 0.62], [cx - w / 2, y], [cx + w / 2, y]]); C.fill(); pen(OUTLINE, 1); C.stroke();
}
paint('rgba(190,255,170,0.5)'); disc(cx - s * 0.12, cy - s * 0.72, 2.2);
}
// ---- terrain tiles (seeded detail, animated water/fire/ley) ----
function drawTerrain(t, gx, gy, time) {
const s = TILE; const x = BOARD.x + gx * s, y = BOARD.y + gy * s; const cx = x + s / 2, cy = y + s / 2;
const [a, b] = TERRAIN_COLORS[t]; const even = (gx + gy) % 2 === 0; const grad = vgrad(x, y, y + s, even ? b : a, even ? a : b);
rect(x, y, s, s, grad); for (let i = 0; i < 7; i++) {
 const px = x + 6 + hash(gx * 7 + i, gy * 13) * (s - 12); const py = y + 6 + hash(gx * 3, gy * 11 + i) * (s - 12);
 paint(i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,240,200,0.07)');
 disc(px, py, 1.6 + hash(i, gx + gy) * 2.2);
}
pen('rgba(0,0,0,0.4)', 1); C.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1); pen('rgba(255,240,200,0.06)');
seg(x + 1, y + 1.5, x + s - 1, y + 1.5);
if (t === 'plain' || t === 'ley' || t === 'gate' || t === 'shrine' || t === 'exit') {
 pen(t === 'plain' ? 'rgba(140,170,90,0.55)' : 'rgba(200,190,150,0.35)', 1.6); for (let i = 0; i < 3; i++) {
 const px = x + 12 + hash(gx + i * 5, gy) * (s - 24); const py = y + s - 10 - hash(gx, gy + i * 7) * 16; for (let k = -1; k <= 1; k++) {
  begin(); C.moveTo(px, py); C.quadraticCurveTo(px + k * 3, py - 6, px + k * 5, py - 10); C.stroke();
 }
 }
 if (hash(gx * 3, gy * 7) > 0.62) {
 paint('rgba(150,140,120,0.5)');
 ell(x + 16 + hash(gx, gy) * 40, y + 18 + hash(gy, gx) * 36, 5, 3.4, 0.4);
 }
}
if (t === 'forest') {
 pine(cx - 18, cy + 12, 26, '#17301c', '#1f4226'); pine(cx + 17, cy + 14, 22, '#1a3620', '#24502c');
 pine(cx + 1, cy + 2, 32, '#14301b', '#2a5a33'); const glow = 0.35 + 0.3 * sin(time / 500 + gx * 2 + gy);
 paint('rgba(190,255,150,' + glow + ')'); disc(cx + sin(time / 700 + gy) * 14, cy - 16, 2.4);
} else if (t === 'high') {
 paint('#4a3a26'); begin(); C.moveTo(x + 7, y + s - 6); C.lineTo(x + 7, y + 26); C.lineTo(x + 18, y + 12);
 C.lineTo(x + s - 18, y + 12); C.lineTo(x + s - 7, y + 26); C.lineTo(x + s - 7, y + s - 6);
 C.closePath(); C.fill(); paint(vgrad(x, y + 8, y + 34, '#8a7350', '#6e5a3e')); begin();
 C.moveTo(x + 18, y + 12); C.lineTo(x + s - 18, y + 12); C.lineTo(x + s - 7, y + 26); C.lineTo(x + 7, y + 26); C.closePath(); C.fill();
 pen(OUTLINE, 1.2); C.stroke(); pen('rgba(0,0,0,0.35)'); for (const fy of [38, 50, 61]) {
 seg(x + 10, y + fy, x + s - 10, y + fy + (hash(gx, fy) * 4 - 2));
 }
 paint('#e8dcc0'); begin(); C.moveTo(cx - 8, y + 20); C.lineTo(cx, y + 10); C.lineTo(cx + 8, y + 20);
 C.lineTo(cx, y + 24); C.closePath(); C.fill(); ctext('+HIT', cx, y + s - 11, 10, 'rgba(245,236,215,0.75)', 800);
} else if (t === 'water') {
 rect(x + 1, y + 1, s - 2, s - 2, vgrad(x, y, y + s, '#256a99', '#173f5e')); C.lineWidth = 2.4; C.lineCap = 'round'; for (let i = 0; i < 3; i++) {
 pen(i === 1 ? 'rgba(170,225,255,0.85)' : 'rgba(124,196,238,0.55)'); begin(); for (let px = -28; px <= 28; px += 4) {
  const py = cy - 18 + i * 18 + sin(px / 9 + time / 380 + i * 2.1 + gx) * 3.2; px === -28 ? C.moveTo(cx + px, py) : C.lineTo(cx + px, py);
 }
 C.stroke();
 }
 const spark = hash(gx, gy + floor(time / 900)); if (spark > 0.45) {
 paint('rgba(255,255,255,0.75)'); const sx = x + 14 + spark * 44, sy = y + 14 + hash(gy, gx) * 44;
 disc(sx, sy, 1.8);
 }
 pen('rgba(220,245,255,0.5)', 2); seg(x + 3, y + 4, x + s - 3, y + 4);
} else if (t === 'fire') {
 pen('rgba(242,118,46,0.8)', 1.8); for (let i = 0; i < 3; i++) {
 const px = x + 12 + hash(gx + i, gy) * 48, py = y + 16 + hash(gx, gy + i) * 44;
 begin(); C.moveTo(px - 8, py); C.lineTo(px, py + 4); C.lineTo(px + 9, py - 2); C.stroke();
 }
 for (const [ox, sc] of [[-16, 0.85], [14, 1.05], [0, 0.7]]) {
 const flick = 1 + sin(time / 120 + ox * 2 + gx) * 0.16; paint('#c33d14'); begin(); C.moveTo(cx + ox - 12 * sc, cy + 22);
 C.quadraticCurveTo(cx + ox - 14 * sc, cy - 2, cx + ox + sin(time / 90 + ox) * 3, cy - 26 * sc * flick);
 C.quadraticCurveTo(cx + ox + 14 * sc, cy - 2, cx + ox + 12 * sc, cy + 22); C.closePath(); C.fill();
 paint('#f2762e'); ell(cx + ox, cy + 12, 7 * sc, 13 * sc * flick, 0);
 paint('#f2d13d'); ell(cx + ox, cy + 16, 3.6 * sc, 7 * sc * flick, 0);
 }
 for (let i = 0; i < 3; i++) {
 const rise = ((time / 14 + i * 37 + gx * 21) % 46); paint('rgba(255,180,80,' + (0.85 - rise / 60) + ')'); disc(cx - 14 + i * 14 + sin(time / 200 + i) * 4, cy + 16 - rise, 2);
 }
} else if (t === 'wall') {
 paint('#3a3a42'); begin(); C.moveTo(x + s - 6, y + 14); C.lineTo(x + s - 6, y + s - 4);
 C.lineTo(x + s - 16, y + s - 12); C.lineTo(x + s - 16, y + 22); C.closePath(); C.fill();
 rect(x + 6, y + 22, s - 22, s - 34, '#5d5d68'); paint(vgrad(x, y + 6, y + 22, '#8b8b96', '#6d6d78')); begin();
 C.moveTo(x + 6, y + 22); C.lineTo(x + 16, y + 8); C.lineTo(x + s - 6, y + 8);
 C.lineTo(x + s - 16, y + 22); C.closePath(); C.fill(); pen(OUTLINE, 1.4);
 C.strokeRect(x + 6, y + 22, s - 22, s - 34); pen('rgba(20,20,26,0.65)', 1.6); for (const fy of [36, 50]) {
 seg(x + 6, y + fy, x + s - 16, y + fy);
 }
 for (const [vx, vy] of [[22, 22], [40, 36], [22, 50], [40, 22]]) {
 seg(x + vx, y + vy, x + vx, y + vy + 14);
 }
 paint('rgba(110,160,90,0.5)'); ell(x + 16, y + s - 14, 7, 3.4, 0);
} else if (t === 'ley') {
 const pulse = 0.55 + 0.3 * sin(time / 420 + gx); C.save(); C.shadowColor = '#b78ef0'; C.shadowBlur = 14 * pulse;
 pen('rgba(183,142,240,' + (0.65 + pulse * 0.35) + ')', 2.6); C.setLineDash([9, 6]); C.lineDashOffset = -time / 60;
 ring(cx, cy, 21); C.setLineDash([]);
 pen('rgba(217,194,255,0.9)'); ring(cx, cy, 12);
 paint('#e9dcff'); disc(cx, cy, 4.4); C.restore(); for (let i = 0; i < 3; i++) {
 const ang = time / 700 + i * 2.1; paint('rgba(217,194,255,0.9)');
 disc(cx + cos(ang) * 21, cy + sin(ang) * 21, 2.2);
 }
 paint('rgba(18,12,30,0.85)'); rr(cx + 12, cy - 32, 26, 17, 6); C.fill();
 ctext('+1', cx + 25, cy - 23, 12, '#d9c2ff', 800);
} else if (t === 'gate' || t === 'shrine' || t === 'exit') {
 const col = t === 'exit' ? '#5ad0a0' : GOLD; paint(vgrad(x, y + 8, y + s - 8, t === 'exit' ? 'rgba(90,208,160,0.5)' : 'rgba(232,179,75,0.5)', 'rgba(20,14,6,0.15)')); begin();
 C.moveTo(cx - 17, cy + 24); C.lineTo(cx - 17, cy - 8); C.arc(cx, cy - 8, 17, PI, 0);
 C.lineTo(cx + 17, cy + 24); C.closePath(); C.fill(); rect(cx - 24, cy - 10, 9, 34, '#6b5a40'); C.fillRect(cx + 15, cy - 10, 9, 34); rect(cx - 26, cy - 14, 13, 7, '#7d6a4c'); C.fillRect(cx + 13, cy - 14, 13, 7); pen('#7d6a4c', 8);
 begin(); C.arc(cx, cy - 8, 20, PI, 0); C.stroke(); pen(col, 2.4);
 begin(); C.arc(cx, cy - 8, 20, PI, 0); C.stroke(); const pulse = 0.6 + 0.4 * sin(time / 360 + gx); C.save();
 C.shadowColor = col; C.shadowBlur = 12 * pulse; paint(col);
 disc(cx, cy - 28, 5.5); C.restore(); if (t === 'shrine') {
 paint(EMBER); begin(); C.moveTo(cx - 6, cy + 18);
 C.quadraticCurveTo(cx, cy - 2 - pulse * 6, cx + 6, cy + 18); C.closePath(); C.fill();
 }
 paint('rgba(18,12,6,0.85)'); rr(cx - 27, cy + 24, 54, 16, 6); C.fill();
 ctext(t.toUpperCase(), cx, cy + 32, 11, col, 800);
}
}
function drawGlyph(shape, cx, cy, s, color) {
 C.strokeStyle=color; C.fillStyle=color; C.lineWidth=max(1.6,s/9); C.lineCap='round'; C.lineJoin='round'; const u=s/20;
 const L=(pts)=>{begin();pts.forEach(([a,b],i)=>i?C.lineTo(cx+a*u,cy+b*u):C.moveTo(cx+a*u,cy+b*u));C.stroke();};
 const P=(pts)=>{begin();pts.forEach(([a,b],i)=>i?C.lineTo(cx+a*u,cy+b*u):C.moveTo(cx+a*u,cy+b*u));C.closePath();C.fill();};
 const shapes={shield:[[-8,-9],[8,-9],[8,2],[0,11],[-8,2]],flame:[[0,-12],[7,-1],[5,9],[0,12],[-5,9],[-7,-1]],
  drop:[[0,-12],[7,2],[4,10],[0,12],[-4,10],[-7,2]],bolt:[[3,-12],[-6,2],[-1,2],[-3,12],[7,-3],[1,-3]],
  tower:[[-7,11],[-7,-6],[-3,-6],[-3,-11],[3,-11],[3,-6],[7,-6],[7,11]],
  cross:[[-3,-11],[3,-11],[3,-3],[9,-3],[9,3],[3,3],[3,11],[-3,11],[-3,3],[-9,3],[-9,-3],[-3,-3]],
  gem:[[0,-11],[9,-2],[0,12],[-9,-2]],crown:[[-10,8],[-10,-6],[-4,1],[0,-11],[4,1],[10,-6],[10,8]],
  ghost:[[-8,11],[-8,-3],[0,-12],[8,-3],[8,11],[4,6],[0,11],[-4,6]]}; if(shapes[shape]){P(shapes[shape]);
  if(shape==='ghost'){C.fillStyle='#171209'; disc(cx-3.5*u,cy-3*u,1.8*u);
   disc(cx+3.5*u,cy-3*u,1.8*u);}
  return;}
 switch(shape){
  case 'spear': L([[0,11],[0,-6]]); P([[-4,-6],[4,-6],[0,-13]]); break;
  case 'bow': begin();C.arc(cx+3*u,cy,10*u,-1.2,1.2);C.stroke(); L([[7,-9],[7,9]]); L([[-9,0],[9,0]]); break;
  case 'dagger': L([[-7,9],[5,-5]]); P([[2,-9],[9,-11],[7,-3]]); L([[-9,5],[-4,10]]); break;
  case 'rapier': L([[-8,10],[7,-8]]); P([[4,-11],[10,-10],[8,-4]]); ring(cx-5*u,cy+6*u,4*u); break;
  case 'banner': L([[-7,12],[-7,-12]]); P([[-7,-12],[10,-8],[-7,-3]]); break;
  case 'axe': L([[-6,11],[4,-7]]); P([[0,-12],[11,-8],[8,2],[1,-2]]); break;
  case 'maul': L([[-7,11],[3,-3]]); P([[-2,-11],[10,-7],[6,3],[-5,-1]]); break;
  case 'sling': begin();C.arc(cx,cy+2*u,9*u,0.3,2.8);C.stroke(); disc(cx+8*u,cy-8*u,4*u); break;
  case 'fang': P([[-8,-9],[-3,-9],[-5,6]]); P([[3,-9],[8,-9],[5,6]]); L([[-9,-9],[9,-9]]); break;
  case 'pick': begin();C.arc(cx,cy-2*u,11*u,PI*1.05,PI*1.95);C.stroke(); L([[0,-4],[0,12]]); break;
  default: disc(cx,cy,8*u);
 }
}
// ---- procedural characters: art table, weapons, heads, bodies ----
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
}; function pp(pts, fill, stroke = true) {
begin(); pts.forEach(([px, py], i) => i ? C.lineTo(px, py) : C.moveTo(px, py)); C.closePath();
paint(fill); C.fill(); if (stroke) { pen(OUTLINE, 1.6); C.stroke(); }
}
function dc(x, y, r, fill, stroke = true) {
begin(); C.arc(x, y, r, 0, 7); paint(fill); C.fill();
if (stroke) { pen(OUTLINE, 1.6); C.stroke(); }
}
function lm(x0, y0, x1, y1, w, color) {
pen(color, w); C.lineCap = 'round';
seg(x0, y0, x1, y1); pen(OUTLINE, 1);
}
function drawWeapon(weapon, t, atk, time) {
const sh=(f)=>shade(t.color,f); const steel = '#cfd6dd', steelD = '#8f979f', wood = '#6e4a26';
const sway = sin(time / 600) * 1.5; const thrust = atk * 9; C.save(); C.translate(thrust, -atk * 2); switch (weapon) {
 case 'shieldSword': case 'maceShield': {
 const big = weapon === 'maceShield'; pp([[10, -44], [24, -44], [24, -22], [17, -12], [10, -22]],
  shade(t.color, big ? 0.75 : 1.05)); pp([[13, -41], [21, -41], [21, -24], [17, -17], [13, -24]], sh(0.55), false);
 dc(17, -32, 3.4, GOLD); if (big) { // mace raised behind
  lm(-12, -40, -20, -54, 4, wood); dc(-21, -57, 6.5, steelD); for (let i = 0; i < 6; i++) {
  const a = i * PI / 3; lm(-21 + cos(a) * 5, -57 + sin(a) * 5,
   -21 + cos(a) * 9, -57 + sin(a) * 9, 2.4, steelD);
  }
 } else { // sword up behind shield
  lm(-10, -38, -16, -50, 4.4, wood); pp([[-19, -50], [-13, -50], [-12, -66], [-16, -70], [-19, -64]], steel);
 }
 break;
 }
 case 'spear': {
 lm(13, -18, 15, -68, 3.6, wood); pp([[10, -66], [20, -66], [15, -78]], steel);
 pp([[15, -64], [27, -60 + sway], [15, -55]], t.color); // pennant
 break;
 }
 case 'bow': {
 pen(wood, 3.6); C.lineCap = 'round'; begin(); C.arc(16, -36, 17, -1.25, 1.25); C.stroke();
 pen('rgba(245,236,215,0.8)', 1.2); const ex = 16 + cos(1.25) * 17, ey = sin(1.25) * 17;
 begin(); C.moveTo(ex, -36 - ey); C.lineTo(ex - atk * 7, -36); C.lineTo(ex, -36 + ey); C.stroke();
 lm(ex - 16, -36, ex + 6, -36, 2.2, wood); pp([[ex + 6, -38.4], [ex + 12, -36], [ex + 6, -33.6]], steel, false); break;
 }
 case 'crossbow': {
 lm(4, -36, 30, -36, 5, wood); pen(steelD, 3.4); C.lineCap = 'round';
 begin(); C.arc(26, -36, 13, -1.35, 1.35); C.stroke(); pen('rgba(245,236,215,0.8)', 1.2);
 begin(); C.moveTo(29.5, -48.7); C.lineTo(22, -36); C.lineTo(29.5, -23.3); C.stroke(); lm(14, -36, 34, -36, 2.2, steel); break;
 }
 case 'staffFlame': case 'staffDrop': case 'staffBolt': case 'staffGem':
 case 'staffWave': case 'crossStaff': {
 lm(14, -14, 16, -62, 3.8, wood); const orbY = -66 + sway * 0.6; if (weapon === 'crossStaff') {
  rect(13.4, -76, 5.2, 20, GOLD); C.fillRect(8, -70, 16, 5.2);
  pen(OUTLINE, 1.2); C.strokeRect(13.4, -76, 5.2, 20);
 } else if (weapon === 'staffGem') {
  pp([[16, orbY - 10], [24, orbY], [16, orbY + 11], [8, orbY]], t.color); pp([[16, orbY - 10], [24, orbY], [16, orbY]], sh(1.35), false);
 } else {
  C.save(); C.shadowColor = t.color; C.shadowBlur = 12; dc(16, orbY, 7, t.color); C.restore();
  dc(13.6, orbY - 2.6, 2.4, 'rgba(255,255,255,0.85)', false); if (weapon === 'staffFlame') {
  pp([[16, orbY - 17], [21, orbY - 6], [11, orbY - 6]], EMBER, false);
  } else if (weapon === 'staffBolt') {
  pp([[19, orbY - 14], [12, orbY - 2], [16.5, orbY - 2], [13, orbY + 8],
   [21, orbY - 4], [16.5, orbY - 4]], '#f2d13d', false);
  } else if (weapon === 'staffWave') {
  pen('#bfe9ff', 2.6); C.lineCap = 'round';
  begin(); C.arc(16, orbY - 8, 8, PI * 1.05, PI * 1.95); C.stroke();
  }
 }
 break;
 }
 case 'daggers': case 'daggerFlame': {
 pp([[14, -40], [27, -48], [24, -36], [15, -33]], steel); lm(10, -34, 15, -38, 4, wood); if (weapon === 'daggers') {
  pp([[-12, -36], [-24, -30], [-14, -27]], steel); lm(-8, -32, -13, -33, 4, wood);
 } else {
  C.save(); C.shadowColor = EMBER; C.shadowBlur = 10; pp([[-14, -52], [-8, -38], [-20, -38]], EMBER, false); C.restore();
 }
 break;
 }
 case 'rapier': {
 lm(12, -36, 34, -46 - atk * 4, 2.6, steel); pp([[34, -49 - atk * 4], [40, -47 - atk * 4], [34, -43 - atk * 4]], steel, false);
 pen(GOLD, 2.6); ring(11, -35, 5); break;
 }
 case 'banner': {
 lm(14, -8, 16, -80, 3.8, wood); dc(16, -82, 3.6, GOLD); const wave = sin(time / 320) * 3;
 pp([[16, -80], [44, -74 + wave], [40, -58 + wave], [16, -56]], t.color);
 pp([[16, -80], [44, -74 + wave], [42, -66 + wave], [16, -68]], sh(1.3), false); dc(27, -67 + wave * 0.6, 4.6, GOLD, false); break;
 }
 case 'axe': {
 lm(10, -30, 22, -56, 4.2, wood); pp([[18, -62], [34, -58], [32, -42], [20, -46]], steel);
 pp([[18, -62], [26, -60], [24, -47], [20, -46]], steelD, false); break;
 }
 case 'maul': {
 lm(8, -32, 24, -58, 5, wood); C.save(); C.translate(27, -62); C.rotate(0.5); rect(-13, -8, 26, 16, steelD);
 pen(OUTLINE, 1.8); C.strokeRect(-13, -8, 26, 16);
 rect(-13, -8, 26, 5, 'rgba(255,255,255,0.25)'); C.restore(); break;
 }
 case 'sling': {
 pen(wood, 2.4); C.lineCap = 'round';
 begin(); C.arc(14, -52, 11, -0.4, 2.6); C.stroke(); dc(24, -60 + sway, 4.6, '#9a8f7a'); break;
 }
 case 'pick': {
 lm(10, -30, 18, -56, 4.2, wood); pen(steelD, 4.4); C.lineCap = 'round';
 begin(); C.arc(18, -52, 14, PI * 1.02, PI * 1.98); C.stroke(); break;
 }
 case 'greatsword': {
 lm(10, -34, 16, -48, 4.6, wood); pp([[12, -48], [21, -50], [26, -78], [19, -82], [13, -66]], steel);
 rect(8, -50, 15, 4, GOLD); dc(15, -44, 3.4, RED); break;
 }
 case 'fists': {
 dc(20, -34, 9, sh(0.8)); dc(-19, -30, 8, sh(0.7)); break;
 }
 case 'claws': {
 for (const [hx, hy] of [[17, -36], [-16, -32]]) {
  for (let i = -1; i <= 1; i++)
  lm(hx, hy, hx + (hx > 0 ? 11 : -11), hy + i * 6 + 3, 2.6, '#d9c2ff');
 }
 break;
 }
 default:break;
}
C.restore();
}
function drawHead(head, t, side, time) {
const sh=(f)=>shade(t.color,f); const skin = side === 'enemy' ? '#c98a6a' : '#eec39a'; const cy = -52; if (head === 'skull') {
 dc(1, cy, 9.5, '#e8e0cc'); rect(-4, cy + 6, 11, 6, '#e8e0cc');
 dc(4.5, cy - 1, 3, '#171209', false); dc(-3.5, cy - 1, 2.6, '#171209', false);
 paint(EMBER); disc(4.5, cy - 1, 1.3);
 pen('rgba(23,18,9,0.6)', 1.2); for (let i = 0; i < 3; i++) {
 seg(0 + i * 3.4, cy + 7, 0 + i * 3.4, cy + 12);
 }
 return;
}
if (head === 'stone') {
 rect(-9, cy - 11, 19, 20, sh(0.85)); pen(OUTLINE, 1.8); C.strokeRect(-9, cy - 11, 19, 20);
 rect(-9, cy - 11, 19, 6, sh(1.15)); C.save(); C.shadowColor = GOLD; C.shadowBlur = 8; rect(2, cy - 3, 6, 3, GOLD); C.fillRect(-7, cy - 3, 5, 3); C.restore();
 rect(-3, cy + 5, 9, 2.6, 'rgba(0,0,0,0.5)'); return;
}
if (head === 'void') {
 pp([[-11, cy + 10], [-11, cy - 4], [0, cy - 15], [12, cy - 4], [12, cy + 10]],
 sh(0.7)); dc(1, cy + 1, 8, '#0d0a18', false);
 C.save(); C.shadowColor = '#b78ef0'; C.shadowBlur = 7; dc(4.6, cy, 1.9, '#d9c2ff', false);
 dc(-2.4, cy, 1.7, '#d9c2ff', false); C.restore(); return;
}
dc(1, cy, 9, skin); dc(5.4, cy - 0.6, 1.5, '#241a10', false); // eye toward facing
if (head === 'bare') {
 paint('#3a2a18'); begin(); C.arc(0, cy - 3, 9, PI * 1.02, PI * 1.98); C.fill();
 paint('rgba(90,50,30,0.8)'); begin(); C.ellipse(3, cy + 6.4, 5.4, 3.6, 0, 0, PI); C.fill(); // beard
 pen('rgba(160,60,40,0.9)', 1.6); seg(-5, cy - 6, -1, cy + 1); // scar
} else if (head === 'hood') {
 pp([[-11, cy + 11], [-12, cy - 5], [-3, cy - 15], [7, cy - 13], [12, cy - 3], [10, cy + 9], [6, cy + 2], [7, cy - 7], [0, cy - 10], [-6, cy - 6], [-6, cy + 4]],
 sh(0.72)); dc(5.4, cy - 0.6, 1.5, '#241a10', false);
} else if (head === 'mask') {
 pp([[-11, cy + 11], [-12, cy - 5], [-3, cy - 15], [7, cy - 13], [12, cy - 3], [10, cy + 9], [6, cy + 2], [7, cy - 7], [0, cy - 10], [-6, cy - 6], [-6, cy + 4]],
 sh(0.6)); paint('#e8e0cc'); ell(2.5, cy + 1, 7, 8.4, 0);
 pen(OUTLINE, 1.4); C.stroke(); dc(5.6, cy - 1.6, 1.9, '#171209', false);
 dc(-1.4, cy - 1.6, 1.7, '#171209', false); pen(RED, 1.6);
 seg(5.6, cy + 1, 5.6, cy + 5.4);
} else if (head === 'helm' || head === 'plume' || head === 'tower' || head === 'horns' || head === 'crown') {
 const metal = head === 'crown' ? '#2b2b33' : '#9aa2ab'; paint(metal);
 begin(); C.arc(0, cy - 1, 10, PI * 0.95, PI * 2.05); C.fill();
 C.fillRect(-10, cy - 3, 20, 4.4); pen(OUTLINE, 1.5);
 begin(); C.arc(0, cy - 1, 10, PI * 0.95, PI * 2.05); C.stroke();
 rect(-2.4, cy - 2, 4.4, 10, shade(metal === '#2b2b33' ? '#4a4a55' : '#c3cad1', 1)); // nose guard
 dc(5.4, cy - 0.6, 1.5, '#241a10', false); if (head === 'plume') {
 pen(t.color, 5); C.lineCap = 'round'; begin(); C.moveTo(9, cy - 9);
 C.quadraticCurveTo(0, cy - 19, -13, cy - 13 + sin(time / 400) * 2); C.stroke();
 } else if (head === 'tower') {
 paint(metal); for (const bx of [-10, -3.4, 3.4]) C.fillRect(bx, cy - 17, 5.4, 8);
 pen(OUTLINE, 1.2); for (const bx of [-10, -3.4, 3.4]) C.strokeRect(bx, cy - 17, 5.4, 8);
 } else if (head === 'horns' || head === 'crown') {
 for (const sgn of [-1, 1]) {
  pp([[sgn * 8, cy - 8], [sgn * 19, cy - 16], [sgn * 17, cy - 5], [sgn * 9, cy - 2]],
  '#e8dcc0');
 }
 if (head === 'crown') {
  paint(GOLD); pp([[-8, cy - 12], [-8, cy - 20], [-3.6, cy - 14], [0.6, cy - 22],
  [4.6, cy - 14], [9, cy - 20], [9, cy - 12]], GOLD); dc(0.6, cy - 15, 2.2, RED, false);
 }
 }
} else if (head === 'spiky') {
 pp([[-9, cy - 4], [-11, cy - 15], [-5, cy - 9], [-3, cy - 19], [1.6, cy - 10],
 [6, cy - 18], [8.4, cy - 8], [11, cy - 13], [10, cy - 3]], sh(0.8)); pen(GOLD, 2.4);
 begin(); C.arc(0.6, cy - 3.4, 9.2, PI * 1.08, PI * 1.92); C.stroke(); dc(8.6, cy - 7.6, 2, '#b78ef0', false);
} else if (head === 'circlet') {
 paint('#8a5a2b'); begin(); C.arc(-0.6, cy - 2.6, 9.4, PI * 0.92, PI * 2.02); C.fill();
 C.fillRect(-10, cy - 3, 4.6, 13); // hair fall
 pen(GOLD, 2.8); begin(); C.arc(0.6, cy - 3.6, 9.4, PI * 1.1, PI * 1.9); C.stroke();
 dc(8.8, cy - 6.6, 2.4, GOLD, false);
} else if (head === 'feather') {
 paint(sh(0.8)); ell(0.6, cy - 8.4, 13, 4.2, -0.1);
 pen(OUTLINE, 1.4); C.stroke(); begin(); C.arc(0.6, cy - 8.6, 8.6, PI, 0); C.fill();
 pen('#f5f0e1', 3.4); C.lineCap = 'round'; begin(); C.moveTo(-6, cy - 13);
 C.quadraticCurveTo(-16, cy - 22, -20, cy - 30 + sin(time / 450) * 2); C.stroke();
} else if (head === 'cap') {
 paint(sh(0.78)); begin(); C.arc(0.4, cy - 3.4, 9.6, PI * 0.96, PI * 2.04); C.fill();
 C.fillRect(4, cy - 5.6, 11, 3.6); // brim toward facing
 pen(OUTLINE, 1.3); begin(); C.arc(0.4, cy - 3.4, 9.6, PI * 0.96, PI * 2.04); C.stroke();
} else if (head === 'antlers') {
 pen('#e8dcc0', 3); C.lineCap = 'round'; for (const sgn of [-1, 1]) {
 begin(); C.moveTo(sgn * 6, cy - 8); C.quadraticCurveTo(sgn * 13, cy - 18, sgn * 12, cy - 27); C.stroke();
 seg(sgn * 10.4, cy - 17, sgn * 17, cy - 22);
 }
 paint(sh(0.8)); begin(); C.arc(-0.6, cy - 2.6, 9.4, PI * 0.92, PI * 2.02); C.fill();
 C.fillRect(-10.4, cy - 3, 5, 15); dc(5.4, cy - 0.6, 1.5, '#241a10', false);
}
}
export function drawCharacter(t, cx, baseY, scale, opts = {}) { // draws on C (set by render)
const art = UNIT_ART[t.id] || { body: 'cloak', head: 'hood', weapon: 'daggers' };
const side = opts.side || 'player'; const facing = opts.facing || (side === 'enemy' ? -1 : 1);
const time = opts.time || 0; const bob = opts.bob || 0; const team = side === 'player' ? GOLD : side === 'escort' ? '#5ad0e6' : RED; C.save();
if (opts.alpha !== undefined) C.globalAlpha = opts.alpha; if (opts.plinth !== false) {
 paint('rgba(0,0,0,0.45)'); ell(cx, baseY + 3 * scale, 25 * scale, 7.5 * scale, 0);
 paint(side === 'enemy' ? '#33150f' : side === 'escort' ? '#12303a' : '#33270f');
 ell(cx, baseY, 24 * scale, 7 * scale, 0);
 pen(opts.ring || team, (opts.selected ? 3.6 : 2.4) * scale); C.stroke(); if (opts.selected) {
 const pulse = 0.55 + 0.45 * sin(time / 240); pen('rgba(255,220,130,' + pulse + ')', 2 * scale);
 begin(); C.ellipse(cx, baseY, (28 + pulse * 3) * scale, 9 * scale, 0, 0, 7); C.stroke();
 }
}
C.translate(cx, baseY + bob * scale); C.scale(facing * scale, scale); const sh=(f)=>shade(t.color,f);
const bulk = art.extra === 'bulky' ? 1.16 : art.extra === 'slim' ? 0.88 : 1;
const walkSwing = opts.walk !== null && opts.walk !== undefined ? sin(opts.walk) : 0;
const main = t.color, dark = sh(0.62), light = sh(1.28); if (art.body === 'beast') {
 const legSwing = walkSwing * 5; for (const [lx, ph] of [[-13, 1], [11, -1]]) {
 lm(lx, -14, lx + legSwing * ph, -1, 5, dark); lm(lx + 5, -14, lx + 5 - legSwing * ph, -1, 5, sh(0.5));
 }
 pen(dark, 4.4); C.lineCap = 'round'; begin(); C.moveTo(-19, -26);
 C.quadraticCurveTo(-30, -34 + sin(time / 300) * 3, -27, -44); C.stroke(); paint(main);
 ell(-1, -24, 21, 11.5, -0.06);
 pen(OUTLINE, 1.8); C.stroke(); paint(sh(0.78));
 begin(); C.ellipse(-2, -18.4, 16, 6, 0, 0, PI); C.fill(); pen('rgba(242,118,46,0.85)', 1.8);
 begin(); C.moveTo(-12, -28); C.lineTo(-5, -23); C.lineTo(-9, -18); C.stroke();
 seg(2, -30, 7, -24); dc(17, -33, 9.4, main);
 pp([[22, -38], [34, -33], [33, -27], [22, -27]], sh(0.85)); dc(33, -31.4, 2.2, '#171209', false);
 pp([[28, -27], [31, -27], [29.4, -21]], '#f5f0e1', false); // fang
 pp([[11, -40], [9, -52], [17, -43]], dark); pp([[19, -42], [21, -53], [25, -42]], dark);
 C.save(); C.shadowColor = EMBER; C.shadowBlur = 7; dc(20.4, -35, 2, EMBER, false); C.restore();
 pen(RED, 3.6); begin(); C.arc(12.4, -29, 8.6, 0.5, 2.4); C.stroke();
} else if (art.body === 'ghost') {
 const sway = sin(time / 500) * 2; C.globalAlpha *= 0.92; pp([[-14, -44], [14, -44], [16 + sway, -8], [9, -15], [3, -6], [-3, -14],
 [-9, -6], [-15 + sway, -12]], sh(1.15)); pp([[-14, -44], [0, -44], [-2, -10], [-9, -6], [-15 + sway, -12]],
 sh(0.85), false); lm(11, -38, 19, -36, 6, sh(1.05)); lm(-11, -38, -18, -32, 6, sh(0.95));
 drawWeapon(art.weapon, t, opts.attack || 0, time); drawHead(art.head, t, side, time);
} else if (art.body === 'stone') {
 lm(-8, -16, -9 + walkSwing * 2, -1, 10, dark); lm(8, -16, 9 - walkSwing * 2, -1, 10, sh(0.72));
 rect(-17, -46, 34, 32, main); pen(OUTLINE, 2); C.strokeRect(-17, -46, 34, 32);
 rect(-17, -46, 34, 8, light); rect(-17, -24, 34, 10, dark);
 rect(-3, -46, 6, 32, GOLD); dc(0, -30, 4.6, GOLD); pen('rgba(0,0,0,0.4)', 1.6);
 begin(); C.moveTo(-14, -36); C.lineTo(-7, -29); C.lineTo(-12, -22); C.stroke();
 lm(15, -42, 21, -34, 11, sh(0.8)); lm(-15, -42, -20, -30, 11, sh(0.68));
 drawWeapon(art.weapon, t, opts.attack || 0, time); drawHead(art.head, t, side, time);
} else {
 const cloakCol = side === 'escort' ? '#2e7a8a' : dark;
 if (art.body === 'cloak' || art.extra === 'cape' || art.extra === 'tornCloak' || art.extra === 'fur') {
 const hem = art.extra === 'tornCloak'
  ? [[-13, -46], [-19, -6], [-12, -13], [-6, -4], [-2, -12], [3, -44]]
  : [[-13, -46], [-20, -4], [-8, -2], [0, -44]]; pp(hem, art.extra === 'fur' ? '#5a4030' : cloakCol);
 pen(team, 2); seg(-19, -6, -8, -3.4);
 }
 if (art.extra === 'pack') {
 rect(-19, -44, 10, 17, '#7a5a34');
 pen(OUTLINE, 1.5); C.strokeRect(-19, -44, 10, 17); dc(-14, -35.4, 2.6, GOLD, false);
 }
 if (art.extra === 'quiver') {
 C.save(); C.translate(-13, -40); C.rotate(0.35); rect(-3.4, -8, 7, 19, '#6e4a26');
 pen(OUTLINE, 1.3); C.strokeRect(-3.4, -8, 7, 19); for (const qx of [-1.6, 1.6]) {
  lm(qx, -8, qx, -17, 2, '#cfd6dd'); pp([[qx - 2.6, -17], [qx + 2.6, -17], [qx, -12]], RED, false);
 }
 C.restore();
 }
 if (art.body === 'robe') {
 pp([[-11 * bulk, -40], [11 * bulk, -40], [15 * bulk, -2], [6, -5], [0, -1.6],
  [-6, -5], [-15 * bulk, -2]], main); pp([[-11 * bulk, -40], [0, -40], [-2, -2], [-15 * bulk, -2]], dark, false);
 pen(art.extra === 'emberTrim' ? EMBER
  : art.extra === 'waveTrim' ? '#bfe9ff' : GOLD, 2.2);
 seg(-13.6 * bulk, -6, 13.6 * bulk, -6); if (art.extra === 'stones') {
  for (const [sx, sy] of [[-8, -16], [7, -22], [0, -10]]) dc(sx, sy, 2.8, '#c98a4b', false);
 }
 } else {
 const legCol = art.body === 'armor' ? sh(0.55) : '#4a3a28'; lm(-5.4, -22, -6.4 + walkSwing * 5, -2, 6.4, legCol);
 lm(5.4, -22, 6.4 - walkSwing * 5, -2, 6.4, shade(legCol === '#4a3a28' ? '#5a4630' : t.color, 0.72));
 rect(-10 + walkSwing * 5, -4.4, 9, 4.2, '#2e2114'); C.fillRect(2 - walkSwing * 5, -4.4, 9, 4.2);
 }
 if (art.body === 'armor') {
 pp([[-12 * bulk, -46], [12 * bulk, -46], [10 * bulk, -22], [-10 * bulk, -22]], main);
 pp([[-12 * bulk, -46], [0, -46], [-1, -22], [-10 * bulk, -22]], dark, false); pen('rgba(255,255,255,0.35)', 2);
 seg(-9 * bulk, -43, 9 * bulk, -43); dc(-12.4 * bulk, -45, 6.4, light); // pauldrons
 dc(12.4 * bulk, -45, 6.4, sh(1.12)); if (art.extra === 'spikes') {
  for (const sgn of [-1, 1])
  pp([[sgn * 10, -50], [sgn * 19, -58], [sgn * 17, -44]], '#3a3a42');
 }
 rect(-10 * bulk, -26, 20 * bulk, 4.6, '#3a2a18'); dc(0, -23.6, 2.8, GOLD, false);
 pp([[-10 * bulk, -22], [-1, -22], [-3, -13], [-9 * bulk, -14]], dark);
 pp([[1, -22], [10 * bulk, -22], [9 * bulk, -14], [3, -13]], sh(0.75));
 } else if (art.body === 'robe') {
 pp([[-11 * bulk, -46], [11 * bulk, -46], [11 * bulk, -36], [-11 * bulk, -36]], light); pen(GOLD, 2.4);
 begin(); C.moveTo(-8, -46); C.lineTo(0, -38); C.lineTo(8, -46); C.stroke();
 rect(-11 * bulk, -38.4, 22 * bulk, 4, '#3a2a18'); dc(0, -36.4, 2.8, GOLD, false);
 } else { // cloak body: tunic + chest strap
 pp([[-11 * bulk, -46], [11 * bulk, -46], [9 * bulk, -21], [-9 * bulk, -21]], main);
 pp([[-11 * bulk, -46], [0, -46], [-1, -21], [-9 * bulk, -21]], dark, false); pen('#3a2a18', 4.4);
 seg(-9 * bulk, -44, 8 * bulk, -27);
 rect(-9.4 * bulk, -25.4, 18.8 * bulk, 4.4, '#3a2a18'); dc(0, -23.2, 2.7, GOLD, false); if (art.extra === 'fur') {
  paint('#6e5138'); ell(0, -45, 13, 6, 0);
  pen(OUTLINE, 1.4); C.stroke();
 }
 }
 const sleeve = art.body === 'robe' ? dark : sh(0.8); lm(-10.4 * bulk, -43, -14 - walkSwing * 3, -29, 6, sleeve);
 dc(-14 - walkSwing * 3, -28, 3.2, '#eec39a'); lm(10.4 * bulk, -43, 14 + (opts.attack || 0) * 5, -35, 6, sh(0.9));
 dc(14 + (opts.attack || 0) * 5, -34.4, 3.2, '#eec39a'); if (side === 'escort') {
 C.save(); C.translate(-13, -30); C.rotate(-0.16); rect(-6, -8, 13, 16, '#7a2e1e');
 pen(GOLD, 1.8); C.strokeRect(-6, -8, 13, 16); rect(-1.4, -8, 2.8, 16, GOLD); C.restore();
 }
 drawWeapon(art.weapon, t, opts.attack || 0, time); drawHead(art.head, t, side, time); if (art.extra === 'halo') {
 pen('rgba(255,230,160,' + (0.65 + 0.3 * sin(time / 420)) + ')', 2.6);
 begin(); C.ellipse(0.6, -66 + sin(time / 500) * 1.6, 9.4, 3.4, 0, 0, 7); C.stroke();
 }
}
C.restore(); if (opts.flash > 0) {
 C.save(); C.globalAlpha = min(0.75, opts.flash); paint('#ffffff');
 ell(cx, baseY - 30 * scale, 19 * scale, 32 * scale, 0); C.restore();
}
if (opts.dim) {
 C.save(); paint('rgba(10,8,5,0.42)');
 ell(cx, baseY - 28 * scale, 21 * scale, 33 * scale, 0); C.restore();
}
if (opts.badge) {
 const bx = cx + 21 * scale, by = baseY - 3 * scale; dc(bx, by, 9.4 * scale, '#171209');
 pen(team, 1.8 * scale); ring(bx, by, 9.4 * scale);
 drawGlyph(t.shape, bx, by, 13.4 * scale, t.color);
}
}
// ---- units on the board, overlays, price chips ----
function drawUnit(G, unit, time) {
const t = typeById(unit.typeId); const off = G.animOffsets.get(unit.id) || { x: 0, y: 0 };
const c = tileCenter(unit.x, unit.y); const cx = c.x + off.x, baseY = c.y + 26 + off.y; const moving = G.animOffsets.has(unit.id) && off.path;
const bob = G.reducedMotion ? 0 : moving ? -abs(sin(time / 90 + unit.id)) * 3
 : sin(time / 460 + unit.id * 1.7) * 1.7; const flashAt = G.flash && G.flash.get(unit.id);
const flash = flashAt && time - flashAt < 240 ? 0.75 * (1 - (time - flashAt) / 240) : 0;
const hovered = G.hoverTile && G.hoverTile.x === unit.x && G.hoverTile.y === unit.y; drawCharacter(t, cx, baseY, 0.98, {
 side:unit.side, time, bob,
 facing:(G.facing && G.facing.get(unit.id)) || (unit.side === 'enemy' ? -1 : 1),
 walk:moving && !G.reducedMotion ? time / 95 + unit.id : null,
 attack:off.lunge ? sin(min(1, (time - off.born) / off.dur) * PI) : 0,
 flash, badge: true,
 selected:G.selectedId === unit.id,
 ring:hovered && G.selectedId !== unit.id ? '#ffffff' : undefined,
 dim:unit.ap === 0 && unit.side === 'player' && G.battle && !G.battle.result &&
 G.battle.phase === 'player',
}); const bw = 52, bx = cx - bw / 2, by = baseY + 6; paint('rgba(10,8,5,0.88)');
rr(bx - 1.5, by - 1.5, bw + 3, 13, 5); C.fill(); const frac = max(0, unit.hp / unit.maxHp);
paint('#3a2f1e'); rr(bx, by, bw, 10, 4); C.fill(); paint(frac > 0.5 ? '#7ec850' : frac > 0.25 ? GOLD : RED);
if (frac > 0) { rr(bx, by, max(9, bw * frac), 10, 4); C.fill(); }
ctext(unit.hp + '/' + unit.maxHp, cx, by + 5.4, 10.5, '#fff', 800); if (unit.side === 'player') {
 for (let i = 0; i < 2; i++) {
 paint(i < unit.ap ? GOLD : '#4a3a26'); disc(cx - 9 + i * 18, by + 19, 4.2);
 pen(OUTLINE, 1); C.stroke();
 }
}
if (unit.shield > 0) chip(cx + 27, baseY - 62, 'SH ' + unit.shield, BLUE, 11);
if (unit.slow > 0) chip(cx - 27, baseY - 62, 'SLOW', BLUE, 10);
if (unit.side === 'escort') chip(cx, baseY - 76, 'AUDITOR', '#5ad0e6', 10.5);
}
function chip(cx, cy, label, color, size = 13) {
C.font = '800 ' + size + 'px Georgia, serif'; const w = C.measureText(label).width + 18;
paint('rgba(16,11,6,0.92)'); rr(cx - w / 2, cy - size * 0.82, w, size * 1.64, 7); C.fill();
pen(color, 1.8); C.stroke(); ctext(label, cx, cy + 0.5, size, color, 800); return w;
}
function tileRect(x, y, fill, stroke, lw = 2) {
const px = BOARD.x + x * TILE, py = BOARD.y + y * TILE;
if (fill) { rect(px + 2.5, py + 2.5, TILE - 5, TILE - 5, fill); }
if (stroke) {
 pen(stroke, lw); C.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
}
}
function cornerBrackets(x, y, color, inset = 1.5, len = 15) {
const px = BOARD.x + x * TILE + inset, py = BOARD.y + y * TILE + inset;
const s = TILE - inset * 2; pen(color, 3.2); C.lineCap = 'round';
for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
 begin(); C.moveTo(px + sx * s + dx * len, py + sy * s); C.lineTo(px + sx * s, py + sy * s);
 C.lineTo(px + sx * s, py + sy * s + dy * len); C.stroke();
}
}
export function objectiveLine(state) {
const b = state.battle; const foes = aliveUnits(state, 'enemy').length;
if (b.objective === 'rout') return 'Rout all foes (' + foes + ' left)'; if (b.objective === 'seize') return 'Seize the GATE (or rout all foes)';
if (b.objective === 'defend') return 'Defend the SHRINE — turn ' + state.turn + '/' + b.turns;
if (b.objective === 'escort') return 'Escort the Auditor to the EXIT'; return 'Survive — turn ' + state.turn + '/' + b.turns;
}
function drawOverlays(G, selected, time) {
const state = G.battle; const hover = G.hoverTile; const active = state.phase === 'player' && !G.busy && !state.result;
 const objKind = { seize: 'gate', defend: 'shrine', escort: 'exit' }[state.battle.objective];
 if (objKind && !state.result) for (const t of objectiveTiles(state, objKind)) {
  const c = tileCenter(t.x, t.y), pulse = G.reducedMotion ? 0.5 : 0.5 + 0.5 * sin(time / 320);
  C.save(); C.globalAlpha = 0.45 + pulse * 0.45; pen(GOLD, 3);
  ring(c.x, c.y, 27 + pulse * 5); paint(GOLD);
  poly([[c.x - 8, c.y - 36], [c.x + 8, c.y - 36], [c.x, c.y - 25]]); C.fill(); C.restore(); }
if (selected && selected.side === 'player' && active && selected.ap >= 1) {
 if (G.mode === 'move' || G.mode === 'attack') {
 for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
  const d = abs(x - selected.x) + abs(y - selected.y); if (d < selected.rMin || d > selected.rMax) continue;
  if (d > 1 && !hasLos(state, selected, { x, y })) continue; tileRect(x, y, G.mode === 'attack' ? 'rgba(230,59,46,0.20)' : null,
  'rgba(255,90,70,0.55)', 1.8);
 }
 if (G.mode === 'move') {
  for (const tile of moveRange(state, selected).values()) {
  const isHover = hover && hover.x === tile.x && hover.y === tile.y; tileRect(tile.x, tile.y,
   isHover ? 'rgba(62,155,230,0.55)' : 'rgba(62,155,230,0.34)',
   isHover ? '#bfe2ff' : 'rgba(120,190,245,0.5)', isHover ? 2.6 : 1.4);
  const c = tileCenter(tile.x, tile.y); paint('rgba(220,242,255,0.9)'); disc(c.x, c.y + 24, 3.6);
  if (isHover) chip(c.x, c.y - 34, 'MOVE ' + tile.cost, '#bfe2ff', 12.5);
  }
 }
 for (const foe of state.units) {
  if (!foe.alive || foe.side !== 'enemy' || !canAttack(state, selected, foe)) continue; tileRect(foe.x, foe.y, 'rgba(230,59,46,0.16)', RED, 3);
 }
}
 if (G.mode === 'ability') {
 const ab = typeById(selected.typeId).ability; for (const tile of abilityTargets(state, selected)) {
  const isHover = hover && hover.x === tile.x && hover.y === tile.y; tileRect(tile.x, tile.y,
  isHover ? 'rgba(183,142,240,0.55)' : 'rgba(183,142,240,0.32)',
  isHover ? '#e9dcff' : 'rgba(183,142,240,0.6)', isHover ? 2.6 : 1.6); if (isHover && ab) {
  const c = tileCenter(tile.x, tile.y); chip(c.x, c.y - 34, ab.name.toUpperCase() + '  -' + abilityCost(state, selected),
   '#d9c2ff', 12.5);
  }
 }
 }
}
if (G.mode.startsWith('reshape:') && active) {
 const rid = G.mode.split(':')[1]; const reshape = RESHAPES.find((r) => r.id === rid);
 for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
 if (!canReshape(state, rid, x, y)) continue; const isHover = hover && hover.x === x && hover.y === y;
 tileRect(x, y, isHover ? 'rgba(232,179,75,0.42)' : 'rgba(232,179,75,0.16)',
  isHover ? GOLD : 'rgba(232,179,75,0.4)', isHover ? 3 : 1.4); if (!isHover) cornerBrackets(x, y, 'rgba(232,179,75,0.65)', 5, 10);
 }
 if (hover && hover.x >= 0 && hover.x < GRID_W && hover.y >= 0 && hover.y < GRID_H) {
 const c = tileCenter(hover.x, hover.y); if (canReshape(state, rid, hover.x, hover.y)) {
  chip(c.x, c.y - 34, reshape.name + '  -' + reshapeCost(state, rid) + ' MOMENTUM', GOLD, 14);
  C.save(); C.globalAlpha = 0.85; const ghost = rid === 'raise' ? 'wall' : rid === 'flood' ? 'water' : 'fire';
  C.translate(c.x, c.y + 8); C.scale(0.62, 0.62); C.translate(-c.x, -c.y); drawTerrainGhost(ghost, hover.x, hover.y, time); C.restore();
 } else if (!unitAt(state, hover.x, hover.y)) {
  chip(c.x, c.y - 34, 'CANNOT ' + reshape.name + ' HERE', '#ffb3a3', 12);
 }
 }
}
if (G.stagedChip) {
 const c = tileCenter(G.stagedChip.x, G.stagedChip.y); chip(c.x, c.y + 30, G.stagedChip.text, GOLD, 13.5);
}
if (selected) cornerBrackets(selected.x, selected.y, GOLD, 1.5, 16); const cursor = G.cursor || hover;
if (cursor && cursor.x >= 0 && cursor.x < GRID_W && cursor.y >= 0 && cursor.y < GRID_H &&
 !(selected && cursor.x === selected.x && cursor.y === selected.y)) {
 cornerBrackets(cursor.x, cursor.y, 'rgba(255,255,255,0.9)', 1.5, 14);
}
}
function drawTerrainGhost(t, gx, gy, time) {
C.save(); begin(); C.rect(BOARD.x + gx * TILE + 3, BOARD.y + gy * TILE + 3,
 TILE - 6, TILE - 6); C.clip(); drawTerrain(t, gx, gy, time); C.restore();
}
function drawTargetPreview(G, selected, time) {
 const state=G.battle, hover=G.hoverTile; if(!selected || selected.side!=='player' || state.phase!=='player' || G.busy || state.result) return;
 if(selected.ap<1 || (G.mode!=='move' && G.mode!=='attack')) return; for(const foe of state.units){
  if(!foe.alive || foe.side!=='enemy' || !canAttack(state,selected,foe)) continue; const isHover=hover && hover.x===foe.x && hover.y===foe.y;
  if(G.mode==='attack' || isHover){
   const p=attackPreview(state,selected,foe), c=tileCenter(foe.x,foe.y); chip(c.x,c.y-52,p.hit+'% · '+p.dmg+' DMG'+(p.lethal?' · KILL +2':'')+
    (p.counter?' · CTR '+p.counter.dmg:''),p.lethal?GOLD:'#ffb3a3',13);
  }
 }
 const hoverFoe=hover?unitAt(state,hover.x,hover.y):null;
 if(hoverFoe && hoverFoe.side==='enemy' && canAttack(state,selected,hoverFoe))
  curvedArrow(G,tileCenter(selected.x,selected.y),tileCenter(hoverFoe.x,hoverFoe.y),GOLD,3.6,1,time);
}
function curvedArrow(G,a,b,col,w,alpha,time){ // dashed telegraph arrow, tile center to tile center
 const mx=(a.x+b.x)/2, my=min(a.y,b.y)-56-abs(b.x-a.x)*0.1; C.save(); C.globalAlpha=alpha;
 pen(col,w); C.lineCap='round'; C.setLineDash([8,6]); C.lineDashOffset=G.reducedMotion?0:-time/36;
 C.shadowColor=col; C.shadowBlur=alpha>0.9?8:0; begin(); C.moveTo(a.x,a.y-46);
 C.quadraticCurveTo(mx,my,b.x,b.y-46); C.stroke(); C.setLineDash([]);
 const ang=atan2(b.y-46-my,b.x-mx); paint(col);
 poly([[b.x,b.y-44],[b.x-cos(ang-0.45)*16,b.y-44-sin(ang-0.45)*16],
  [b.x-cos(ang+0.45)*16,b.y-44-sin(ang+0.45)*16]]); C.fill(); C.restore();
}
function drawIntents(G, time) { // telegraphed foe attacks (red) + shrine rush
 const state = G.battle; if (state.phase !== 'player' || G.busy || state.result) return;
 const hoverId = G.hoverTile ? unitAt(state, G.hoverTile.x, G.hoverTile.y)?.id : null;
 for (const it of forecastIntents(state)) {
  const foe = state.units.find((u) => u.id === it.unitId); if (!foe) continue;
  const focus = it.unitId === hoverId || it.unitId === G.selectedId;
  if (it.kind !== 'attack' && it.kind !== 'shrine' && !focus) continue;
  const b = tileCenter(it.tx, it.ty);
  curvedArrow(G, tileCenter(foe.x, foe.y), b, it.kind === 'shrine' ? GOLD : RED,
   focus ? 3.4 : 2.2, focus ? 0.95 : 0.4, time);
  if (focus || it.lethal) chip(b.x, b.y - 66, it.kind === 'shrine' ? 'SHRINE!' :
   '!' + (it.lethal ? ' LETHAL ' : ' ~') + it.dmg + ' DMG', it.lethal ? GOLD : '#ffb3a3', 12.5);
 }
}
function drawFx(G, time) {
for (const fx of G.tileFx || []) {
 const age = (time - fx.born) / 620; if (age < 0 || age > 1) continue; const c = tileCenter(fx.x, fx.y);
 const col = fx.kind === 'flood' ? '#7cc4ee' : fx.kind === 'ignite' ? EMBER : '#cfd6dd'; C.save();
 C.globalAlpha = 1 - age; paint(col); const flip = abs(cos(age * PI));
 C.fillRect(c.x - 34 * flip, c.y - 34, 68 * flip, 68); C.globalAlpha = (1 - age) * 0.9; pen(col, 3.4);
 ring(c.x, c.y, 14 + age * 52); for (let i = 0; i < 7; i++) {
 const a = i / 7 * PI * 2 + fx.x; paint(col); disc(c.x + cos(a) * (10 + age * 40), c.y + sin(a) * (10 + age * 40) - age * 18,
  2.6);
 }
 C.restore();
}
for (const fx of G.deathFx || []) {
 const age = (time - fx.born) / 780; if (age < 0 || age > 1) continue; const c = tileCenter(fx.x, fx.y);
 drawCharacter(typeById(fx.typeId), c.x, c.y + 26 - age * 14, 0.98, {
 side:fx.side, time, facing: fx.facing, alpha: (1 - age) * 0.9, plinth: false }); C.save(); for (let i = 0; i < 9; i++) {
 const px = c.x + (hash(i, fx.x * 3) - 0.5) * 52; const py = c.y + 20 - age * (46 + hash(fx.y, i) * 40);
 C.globalAlpha = 1 - age; paint(i % 3 ? EMBER : GOLD); disc(px, py, 2.4);
 }
 C.restore();
}
for (const p of G.projectiles || []) {
 const age = (time - p.born) / p.dur; if (age < 0 || age > 1) continue; const x = p.x0 + (p.x1 - p.x0) * age;
 const y = p.y0 + (p.y1 - p.y0) * age - sin(age * PI) * p.arc;
 const ang = atan2((p.y1 - p.y0) - cos(age * PI) * p.arc * PI / max(1, abs(p.x1 - p.x0)) * sign(p.x1 - p.x0 || 1), p.x1 - p.x0);
 C.save(); C.translate(x, y); if (p.kind === 'arrow' || p.kind === 'bolt') {
 C.rotate(ang); pen('#e8dcc0', 2.6); C.lineCap = 'round';
 seg(-13, 0, 9, 0); paint('#cfd6dd');
 poly([[9, -3.4], [16, 0], [9, 3.4]]); C.fill(); paint(p.color);
 begin(); C.moveTo(-13, 0); C.lineTo(-19, -4.6); C.lineTo(-17, 0); C.lineTo(-19, 4.6); C.closePath(); C.fill();
 } else if (p.kind === 'stone') {
 dc(0, 0, 5, '#9a8f7a');
 } else {
 C.shadowColor = p.color; C.shadowBlur = 14; dc(0, 0, p.kind === 'flame' ? 7.4 : 6, p.color, false);
 dc(-2, -2, 2.4, 'rgba(255,255,255,0.9)', false); C.globalAlpha = 0.4; dc(-(p.x1 - p.x0) * 0.03, 2, 4.4, p.color, false);
 }
 C.restore();
}
for (const s of G.slashes || []) {
 const age = (time - s.born) / 300; if (age < 0 || age > 1) continue; C.save(); C.globalAlpha = 1 - age;
 pen(s.color, 5 - age * 2.4); C.lineCap = 'round'; C.shadowColor = s.color; C.shadowBlur = 9; begin();
 C.arc(s.x, s.y, 30, s.dir > 0 ? -1.9 + age * 2.2 : PI + 1.9 - age * 2.2,
 s.dir > 0 ? -0.7 + age * 2.2 : PI + 0.7 - age * 2.2, s.dir < 0); C.stroke(); C.restore();
}
for (const b of G.bolts || []) {
 const age = (time - b.born) / 340; if (age < 0 || age > 1) continue; C.save(); C.globalAlpha = 1 - age;
 pen(b.color, 3.2); C.lineJoin = 'round'; C.shadowColor = b.color; C.shadowBlur = 12; begin();
 b.pts.forEach((pt, i) => i ? C.lineTo(pt.x, pt.y) : C.moveTo(pt.x, pt.y)); C.stroke();
 pen('rgba(255,255,255,0.85)', 1.3); C.stroke(); C.restore();
}
for (const r of G.rings || []) {
 const age = (time - r.born) / 560; if (age < 0 || age > 1) continue; C.save(); C.globalAlpha = (1 - age) * 0.9;
 pen(r.color, 4 - age * 2); ring(r.x, r.y, 12 + age * r.maxR);
 ring(r.x, r.y, 6 + age * r.maxR * 0.62); C.restore();
}
}
function drawBattle(G, time) {
const state = G.battle; topBar(G, state.battle.name); C.save(); if (G.shakeUntil && time < G.shakeUntil && !G.reducedMotion) {
 const left = (G.shakeUntil - time) / 320; const mag = (G.shakeMag || 5) * left;
 C.translate(sin(time / 17) * mag, cos(time / 23) * mag * 0.7);
}
paint('#120e09'); rr(BOARD.x - 6, BOARD.y - 6, BOARD.w + 12, BOARD.h + 12, 12); C.fill();
pen(LINE, 2); C.stroke(); for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++)
 drawTerrain(terrainAt(state, x, y), x, y, time); for (let x = 0; x < GRID_W; x++)
 ctext('ABCDEFGHJK'[x], BOARD.x + x * TILE + 10, BOARD.y + 11, 10, 'rgba(245,236,215,0.45)', 700);
for (let y = 0; y < GRID_H; y++)
 ctext((y + 1) + '', BOARD.x + 9, BOARD.y + y * TILE + TILE - 9, 10, 'rgba(245,236,215,0.45)', 700);
const selected = state.units.find((u) => u.id === G.selectedId && u.alive); drawOverlays(G, selected, time);
const units = aliveUnits(state).sort((a, b) => a.y - b.y);
for (const unit of units) drawUnit(G, unit, time); drawIntents(G, time);
drawTargetPreview(G, selected, time); drawFx(G, time);
drawBannerAndFloats(G, time); C.restore(); drawRail(G, selected, time);
drawActionBar(G, selected); if (G.screen === 'settlement') drawSettlement(G);
}
function drawRail(G, selected, time) {
const state = G.battle, p = G.profile; let y = BOARD.y; panel(RAIL_X, y, RAIL_W, 108);
text('MOMENTUM', RX, y + 20, 14, DIM, 'left', 800); for (let i = 0; i < state.cap; i++) {
 paint(i < state.momentum ? GOLD : '#3a2f1e'); disc(RAIL_X + 24 + i * 26, y + 48, 10);
 if (i < state.momentum) { paint('#7a4a1a'); disc(RAIL_X + 24 + i * 26, y + 48, 4.5); }
}
text(state.momentum + '/' + state.cap, RAIL_X + RAIL_W - 16, y + 48, 22, GOLD, 'right', 800);
text('Turn ' + state.turn + ' · Par ' + state.battle.par +
 (state.turn <= state.battle.par ? ' (under par)' : ' (+' + (state.turn - state.battle.par) + ' over)'),
 RX, y + 78, 15, state.turn <= state.battle.par ? '#7ec850' : EMBER, 'left', 700);
text(objectiveLine(state), RX, y + 97, 14.5, INK, 'left', 600); y += 118; panel(RAIL_X, y, RAIL_W, 178); if (selected) {
 const t = typeById(selected.typeId); paint('#241a10'); rr(RAIL_X + 12, y + 12, 86, 118, 9); C.fill();
 pen(LINE, 1.4); C.stroke(); C.save();
 rr(RAIL_X + 12, y + 12, 86, 118, 9); C.clip(); drawCharacter(t, RAIL_X + 55, y + 122, 1.28, {
 side:selected.side, time, facing: 1, badge: true,
 bob:G.reducedMotion ? 0 : sin(time / 460 + selected.id) * 1.6 }); C.restore();
 text(t.name + (selected.side === 'enemy' ? ' (foe)' : selected.side === 'escort' ? ' (escort)' : ''),
 RAIL_X + 112, y + 30, 21, INK, 'left', 800);
 text('HP ' + selected.hp + '/' + selected.maxHp + ' · ATK ' + selected.atk + ' · DEF ' + selected.def,
 RAIL_X + 112, y + 56, 15, DIM); text('MOVE ' + selected.move + ' · RANGE ' + selected.rMin + '-' + selected.rMax +
 (selected.side === 'player' ? ' · AP ' + selected.ap + '/2' : ''),
 RAIL_X + 112, y + 78, 15, DIM); const terr = terrainAt(state, selected.x, selected.y);
 wrap('On ' + TERRAIN[terr].name + (terr === 'forest' ? ' (-20% to be hit)' :
 terr === 'high' ? ' (+10% hit, +1 dmg)' : terr === 'water' ? ' (+40% to be hit, slow)' :
 terr === 'ley' ? ' (+Momentum each turn)' : terr === 'fire' ? ' (burns 3/turn)' : ''),
 RAIL_X + 112, y + 102, RAIL_W - 128, 14, GOLD, 17); if (t.ability) {
 text(t.ability.name + ' — ' + abilityCost(state, selected) + ' Momentum',
  RX, y + 142, 15.5, '#d9c2ff', 'left', 700); wrap(t.ability.desc, RX, y + 162, RAIL_W - 32, 13.5, DIM, 16);
 } else if (t.ai) {
 wrap(t.codex, RX, y + 146, RAIL_W - 32, 13.5, DIM, 17);
 }
} else {
 text('Select a unit', RX, y + 30, 19, INK, 'left', 700);
 wrap('Click a gold-ringed ally. Blue = movement, red diamond = weapon range. ' +
 'Hover a foe for the preview, or spend Momentum below to redraw the field.',
 RX, y + 60, RAIL_W - 32, 14.5, DIM, 20);
}
y += 188; const hoverFoe = G.hoverTile ? unitAt(state, G.hoverTile.x, G.hoverTile.y) : null; panel(RAIL_X, y, RAIL_W, 104);
if (selected && hoverFoe && hoverFoe.side === 'enemy' && canAttack(state, selected, hoverFoe)) {
 const pv = attackPreview(state, selected, hoverFoe); text('ATTACK PREVIEW', RX, y + 20, 13, DIM, 'left', 800);
 text(pv.hit + '% hit · ' + pv.dmg + ' damage' + (pv.lethal ? ' · KILL +2 Momentum' : ''),
 RX, y + 46, 18, pv.lethal ? GOLD : INK, 'left', 800);
 text(pv.counter ? 'Counter: ' + pv.counter.hit + '% for ' + pv.counter.dmg + ' damage'
 : 'No counterattack', RX, y + 72, 15, pv.counter ? EMBER : '#7ec850');
 text('Click the foe to confirm. Esc cancels.', RX, y + 92, 12.5, DIM);
} else if ((hoverFoe || (selected && selected.side === 'enemy'))) {
 const foe = hoverFoe && hoverFoe.side === 'enemy' ? hoverFoe : selected;
 const it = forecastIntents(state).find((i) => i.unitId === foe.id);
 text('FOE INTENT — ' + typeById(foe.typeId).name.toUpperCase(), RX, y + 20, 13, '#ffb3a3', 'left', 800);
 const tgt = it && it.targetId ? state.units.find((u) => u.id === it.targetId) : null;
 wrap(!it ? 'No plan yet.' : it.kind === 'attack' ? 'Next phase: strike ' +
  (tgt ? typeById(tgt.typeId).name : 'your squad') + ' for ~' + it.dmg + ' (' + it.hit + '% hit)' +
  (it.lethal ? ' — LETHAL. Move, wall or flood first!' : '.')
  : it.kind === 'shrine' ? 'Next phase: rush the SHRINE. Stand on its tiles to block it.'
  : it.kind === 'hold' ? 'Next phase: hold its post. It will not chase you.'
  : 'Next phase: advance toward your squad. Red arrows forecast every foe attack.',
  RX, y + 46, RAIL_W - 32, 14.5, INK, 19);
 text('Forecast from foe AI — reshape to break it.', RX, y + 92, 12.5, DIM);
} else {
 text('TURN ORDER', RX, y + 20, 13, DIM, 'left', 800); const order = [...aliveUnits(state)]
 .sort((a, b) => (a.side === 'enemy') - (b.side === 'enemy') || b.move - a.move); order.slice(0, 12).forEach((u, i) => {
 const cx = RAIL_X + 28 + i * 37; drawCharacter(typeById(u.typeId), cx, y + 76, 0.56, {
  side:u.side, time, badge: false,
  dim:u.side === 'player' && u.ap === 0 && state.phase === 'player' });
 }); text(state.phase === 'player' ? 'Your phase — foes act after End Turn' : 'Enemy phase…',
 RX, y + 93, 13, DIM);
}
y += 114; panel(RAIL_X, y, RAIL_W, BOARD.y + BOARD.h - y); text('LEDGER LOG', RX, y + 18, 13, DIM, 'left', 800);
button(G, RAIL_X + RAIL_W - 100, y + 6, 84, 24, 'UNDO MOVE', 'undo',
 { size: 12, disabled: !G.undo || G.busy || !!state.result, color: GOLD });
 if ((state.stale || 0) >= 3) button(G, RAIL_X + RAIL_W - 196, y + 6, 88, 24,
  'SURRENDER', 'surrender', { size: 12, color: '#ffb3a3' });
 const lines = state.log.slice(-6); lines.forEach((line, i) => {
 const trimmed = line.length > 58 ? line.slice(0, 57) + '…' : line;
 text(trimmed, RX, y + 42 + i * 20, 13.5, i === lines.length - 1 ? INK : DIM);
});
}
// ---- action bar, banner ribbon, settlement ----
function drawActionBar(G, selected) {
const state = G.battle; const y = BOARD.y + BOARD.h + 8; const h = 36; let x = BOARD.x; const reshapeBtn = (r) => {
 const cost = reshapeCost(state, r.id); const afford = state.momentum >= cost && state.reshapesThisTurn < 2 && state.phase === 'player' && !G.busy;
 button(G, x, y, 150, h, r.name, 'reshape:' + r.id, {
 sub:'-' + cost + ' MOMENTUM', active: G.mode === 'reshape:' + r.id,
 disabled:!afford, color: afford ? GOLD : undefined, size: 16 }); x += 158;
}; RESHAPES.forEach(reshapeBtn); const canAct = selected && selected.side === 'player' && selected.ap >= 1 && state.phase === 'player' && !G.busy;
button(G, x, y, 104, h, 'MOVE', 'mode:move', { sub: '1 AP', active: G.mode === 'move', disabled: !canAct, size: 15 }); x += 112;
button(G, x, y, 104, h, 'ATTACK', 'mode:attack', { sub: 'ends turn', active: G.mode === 'attack', disabled: !canAct, size: 15 }); x += 112;
const ab = selected ? typeById(selected.typeId).ability : null; const abCost = selected ? abilityCost(state, selected) : 0;
button(G, x, y, 196, h, ab ? ab.name.toUpperCase().slice(0, 18) : 'ABILITY', 'mode:ability',
 { sub: ab ? '-' + abCost + ' MOMENTUM · 1 AP' : 'select a unit', active: G.mode === 'ability',
 disabled:!canAct || !ab || state.momentum < abCost, color: '#d9c2ff', size: 14 }); x += 204;
button(G, x, y, 132, h, 'WAIT', 'wait', { sub: 'end unit', disabled: !canAct, size: 15 }); x += 140;
button(G, x, y, W - x - 16, h, 'END TURN ▸', 'endTurn',
 { sub: 'foes act · turn ' + (state.turn + 1), disabled: state.phase !== 'player' || G.busy || !!state.result,
 color:'#7ec850', size: 17 });
}
function drawBannerAndFloats(G, time) {
if (G.banner && time < G.banner.until) {
 const remain = G.banner.until - time; const alpha = min(1, remain / 350, (G.banner.dur - remain) / 150 + 0.2); C.save();
 C.globalAlpha = max(0, min(1, alpha)); const slide = G.reducedMotion ? 0 : max(0, 26 * (1 - (G.banner.dur - remain) / 220));
 // Compact ribbon inside the top bar (y 3..49) so it never covers a tile or unit.
 C.font = '800 25px Georgia, serif'; const tw = C.measureText(G.banner.text).width;
 C.font = '700 13px Georgia, serif'; const sw = G.banner.sub ? C.measureText(G.banner.sub).width : 0;
 const w = min(760, max(320, tw + 56, sw + 44)); const h = G.banner.sub ? 46 : 34;
 const cx = max(BOARD.x + BOARD.w / 2, 186 + w / 2); const by = 3 - slide * 0.4;
 paint('#120c06'); rr(cx - w / 2, by, w, h, 10); C.fill();
 pen(GOLD, 2.5); C.stroke(); pen('rgba(232,179,75,0.35)', 1.2);
 rr(cx - w / 2 + 4, by + 4, w - 8, h - 8, 7); C.stroke();
 ctext(G.banner.text, cx, by + (G.banner.sub ? 16 : 17), 25, GOLD, 800);
 if (G.banner.sub) ctext(G.banner.sub, cx, by + 35, 13, INK, 700); C.restore();
}
for (const f of G.floats) {
 const age = (time - f.born) / 1150; if (age < 0 || age > 1) continue;
 const pop = age < 0.16 ? 0.7 + age / 0.16 * 0.45 : 1.15 - min(0.15, (age - 0.16) * 0.4); C.save();
 C.globalAlpha = age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1; C.font = '800 ' + ((f.size || 20) * pop) + 'px Georgia, serif';
 C.textAlign = 'center'; C.textBaseline = 'middle'; pen('rgba(12,8,4,0.9)', 4.4); const fy = f.y - age * 46;
 C.strokeText(f.text, f.x, fy); paint(f.color); C.fillText(f.text, f.x, fy); C.restore();
}
if (G.toast && time < G.toast.until) {
 paint('rgba(18,12,6,0.92)'); const w = 90 + G.toast.text.length * 8.4;
 rr(W / 2 - w / 2, 58, w, 38, 10); C.fill(); pen(GOLD, 2); C.stroke();
 ctext(G.toast.text, W / 2, 77, 16, GOLD, 700);
}
}
function drawSettlement(G) {
const state = G.battle, s = G.settlement; rect(0, 48, W, H - 48 - 26, 'rgba(8,6,3,0.72)'); const x = W / 2 - 330, y = 118, w = 660, h = 452;
panel(x, y, w, h, '#211910'); const win = state.result === 'victory';
ctext(win ? 'VICTORY — PAGE BALANCED' : 'DEFEAT — LEDGER BLEEDS', W / 2, y + 48, 34,
 win ? GOLD : RED, 800); if (win) {
 for (let i = 0; i < 3; i++) {
 const cx = W / 2 - 70 + i * 70; paint(i < s.stars ? GOLD : '#3a2f1e'); begin(); for (let k = 0; k < 10; k++) {
  const ang = -PI / 2 + k * PI / 5; const rad = k % 2 ? 13 : 30;
  const px = cx + cos(ang) * rad, py = y + 108 + sin(ang) * rad; k ? C.lineTo(px, py) : C.moveTo(px, py);
 }
 C.closePath(); C.fill();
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
 text(label, x + 70, y + 168 + i * 32, 17, DIM); text(value, x + w - 70, y + 168 + i * 32, 17, INK, 'right', 700);
}); let ly = y + 168 + rows.length * 32 + 8; if (s.unlockedClass) {
 ctext('New class unlocked: ' + s.unlockedClass.name, W / 2, ly, 17, '#7ec850', 800); ly += 28;
}
if (s.newMedals && s.newMedals.length) {
 ctext('Medals: ' + s.newMedals.map((m) => m.name).join(' · '), W / 2, ly, 15, GOLD, 700); ly += 26;
}
if (s.newCodex && s.newCodex.length) {
 ctext('Codex +' + s.newCodex.length + ' new entries', W / 2, ly, 15, '#d9c2ff', 700); ly += 26;
}
if (win && G.draft && G.draft.length) {
 button(G, W / 2 - 170, y + h - 66, 340, 48, 'DRAFT A RELIC (1 OF 3) ▸', 'toDraft',
 { color: GOLD, size: 17 });
} else if (win && state.mode === 'endless') {
 button(G, W / 2 - 330, y + h - 66, 320, 48, 'NEXT WAVE ' + (state.wave + 1) + ' ▸', 'nextWave', { color: GOLD, size: 17 });
 button(G, W / 2 + 10, y + h - 66, 320, 48, 'CAMPAIGN ATLAS', 'atlas', { size: 17 });
} else {
 button(G, W / 2 - 330, y + h - 66, 320, 48, win ? 'CAMPAIGN ATLAS' : 'TRY AGAIN', win ? 'atlas' : 'retry', { color: GOLD, size: 17 });
 button(G, W / 2 + 10, y + h - 66, 320, 48, 'TITLE', 'menu', { size: 17 });
}
}
function backdrop(time) {
const grad = C.createLinearGradient(0, 0, 0, H);
grad.addColorStop(0, '#241a10'); grad.addColorStop(0.6, '#1a130c'); grad.addColorStop(1, '#120d08');
rect(0, 0, W, H, grad); pen('rgba(232,179,75,0.07)', 1);
for (let x = 0; x < W; x += 74) { seg(x, 0, x, H); }
for (let y = 0; y < H; y += 74) { seg(0, y, W, y); }
for (let i = 0; i < 26; i++) {
 const px = (i * 173 + sin(time / 900 + i) * 22) % W; const py = (i * 97 + time / 60 * (1 + (i % 3) * 0.4)) % H;
 paint('rgba(242,118,46,' + (0.25 + (i % 4) * 0.12) + ')'); disc(px, H - py, 2 + (i % 3));
}
}
function drawTitle(G, time) {
backdrop(time); const p = G.profile; ctext('EMBERLEDGER', W / 2, 104, 84, GOLD, 800);
ctext('Spend Momentum. Redraw the battlefield.', W / 2, 158, 27, INK, 600);
text('Raise walls, flood roads, ignite forests — every reshape priced, every attack previewed.',
 W / 2, 194, 17, DIM, 'center'); const cast = ['vanguard', 'archer', 'stormcaller', 'hydromancer', 'skirmisher', 'banneret'];
cast.forEach((id, i) => {
 drawCharacter(typeById(id), W / 2 - 275 + i * 110, 306, 1.06, {
 side:'player', time, facing: 1, badge: true,
 bob:G.reducedMotion ? 0 : sin(time / 460 + i * 1.3) * 2 });
}); RESHAPES.forEach((r, i) => {
 const x = W / 2 - 390 + i * 268, y = 330; panel(x, y, 252, 104, PANEL2); ctext(r.name, x + 126, y + 27, 25, GOLD, 800);
 ctext('-' + r.cost + ' MOMENTUM', x + 126, y + 53, 15.5, EMBER, 800); wrap(r.desc, x + 18, y + 78, 216, 12.5, DIM, 15);
}); const cleared = p.cleared.length;
button(G, W / 2 - 210, 452, 420, 54, cleared ? 'CONTINUE — BATTLE ' + min(12, cleared + 1) + '/12 ▸' : 'BEGIN THE CAMPAIGN ▸',
 'atlas', { color: GOLD, size: 19 }); button(G, W / 2 - 420, 520, 270, 48, 'DAILY LEDGER', 'daily', { sub: G.dailyLabel, size: 16 });
button(G, W / 2 - 135, 520, 270, 48, 'ENDLESS MARGIN', 'endless',
 { sub: p.endlessBest ? 'best wave ' + p.endlessBest : 'waves without end', size: 16 });
button(G, W / 2 + 150, 520, 270, 48, 'COLLECTION ' + collectionCount(p) + '/84', 'collection',
 { sub: collectionPct(p) + '% complete', size: 16 }); button(G, W / 2 - 135, 580, 270, 42, 'HOW TO PLAY', 'help', { size: 16 });
text('Campaign ' + cleared + '/12 · Stars ' + Object.values(p.stars).reduce((a, b) => a + b, 0) + '/36 · ' +
 'Codex ' + p.codex.length + '/24 · Relics ' + p.relics.length + '/24 · Medals ' + p.medals.length + '/36',
 W / 2, 650, 16, DIM, 'center');
}
function drawAtlas(G, time) {
backdrop(time); topBar(G, 'Campaign Atlas — 12 battles, 5 objectives'); const p = G.profile; const nodes = BATTLES.map((b, i) => {
 const col = i % 6, row = floor(i / 6); const x = 120 + (row === 0 ? col : 5 - col) * 128; const y = 150 + row * 150; return { x, y, b, i };
}); pen('rgba(232,179,75,0.4)', 3); C.setLineDash([8, 7]); begin();
nodes.forEach((n, i) => i ? C.lineTo(n.x, n.y) : C.moveTo(n.x, n.y)); C.stroke(); C.setLineDash([]);
const nextIdx = BATTLES.findIndex((_, i) => !p.cleared.includes(i)); for (const n of nodes) {
 const done = p.cleared.includes(n.i); const locked = n.i > 0 && !p.cleared.includes(n.i - 1) && !done;
 const isNext = n.i === nextIdx; paint(done ? '#4a3a14' : isNext ? '#7a4a1a' : '#241c10');
 disc(n.x, n.y, 40);
 pen(locked ? '#4a3a26' : GOLD, isNext ? 4 : 2.5); C.stroke();
 ctext((n.i + 1) + '', n.x, n.y - 10, 26, locked ? DIM : INK, 800);
 ctext(n.b.objective.toUpperCase(), n.x, n.y + 14, 11, locked ? DIM : GOLD, 800); const stars = p.stars[n.i] || 0;
 text('★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), n.x, n.y + 56, 16, GOLD, 'center');
 if (!locked) G.buttons.push({ x: n.x - 44, y: n.y - 44, w: 88, h: 88, action: 'battle:' + n.i });
}
const focus = G.atlasFocus !== null && G.atlasFocus !== undefined ? G.atlasFocus : max(0, nextIdx);
const fb = BATTLES[focus]; panel(872, 96, 384, 330);
text('BATTLE ' + (focus + 1) + '/12', 896, 126, 14, DIM, 'left', 800); text(fb.name, 896, 154, 24, INK, 'left', 800);
text('Objective: ' + fb.objective.toUpperCase() + ' · Par ' + fb.par + ' turns · ' + fb.foes.length + ' foes',
 896, 184, 15, GOLD); wrap(fb.brief, 896, 214, 336, 15, DIM, 20);
const foeIds = [...new Set(fb.foes.map(([id]) => id))]; foeIds.slice(0, 7).forEach((id, i) => {
 drawCharacter(typeById(id), 922 + i * 49, 324, 0.66, {
 side:'enemy', time, facing: -1, badge: false,
 bob:G.reducedMotion ? 0 : sin(time / 460 + i) * 1.4 });
}); const foeNames = foeIds.map((id) => typeById(id).name).join(' · '); wrap('Foes: ' + foeNames, 896, 344, 336, 13.5, DIM, 17);
if (fb.unlock >= 0) text('Victory unlocks: ' + CLASSES[fb.unlock].name, 896, 378, 14.5, '#7ec850', 'left', 700);
const locked = focus > 0 && !p.cleared.includes(focus - 1) && !p.cleared.includes(focus);
button(G, 896, 388, 336, 36, locked ? 'LOCKED — CLEAR BATTLE ' + focus : 'FIGHT ▸',
 'battle:' + focus, { color: GOLD, size: 18, disabled: locked }); panel(24, 452, 1232, 196);
text('YOUR SQUAD — click to field up to 6 (' + p.squad.length + ' chosen) · ' +
 p.unlockedClasses + '/12 classes unlocked', 48, 480, 16, INK, 'left', 700); CLASSES.forEach((c, i) => {
 const x = 48 + (i % 6) * 200, y = 500 + floor(i / 6) * 68; const unlocked = i < p.unlockedClasses;
 const inSquad = p.squad.includes(c.id); paint(inSquad ? '#4a3a14' : '#1c1712'); rr(x, y, 188, 58, 9); C.fill();
 pen(inSquad ? GOLD : LINE, inSquad ? 2.5 : 1.5); C.stroke(); if (unlocked) {
 C.save(); rr(x, y, 188, 58, 9); C.clip();
 drawCharacter(c, x + 26, y + 54, 0.68, { side: 'player', time, badge: false }); C.restore();
 text(c.name, x + 56, y + 20, 16, INK, 'left', 700);
 text('HP ' + c.hp + ' ATK ' + c.atk + ' RNG ' + c.rMin + '-' + c.rMax, x + 56, y + 40, 12.5, DIM);
 G.buttons.push({ x, y, w: 188, h: 58, action: 'squad:' + c.id });
 } else {
 ctext('???', x + 94, y + 20, 16, DIM, 700); text('win battle ' + (i - 3), x + 94, y + 40, 12.5, DIM, 'center');
 }
}); button(G, 872, 436, 180, 40, 'DAILY', 'daily', { size: 15 }); button(G, 1064, 436, 192, 40, 'ENDLESS', 'endless', { size: 15 });
}
function drawCollection(G, time) {
backdrop(time); const p = G.profile; topBar(G, 'Collection — ' + collectionCount(p) + '/84 (' + collectionPct(p) + '%)');
const tabs = [['codex', 'CODEX ' + p.codex.length + '/24'], ['relics', 'RELICS ' + p.relics.length + '/24'],
 ['medals', 'MEDALS ' + p.medals.length + '/36']]; tabs.forEach(([id, label], i) => {
 button(G, 24 + i * 250, 62, 238, 44, label, 'tab:' + id,
 { active: G.collectionTab === id, size: 16, color: GOLD });
}); text('24 codex + 24 relics + 36 medals = 84', W - 24, 84, 15, DIM, 'right'); if (G.collectionTab === 'codex') {
 [...CLASSES, ...FOES].forEach((t, i) => {
 const x = 24 + (i % 4) * 312, y = 120 + floor(i / 4) * 85; const owned = p.codex.includes(t.id);
 panel(x, y, 300, 78, owned ? PANEL2 : '#171209'); if (owned) {
  C.save(); rr(x, y, 300, 78, 10); C.clip(); drawCharacter(t, x + 31, y + 74, 0.88, {
  side:i < 12 ? 'player' : 'enemy', time, badge: true,
  bob:G.reducedMotion ? 0 : sin(time / 460 + i * 1.1) * 1.4 }); C.restore(); text(t.name, x + 70, y + 22, 17, INK, 'left', 800);
  text('HP ' + t.hp + ' ATK ' + t.atk + ' DEF ' + t.def + ' MOVE ' + t.move + ' RNG ' + t.rMin + '-' + t.rMax,
  x + 70, y + 43, 12.5, DIM); wrap(t.codex, x + 70, y + 61, 218, 11, DIM, 13);
 } else {
  ctext('???', x + 150, y + 30, 20, DIM, 800); text(i < 12 ? 'field this class in battle' : 'defeat this foe in battle',
  x + 150, y + 56, 13, DIM, 'center');
 }
 });
} else if (G.collectionTab === 'relics') {
 RELICS.forEach((r, i) => {
 const x = 24 + (i % 4) * 312, y = 120 + floor(i / 4) * 85; const owned = p.relics.includes(r.id);
 panel(x, y, 300, 78, owned ? '#2e2410' : '#171209'); ctext(owned ? '◆' : '◇', x + 30, y + 32, 26, owned ? GOLD : DIM, 800);
 text(owned ? r.name : 'Undrafted relic', x + 56, y + 26, 16.5, owned ? INK : DIM, 'left', 800);
 wrap(owned ? r.desc : 'Draft 1 of 3 after a victory to claim it.', x + 56, y + 50, 232, 13, DIM, 16);
 });
} else {
 MEDALS.forEach((m, i) => {
 const x = 24 + (i % 4) * 312, y = 120 + floor(i / 4) * 57; const owned = p.medals.includes(m.id);
 const progress = min(m.goal, p.stats[m.stat] || 0); panel(x, y, 300, 50, owned ? '#2e2410' : '#171209');
 ctext(owned ? '★' : '☆', x + 28, y + 26, 24, owned ? GOLD : DIM, 800);
 text(m.name, x + 52, y + 19, 15.5, owned ? INK : DIM, 'left', 700); text(progress + '/' + m.goal, x + 52, y + 39, 13, owned ? GOLD : DIM);
 rect(x + 150, y + 34, 130, 7, '#3a2f1e'); rect(x + 150, y + 34, 130 * progress / m.goal, 7, GOLD);
 });
}
button(G, W / 2 - 140, H - 84, 280, 46, 'BACK', 'back', { size: 16 });
}
function drawDraft(G, time) {
backdrop(time); topBar(G, 'Relic draft — choose 1 of 3');
text('The ledger offers three seals. Choose one; it shapes every battle after.',
 W / 2, 130, 19, INK, 'center'); (G.draft || []).forEach((r, i) => {
 const x = W / 2 - 510 + i * 350, y = 190; panel(x, y, 320, 320, '#2a2110');
 ctext('◆', x + 160, y + 70, 64, GOLD, 800); ctext(r.name, x + 160, y + 140, 27, INK, 800);
 wrap(r.desc, x + 36, y + 186, 248, 17, DIM, 23); button(G, x + 40, y + 252, 240, 48, 'CLAIM', 'draft:' + r.id, { color: GOLD, size: 18 });
}); text('Relics owned: ' + G.profile.relics.length + '/24 · Collection ' +
 collectionCount(G.profile) + '/84', W / 2, 580, 16, DIM, 'center');
}
function drawHelp(G, time) {
backdrop(time); topBar(G, 'How to play'); panel(190, 78, 900, 560); const lines = [
 ['THE CORE VERB', 'Spend shared Momentum to redraw the field: RAISE wall (-3), FLOOD (-3), IGNITE (-2). Hover a tile for its price chip and ghost. Max 2/turn.'],
 ['MOMENTUM', 'Start with 4 (6 in battles 1-3, 10 and 12). Earn +2 per kill, +1 per ally ending the turn on a ley tile (max +2), +3 from the Banneret Rally. Cap 10.'],
 ['UNITS', '2 AP each: move + attack, move + ability, or move twice. Attacking ends the turn (Skirmisher excepted). Blue = movement, red = range; hover a foe for hit/damage/counter. Red dashed arrows forecast foe attacks — move, wall or flood to break them.'],
 ['TERRAIN', 'Forest -20% to be hit. High ground +10% hit, +1 dmg. Water +40% to be hit, slows, conducts lightning. Fire 3/turn. Walls block movement and sight.'],
 ['OBJECTIVES', 'Rout, seize the gate, defend the shrine (stand ON its tiles to block raiders; a foe must hold it through two of your turns), escort the Auditor, survive. Gold pulse marks the objective. No progress for 3 turns offers a hint and surrender.'],
 ['COLLECTION', '84 = 24 codex + 24 relics (draft 1 of 3 after victories) + 36 medals. Daily/Endless feed the same collection.'],
 ['KEYS', 'Arrows/WASD cursor · Enter confirm · Tab next unit · 1/2/3 reshape · M move · F attack · Q ability · U undo move · X battle speed · E end turn · Esc cancel · H help.'],
]; let y = 122; for (const [head, body] of lines) {
 text(head, 240, y, 16, GOLD, 'left', 800); y = wrap(body, 240, y + 26, 800, 15.5, INK, 21) + 14;
}
button(G, W / 2 - 140, H - 84, 280, 46, 'BACK', 'back', { size: 16 });
}
export function render(G, CTX, time) { C = CTX;
G.buttons = []; rect(0, 0, W, H, '#120d08'); if (G.screen === 'title') drawTitle(G, time);
else if (G.screen === 'atlas') drawAtlas(G, time);
else if (G.screen === 'collection') drawCollection(G, time);
else if (G.screen === 'draft') drawDraft(G, time);
else if (G.screen === 'help') drawHelp(G, time);
else drawBattle(G, time); specStrip(G);
}


