// EMBERLEDGER sound: synthesized WebAudio, no assets.
const { max, floor, random } = Math; let ctx = null; let muted = false; let unlocked = false;
export function unlockAudio() { unlocked = true; ensure(); startMusic(); }
export function setMuted(m) { muted = m; if (m) stopMusic(); else startMusic(); }
export function isMuted() { return muted; }
function ensure() {
 if (muted || !unlocked) return null; if (!ctx) {
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
 }
 if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
 const ac = ensure(); if (!ac) return; const t0 = ac.currentTime + delay; const osc = ac.createOscillator();
 const g = ac.createGain(); osc.type = type; osc.frequency.setValueAtTime(freq, t0);
 if (slideTo) osc.frequency.exponentialRampToValueAtTime(max(30, slideTo), t0 + dur); g.gain.setValueAtTime(gain, t0);
 g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); osc.connect(g).connect(ac.destination); osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noise(dur, gain = 0.1, delay = 0, lowpass = 1200) {
 const ac = ensure(); if (!ac) return; const t0 = ac.currentTime + delay;
 const len = max(1, floor(ac.sampleRate * dur)); const buffer = ac.createBuffer(1, len, ac.sampleRate);
 const data = buffer.getChannelData(0); for (let i = 0; i < len; i++) data[i] = (random() * 2 - 1) * (1 - i / len);
 const src = ac.createBufferSource(); src.buffer = buffer; const filter = ac.createBiquadFilter(); filter.type = 'lowpass';
 filter.frequency.value = lowpass; const g = ac.createGain(); g.gain.setValueAtTime(gain, t0);
 g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); src.connect(filter).connect(g).connect(ac.destination); src.start(t0);
}
const arp = (notes, dur, gap, gain = 0.1) =>
 notes.forEach((f, i) => tone(f, dur, 'triangle', gain, null, i * gap));
const T = (...a) => () => tone(...a); // one-tone sfx
const N = (...a) => () => noise(...a); // one-noise sfx
const NT = (n, t) => () => { noise(...n); tone(...t); }; // noise + tone sfx
const TT = (a, b, d, d2, gap, g = 0.08) => // two delayed sine tones
 () => { tone(a, d, 'sine', g); tone(b, d2, 'sine', g, null, gap); };
export const sfx = {
 select: T(660,0.07,'triangle',0.06),
 move: NT([0.12,0.05,0,700],[220,0.1,'sine',0.04,180]),
 hit: NT([0.14,0.16,0,2000],[160,0.16,'square',0.07,70]),
 miss: N(0.16,0.06,0,3000),
 kill: () => { tone(392,0.18,'triangle',0.1,196); noise(0.25,0.12,0.02,900); },
 counter: T(520,0.1,'square',0.06,340),
 heal: TT(523,784,0.16,0.22,0.1),
 raise: NT([0.3,0.14,0,500],[90,0.3,'sine',0.14,55]),
 flood: NT([0.45,0.12,0,900],[300,0.4,'sine',0.05,140]),
 ignite: NT([0.4,0.1,0,2600],[180,0.35,'sawtooth',0.04,420]),
 chain: () => { tone(1200,0.12,'sawtooth',0.06,300); noise(0.1,0.08,0,5000); },
 ability: () => { tone(440,0.14,'triangle',0.09); tone(660,0.18,'triangle',0.09, null,0.08); },
 momentum: T(880,0.1,'sine',0.06,1174),
 endTurn: T(330,0.14,'triangle',0.07,262),
 victory: () => arp([523,659,784,1046],0.32,0.13),
 defeat: () => arp([392,330,262,196],0.36,0.16),
 draft: TT(784,1046,0.2,0.3,0.12,0.09),
 shoot: NT([0.18,0.07,0,3400],[900,0.14,'sine',0.035,420]),
 slash: N(0.13,0.11,0,2600),
 turn: TT(523,784,0.13,0.17,0.1,0.07),
 unlock: () => arp([659,880,1318],0.24,0.09,0.08),
};


// Music: 16-step D-minor motif, call then answer; battle adds
// pulse, fifth, pace.
export const MUSIC = [146.83, 220, 261.63, 293.66, 349.23, 440, 349.23, 293.66,
 174.61, 261.63, 349.23, 440, 392, 349.23, 329.63, 293.66];
export function musicStep(i, scene = 'menu') {
 const n = MUSIC[i % 16], notes = [n];
 if (i % 8 === 0) notes.unshift(73.42);
 if (scene === 'battle') { if (i % 8 === 4) notes.unshift(110);
  if (i % 2 === 0) notes.push(n * 1.5); }
 return notes;
}
let musicTimer = null, musicAt = 0, musicScene = 'menu';
export function setMusicScene(scene) { const next = scene === 'battle' ? 'battle' : 'menu';
 if (next === musicScene) return; musicScene = next;
 if (musicTimer) { stopMusic(); startMusic(); } }
export const getMusicScene = () => musicScene;
function startMusic() { if (musicTimer || muted || !unlocked) return;
 musicTimer = setInterval(() => musicStep(musicAt++, musicScene).forEach((f, j) =>
  tone(f, f < 120 ? 1.4 : 0.55, f < 120 ? 'sine' : 'triangle', f < 120 ? 0.04 : 0.024)),
  musicScene === 'battle' ? 360 : 520); }
function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }
export const isMusicPlaying = () => !!musicTimer;
