// props2.js — objetos deste filme (todos no traço de nanquim com boil): mesa de estudo, apostila ELEMENTAR, caneca π,
// calendário, envelope/carta do resultado, relógio, TV + sofá + controle, beliche, porta-retrato, barra de flexão,
// confete, balões de fala/pensamento, apito, rede.
import * as T from './toon.js';
import { P, ribbon, fillLocal, glove } from './parts.js';
import { IMG, img } from './bg2.js';
import { clamp, lerp, TAU, hash } from '/core/lib.js';
const { shape, stroke, ell, arc, spline, quad, push, pop, translate, rotate, scale, S, rect, rr, text } = T;
const LIME = px => `${px}px Limelight`, FELL = px => `${px}px "IM Fell English SC"`, SHRK = px => `${px}px Shrikhand`;
const LW = k => S.lw * k;

// mesa vista de frente (tampo em y, frente desce até o chão fy)
export function deskFront(x0, x1, y, fy, sy = 1) {
  push(); translate(0, fy); scale(1, sy); translate(0, -fy);
  shape(rect(x0 - 20, y - 12, x1 - x0 + 40, 30), { fill: P.dmid, lw: LW(1), shade: () => fillLocal(rect(x0 - 30, y + 6, x1 - x0 + 60, 20), P.dark) });
  shape(rect(x0, y + 18, x1 - x0, fy - y - 18), { fill: P.dark, lw: LW(1), shade: () => fillLocal(rect(x0 + (x1 - x0) * .78, y, (x1 - x0) * .3, fy - y), '#2E2D2A') });
  for (const yy of [y + 60, y + 150]) { shape(rr(x0 + 40, yy, (x1 - x0) * .42, 70, 6), { fill: P.dmid, lw: LW(.7) }); shape(ell(x0 + 40 + (x1 - x0) * .21, yy + 35, 12, 7, 10), { fill: P.light, lw: LW(.5) }); }
  pop();
}
// apostila com a marca ELEMENTAR na capa (x,y = canto inferior esquerdo), rot
export function apostila(x, y, w = 200, rot = 0, o = {}) {
  const h = w * 1.3;
  push(); translate(x, y); rotate(rot);
  shape(rr(0, -h, w, h, 6), { fill: o.dark ? P.ink : P.white, lw: LW(.8), shade: () => fillLocal(rect(0, -h, w * .1, h), P.dmid) });
  img(IMG.elementar, w * .2, -h + w * .14, w * .66, w * .66);
  text('APOSTILA', w * .53, -h * .24, { font: LIME(Math.round(w * .11)), fill: o.dark ? P.white : P.ink });
  text(o.label || 'MATEMÁTICA', w * .53, -h * .12, { font: FELL(Math.round(w * .09)), fill: o.dark ? P.light : P.dmid });
  pop();
}
// apostila deitada (pilha) — vista de lado
export function bookFlat(x, y, w, h, col, label) {
  shape(rr(x - w / 2, y - h, w, h, 5), { fill: col, lw: LW(.8) });
  stroke([[x - w / 2 + 14, y - h + 6], [x - w / 2 + 14, y - 6]], LW(.4), { line: P.paper });
  if (label) text(label, x + 10, y - h / 2 + 2, { font: LIME(Math.round(h * .5)), fill: col === P.ink || col === P.dark ? P.paper : P.ink });
}
// caneca com π e vapor
export function mug(x, y, k = 1, t = 0) {
  push(); translate(x, y); scale(k);
  shape(ribbon(spline([[38, -70], [66, -66], [66, -30], [38, -26]], false, 5), 14, 14), { fill: P.white, lw: LW(.7) });
  shape(rr(-44, -96, 88, 96, 12), { fill: P.white, lw: LW(.9), shade: () => fillLocal(rect(20, -100, 30, 100), P.pale) });
  text('π', 0, -44, { font: SHRK(54), fill: P.ink });
  for (let i = 0; i < 2; i++) { const c = []; for (let j = 0; j <= 8; j++) { const u = j / 8; c.push([-12 + i * 24 + Math.sin(u * 5 + t * 6 + i) * 8, -104 - u * 70]); } shape(ribbon(T.spline(c, false, 4), 10, 3), { fill: P.white, lw: LW(.5) }); }
  pop();
}
// luminária de mesa
export function lamp2(x, y, k = 1, on = 1) {
  push(); translate(x, y); scale(k);
  if (on) { const g = T.g; const [a, b] = T.tx(60, -250), [c, d] = T.tx(-120, 0), [e, f] = T.tx(260, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,252,240,.13)'; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(e, f); g.fill(); }
  shape(ell(0, -10, 60, 16, 20), { fill: P.ink, lw: LW(.8) });
  shape(ribbon([[0, -14], [-30, -150], [40, -240]], 12, 12, true), { fill: P.dark, lw: LW(.7) });
  push(); translate(40, -240); rotate(.5); shape([[-50, 0], [50, 0], [26, -70], [-26, -70]], { fill: P.dmid, lw: LW(.9) }); pop();
  pop();
}
// calendário de parede; torn = fração das folhas arrancadas (mostra mês)
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
export function calendar(x, y, k, mi, flyU = -1) {
  push(); translate(x, y); scale(k);
  shape(rr(-80, -10, 160, 200, 6), { fill: P.white, lw: LW(.8) });
  shape(rect(-80, -10, 160, 50), { fill: P.ink, lw: LW(.8) });
  text(MESES[mi % 12], 0, 16, { font: LIME(34), fill: P.white });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) shape(rect(-66 + c * 27, 54 + r * 30, 20, 20), { fill: (r * 5 + c) % 7 === 3 ? P.mid : P.pale, stroke: false, boil: 0 });
  T.dot(-50, -16, 6); T.dot(50, -16, 6);
  if (flyU >= 0 && flyU < 1) { // folha voando
    push(); translate(lerp(0, 260, flyU), lerp(80, -160, flyU) + flyU * flyU * 300); rotate(flyU * 7);
    shape(rr(-80, -100, 160, 200, 6), { fill: P.white, lw: LW(.8) }); shape(rect(-80, -100, 160, 50), { fill: P.ink, lw: LW(.8) }); text(MESES[(mi + 11) % 12], 0, -74, { font: LIME(34), fill: P.white });
    pop();
  }
  pop();
}
// envelope com selo (escudo EPCAR)
export function envelope(x, y, k = 1, rot = 0, open = 0) {
  push(); translate(x, y); rotate(rot); scale(k);
  shape(rr(-150, -95, 300, 190, 8), { fill: P.paper, lw: LW(.9) });
  stroke([[-150, -95], [0, 10], [150, -95]], LW(.6));
  if (open > 0) shape([[-150, -95], [0, -95 - 120 * open], [150, -95]], { fill: P.pale, lw: LW(.8) });
  else shape([[-150, -95], [0, 10], [150, -95]], { fill: P.pale, lw: LW(.8) });
  img(IMG.epcar, -26, -26, 52, 62);
  pop();
}
// carta do resultado (folha com o escudo EPCAR e "APROVADO")
export function letter(x, y, k = 1, rot = 0, stamp = 0, t = 0) {
  push(); translate(x, y); rotate(rot); scale(k);
  shape(rr(-230, -300, 460, 600, 8), { fill: P.white, lw: LW(1), shade: () => fillLocal(rect(170, -310, 80, 620), P.paper) });
  img(IMG.epcar, -50, -270, 100, 120);
  text('RESULTADO FINAL', 0, -112, { font: LIME(40), fill: P.ink });
  for (let i = 0; i < 4; i++) stroke([[-170, -56 + i * 34], [lerp(170, 60, hash(i + 3)), -56 + i * 34]], LW(.45), { line: P.mid });
  text('CANDIDATO:', -80, 104, { font: FELL(34), fill: P.ink });
  if (stamp > 0) {
    const s = 1 + (1 - clamp(stamp)) * 1.6;
    push(); translate(0, 196); rotate(-.14); scale(s);
    T.g.globalAlpha = clamp(stamp * 1.5);
    shape(rr(-190, -52, 380, 104, 12), { fill: P.white, lw: LW(1.6) });
    shape(rr(-176, -40, 352, 80, 8), { fill: P.white, lw: LW(.7) });
    text('APROVADO', 0, 6, { font: SHRK(66), fill: P.ink });
    T.g.globalAlpha = 1;
    pop();
  }
  pop();
}
// relógio de parede (hora em horas decimais)
export function clock(x, y, r, hours, o = {}) {
  push(); translate(x, y);
  shape(ell(0, 0, r * 1.08, r * 1.08, 50), { fill: P.dark, lw: LW(1) });
  shape(ell(0, 0, r, r, 50), { fill: P.white, lw: LW(.8) });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; stroke([[Math.cos(a) * r * .8, Math.sin(a) * r * .8], [Math.cos(a) * r * .92, Math.sin(a) * r * .92]], LW(i % 3 ? .5 : 1)); }
  const am = (hours % 1) * TAU - Math.PI / 2, ah = (hours / 12) * TAU - Math.PI / 2;
  shape(ribbon([[0, 0], [Math.cos(ah) * r * .5, Math.sin(ah) * r * .5]], 18, 8), { fill: P.ink, lw: LW(.5) });
  shape(ribbon([[0, 0], [Math.cos(am) * r * .78, Math.sin(am) * r * .78]], 12, 5), { fill: P.ink, lw: LW(.5) });
  T.dot(0, 0, r * .07);
  if (o.bells) for (const s of [-1, 1]) { shape(ell(s * r * .7, -r * 1.05, r * .3, r * .26, 20), { fill: P.mid, lw: LW(.8) }); }
  pop();
}
// TV antiga com tela piscando
export function tv(x, y, k, t) {
  push(); translate(x, y); scale(k);
  for (const s of [-1, 1]) stroke([[s * 20, -300], [s * 90, -400]], LW(.6));
  shape(rr(-160, -300, 320, 240, 20), { fill: P.dmid, lw: LW(1) });
  const fl = Math.floor(t * 12) % 3;
  shape(rr(-130, -276, 220, 190, 30), { fill: [P.white, P.paper, P.pale][fl], lw: LW(.8), shade: () => {
    // jogo na tela: bonequinho e quadrados
    fillLocal(rect(-130, -130, 220, 44), P.light);
    const px = -90 + ((t * 120) % 160); fillLocal(rect(px, -176, 26, 46), P.ink); fillLocal(rect(40 - ((t * 80) % 120), -150, 30, 20), P.dmid);
  } });
  for (const yy of [-250, -200]) shape(ell(118, yy, 12, 12, 12), { fill: P.light, lw: LW(.5) });
  for (const s of [-1, 1]) shape(rect(s * 100 - 10, -60, 20, 60), { fill: P.ink, lw: LW(.6) });
  pop();
}
export function sofa(x, y, k) {
  push(); translate(x, y); scale(k);
  shape(rr(-330, -330, 660, 200, 40), { fill: P.dmid, lw: LW(1), shade: () => fillLocal(rect(200, -340, 200, 220), P.dark) });
  shape(rr(-340, -170, 680, 110, 30), { fill: P.mid, lw: LW(1) });
  for (const s of [-1, 1]) shape(rr(s * 340 - 50, -240, 100, 200, 36), { fill: P.dmid, lw: LW(1) });
  for (const s of [-1, 1]) shape(rect(s * 280 - 12, -64, 24, 64), { fill: P.ink, lw: LW(.6) });
  pop();
}
export const controller = (x, y, ang) => { push(); translate(x, y); rotate(ang); shape(rr(-34, -20, 68, 40, 18), { fill: P.ink, lw: LW(.6) }); T.dot(-14, -2, 5, P.light); T.dot(16, -6, 4, P.light); T.dot(22, 4, 4, P.light); pop(); };
// beliche (x = centro, y = chão)
export function bunk(x, y, k = 1) {
  push(); translate(x, y); scale(k);
  for (const s of [-1, 1]) shape(rect(s * 300 - 14, -720, 28, 720), { fill: P.dark, lw: LW(.8) });
  for (const yy of [-220, -560]) { shape(rect(-300, yy, 600, 40), { fill: P.dmid, lw: LW(.8) }); shape(rr(-290, yy - 40, 580, 44, 14), { fill: P.white, lw: LW(.8) }); shape(rr(-270, yy - 70, 140, 40, 16), { fill: P.paper, lw: LW(.7) }); shape(rr(-110, yy - 46, 380, 30, 10), { fill: P.light, lw: LW(.6) }); }
  for (let i = 0; i < 4; i++) stroke([[300, -260 - i * 80], [256, -260 - i * 80]], LW(.6));
  pop();
}
// porta-retrato com casinha (saudade de casa)
export function photoFrame(x, y, k = 1, rot = 0) {
  push(); translate(x, y); rotate(rot); scale(k);
  shape(rr(-80, -100, 160, 200, 8), { fill: P.dark, lw: LW(.9) });
  shape(rect(-62, -82, 124, 164), { fill: P.pale, lw: LW(.6) });
  shape([[-40, 40], [-40, -10], [0, -46], [40, -10], [40, 40]], { fill: P.white, lw: LW(.6) });
  shape(rect(-12, 10, 24, 30), { fill: P.dmid, lw: LW(.4) });
  shape(ell(-36, -56, 14, 14, 12), { fill: P.white, lw: LW(.4) });
  text('♥', 36, 62, { font: SHRK(30), fill: P.ink });
  pop();
}
// barra de flexão (x centro, y chão)
export function pullBar(x, y, k = 1, barY = -760) {
  push(); translate(x, y); scale(k);
  for (const s of [-1, 1]) shape(rect(s * 260 - 14, barY - 20, 28, -barY + 20), { fill: P.dark, lw: LW(.8) });
  shape(rr(-280, barY - 12, 560, 24, 10), { fill: P.mid, lw: LW(.8) });
  pop();
}
// confete
export function confetti(t, t0, n = 40, area = [0, 1080, 100, 1500]) {
  if (t < t0) return;
  const g = T.g; g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < n; i++) {
    const u = t - t0, x = area[0] + hash(i * 3.1) * (area[1] - area[0]) + Math.sin(u * 3 + i) * 30, y = area[2] - 200 + hash(i * 7.7) * 300 + u * (260 + hash(i) * 260);
    if (y > area[3]) continue;
    g.save(); g.translate(x, y); g.rotate(u * 5 + i); g.scale(1, Math.cos(u * 8 + i));
    g.fillStyle = [P.white, P.light, P.ink, P.mid][i % 4]; g.strokeStyle = P.ink; g.lineWidth = 2; g.fillRect(-10, -6, 20, 12); g.strokeRect(-10, -6, 20, 12); g.restore();
  }
}
// balão de pensamento (nuvem) com conteúdo desenhado por fn(cx,cy) — em coordenadas do mundo
export function thought(cx, cy, w, h, from, s, fn) {
  if (s <= 0) return;
  push(); translate(cx, cy); scale(s); translate(-cx, -cy);
  const pts = []; const n = 14;
  for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push([cx + Math.cos(a) * w / 2, cy + Math.sin(a) * h / 2]); }
  // bolinhas da nuvem
  const blobs = pts.map((p, i) => ell(p[0], p[1], w * .14, h * .2, 18));
  const all = [ell(cx, cy, w / 2, h / 2, 40), ...blobs];
  import_union(all);
  if (from) for (let i = 0; i < 3; i++) { const u = (i + 1) / 4; shape(ell(lerp(from[0], cx, u * .7), lerp(from[1], cy + h / 2, u * .7), 12 + i * 8, 10 + i * 7, 14), { fill: P.white, lw: LW(.8) }); }
  if (fn) fn(cx, cy);
  pop();
}
import { union } from './parts.js';
function import_union(list) { union(list, P.white, LW(.9)); }
// balão de fala
export function speech(cx, cy, w, h, tail, s, str, size = 54) {
  if (s <= 0) return;
  push(); translate(cx, cy); scale(s); translate(-cx, -cy);
  union([rr(cx - w / 2, cy - h / 2, w, h, h * .45), [[tail[0] - 20, cy + h / 2 - 10], [tail[0] + 30, cy + h / 2 - 10], tail]], P.white, LW(.9));
  text(str, cx, cy + 4, { font: SHRK(size), fill: P.ink });
  pop();
}
// apito gigante
export function whistle(x, y, k = 1, rot = 0, blow = 0) {
  push(); translate(x, y); rotate(rot); scale(k);
  shape(rr(-120, -40, 150, 80, 14), { fill: P.light, lw: LW(1) });
  shape(ell(40, 10, 70, 60, 30), { fill: P.light, lw: LW(1), shade: () => fillLocal(rect(40, -60, 90, 130), P.mid) });
  shape(rect(-60, -40, 40, 20), { fill: P.ink, stroke: false, boil: 0 });
  shape(ell(40, 10, 20, 18, 14), { fill: P.dmid, lw: LW(.6) });
  stroke(spline([[-120, 0], [-160, 30], [-170, 90]], false, 5), LW(.6));
  if (blow > 0) for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 - .5 + i * .33; stroke([[Math.cos(a) * 140, -60 + Math.sin(a) * 60], [Math.cos(a) * (190 + 30 * blow), -60 + Math.sin(a) * (110 + 30 * blow)]], LW(1)); }
  pop();
}
// rede (descanso imaginário)
export function hammock(cx, cy, w) {
  stroke([[cx - w / 2, cy - 60], [cx - w / 2 + 30, cy]], LW(.6)); stroke([[cx + w / 2, cy - 60], [cx + w / 2 - 30, cy]], LW(.6));
  shape(spline([[cx - w / 2 + 30, cy], [cx, cy + 60], [cx + w / 2 - 30, cy], [cx, cy + 30]], true, 6), { fill: P.light, lw: LW(.8) });
  for (const s of [-1, 1]) shape(rect(cx + s * w / 2 - 8, cy - 140, 16, 200), { fill: P.dark, lw: LW(.6) });
}
// gotas de suor/estrelas de tontura etc.
export function dust(x, y, r, u, seed = 1) {
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < 4; i++) { const rr_ = r * (.4 + hash(i + seed) * .5) * Math.sin(u * Math.PI); if (rr_ > 2) shape(ell(x - i * r * .6 - u * r, y - hash(i * 3 + seed) * r * .5, rr_, rr_ * .8, 14), { fill: P.pale, lw: LW(.6) }); }
}
