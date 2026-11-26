// scenes.js — "A cobra vai fumar" (FEB / Monte Castelo) — curso ELEMENTAR PREPARATÓRIO, molde Cartoon 1930.
// Planos travados na narração (tempos do faster-whisper). Personagens em "twos" (12 fps), câmera a 24 fps.
// Protagonista = o MESMO rapaz do vídeo da EPCAR (cachinhos, óculos redondos, sorrisão), agora pracinha da FEB.
import * as T from './toon.js';
import { P } from './parts.js';
import * as Q from './props2.js';
import * as F from './propsfeb.js';
import { kid, snakePatch } from './kid.js';
import { drawBG, camBase, sunburst, FLOOR } from './bg.js';
import { IMG } from './bg2.js';
import { paintMonte, paintRio, paintQuartel, paintVila } from './bgfeb.js';
import { fatTitle, limeLine, plate, subCard } from './ui.js';
import { SUBS } from './subs.js';
import { C } from './style.js';
import { clamp, lerp, seg, ss, eo, ei, eio, back, hash, TAU } from '/core/lib.js';
const { push, pop, translate, scale, rotate, shape, stroke, ell, rr, rect, spline, text } = T;

export const NARR_END = 82.6;
export const DUR = 86.2;
const BEAT = .5;
const q2 = t => Math.floor(t * 12 + 1e-6) / 12;
const breath = (tc, amp = .03, ph = 0) => 1 + amp * Math.cos(TAU * tc / BEAT + ph);
const pop1 = (t, t0, d = .28, s = 2.2) => t < t0 ? 0 : back(seg(t, t0, t0 + d), s);
const W2S = (cam, x, y) => [540 + (x - cam.x) * cam.z, 960 + (y - cam.y) * cam.z];
const LW = k => T.S.lw * k;

let sg = null, MONTE = null, NIGHT = null, RIO = null, QUARTEL = null, VILA = null;
export function init(g) { sg = g; MONTE = paintMonte(); NIGHT = paintMonte({ night: true }); RIO = paintRio(); QUARTEL = paintQuartel(); VILA = paintVila(); T.init(sg.canvas); }
function begin(t, cam, amp = 1.2) { T.BASE.splice(0, 6, ...camBase(cam)); T.frame(t, { amp }); }
const scr = () => sg.setTransform(1, 0, 0, 1, 0, 0);
function iris(cx, cy, r) { if (r > 2400) return; scr(); sg.fillStyle = '#000'; sg.beginPath(); sg.rect(0, 0, 1080, 1920); sg.arc(cx, cy, Math.max(0, r), 0, TAU, true); sg.fill('evenodd'); }
const title = (str, t, t0, y = 300, size = 110, face = P.white) => { const s = pop1(t, t0, .3); if (s > 0) fatTitle(sg, str, 540, y, size * s, { face, bounce: i => -Math.max(0, Math.sin(TAU * t / BEAT / 2 - i * .45)) * 12 }); };
const card = (str, t, t0, t1, y = 270, w = 620, fs = 60) => { if (t < t0 || t >= t1) return; const s = pop1(t, t0); plate(sg, 540, y, w * s, 116 * s); if (s > .5) limeLine(sg, str, 540, y + 4, fs, { face: P.white, ow: 0 }); };
function snowFall(t, n = 70, big = false, wind = 40) {
  scr();
  for (let i = 0; i < n; i++) {
    const sp = (big ? 300 : 150) + hash(i * 3.1) * 120, x = ((hash(i * 7.7) * 1180 + Math.sin(t * 1.3 + i) * 30 + t * wind) % 1180 + 1180) % 1180 - 50;
    const y = (hash(i * 1.9) * 2000 + t * sp) % 2000 - 40, r = (big ? 6 : 3) + hash(i * 5.3) * (big ? 5 : 3);
    sg.fillStyle = 'rgba(252,251,247,.92)'; sg.beginPath(); sg.arc(x, y, r, 0, TAU); sg.fill();
  }
}
function stars(x, y, t, r = 70) { for (let i = 0; i < 4; i++) { const a = t * 6 + i / 4 * TAU; push(); translate(x + Math.cos(a) * r, y + Math.sin(a) * r * .35); rotate(t * 4); const st = []; for (let j = 0; j < 10; j++) { const b = j / 10 * TAU, rr_ = j % 2 ? 7 : 18; st.push([Math.cos(b) * rr_, Math.sin(b) * rr_]); } shape(st, { fill: C.yellow, lw: LW(.5) }); pop(); } }

// ——— o herói (pracinha) ———
const HERO = { glasses: true, hair: 'curly', skin: C.skin, outfit: 'feb', hat: 'm1' };
const SALUTE = { x: 104, y: -510, hand: 'open', rot: -2.3, bend: -60, front: true };
const hero = o => kid({ ...HERO, ...o });
// colegas pracinhas (rostos diferentes)
const MATES = [{ skin: '#C99B74', glasses: false }, { skin: '#8A5A3C', glasses: false }, { skin: '#E8C4A0', glasses: false }];

export const SHOTS = [
  [0, 'deboche'], [6.44, 'enrola'], [12.9, 'cobra'], [15.92, 'submarino'], [20.7, 'jornal'], [24.26, 'treino'], [29.12, 'viagem'],
  [32.96, 'inverno'], [37.96, 'combate'], [44.14, 'deboche2'], [48.08, 'monte'], [56.08, 'tentativas'], [60.02, 'rango'], [64.02, 'vitoria'],
  [66.66, 'vila'], [70.98, 'nos'], [74.4, 'fumou'], [78.7, 'cta'], [NARR_END, 'vinheta'],
];
const shotAt = t => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x[0]) s = x; return s; };

// 1 — Debocharam do pracinha (mãos gigantes apontando, HA HA)
function deboche(t) {
  const tc = q2(t);
  const cam = { x: 600, y: lerp(820, 860, ss(seg(t, 0, 6.4))), z: lerp(.92, 1.02, ss(seg(t, 0, 6.4))) };
  drawBG(sg, MONTE, cam); snowFall(t, 50); begin(t, cam);
  if (t > 4.3) F.boom(1100, -120, 90, seg(t, 4.38, 5.2), 2);
  hero({ x: 600, y: FLOOR + 380, k: 1.2, t: tc, sy: breath(tc, .015), eyes: { type: 'open', ly: .5, lx: Math.sin(tc * 3) * .6 }, brows: 'sad', mouth: { type: 'frown', w: 44 }, sweat: tc > 1.5 ? [[110, -520, 10]] : null,
    armL: { x: -80, y: -220, hand: 'grab', front: true, item: (x, y) => F.rifle(x + 30, y + 10, -.9, .9), itemBack: true }, armR: { x: 80, y: -210, hand: 'fist' } });
  // mãos apontando de fora do quadro
  const a = eo(seg(t, .3, .7)), b = eo(seg(t, .8, 1.2)), c = eo(seg(t, 2.2, 2.6));
  if (a > 0) F.laughHand(lerp(-500, 200, a), 520, 1.4, 0, t);
  if (b > 0) push(), translate(1200, 380), scale(-1, 1), F.laughHand(lerp(-500, 200, b), 0, 1.4, 0, t + 1), pop();
  if (c > 0) push(), translate(1200, 1500), scale(-1, 1), F.laughHand(lerp(-500, 220, c), 0, 1.2, -.3, t + 2), pop();
  scr();
  for (let i = 0; i < 6; i++) { const t0 = .4 + i * .55; if (t < t0) continue; const s = pop1(t, t0, .25), h = [[230, 300], [820, 420], [300, 1100], [860, 1000], [170, 760], [900, 680]][i]; fatTitle(sg, 'HA HA', h[0], h[1] + Math.sin(t * 9 + i) * 10, 64 * s, { rot: (i % 2 ? .15 : -.15) }); }
  card('ITÁLIA, 1944', t, 4.4, 6.44, 240, 560, 58);
  iris(...W2S(cam, 600, FLOOR + 100), 1600 * eo(seg(t, 0, .6)));
}

// 2 — Brasil enrolando anos (rede no calçadão do Rio, calendário voando)
function enrola(t) {
  const tc = q2(t);
  const cam = { x: 560, y: 760, z: lerp(.9, .98, ss(seg(t, 6.44, 12.9))) };
  drawBG(sg, RIO, cam); begin(t, cam);
  const yrs = [1939, 1940, 1941, 1942], k0 = 8.68, per = .55, idx = clamp(Math.floor((tc - k0) / per) + 1, 0, 2);
  const fly = tc >= k0 && tc < k0 + per * 3 ? ((tc - k0) % per) / per : -1;
  F.yearCal(260, 120, 1, yrs[idx], fly >= 0 ? fly : -1, idx > 0 ? yrs[idx - 1] : null);
  Q.hammock(620, 1040, 620);
  // o "Brasil" de chapéu-panamá cochilando na rede
  push(); translate(370, 1000); rotate(1.42);
  kid({ x: 0, y: 0, k: .8, t: tc, legs: 'stand', outfit: 'casual', shirt: C.white, hair: 'side', glasses: false, skin: '#D9A97F', eyes: { type: 'shut' }, mouth: { type: 'o', open: .5 + .5 * Math.sin(tc * 3) }, armL: { x: -60, y: -470, hand: 'open', front: false }, armR: { x: 70, y: -480, hand: 'open' } });
  pop();
  Q.hammock && shape(spline([[340, 1000], [620, 1110], [900, 1000], [620, 1060]], true, 6), { fill: 'rgba(200,197,188,.9)', lw: LW(.8) });
  for (let i = 0; i < 3; i++) { const u = ((t * .6 + i / 3) % 1); text('Z', 760 + u * 120, 640 - u * 220, { font: `${40 + u * 40}px Shrikhand`, fill: P.ink }); }
  scr(); card('ENROLANDO...', t, 9.24, 11.6, 1250, 560, 58);
  if (t >= 11.66) { const s = pop1(t, 11.66, .3); title('PIADA', t, 11.66, 360, 120); title('NACIONAL', t, 11.86, 500, 110); for (let i = 0; i < 4; i++) if (t > 11.9 + i * .2) fatTitle(sg, 'HA!', [160, 920, 200, 900][i], [760, 820, 260, 240][i], 60 * pop1(t, 11.9 + i * .2, .2), { rot: i % 2 ? .2 : -.2 }); }
}

// 3 — "Mais fácil a cobra fumar..." (cobra no cesto recusa o cachimbo, ri)
function cobra(t) {
  const tc = q2(t);
  const cam = { x: 540, y: 820, z: 1.05 };
  drawBG(sg, RIO, cam); begin(t, cam);
  sunburst(sg, cam, 540, 700, t * .3, { col: 'rgba(255,250,230,.18)' });
  begin(t, cam);
  const offer = eo(seg(t, 13.5, 13.9)), refuse = tc > 13.9 && tc < 14.6;
  F.snake(560, 1120, 1.15, tc, { mood: tc >= 14.5 ? 'laugh' : 'smile', up: lerp(.3, 1, eo(seg(t, 12.95, 13.5))), pipe: false });
  if (refuse) { push(); translate(575, 760); rotate(Math.sin(tc * 30) * .2); pop(); }
  // homem oferecendo o cachimbo
  kid({ x: 160, y: 1300, k: .95, t: tc, outfit: 'casual', shirt: C.white, hair: 'side', glasses: false, skin: '#D9A97F', eyes: { type: 'open', lx: .6 }, mouth: { type: 'grin' },
    armR: { x: lerp(90, 260, offer), y: -380, hand: 'grab', front: true, item: (x, y) => { push(); translate(x + 30, y - 10); shape(rr(0, -8, 70, 14, 5), { fill: C.woodD, lw: LW(.6) }); shape(rr(60, -40, 34, 44, 8), { fill: C.wood, lw: LW(.7) }); pop(); } }, armL: { x: -80, y: -200, hand: 'open' } });
  scr();
  title('MAIS FÁCIL A', t, 13.1, 250, 84); title('COBRA FUMAR!', t, 13.64, 370, 100, C.yellow);
  if (tc >= 14.5) for (let i = 0; i < 3; i++) fatTitle(sg, 'HA', 820 + i * 50, 640 - i * 70, 56 * pop1(t, 14.5 + i * .15, .2), { rot: .2 });
}

// 4 — Submarino alemão afunda navio brasileiro (noite no mar)
function submarino(t) {
  const tc = q2(t);
  const cam = { x: 540, y: 960, z: 1 };
  begin(t, cam);
  T.bands(['#1E2638', '#252E44', '#2C3650', '#343F5C', '#3D4968'], -200, 1000);
  shape(ell(820, 300, 70, 70, 30), { fill: '#EDEBE2', lw: LW(.8), boil: .3 });
  for (let i = 0; i < 18; i++) T.dot(hash(i * 3.3) * 1080, 120 + hash(i * 5.1) * 700, 3, '#EDEBE2');
  const sink = seg(t, 18.6, 20.6), sx = lerp(260, 420, seg(t, 15.92, 18.2));
  F.waves(-100, 1200, 1060, t, '#33475A', 14, 1);
  F.ship(sx, 1000 + ss(sink) * 520, 1.25, { tilt: ss(sink) * .5, smoke: t * .4, wave: t, name: 'BAEPENDY' });
  if (t > 18.22 && t < 19.6) F.boom(sx + 160, 1000, 200, seg(t, 18.22, 19.4), 3, 'BUM!');
  const rise = eo(seg(t, 16.8, 17.5));
  F.submarine(860, lerp(1300, 1110, rise), 1.1, -1, { eyes: true });
  if (t >= 17.68 && t < 18.25) F.torpedo(lerp(560, sx + 200, seg(t, 17.68, 18.22)), 1140, 1, Math.PI);
  F.waves(-100, 1200, 1140, t, '#2A3B4C', 18, 2.3);
  scr(); card('1942', t, 15.95, 20.7, 240, 360, 64);
}

// 5 — Jornal girando: BRASIL DECLARA GUERRA
function jornal(t) {
  const tc = q2(t);
  scr(); sg.fillStyle = '#3B3A37'; sg.fillRect(0, 0, 1080, 1920);
  sunburst(sg, { x: 540, y: 960, z: 1 }, 540, 860, t * .4, { col: 'rgba(240,238,230,.12)' });
  begin(t, { x: 540, y: 960, z: 1 });
  const u = eo(seg(t, 20.72, 21.5));
  F.newspaper(540, 860, lerp(.05, 1.25, u), (1 - u) * 12, 'BRASIL\nDECLARA\nGUERRA!', '22 DE AGOSTO DE 1942', { title: 'A NOITE', date: 'RIO DE JANEIRO — EDIÇÃO EXTRA', hs: 80,
    photo: (x, y) => { push(); translate(x, y + 60); scale(.32); flagBRnoPole(); pop(); } });
  scr();
  if (t >= 22.08) { const s = pop1(t, 22.08, .25); sg.save(); sg.translate(800, 1290); sg.rotate(-.2); sg.scale(s, s); sg.strokeStyle = '#B5352A'; sg.lineWidth = 10; sg.strokeRect(-170, -60, 340, 120); sg.font = '80px Shrikhand'; sg.fillStyle = '#B5352A'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('1942', 0, 6); sg.restore(); }
}
function flagBRnoPole() { F.flagBR(-160, 330, 1, 0, 330); }

// 6 — Formar e treinar: mais de um ano (quartel no Brasil)
function treino(t) {
  const tc = q2(t);
  const cam = { x: 560, y: 820, z: .95 };
  drawBG(sg, QUARTEL, cam); begin(t, cam);
  F.flagBR(1300, 760, .7, t, 520);
  const yrs = [1942, 1943, 1944], k0 = 26.6, per = .6, idx = clamp(Math.floor((tc - k0) / per) + 1, 0, 2), fly = tc >= k0 && tc < k0 + per * 2 ? ((tc - k0) % per) / per : -1;
  F.yearCal(960, 300, .8, yrs[idx], fly, idx > 0 ? yrs[idx - 1] : null);
  const ph = tc * 9;
  [[-200, 0], [140, 1], [480, 2]].forEach(([x, m]) => kid({ ...HERO, ...MATES[m], x: x + 40 * Math.sin(tc), y: FLOOR + 240, k: .78, t: tc, legs: 'march', phase: ph + m, dir: 1, eyes: { type: 'open' }, mouth: { type: 'flat' }, armL: { x: -60 + Math.sin(ph + m) * 40, y: -200, hand: 'fist' }, armR: { x: 60 - Math.sin(ph + m) * 40, y: -200, hand: 'fist' } }));
  hero({ x: 820, y: FLOOR + 420, k: 1.05, t: tc, legs: 'march', phase: ph, dir: 1, sweat: tc > 26 ? [[110, -520, 10], [-100, -500, 8]] : null, eyes: { type: 'open' }, brows: 'angry', mouth: { type: 'grin' }, armL: { x: -60 + Math.sin(ph) * 50, y: -200, hand: 'fist' }, armR: { x: 60 - Math.sin(ph) * 50, y: -200, hand: 'fist' } });
  scr(); card('FORÇA EXPEDICIONÁRIA', t, 26.04, 27.5, 240, 860, 54); card('MAIS DE 1 ANO!', t, 27.54, 29.12, 240, 600, 60);
}

// 7 — Desembarque na Itália, 1944 (navio de tropas)
function viagem(t) {
  const tc = q2(t);
  const cam = { x: 540, y: 960, z: 1 };
  begin(t, cam);
  T.bands(['#9FB8C8', '#AFC4D1', '#BFD0DA', '#CFDCE2', '#DFE7E9'], -200, 1100);
  for (const [cx, cy] of [[200, 300], [800, 220]]) for (const [dx, dy, r] of [[-60, 10, 50], [0, -10, 70], [60, 5, 55]]) shape(ell(cx + dx, cy + dy, r, r * .7, 20), { fill: '#F4F3EE', lw: LW(.6), boil: .3 });
  // costa italiana ao fundo (Vesúvio de Nápoles)
  shape(spline([[500, 1000], [700, 900], [820, 760], [900, 740], [980, 790], [1120, 900], [1200, 1000]], true, 6), { fill: '#7E8C86', lw: LW(.8) });
  const x = lerp(-120, 420, ss(seg(t, 29.12, 32.6)));
  F.waves(-100, 1200, 1060, t, '#5E8FA6', 14, 1);
  F.ship(x, 1000, 1, { smoke: t * .5, wave: t, name: 'GEN. MANN' });
  // herói acenando no convés
  push(); translate(x - 40, 830); scale(.42);
  hero({ x: 0, y: 0, k: 1, t: tc, eyes: { type: 'happy' }, mouth: { type: 'beam' }, armR: { x: 150, y: -480 + Math.sin(tc * 14) * 30, hand: 'wave' }, armL: { x: -80, y: -200, hand: 'fist' } });
  pop();
  F.waves(-100, 1200, 1130, t, '#4F7F96', 18, 2.3);
  scr();
  // linha pontilhada da rota + placa
  sg.setLineDash([18, 16]); sg.strokeStyle = P.ink; sg.lineWidth = 5; sg.beginPath(); sg.moveTo(60, 700); sg.quadraticCurveTo(500, 520, lerp(60, 900, seg(t, 29.2, 31.8)), 640); sg.stroke(); sg.setLineDash([]);
  card('NÁPOLES — 1944', t, 31.4, 32.96, 260, 640, 58);
}

// 8 — Mal equipados, inverno europeu
function inverno(t) {
  const tc = q2(t);
  const cam = { x: 600, y: lerp(840, 860, ss(seg(t, 32.96, 37.9))), z: lerp(1.0, 1.1, ss(seg(t, 32.96, 37.9))) };
  drawBG(sg, MONTE, cam); snowFall(t, 90, false, 160); begin(t, cam);
  const lvl = lerp(.6, .05, eio(seg(t, 34.0, 35.4)));
  F.thermometer(1000, 600, 1, lvl);
  const sh = Math.sin(tc * 70) * (tc > 34 ? 7 : 3);
  const cover = eo(seg(t, 36.4, 36.8));
  hero({ x: 560 + sh, y: FLOOR + 380, k: 1.2, t: tc, sy: .96 - cover * .02, eyes: { type: tc > 36.4 ? 'wide' : 'open', ly: -.3 }, brows: 'sad', mouth: { type: 'wavy' }, blush: true,
    armL: { x: -50, y: -280, hand: 'grab', front: true }, armR: { x: 50, y: -270, hand: 'grab', front: true } });
  // pingente de gelo no nariz + neve acumulando no capacete
  push(); translate(560 + sh, FLOOR + 380 - 430 * 1.2 + 50 * 1.2); shape([[-6, 0], [6, 0], [0, 40 + 20 * seg(t, 34, 36)]], { fill: '#DDEAF2', lw: LW(.5) }); pop();
  const hb = FLOOR + 380 - 573 * 1.2 * (.96 - cover * .02) + 14;
  if (cover > 0) shape(spline([[450 + sh, hb], [480 + sh, hb - 10 - 40 * cover], [560 + sh, hb - 20 - 70 * cover], [640 + sh, hb - 10 - 40 * cover], [670 + sh, hb], [560 + sh, hb + 12]], true, 6), { fill: C.snow, lw: LW(.7) });
  scr(); snowFall(t, 30, true, 220);
  card('MAL EQUIPADOS', t, 33.22, 34.6, 240, 600, 58); card('-20 °C', t, 34.6, 37.96, 240, 380, 70);
  if (t > 36.4) fatTitle(sg, 'BRRR!', 300, 560, 80 * pop1(t, 36.44, .25), { rot: -.15 });
}

// 9 — Primeiras semanas de combate: horríveis
function combate(t) {
  const tc = q2(t);
  const shake = t > 38 ? (hash(Math.floor(t * 24)) - .5) * 14 * (1 - seg(t, 43.4, 44.1)) : 0;
  const cam = { x: 600 + shake, y: 860, z: 1.05 };
  drawBG(sg, NIGHT, cam); snowFall(t, 40, false, 60); begin(t, cam);
  for (let i = 0; i < 9; i++) { const t0 = 38.0 + i * .62; F.boom(200 + hash(i * 4.1) * 800, 300 + hash(i * 2.3) * 500, 80 + hash(i) * 60, seg(t, t0, t0 + .7), i, i % 3 === 0 ? 'BUM!' : null); }
  const pop_ = tc >= 40.72 && tc < 41.6, hy = pop_ ? -Math.sin(seg(tc, 40.72, 41.6) * Math.PI) * 160 : 0;
  hero({ x: 540, y: FLOOR + 470, k: 1.15, t: tc, sy: .92, eyes: { type: 'wide', ly: -.5 }, brows: 'sad', mouth: { type: 'wavy' }, hatDy: hy, sweat: [[110, -520, 10], [-110, -500, 9]],
    armL: { x: -110, y: -470, hand: 'open', front: true }, armR: { x: 110, y: -470, hand: 'open', front: true } });
  if (pop_) stars(540, FLOOR + 470 - 620, t);
  // trincheira de sacos de areia na frente
  for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) shape(rr(-120 + i * 150 + r * 75, FLOOR + 300 - r * 60, 160, 80, 36), { fill: r ? '#B9A982' : '#A89870', lw: LW(.9) });
  scr();
  card('POSIÇÃO PERDIDA', t, 40.72, 41.86, 240, 680, 56); card('BAIXAS', t, 41.86, 42.88, 240, 420, 62);
  if (t >= 42.88) { card('MORAL', t, 42.88, 44.14, 240, 420, 62); const u = eio(seg(t, 42.9, 43.6)); sg.save(); sg.translate(540, 470); sg.fillStyle = '#F1EEE6'; sg.strokeStyle = '#0E0D0C'; sg.lineWidth = 6; sg.beginPath(); sg.arc(0, 0, 130, Math.PI, TAU); sg.closePath(); sg.fill(); sg.stroke(); sg.rotate(lerp(-.3, -Math.PI + .25, u)); sg.fillStyle = '#B5352A'; sg.fillRect(0, -6, 115, 12); sg.restore(); }
}

// 10 — O deboche voltou: "a cobra não fumou"
function deboche2(t) {
  const tc = q2(t);
  const cam = { x: 540, y: 820, z: 1.05 };
  drawBG(sg, RIO, cam); begin(t, cam);
  F.snake(560, 1150, 1.1, tc, { mood: 'laugh', up: 1 });
  const a = eo(seg(t, 44.3, 44.7));
  if (a > 0) F.laughHand(lerp(-500, 0, a), 700, 1.2, .1, t);
  if (a > 0) push(), translate(1100, 900), scale(-1, 1), F.laughHand(lerp(-500, 0, a), 0, 1.2, -.1, t + 1), pop();
  scr();
  if (t < 46.08) { const s = eo(seg(t, 44.14, 44.6)); begin(t, { x: 540, y: 960, z: 1 }); F.newspaper(540, lerp(-600, 520, s), .62, -.05, 'E A COBRA?', 'O DEBOCHE CONTINUA', { title: 'O MALHO', date: 'RIO DE JANEIRO — 1944', hs: 70 }); scr(); }
  if (t >= 46.08) { title('A COBRA', t, 46.2, 300, 100); title('NÃO FUMOU!', t, 46.46, 420, 104, C.yellow); }
  for (let i = 0; i < 4; i++) if (t > 44.5 + i * .5) fatTitle(sg, 'HA HA', [200, 880, 240, 860][i], [1200, 1150, 640, 700][i], 58 * pop1(t, 44.5 + i * .5, .2), { rot: i % 2 ? .2 : -.2 });
}

// 11 — Monte Castelo: posição fortificada
function monte(t) {
  const tc = q2(t);
  const u = ss(seg(t, 48.1, 50.0));
  const cam = { x: lerp(600, 760, u), y: lerp(900, 120, u), z: lerp(1.05, .95, u) };
  drawBG(sg, MONTE, cam); snowFall(t, 40); begin(t, cam);
  const fire = i => (Math.floor(t * 12) + i) % 3 === 0 && t > 50.9;
  F.bunker(560, 60, .8, fire(0)); F.bunker(980, 40, .8, fire(1)); F.bunker(760, -170, .7, fire(2)); F.bunker(400, 260, .9, fire(1));
  F.wire(200, 1300, 380);
  scr();
  title('MONTE', t, 49.0, 300, 120); title('CASTELO', t, 49.2, 430, 124, C.yellow);
  card('ALEMÃES HÁ MESES', t, 50.66, 53.62, 1250, 720, 54);
  if (t >= 53.62) { const s = pop1(t, 53.62, .22); sg.save(); sg.translate(540, 1240); sg.rotate(-.12); sg.scale(s, s); sg.strokeStyle = '#B5352A'; sg.lineWidth = 12; sg.strokeRect(-330, -70, 660, 140); sg.font = '78px Shrikhand'; sg.fillStyle = '#B5352A'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('FORTIFICADO', 0, 8); sg.restore(); }
}

// 12 — 1ª e 2ª tentativa: deu ruim (sobe o morro, BUM, volta quicando)
function tentativas(t) {
  const tc = q2(t);
  const cam = { x: 640, y: 560, z: .78 };
  drawBG(sg, MONTE, cam); snowFall(t, 40); begin(t, cam);
  F.bunker(760, -170, .8, (Math.floor(t * 12)) % 3 === 0); F.bunker(980, 40, .8, (Math.floor(t * 12) + 1) % 3 === 0);
  const run = (t0, tb, tl) => {   // corre até tb, explode, voa de volta até tl
    if (t < tb) { const u = seg(t, t0, tb); return { x: lerp(300, 640, u), y: lerp(FLOOR + 300, 320, u), legs: 'run', rot: -.25, fly: 0 }; }
    const u = seg(t, tb, tl); return { x: lerp(640, 260, u), y: lerp(320, FLOOR + 300, u) - Math.sin(u * Math.PI) * 500, legs: "stand", rot: u * TAU * 2, fly: 1, u };
  };
  const second = t >= 58.32, st = second ? run(58.32, 58.9, 59.7) : run(56.08, 57.8, 58.3);
  if (st.fly && st.u < .5) F.boom(640, 300, 160, st.u * 2, second ? 5 : 2, 'BUM!');
  push(); translate(st.x, st.y); rotate(st.rot);
  hero({ x: 0, y: 0, k: .85, t: tc, legs: st.legs, phase: tc * 16, dir: 1, eyes: { type: st.fly ? 'squeeze' : 'open' }, brows: st.fly ? null : 'angry', mouth: { type: st.fly ? 'wavy' : 'grin' },
    armL: st.fly ? { x: -160, y: -460, hand: 'open' } : { x: -60, y: -260, hand: 'grab', front: true, item: (x, y) => F.rifle(x + 30, y, -.5, .8), itemBack: true }, armR: st.fly ? { x: 160, y: -460, hand: 'open' } : { x: 90, y: -230, hand: 'fist' } });
  pop();
  if (st.fly && st.u > .9) stars(st.x, st.y - 520, t);
  scr();
  card('1ª TENTATIVA', t, 56.2, 58.32, 240, 520, 56); card('2ª TENTATIVA', t, 58.32, 60.02, 240, 520, 56);
  if (t > 57.9 && t < 58.32) fatTitle(sg, 'X', 880, 240, 120 * pop1(t, 57.9, .2), { face: '#B5352A' });
  if (t > 59.2) fatTitle(sg, 'X', 880, 240, 120 * pop1(t, 59.2, .2), { face: '#B5352A' });
}

// 13 — 3ª: meses comendo rango azedo no frio
function rango(t) {
  const tc = q2(t);
  const cam = { x: 560, y: lerp(560, 590, ss(seg(t, 60, 64))), z: 1.4 };
  drawBG(sg, MONTE, cam); snowFall(t, 70, false, 80); begin(t, cam);
  const yuck = tc >= 62.4;
  hero({ x: 560, y: FLOOR + 160, k: 1.05, t: tc, legs: 'sit', dir: 1, sy: breath(tc, .015), eyes: { type: yuck ? 'squeeze' : 'open', ly: .6 }, brows: yuck ? null : 'sad', mouth: { type: yuck ? 'bleh' : 'flat' }, sweat: yuck ? [[110, -520, 10]] : null,
    armL: { x: 110, y: -200, hand: 'grab', front: true }, armR: { x: 150, y: -300 + (yuck ? 0 : Math.sin(tc * 8) * 30), hand: 'grab', front: true, item: (x, y) => { push(); translate(x, y); rotate(.3); shape(rr(0, -6, 90, 12, 5), { fill: '#8A8F92', lw: LW(.6) }); pop(); } } });
  F.messTin(700, FLOOR - 50, .62, t);
  scr(); card('3ª TENTATIVA', t, 60.4, 61.98, 240, 520, 56);
  if (yuck) { card('RANGO AZEDO', t, 62.4, 64.02, 240, 560, 56); fatTitle(sg, 'ECA!', 820, 560, 80 * pop1(t, 62.5, .25), { rot: .15 }); }
}

// 14 — A tomada: bandeira no cume (21/02/1945)
function vitoria(t) {
  const tc = q2(t);
  const u = ss(seg(t, 64.0, 64.6));
  const cam = { x: 760, y: lerp(200, -60, u), z: lerp(.9, 1.0, u) };
  drawBG(sg, MONTE, cam);
  if (t >= 64.52) { sg.save(); sg.globalAlpha = ss(seg(t, 64.52, 64.9)); sunburst(sg, cam, 760, -300, t * .3, { col: 'rgba(255,240,190,.4)' }); sg.restore(); }
  begin(t, cam);
  const plant = eo(seg(t, 64.52, 64.9));
  F.flagBR(820, lerp(-60, -250, plant), .8, t, 420);
  const ph = tc * 14;
  [[440, 0, 120], [560, 1, 160], [1000, 2, 140]].forEach(([x, m, dy]) => kid({ ...HERO, ...MATES[m], x, y: -230 + dy, k: .7, t: tc, legs: tc < 64.52 ? 'run' : 'stand', phase: ph + m, dir: x > 760 ? -1 : 1, eyes: { type: tc >= 64.52 ? 'happy' : 'open' }, mouth: { type: 'beam' }, armR: tc >= 64.52 ? { x: 150, y: -470 + Math.sin(tc * 12 + m) * 30, hand: 'fist' } : { x: 90, y: -230, hand: 'fist' }, armL: { x: -90, y: -220, hand: 'fist' } }));
  hero({ x: 720, y: -210, k: .85, t: tc, sy: breath(tc, .02), eyes: { type: tc >= 64.6 ? 'happy' : 'open' }, mouth: { type: 'beam' }, blush: true,
    armR: { x: 150, y: lerp(-300, -520, plant), hand: 'grab' }, armL: { x: -150, y: -470 + Math.sin(tc * 12) * 30, hand: 'fist' } });
  Q.confetti(t, 64.6, 50, [40, 1040, 120, 1500]);
  scr(); title('A COBRA', t, 64.52, 300, 100); title('FUMOU!', t, 64.72, 420, 120, C.yellow);
  card('21 DE FEVEREIRO DE 1945', t, 65.1, 66.66, 1250, 900, 50);
}

// 15 — Hoje, cidade italiana homenageia o Brasil
function vila(t) {
  const tc = q2(t);
  const cam = { x: lerp(500, 560, ss(seg(t, 66.66, 70.98))), y: 760, z: .92 };
  drawBG(sg, VILA, cam); begin(t, cam);
  F.monument(620, 1080, 1);
  // o senhor italiano agitando a bandeirinha do Brasil
  const wv = Math.sin(tc * 10) * 30;
  kid({ x: 220, y: FLOOR + 260, k: .95, t: tc, outfit: 'casual', shirt: '#6B4A3A', hair: 'side', glasses: false, skin: '#F0D2B6', eyes: { type: 'happy' }, mouth: { type: 'beam' }, blush: true,
    armR: { x: 160, y: -470 + wv, hand: 'grab', item: (x, y) => F.flagBR(x, y + 20, .35, t, 300) }, armL: { x: -80, y: -200, hand: 'fist' } });
  kid({ x: 960, y: FLOOR + 220, k: .8, t: tc, outfit: 'casual', shirt: '#8A4A4A', hair: 'curly', glasses: false, skin: '#EBC9A6', eyes: { type: 'happy' }, mouth: { type: 'smile' }, armL: { x: -150, y: -460 - wv, hand: 'wave' }, armR: { x: 80, y: -200, hand: 'fist' } });
  scr(); card('DÉCADAS DEPOIS', t, 66.7, 68.66, 240, 600, 58); card('GRAZIE, BRASILE!', t, 68.66, 70.98, 240, 640, 58);
}

// 16 — ...mais homenagens do que nós (no Brasil: "quem?")
function nos(t) {
  const tc = q2(t);
  const cam = { x: 560, y: 780, z: 1.0 };
  drawBG(sg, RIO, cam); begin(t, cam);
  // o velho pracinha (o herói, de cabelo branco) com a medalha
  hero({ x: 330, y: FLOOR + 300, k: 1.0, t: tc, outfit: 'casual', shirt: C.olive, hat: null, hair: 'curly', skin: C.skin, eyes: { type: 'open', lx: .6, lid: .3 }, brows: 'sad', mouth: { type: 'flat' }, bags: true,
    armL: { x: -70, y: -230, hand: 'fist' }, armR: { x: 80, y: -230, hand: 'fist' } });
  snakePatch(330 + 40, FLOOR + 300 - 290, .5, 0, { text: false });
  kid({ x: 820, y: FLOOR + 300, k: .95, t: tc, outfit: 'casual', shirt: C.blue, hair: 'side', glasses: false, skin: '#D9A97F', eyes: { type: 'open', lx: -.6 }, brows: 'up', mouth: { type: 'o' },
    armL: { x: -150, y: -330, hand: 'open', rot: -2.6 }, armR: { x: 150, y: -330, hand: 'open', rot: -.5 } });
  Q.speech(800, 380, 380, 130, [820, 540], pop1(t, 72.3, .25), 'QUEM?', 70);
  scr(); card('MAIS QUE NÓS...', t, 73.4, 74.4, 240, 560, 58);
}

// 17 — Por fim, a cobra fumou: o impossível aconteceu
function fumou(t) {
  const tc = q2(t);
  scr(); sg.fillStyle = '#4F4D49'; sg.fillRect(0, 0, 1080, 1920);
  const cam = { x: 540, y: 960, z: 1 };
  sunburst(sg, cam, 540, 820, t * .35, { col: 'rgba(240,238,230,.14)' });
  begin(t, cam);
  push(); translate(540, 640); rotate(Math.sin(t * 3) * .04); scale(4.6 * pop1(t, 74.5, .4)); snakePatch(0, 0, 1, 0, { smoke: t * .7 }); pop();
  hero({ x: 540, y: 1560, k: .9, t: tc, sy: breath(tc, .02), eyes: { type: tc >= 76.2 ? 'happy' : 'open' }, mouth: { type: 'beam' }, blush: true, armR: tc >= 75.4 ? SALUTE : { x: 90, y: -200, hand: 'fist' }, armL: { x: -90, y: -200, hand: 'fist' } });
  Q.confetti(t, 75.4, 60, [40, 1040, 120, 1500]);
  scr(); title('A COBRA FUMOU!', t, 75.16, 230, 96, C.yellow);
  card('O IMPOSSÍVEL ACONTECEU', t, 77.1, 78.7, 1100, 860, 52);
}

// 18 — CTA: "você sabia?"
function cta(t) {
  const tc = q2(t);
  const cam = { x: 560, y: lerp(560, 520, ss(seg(t, 78.7, 82.6))), z: lerp(1.25, 1.4, ss(seg(t, 78.7, 82.6))) };
  drawBG(sg, MONTE, cam); snowFall(t, 40); begin(t, cam);
  const point = tc >= 79.0;
  hero({ x: 560, y: FLOOR + 260, k: 1.05, t: tc, sy: breath(tc, .015), eyes: { type: tc > 81.9 ? 'happy' : 'open', lx: .1 }, brows: point ? 'up' : null, mouth: { type: tc > 81.9 ? 'beam' : 'grin' }, blush: true,
    armR: point ? { x: 190, y: -440, hand: 'point', rot: .1 + Math.sin(tc * 10) * .05, front: true } : { x: 90, y: -200, hand: 'fist' }, armL: { x: -90, y: -200, hand: 'fist' } });
  scr();
  card('ME CONTA AQUI!', t, 78.8, 80.1, 240, 600, 58);
  if (t >= 80.1) { title('VOCÊ', t, 80.1, 240, 100); title('SABIA?', t, 80.3, 360, 110, C.yellow); }
  if (t >= 82.0) iris(...W2S(cam, 560, FLOOR + 260 - 430 * 1.05), lerp(1500, 0, ei(seg(t, 82.0, NARR_END))));
}

// 19 — Vinheta: logo do ELEMENTAR PREPARATÓRIO
function vinheta(t) {
  scr(); sg.fillStyle = '#121110'; sg.fillRect(0, 0, 1080, 1920);
  sunburst(sg, { x: 540, y: 960, z: 1 }, 540, 900, t * .35, { col: 'rgba(240,238,230,.07)' });
  const s = back(seg(t, NARR_END + .1, NARR_END + .6), 1.8);
  const wob = Math.sin((t - NARR_END) * 3) * .02 * (1 - seg(t, NARR_END, NARR_END + 2));
  if (s > 0) {
    sg.save(); sg.translate(540, 900); sg.rotate(wob); sg.scale(s, s);
    sg.fillStyle = 'rgba(0,0,0,.6)'; sg.beginPath(); sg.arc(10, 14, 352, 0, TAU); sg.fill();
    sg.drawImage(IMG.elementar, -350, -350, 700, 700);
    sg.restore();
  }
  if (t > NARR_END + .8 && t < NARR_END + 1.5) { const u = seg(t, NARR_END + .8, NARR_END + 1.5); sg.save(); sg.beginPath(); sg.arc(540, 900, 350, 0, TAU); sg.clip(); sg.fillStyle = 'rgba(255,253,245,.22)'; sg.translate(lerp(-300, 1400, u), 900); sg.rotate(.5); sg.fillRect(-60, -900, 120, 1800); sg.restore(); }
  if (t > DUR - .6) iris(540, 900, lerp(1400, 0, ei(seg(t, DUR - .6, DUR - .05))));
}

const FN = { deboche, enrola, cobra, submarino, jornal, treino, viagem, inverno, combate, deboche2, monte, tentativas, rango, vitoria, vila, nos, fumou, cta, vinheta };
export function renderScene(t, o = {}) {
  sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalAlpha = 1; sg.filter = 'none'; sg.fillStyle = '#000'; sg.fillRect(0, 0, 1080, 1920);
  const sh = shotAt(t);
  FN[sh[1]](t);
  T.BASE.splice(0, 6, 1, 0, 0, 1, 0, 0); T.reset();
  if (!o.nosub && t < NARR_END - .05) { const c = SUBS.find(s => t >= s.t0 && t < s.t1); if (c) subCard(sg, c, t, 1560); }
  const f = Math.round(t * 24), jump = SHOTS.some(s => s[0] > 0 && Math.round(s[0] * 24) === f) ? 4 : 0;
  return { jump, slip: 0 };
}

// ——— eventos de som (events.json → audio.py) ———
const E = [];
const ev = (t, type, extra = {}) => E.push({ t: +t.toFixed(3), type, ...extra });
ev(.05, 'irisOpen'); [.3, .8, 2.2].forEach(x => ev(x, 'whoosh')); for (let i = 0; i < 6; i++) ev(.4 + i * .55, 'laugh'); ev(4.38, 'boomFar'); ev(4.4, 'pop');
ev(6.44, 'snore'); ev(7.6, 'snore'); for (let i = 0; i < 3; i++) ev(8.68 + i * .55, 'page'); ev(9.24, 'pop'); ev(10.6, 'snore'); ev(11.66, 'stinger'); for (let i = 0; i < 4; i++) ev(11.9 + i * .2, 'pop');
ev(12.95, 'snakeUp'); ev(13.1, 'pop'); ev(13.64, 'pop'); ev(13.9, 'boing'); ev(14.5, 'laugh'); ev(14.7, 'laugh');
ev(15.92, 'seaNight', { d: 4.8 }); ev(16.84, 'bubble'); ev(17.68, 'torpedo'); ev(18.22, 'boom'); ev(18.7, 'creak'); ev(19.4, 'sinkGlug');
ev(20.72, 'spin'); ev(21.5, 'paper'); ev(22.08, 'stamp');
for (let x = 24.3; x < 29; x += .5) ev(x, 'march'); ev(26.04, 'pop'); for (let i = 0; i < 2; i++) ev(26.6 + i * .6, 'page'); ev(27.54, 'pop'); ev(28.4, 'whistleBlow');
ev(29.12, 'shipHorn'); ev(31.4, 'pop'); ev(31.84, 'ding');
ev(32.96, 'wind', { d: 5 }); ev(33.22, 'pop'); ev(34.0, 'slideDown'); ev(34.6, 'pop'); for (let x = 35; x < 37.8; x += .12) ev(x, 'chatter'); ev(36.42, 'thud'); ev(36.44, 'pop');
for (let i = 0; i < 9; i++) ev(38.0 + i * .62, i % 3 === 0 ? 'boom' : 'boomFar'); ev(40.72, 'boing'); ev(40.72, 'pop'); ev(41.86, 'pop'); ev(42.88, 'pop'); ev(42.9, 'slideDown');
ev(44.14, 'whoosh'); ev(44.3, 'whoosh'); for (let i = 0; i < 4; i++) ev(44.5 + i * .5, 'laugh'); ev(46.2, 'pop'); ev(46.46, 'stinger');
ev(48.1, 'wind', { d: 2 }); ev(49.0, 'cymbal'); ev(49.2, 'pop'); for (let x = 50.96; x < 56; x += .25) ev(x, 'mg'); ev(50.66, 'pop'); ev(53.62, 'stamp');
ev(56.08, 'whistleBlow'); for (let x = 56.1; x < 57.8; x += .16) ev(x, 'step'); ev(57.8, 'boom'); ev(57.85, 'slideDown'); ev(58.25, 'thud'); ev(57.9, 'buzz');
for (let x = 58.35; x < 58.9; x += .13) ev(x, 'step'); ev(58.9, 'boom'); ev(58.95, 'slideDown'); ev(59.65, 'thud'); ev(59.2, 'buzz');
ev(60.4, 'pop'); ev(60.6, 'flies', { d: 3.3 }); ev(62.4, 'yuck'); ev(62.4, 'pop');
ev(64.02, 'charge'); ev(64.52, 'cymbal'); ev(64.52, 'confetti'); ev(64.72, 'pop'); ev(65.1, 'pop');
ev(66.66, 'bells', { d: 4 }); ev(66.7, 'pop'); ev(68.66, 'pop');
ev(70.98, 'whoosh'); ev(72.3, 'pop'); ev(72.4, 'cricket'); ev(73.4, 'sigh');
ev(74.5, 'logoHit'); ev(75.16, 'cymbal'); ev(75.4, 'salute'); ev(75.4, 'confetti'); ev(77.1, 'sparkle');
ev(78.8, 'pop'); ev(79.0, 'boing'); ev(80.1, 'pop'); ev(80.3, 'pop'); ev(81.95, 'ding'); ev(82.0, 'irisClose');
ev(NARR_END + .1, 'logoHit'); ev(NARR_END + .8, 'sparkle'); ev(DUR - .6, 'irisClose');
export const EV = E.sort((a, b) => a.t - b.t);
export const TEXTS = () => [];
