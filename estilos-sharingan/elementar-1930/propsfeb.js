// propsfeb.js — objetos do filme da FEB (traço rubber-hose, desenhados em cor; o acabamento P&B vem do pós)
import * as T from './toon.js';
import { P, fillLocal, union } from './parts.js';
import { C } from './style.js';
import { clamp, lerp, TAU, hash } from '/core/lib.js';
const { shape, stroke, ell, arc, spline, quad, push, pop, translate, rotate, scale, rr, rect, text, dot } = T;
const LW = k => T.S.lw * k;
const LIME = s => `${s}px Limelight`, SHRK = s => `${s}px Shrikhand`, FELL = s => `${s}px "IM Fell English SC"`;

// ——— bandeira do Brasil num mastro (base do mastro em x,y; wave = fase) ———
export function flagBR(x, y, k = 1, wave = 0, pole = 420) {
  push(); translate(x, y); scale(k);
  shape(rr(-8, -pole, 16, pole, 6), { fill: C.woodD, lw: LW(.7) });
  shape(ell(0, -pole - 6, 14, 14, 14), { fill: C.yellow, lw: LW(.6) });
  const W = 300, H = 200, y0 = -pole + 6;
  const pt = (u, v) => [8 + u * W, y0 + v * H + Math.sin(u * 5 - wave * 6) * 16 * u];
  const grid = (us, vs) => us.map((u, i) => pt(u, vs[i]));
  const N = 12, top = [], bot = [];
  for (let i = 0; i <= N; i++) { top.push(pt(i / N, 0)); bot.push(pt(i / N, 1)); }
  shape([...top, ...bot.reverse()], { fill: C.green, lw: LW(.9) });
  const L = []; for (let i = 0; i <= N; i++) { const u = .08 + .84 * i / N; L.push(pt(u, .5 - .38 * (1 - Math.abs(i / N * 2 - 1)))); }
  for (let i = N; i >= 0; i--) { const u = .08 + .84 * i / N; L.push(pt(u, .5 + .38 * (1 - Math.abs(i / N * 2 - 1)))); }
  shape(L, { fill: C.yellow, lw: LW(.6) });
  const c = pt(.5, .5); shape(ell(c[0], c[1], 48, 48, 30), { fill: C.blue, lw: LW(.6) });
  stroke(quad([c[0] - 46, c[1] - 6], [c[0], c[1] - 22], [c[0] + 46, c[1] + 8]), LW(.9), { line: C.white });
  for (let i = 0; i < 6; i++) dot(c[0] - 20 + hash(i) * 40, c[1] + 4 + hash(i * 3) * 28, 2.5);
  pop();
}

// ——— submarino (casco à direita do x,y; dir = 1 olha para a direita) ———
export function submarine(x, y, k = 1, dir = 1, o = {}) {
  push(); translate(x, y); scale(k * dir, k);
  shape(spline([[-330, 0], [-280, -46], [200, -50], [330, -10], [300, 30], [-280, 40]], true, 6), { fill: '#4C5256', lw: LW(1.1), shade: () => fillLocal(rect(-400, 10, 800, 60), '#33383B') });
  shape(rr(-60, -150, 140, 104, 14), { fill: '#565C60', lw: LW(1), shade: () => fillLocal(rect(40, -160, 60, 120), '#3E4346') });
  shape(rr(-20, -230, 14, 84, 4), { fill: '#3E4346', lw: LW(.7) }); shape(rr(-20, -236, 46, 14, 4), { fill: '#3E4346', lw: LW(.6) });
  for (let i = 0; i < 5; i++) shape(ell(-200 + i * 80, -14, 10, 10, 12), { fill: '#2A2E30', lw: LW(.4) });
  text('U-507', 10, -98, { font: LIME(30), fill: C.white });
  // olhos de vilão (rubber-hose: as coisas têm cara)
  if (o.eyes) for (const s of [-1, 1]) { shape(ell(250 + s * 26, -24, 16, 20, 14), { fill: C.white, lw: LW(.6) }); shape(ell(256 + s * 26, -20, 7, 10, 10), { fill: C.ink, stroke: false }); stroke([[230 + s * 26 - 14, -52 + (s > 0 ? -8 : 0)], [230 + s * 26 + 26, -46 + (s > 0 ? 0 : -8)]], LW(.8)); }
  pop();
}
export function torpedo(x, y, k = 1, ang = 0) {
  push(); translate(x, y); rotate(ang); scale(k);
  shape(spline([[-80, -14], [60, -16], [90, 0], [60, 16], [-80, 14]], true, 5), { fill: '#6B7175', lw: LW(.8) });
  shape([[-80, -14], [-104, -30], [-100, 30], [-80, 14]], { fill: '#4C5256', lw: LW(.6) });
  pop();
}
// ——— navio mercante brasileiro (afundando: sink 0..1, tilt) ———
export function ship(x, y, k = 1, o = {}) {
  push(); translate(x, y); rotate(o.tilt || 0); scale(k);
  shape([[-300, -60], [300, -60], [250, 60], [-260, 60]], { fill: '#3B3A37', lw: LW(1.1), shade: () => fillLocal(rect(-320, 20, 640, 60), '#2A2927') });
  shape(rect(-300, -72, 600, 16), { fill: C.red, lw: LW(.6) });
  shape(rr(-120, -170, 200, 100, 6), { fill: C.paper, lw: LW(.9) });
  for (let i = 0; i < 4; i++) shape(ell(-90 + i * 48, -126, 12, 12, 12), { fill: C.blue, lw: LW(.4) });
  shape(rr(-20, -280, 60, 110, 6), { fill: C.paper, lw: LW(.9) }); shape(rect(-20, -280, 60, 24), { fill: C.ink, stroke: false });
  if (o.smoke !== undefined) for (let i = 0; i < 4; i++) { const u = (o.smoke + i / 4) % 1; shape(ell(10 - u * 120, -300 - u * 160, 20 + u * 30, 18 + u * 26, 16), { fill: `rgba(70,68,64,${.9 * (1 - u)})`, lw: LW(.5 * (1 - u)) }); }
  stroke([[200, -60], [230, -260]], LW(.7)); stroke([[230, -260], [300, -60]], LW(.4));
  flagBR(-280, -60, .32, o.wave || 0, 180);
  text(o.name || 'BAEPENDY', 80, -20, { font: LIME(30), fill: C.white });
  pop();
}
// ——— ondas do mar em faixa (y = linha d'água) ———
export function waves(x0, x1, y, t, col = '#5A7486', amp = 18, ph = 0) {
  const pts = [[x0, y + 400]]; for (let x = x0; x <= x1; x += 40) pts.push([x, y + Math.sin(x * .02 + t * 3 + ph) * amp - Math.abs(Math.sin(x * .01 + t + ph)) * amp]);
  pts.push([x1, y + 400]);
  shape(pts, { fill: col, lw: LW(.9), boil: .5 });
  for (let x = x0 + 30; x < x1; x += 160) stroke(arc(x + Math.sin(t + x) * 10, y + 50, 30, 10, Math.PI * 1.1, Math.PI * 1.9, 8), LW(.4), { line: C.white });
}
// ——— explosão de cartoon (estrela + fumaça), u 0..1 ———
export function boom(x, y, r, u, seed = 1, word = null) {
  if (u <= 0 || u >= 1) return;
  const s = Math.sin(Math.min(1, u * 2.2) * Math.PI / 2) * (1 - Math.max(0, u - .7) / .3 * .6);
  push(); translate(x, y); scale(s); rotate(seed);
  const st = []; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, rr_ = i % 2 ? r * .55 : r * (1 + hash(i + seed) * .3); st.push([Math.cos(a) * rr_, Math.sin(a) * rr_]); }
  shape(st, { fill: C.yellow, lw: LW(1) });
  const st2 = st.map(([a, b]) => [a * .55, b * .55]); shape(st2, { fill: C.white, lw: LW(.6) });
  pop();
  if (word && u < .8) text(word, x, y, { font: SHRK(r * .5 * s), fill: C.ink });
}
// ——— jornal (página) — mancheteXX; spin = rotação; size k ———
export function newspaper(x, y, k, rot, head, sub, o = {}) {
  push(); translate(x, y); rotate(rot); scale(k);
  shape(rr(-300, -400, 600, 800, 4), { fill: '#EDE7D6', lw: LW(1) });
  text(o.title || 'A NOITE', 0, -340, { font: FELL(64), fill: C.ink });
  stroke([[-270, -300], [270, -300]], LW(.6)); stroke([[-270, -290], [270, -290]], LW(.3));
  text(o.date || 'RIO DE JANEIRO', 0, -272, { font: FELL(20), fill: C.ink });
  const lines = head.split('\n'); lines.forEach((l, i) => text(l, 0, -190 + i * 92, { font: SHRK(o.hs || 78), fill: C.ink }));
  const yb = -190 + lines.length * 92;
  if (sub) text(sub, 0, yb - 10, { font: LIME(32), fill: C.ink });
  // foto + colunas de texto
  shape(rect(-260, yb + 20, 250, 190), { fill: '#9A978F', lw: LW(.6) });
  if (o.photo) o.photo(-135, yb + 115);
  for (let c = 0; c < 2; c++) for (let i = 0; i < 9; i++) stroke([[20 + c * 0, yb + 30 + i * 22], [260, yb + 30 + i * 22]], LW(.25), { line: '#6B6963' });
  for (let i = 0; i < 5; i++) stroke([[-260, yb + 240 + i * 22], [260, yb + 240 + i * 22]], LW(.25), { line: '#6B6963' });
  pop();
}
// ——— marmita de campanha com rango azedo (cheiro = fumaça verde ondulada) ———
export function messTin(x, y, k = 1, t = 0) {
  push(); translate(x, y); scale(k);
  shape(ell(0, 0, 120, 44, 30), { fill: '#8A8F92', lw: LW(.9) });
  shape(ell(0, -6, 100, 32, 30), { fill: '#7C8A3A', lw: LW(.6) });
  for (const [bx, by, r] of [[-40, -10, 14], [10, -2, 18], [44, -14, 10], [-10, -18, 9]]) shape(ell(bx, by, r, r * .7, 12), { fill: '#A2A956', lw: LW(.4) });
  shape(rr(110, -12, 160, 18, 6), { fill: '#8A8F92', lw: LW(.7) });
  for (let i = 0; i < 3; i++) { const pts = []; for (let j = 0; j < 10; j++) { const u = j / 9; pts.push([-50 + i * 50 + Math.sin(u * 8 + t * 5 + i) * 14, -30 - u * 170]); } stroke(spline(pts, false, 4), LW(.9), { line: '#7E8F3A' }); }
  // moscas
  for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; dot(Math.cos(a) * 90, -120 + Math.sin(a * 1.3) * 40, 5); }
  pop();
}
// ——— termômetro ———
export function thermometer(x, y, k, level) {
  push(); translate(x, y); scale(k);
  shape(rr(-34, -300, 68, 330, 34), { fill: C.white, lw: LW(1) });
  shape(ell(0, 40, 54, 54, 30), { fill: C.blue, lw: LW(1) });
  shape(rr(-14, lerp(-20, -270, level), 28, lerp(20, 270, level) + 40, 12), { fill: C.blue, stroke: false });
  for (let i = 0; i < 8; i++) stroke([[16, -260 + i * 34], [30, -260 + i * 34]], LW(.5));
  pop();
}
// ——— casamata/bunker alemão na encosta (fenda com clarão de metralhadora: fire 0/1) ———
export function bunker(x, y, k = 1, fire = 0) {
  push(); translate(x, y); scale(k);
  shape(spline([[-130, 30], [-110, -50], [0, -78], [110, -50], [130, 30]], true, 6), { fill: '#7A7468', lw: LW(1), shade: () => fillLocal(rect(40, -90, 120, 130), '#5F5A50') });
  shape(rr(-70, -34, 140, 26, 8), { fill: C.ink, lw: LW(.6) });
  stroke([[20, -22], [90, -26]], LW(1.2), { line: '#2A2927' });
  if (fire) { const st = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 2 ? 14 : 38; st.push([96 + Math.cos(a) * r, -26 + Math.sin(a) * r * .7]); } shape(st, { fill: C.yellow, lw: LW(.6) }); }
  for (let i = 0; i < 5; i++) shape(ell(-120 + i * 60, 32, 30, 14, 12), { fill: '#B9A982', lw: LW(.5) });
  pop();
}
// ——— arame farpado ———
export function wire(x0, x1, y) {
  for (let x = x0; x < x1; x += 120) { stroke([[x, y + 40], [x + 10, y - 50]], LW(.8), { line: '#3A332B' }); }
  stroke(spline(Array.from({ length: Math.ceil((x1 - x0) / 60) + 1 }, (_, i) => [x0 + i * 60, y - 20 + (i % 2) * 24]), false, 4), LW(.5), { line: '#3A332B' });
  for (let x = x0; x < x1; x += 24) stroke([[x - 6, y - 14 + ((x / 24) % 2) * 10], [x + 6, y - 6 + ((x / 24) % 2) * 10]], LW(.4), { line: '#3A332B' });
}
// ——— a cobra-personagem (cesto de encantador; mood: laugh|smoke|sad) ———
export function snake(x, y, k = 1, t = 0, o = {}) {
  push(); translate(x, y); scale(k);
  // cesto
  shape([[-110, 0], [110, 0], [90, 150], [-90, 150]], { fill: C.wood, lw: LW(1) });
  for (let i = 0; i < 5; i++) stroke([[-104 + i * 4, 30 + i * 26], [104 - i * 4, 30 + i * 26]], LW(.5), { line: C.woodD });
  shape(ell(0, 0, 112, 22, 30), { fill: C.woodD, lw: LW(.9) });
  // corpo (S que dança)
  const sw = Math.sin(t * 6) * 18, up = o.up ?? 1;
  const body = spline([[0, 10], [-30 + sw, -80 * up], [40 - sw, -170 * up], [-10 + sw, -250 * up], [10, -300 * up]], false, 8);
  const zw = T.zoom();
  stroke(body, 62 * zw, { line: C.ink }); stroke(body, 50 * zw, { line: C.green });
  for (let i = 1; i < body.length - 3; i += 5) shape(ell(body[i][0] + 8, body[i][1], 10, 6, 10), { fill: '#59B062', stroke: false });
  // cabeça
  const hx = 10, hy = -300 * up - 20;
  shape(ell(hx, hy, 70, 54, 30), { fill: C.green, lw: LW(1) });
  const mood = o.mood || 'smile';
  for (const s of [-1, 1]) { shape(ell(hx + s * 26, hy - 26, 18, 22, 16), { fill: C.white, lw: LW(.6) }); if (mood === 'laugh') stroke(arc(hx + s * 26, hy - 20, 12, 8, Math.PI * 1.1, Math.PI * 1.9, 8), LW(.9)); else shape(ell(hx + s * 26 + 4, hy - 22, 7, 11, 10), { fill: C.ink, stroke: false }); }
  if (mood === 'laugh') { shape(spline([[hx - 46, hy + 6], [hx + 46, hy + 6], [hx + 30, hy + 40], [hx - 30, hy + 40]], true, 5), { fill: C.ink, lw: LW(.8) }); shape(ell(hx, hy + 30, 16, 8, 10), { fill: C.red, stroke: false }); }
  else if (mood === 'sad') stroke(quad([hx - 26, hy + 30], [hx, hy + 12], [hx + 26, hy + 30]), LW(1));
  else stroke(quad([hx - 30, hy + 14], [hx, hy + 32], [hx + 30, hy + 14]), LW(1));
  stroke(spline([[hx, hy + 48], [hx + 2, hy + 74], [hx - 10, hy + 90]], false, 4), LW(.7), { line: C.red });
  if (o.pipe) {
    stroke([[hx + 40, hy + 22], [hx + 100, hy + 30]], LW(1.6), { line: C.woodD });
    shape(rr(hx + 92, hy - 4, 34, 42, 8), { fill: C.wood, lw: LW(.8) });
    for (let i = 0; i < 4; i++) { const u = (t * .8 + i / 4) % 1; shape(ell(hx + 110 + Math.sin(u * 7 + i) * 16 + u * 40, hy - 20 - u * 220, 12 + u * 30, 10 + u * 24, 16), { fill: `rgba(245,244,240,${.95 * (1 - u)})`, lw: LW(.6 * (1 - u)) }); }
  }
  pop();
}
// ——— calendário de parede simples com ANO ———
export function yearCal(x, y, k, year, flyU = -1, prev = null) {
  push(); translate(x, y); scale(k);
  shape(rr(-110, -20, 220, 260, 6), { fill: C.white, lw: LW(.9) }); shape(rect(-110, -20, 220, 64), { fill: C.red, lw: LW(.9) });
  text('ANO', 0, 12, { font: LIME(34), fill: C.white }); text(String(year), 0, 140, { font: SHRK(84), fill: C.ink });
  dot(-70, -26, 7); dot(70, -26, 7);
  if (flyU >= 0 && flyU < 1 && prev) {
    push(); translate(lerp(0, 380, flyU), lerp(110, -200, flyU) + flyU * flyU * 400); rotate(flyU * 6);
    shape(rr(-110, -130, 220, 260, 6), { fill: C.white, lw: LW(.9) }); shape(rect(-110, -130, 220, 64), { fill: C.red, lw: LW(.9) });
    text('ANO', 0, -98, { font: LIME(34), fill: C.white }); text(String(prev), 0, 30, { font: SHRK(84), fill: C.ink });
    pop();
  }
  pop();
}
// ——— mão apontando + "HA HA" (deboche) ———
export function laughHand(x, y, k, ang, t) {
  push(); translate(x, y); rotate(ang + Math.sin(t * 14) * .06); scale(k);
  shape(rr(-260, -34, 200, 68, 30), { fill: C.white, lw: LW(1) });
  shape(ell(-40, 0, 56, 50, 24), { fill: C.white, lw: LW(1) });
  shape(rr(-10, -16, 110, 30, 14), { fill: C.white, lw: LW(.9) });
  for (let i = 0; i < 3; i++) stroke(arc(-34, 18 + i * 12 - 18, 30, 8, .2, Math.PI - .2, 8), LW(.5));
  pop();
}
// ——— monumento aos brasileiros (inspirado no Monumento alla FEB em Gaggio Montano: pilar + placa + bandeiras) ———
export function monument(x, y, k = 1) {
  push(); translate(x, y); scale(k);
  shape(rect(-260, -60, 520, 60), { fill: C.stoneD, lw: LW(1) });
  shape(rect(-200, -130, 400, 70), { fill: C.stone, lw: LW(1) });
  shape([[-90, -130], [90, -130], [60, -620], [-60, -620]], { fill: '#C9C2B2', lw: LW(1.1), shade: () => fillLocal([[30, -130], [90, -130], [60, -620], [20, -620]], C.stone) });
  shape(rr(-170, -118, 340, 50, 4), { fill: '#3B3A37', lw: LW(.6) });
  text('AI BRASILIANI', 0, -92, { font: LIME(30), fill: '#E2C77A' });
  shape(ell(0, -470, 46, 46, 24), { fill: '#3B3A37', lw: LW(.8) }); shape(ell(0, -470, 32, 32, 20), { fill: C.yellow, lw: LW(.5) });
  // coroa de flores
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; shape(ell(Math.cos(a) * 70, -230 + Math.sin(a) * 62, 18, 16, 12), { fill: i % 3 ? C.red : C.white, lw: LW(.4) }); }
  pop();
}

// fuzil (coordenadas da mão)
export function rifle(x, y, ang, k = 1) {
  push(); translate(x, y); rotate(ang); scale(k);
  shape(rr(-150, -9, 210, 18, 6), { fill: C.wood, lw: LW(.7) });
  shape([[-150, -9], [-210, -14], [-226, 24], [-150, 12]], { fill: C.woodD, lw: LW(.7) });
  shape(rr(40, -6, 170, 10, 3), { fill: '#3C3E40', lw: LW(.6) });
  shape(rr(-60, -16, 60, 10, 3), { fill: '#3C3E40', lw: LW(.5) });
  stroke([[-120, 10], [-40, 28], [30, 10]], LW(.4), { line: C.khaki });
  pop();
}
