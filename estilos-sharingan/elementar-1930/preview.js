// preview.js — PRÉVIA de estilo (7 s): o pracinha (o mesmo rapaz do vídeo da EPCAR: cachinhos, óculos redondos, sorrisão)
// no inverno de Monte Castelo. Mesmo desenho nos 3 acabamentos (?style=pb|tech|cartaz).
import * as T from './toon.js';
import { P } from './parts.js';
import { kid, snakePatch } from './kid.js';
import { drawBG, camBase, sunburst, FLOOR } from './bg.js';
import { paintMonte } from './bgfeb.js';
import { fatTitle, limeLine, plate, subCard } from './ui.js';
import { C, STYLE } from './style.js';
import { clamp, lerp, seg, ss, eo, ei, eio, back, hash, TAU } from '/core/lib.js';
const { push, pop, translate, scale, rotate, shape, stroke, ell, rr, rect, spline, text } = T;

export const DUR = 7;
const q2 = t => Math.floor(t * 12 + 1e-6) / 12;
const pop1 = (t, t0, d = .28, s = 2.2) => t < t0 ? 0 : back(seg(t, t0, t0 + d), s);
const W2S = (cam, x, y) => [540 + (x - cam.x) * cam.z, 960 + (y - cam.y) * cam.z];
const LW = k => T.S.lw * k;
let sg = null, MONTE = null;
export function init(g) { sg = g; MONTE = paintMonte(); T.init(sg.canvas); }
function begin(t, cam, amp = 1.2) { T.BASE.splice(0, 6, ...camBase(cam)); T.frame(t, { amp }); }
const scr = () => sg.setTransform(1, 0, 0, 1, 0, 0);

// fuzil (coordenadas da mão)
export function rifle(x, y, ang, k = 1) {
  push(); translate(x, y); rotate(ang); scale(k);
  shape(rr(-150, -9, 210, 18, 6), { fill: C.wood, lw: LW(.7), shade: () => {} });
  shape([[-150, -9], [-210, -14], [-226, 24], [-150, 12]], { fill: C.woodD, lw: LW(.7) });
  shape(rr(40, -6, 170, 10, 3), { fill: '#3C3E40', lw: LW(.6) });
  shape(rr(-60, -16, 60, 10, 3), { fill: '#3C3E40', lw: LW(.5) });
  stroke([[-120, 10], [-40, 28], [30, 10]], LW(.4), { line: C.khaki });
  pop();
}
// neve caindo (em tela, 2 camadas)
function snow(t, n = 90, big = false) {
  scr();
  for (let i = 0; i < n; i++) {
    const sp = (big ? 260 : 140) + hash(i * 3.1) * 120, x = (hash(i * 7.7) * 1180 + Math.sin(t * 1.3 + i) * 30 + t * 40) % 1180 - 50;
    const y = (hash(i * 1.9) * 2000 + t * sp) % 2000 - 40, r = (big ? 6 : 3) + hash(i * 5.3) * (big ? 5 : 3);
    sg.fillStyle = 'rgba(252,251,247,.92)'; sg.beginPath(); sg.arc(x, y, r, 0, TAU); sg.fill();
  }
}
// bafo de frio
function breathPuff(x, y, t, t0) {
  const u = seg(t, t0, t0 + .9); if (u <= 0 || u >= 1) return;
  for (let i = 0; i < 3; i++) shape(ell(x + u * 60 + i * 18, y - u * 30 - i * 6, (14 + i * 6) * (.5 + u), (11 + i * 4) * (.5 + u), 12), { fill: `rgba(250,250,248,${(1 - u) * .85})`, lw: LW(.3 * (1 - u)) });
}

export function renderScene(t, o = {}) {
  sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalAlpha = 1; sg.filter = 'none'; sg.fillStyle = '#000'; sg.fillRect(0, 0, 1080, 1920);
  const tc = q2(t);
  const z = lerp(.95, 1.05, ss(seg(t, 0, 7))), cam = { x: 600, y: FLOOR + 380 - 470 / z, z };
  drawBG(sg, MONTE, cam);
  snow(t, 60, false);
  if (t >= 2.9) { sg.save(); scr(); sg.globalAlpha = .35 * ss(seg(t, 2.9, 3.4)); sunburst(sg, cam, 760, -300, t * .3, { col: 'rgba(255,240,190,.5)' }); sg.restore(); }
  begin(t, cam);
  const shiver = tc < 2.9 ? Math.sin(tc * 60) * 6 : 0, joy = tc >= 2.9, sal = tc >= 4.4;
  const hx = 600 + shiver, fy = FLOOR + 380;
  kid({
    x: hx, y: fy, k: 1.25, t: tc, outfit: 'feb', hat: 'm1', glasses: true, skin: C.skin, sy: joy ? 1 + .02 * Math.cos(tc * 12) : .97,
    eyes: { type: joy ? (sal ? 'open' : 'wide') : 'open', lx: joy ? 0 : -.3, ly: joy ? 0 : -.4 },
    mouth: joy ? { type: 'beam' } : { type: 'frown', w: 44 }, brows: joy ? null : 'sad', blush: true,
    armL: joy ? { x: -150, y: -250, hand: 'grab', rot: -1.2, item: (x, y, a) => rifle(x + 10, y - 40, -1.45, .9), itemBack: true } : { x: -60, y: -250, hand: 'grab', front: true, item: (x, y) => rifle(x + 30, y + 10, -.9, .9), itemBack: true },
    armR: sal ? { x: 104, y: -510, hand: 'open', rot: -2.3, bend: -60, front: true } : joy ? { x: 140, y: -200, hand: 'fist' } : { x: 60, y: -240, hand: 'grab', front: true },
  });
  if (!joy) for (const t0 of [.1, 1.0, 1.9]) breathPuff(hx + 50, fy - 430 * 1.25 + 80, t, t0);
  T.BASE.splice(0, 6, 1, 0, 0, 1, 0, 0); T.reset(); T.frame(t);
  snow(t, 26, true);
  // emblema da cobra + título
  const s = pop1(t, 2.9, .35);
  if (s > 0) { push(); translate(540, 330); rotate(Math.sin(t * 3) * .04); scale(s * 2.3); snakePatch(0, 0, 1, 0, { smoke: t * .7 }); pop(); }
  const s2 = pop1(t, 3.3, .3);
  if (s2 > 0) fatTitle(sg, 'A COBRA', 540, 540, 92 * s2, { face: STYLE === 'pb' ? P.white : C.yellow, bounce: i => -Math.max(0, Math.sin(TAU * t - i * .45)) * 10 });
  const s3 = pop1(t, 3.6, .3);
  if (s3 > 0) fatTitle(sg, 'VAI FUMAR!', 540, 650, 100 * s3, { face: STYLE === 'pb' ? P.white : C.yellow, bounce: i => -Math.max(0, Math.sin(TAU * t - i * .45)) * 10 });
  if (!o.nosub) subCard(sg, CARD(t), t, 1560);
  return { jump: 0, slip: 0 };
}
const WDS = 'Mais fácil a cobra fumar do que o Brasil entrar na guerra.'.split(' ');
const WT = [.15, .35, .73, .89, 1.15, 1.45, 1.69, 1.83, 1.91, 2.17, 2.41, 2.59];
function CARD(t) {
  const words = WDS.map((w, i) => ({ w, s: WT[i], e: WT[i] + .25, line: i < 5 ? 0 : 1 }));
  return { lines: [WDS.slice(0, 5).join(' '), WDS.slice(5).join(' ')], words };
}
export const EV = [];
export const TEXTS = () => [];
