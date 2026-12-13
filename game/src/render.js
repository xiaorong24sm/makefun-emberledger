// EMBERLEDGER renderer: canvas, reads G, registers buttons.
// Sections: primitives, terrain, characters, board, rail, menus.
import { GRID_W, GRID_H, TERRAIN, CHAR_TERRAIN, RESHAPES, CLASSES, FOES, BATTLES, RELICS, MEDALS,
SPEC_LINE, typeById, typeOf } from './data.js'; import { terrainAt, unitAt, moveRange, canAttack, attackPreview, abilityTargets, abilityCost,
reshapeCost, canReshape, hasLos, dist, aliveUnits, objectiveTiles, byId } from './sim.js';
import { forecastIntents } from './ai.js'; import { collectionCount, collectionPct, collectionLine } from './save.js'; export const W = 1280, H = 720; const HW = W / 2; // half width, menu centre
export const BOARD = { x: 24, y: 52, tile: 74 }; BOARD.w = BOARD.tile * GRID_W; BOARD.h = BOARD.tile * GRID_H;
const BX = BOARD.x, BY = BOARD.y, RAIL_X = BX + BOARD.w + 16; const RAIL_W = W - RAIL_X - 16; const TILE = BOARD.tile, RX = RAIL_X + 16; // rail text x
const INK = '#f5ecd7', DIM = '#b8a888', GOLD = '#e8b34b', EMBER = '#f2762e', RED = '#e63b2e',
BLUE = '#3e9be6', PANEL = '#1c1712', PANEL2 = '#2a2118', LINE = '#4a3a26',
DARK = '#171209', LILAC = '#d9c2ff', GREEN = '#7ec850', BLUSH = '#ffb3a3'; const OUTLINE = '#0c0804d9'; let C; const { sin, cos, min, max, floor, abs, atan2, sign, PI } = Math;
const begin = () => C.beginPath(); const move = (x, y) => { begin(); C.moveTo(x, y); };
const fillPath = () => { C.closePath(); C.fill(); };
const line = (x, y) => C.lineTo(x, y), fill = () => C.fill(), stroke = () => C.stroke(); // C set by render()
const save = () => C.save(), restore = () => C.restore(); // C set by render()
const alpha = (v) => { C.globalAlpha = v; }, dash = (a) => C.setLineDash(a);
const frect = (...a) => C.fillRect(...a), srect = (...a) => C.strokeRect(...a);
const bob = (G, time, phase, amp) => G.reducedMotion ? 0 : sin(time / 460 + phase) * amp;
// Shared draw primitives: paint/pen style, rect/disc/ell fill, ring/seg stroke.
function paint(c) { C.fillStyle = c; }
function pen(c, w) { C.strokeStyle = c; if (w) C.lineWidth = w; }
function rect(x, y, w, h, c) { C.fillStyle = c; frect(x, y, w, h); }
function arc(x, y, r, a0 = 0, a1 = 7) { begin(); C.arc(x, y, r, a0, a1); }
function disc(x, y, r) { arc(x, y, r); fill(); }
const dot = (x, y, r, col) => dc(x, y, r, col, false); // unoutlined disc
function ring(x, y, r) { arc(x, y, r); stroke(); }
function discRing(x, y, r, col, edge, lw) { paint(col); disc(x, y, r); pen(edge, lw); ring(x, y, r); }
function outline(w = 1.6) { pen(OUTLINE, w); stroke(); }
function glow(color, blur, draw) { save(); C.shadowColor = color; C.shadowBlur = blur; draw(); restore(); }
function head(str, x, y, size, color = GOLD) { text(str, x, y, size, color, 'left', 800); }
function lt(str, x, y, size, color, weight = 700) { text(str, x, y, size, color, 'left', weight); }
const font = (weight, size) => weight + ' ' + size + 'px Georgia, serif';
function ell(x, y, rx, ry, rot = 0) { begin(); C.ellipse(x, y, rx, ry, rot, 0, 7); fill(); }
function seg(x1, y1, x2, y2) { move(x1, y1); line(x2, y2); stroke(); }
function poly(pts) { begin(); pts.forEach(([x, y], i) => i ? line(x, y) : C.moveTo(x, y)); C.closePath(); }
function vgrad(x, y0, y1, c0, c1) { const g = C.createLinearGradient(x, y0, x, y1);
 g.addColorStop(0, c0); g.addColorStop(1, c1); return g; } // vertical two-stop gradient
function ctext(str, x, y, size, color, weight = 800) { text(str, x, y, size, color, 'center', weight); }
 function rr(x, y, w, h, r) {
move(x + r, y); C.arcTo(x + w, y, x + w, y + h, r);
C.arcTo(x + w, y + h, x, y + h, r); C.arcTo(x, y + h, x, y, r); C.arcTo(x, y, x + w, y, r); C.closePath();
}
function rrBox(x, y, w, h, r, col, edge, lw = 1.5) { // rounded box, fill + optional stroke
paint(col); rr(x, y, w, h, r); fill(); if (edge) { pen(edge, lw); stroke(); }
}
function panel(x, y, w, h, col = PANEL) { rrBox(x, y, w, h, 10, col, LINE); }
// Terrain label pill: dark ground keeps +HIT/+1/GATE readable on any tile.
function tileTag(x, y, w, label, col, size = 11) { rrBox(x, y, w, 17, 6, '#120c06d9'); ctext(label, x + w / 2, y + 8.5, size, col); }
const highTag = (x, y) => tileTag(BX + x * TILE + 4, BY + y * TILE + 4, 38, '+HIT', GOLD);
function box(x, y, w, h, col, lw = 1.5) { rect(x, y, w, h, col); pen(OUTLINE, lw); srect(x, y, w, h); }
function text(str, x, y, size = 15, color = INK, align = 'left', weight = 600) {
paint(color); C.font = font(weight, size);
C.textAlign = align; C.textBaseline = 'middle'; C.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size = 14, color = DIM, lh = 19) {
C.font = font(600, size); const words = str.split(' '); let line = '', cy = y; for (const word of words) {
 if (C.measureText(line + word).width > maxW && line) {
 text(line.trim(), x, cy, size, color); cy += lh; line = '';
 }
 line += word + ' ';
}
if (line.trim()) text(line.trim(), x, cy, size, color); return cy + lh;
}
function button(G, x, y, w, h, label, action, opts = {}) {
const hover = G.hover && G.hover.x >= x && G.hover.x <= x + w && G.hover.y >= y && G.hover.y <= y + h;
rrBox(x, y, w, h, 8, opts.disabled ? '#241d15' : opts.active ? '#7a4a1a' : hover ? '#3d2f1e' : PANEL2,
 opts.active ? GOLD : LINE, opts.active ? 2.5 : 1.5);
ctext(label, x + w / 2, y + h / 2 - (opts.sub ? 8 : 0), opts.size || 16,
 opts.disabled ? '#6b5d45' : opts.color || INK, 700);
if (opts.sub) ctext(opts.sub, x + w / 2, y + h / 2 + 12, 11.5, opts.disabled ? '#5a4e3a' : GOLD, 700);
if (!opts.disabled) G.buttons.push({ x, y, w, h, action });
}
// ---- chrome: spec strip, top bar ----
function specStrip(G) {
rect(0, H - 26, W, 26, '#120e09');
ctext(SPEC_LINE + ' · COLLECTION ' + collectionLine(G.profile),
 HW, H - 13, 14, GOLD, 700);
}
function topBar(G, title) {
rect(0, 0, W, 48, DARK); head('EMBERLEDGER', 24, 24, 22);
text(title, 232, 25, 16); const p = G.profile;
text('Collection ' + collectionLine(p), W - 330, 24, 15, DIM, 'right');
for (const [dx, w, label, action] of [[316, 72, 'Speed ' + (G.speed || 1) + 'x', 'speed'],
 [236, 64, 'Help', 'help'], [164, 72, G.muted ? 'Muted' : 'Sound', 'mute'], [84, 68, 'Menu', 'menu']])
 button(G, W - dx, 8, w, 32, label, action, { size: 14 });
}
function shade(hex, f) {
const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; if (f < 1) { r *= f; g *= f; b *= f; }
else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
}
const shader = (t) => (f) => shade(t.color, f); // per-unit shade ramp
const hash = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); };
const tc = (x, y) => ({ x: BX + x * TILE + TILE / 2,
y:BY + y * TILE + TILE / 2 });
const eachTile = (fn) => { for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) fn(x, y); };
const TERRAIN_COLORS = Object.fromEntries( // 'terrain:#dark #light' checker pairs
 'plain:#453a26,#4e422c forest:#243d27,#2b4a2e high:#5f4e36,#6b583d water:#1b4a6e,#22608c fire:#571f12,#66261a wall:#4c4c55,#585862 ley:#3a2f52,#463a63 gate:#5c4a1e,#6e5824 shrine:#54402a,#63502f exit:#1e4a3a,#25604a'.split(' ')
 .map((p) => { const [k, v] = p.split(':'); return [k, v.split(',')]; }));
function pine(cx, cy, s, dark, light) {
rect(cx - 2, cy + s * 0.55, 4, s * 0.45, '#3a2a18'); for (let i = 0; i < 3; i++) {
 const w = s * (1 - i * 0.26), y = cy + s * (0.62 - i * 0.42); paint(i % 2 ? light : dark);
 poly([[cx, y - s * 0.62], [cx - w / 2, y], [cx + w / 2, y]]); fill(); outline(1);
}
paint('#beffaa80'); disc(cx - s * 0.12, cy - s * 0.72, 2.2);
}
// ---- terrain tiles (seeded, animated) ----
function drawTerrain(t, gx, gy, time) {
const s = TILE; const x = BX + gx * s, y = BY + gy * s; const cx = x + s / 2, cy = y + s / 2;
const [a, b] = TERRAIN_COLORS[t]; const even = (gx + gy) % 2 === 0; const grad = vgrad(x, y, y + s, even ? b : a, even ? a : b);
rect(x, y, s, s, grad); for (let i = 0; i < 7; i++) {
 const px = x + 6 + hash(gx * 7 + i, gy * 13) * (s - 12); const py = y + 6 + hash(gx * 3, gy * 11 + i) * (s - 12);
 paint(i % 2 ? '#00000029' : '#fff0c812');
 disc(px, py, 1.6 + hash(i, gx + gy) * 2.2);
}
pen('#00000066', 1); srect(x + 0.5, y + 0.5, s - 1, s - 1); pen('#fff0c80f');
seg(x + 1, y + 1.5, x + s - 1, y + 1.5);
if (t === 'plain' || t === 'ley' || t === 'gate' || t === 'shrine' || t === 'exit') {
 pen(t === 'plain' ? '#8caa5a8c' : '#c8be9659', 1.6); for (let i = 0; i < 3; i++) {
 const px = x + 12 + hash(gx + i * 5, gy) * (s - 24); const py = y + s - 10 - hash(gx, gy + i * 7) * 16; for (let k = -1; k <= 1; k++) {
  move(px, py); C.quadraticCurveTo(px + k * 3, py - 6, px + k * 5, py - 10); stroke();
 }
 }
 if (hash(gx * 3, gy * 7) > 0.62) {
 paint('#968c7880');
 ell(x + 16 + hash(gx, gy) * 40, y + 18 + hash(gy, gx) * 36, 5, 3.4, 0.4);
 }
}
if (t === 'forest') {
 pine(cx - 18, cy + 12, 26, '#17301c', '#1f4226'); pine(cx + 17, cy + 14, 22, '#1a3620', '#24502c');
 pine(cx + 1, cy + 2, 32, '#14301b', '#2a5a33'); const glow = 0.35 + 0.3 * sin(time / 500 + gx * 2 + gy);
 paint('rgba(190,255,150,' + glow + ')'); disc(cx + sin(time / 700 + gy) * 14, cy - 16, 2.4);
} else if (t === 'high') {
 paint('#4a3a26'); move(x + 7, y + s - 6); line(x + 7, y + 26); line(x + 18, y + 12);
 line(x + s - 18, y + 12); line(x + s - 7, y + 26); line(x + s - 7, y + s - 6);
 fillPath(); paint(vgrad(x, y + 8, y + 34, '#8a7350', '#6e5a3e')); begin();
 C.moveTo(x + 18, y + 12); line(x + s - 18, y + 12); line(x + s - 7, y + 26); line(x + 7, y + 26); fillPath();
 outline(1.2); pen('#00000059'); for (const fy of [38, 50, 61]) {
 seg(x + 10, y + fy, x + s - 10, y + fy + (hash(gx, fy) * 4 - 2));
 }
 paint('#e8dcc0'); move(cx - 8, y + 20); line(cx, y + 10); line(cx + 8, y + 20);
 line(cx, y + 24); fillPath(); highTag(gx, gy);
} else if (t === 'water') {
 rect(x + 1, y + 1, s - 2, s - 2, vgrad(x, y, y + s, '#256a99', '#173f5e')); C.lineWidth = 2.4; for (let i = 0; i < 3; i++) {
 pen(i === 1 ? '#aae1ffd9' : '#7cc4ee8c'); begin(); for (let px = -28; px <= 28; px += 4) {
  const py = cy - 18 + i * 18 + sin(px / 9 + time / 380 + i * 2.1 + gx) * 3.2; px === -28 ? C.moveTo(cx + px, py) : line(cx + px, py);
 }
 stroke();
 }
 const spark = hash(gx, gy + floor(time / 900)); if (spark > 0.45) {
 paint('#ffffffbf'); const sx = x + 14 + spark * 44, sy = y + 14 + hash(gy, gx) * 44;
 disc(sx, sy, 1.8);
 }
 pen('#dcf5ff80', 2); seg(x + 3, y + 4, x + s - 3, y + 4);
} else if (t === 'fire') {
 pen('#f2762ecc', 1.8); for (let i = 0; i < 3; i++) {
 const px = x + 12 + hash(gx + i, gy) * 48, py = y + 16 + hash(gx, gy + i) * 44;
 move(px - 8, py); line(px, py + 4); line(px + 9, py - 2); stroke();
 }
 for (const [ox, sc] of [[-16, 0.85], [14, 1.05], [0, 0.7]]) {
 const flick = 1 + sin(time / 120 + ox * 2 + gx) * 0.16; paint('#c33d14'); move(cx + ox - 12 * sc, cy + 22);
 C.quadraticCurveTo(cx + ox - 14 * sc, cy - 2, cx + ox + sin(time / 90 + ox) * 3, cy - 26 * sc * flick);
 C.quadraticCurveTo(cx + ox + 14 * sc, cy - 2, cx + ox + 12 * sc, cy + 22); fillPath();
 paint('#f2762e'); ell(cx + ox, cy + 12, 7 * sc, 13 * sc * flick, 0);
 paint('#f2d13d'); ell(cx + ox, cy + 16, 3.6 * sc, 7 * sc * flick, 0);
 }
 for (let i = 0; i < 3; i++) {
 const rise = ((time / 14 + i * 37 + gx * 21) % 46); paint('rgba(255,180,80,' + (0.85 - rise / 60) + ')'); disc(cx - 14 + i * 14 + sin(time / 200 + i) * 4, cy + 16 - rise, 2);
 }
} else if (t === 'wall') {
 paint('#3a3a42'); move(x + s - 6, y + 14); line(x + s - 6, y + s - 4);
 line(x + s - 16, y + s - 12); line(x + s - 16, y + 22); fillPath();
 rect(x + 6, y + 22, s - 22, s - 34, '#5d5d68'); paint(vgrad(x, y + 6, y + 22, '#8b8b96', '#6d6d78')); begin();
 C.moveTo(x + 6, y + 22); line(x + 16, y + 8); line(x + s - 6, y + 8);
 line(x + s - 16, y + 22); fillPath(); pen(OUTLINE, 1.4);
 srect(x + 6, y + 22, s - 22, s - 34); pen('#14141aa6', 1.6); for (const fy of [36, 50]) {
 seg(x + 6, y + fy, x + s - 16, y + fy);
 }
 for (const [vx, vy] of [[22, 22], [40, 36], [22, 50], [40, 22]]) {
 seg(x + vx, y + vy, x + vx, y + vy + 14);
 }
 paint('#6ea05a80'); ell(x + 16, y + s - 14, 7, 3.4, 0);
} else if (t === 'ley') {
 const pulse = 0.55 + 0.3 * sin(time / 420 + gx); save(); C.shadowColor = '#b78ef0'; C.shadowBlur = 14 * pulse;
 pen('rgba(183,142,240,' + (0.65 + pulse * 0.35) + ')', 2.6); dash([9, 6]); C.lineDashOffset = -time / 60;
 ring(cx, cy, 21); dash([]);
 pen('#d9c2ffe6'); ring(cx, cy, 12);
 paint('#e9dcff'); disc(cx, cy, 4.4); restore(); for (let i = 0; i < 3; i++) {
 const ang = time / 700 + i * 2.1; paint('#d9c2ffe6');
 disc(cx + cos(ang) * 21, cy + sin(ang) * 21, 2.2);
 }
 tileTag(cx + 12, cy - 32, 26, '+1', LILAC, 12);
} else if (t === 'gate' || t === 'shrine' || t === 'exit') {
 const col = t === 'exit' ? '#5ad0a0' : GOLD; paint(vgrad(x, y + 8, y + s - 8, t === 'exit' ? '#5ad0a080' : '#e8b34b80', '#140e0626')); begin();
 C.moveTo(cx - 17, cy + 24); line(cx - 17, cy - 8); C.arc(cx, cy - 8, 17, PI, 0);
 line(cx + 17, cy + 24); fillPath(); rect(cx - 24, cy - 10, 9, 34, '#6b5a40'); frect(cx + 15, cy - 10, 9, 34); rect(cx - 26, cy - 14, 13, 7, '#7d6a4c'); frect(cx + 13, cy - 14, 13, 7); pen('#7d6a4c', 8);
 arc(cx, cy - 8, 20, PI, 0); stroke(); pen(col, 2.4);
 arc(cx, cy - 8, 20, PI, 0); stroke(); const pulse = 0.6 + 0.4 * sin(time / 360 + gx); save();
 C.shadowColor = col; C.shadowBlur = 12 * pulse; paint(col);
 disc(cx, cy - 28, 5.5); restore(); if (t === 'shrine') {
 paint(EMBER); move(cx - 6, cy + 18);
 C.quadraticCurveTo(cx, cy - 2 - pulse * 6, cx + 6, cy + 18); fillPath();
 }
 tileTag(cx - 27, cy + 24, 54, t.toUpperCase(), col);
}
}
// ---- unit glyphs (badge icons) ----
function drawGlyph(shape, cx, cy, s, color) {
 C.strokeStyle=color; C.fillStyle=color; C.lineWidth=max(1.6,s/9); C.lineCap='round'; C.lineJoin='round'; const u=s/20;
 const path=(pts)=>{begin();pts.forEach(([a,b],i)=>i?line(cx+a*u,cy+b*u):C.moveTo(cx+a*u,cy+b*u));};
 const L=(pts)=>{path(pts);stroke();}; const P=(pts)=>{path(pts);C.closePath();fill();};
 const shapes={shield:[[-8,-9],[8,-9],[8,2],[0,11],[-8,2]],flame:[[0,-12],[7,-1],[5,9],[0,12],[-5,9],[-7,-1]],
  drop:[[0,-12],[7,2],[4,10],[0,12],[-4,10],[-7,2]],bolt:[[3,-12],[-6,2],[-1,2],[-3,12],[7,-3],[1,-3]],
  tower:[[-7,11],[-7,-6],[-3,-6],[-3,-11],[3,-11],[3,-6],[7,-6],[7,11]],
  cross:[[-3,-11],[3,-11],[3,-3],[9,-3],[9,3],[3,3],[3,11],[-3,11],[-3,3],[-9,3],[-9,-3],[-3,-3]],
  gem:[[0,-11],[9,-2],[0,12],[-9,-2]],crown:[[-10,8],[-10,-6],[-4,1],[0,-11],[4,1],[10,-6],[10,8]],
  ghost:[[-8,11],[-8,-3],[0,-12],[8,-3],[8,11],[4,6],[0,11],[-4,6]]}; if(shapes[shape]){P(shapes[shape]);
  if(shape==='ghost'){C.fillStyle=DARK; disc(cx-3.5*u,cy-3*u,1.8*u);
   disc(cx+3.5*u,cy-3*u,1.8*u);}
  return;}
 switch(shape){
  case 'spear': L([[0,11],[0,-6]]); P([[-4,-6],[4,-6],[0,-13]]); break;
  case 'bow': begin();C.arc(cx+3*u,cy,10*u,-1.2,1.2);stroke(); L([[7,-9],[7,9]]); L([[-9,0],[9,0]]); break;
  case 'dagger': L([[-7,9],[5,-5]]); P([[2,-9],[9,-11],[7,-3]]); L([[-9,5],[-4,10]]); break;
  case 'rapier': L([[-8,10],[7,-8]]); P([[4,-11],[10,-10],[8,-4]]); ring(cx-5*u,cy+6*u,4*u); break;
  case 'banner': L([[-7,12],[-7,-12]]); P([[-7,-12],[10,-8],[-7,-3]]); break;
  case 'axe': L([[-6,11],[4,-7]]); P([[0,-12],[11,-8],[8,2],[1,-2]]); break;
  case 'maul': L([[-7,11],[3,-3]]); P([[-2,-11],[10,-7],[6,3],[-5,-1]]); break;
  case 'sling': begin();C.arc(cx,cy+2*u,9*u,0.3,2.8);stroke(); disc(cx+8*u,cy-8*u,4*u); break;
  case 'fang': P([[-8,-9],[-3,-9],[-5,6]]); P([[3,-9],[8,-9],[5,6]]); L([[-9,-9],[9,-9]]); break;
  case 'pick': begin();C.arc(cx,cy-2*u,11*u,PI*1.05,PI*1.95);stroke(); L([[0,-4],[0,12]]); break;
  default: disc(cx,cy,8*u);
 }
}
// ---- procedural characters: art, weapons, heads, bodies ----
// Art table rows: 'id body head weapon extra' per unit type.
export const UNIT_ART = Object.fromEntries([
 'vanguard armor plume shieldSword cape', 'lancer armor helm spear pennant', 'archer cloak hood bow quiver',
 'pyromancer robe hood staffFlame emberTrim', 'hydromancer robe hood staffDrop waveTrim', 'stormcaller robe spiky staffBolt tornCloak',
 'warden armor tower maceShield bulky', 'skirmisher cloak mask daggers slim', 'cleric robe circlet crossStaff halo',
 'geomancer robe hood staffGem stones', 'duelist cloak feather rapier cape', 'banneret armor helm banner cape',
 'raider cloak horns axe fur', 'brute armor bare maul bulky', 'slinger cloak cap sling slim',
 'cultist robe mask daggerFlame emberTrim', 'hound beast beast fangs tail', 'golem stone stone fists bulky',
 'wraith ghost void claws tornCloak', 'sapper cloak cap pick pack', 'crossbowman cloak hood crossbow quiver',
 'shaman robe antlers staffWave waveTrim', 'revenant cloak skull rapier tornCloak', 'warlord armor crown greatsword spikes',
].map((row) => { const [id, body, head, weapon, extra] = row.split(' ');
 return [id, { body, head, weapon, extra }]; }));
function pp(pts, col, outlined = true) { // filled polygon with outline
poly(pts); paint(col); fill(); if (outlined) outline(1.6);
}
function dc(x, y, r, col, outlined = true) {
arc(x, y, r, 0, 7); paint(col); fill(); if (outlined) outline(1.6);
}
function lm(x0, y0, x1, y1, w, color) {
pen(color, w);
seg(x0, y0, x1, y1); pen(OUTLINE, 1);
}
function drawWeapon(weapon, t, atk, time) {
const sh = shader(t); const steel = '#cfd6dd', steelD = '#8f979f', wood = '#6e4a26';
const sway = sin(time / 600) * 1.5; const thrust = atk * 9; save(); C.translate(thrust, -atk * 2); switch (weapon) {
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
 pen(wood, 3.6); arc(16, -36, 17, -1.25, 1.25); stroke();
 pen('#f5ecd7cc', 1.2); const ex = 16 + cos(1.25) * 17, ey = sin(1.25) * 17;
 move(ex, -36 - ey); line(ex - atk * 7, -36); line(ex, -36 + ey); stroke();
 lm(ex - 16, -36, ex + 6, -36, 2.2, wood); pp([[ex + 6, -38.4], [ex + 12, -36], [ex + 6, -33.6]], steel, false); break;
 }
 case 'crossbow': {
 lm(4, -36, 30, -36, 5, wood); pen(steelD, 3.4);
 arc(26, -36, 13, -1.35, 1.35); stroke(); pen('#f5ecd7cc', 1.2);
 move(29.5, -48.7); line(22, -36); line(29.5, -23.3); stroke(); lm(14, -36, 34, -36, 2.2, steel); break;
 }
 case 'staffFlame': case 'staffDrop': case 'staffBolt': case 'staffGem':
 case 'staffWave': case 'crossStaff': {
 lm(14, -14, 16, -62, 3.8, wood); const orbY = -66 + sway * 0.6; if (weapon === 'crossStaff') {
  rect(13.4, -76, 5.2, 20, GOLD); frect(8, -70, 16, 5.2);
  pen(OUTLINE, 1.2); srect(13.4, -76, 5.2, 20);
 } else if (weapon === 'staffGem') {
  pp([[16, orbY - 10], [24, orbY], [16, orbY + 11], [8, orbY]], t.color); pp([[16, orbY - 10], [24, orbY], [16, orbY]], sh(1.35), false);
 } else {
  glow(t.color, 12, () => dc(16, orbY, 7, t.color));
  dot(13.6, orbY - 2.6, 2.4, '#ffffffd9'); if (weapon === 'staffFlame') {
  pp([[16, orbY - 17], [21, orbY - 6], [11, orbY - 6]], EMBER, false);
  } else if (weapon === 'staffBolt') {
  pp([[19, orbY - 14], [12, orbY - 2], [16.5, orbY - 2], [13, orbY + 8],
   [21, orbY - 4], [16.5, orbY - 4]], '#f2d13d', false);
  } else if (weapon === 'staffWave') {
  pen('#bfe9ff', 2.6);
  arc(16, orbY - 8, 8, PI * 1.05, PI * 1.95); stroke();
  }
 }
 break;
 }
 case 'daggers': case 'daggerFlame': {
 pp([[14, -40], [27, -48], [24, -36], [15, -33]], steel); lm(10, -34, 15, -38, 4, wood); if (weapon === 'daggers') {
  pp([[-12, -36], [-24, -30], [-14, -27]], steel); lm(-8, -32, -13, -33, 4, wood);
 } else {
  glow(EMBER, 10, () => pp([[-14, -52], [-8, -38], [-20, -38]], EMBER, false));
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
 pp([[16, -80], [44, -74 + wave], [42, -66 + wave], [16, -68]], sh(1.3), false); dot(27, -67 + wave * 0.6, 4.6, GOLD); break;
 }
 case 'axe': {
 lm(10, -30, 22, -56, 4.2, wood); pp([[18, -62], [34, -58], [32, -42], [20, -46]], steel);
 pp([[18, -62], [26, -60], [24, -47], [20, -46]], steelD, false); break;
 }
 case 'maul': {
 lm(8, -32, 24, -58, 5, wood); save(); C.translate(27, -62); C.rotate(0.5); box(-13, -8, 26, 16, steelD, 1.8);
 rect(-13, -8, 26, 5, '#ffffff40'); restore(); break;
 }
 case 'sling': {
 pen(wood, 2.4);
 arc(14, -52, 11, -0.4, 2.6); stroke(); dc(24, -60 + sway, 4.6, '#9a8f7a'); break;
 }
 case 'pick': {
 lm(10, -30, 18, -56, 4.2, wood); pen(steelD, 4.4);
 arc(18, -52, 14, PI * 1.02, PI * 1.98); stroke(); break;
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
  lm(hx, hy, hx + (hx > 0 ? 11 : -11), hy + i * 6 + 3, 2.6, LILAC);
 }
 break;
 }
 default:break;
}
restore();
}
const HOOD = (cy) => [[-11, cy + 11], [-12, cy - 5], [-3, cy - 15], [7, cy - 13], [12, cy - 3],
 [10, cy + 9], [6, cy + 2], [7, cy - 7], [0, cy - 10], [-6, cy - 6], [-6, cy + 4]];
function drawHead(head, t, side, time) {
const sh = shader(t); const skin = side === 'enemy' ? '#c98a6a' : '#eec39a'; const cy = -52;
const eye = () => dot(5.4, cy - 0.6, 1.5, '#241a10'); // toward facing
if (head === 'skull') {
 dc(1, cy, 9.5, '#e8e0cc'); rect(-4, cy + 6, 11, 6, '#e8e0cc');
 dot(4.5, cy - 1, 3, DARK); dot(-3.5, cy - 1, 2.6, DARK);
 paint(EMBER); disc(4.5, cy - 1, 1.3);
 pen('#17120999', 1.2); for (let i = 0; i < 3; i++) {
 seg(0 + i * 3.4, cy + 7, 0 + i * 3.4, cy + 12);
 }
 return;
}
if (head === 'stone') {
 box(-9, cy - 11, 19, 20, sh(0.85), 1.8);
 rect(-9, cy - 11, 19, 6, sh(1.15)); save(); C.shadowColor = GOLD; C.shadowBlur = 8; rect(2, cy - 3, 6, 3, GOLD); frect(-7, cy - 3, 5, 3); restore();
 rect(-3, cy + 5, 9, 2.6, '#00000080'); return;
}
if (head === 'void') {
 pp([[-11, cy + 10], [-11, cy - 4], [0, cy - 15], [12, cy - 4], [12, cy + 10]],
 sh(0.7)); dot(1, cy + 1, 8, '#0d0a18');
 save(); C.shadowColor = '#b78ef0'; C.shadowBlur = 7; dot(4.6, cy, 1.9, LILAC);
 dot(-2.4, cy, 1.7, LILAC); restore(); return;
}
dc(1, cy, 9, skin); eye();
if (head === 'bare') {
 paint('#3a2a18'); arc(0, cy - 3, 9, PI * 1.02, PI * 1.98); fill();
 paint('#5a321ecc'); begin(); C.ellipse(3, cy + 6.4, 5.4, 3.6, 0, 0, PI); fill(); // beard
 pen('#a03c28e6', 1.6); seg(-5, cy - 6, -1, cy + 1); // scar
} else if (head === 'hood') {
 pp(HOOD(cy),
 sh(0.72)); eye();
} else if (head === 'mask') {
 pp(HOOD(cy),
 sh(0.6)); paint('#e8e0cc'); ell(2.5, cy + 1, 7, 8.4, 0);
 outline(1.4); dot(5.6, cy - 1.6, 1.9, DARK);
 dot(-1.4, cy - 1.6, 1.7, DARK); pen(RED, 1.6);
 seg(5.6, cy + 1, 5.6, cy + 5.4);
} else if (head === 'helm' || head === 'plume' || head === 'tower' || head === 'horns' || head === 'crown') {
 const metal = head === 'crown' ? '#2b2b33' : '#9aa2ab'; paint(metal);
 arc(0, cy - 1, 10, PI * 0.95, PI * 2.05); fill();
 frect(-10, cy - 3, 20, 4.4); pen(OUTLINE, 1.5);
 arc(0, cy - 1, 10, PI * 0.95, PI * 2.05); stroke();
 rect(-2.4, cy - 2, 4.4, 10, shade(metal === '#2b2b33' ? '#4a4a55' : '#c3cad1', 1)); // nose guard
 eye(); if (head === 'plume') {
 pen(t.color, 5); move(9, cy - 9);
 C.quadraticCurveTo(0, cy - 19, -13, cy - 13 + sin(time / 400) * 2); stroke();
 } else if (head === 'tower') {
 for (const bx of [-10, -3.4, 3.4]) box(bx, cy - 17, 5.4, 8, metal, 1.2);
 } else if (head === 'horns' || head === 'crown') {
 for (const sgn of [-1, 1]) {
  pp([[sgn * 8, cy - 8], [sgn * 19, cy - 16], [sgn * 17, cy - 5], [sgn * 9, cy - 2]],
  '#e8dcc0');
 }
 if (head === 'crown') {
  paint(GOLD); pp([[-8, cy - 12], [-8, cy - 20], [-3.6, cy - 14], [0.6, cy - 22],
  [4.6, cy - 14], [9, cy - 20], [9, cy - 12]], GOLD); dot(0.6, cy - 15, 2.2, RED);
 }
 }
} else if (head === 'spiky') {
 pp([[-9, cy - 4], [-11, cy - 15], [-5, cy - 9], [-3, cy - 19], [1.6, cy - 10],
 [6, cy - 18], [8.4, cy - 8], [11, cy - 13], [10, cy - 3]], sh(0.8)); pen(GOLD, 2.4);
 arc(0.6, cy - 3.4, 9.2, PI * 1.08, PI * 1.92); stroke(); dot(8.6, cy - 7.6, 2, '#b78ef0');
} else if (head === 'circlet') {
 paint('#8a5a2b'); arc(-0.6, cy - 2.6, 9.4, PI * 0.92, PI * 2.02); fill();
 frect(-10, cy - 3, 4.6, 13); // hair fall
 pen(GOLD, 2.8); arc(0.6, cy - 3.6, 9.4, PI * 1.1, PI * 1.9); stroke();
 dot(8.8, cy - 6.6, 2.4, GOLD);
} else if (head === 'feather') {
 paint(sh(0.8)); ell(0.6, cy - 8.4, 13, 4.2, -0.1);
 outline(1.4); arc(0.6, cy - 8.6, 8.6, PI, 0); fill();
 pen('#f5f0e1', 3.4); move(-6, cy - 13);
 C.quadraticCurveTo(-16, cy - 22, -20, cy - 30 + sin(time / 450) * 2); stroke();
} else if (head === 'cap') {
 paint(sh(0.78)); arc(0.4, cy - 3.4, 9.6, PI * 0.96, PI * 2.04); fill();
 frect(4, cy - 5.6, 11, 3.6); // brim toward facing
 pen(OUTLINE, 1.3); arc(0.4, cy - 3.4, 9.6, PI * 0.96, PI * 2.04); stroke();
} else if (head === 'antlers') {
 pen('#e8dcc0', 3); for (const sgn of [-1, 1]) {
 move(sgn * 6, cy - 8); C.quadraticCurveTo(sgn * 13, cy - 18, sgn * 12, cy - 27); stroke();
 seg(sgn * 10.4, cy - 17, sgn * 17, cy - 22);
 }
 paint(sh(0.8)); arc(-0.6, cy - 2.6, 9.4, PI * 0.92, PI * 2.02); fill();
 frect(-10.4, cy - 3, 5, 15); eye();
}
}
export function drawCharacter(t, cx, baseY, scale, o = {}) { // draws on C (set by render)
const art = UNIT_ART[t.id] || { body: 'cloak', head: 'hood', weapon: 'daggers' };
const { body, head: hd, weapon: wp, extra: ex } = art;
const side = o.side || 'player'; const facing = o.facing || (side === 'enemy' ? -1 : 1);
const time = o.time || 0; const bob = o.bob || 0; const team = side === 'player' ? GOLD : side === 'escort' ? '#5ad0e6' : RED; save();
if (o.alpha !== undefined) alpha(o.alpha); if (o.plinth !== false) {
 paint('#fff2d114'); ell(cx, baseY - 30 * scale, 24 * scale, 35 * scale, 0); // halo vs dark tiles
 paint('#00000073'); ell(cx, baseY + 3 * scale, 25 * scale, 7.5 * scale, 0);
 paint(side === 'enemy' ? '#4a1d12' : side === 'escort' ? '#17414f' : '#4a3510');
 ell(cx, baseY, 24 * scale, 7 * scale, 0);
 pen(o.ring || team, (o.selected ? 3.8 : 3) * scale); stroke();
 if (side === 'enemy') { pen(RED, 2.4 * scale); poly([[cx, baseY - 13 * scale],
  [cx + 29 * scale, baseY], [cx, baseY + 13 * scale], [cx - 29 * scale, baseY]]); stroke(); }
 else if (side === 'escort') { paint('#5ad0e6'); poly([[cx - 7 * scale, baseY - 15 * scale],
  [cx + 7 * scale, baseY - 15 * scale], [cx, baseY - 5 * scale]]); fill(); }
 if (o.selected) {
 const pulse = 0.55 + 0.45 * sin(time / 240); pen('rgba(255,220,130,' + pulse + ')', 2 * scale);
 begin(); C.ellipse(cx, baseY, (28 + pulse * 3) * scale, 9 * scale, 0, 0, 7); stroke();
 }
}
C.translate(cx, baseY + bob * scale); C.scale(facing * scale, scale); const sh = shader(t);
const bulk = ex === 'bulky' ? 1.16 : ex === 'slim' ? 0.88 : 1;
const weaponHead = () => { drawWeapon(wp, t, o.attack || 0, time); drawHead(hd, t, side, time); };
const belt = (w, y, h, r) => { rect(-w * bulk, y, 2 * w * bulk, h, '#3a2a18'); dot(0, y + h / 2, r, GOLD); };
const shadeSide = (w, top, bottom, left) =>
 pp([[-w * bulk, top], [0, top], [-1, bottom], [-left * bulk, bottom]], dark, false);
// Armor/cloak torso: trapezoid + shadow side + belt.
const torso = (w, bottom, beltW, beltY, beltH, r) => {
 pp([[-w * bulk, -46], [w * bulk, -46], [(w - 2) * bulk, bottom], [-(w - 2) * bulk, bottom]], main);
 shadeSide(w, -46, bottom, w - 2); belt(beltW, beltY, beltH, r); };
const arm = (x0, x1, y1, col) => { lm(x0 * bulk, -43, x1, y1, 6, col); dc(x1, y1 + 1, 3.2, '#eec39a'); };
const walkSwing = o.walk !== null && o.walk !== undefined ? sin(o.walk) : 0;
const main = t.color, dark = sh(0.62), light = sh(1.28); if (body === 'beast') {
 const legSwing = walkSwing * 5; for (const [lx, ph] of [[-13, 1], [11, -1]]) {
 lm(lx, -14, lx + legSwing * ph, -1, 5, dark); lm(lx + 5, -14, lx + 5 - legSwing * ph, -1, 5, sh(0.5));
 }
 pen(dark, 4.4); move(-19, -26);
 C.quadraticCurveTo(-30, -34 + sin(time / 300) * 3, -27, -44); stroke(); paint(main);
 ell(-1, -24, 21, 11.5, -0.06);
 outline(1.8); paint(sh(0.78));
 begin(); C.ellipse(-2, -18.4, 16, 6, 0, 0, PI); fill(); pen('#f2762ed9', 1.8);
 move(-12, -28); line(-5, -23); line(-9, -18); stroke();
 seg(2, -30, 7, -24); dc(17, -33, 9.4, main);
 pp([[22, -38], [34, -33], [33, -27], [22, -27]], sh(0.85)); dot(33, -31.4, 2.2, DARK);
 pp([[28, -27], [31, -27], [29.4, -21]], '#f5f0e1', false); // fang
 pp([[11, -40], [9, -52], [17, -43]], dark); pp([[19, -42], [21, -53], [25, -42]], dark);
 glow(EMBER, 7, () => dot(20.4, -35, 2, EMBER));
 pen(RED, 3.6); arc(12.4, -29, 8.6, 0.5, 2.4); stroke();
} else if (body === 'ghost') {
 const sway = sin(time / 500) * 2; alpha(C.globalAlpha * 0.92); pp([[-14, -44], [14, -44], [16 + sway, -8], [9, -15], [3, -6], [-3, -14],
 [-9, -6], [-15 + sway, -12]], sh(1.15)); pp([[-14, -44], [0, -44], [-2, -10], [-9, -6], [-15 + sway, -12]],
 sh(0.85), false); lm(11, -38, 19, -36, 6, sh(1.05)); lm(-11, -38, -18, -32, 6, sh(0.95));
 weaponHead();
} else if (body === 'stone') {
 lm(-8, -16, -9 + walkSwing * 2, -1, 10, dark); lm(8, -16, 9 - walkSwing * 2, -1, 10, sh(0.72));
 box(-17, -46, 34, 32, main, 2);
 rect(-17, -46, 34, 8, light); rect(-17, -24, 34, 10, dark);
 rect(-3, -46, 6, 32, GOLD); dc(0, -30, 4.6, GOLD); pen('#00000066', 1.6);
 move(-14, -36); line(-7, -29); line(-12, -22); stroke();
 lm(15, -42, 21, -34, 11, sh(0.8)); lm(-15, -42, -20, -30, 11, sh(0.68));
 weaponHead();
} else {
 const cloakCol = side === 'escort' ? '#2e7a8a' : dark;
 if (body === 'cloak' || ex === 'cape' || ex === 'tornCloak' || ex === 'fur') {
 const hem = ex === 'tornCloak'
  ? [[-13, -46], [-19, -6], [-12, -13], [-6, -4], [-2, -12], [3, -44]]
  : [[-13, -46], [-20, -4], [-8, -2], [0, -44]]; pp(hem, ex === 'fur' ? '#5a4030' : cloakCol);
 pen(team, 2); seg(-19, -6, -8, -3.4);
 }
 if (ex === 'pack') {
 box(-19, -44, 10, 17, '#7a5a34'); dot(-14, -35.4, 2.6, GOLD);
 }
 if (ex === 'quiver') {
 save(); C.translate(-13, -40); C.rotate(0.35); box(-3.4, -8, 7, 19, '#6e4a26', 1.3); for (const qx of [-1.6, 1.6]) {
  lm(qx, -8, qx, -17, 2, '#cfd6dd'); pp([[qx - 2.6, -17], [qx + 2.6, -17], [qx, -12]], RED, false);
 }
 restore();
 }
 if (body === 'robe') {
 pp([[-11 * bulk, -40], [11 * bulk, -40], [15 * bulk, -2], [6, -5], [0, -1.6],
  [-6, -5], [-15 * bulk, -2]], main); shadeSide(11, -40, -2, 15);
 pen(ex === 'emberTrim' ? EMBER
  : ex === 'waveTrim' ? '#bfe9ff' : GOLD, 2.2);
 seg(-13.6 * bulk, -6, 13.6 * bulk, -6); if (ex === 'stones') {
  for (const [sx, sy] of [[-8, -16], [7, -22], [0, -10]]) dot(sx, sy, 2.8, '#c98a4b');
 }
 } else {
 const legCol = body === 'armor' ? sh(0.55) : '#4a3a28'; lm(-5.4, -22, -6.4 + walkSwing * 5, -2, 6.4, legCol);
 lm(5.4, -22, 6.4 - walkSwing * 5, -2, 6.4, shade(legCol === '#4a3a28' ? '#5a4630' : t.color, 0.72));
 rect(-10 + walkSwing * 5, -4.4, 9, 4.2, '#2e2114'); frect(2 - walkSwing * 5, -4.4, 9, 4.2);
 }
 if (body === 'armor') {
 torso(12, -22, 10, -26, 4.6, 2.8); pen('#ffffff59', 2);
 seg(-9 * bulk, -43, 9 * bulk, -43); dc(-12.4 * bulk, -45, 6.4, light); // pauldrons
 dc(12.4 * bulk, -45, 6.4, sh(1.12)); if (ex === 'spikes') {
  for (const sgn of [-1, 1])
  pp([[sgn * 10, -50], [sgn * 19, -58], [sgn * 17, -44]], '#3a3a42');
 }
 pp([[-10 * bulk, -22], [-1, -22], [-3, -13], [-9 * bulk, -14]], dark);
 pp([[1, -22], [10 * bulk, -22], [9 * bulk, -14], [3, -13]], sh(0.75));
 } else if (body === 'robe') {
 pp([[-11 * bulk, -46], [11 * bulk, -46], [11 * bulk, -36], [-11 * bulk, -36]], light); pen(GOLD, 2.4);
 move(-8, -46); line(0, -38); line(8, -46); stroke();
 belt(11, -38.4, 4, 2.8);
 } else { // cloak body: tunic + chest strap
 torso(11, -21, 9.4, -25.4, 4.4, 2.7); pen('#3a2a18', 4.4);
 seg(-9 * bulk, -44, 8 * bulk, -27);
 if (ex === 'fur') {
  paint('#6e5138'); ell(0, -45, 13, 6, 0);
  outline(1.4);
 }
 }
 arm(-10.4, -14 - walkSwing * 3, -29, body === 'robe' ? dark : sh(0.8));
 arm(10.4, 14 + (o.attack || 0) * 5, -35, sh(0.9)); if (side === 'escort') {
 save(); C.translate(-13, -30); C.rotate(-0.16); rect(-6, -8, 13, 16, '#7a2e1e');
 pen(GOLD, 1.8); srect(-6, -8, 13, 16); rect(-1.4, -8, 2.8, 16, GOLD); restore();
 }
 weaponHead(); if (ex === 'halo') {
 pen('rgba(255,230,160,' + (0.65 + 0.3 * sin(time / 420)) + ')', 2.6);
 begin(); C.ellipse(0.6, -66 + sin(time / 500) * 1.6, 9.4, 3.4, 0, 0, 7); stroke();
 }
}
restore(); if (o.flash > 0) {
 save(); alpha(min(0.75, o.flash)); paint('#ffffff');
 ell(cx, baseY - 30 * scale, 19 * scale, 32 * scale, 0); restore();
}
if (o.dim) {
 save(); paint('#0a08056b');
 ell(cx, baseY - 28 * scale, 21 * scale, 33 * scale, 0); restore();
}
if (o.badge !== false) {
 const bx = cx + 21 * scale, by = baseY - 3 * scale; dc(bx, by, 9.4 * scale, DARK);
 pen(team, 1.8 * scale); ring(bx, by, 9.4 * scale);
 drawGlyph(t.shape, bx, by, 13.4 * scale, t.color);
}
}
// ---- units on the board, overlays, price chips ----
function drawUnit(G, unit, time) {
const t = typeOf(unit); const off = G.animOffsets.get(unit.id) || { x: 0, y: 0 };
const c = tc(unit.x, unit.y); const cx = c.x + off.x, baseY = c.y + 26 + off.y; const moving = G.animOffsets.has(unit.id) && off.path;
const bob = G.reducedMotion ? 0 : moving ? -abs(sin(time / 90 + unit.id)) * 3
 : sin(time / 460 + unit.id * 1.7) * 1.7; const flashAt = G.flash && G.flash.get(unit.id);
const flash = flashAt && time - flashAt < 240 ? 0.75 * (1 - (time - flashAt) / 240) : 0;
const hovered = G.hoverTile && G.hoverTile.x === unit.x && G.hoverTile.y === unit.y; drawCharacter(t, cx, baseY, 0.98, {
 side:unit.side, time, bob,
 facing:(G.facing && G.facing.get(unit.id)) || (unit.side === 'enemy' ? -1 : 1),
 walk:moving && !G.reducedMotion ? time / 95 + unit.id : null,
 attack:off.lunge ? sin(min(1, (time - off.born) / off.dur) * PI) : 0,
 flash,  selected:G.selectedId === unit.id,
 ring:hovered && G.selectedId !== unit.id ? '#ffffff' : undefined,
 dim:unit.ap === 0 && unit.side === 'player' && G.battle && !G.battle.result &&
 G.battle.phase === 'player',
}); const bw = 52, bx = cx - bw / 2, by = baseY + 6; paint('#0a0805e0');
rr(bx - 1.5, by - 1.5, bw + 3, 13, 5); fill(); const frac = max(0, unit.hp / unit.maxHp);
rrBox(bx, by, bw, 10, 4, '#3a2f1e'); paint(frac > 0.5 ? GREEN : frac > 0.25 ? GOLD : RED);
if (frac > 0) { rr(bx, by, max(9, bw * frac), 10, 4); fill(); }
ctext(unit.hp + '/' + unit.maxHp, cx, by + 5.4, 10.5, '#fff'); if (unit.side === 'player') {
 for (let i = 0; i < 2; i++) {
 paint(i < unit.ap ? GOLD : '#4a3a26'); disc(cx - 9 + i * 18, by + 19, 4.2);
 outline(1);
 }
}
if (unit.shield > 0) chip(cx + 27, baseY - 62, 'SH ' + unit.shield, BLUE, 11);
if (unit.slow > 0) chip(cx - 27, baseY - 62, 'SLOW', BLUE, 10);
if (unit.side === 'escort') chip(cx, baseY - 76, 'AUDITOR', '#5ad0e6', 10.5);
}
function chip(cx, cy, label, color, size = 13) {
C.font = font(800, size); const w = C.measureText(label).width + 18;
cx = max(BX + w / 2, min(BX + BOARD.w - w / 2, cx)); cy = max(BY + 16, cy); // stay on board
rrBox(cx - w / 2, cy - size * 0.82, w, size * 1.64, 7, '#100b06eb', color, 1.8);
ctext(label, cx, cy + 0.5, size, color); return w;
}
// Chip on the arrow between two tiles: clear of both units' heads.
const midChip = (a, b, dy, label, col, size) => chip((a.x + b.x) / 2, min(a.y, b.y) + dy, label, col, size);
function tileRect(x, y, fill, stroke, lw = 2) {
const px = BX + x * TILE, py = BY + y * TILE;
if (fill) { rect(px + 2.5, py + 2.5, TILE - 5, TILE - 5, fill); }
if (stroke) {
 pen(stroke, lw); srect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
}
}
function cornerBrackets(x, y, color, inset = 1.5, len = 15) {
const px = BX + x * TILE + inset, py = BY + y * TILE + inset;
const s = TILE - inset * 2; pen(color, 3.2);
for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
 move(px + sx * s + dx * len, py + sy * s); line(px + sx * s, py + sy * s);
 line(px + sx * s, py + sy * s + dy * len); stroke();
}
}
export function objectiveLine(state) {
const b = state.battle; const foes = aliveUnits(state, 'enemy').length;
return { rout: 'Rout all foes (' + foes + ' left)', seize: 'Seize the GATE (or rout all foes)',
 defend: 'Defend the SHRINE — turn ' + state.turn + '/' + b.turns,
 escort: 'Escort the Auditor to the EXIT' }[b.objective] ||
 'Survive — turn ' + state.turn + '/' + b.turns;
}
function hoverRect(x, y, hover, fill, fillHover, stroke, strokeHover) {
 const isHover = hover && hover.x === x && hover.y === y;
 tileRect(x, y, isHover ? fillHover : fill, isHover ? strokeHover : stroke, isHover ? 2.6 : 1.5);
 return isHover;
}
function drawOverlays(G, selected, time) {
const state = G.battle; const hover = G.hoverTile; const active = state.phase === 'player' && !G.busy && !state.result;
 const objKind = { seize: 'gate', defend: 'shrine', escort: 'exit' }[state.battle.objective];
 if (objKind && !state.result) for (const t of objectiveTiles(state, objKind)) {
  const c = tc(t.x, t.y), pulse = G.reducedMotion ? 0.5 : 0.5 + 0.5 * sin(time / 320);
  save(); alpha(0.55 + pulse * 0.45);
  cornerBrackets(t.x, t.y, GOLD, 3, 13); pen(GOLD, 3);
  ring(c.x, c.y, 22 + pulse * 4); paint(GOLD);
  poly([[c.x - 9, c.y - 33], [c.x + 9, c.y - 33], [c.x, c.y - 21]]); fill();
  outline(1.4); restore(); }
if (selected && selected.side === 'player' && active && selected.ap >= 1) {
 if (G.mode === 'move' || G.mode === 'attack') {
 eachTile((x, y) => {
  const d = abs(x - selected.x) + abs(y - selected.y); if (d < selected.rMin || d > selected.rMax) return;
  if (d > 1 && !hasLos(state, selected, { x, y })) return; tileRect(x, y, G.mode === 'attack' ? '#e63b2e33' : null,
  '#ff5a468c', 1.8);
 });
 if (G.mode === 'move') {
  for (const tile of moveRange(state, selected).values()) {
  const isHover = hoverRect(tile.x, tile.y, hover, '#3e9be657', '#3e9be68c', '#78bef580', '#bfe2ff');
  const c = tc(tile.x, tile.y); paint('#dcf2ffe6'); disc(c.x, c.y + 24, 3.6);
  if (isHover) chip(c.x, c.y - 34, 'MOVE ' + tile.cost, '#bfe2ff', 12.5);
  }
 }
 for (const foe of state.units) {
  if (!foe.alive || foe.side !== 'enemy' || !canAttack(state, selected, foe)) continue; tileRect(foe.x, foe.y, '#e63b2e29', RED, 3);
 }
}
 if (G.mode === 'ability') {
 const ab = typeOf(selected).ability; for (const tile of abilityTargets(state, selected)) {
  const isHover = hoverRect(tile.x, tile.y, hover, '#b78ef052', '#b78ef08c', '#b78ef099', '#e9dcff');
  if (isHover && ab) {
  const c = tc(tile.x, tile.y); chip(c.x, c.y - 34, ab.name.toUpperCase() + '  -' + abilityCost(state, selected),
   LILAC, 12.5);
  }
 }
 }
}
if (G.mode.startsWith('reshape:') && active) {
 const rid = G.mode.split(':')[1]; const reshape = RESHAPES.find((r) => r.id === rid);
 eachTile((x, y) => {
 if (!canReshape(state, rid, x, y)) return; const isHover = hover && hover.x === x && hover.y === y;
 tileRect(x, y, isHover ? '#e8b34b6b' : '#e8b34b29',
  isHover ? GOLD : '#e8b34b66', isHover ? 3 : 1.4); if (!isHover) cornerBrackets(x, y, '#e8b34ba6', 5, 10);
 });
 if (hover && hover.x >= 0 && hover.x < GRID_W && hover.y >= 0 && hover.y < GRID_H) {
 const c = tc(hover.x, hover.y); if (canReshape(state, rid, hover.x, hover.y)) {
  chip(c.x, c.y - 34, reshape.name + '  -' + reshapeCost(state, rid) + ' MOMENTUM', GOLD, 14);
  save(); alpha(0.85); const ghost = rid === 'raise' ? 'wall' : rid === 'flood' ? 'water' : 'fire';
  C.translate(c.x, c.y + 8); C.scale(0.62, 0.62); C.translate(-c.x, -c.y); drawTerrainGhost(ghost, hover.x, hover.y, time); restore();
 } else if (!unitAt(state, hover.x, hover.y)) {
  chip(c.x, c.y - 34, 'CANNOT ' + reshape.name + ' HERE', BLUSH, 12);
 }
 }
}
if (G.stagedChip) {
 const c = tc(G.stagedChip.x, G.stagedChip.y); chip(c.x, c.y + 30, G.stagedChip.text, GOLD, 13.5);
}
if (selected) cornerBrackets(selected.x, selected.y, GOLD, 1.5, 16); const cursor = G.cursor || hover;
if (cursor && cursor.x >= 0 && cursor.x < GRID_W && cursor.y >= 0 && cursor.y < GRID_H &&
 !(selected && cursor.x === selected.x && cursor.y === selected.y)) {
 cornerBrackets(cursor.x, cursor.y, '#ffffffe6', 1.5, 14);
}
}
function drawTerrainGhost(t, gx, gy, time) {
save(); begin(); C.rect(BX + gx * TILE + 3, BY + gy * TILE + 3,
 TILE - 6, TILE - 6); C.clip(); drawTerrain(t, gx, gy, time); restore();
}
function drawTargetPreview(G, selected, time) {
 const state=G.battle, hover=G.hoverTile; if(!selected || selected.side!=='player' || state.phase!=='player' || G.busy || state.result) return;
 if(selected.ap<1 || (G.mode!=='move' && G.mode!=='attack')) return; for(const foe of state.units){
  if(!foe.alive || foe.side!=='enemy' || !canAttack(state,selected,foe)) continue; const isHover=hover && hover.x===foe.x && hover.y===foe.y;
  if(G.mode==='attack' || isHover){
   const p=attackPreview(state,selected,foe), c=tc(foe.x,foe.y);
   midChip(tc(selected.x,selected.y),c,-58,p.hit+'% · '+p.dmg+' DMG'+(p.lethal?' · KILL +2':'')+
    (p.counter?' · CTR '+p.counter.dmg:''),p.lethal?GOLD:BLUSH,13);
  }
 }
 const hoverFoe=hover?unitAt(state,hover.x,hover.y):null;
 if(hoverFoe && hoverFoe.side==='enemy' && canAttack(state,selected,hoverFoe))
  curvedArrow(G,tc(selected.x,selected.y),tc(hoverFoe.x,hoverFoe.y),GOLD,3.6,1,time);
}
function curvedArrow(G,a,b,col,w,al,time){ // dashed telegraph arrow, tile center to tile center
 const mx=(a.x+b.x)/2, my=min(a.y,b.y)-56-abs(b.x-a.x)*0.1; save(); alpha(al);
 pen(col,w); C.lineCap='round'; dash([8,6]); C.lineDashOffset=G.reducedMotion?0:-time/36;
 C.shadowColor=col; C.shadowBlur=al>0.9?8:0; move(a.x,a.y-46);
 C.quadraticCurveTo(mx,my,b.x,b.y-46); stroke(); dash([]);
 const ang=atan2(b.y-46-my,b.x-mx); paint(col);
 poly([[b.x,b.y-44],[b.x-cos(ang-0.45)*16,b.y-44-sin(ang-0.45)*16],
  [b.x-cos(ang+0.45)*16,b.y-44-sin(ang+0.45)*16]]); fill(); restore();
}
// Special badge: kind picks its tile corner, so two never overlap.
const SPECIAL_ICON = { ignite: ['flame', EMBER, 25, -25], flood: ['drop', BLUE, -25, -25],
 raise: ['tower', '#cfd6dd', 25, 25], heal: ['cross', GREEN, -25, 25] };
const SPECIAL_LABEL = { ignite: 'IGNITE!', flood: 'FLOOD!', raise: 'RAISE WALL', heal: 'HEAL +8' };
function specialBadge(special, focus, ringTile = true) {
 const [shape, color, dx, dy] = SPECIAL_ICON[special.kind];
 const c = tc(special.tx, special.ty), x = c.x + dx, y = c.y + dy;
 save(); if (!focus) alpha(0.85);
 if (ringTile) { pen(color, 2); dash([5, 4]); ring(c.x, c.y, 30); dash([]); }
 discRing(x, y, 13, '#120c06f2', color, 2.2);
 drawGlyph(shape, x, y, 17, color); restore();
 if (focus) chip(c.x, c.y - 52, SPECIAL_LABEL[special.kind], color, 12.5);
}
function drawIntents(G, time) { // telegraphed foe attacks + specials + shrine rush
 const state = G.battle; if (state.phase !== 'player' || G.busy || state.result) return;
 const hoverId = G.hoverTile ? unitAt(state, G.hoverTile.x, G.hoverTile.y)?.id : null;
 const ringed = new Set(); // one dashed ring per special tile
 for (const it of forecastIntents(state)) {
  const foe = byId(state, it.unitId); if (!foe) continue;
  const focus = it.unitId === hoverId || it.unitId === G.selectedId;
  if (it.special) {
   const k = it.special.tx + ',' + it.special.ty;
   const [glyph, col, dx, dy] = SPECIAL_ICON[it.special.kind];
   const fc = tc(foe.x, foe.y), bc = tc(it.special.tx, it.special.ty);
   save(); alpha(focus ? 0.95 : 0.45); pen(col, focus ? 2.6 : 1.8);
   dash(focus ? [] : [4, 5]); seg(fc.x, fc.y - 34, bc.x + dx, bc.y + dy); restore();
   specialBadge(it.special, focus, !ringed.has(k)); ringed.add(k);
  }
  if (it.kind !== 'attack' && it.kind !== 'shrine' && !focus) continue;
  const b = tc(it.tx, it.ty);
  curvedArrow(G, tc(foe.x, foe.y), b, it.kind === 'shrine' ? GOLD : RED,
   focus ? 3.4 : 2.2, focus ? 0.95 : 0.4, time);
  // Intent chip on its arrow midpoint, above the preview chip's lane.
  if (focus || it.lethal) midChip(tc(foe.x, foe.y), b, -84, it.kind === 'shrine' ? 'SHRINE!' :
   '!' + (it.lethal ? ' LETHAL ' : ' ~') + it.dmg + ' DMG', it.lethal ? GOLD : BLUSH, 12.5);
 }
}
// ---- battle effects: flips, deaths, projectiles, rings ----
const ageOf = (fx, dur, time) => (time - fx.born) / dur; // 0..1 over the effect
const ageIn = (fx, dur, time) => { const a = ageOf(fx, dur, time); return a >= 0 && a <= 1 ? a : -1; };
function drawFx(G, time) {
for (const fx of G.tileFx || []) {
 const age = ageIn(fx, 620, time); if (age < 0) continue; const c = tc(fx.x, fx.y);
 const col = fx.kind === 'flood' ? '#7cc4ee' : fx.kind === 'ignite' ? EMBER : '#cfd6dd'; save();
 alpha(1 - age); paint(col); const flip = abs(cos(age * PI));
 frect(c.x - 34 * flip, c.y - 34, 68 * flip, 68); alpha((1 - age) * 0.9); pen(col, 3.4);
 ring(c.x, c.y, 14 + age * 52); for (let i = 0; i < 7; i++) {
 const a = i / 7 * PI * 2 + fx.x; paint(col); disc(c.x + cos(a) * (10 + age * 40), c.y + sin(a) * (10 + age * 40) - age * 18,
  2.6);
 }
 restore();
}
for (const fx of G.deathFx || []) {
 const age = ageIn(fx, 780, time); if (age < 0) continue; const c = tc(fx.x, fx.y);
 drawCharacter(typeOf(fx), c.x, c.y + 26 - age * 14, 0.98, {
 side:fx.side, time, facing: fx.facing, alpha: (1 - age) * 0.9, plinth: false, badge: false }); save(); for (let i = 0; i < 9; i++) {
 const px = c.x + (hash(i, fx.x * 3) - 0.5) * 52; const py = c.y + 20 - age * (46 + hash(fx.y, i) * 40);
 alpha(1 - age); paint(i % 3 ? EMBER : GOLD); disc(px, py, 2.4);
 }
 restore();
}
for (const p of G.projectiles || []) {
 const age = ageIn(p, p.dur, time); if (age < 0) continue; const x = p.x0 + (p.x1 - p.x0) * age;
 const y = p.y0 + (p.y1 - p.y0) * age - sin(age * PI) * p.arc;
 const ang = atan2((p.y1 - p.y0) - cos(age * PI) * p.arc * PI / max(1, abs(p.x1 - p.x0)) * sign(p.x1 - p.x0 || 1), p.x1 - p.x0);
 save(); C.translate(x, y); if (p.kind === 'arrow' || p.kind === 'bolt') {
 C.rotate(ang); pen('#e8dcc0', 2.6);
 seg(-13, 0, 9, 0); paint('#cfd6dd');
 poly([[9, -3.4], [16, 0], [9, 3.4]]); fill(); paint(p.color);
 move(-13, 0); line(-19, -4.6); line(-17, 0); line(-19, 4.6); fillPath();
 } else if (p.kind === 'stone') {
 dc(0, 0, 5, '#9a8f7a');
 } else {
 C.shadowColor = p.color; C.shadowBlur = 14; dot(0, 0, p.kind === 'flame' ? 7.4 : 6, p.color);
 dot(-2, -2, 2.4, '#ffffffe6'); alpha(0.4); dot(-(p.x1 - p.x0) * 0.03, 2, 4.4, p.color);
 }
 restore();
}
for (const s of G.slashes || []) {
 const age = ageIn(s, 300, time); if (age < 0) continue; save(); alpha(1 - age);
 pen(s.color, 5 - age * 2.4); C.shadowColor = s.color; C.shadowBlur = 9; begin();
 C.arc(s.x, s.y, 30, s.dir > 0 ? -1.9 + age * 2.2 : PI + 1.9 - age * 2.2,
 s.dir > 0 ? -0.7 + age * 2.2 : PI + 0.7 - age * 2.2, s.dir < 0); stroke(); restore();
}
for (const b of G.bolts || []) {
 const age = ageIn(b, 340, time); if (age < 0) continue; save(); alpha(1 - age);
 pen(b.color, 3.2); C.shadowColor = b.color; C.shadowBlur = 12; begin();
 b.pts.forEach((pt, i) => i ? line(pt.x, pt.y) : C.moveTo(pt.x, pt.y)); stroke();
 pen('#ffffffd9', 1.3); stroke(); restore();
}
for (const r of G.rings || []) {
 const age = ageIn(r, 560, time); if (age < 0) continue; save(); alpha((1 - age) * 0.9);
 pen(r.color, 4 - age * 2); ring(r.x, r.y, 12 + age * r.maxR);
 ring(r.x, r.y, 6 + age * r.maxR * 0.62); restore();
}
}
// ---- battle screen ----
function drawBattle(G, time) {
const state = G.battle; topBar(G, state.battle.name); save(); if (G.shakeUntil && time < G.shakeUntil && !G.reducedMotion) {
 const left = (G.shakeUntil - time) / 320; const mag = (G.shakeMag || 5) * left;
 C.translate(sin(time / 17) * mag, cos(time / 23) * mag * 0.7);
}
rrBox(BX - 6, BY - 6, BOARD.w + 12, BOARD.h + 12, 12, '#120e09', LINE, 2);
eachTile((x, y) => drawTerrain(terrainAt(state, x, y), x, y, time)); for (let x = 0; x < GRID_W; x++)
 ctext('ABCDEFGHJK'[x], BX + x * TILE + 10, BY + 11, 10, '#f5ecd773', 700);
for (let y = 0; y < GRID_H; y++)
 ctext((y + 1) + '', BX + 9, BY + y * TILE + TILE - 9, 10, '#f5ecd773', 700);
const selected = state.units.find((u) => u.id === G.selectedId && u.alive); drawOverlays(G, selected, time);
const units = aliveUnits(state).sort((a, b) => a.y - b.y);
for (const unit of units) drawUnit(G, unit, time);
// +HIT over occupants.
for (const unit of units) if (terrainAt(state, unit.x, unit.y) === 'high') highTag(unit.x, unit.y);
drawIntents(G, time);
drawTargetPreview(G, selected, time); drawFx(G, time);
drawBannerAndFloats(G, time); restore(); drawRail(G, selected, time);
drawActionBar(G, selected); if (G.screen === 'settlement') drawSettlement(G);
}
// First-battle coaching from live state.
export function tutorialHint(state, battleIndex) {
 if (battleIndex !== 0 || !state || state.result || state.phase !== 'player') return '';
 const allies = aliveUnits(state, 'player');
 if (allies.length && allies.every((u) => u.ap === 0))
  return 'Hint: every ally has acted — END TURN (bottom right).';
 if (state.turn === 1 && state.reshapesThisTurn === 0 &&
  allies.every((u) => u.ap === 2))
  return 'Hint: blue tiles = move (1 AP). Hover a foe to preview hit and damage before you commit.';
 if (state.reshapesThisTurn === 0 && state.momentum >= 2 && state.turn <= 2)
  return 'Hint: spend Momentum below — IGNITE -2, FLOOD / RAISE -3 redraw the field. Red arrows forecast foe attacks; wall or flood to break them.';
 return '';
}
// ---- info rail: Momentum, unit, preview/intent, log ----
function drawRail(G, selected, time) {
const state = G.battle, rw = RAIL_W - 32; let y = BY;
const railPanel = (h) => panel(RAIL_X, y, RAIL_W, h); railPanel(108);
head('MOMENTUM', RX, y + 20, 14, DIM); for (let i = 0; i < state.cap; i++) {
 const px = RAIL_X + 24 + i * 26;
 paint(i < state.momentum ? GOLD : '#3a2f1e'); disc(px, y + 48, 10);
 if (i < state.momentum) { paint('#7a4a1a'); disc(px, y + 48, 4.5); }
}
text(state.momentum + '/' + state.cap, RAIL_X + RAIL_W - 16, y + 48, 22, GOLD, 'right', 800);
lt('Turn ' + state.turn + ' · Par ' + state.battle.par +
 (state.turn <= state.battle.par ? ' (under par)' : ' (+' + (state.turn - state.battle.par) + ' over)'),
 RX, y + 78, 15, state.turn <= state.battle.par ? GREEN : EMBER);
text(objectiveLine(state), RX, y + 97, 14.5); y += 118; railPanel(178); if (selected) {
 const t = typeOf(selected); rrBox(RAIL_X + 12, y + 12, 86, 118, 9, '#241a10');
 pen(LINE, 1.4); stroke(); save();
 rr(RAIL_X + 12, y + 12, 86, 118, 9); C.clip(); drawCharacter(t, RAIL_X + 55, y + 122, 1.28, {
 side:selected.side, time, facing: 1,  bob:bob(G, time, selected.id, 1.6) }); restore();
 head(t.name + (selected.side === 'enemy' ? ' (foe)' : selected.side === 'escort' ? ' (escort)' : ''),
 RX + 96, y + 30, 21, INK);
 text('HP ' + selected.hp + '/' + selected.maxHp + ' · ATK ' + selected.atk + ' · DEF ' + selected.def,
 RX + 96, y + 56, 15, DIM); text('MOVE ' + selected.move + ' · RANGE ' + selected.rMin + '-' + selected.rMax +
 (selected.side === 'player' ? ' · AP ' + selected.ap + '/2' : ''),
 RX + 96, y + 78, 15, DIM); const terr = terrainAt(state, selected.x, selected.y);
 wrap('On ' + TERRAIN[terr].name + (terr === 'forest' ? ' (-20% to be hit)' :
 terr === 'high' ? ' (+10% hit, +1 dmg)' : terr === 'water' ? ' (+40% to be hit, slow)' :
 terr === 'ley' ? ' (+Momentum each turn)' : terr === 'fire' ? ' (burns 3/turn)' : ''),
 RX + 96, y + 100, RAIL_W - 128, 14, GOLD, 17);
 // Battle stats include relic buffs; the codex lists base stats.
 const buffs = [[selected.maxHp - t.hp, 'HP'], [selected.atk - t.atk, 'ATK'],
  [selected.def - t.def, 'DEF'], [selected.move - t.move, 'MOVE']]
  .filter(([d]) => d > 0).map(([d, k]) => '+' + d + ' ' + k);
 text(buffs.length ? 'Relics: ' + buffs.join(' · ') + ' — codex = base'
  : 'Base stats — codex = base', RX + 96, y + 121, 12.5, GOLD);
 if (t.ability) {
 lt(t.ability.name + ' — ' + abilityCost(state, selected) + ' Momentum',
  RX, y + 142, 15.5, LILAC); wrap(t.ability.desc, RX, y + 162, rw, 13.5, DIM, 16);
 } else if (t.ai) {
 wrap(t.codex, RX, y + 146, rw, 13.5, DIM, 17);
 }
} else {
 lt('Select a unit', RX, y + 30, 19, INK);
 wrap('Click a gold-ringed ally. Blue = movement, red diamond = weapon range. ' +
 'Hover a foe for the preview, or spend Momentum below to redraw the field.',
 RX, y + 60, rw, 14.5, DIM, 20);
}
y += 188; const hoverFoe = G.hoverTile ? unitAt(state, G.hoverTile.x, G.hoverTile.y) : null; railPanel(104);
if (selected && hoverFoe && hoverFoe.side === 'enemy' && canAttack(state, selected, hoverFoe)) {
 const pv = attackPreview(state, selected, hoverFoe); head('ATTACK PREVIEW', RX, y + 20, 13, DIM);
 lt(pv.hit + '% hit · ' + pv.dmg + ' damage' + (pv.lethal ? ' · KILL +2 Momentum' : ''),
 RX, y + 46, 18, pv.lethal ? GOLD : INK, 800);
 text(pv.counter ? 'Counter: ' + pv.counter.hit + '% for ' + pv.counter.dmg + ' damage'
 : 'No counterattack', RX, y + 72, 15, pv.counter ? EMBER : GREEN);
 text('Click the foe to confirm. Esc cancels.', RX, y + 92, 12.5, DIM);
} else if ((hoverFoe || (selected && selected.side === 'enemy'))) {
 const foe = hoverFoe && hoverFoe.side === 'enemy' ? hoverFoe : selected;
 const it = forecastIntents(state).find((i) => i.unitId === foe.id);
 head('FOE INTENT — ' + typeOf(foe).name.toUpperCase(), RX, y + 20, 13, BLUSH);
 const tgt = it && it.targetId ? byId(state, it.targetId) : null;
 const sp = it && it.special;
 const spTgt = sp && sp.targetId ? byId(state, sp.targetId) : null;
 const tileName = sp ? 'ABCDEFGHJK'[sp.tx] + (sp.ty + 1) : '';
 const specialText = !sp ? '' : sp.kind === 'heal'
  ? 'First: mend ' + (spTgt ? typeOf(spTgt).name : 'an ally') + ' +' + sp.amount + ' HP. '
  : 'First: ' + sp.kind.toUpperCase() + ' tile ' + tileName + '. ';
 wrap(!it ? 'No plan yet.' : specialText + (it.kind === 'attack' ? 'Then strike ' +
  (tgt ? typeOf(tgt).name : 'your squad') + ' for ~' + it.dmg + ' (' + it.hit + '% hit)' +
  (it.lethal ? ' — LETHAL. Move, wall or flood first!' : '.')
  : it.kind === 'shrine' ? 'Next phase: rush the SHRINE. Stand on its tiles to block it.'
  : it.kind === 'hold' ? (sp ? 'Then hold its post.' : 'Next phase: hold its post. It will not chase you.')
  : sp ? 'Then advance (special spends its attack).'
  : 'Next phase: advance toward your squad. Red arrows forecast every foe attack.'),
  RX, y + 46, rw, 14.5, INK, 19);
 text('Forecast from foe AI — reshape to break it.', RX, y + 92, 12.5, DIM);
} else {
 head('TURN ORDER', RX, y + 20, 13, DIM); const order = [...aliveUnits(state)]
 .sort((a, b) => (a.side === 'enemy') - (b.side === 'enemy') || b.move - a.move); order.slice(0, 12).forEach((u, i) => {
 const cx = RAIL_X + 28 + i * 37; drawCharacter(typeOf(u), cx, y + 76, 0.56, {
  side:u.side, time, badge: false,
  dim:u.side === 'player' && u.ap === 0 && state.phase === 'player' });
 }); text(state.phase === 'player' ? 'Your phase — foes act after End Turn' : 'Enemy phase…',
 RX, y + 93, 13, DIM);
}
y += 114; railPanel(BY + BOARD.h - y); head('LEDGER LOG', RX, y + 18, 13, DIM);
 const hint = tutorialHint(state, G.battleIndex); let logY = y + 42;
 if (hint) logY = wrap(hint, RX, logY, rw, 13.5, GOLD, 17) + 2;
button(G, RAIL_X + RAIL_W - 100, y + 6, 84, 24, 'UNDO MOVE', 'undo',
 { size: 12, disabled: !G.undo || G.busy || !!state.result, color: GOLD });
 if ((state.stale || 0) >= 3) button(G, RAIL_X + RAIL_W - 196, y + 6, 88, 24,
  'SURRENDER', 'surrender', { size: 12, color: BLUSH });
 const lines = state.log.slice(hint ? -4 : -6); lines.forEach((line, i) => {
 const trimmed = line.length > 58 ? line.slice(0, 57) + '…' : line;
 text(trimmed, RX, logY + i * 20, 13.5, i === lines.length - 1 ? INK : DIM);
});
}
// ---- action bar, banner, settlement ----
function drawActionBar(G, selected) {
const state = G.battle; const y = BY + BOARD.h + 8; const h = 36; let x = BX; const reshapeBtn = (r) => {
 const cost = reshapeCost(state, r.id); const afford = state.momentum >= cost && state.reshapesThisTurn < 2 && state.phase === 'player' && !G.busy;
 button(G, x, y, 150, h, r.name, 'reshape:' + r.id, {
 sub:'-' + cost + ' MOMENTUM', active: G.mode === 'reshape:' + r.id,
 disabled:!afford, color: afford ? GOLD : undefined }); x += 158;
}; RESHAPES.forEach(reshapeBtn); const canAct = selected && selected.side === 'player' && selected.ap >= 1 && state.phase === 'player' && !G.busy;
for (const [label, sub] of [['MOVE', '1 AP'], ['ATTACK', 'ends turn']]) {
 button(G, x, y, 104, h, label, 'mode:' + label.toLowerCase(),
  { sub, active: G.mode === label.toLowerCase(), disabled: !canAct }); x += 112;
}
const ab = selected ? typeOf(selected).ability : null; const abCost = selected ? abilityCost(state, selected) : 0;
button(G, x, y, 196, h, ab ? ab.name.toUpperCase().slice(0, 18) : 'ABILITY', 'mode:ability',
 { sub: ab ? '-' + abCost + ' MOMENTUM · 1 AP' : 'select a unit', active: G.mode === 'ability',
 disabled:!canAct || !ab || state.momentum < abCost, color: LILAC, size: 14 }); x += 204;
button(G, x, y, 132, h, 'WAIT', 'wait', { sub: 'end unit', disabled: !canAct }); x += 140;
button(G, x, y, W - x - 16, h, 'END TURN ▸', 'endTurn',
 { sub: 'foes act · turn ' + (state.turn + 1), disabled: state.phase !== 'player' || G.busy || !!state.result,
 color:GREEN, size: 17 });
}
function drawBannerAndFloats(G, time) {
if (G.banner && time < G.banner.until) {
 const remain = G.banner.until - time; const fade = min(1, remain / 350, (G.banner.dur - remain) / 150 + 0.2); save();
 alpha(max(0, min(1, fade))); const slide = G.reducedMotion ? 0 : max(0, 26 * (1 - (G.banner.dur - remain) / 220));
 // Ribbon in the top bar (y 3..49): never covers a tile.
 C.font = font(800, 25); const tw = C.measureText(G.banner.text).width;
 C.font = font(700, 13); const sw = G.banner.sub ? C.measureText(G.banner.sub).width : 0;
 const w = min(760, max(320, tw + 56, sw + 44)); const h = G.banner.sub ? 46 : 34;
 const cx = max(BX + BOARD.w / 2, 186 + w / 2); const by = 3 - slide * 0.4;
 rrBox(cx - w / 2, by, w, h, 10, '#120c06', GOLD, 2.5); pen('#e8b34b59', 1.2);
 rr(cx - w / 2 + 4, by + 4, w - 8, h - 8, 7); stroke();
 ctext(G.banner.text, cx, by + (G.banner.sub ? 16 : 17), 25, GOLD);
 if (G.banner.sub) ctext(G.banner.sub, cx, by + 35, 13, INK, 700); restore();
}
for (const f of G.floats) {
 const age = (time - f.born) / 1150; if (age < 0 || age > 1) continue;
 const pop = age < 0.16 ? 0.7 + age / 0.16 * 0.45 : 1.15 - min(0.15, (age - 0.16) * 0.4); save();
 alpha(age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1); C.font = font(800, (f.size || 20) * pop);
 C.textAlign = 'center'; C.textBaseline = 'middle'; pen('#0c0804e6', 4.4); const fy = f.y - age * 46;
 C.strokeText(f.text, f.x, fy); paint(f.color); C.fillText(f.text, f.x, fy); restore();
}
if (G.toast && time < G.toast.until) {
 const w = 90 + G.toast.text.length * 8.4;
 rrBox(HW - w / 2, 58, w, 38, 10, '#120c06eb', GOLD, 2);
 ctext(G.toast.text, HW, 77, 16, GOLD, 700);
}
}
function drawSettlement(G) {
const state = G.battle, s = G.settlement; rect(0, 48, W, H - 48 - 26, '#080603b8'); const x = HW - 330, y = 118, w = 660, h = 452;
panel(x, y, w, h, '#211910'); const win = state.result === 'victory';
ctext(win ? 'VICTORY — PAGE BALANCED' : 'DEFEAT — LEDGER BLEEDS', HW, y + 48, 34,
 win ? GOLD : RED, 800); if (win) {
 for (let i = 0; i < 3; i++) {
 const cx = HW - 70 + i * 70; paint(i < s.stars ? GOLD : '#3a2f1e'); begin(); for (let k = 0; k < 10; k++) {
  const ang = -PI / 2 + k * PI / 5; const rad = k % 2 ? 13 : 30;
  const px = cx + cos(ang) * rad, py = y + 108 + sin(ang) * rad; k ? line(px, py) : C.moveTo(px, py);
 }
 fillPath();
 }
}
if (win) ctext('Stars: win · by par+2 · at par with no losses', HW, y + 145, 13, DIM, 600);
const rows = [
 ['Turns', state.turn + ' (par ' + state.battle.par + ')'],
 ['Foes crossed out', state.delta.kills + ''],
 ['Battlefield redraws', state.delta.reshapes + ' (raise ' + state.delta.raises +
 ' · flood ' + state.delta.floods + ' · ignite ' + state.delta.ignites + ')'],
 ['Momentum spent', state.delta.momentumSpent + ''],
 ['Allies lost', state.deaths + ''],
 ['Collection', collectionLine(G.profile)],
]; rows.forEach(([label, value], i) => {
 text(label, x + 70, y + 168 + i * 32, 17, DIM); text(value, x + w - 70, y + 168 + i * 32, 17, INK, 'right', 700);
}); let ly = y + 168 + rows.length * 32 + 8; if (s.unlockedClass) {
 ctext('New class unlocked: ' + s.unlockedClass.name, HW, ly, 17, GREEN); ly += 28;
}
if (s.newMedals && s.newMedals.length) {
 ctext('Medals: ' + s.newMedals.map((m) => m.name).join(' · '), HW, ly, 15, GOLD, 700); ly += 26;
}
if (s.newCodex && s.newCodex.length) {
 ctext('Codex +' + s.newCodex.length + ' new entries', HW, ly, 15, LILAC, 700); ly += 26;
}
if (win && G.draft && G.draft.length) {
 button(G, HW - 170, y + h - 66, 340, 48, 'DRAFT A RELIC (1 OF 3) ▸', 'toDraft',
 { color: GOLD, size: 16, sub: G.draft.map((r) => r.name).join(' · ') });
} else {
 const pair = win && state.mode === 'endless'
  ? [['NEXT WAVE ' + (state.wave + 1) + ' ▸', 'nextWave'], ['CAMPAIGN ATLAS', 'atlas']]
  : [[win ? 'CAMPAIGN ATLAS' : 'TRY AGAIN', win ? 'atlas' : 'retry'], ['TITLE', 'menu']];
 pair.forEach(([label, action], i) => button(G, HW - 330 + i * 340, y + h - 66, 320, 48,
  label, action, { color: i ? undefined : GOLD, size: 17 }));
}
}
// ---- menu screens ----
const backButton = (G) => button(G, HW - 140, H - 84, 280, 46, 'BACK', 'back', { size: 16 });
function backdrop(time) {
const grad = C.createLinearGradient(0, 0, 0, H);
grad.addColorStop(0, '#241a10'); grad.addColorStop(0.6, '#1a130c'); grad.addColorStop(1, '#120d08');
rect(0, 0, W, H, grad); pen('#e8b34b12', 1);
for (let i = 0; i < W; i += 74) { seg(i, 0, i, H); if (i < H) seg(0, i, W, i); }
for (let i = 0; i < 26; i++) {
 const px = (i * 173 + sin(time / 900 + i) * 22) % W; const py = (i * 97 + time / 60 * (1 + (i % 3) * 0.4)) % H;
 paint('rgba(242,118,46,' + (0.25 + (i % 4) * 0.12) + ')'); disc(px, H - py, 2 + (i % 3));
}
}
function drawTitle(G, time) {
backdrop(time); const p = G.profile; ctext('EMBERLEDGER', HW, 104, 84, GOLD);
ctext('Spend Momentum. Redraw the battlefield.', HW, 158, 27, INK, 600);
ctext('Raise walls, flood roads, ignite forests — every reshape priced, every attack previewed.',
 HW, 194, 17, DIM, 600); const cast = 'vanguard archer stormcaller hydromancer skirmisher banneret'.split(' ');
cast.forEach((id, i) => {
 drawCharacter(typeById(id), HW - 275 + i * 110, 306, 1.06, {
 side:'player', time, facing: 1,  bob:bob(G, time, i * 1.3, 2) });
}); RESHAPES.forEach((r, i) => {
 const x = HW - 390 + i * 268, y = 330; panel(x, y, 252, 104, PANEL2); ctext(r.name, x + 126, y + 27, 25, GOLD);
 ctext('-' + r.cost + ' MOMENTUM', x + 126, y + 53, 15.5, EMBER); wrap(r.desc, x + 18, y + 78, 216, 12.5, DIM, 15);
}); const cleared = p.cleared.length;
button(G, HW - 210, 452, 420, 54, cleared ? 'CONTINUE — BATTLE ' + min(12, cleared + 1) + '/12 ▸' : 'BEGIN THE CAMPAIGN ▸',
 'atlas', { color: GOLD, size: 19 });
for (const [dx, label, action, sub] of [[-420, 'DAILY LEDGER', 'daily', G.dailyLabel],
 [-135, 'ENDLESS MARGIN', 'endless', p.endlessBest ? 'best wave ' + p.endlessBest : 'waves without end'],
 [150, 'COLLECTION ' + collectionCount(p) + '/84', 'collection', collectionPct(p) + '% complete']])
 button(G, HW + dx, 520, 270, 48, label, action, { sub });
button(G, HW - 135, 580, 270, 42, 'HOW TO PLAY', 'help', { size: 16 });
ctext('Campaign ' + cleared + '/12 · Stars ' + Object.values(p.stars).reduce((a, b) => a + b, 0) + '/36 · ' +
 'Codex ' + p.codex.length + '/24 · Relics ' + p.relics.length + '/24 · Medals ' + p.medals.length + '/36',
 HW, 650, 16, DIM, 600);
}
// Scout intel: counter tip, first two distinct foes.
const COUNTERS = Object.fromEntries(('shaman:focus the Tide Shaman first|sapper:rush the Sapper before walls split you|cultist:spread out vs Ember Cultist fire|crossbowman:break Crossbowman line of sight|hound:screen wounded allies from Ash Hounds|wraith:walls stop Ink Wraiths, forests do not|brute:flood and kite the Brute|golem:bypass or burn down the Golem|revenant:bait the Revenant, then gang up|warlord:flood the Warlord lane, spend it all|slinger:flood Slinger footing|raider:wall or flood Raider lanes').split('|').map((r) => r.split(':')));
export function scoutTip(battle) {
 const ids = [...new Set(battle.foes.map(([id]) => id))].filter((id) => COUNTERS[id]);
 return 'Counter: ' + ids.slice(0, 2).map((id) => COUNTERS[id]).join('; ') + '.';
}
// Squad synergy from real ability kinds.
export function squadTags(squadIds) {
 const squad = squadIds.map(typeById).filter(Boolean), kinds = new Set(squad.map((c) => c.ability.kind));
 const cheap = ['raise', 'flood', 'ignite'].filter((k) => kinds.has(k));
 return [squad.filter((c) => c.rMax > 1).length + ' ranged', kinds.has('heal') ? 'healer' : 'NO HEALER',
  cheap.length ? 'cheap ' + cheap.join('/') : 'full-price reshapes',
  kinds.has('rally') ? 'Momentum engine' : 'ley-fed Momentum'].join(' · ');
}
function drawAtlas(G, time) {
backdrop(time); topBar(G, 'Campaign Atlas — 12 battles, 5 objectives'); const p = G.profile; const nodes = BATTLES.map((b, i) => {
 const col = i % 6, row = floor(i / 6); const x = 120 + (row === 0 ? col : 5 - col) * 128; const y = 150 + row * 150; return { x, y, b, i };
}); pen('#e8b34b66', 3); dash([8, 7]); begin();
nodes.forEach((n, i) => i ? line(n.x, n.y) : C.moveTo(n.x, n.y)); stroke(); dash([]);
const nextIdx = BATTLES.findIndex((_, i) => !p.cleared.includes(i)); for (const n of nodes) {
 const done = p.cleared.includes(n.i); const locked = n.i > 0 && !p.cleared.includes(n.i - 1) && !done;
 const isNext = n.i === nextIdx;
 discRing(n.x, n.y, 40, done ? '#4a3a14' : isNext ? '#7a4a1a' : '#241c10',
  locked ? '#4a3a26' : GOLD, isNext ? 4 : 2.5);
 ctext((n.i + 1) + '', n.x, n.y - 10, 26, locked ? DIM : INK);
 ctext(n.b.objective.toUpperCase(), n.x, n.y + 14, 11, locked ? DIM : GOLD); const stars = p.stars[n.i] || 0;
 ctext('★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), n.x, n.y + 56, 16, GOLD, 600);
 if (!locked) G.buttons.push({ x: n.x - 44, y: n.y - 44, w: 88, h: 88, action: 'battle:' + n.i });
}
const focus = G.atlasFocus !== null && G.atlasFocus !== undefined ? G.atlasFocus : max(0, nextIdx);
const fb = BATTLES[focus]; panel(872, 96, 384, 330);
head('BATTLE ' + (focus + 1) + '/12', 896, 126, 14, DIM); head(fb.name, 896, 154, 24, INK);
text('Objective: ' + fb.objective.toUpperCase() + ' · Par ' + fb.par + ' turns · ' + fb.foes.length + ' foes',
 896, 184, 15, GOLD); wrap(fb.brief, 896, 214, 336, 15, DIM, 20);
const foeIds = [...new Set(fb.foes.map(([id]) => id))]; foeIds.slice(0, 7).forEach((id, i) => {
 drawCharacter(typeById(id), 922 + i * 49, 324, 0.66, {
 side:'enemy', time, facing: -1, badge: false,
 bob:bob(G, time, i, 1.4) });
}); const foeNames = foeIds.map((id) => typeById(id).name).join(' · '); wrap('Foes: ' + foeNames, 896, 344, 336, 13.5, DIM, 17);
if (fb.unlock >= 0) lt('Victory unlocks: ' + CLASSES[fb.unlock].name, 896, 378, 14.5, GREEN);
const locked = focus > 0 && !p.cleared.includes(focus - 1) && !p.cleared.includes(focus);
button(G, 896, 388, 336, 36, locked ? 'LOCKED — CLEAR BATTLE ' + focus : 'FIGHT ▸',
 'battle:' + focus, { color: GOLD, size: 18, disabled: locked });
 // Scout strip: route preview (terrain, spawns, foes).
 panel(24, 364, 824, 76); fb.map.forEach((row, gy) => [...row].forEach((ch, gx) =>
  rect(42 + gx * 8, 370 + gy * 8, 7, 7, TERRAIN_COLORS[CHAR_TERRAIN[ch] || 'plain'][1])));
 const mk = (x, y) => [45.5 + x * 8, 373.5 + y * 8];
 fb.spawns.forEach(([x, y]) => { const [px, py] = mk(x, y); discRing(px, py, 3, BLUE, '#fff', 1.2); });
 if (fb.escort) { const [px, py] = mk(fb.escort[0], fb.escort[1]);
  pp([[px, py - 4], [px + 4, py + 3], [px - 4, py + 3]], GREEN); }
 fb.foes.forEach(([, x, y]) => { const [px, py] = mk(x, y);
  pp([[px, py - 3.6], [px + 3.6, py], [px, py + 3.6], [px - 3.6, py]], RED); });
 head('SCOUT — ' + fb.name + ' route', 140, 382, 14.5);
 text('ringed dots: your spawns · diamonds: foes · triangle: escort · gold/green tiles: objective', 140, 402, 13, DIM);
 wrap(scoutTip(fb), 140, 422, 690, 13.5, GOLD, 17); panel(24, 452, 1232, 196);
lt('YOUR SQUAD — click to field up to 6 (' + p.squad.length + ' chosen) · ' +
 p.unlockedClasses + '/12 classes unlocked', 48, 474, 16, INK);
 lt(squadTags(p.squad), 48, 494, 13.5, GOLD); CLASSES.forEach((c, i) => {
 const x = 48 + (i % 6) * 200, y = 506 + floor(i / 6) * 68; const unlocked = i < p.unlockedClasses;
 const inSquad = p.squad.includes(c.id);
 rrBox(x, y, 188, 58, 9, inSquad ? '#4a3a14' : '#1c1712', inSquad ? GOLD : LINE, inSquad ? 2.5 : 1.5);
 if (unlocked) {
 save(); rr(x, y, 188, 58, 9); C.clip();
 drawCharacter(c, x + 26, y + 54, 0.68, { side: 'player', time, badge: false }); restore();
 lt(c.name, x + 56, y + 20, 16, INK);
 text('HP ' + c.hp + ' ATK ' + c.atk + ' RNG ' + c.rMin + '-' + c.rMax, x + 56, y + 40, 12.5, DIM);
 G.buttons.push({ x, y, w: 188, h: 58, action: 'squad:' + c.id });
 } else {
 ctext('???', x + 94, y + 20, 16, DIM, 700); ctext('win battle ' + (i - 3), x + 94, y + 40, 12.5, DIM, 600);
 }
}); button(G, 872, 436, 180, 40, 'DAILY', 'daily', { size: 15 }); button(G, 1064, 436, 192, 40, 'ENDLESS', 'endless', { size: 15 });
}
function drawCollection(G, time) {
backdrop(time); const p = G.profile; topBar(G, 'Collection — ' + collectionLine(p));
const card = (i, dy) => ({ x: 24 + (i % 4) * 312, y: 120 + floor(i / 4) * dy });
const tabs = [['codex', 'CODEX ' + p.codex.length + '/24'], ['relics', 'RELICS ' + p.relics.length + '/24'],
 ['medals', 'MEDALS ' + p.medals.length + '/36']]; tabs.forEach(([id, label], i) => {
 button(G, 24 + i * 250, 62, 238, 44, label, 'tab:' + id,
 { active: G.collectionTab === id, size: 16, color: GOLD });
}); text('24 codex + 24 relics + 36 medals = 84', W - 24, 84, 15, DIM, 'right'); if (G.collectionTab === 'codex') {
 [...CLASSES, ...FOES].forEach((t, i) => {
 const { x, y } = card(i, 85); const owned = p.codex.includes(t.id);
 panel(x, y, 300, 78, owned ? PANEL2 : DARK); if (owned) {
  save(); rr(x, y, 300, 78, 10); C.clip(); drawCharacter(t, x + 31, y + 74, 0.88, {
  side:i < 12 ? 'player' : 'enemy', time,   bob:bob(G, time, i * 1.1, 1.4) }); restore(); head(t.name, x + 70, y + 20, 17, INK);
  text('HP ' + t.hp + ' ATK ' + t.atk + ' DEF ' + t.def + ' MOVE ' + t.move + ' RNG ' + t.rMin + '-' + t.rMax,
  x + 70, y + 39, 12.5, DIM); wrap(t.codex, x + 70, y + 55, 218, 11, DIM, 12.5); // 2 lines end y+73 < card 78
 } else {
  ctext('???', x + 150, y + 30, 20, DIM); ctext(i < 12 ? 'field this class in battle' : 'defeat this foe in battle',
  x + 150, y + 56, 13, DIM, 600);
 }
 });
} else if (G.collectionTab === 'relics') {
 RELICS.forEach((r, i) => {
 const { x, y } = card(i, 85); const owned = p.relics.includes(r.id);
 panel(x, y, 300, 78, owned ? '#2e2410' : DARK); ctext(owned ? '◆' : '◇', x + 30, y + 32, 26, owned ? GOLD : DIM);
 head(owned ? r.name : 'Undrafted relic', x + 56, y + 26, 16.5, owned ? INK : DIM);
 wrap(owned ? r.desc : 'Draft 1 of 3 after a victory to claim it.', x + 56, y + 50, 232, 13, DIM, 16);
 });
} else {
 MEDALS.forEach((m, i) => {
 const { x, y } = card(i, 57); const owned = p.medals.includes(m.id);
 const progress = min(m.goal, p.stats[m.stat] || 0); panel(x, y, 300, 50, owned ? '#2e2410' : DARK);
 ctext(owned ? '★' : '☆', x + 28, y + 26, 24, owned ? GOLD : DIM);
 lt(m.name, x + 52, y + 19, 15.5, owned ? INK : DIM); text(progress + '/' + m.goal, x + 52, y + 39, 13, owned ? GOLD : DIM);
 rect(x + 150, y + 34, 130, 7, '#3a2f1e'); rect(x + 150, y + 34, 130 * progress / m.goal, 7, GOLD);
 });
}
backButton(G);
}
function drawDraft(G, time) {
backdrop(time); topBar(G, 'Relic draft — choose 1 of 3');
ctext('The ledger offers three seals. Choose one; it shapes every battle after.',
 HW, 130, 19, INK, 600); (G.draft || []).forEach((r, i) => {
 const x = HW - 510 + i * 350, y = 190; panel(x, y, 320, 320, '#2a2110');
 ctext('◆', x + 160, y + 70, 64, GOLD); ctext(r.name, x + 160, y + 140, 27, INK);
 wrap(r.desc, x + 36, y + 186, 248, 17, DIM, 23); button(G, x + 40, y + 252, 240, 48, 'CLAIM', 'draft:' + r.id, { color: GOLD, size: 18 });
}); ctext('Relics owned: ' + G.profile.relics.length + '/24 · Collection ' +
 collectionCount(G.profile) + '/84', HW, 580, 16, DIM, 600);
}
function drawHelp(G, time) {
backdrop(time); topBar(G, 'How to play'); panel(190, 78, 900, 560); const lines = [ // 'head|body' rows
 'THE CORE VERB|Spend Momentum to redraw the field: RAISE (-3), FLOOD (-3), IGNITE (-2). Hover for price chip + ghost. Max 2/turn.',
 'MOMENTUM|Start 4 (6 in battles 1-3, 10, 12). +2/kill, +1 per ally on ley at turn end (max +2), +3 Rally. Cap 10.',
 'UNITS|2 AP each: move + attack, move + ability, or move twice (attack ends the turn, Skirmisher excepted). Gold ellipse = ally, red diamond = foe, triangle = escort. Blue = movement, red = range. Red dashed arrows forecast foe attacks; a line to a corner badge forecasts a special (flame/drop/tower/cross) — move, wall or flood to break them.',
 'TERRAIN|Forest -20% to be hit. High ground +10% hit, +1 dmg. Water +40% to be hit, slows, conducts lightning. Fire 3/turn. Walls block movement and sight.',
 'OBJECTIVES|Rout, seize, defend (stand ON shrine tiles; foe must hold 2 of your turns), escort, survive. Gold pulse = objective. Stalled 3 turns: hint + surrender.',
 'COLLECTION|84 = 24 codex + 24 relics (draft 1 of 3 after victories) + 36 medals. Daily/Endless feed the same collection.',
 'KEYS|Arrows/WASD · Enter · Tab unit · 1/2/3 reshape · M move · F attack · Q ability · U undo · X speed · E end turn · Esc · H help.',
]; let y = 122; for (const row of lines) { const [title, body] = row.split('|');
 head(title, 240, y, 16); y = wrap(body, 240, y + 26, 800, 15.5, INK, 21) + 14;
}
backButton(G);
}
// ---- entry: dispatch by screen, spec strip always ----
const SCREENS = { title: drawTitle, atlas: drawAtlas, collection: drawCollection,
 draft: drawDraft, help: drawHelp }; // battle/settlement fall through
export function render(G, CTX, time) { C = CTX;
G.buttons = []; rect(0, 0, W, H, '#120d08');
(SCREENS[G.screen] || drawBattle)(G, time); specStrip(G);
}
