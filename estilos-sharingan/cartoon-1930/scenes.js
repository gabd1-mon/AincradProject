// scenes.js — o filme inteiro: 13 planos travados na fala do Narrador (tempos reais do faster-whisper).
// Personagens em "twos" (12 fps), câmera a 24 fps. Andamento 120 BPM: 1 tempo = 0,5 s = 12 quadros.
import * as T from './toon.js';
import { P, glove, pieEye } from './parts.js';
import { sharingan, lamp, hat, star, smokeTail } from './sharingan.js';
import * as PR from './props.js';
import { paintRoom, paintStage, drawBG, camBase, sunburst, FLOOR, DESK } from './bg.js';
import { fatTitle, limeLine, plate, subCard } from './ui.js';
import { SUBS } from './subs.js';
import { clamp, lerp, seg, ss, eo, ei, eio, back, spring, hash, TAU } from '/core/lib.js';
const { push, pop, translate, scale, rotate, shape, stroke, ell, rr, rect, spline, quad, text } = T;

export const DUR = 60.0;
const BEAT = .5;
const q2 = t => Math.floor(t * 12 + 1e-6) / 12;                       // desenhos em "twos"
const breath = (tc, amp = .05, ph = 0) => 1 + amp * Math.cos(TAU * tc / BEAT + ph);   // estica no tempo, achata no contratempo
const bob = (tc, a = 8) => Math.sin(TAU * tc / (2 * BEAT)) * a;
const pop1 = (t, t0, d = .28, s = 2.2) => t < t0 ? 0 : back(seg(t, t0, t0 + d), s);
const mix = (a, b, u) => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), hand: u < .5 ? a.hand : b.hand, rot: (a.rot != null && b.rot != null) ? lerp(a.rot, b.rot, u) : (u < .5 ? a.rot : b.rot), front: u < .5 ? a.front : b.front, bend: lerp(a.bend ?? -16, b.bend ?? -16, u), item: u < .5 ? a.item : b.item });
// sequência de poses com transição suave: keys = [[t, pose], ...], d = duração da transição
function poseAt(tc, keys, d = .18) {
  let i = 0; while (i + 1 < keys.length && tc >= keys[i + 1][0]) i++;
  if (i === 0 || tc >= keys[i][0] + d) return keys[i][1];
  const u = eio(seg(tc, keys[i][0], keys[i][0] + d)); return mix(keys[i - 1][1], keys[i][1], u);
}
const camKeys = (t, keys) => { let i = 0; while (i + 1 < keys.length && t >= keys[i + 1][0]) i++; const [t0, c0, d] = keys[i]; if (i === 0) return c0; const c1 = keys[i - 1][1], u = eio(seg(t, t0, t0 + (d || .6))); return { x: lerp(c1.x, c0.x, u), y: lerp(c1.y, c0.y, u), z: lerp(c1.z, c0.z, u) }; };
const W2S = (cam, x, y) => [540 + (x - cam.x) * cam.z, 960 + (y - cam.y) * cam.z];
const toL = (gp, w) => ({ x: (w[0] - gp.x) / gp.k, y: (w[1] - gp.y) / gp.k });

let sg = null, ROOM = null, STAGE = null;
export function init(g) { sg = g; ROOM = paintRoom(); STAGE = paintStage(); T.init(sg.canvas); }
function begin(t, cam, amp = 1.2) { T.BASE.splice(0, 6, ...camBase(cam)); T.frame(t, { amp }); }
function room(cam, squash = 0) { drawBG(sg, ROOM, cam, squash); }
function stageBack(cam, t, o = {}) {
  drawBG(sg, STAGE.back, cam, o.squash || 0);
  const fy = W2S(cam, 0, FLOOR)[1];
  sg.save(); sg.beginPath(); sg.rect(0, 0, 1080, fy); sg.clip();
  sunburst(sg, cam, o.sx ?? 540, o.sy ?? 520, t * .12, { col: o.sunCol });
  sg.restore();
}
function stageFront(cam) { drawBG(sg, STAGE.front, cam); }
const scr = () => sg.setTransform(1, 0, 0, 1, 0, 0);

// ———————————— PLANOS ————————————
export const SHOTS = [
  [0, 'abertura'], [2.24, 'poof'], [5.54, 'moviola'], [10.80, 'cem'], [13.50, 'moldes'], [18.90, 'escada'], [23.68, 'roda'],
  [27.98, 'erro'], [34.34, 'aprende'], [38.06, 'inteligente'], [43.30, 'oficina'], [51.24, 'cta'], [54.24, 'final'],
];
const shotAt = t => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x[0]) s = x; return s; };

const HATS = { swaps: [[9.64, 'cartola'], [9.84, 'boina'], [10.08, 'caubói'], [10.32, 'coroa']] };

// 1 — Abertura: a íris abre na tampa da lamparina; dois olhos espiam; a fumaça vira um "?"
function abertura(t) {
  const tc = q2(t);
  const cam = { x: 380, y: lerp(630, 580, ss(seg(t, 0, 2.24))), z: lerp(2.6, 2.1, ss(seg(t, 0, 2.24))) };
  room(cam); begin(t, cam);
  const lid = ss(seg(tc, .12, .4));
  const lx = tc < .5 ? 0 : tc < .75 ? -.9 : tc < 1.0 ? .9 : .2, ly = tc < 1.0 ? 0 : -1;
  lamp({ x: 300, y: DESK, k: 1.1, t: tc, sy: breath(tc, .03), lid, peek: () => {
    shape(ell(0, -92, 38, 12, 20), { fill: P.ink, lw: S_LW(.5) });
    const blink = tc > 1.62 && tc < 1.75 ? .9 : 0;
    pieEye(-15, -106, 12, 17, { lx, ly, lid: blink, lidCol: P.white }); pieEye(15, -106, 12, 17, { lx, ly, lid: blink, lidCol: P.white });
  } });
  // fumacinha sobe e vira "?"
  const u = seg(tc, .82, 1.16);
  if (u > 0) {
    const tip = [494, 646], c = [lerp(tip[0], 440, eo(u)), lerp(tip[1], 450, eo(u)) + Math.sin(t * 3) * 5], s = back(u, 2.4) * 1.0;
    smokeTail([c[0] - 4, c[1] + 60 * s], tip, .45, t, 'happy', { w0: 30, w1: 10, bend: .2 });
    push(); translate(c[0], c[1]); scale(s); rotate(Math.sin(t * 2.5) * .08);
    const Qc = spline([[-44, -40], [-34, -78], [0, -94], [38, -78], [44, -40], [16, -8], [0, 16], [0, 40]], false, 6);
    shape(ribbonOf(Qc, 34, 26), { fill: P.white, lw: S_LW(.9) });
    shape(ell(0, 78, 17, 16, 18), { fill: P.white, lw: S_LW(.9) });
    pop();
  }
  // a íris abre
  const r = 1500 * eo(seg(t, 0, .7));
  const c0 = W2S(cam, 300, DESK - 100);
  iris(c0[0], c0[1], r);
  // perguntas do público
  for (const [t0, x, y, rot] of [[1.5, 210, 420, -.25], [2.0, 860, 330, .2]]) { const s = pop1(t, t0); if (s > 0) fatTitle(sg, '?', x, y, 150 * s, { rot }); }
}
const S_LW = k => T.S.lw * k;
import { ribbon as ribbonOf } from './parts.js';
function iris(cx, cy, r) {
  if (r > 2400) return;
  scr(); sg.fillStyle = '#000'; sg.beginPath(); sg.rect(0, 0, 1080, 1920); sg.arc(cx, cy, Math.max(0, r), 0, TAU, true); sg.fill('evenodd');
}

// 2 — POOF: o mascote sai da lamparina; letreiro "SHARINGAN"
function poof(t) {
  const tc = q2(t);
  const cam = { x: 470, y: lerp(470, 500, ss(seg(t, 2.24, 5.54))), z: lerp(1.28, 1.36, ss(seg(t, 2.24, 5.54))) };
  room(cam); begin(t, cam);
  const shk = tc < 2.68 ? 5 * seg(tc, 2.24, 2.4) : 0;
  const sy = tc < 2.68 ? 1 - .14 * seg(tc, 2.3, 2.62) : 1 + .14 * Math.exp(-(tc - 2.68) * 7) * Math.cos((tc - 2.68) * 26);
  const tip = lamp({ x: 300, y: DESK, k: 1.1, t: tc, shake: shk, sy });
  const u = seg(tc, 2.68, 3.0);
  const fin = { x: 610, y: 520 };
  if (u > 0) {
    const k = .95 * back(u, 2.2);
    const gp = { x: lerp(tip[0] + 20, fin.x, eo(u)), y: lerp(tip[1] - 30, fin.y, eo(u)) + bob(tc, 6), k: Math.max(.05, k) };
    const holdStrip = tc >= 3.5;
    const spread = tc < 3.86 ? 120 : tc < 4.78 ? lerp(120, 230, eo(seg(tc, 3.86, 4.5))) : 240;
    const arms = holdStrip ? { armL: { x: -spread, y: -120, hand: 'grab', front: true }, armR: { x: spread, y: -120, hand: 'grab', front: true } }
      : { armL: { x: -170, y: -260, hand: 'open' }, armR: { x: 170, y: -260, hand: 'open' } };
    const happy = tc > 4.78 && tc < 5.2;
    sharingan({ ...gp, t: tc, tailTo: tip, tailBend: -.25, hat: 'turbante', mood: 'happy', eyes: { type: happy ? 'happy' : 'open', lx: tc > 3.5 && tc < 4.6 ? 0 : 0, ly: holdStrip && tc < 4.6 ? .5 : 0 }, mouth: { type: tc < 3.0 ? 'o' : holdStrip ? 'grin' : 'beam' }, brows: tc < 3.0 ? 'up' : null, sx: 1 / Math.sqrt(breath(tc, .03)), sy: breath(tc, .03), ...arms, layer: holdStrip ? 'body' : 'all' });
    if (holdStrip) {
      const a = [gp.x - spread * gp.k + 24 * gp.k, gp.y - 120 * gp.k], b = [gp.x + spread * gp.k - 24 * gp.k, gp.y - 120 * gp.k];
      const sag = tc < 4.78 ? 40 : 6 + 20 * Math.exp(-(tc - 4.78) * 6) * Math.cos((tc - 4.78) * 30);
      const pts = []; for (let i = 0; i <= 12; i++) { const v = i / 12; pts.push([lerp(a[0], b[0], v), lerp(a[1], b[1], v) + Math.sin(v * Math.PI) * sag]); }
      PR.filmStrip(pts, 46, { every: 2, frameCol: P.light });
      sharingan({ ...gp, t: tc, ...arms, layer: 'arms' });
    }
  }
  PR.poof(tip[0] + 10, tip[1] - 40, 170, seg(tc, 2.68, 3.25), 3);
  // letreiro
  scr();
  const bounce = i => { const t0 = 2.24 + i * .04, e = seg(t, t0, t0 + .3); if (e <= 0) return -3000; return -420 * (1 - back(e, 1.6)) - Math.max(0, Math.sin(TAU * (t / BEAT) / 2 - i * .45)) * 16; };
  fatTitle(sg, 'YouTube', 540, 250, 120, { bounce });
  fatTitle(sg, 'SHARINGAN', 540, 385, 140, { bounce: i => bounce(i + 7) });
}

// 3 — Moviola: manivela, tesoura, troca de chapéus = troca de estilo
function moviola(t) {
  const tc = q2(t);
  const cam = { x: lerp(820, 850, ss(seg(t, 5.54, 10.8))), y: lerp(600, 580, ss(seg(t, 5.54, 10.8))), z: lerp(1.12, 1.24, ss(seg(t, 5.54, 10.8))) };
  room(cam); begin(t, cam);
  const crankOn = tc >= 6.88 && tc < 9.5, ca = crankOn ? (tc - 6.88) * TAU * .9 : tc >= 9.5 ? (9.5 - 6.88) * TAU * .9 : 0;
  let hatNow = 'turbante'; for (const [t0, h] of HATS.swaps) if (tc >= t0) hatNow = h;
  const MV = { x: 990, y: FLOOR, k: 1 };
  const tip = lamp({ x: 440, y: DESK, k: .9, t: tc, sy: breath(tc, .04, 1) });
  PR.moviola({ ...MV, sy: breath(tc, .03), spin: ca * 1.4, crank: ca, screen: (x, y, w, h) => {
    if (tc < 9.64) { for (let i = 0; i < 3; i++) { const yy = y + ((i * 30 + ca * 30) % 90) - 10; shape(rect(x + 10, yy, w - 20, 22), { fill: P.dmid, stroke: false, boil: 0 }); } }
    else { push(); translate(x + w / 2, y + h - 10); hat(hatNow, .55, tc); pop(); }
  } });
  const gp = { x: 780, y: 480 + bob(tc, 6), k: .95 };
  const knob = [MV.x + (172 + 66 * Math.sin(ca)) * MV.k, MV.y + (-380 - 66 * Math.cos(ca)) * MV.k];
  const strip = [1062, 436];
  const snipOpen = tc < 7.6 ? .8 : tc < 7.76 ? .8 : tc < 7.9 ? 0 : tc < 8.1 ? .7 : tc < 8.26 ? 0 : .3;
  const L0 = { x: -60, y: -90, hand: 'grab' }, R0 = { x: 60, y: -90, hand: 'grab' };
  const rub = Math.sin(tc * 20) * 8;
  const snipping = tc >= 7.5 && tc < 8.45;
  const armL = poseAt(tc, [[0, { x: -40 + rub, y: -100, hand: 'grab', front: true }], [6.75, { x: -130, y: -90, hand: 'open' }], [9.5, { x: -190, y: -230, hand: 'wave' }]]);
  const armR = poseAt(tc, [[0, { x: 40 - rub, y: -100, hand: 'grab', front: true }], [6.75, { ...toL(gp, knob), hand: 'grab', front: true }], [7.5, { ...toL(gp, [strip[0] - 40, strip[1] + 20]), hand: 'grab', rot: -.3, item: (x, y) => PR.scissors(x + 40, y - 20, -.3, .75, snipOpen) }], [8.45, { ...toL(gp, knob), hand: 'grab', front: true }], [9.5, { x: 190, y: -230, hand: 'wave' }]], .14);
  if (tc >= 6.88 && tc < 9.5 && !snipping && (tc < 7.4 || tc >= 8.6)) Object.assign(armR, toL(gp, knob));
  const lookM = tc > 6.7 && tc < 9.5;
  const wink = tc >= 10.32;
  sharingan({ ...gp, t: tc, tailTo: tip, tailBend: .3, hat: hatNow, mood: 'happy', eyes: { type: wink ? 'happy' : 'open', lx: lookM ? .8 : 0, ly: lookM ? .2 : 0 }, mouth: { type: tc < 6.88 ? 'smile' : tc < 9.6 ? 'grin' : 'beam' }, armL, armR, sy: breath(tc, .03), sx: 1 / Math.sqrt(breath(tc, .03)), faceX: lookM ? .5 : 0 });
  // pedacinho de filme cortado caindo
  for (const t0 of [7.76, 8.26]) { const u = seg(tc, t0, t0 + .7); if (u > 0 && u < 1) { push(); translate(strip[0] + 30, strip[1] + 10 + u * u * 520); rotate(u * 6); shape(rect(-18, -24, 36, 48), { fill: P.ink, lw: S_LW(.5) }); shape(rect(-10, -14, 20, 28), { fill: P.light, stroke: false, boil: 0 }); pop(); } }
  for (const [t0] of HATS.swaps) { const hd = [gp.x, gp.y - 290 * gp.k]; PR.poof(hd[0], hd[1], 90, seg(tc, t0 - .04, t0 + .3), t0 * 10); }
}

// 4 — 100%: ele agarra a borda da janela e o fotograma escorrega
function cem(t) {
  const tc = q2(t);
  const cam = { x: 560, y: 560, z: lerp(1.65, 1.78, ss(seg(t, 10.8, 13.5))) };
  room(cam); begin(t, cam);
  const gp = { x: 560, y: 830 + bob(tc, 5), k: 1.15 };
  const edge = toL(gp, [560 + (1040 - 540) / cam.z, 560 + (520 - 960) / cam.z]);
  const proud = tc >= 12.82;
  const armR = poseAt(tc, [[0, { x: 120, y: -120, hand: 'open' }], [11.2, { ...edge, hand: 'grab', rot: 0, front: true }], [11.85, { x: 150, y: -200, hand: 'open' }], [12.82, { x: 34, y: -120, hand: 'thumb', rot: Math.PI, front: true }]], .16);
  const armL = poseAt(tc, [[0, { x: -120, y: -110, hand: 'open' }], [11.9, { x: -170, y: -250, hand: 'wave' }], [12.82, { x: -110, y: -40, hand: 'fist' }]]);
  sharingan({ ...gp, t: tc, tailTo: [520, 1500], hat: 'coroa', mood: 'happy', eyes: { type: proud ? 'happy' : 'open', lx: tc > 11.1 && tc < 11.7 ? .9 : 0 }, mouth: { type: proud ? 'beam' : tc > 11.4 && tc < 11.8 ? 'o' : 'grin' }, brows: tc > 11.4 && tc < 11.8 ? 'up' : null, sx: proud ? 1.06 : 1, sy: breath(tc, .025), armL, armR, blush: proud });
  scr();
  const s1 = pop1(t, 11.80, .3);
  if (s1 > 0) { const bounce = i => { const e = seg(t, 11.8 + i * .06, 12.1 + i * .06); return e <= 0 ? -3000 : -300 * (1 - back(e, 1.8)) - Math.max(0, Math.sin(TAU * t / BEAT / 2 - i * .5)) * 14; }; fatTitle(sg, '100%', 540, 300, 210, { bounce }); }
  const s2 = seg(t, 12.42, 12.5);
  if (s2 > 0) { plate(sg, 540, 470, 640, 96); limeLine(sg, 'EDITADO POR ELA', 540, 474, 56, { face: P.paper, outline: P.ink, ow: 0 }); }
}
function slipAt(t) {
  if (t < 11.42 || t > 12.2) return 0;
  if (t < 11.62) return 300 * ei(seg(t, 11.42, 11.62));
  const u = t - 11.62; return 300 * Math.exp(-u * 9) * Math.cos(u * 22);
}

// 5 — Moldes: gaveta MOLDES, máquina de escrever vira bateria
const TYPE_LINES = ['COMO EU QUERO O VÍDEO:', '- cartoon anos 30', '- cortes no ritmo', '- legenda caprichada'];
const TYPE0 = 15.9, CPS = 28;
function moldes(t) {
  const tc = q2(t);
  const push2 = ss(seg(t, 17.4, 18.6));
  const typed = Math.max(0, Math.floor((tc - TYPE0) * CPS));
  let li = 0, left = typed; while (li < TYPE_LINES.length - 1 && left > TYPE_LINES[li].length) { left -= TYPE_LINES[li].length; li++; }
  const carr = 110 - Math.min(left, 22) * 9;
  const TW = { x: 370, y: DESK, k: .8 };
  const ph = 330 * eo(seg(tc, 15.2, 15.7));
  const paperC = [TW.x + carr * TW.k, TW.y - (260 + ph * .5) * TW.k];
  const cam = { x: lerp(370, paperC[0] + 30, push2), y: lerp(560, paperC[1] + 30, push2), z: lerp(1.1, 1.7, push2) };
  room(cam); begin(t, cam);
  const open = tc < 13.74 ? 0 : back(seg(tc, 13.74, 14.0), 2.4);
  PR.cabinet({ x: -10, y: FLOOR, k: .85, sy: breath(tc, .03), open });
  const tip = lamp({ x: 640, y: DESK, k: .62, t: tc, sy: breath(tc, .04, 1) });
  const fu = seg(tc, 14.4, 15.2);
  if (fu > 0 && fu < 1) { const a = [-10, FLOOR - 520], b = [TW.x + carr * TW.k, TW.y - 280 * TW.k]; push(); translate(lerp(a[0], b[0], fu), lerp(a[1], b[1], fu) - Math.sin(fu * Math.PI) * 300); rotate(fu * 5); shape(rect(-50, -64, 100, 128), { fill: P.white, lw: S_LW(.7) }); pop(); }
  const gp = { x: 665, y: 470 + bob(tc, 5), k: .8 };
  const typing = tc >= TYPE0 && tc < 18.6;
  const e8 = Math.floor((tc - TYPE0) / .125), hitL = typing && e8 % 2 === 0, hitR = typing && e8 % 2 === 1;
  const kiL = (e8 * 3) % 7, kiR = 7 + (e8 * 5) % 6;
  const keyW = (i, dn) => { const r = i < 7 ? 0 : 1, c = i < 7 ? i : i - 7; return [TW.x + (-200 + c * 66 + r * 22) * TW.k, TW.y + (-160 + 52 * r + (dn ? 4 : -26)) * TW.k]; };
  const armL = typing ? { ...toL(gp, keyW(kiL, hitL)), hand: 'point', rot: 2.0, front: true } : poseAt(tc, [[0, { x: -110, y: -60, hand: 'open' }], [13.6, { x: -220, y: -120, hand: 'point', rot: Math.PI + .2 }], [14.6, { x: -120, y: -40, hand: 'open' }]]);
  const armR = typing ? { ...toL(gp, keyW(kiR, hitR)), hand: 'point', rot: 2.2, front: true } : { x: 120, y: -60, hand: 'open' };
  const g = { ...gp, t: tc, tailTo: tip, tailBend: .3, hat: 'turbante', mood: 'happy', eyes: { type: 'open', lx: tc < 14.4 ? -.9 : -.4, ly: typing ? .7 : 0 }, faceX: -.4, mouth: { type: typing ? 'grin' : tc > 13.74 ? 'o' : 'smile' }, armL, armR, sy: breath(tc, .025) };
  sharingan({ ...g, layer: 'body' });
  const keys = []; if (hitL) keys.push(kiL); if (hitR) keys.push(kiR);
  const tw = { ...TW, sy: breath(tc, .03), carr, keys, lines: TYPE_LINES, reveal: typed, paperH: ph };
  PR.typewriter(tw);
  sharingan({ ...g, layer: 'arms' });
  PR.typewriter({ ...tw, part: 'paper' });
  scr();
  if (tc >= 13.74 && t < 17.4) { const s = pop1(t, 13.74, .3); plate(sg, 540, 290, 560 * s, 120 * s); if (s > .5) limeLine(sg, 'ABA MOLDES', 540, 294, 74, { face: P.white, outline: P.ink, ow: 0 }); }
}

// 6 — Escada: SIMPLES → COMPLEXA → CINEMATOGRÁFICA (esticada de braço até a claquete)
const COLS = [{ x: 190, top: 840, w: 300, lab: 'SIMPLES', fs: 50, t0: 20.02 }, { x: 520, top: 570, w: 300, lab: 'COMPLEXA', fs: 46, t0: 21.54 }, { x: 870, top: 300, w: 390, lab: 'CINEMATOGRÁFICA', fs: 33, t0: 22.70 }];
function column(c, tc) {
  const s = breath(tc, .025), bump = pop1(tc, c.t0, .3) > 0 && tc < c.t0 + .4 ? 1 + .08 * Math.sin(seg(tc, c.t0, c.t0 + .4) * Math.PI) : 1;
  push(); translate(c.x, FLOOR); scale(bump, s * bump);
  const h = FLOOR - c.top, w = c.w;
  shape([[-w / 2, -h], [w / 2, -h], [w / 2 + 26, -h - 22], [-w / 2 + 26, -h - 22]], { fill: P.mid });
  shape([[w / 2, -h], [w / 2 + 26, -h - 22], [w / 2 + 26, -22], [w / 2, 0]], { fill: P.dark });
  shape(rect(-w / 2, -h, w, h), { fill: P.dmid });
  for (let y = -h + 120; y < -30; y += 90) stroke([[-w / 2 + 16, y], [w / 2 - 16, y]], S_LW(.35), { line: P.dark });
  const lit = tc >= c.t0;
  shape(rr(-w / 2 + 14, -h + 18, w - 28, 76, 8), { fill: lit ? P.white : P.paper, lw: S_LW(lit ? .9 : .6) });
  text(c.lab, 0, -h + 59, { font: `${c.fs}px Limelight`, fill: P.ink });
  pop();
}
function escada(t) {
  const tc = q2(t);
  const cam = camKeys(t, [[18.9, { x: 560, y: 760, z: .95 }], [20.36, { x: 560, y: 520, z: .95 }, .5], [21.95, { x: 560, y: 290, z: .95 }, .45], [22.3, { x: 720, y: 60, z: 1.15 }, .4]]);
  stageBack(cam, t, { sx: 540, sy: 200, sunCol: tc >= 22.7 ? 'rgba(235,232,222,.16)' : undefined });
  begin(t, cam);
  COLS.forEach(c => column(c, tc));
  // claquete pendurada
  const clap = [840, -170];
  const hang = tc < 22.34 ? 0 : 1;
  stroke([[clap[0], -1400], [clap[0], clap[1] - 100]], S_LW(.6));
  const gk = .9, base = c => ({ x: c.x - 10, y: c.top - 140 });
  const P1 = base(COLS[0]), P2 = base(COLS[1]), P3 = base(COLS[2]);
  let gp, sy = 1;
  const hop = (a, b, t0, t1) => { const u = seg(tc, t0, t1); return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) - Math.sin(u * Math.PI) * 220 }; };
  if (tc < 20.2) { gp = P1; if (tc > 19.9) sy = .82; }
  else if (tc < 20.66) gp = hop(P1, P2, 20.2, 20.66);
  else if (tc < 21.85) { gp = P2; sy = tc < 20.8 ? .8 : tc > 21.65 ? .82 : 1; }
  else if (tc < 22.25) gp = hop(P2, P3, 21.85, 22.25);
  else { gp = P3; sy = tc < 22.36 ? .8 : 1; }
  gp = { ...gp, k: gk }; gp.y += (sy === 1 ? bob(tc, 5) : 0);
  const reach = tc >= 22.3, stretch = eo(seg(tc, 22.3, 22.62));
  const handUp = { x: lerp(110, (clap[0] - gp.x) / gk + 60, stretch), y: lerp(-260, (clap[1] - gp.y) / gk + 40, stretch), hand: tc >= 22.62 ? 'grab' : 'open', front: true };
  const armR = reach ? handUp : poseAt(tc, [[0, { x: 130, y: -200, hand: 'open' }], [20.2, { x: 160, y: -260, hand: 'wave' }], [20.66, { x: 120, y: -90, hand: 'open' }], [21.54, { x: 150, y: -240, hand: 'thumb' }], [21.85, { x: 160, y: -260, hand: 'wave' }]]);
  const armL = poseAt(tc, [[0, { x: -130, y: -200, hand: 'open' }], [20.2, { x: -160, y: -260, hand: 'wave' }], [20.66, { x: -120, y: -90, hand: 'open' }], [21.85, { x: -160, y: -260, hand: 'wave' }], [22.7, { x: -190, y: -250, hand: 'open' }]]);
  const cOpen = tc < 22.62 ? .8 : tc < 22.7 ? lerp(.8, 0, seg(tc, 22.62, 22.7)) : 0;
  const clapSw = tc >= 22.62 ? Math.sin((tc - 22.62) * 12) * .06 * Math.exp(-(tc - 22.62) * 2) : Math.sin(t * 2) * .05;
  PR.clapper({ x: clap[0], y: clap[1], k: 1, rot: clapSw, open: cOpen });
  sharingan({ ...gp, t: tc, sy, sx: 1 / Math.sqrt(sy), hat: 'turbante', mood: tc > 21.85 && tc < 22.25 ? 'alarm' : 'happy', eyes: { type: tc >= 22.7 ? 'happy' : 'open', ly: reach && tc < 22.7 ? -1 : 0, lx: reach ? -.2 : 0 }, mouth: { type: tc >= 22.7 ? 'beam' : reach ? 'o' : 'grin' }, armL, armR });
  stageFront(cam);
  if (tc >= 22.7) { // holofotes
    scr(); const h = W2S(cam, gp.x, gp.y - 200);
    for (const [sx, ph] of [[60, 0], [1020, 2]]) { const sw = Math.sin(t * 2.4 + ph) * 60; sg.fillStyle = 'rgba(255,252,240,.16)'; sg.beginPath(); sg.moveTo(sx, 100); sg.lineTo(h[0] - 170 + sw, h[1] + 260); sg.lineTo(h[0] + 170 + sw, h[1] + 260); sg.fill(); }
    const s = pop1(t, 22.7, .3); fatTitle(sg, 'CINEMATOGRÁFICA!', 540, 1240, 78 * s, { bounce: i => -Math.max(0, Math.sin(TAU * t / BEAT / 2 - i * .4)) * 10 });
  }
}

// 7 — Roda do aprendizado
function roda(t) {
  const tc = q2(t);
  const cam = { x: 540, y: lerp(640, 610, ss(seg(t, 23.68, 27.98))), z: lerp(.98, 1.06, ss(seg(t, 23.68, 27.98))) };
  stageBack(cam, t, { sy: 700 }); begin(t, cam);
  const nb = Math.floor((tc - 23.68) / BEAT), fr = seg((tc - 23.68) % BEAT, 0, .18);
  const ang = -(nb + eo(fr)) * TAU / 12 - Math.PI / 4;
  const labs = ['PEDE', 'ENTREGA', 'CORRIGE', 'APRENDE'];
  let hi = 0, best = 9; labs.forEach((_, i) => { const a = ang + (i + .5) / 4 * TAU; const d = Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))); if (d < best) { best = d; hi = i; } });
  // setas em volta
  for (let i = 0; i < 4; i++) { const a = ang * .5 + i / 4 * TAU; const r = 410, pts = []; for (let j = 0; j <= 8; j++) { const b = a + j / 8 * .9; pts.push([540 + Math.cos(b) * r, 720 + Math.sin(b) * r]); } shape(ribbonOf(pts, 18, 18), { fill: P.light, lw: S_LW(.7) }); const e = a + .9, hx = 540 + Math.cos(e) * r, hy = 720 + Math.sin(e) * r; push(); translate(hx, hy); rotate(e + Math.PI / 2); shape([[0, -34], [24, 0], [-24, 0]].map(([x, y]) => [y, x]), { fill: P.light, lw: S_LW(.7) }); pop(); }
  const gs = breath(tc, .02);
  push(); translate(540, 720); scale(gs, gs); translate(-540, -720);
  PR.gear({ x: 540, y: 720, r: 300, ang, labels: labs, hi });
  pop();
  PR.books({ x: 150, y: FLOOR, k: .8, sy: breath(tc, .05) });
  PR.phone({ x: 940, y: FLOOR, k: .7, sy: breath(tc, .05, Math.PI), t: tc });
  // mascote marchando em cima
  const step = Math.floor(tc / BEAT) % 2, ouSeja = tc >= 27.42;
  const gp = { x: 540, y: 720 - 345 - 120 + (fr < .5 && nb >= 0 ? -10 : 0), k: .8 };
  const armL = ouSeja ? { x: -110, y: -60, hand: 'open' } : { x: step ? -150 : -90, y: step ? -200 : -40, hand: 'fist' };
  const armR = ouSeja ? { x: 120, y: -330, hand: 'point', rot: -Math.PI / 2 } : { x: step ? 90 : 150, y: step ? -40 : -200, hand: 'fist' };
  sharingan({ ...gp, t: tc, tailTo: [520 + (step ? 14 : -14), 720 - 336], tailBend: .1, hat: 'turbante', mood: 'happy', lean: ouSeja ? 0 : .08, eyes: { type: 'open', lx: ouSeja ? 0 : .6 }, mouth: { type: ouSeja ? 'o' : 'grin' }, brows: ouSeja ? 'up' : null, armL, armR, sy: breath(tc, .04) });
  stageFront(cam);
  scr();
  if (t >= 24.30 && t < 26.14) { const s = pop1(t, 24.3); plate(sg, 540, 250, 520 * s, 110 * s); if (s > .5) limeLine(sg, 'WORKFLOW', 540, 254, 70, { face: P.white, ow: 0 }); }
  if (t >= 26.14) { const s = pop1(t, 26.14); plate(sg, 540, 270, 760 * s, 180 * s); if (s > .5) { limeLine(sg, 'APRENDIZADO', 540, 236, 64, { face: P.white, ow: 0 }); limeLine(sg, 'CONSTANTE', 540, 310, 64, { face: P.white, ow: 0 }); } }
}

// 8 — Erro: entrega ruim, a banda para, PLAFT da placa ERRO, lápis gigante corrige
function erro(t) {
  const tc = q2(t);
  const hit = 31.62;
  const cam = t < hit ? { x: 440, y: lerp(450, 420, ss(seg(t, 27.98, 31))), z: lerp(1.4, 1.5, ss(seg(t, 27.98, 31))) } : { x: lerp(440, 470, eo(seg(t, hit, hit + .12))), y: lerp(420, 360, eo(seg(t, hit, hit + .12))), z: lerp(1.5, 1.8, eo(seg(t, hit, hit + .12))) };
  room(cam); begin(t, cam);
  const tip = lamp({ x: 200, y: DESK, k: .9, t: tc, sy: tc < 31.0 || tc > 32 ? breath(tc, .04, 1) : 1 });
  const squash = tc < hit ? 1 : 1 - .4 * Math.exp(-(tc - hit) * 6) * Math.cos((tc - hit) * 18);
  const gp = { x: 470, y: 520 + (tc < 31 ? bob(tc, 5) : 0), k: .9 };
  // filme embolado no chão (desde "resultado")
  const tu = seg(tc, 30.52, 31.1);
  if (tu > 0) PR.tangle(600, 640, 110, tc, tu);
  const reelUp = tc >= 29.88 && tc < 30.52, reelDown = tc >= 30.52;
  const reelPos = reelUp ? [gp.x, gp.y - 470 * gp.k] : [gp.x + 10, gp.y - 50 * gp.k];
  let armL, armR;
  if (tc < 28.6) { armL = { x: -40, y: -100, hand: 'grab', front: true }; armR = { x: 40, y: -100, hand: 'grab', front: true }; }
  else if (tc < 29.88) { armL = { x: -110, y: -60, hand: 'open' }; armR = poseAt(tc, [[28.6, { x: 170, y: -190, hand: 'open' }], [29.1, { x: 90, y: -200, hand: 'grab', front: true, item: (x, y) => PR.plane(x + 10, y - 20, -.3, .7) }]], .12); }
  else if (reelUp) { armL = { x: -90, y: -470, hand: 'grab', front: true }; armR = { x: 90, y: -470, hand: 'grab', front: true }; }
  else if (tc < hit) { armL = { x: -70, y: -50, hand: 'grab', front: true }; armR = { x: 90, y: -50, hand: 'grab', front: true }; }
  else { armL = { x: -150, y: -30, hand: 'open' }; armR = { x: 150, y: -30, hand: 'open' }; }
  const worried = tc >= 31.0 && tc < hit, looking = tc >= 31.15 && tc < hit, dazed = tc >= hit;
  if (tc >= 32.86 && dazed) { armR = { x: 140, y: -90, hand: 'open' }; }
  // avião de papel chegando
  const pu = seg(tc, 28.6, 29.1);
  if (pu > 0 && pu < 1) PR.plane(lerp(1000, gp.x + 90 * gp.k, eo(pu)), lerp(260, gp.y - 200 * gp.k, eo(pu)) - Math.sin(pu * Math.PI) * 80, lerp(-.2, .4, pu), .9);
  const g = { ...gp, t: tc, sy: squash * (tc < 31 ? breath(tc, .025) : 1), sx: 1 / Math.sqrt(squash), tailTo: tip, tailBend: .3, hat: tc < hit ? 'turbante' : 'none', mood: dazed ? 'sad' : worried ? 'alarm' : 'happy',
    eyes: { type: dazed ? (tc < hit + .35 ? 'squeeze' : 'open') : looking ? 'wide' : tc >= 29.1 && tc < 29.8 ? 'open' : 'open', ly: looking ? -1 : tc >= 29.1 && tc < 29.8 ? .9 : 0, lx: dazed && tc > hit + .35 ? Math.sin(tc * 6) * .8 : 0, lid: dazed && tc > hit + .35 ? .4 : 0 },
    mouth: { type: dazed ? 'wavy' : looking ? 'o' : worried || tc > 30.9 ? 'wavy' : reelUp ? 'beam' : 'smile' }, brows: dazed ? 'sad' : worried ? 'up' : null, armL, armR, stars: dazed && tc > hit + .1, sweat: worried ? [[70, -330, 9]] : null };
  if (reelUp || (reelDown && tc < hit)) { sharingan({ ...g, layer: 'body' }); PR.reel(reelPos[0], reelPos[1], reelUp ? 80 : 64, reelUp ? tc * 6 : 0, { fill: P.light }); sharingan({ ...g, layer: 'arms' }); }
  else sharingan(g);
  // placa ERRO
  const headTop = [gp.x, gp.y - 290 * gp.k * squash];
  if (tc >= 31.0) {
    const fu = ei(seg(tc, 31.0, hit));
    const sy0 = lerp(-700, headTop[1] - 50, fu);
    const rot = tc < hit ? Math.sin(tc * 10) * .15 : -.18 + .1 * Math.exp(-(tc - hit) * 5) * Math.cos((tc - hit) * 20);
    const er = seg(tc, 33.2, 33.72), wr = seg(tc, 33.88, 34.3);
    PR.sign({ x: headTop[0] + 10, y: tc < hit ? sy0 : headTop[1] - 50, k: .9, rot, text: 'ERRO', erase: er > 0 ? er : 0, text2: 'CERTO', write: wr });
    // lápis gigante
    if (tc >= 32.86) {
      const S0 = [headTop[0] + 10, headTop[1] - 50], th = -.95, kp = .9;
      const enter = eo(seg(tc, 32.86, 33.2));
      if (tc < 33.72) {
        const ex = lerp(-100, 100, er) + Math.sin(tc * 40) * 30 * (er > 0 && er < 1 ? 1 : 0);
        const E = [S0[0] + ex, S0[1]], off = (1 - enter) * 700;
        const tipP = [E[0] + (522 * kp + off) * Math.cos(th), E[1] + (522 * kp + off) * Math.sin(th)];
        PR.pencil(tipP[0], tipP[1], th + Math.PI, kp);
      } else {
        const sp = seg(tc, 33.72, 33.88), wx = lerp(-110, 110, wr), Wp = [S0[0] + wx, S0[1] + 20];
        const a = lerp(th + Math.PI, th + TAU, eio(sp)), mid = [Wp[0] + 261 * kp * Math.cos(th), Wp[1] + 261 * kp * Math.sin(th)];
        PR.pencil(mid[0] - 261 * kp * Math.cos(a), mid[1] - 261 * kp * Math.sin(a), a, kp);
      }
    }
  }
}

// 9 — Aprende: lâmpada da ideia, caderninho, e a segunda placa ele pega no dedo
function aprende(t) {
  const tc = q2(t);
  const cam = { x: 450, y: lerp(430, 380, ss(seg(t, 34.34, 38.06))), z: lerp(1.42, 1.5, ss(seg(t, 34.34, 38.06))) };
  room(cam); begin(t, cam);
  const tip = lamp({ x: 200, y: DESK, k: .9, t: tc, sy: breath(tc, .04, 1) });
  const gp = { x: 490, y: 560 + bob(tc, 5), k: .92 };
  const writing = tc >= 35.88 && tc < 36.6;
  const fingerUp = tc >= 37.18;
  const armR = fingerUp ? poseAt(tc, [[37.18, { x: 60, y: -150, hand: 'point', rot: -Math.PI / 2 }], [37.2, { x: 64, y: -440, hand: 'point', rot: -Math.PI / 2, front: true }]], .16)
    : writing ? { x: -20 + Math.sin(tc * 30) * 14, y: -50, hand: 'fist', front: true, item: (x, y) => PR.pencil(x - 10, y + 20, -1.0, .18) }
    : poseAt(tc, [[34.34, { x: 120, y: -220, hand: 'thumb', rot: -1.2 }], [34.9, { x: 120, y: -60, hand: 'open' }]]);
  const armL = writing ? { x: -90, y: -20, hand: 'open', front: true, itemBack: true, item: (x, y) => { push(); translate(x + 40, y - 20); rotate(.2); shape(rect(-46, -60, 92, 120), { fill: P.white, lw: S_LW(.6) }); for (let i = 0; i < 4; i++) stroke([[-32, -36 + i * 22], [lerp(-30, 32, seg(tc, 35.88 + i * .15, 36.03 + i * .15)), -36 + i * 22]], S_LW(.4)); pop(); } }
    : { x: -120, y: -60, hand: 'open' };
  const bulbOn = tc >= 35.22 && tc < 36.6;
  const wink = tc >= 37.5;
  sharingan({ ...gp, t: tc, tailTo: tip, tailBend: .3, hat: 'none', bandage: true, mood: 'happy', eyes: { type: wink ? 'happy' : 'open', ly: writing ? .8 : bulbOn && tc < 35.7 ? -1 : 0 }, mouth: { type: wink ? 'beam' : bulbOn ? 'grin' : writing ? 'smile' : 'smile' }, brows: bulbOn && tc < 35.7 ? 'up' : null, armL, armR, sy: breath(tc, .025) });
  if (bulbOn) { const s = pop1(tc, 35.22) * (1 - seg(tc, 36.4, 36.6)); PR.bulb({ x: gp.x + 10, y: gp.y - 420 * gp.k, k: s * .9, on: seg(tc, 35.3, 35.45), t: tc }); }
  if (tc >= 34.34 && tc < 34.7) { const u = seg(tc, 34.34, 34.6); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; const c = [gp.x + 120 * gp.k + 30, gp.y - 250 * gp.k]; stroke([[c[0] + Math.cos(a) * 30 * u, c[1] + Math.sin(a) * 30 * u], [c[0] + Math.cos(a) * 70 * u, c[1] + Math.sin(a) * 70 * u]], S_LW(.6)); } }
  // segunda placa
  if (tc >= 36.6) {
    const fing = [gp.x + 64 * gp.k, gp.y - (440 + 70) * gp.k];
    const fu = ei(seg(tc, 36.6, 37.48));
    const y = lerp(-700, fing[1] - 60, fu);
    const spin = tc >= 37.48 ? (tc - 37.48) * 9 : 0;
    push(); translate(fing[0], y); scale(Math.cos(spin) * .85 + (Math.cos(spin) >= 0 ? .0 : 0), .85); PR.sign({ x: 0, y: 0, text: 'ERRO', rot: tc < 37.48 ? Math.sin(tc * 9) * .2 : 0 }); pop();
    if (tc >= 37.48 && tc < 37.7) PR.poof(fing[0], fing[1] - 10, 50, seg(tc, 37.48, 37.7), 77);
  }
}

// 10 — Inteligente: cabeça cresce a cada "mais", óculos e capelo
function inteligente(t) {
  const tc = q2(t);
  const cam = { x: 540, y: lerp(560, 620, ss(seg(t, 38.06, 41.5))), z: lerp(1.35, 1.0, ss(seg(t, 38.06, 41.5))) };
  stageBack(cam, t, { sy: 600 }); begin(t, cam);
  const hop = (ph) => -Math.max(0, Math.sin(TAU * tc / (2 * BEAT) + ph)) * 30;
  PR.books({ x: 210, y: FLOOR + hop(0), k: 1.0, sy: breath(tc, .05) });
  PR.books({ x: 880, y: FLOOR + hop(Math.PI), k: .9, sy: breath(tc, .05, Math.PI) });
  const hk = 1 + .17 * spring(tc - 40.8, 9, .3) * (tc >= 40.8 ? 1 : 0) + .17 * spring(tc - 42.02, 9, .3) * (tc >= 42.02 ? 1 : 0);
  const cap = tc >= 42.14;
  const gp = { x: 540, y: 820 + bob(tc, 6), k: 1.0 };
  const armR = poseAt(tc, [[38.06, { x: 130, y: -80, hand: 'open' }], [38.2, { x: 50, y: -250, hand: 'grab' }], [38.6, { x: 140, y: -120, hand: 'open' }], [39.22, { x: 40, y: -110, hand: 'thumb', rot: Math.PI, front: true }], [40.0, { x: 150, y: -110, hand: 'open' }], [42.14, { x: 190, y: -300, hand: 'wave' }]]);
  const armL = poseAt(tc, [[38.06, { x: -130, y: -80, hand: 'open' }], [38.2, { x: -50, y: -250, hand: 'grab' }], [38.6, { x: -140, y: -120, hand: 'open' }], [42.14, { x: -190, y: -300, hand: 'wave' }]]);
  sharingan({ ...gp, t: tc, headK: hk, glasses: tc >= 38.5, hat: cap ? 'capelo' : 'turbante', mood: 'happy', eyes: { type: tc > 42.3 ? 'happy' : 'open', ly: tc > 40.8 && tc < 41.2 ? -1 : 0 }, mouth: { type: cap ? 'beam' : tc > 40.8 ? 'grin' : 'smile' }, brows: (tc > 40.8 && tc < 41.2) || (tc > 42.02 && tc < 42.14) ? 'up' : null, armL, armR, sy: breath(tc, .03) });
  if (tc >= 38.4 && tc < 38.8) PR.poof(gp.x, gp.y - 220, 70, seg(tc, 38.4, 38.8), 5);
  for (const t0 of [40.8, 42.02, 42.14]) if (tc >= t0 && tc < t0 + .35) PR.poof(gp.x, gp.y - 320 * hk, 90, seg(tc, t0, t0 + .35), t0);
  stageFront(cam);
  scr();
  if (t >= 42.14) { const s = pop1(t, 42.14, .3); fatTitle(sg, 'INTELIGENTE!', 540, 290, 100 * s, { bounce: i => -Math.max(0, Math.sin(TAU * t / BEAT / 2 - i * .4)) * 12 }); }
  else if (t >= 40.5) { const s = pop1(t, 40.5); plate(sg, 540, 280, 640 * s, 110 * s); if (s > .5) limeLine(sg, 'QUANTO MAIS USA...', 540, 284, 54, { face: P.white, ow: 0 }); }
}

// 11 — Oficina: empurra a moviola, quatro braços, thumbnail/título/descrição, tudo automático
const CARD_T = [[47.38, 'thumb', 'armL'], [48.04, 'titulo', 'armR'], [48.76, 'desc', 'armL2']];
function oficina(t) {
  const tc = q2(t);
  const cam = { x: 520, y: lerp(470, 440, ss(seg(t, 43.3, 51.24))), z: lerp(1.08, 1.12, ss(seg(t, 43.3, 51.24))) };
  room(cam); begin(t, cam);
  const tip = lamp({ x: 300, y: DESK, k: 1.1, t: tc, sy: breath(tc, .05, 1), shake: tc >= 47.2 && tc < 49.0 ? 2 : 0 });
  const mvx = lerp(980, 1700, ei(seg(tc, 43.9, 44.4)));
  if (mvx < 1500) PR.moviola({ x: mvx, y: FLOOR, k: .9, sy: breath(tc, .03), spin: tc * 2 });
  const relax = tc >= 50.0;
  const gp = { x: 580, y: 470 + bob(tc, 6), k: .88 };
  const four = tc >= 46.44 && tc < 49.95;
  const held = {}; for (const [t0, type, arm] of CARD_T) if (tc >= t0 + .3 && tc < 49.72) held[arm] = type;
  const itemFor = arm => held[arm] ? (x, y) => PR.genCard(held[arm], x, y - 60, .75) : null;
  let armL, armR, armL2, armR2;
  if (relax) { armL = { x: -60, y: -300, hand: 'fist', bend: 40 }; armR = { x: 60, y: -300, hand: 'fist', bend: -40 }; }
  else if (tc >= 49.72) { armL = { x: -150, y: -330, hand: 'open' }; armR = { x: 150, y: -330, hand: 'open' }; }
  else if (four) { armL = { x: -200, y: -300, hand: 'grab', item: itemFor('armL') }; armR = { x: 200, y: -300, hand: 'grab', item: itemFor('armR') }; armL2 = { x: -230, y: -40, hand: 'grab', item: itemFor('armL2') }; armR2 = { x: 230, y: -40, hand: tc > 48.76 ? 'thumb' : 'open' }; }
  else armR = poseAt(tc, [[43.3, { x: 130, y: -80, hand: 'open' }], [43.7, { ...toL(gp, [980 - 150 * .9, FLOOR - 380 * .9]), hand: 'open', rot: 0 }], [44.4, { x: 140, y: -120, hand: 'open' }], [45.56, { x: 110, y: -330, hand: 'point', rot: -Math.PI / 2 }]]), armL = poseAt(tc, [[43.3, { x: -130, y: -80, hand: 'open' }], [44.9, { x: -40, y: -90, hand: 'grab', front: true }], [45.4, { x: -130, y: -80, hand: 'open' }]]);
  if (tc >= 43.7 && tc < 44.4) Object.assign(armR, toL(gp, [mvx - 150 * .9, FLOOR - 380 * .9]));
  sharingan({ ...gp, t: tc, tailTo: tip, tailBend: .25, hat: 'turbante', mood: 'happy', lean: relax ? -.12 : 0, eyes: { type: relax ? 'happy' : 'open', lx: tc > 43.6 && tc < 44.4 ? .9 : 0 }, mouth: { type: relax ? 'smile' : four ? 'grin' : 'smile' }, armL, armR, armL2, armR2, sy: breath(tc, .03) });
  if (tc >= 46.44 && tc < 46.8) { PR.poof(gp.x - 200 * gp.k, gp.y - 40 * gp.k, 60, seg(tc, 46.44, 46.8), 1); PR.poof(gp.x + 200 * gp.k, gp.y - 40 * gp.k, 60, seg(tc, 46.44, 46.8), 2); }
  if (tc >= 49.95 && tc < 50.3) { PR.poof(gp.x - 200 * gp.k, gp.y - 40 * gp.k, 60, seg(tc, 49.95, 50.3), 3); PR.poof(gp.x + 200 * gp.k, gp.y - 40 * gp.k, 60, seg(tc, 49.95, 50.3), 4); }
  // cartões voando do bico até as mãos
  const handW = { armL: [gp.x - 200 * gp.k, gp.y - 300 * gp.k - 60], armR: [gp.x + 200 * gp.k, gp.y - 300 * gp.k - 60], armL2: [gp.x - 230 * gp.k, gp.y - 40 * gp.k - 60] };
  for (const [t0, type, arm] of CARD_T) { const u = seg(tc, t0, t0 + .3); if (u > 0 && u < 1) PR.genCard(type, lerp(tip[0], handW[arm][0], u), lerp(tip[1], handW[arm][1], u) - Math.sin(u * Math.PI) * 200, lerp(.3, .75, u), u * TAU); PR.poof(tip[0], tip[1] - 10, 50, seg(tc, t0 - .02, t0 + .25), t0); }
  // jogados pra cima em "tudo"
  if (tc >= 49.72) for (const [, type, arm] of CARD_T) { const u = seg(tc, 49.72, 50.6); if (u < 1) { const h = handW[arm]; PR.genCard(type, h[0] + u * 700, h[1] - Math.sin(u * Math.PI * .8) * 400 + u * 300, .75, u * 8); } }
  // modo automático: a lamparina continua cuspindo cartões no tempo
  if (tc >= 50.0) for (let i = 0; i < 6; i++) { const t0 = 50.0 + i * BEAT * .5; const u = seg(tc, t0, t0 + .9); if (u > 0 && u < 1) PR.genCard(['thumb', 'titulo', 'desc'][i % 3], tip[0] + u * 900, tip[1] - Math.sin(u * Math.PI * .9) * (420 + 60 * (i % 2)), .6, u * 5); }
  scr();
  if (t >= 50.1) { const s = pop1(t, 50.1); plate(sg, 540, 280, 760 * s, 120 * s); if (s > .5) limeLine(sg, '100% AUTOMÁTICO', 540, 284, 64, { face: P.white, ow: 0 }); }
  else if (t >= 46.44) { const s = pop1(t, 46.44); plate(sg, 540, 280, 600 * s, 110 * s); if (s > .5) limeLine(sg, 'GERA DO ZERO', 540, 284, 62, { face: P.white, ow: 0 }); }
}

// 12 — CTA: telefone toca, persiana com "CHAME NA DM — @seucanal"
function cta(t) {
  const tc = q2(t);
  const cam = { x: 540, y: 740, z: lerp(1.0, 1.05, ss(seg(t, 51.24, 54.24))) };
  stageBack(cam, t, { sy: 500 }); begin(t, cam);
  const ringing = tc < 51.94;
  const ph = { x: 300, y: FLOOR - (ringing ? Math.abs(Math.sin(tc * 25)) * 16 : 0), k: 1.15, sy: breath(tc, .04), ring: ringing ? 1 : 0, off: !ringing, t: tc };
  PR.phone(ph);
  if (ringing) for (let i = 0; i < 3; i++) { const a = -2.2 + i * .5; stroke(T.arc(ph.x, ph.y - 470, 70 + i * 22, 70 + i * 22, a - .25, a + .25, 6), S_LW(.7)); }
  const gp = { x: 690, y: 780 + bob(tc, 6), k: .95 };
  const ear = { x: -70, y: -230, hand: 'grab', front: true, item: (x, y) => { push(); translate(x - 8, y - 4); rotate(-.3); shape(rr(-16, -56, 32, 112, 13), { fill: P.ink, lw: S_LW(.8) }); shape(ell(0, -56, 26, 12, 14), { fill: P.dark, lw: S_LW(.5) }); pop(); } };
  const armL = ringing ? poseAt(tc, [[51.24, { x: -120, y: -60, hand: 'open' }], [51.7, { ...toL(gp, [370, FLOOR - 300 * 1.15]), hand: 'open' }]]) : ear;
  const armR = poseAt(tc, [[51.24, { x: 130, y: -70, hand: 'open' }], [52.56, { x: 150, y: -190, hand: 'point', rot: .25, front: true }], [53.9, { x: 140, y: -230, hand: 'thumb', rot: -1.2 }]]);
  if (!ringing) stroke(spline([[ph.x + 70 * 1.15, ph.y - 280 * 1.15], [ph.x + 140, ph.y - 120], [gp.x - 90, gp.y - 60], [gp.x - 70 * gp.k, gp.y - 230 * gp.k]], false, 8), S_LW(.6));
  sharingan({ ...gp, t: tc, hat: 'turbante', mood: 'happy', eyes: { type: tc > 53.3 && tc < 53.6 ? 'happy' : 'open', lx: ringing ? -.8 : 0 }, mouth: { type: ringing ? 'o' : 'grin' }, brows: ringing ? 'up' : null, armL, armR, sy: breath(tc, .03) });
  stageFront(cam);
  // persiana desce
  scr();
  const d = seg(t, 52.3, 52.75), h = 430 * (d < 1 ? eo(d) : 1 + .04 * Math.exp(-(t - 52.75) * 8) * Math.cos((t - 52.75) * 30));
  if (h > 4) {
    sg.save(); sg.beginPath(); sg.rect(0, 140, 1080, h); sg.clip();
    const y0 = 140 + h - 430;
    plate(sg, 540, y0 + 215, 900, 420, { r: 20 });
    fatTitle(sg, 'Chame na DM', 540, y0 + 140, 104);
    limeLine(sg, '@seucanal', 540, y0 + 270, 66, { face: P.white, ow: 0 });
    limeLine(sg, 'NO INSTAGRAM', 540, y0 + 346, 36, { face: P.light, ow: 0 });
    sg.restore();
    sg.strokeStyle = P.paper; sg.lineWidth = 3; sg.beginPath(); sg.moveTo(540, 140 + h); sg.lineTo(540, 140 + h + 40); sg.stroke();
    sg.beginPath(); sg.arc(540, 140 + h + 52, 12, 0, TAU); sg.stroke();
  }
}

// 13 — Final: dúvida → o mundo inteiro dança → SIM! → ele fecha a íris
const HAT_CYCLE = ['cartola', 'boina', 'caubói', 'coroa', 'capelo', 'turbante'];
function final(t) {
  const tc = q2(t);
  const cam = camKeys(t, [[54.24, { x: 540, y: 520, z: 1.85 }], [56.5, { x: 540, y: 690, z: .93 }, .75]]);
  const dance = tc >= 57.02, freeze = tc >= 57.62;
  const A = dance && !freeze ? 3 : 1;
  const fb = freeze ? 57.62 : tc;
  stageBack(cam, t, { sy: 600, squash: dance && !freeze ? .025 * Math.cos(TAU * fb / BEAT) : 0 }); begin(t, cam);
  const hopA = ph => dance && !freeze ? -Math.max(0, Math.sin(TAU * fb / (2 * BEAT) + ph)) * 40 : 0;
  PR.moviola({ x: 120, y: FLOOR + hopA(0), k: .55, sy: breath(fb, .05 * A), spin: fb * 3 });
  PR.books({ x: 330, y: FLOOR + hopA(1), k: .8, sy: breath(fb, .05 * A, Math.PI) });
  PR.phone({ x: 770, y: FLOOR + hopA(2), k: .75, sy: breath(fb, .05 * A), t: fb });
  PR.cabinet({ x: 980, y: FLOOR + hopA(3), k: .5, sy: breath(fb, .05 * A, Math.PI), label: 'MOLDES' });
  const tip = lamp({ x: 470, y: 1090, k: 1.15, t: fb, sy: breath(fb, .05 * A, 1) });
  let hatNow = 'turbante';
  if (dance && !freeze) hatNow = HAT_CYCLE[Math.floor((tc - 57.02) / .125) % HAT_CYCLE.length];
  const doubt = tc < 56.5;
  const sway = dance && !freeze ? Math.sin(TAU * fb / (2 * BEAT)) * .14 : 0;
  const gp = { x: 560, y: 720 + bob(fb, 6), k: 1.0 };
  const up = Math.floor(fb / BEAT) % 2;
  const armL = doubt ? { x: -110, y: -60, hand: 'open' } : freeze ? { x: -200, y: -300, hand: 'open' } : dance ? { x: up ? -190 : -120, y: up ? -300 : -60, hand: 'wave' } : { x: -150, y: -120, hand: 'open' };
  const armR = doubt ? { x: 30, y: -170, hand: 'fist', front: true, rot: -1.6 } : freeze ? { x: 200, y: -300, hand: 'open' } : dance ? { x: up ? 120 : 190, y: up ? -60 : -300, hand: 'wave' } : { x: 150, y: -120, hand: 'open' };
  sharingan({ ...gp, t: fb, lean: sway, tailTo: tip, tailBend: -.2, hat: hatNow, mood: doubt ? 'alarm' : 'happy', eyes: { type: freeze ? 'happy' : 'open', lx: doubt ? .7 : 0, ly: doubt ? -.4 : 0 }, brows: doubt ? 'up' : null, mouth: { type: doubt ? 'flat' : freeze ? 'beam' : 'grin' }, armL, armR, sy: breath(fb, .03 * A), sx: 1 / Math.sqrt(breath(fb, .03 * A)) });
  if (tc >= 57.62 && tc < 57.9) PR.poof(gp.x, gp.y - 300, 120, seg(tc, 57.62, 57.9), 9);
  stageFront(cam);
  scr();
  // "?" de dúvida
  if (t >= 55.08 && t < 56.6) { const s = pop1(t, 55.08) * (1 - seg(t, 56.4, 56.6)); const h = W2S(cam, gp.x + 150, gp.y - 420); fatTitle(sg, '?', h[0], h[1], 170 * s, { rot: .15 }); }
  if (t >= 57.62 && t < 59.3) { const s = pop1(t, 57.62, .3); fatTitle(sg, 'SIM!', 540, 330, 230 * s, { bounce: i => -Math.max(0, Math.sin(TAU * t / BEAT / 2 - i * .5)) * 14 }); }
  // íris fecha; a luva puxa
  if (t >= 58.36) {
    const h = W2S(cam, gp.x, gp.y - 220);
    const r = t < 58.95 ? lerp(1500, 240, eo(seg(t, 58.36, 58.95))) : lerp(240, 0, ei(seg(t, 59.05, 59.35)));
    iris(h[0], h[1], r);
    if (t >= 58.85 && t < 59.35 && r > 4) { T.BASE.splice(0, 6, 1, 0, 0, 1, 0, 0); T.reset(); const a = -.6; glove(h[0] + Math.cos(a) * r, h[1] + Math.sin(a) * r, a + Math.PI, 'grab', 1.6); }
    if (t >= 59.35) {
      scr(); sg.fillStyle = '#000'; sg.fillRect(0, 0, 1080, 1920);
      const s = pop1(t, 59.38, .25);
      fatTitle(sg, 'FIM', 540, 860, 220 * s, { bounce: i => -Math.max(0, Math.sin(TAU * t / BEAT / 2 - i * .5)) * 10 });
      if (s > .5) limeLine(sg, '@seucanal', 540, 1060, 56, { face: P.paper, ow: 0 });
    }
  }
}

const FN = { abertura, poof, moviola, cem, moldes, escada, roda, erro, aprende, inteligente, oficina, cta, final };
export function renderScene(t, o = {}) {
  sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalAlpha = 1; sg.fillStyle = '#000'; sg.fillRect(0, 0, 1080, 1920);
  const sh = shotAt(t);
  FN[sh[1]](t);
  T.BASE.splice(0, 6, 1, 0, 0, 1, 0, 0); T.reset();
  if (!o.nosub && t < 59.5) { const c = SUBS.find(s => t >= s.t0 && t < s.t1); if (c) subCard(sg, c, t, 1530); }
  const f = Math.round(t * 24), jump = SHOTS.some(s => s[0] > 0 && Math.round(s[0] * 24) === f) ? 4 : 0;
  return { jump, slip: sh[1] === 'cem' ? slipAt(t) : 0 };
}

// ——— eventos de som (exportados para events.json → audio.py) ———
const E = [];
const ev = (t, type, extra = {}) => E.push({ t: +t.toFixed(3), type, ...extra });
// abertura
ev(.14, 'lid'); [.5, .75, 1.0].forEach(x => ev(x, 'tick')); ev(.82, 'puff'); ev(1.5, 'pop'); ev(2.0, 'pop'); ev(1.62, 'blink');
// poof
ev(2.26, 'rattle'); ev(2.68, 'poof'); ev(2.7, 'slideUp'); ev(3.5, 'stretch'); ev(4.78, 'snapStrip');
// moviola
for (let x = 6.88; x < 9.5; x += .5) ev(x, 'crank'); ev(7.76, 'snip'); ev(8.26, 'snip');
HATS.swaps.forEach(([x]) => ev(x, 'hatpop')); ev(10.32, 'ding');
// cem
ev(11.3, 'grab'); ev(11.42, 'slideDown'); ev(11.62, 'boing'); ev(11.8, 'stinger'); ev(12.42, 'pop'); ev(12.82, 'tick');
// moldes
ev(13.74, 'drawer'); ev(13.74, 'boing'); ev(14.4, 'paper'); ev(15.2, 'zip');
for (let x = TYPE0; x < 18.5; x += .125) ev(x, 'key');
{ let acc = 0; for (const ln of TYPE_LINES) { acc += ln.length; const x = TYPE0 + acc / CPS; if (x < 18.5) ev(x, 'bell'); } }
// escada
ev(19.9, 'creak'); ev(20.2, 'slideUp'); ev(20.66, 'land'); ev(20.02, 'xylo', { n: 0 }); ev(21.54, 'xylo', { n: 1 }); ev(21.85, 'slideUp'); ev(22.25, 'land'); ev(22.3, 'stretchLong'); ev(22.7, 'clap'); ev(22.7, 'cymbal');
// roda
for (let x = 23.68; x < 27.9; x += .5) ev(x, 'gear'); ev(24.3, 'pop'); ev(26.14, 'pop'); ev(27.42, 'tick');
// erro
ev(28.6, 'whoosh'); ev(29.1, 'catch'); ev(29.88, 'fanfareSmall'); ev(30.52, 'unspool'); ev(31.0, 'whistleFall'); ev(31.62, 'plaft'); ev(31.75, 'stars'); ev(32.86, 'whoosh'); ev(33.2, 'erase'); ev(33.72, 'spinSwish'); ev(33.88, 'scribble');
// aprende
ev(34.34, 'snap'); ev(35.22, 'pop'); ev(35.32, 'bulb'); ev(35.88, 'scribble'); ev(36.6, 'whistleFall'); ev(37.18, 'tick'); ev(37.48, 'catchTing'); ev(37.5, 'spinLoop');
// inteligente
ev(38.45, 'pop'); ev(39.22, 'tick'); ev(40.8, 'inflate'); ev(42.02, 'inflate'); ev(42.14, 'stinger'); ev(40.5, 'pop');
for (let x = 38.0; x < 43.2; x += 1.0) ev(x, 'book');
// oficina
ev(43.86, 'shove'); ev(44.3, 'crashFar'); ev(46.44, 'poof'); ev(46.44, 'pop'); CARD_T.forEach(([x]) => { ev(x, 'cardOut'); ev(x + .3, 'catch'); }); ev(49.72, 'toss'); ev(49.95, 'pop'); ev(50.1, 'pop');
for (let i = 0; i < 6; i++) ev(50.0 + i * .25, 'cardOut');
// cta
for (let x = 51.24; x < 51.94; x += .14) ev(x, 'ring'); ev(51.94, 'pickup'); ev(52.3, 'shade'); ev(52.75, 'thud'); ev(53.3, 'tick');
// final
ev(55.08, 'pop'); ev(56.5, 'whoosh'); for (let x = 57.02; x < 57.62; x += .125) ev(x, 'hatpop'); ev(57.62, 'cymbal'); ev(57.62, 'poof'); ev(58.36, 'irisClose'); ev(59.3, 'irisSnap'); ev(59.38, 'stinger');
export const EV = E.sort((a, b) => a.t - b.t);
export const TEXTS = () => [];
