// bg.js — fundos em aguada cinza (pintados uma vez em canvas grande, sem "boil"), técnica do demo rubber-hose.
// Sala de montagem (papel de parede, lambri, piso xadrez, mesa, prateleira de rolos, varal de fotogramas) e palco
// (parede do fundo + tablado; cortinas e bambinela numa camada da frente). Câmera: {x,y,z} → ponto do mundo no centro (540,960).
import * as T from './toon.js';
import { P } from './parts.js';
import { mulberry, TAU } from '/core/lib.js';
import { STYLE } from './style.js';
const { shape, ell, arc, rr, rect, spline, quad } = T;
export const FLOOR = 1000, DESK = 760;

export function wash(pts, col, o = {}) {
  const g = T.g, Pth = shape(pts, { fill: col, stroke: false, boil: 0 });
  const rnd = mulberry(o.seed ?? 7);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(Pth);
  const bb = pts.map(p => T.tx(p[0], p[1])), xs = bb.map(p => p[0]), ys = bb.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const n = STYLE === 'cartaz' ? 0 : Math.min(110, Math.max(8, ((x1 - x0) * (y1 - y0)) / 9000 | 0));
  g.filter = 'blur(10px)';
  for (let i = 0; i < n; i++) { const r = 20 + rnd() * 90; g.fillStyle = rnd() > .5 ? `rgba(30,28,25,${.03 + rnd() * .05})` : `rgba(255,253,245,${.03 + rnd() * .05})`; g.beginPath(); g.ellipse(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), r, r * (.5 + rnd() * .6), rnd() * 3, 0, 7); g.fill(); }
  if ((o.edge ?? .16) > 0) { g.filter = 'blur(7px)'; g.strokeStyle = `rgba(20,18,16,${o.edge ?? .16})`; g.lineWidth = 26; g.stroke(Pth); }
  g.filter = 'none'; g.restore();
  if (o.line !== false) T.outline(Pth, o.lw ?? 3.2, o.lineCol ?? '#2A2927');
  return Pth;
}
function paperGrain(g, w, h, seed = 3) {
  const rnd = mulberry(seed); g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < w * h / 900; i++) { g.fillStyle = rnd() > .5 ? 'rgba(20,18,15,.06)' : 'rgba(255,255,250,.05)'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
}
export function withCanvas(bg, fn, grain = true) {
  const prev = T.g, oldB = T.BASE.slice(), oldL = T.S.lwScale, { PS, ox, oy } = bg;
  T.init(bg.cv); T.BASE.splice(0, 6, PS, 0, 0, PS, -ox * PS, -oy * PS); T.S.lwScale = PS; T.frame(0, { amp: 0 });
  const raw = () => T.g.setTransform(PS, 0, 0, PS, -ox * PS, -oy * PS);
  fn(T.g, raw); T.g.setTransform(1, 0, 0, 1, 0, 0);
  if (grain) paperGrain(T.g, bg.cv.width, bg.cv.height, ox + 3);
  T.BASE.splice(0, 6, ...oldB); T.S.lwScale = oldL; T.init(prev.canvas);
}
export function makeBG(x0, y0, x1, y1, PS) { const cv = document.createElement('canvas'); cv.width = Math.round((x1 - x0) * PS); cv.height = Math.round((y1 - y0) * PS); return { cv, ox: x0, oy: y0, PS, w: x1 - x0, h: y1 - y0 }; }
export function drawBG(sg, bg, cam, squash = 0, pivotY = FLOOR) {
  const z = cam.z, ox = 540 - cam.x * z, oy = 960 - cam.y * z;
  sg.save(); sg.setTransform(z, 0, 0, z, ox, oy);
  if (squash) { sg.translate(0, pivotY); sg.scale(1 - squash * .4, 1 + squash); sg.translate(0, -pivotY); }
  sg.drawImage(bg.cv, bg.ox, bg.oy, bg.w, bg.h); sg.restore();
}
export const camBase = cam => [cam.z, 0, 0, cam.z, 540 - cam.x * cam.z, 960 - cam.y * cam.z];

// ——— Sala de montagem ———
export function paintRoom() {
  const X0 = -500, X1 = 1600, bg = makeBG(X0, -900, X1, 1700, 1.25), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    wash(rect(X0 - 10, -910, W + 20, 90), '#3E3D3A', { seed: 21, edge: 0 });
    wash(rect(X0 - 10, -822, W + 20, 18), '#5A5853', { seed: 22 });
    wash(rect(X0 - 10, -804, W + 20, 1404), '#8C8981', { line: false, seed: 1, edge: 0 });
    raw();
    for (let x = X0; x < X1; x += 70) { g.fillStyle = 'rgba(255,253,245,.07)'; g.fillRect(x, -804, 24, 1404); }
    for (let x = X0 + 35; x < X1; x += 140) for (let y = -760; y < 600; y += 104) { g.fillStyle = 'rgba(30,28,24,.2)'; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 7, y); g.lineTo(x, y + 9); g.lineTo(x - 7, y); g.fill(); }
    // prateleira alta com latas de filme
    wash(rect(-60, -330, 760, 26), '#4F4D49', { seed: 31 });
    for (let i = 0; i < 6; i++) { const x = -20 + i * 118; wash(ell(x + 50, -372, 52, 44), i % 2 ? '#6B6963' : '#7C7972', { seed: 40 + i }); wash(ell(x + 50, -372, 16, 14), '#3B3A37', { seed: 50 + i, edge: 0 }); }
    // varal com fotogramas pendurados (sala de montagem)
    raw(); g.strokeStyle = '#2A2927'; g.lineWidth = 3; g.beginPath(); g.moveTo(820, -470); g.quadraticCurveTo(1140, -420, 1460, -470); g.stroke();
    for (let i = 0; i < 4; i++) { const x = 880 + i * 150, y = -455 + Math.sin(i / 3 * Math.PI) * 30; wash(rect(x, y, 46, 330 - i * 30), '#3E3D3A', { seed: 60 + i, edge: .05 }); raw(); for (let j = 0; j < 5; j++) { g.fillStyle = 'rgba(200,197,188,.55)'; g.fillRect(x + 9, y + 18 + j * 58, 28, 40); } }
    // quadro na parede: silhueta de lamparina
    wash(rr(160, -170, 250, 210, 8), '#5E5C57', { seed: 24 }); wash(rr(180, -150, 210, 170, 4), '#A9A69E', { seed: 25, edge: .1 });
    wash(spline([[230, -30], [250, -70], [300, -84], [350, -72], [384, -96], [372, -64], [330, -40], [300, -30]], true, 5), '#6E6B64', { seed: 26, edge: 0 });
    // lambri
    wash(rect(X0 - 10, 600, W + 20, 400), '#6E6B65', { seed: 2, edge: .08 });
    for (let x = X0 + 30; x < X1; x += 200) wash(rr(x, 640, 160, 320, 6), '#7C7972', { seed: 70 + x, edge: .1, lw: 2.4 });
    wash(rect(X0 - 10, 590, W + 20, 20), '#4F4D49', { seed: 3 });
    // piso xadrez
    wash(rect(X0 - 10, FLOOR, W + 20, 710), '#A29F97', { line: false, seed: 4, edge: 0 });
    raw();
    for (let r = 0; r < 9; r++) { const y0 = FLOOR + r * r * 9 + r * 50, y1 = FLOOR + (r + 1) * (r + 1) * 9 + (r + 1) * 50, sz = 100 + r * 16; for (let c = -12; c < 30; c++) if ((r + c) % 2 === 0) { g.fillStyle = 'rgba(40,38,35,.55)'; g.fillRect(560 + c * sz - 10 * sz, y0, sz, y1 - y0); } }
    wash(rect(X0 - 10, FLOOR - 6, W + 20, 14), '#3B3A37', { seed: 5, edge: 0 });
    // mesa (tampo em DESK)
    wash(rect(-160, DESK - 8, 860, 44), '#5A5853', { seed: 80 });
    wash(rect(-160, DESK - 8, 860, 14), '#6B6963', { seed: 81, edge: 0 });
    wash(rect(-120, DESK + 36, 40, FLOOR - DESK - 36), '#4F4D49', { seed: 82 }); wash(rect(620, DESK + 36, 40, FLOOR - DESK - 36), '#4F4D49', { seed: 83 });
    wash(rect(-80, DESK + 36, 700, 90), '#615F5A', { seed: 84 });
    wash(rr(220, DESK + 60, 140, 34, 8), '#7C7972', { seed: 85 });
  });
  return bg;
}

// ——— Palco ———
export function paintStage() {
  const X0 = -600, X1 = 1700, Y0 = -1300, Y1 = 1700;
  const back = makeBG(X0, Y0, X1, Y1, 1.25), front = makeBG(X0, Y0, X1, Y1, 1.0);
  withCanvas(back, (g, raw) => {
    wash(rect(X0 - 10, Y0 - 10, X1 - X0 + 20, FLOOR - Y0 + 10), '#8C8981', { line: false, seed: 9, edge: 0 });
    // tablado
    wash(rect(X0 - 10, FLOOR, X1 - X0 + 20, Y1 - FLOOR + 10), '#7C7972', { line: false, seed: 10, edge: 0 });
    raw(); for (let i = 0; i < 9; i++) { const y = FLOOR + 30 + i * i * 10 + i * 40; g.strokeStyle = 'rgba(30,28,25,.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X0, y); g.lineTo(X1, y); g.stroke(); for (let x = X0 + (i % 2) * 90; x < X1; x += 180 + i * 20) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 40 + i * 20); g.stroke(); } }
    wash(rect(X0 - 10, FLOOR - 10, X1 - X0 + 20, 22), '#3B3A37', { seed: 11, edge: 0 });
    // ribalta: luzinhas
    for (let x = -100; x < 1300; x += 120) wash(arc(x, FLOOR + 40, 34, 20, Math.PI, TAU, 10), '#C8C5BC', { seed: 12 + x });
  }, true);
  withCanvas(front, (g, raw) => {
    // cortinas laterais (dobras)
    for (const [xa, xb, dir] of [[X0, -40, 1], [1120, X1, -1]]) {
      const n = 6, w = (xb - xa) / n;
      for (let i = 0; i < n; i++) {
        const x = xa + i * w, col = i % 2 ? '#3B3A37' : '#4F4D49';
        wash(spline([[x, Y0], [x + w, Y0], [x + w + 6, 300], [x + w - 6 * dir, FLOOR + 40], [x - 6 * dir, FLOOR + 40], [x - 6, 300]], true, 6), col, { seed: 90 + i + (dir > 0 ? 0 : 20), edge: .3, lw: 2.6 });
      }
      // cordão
      wash(ell(dir > 0 ? xb - 10 : xa + 10, 340, 30, 18), '#C8C5BC', { seed: 130 + dir });
    }
    // bambinela com franja
    wash(rect(X0 - 10, Y0 - 10, X1 - X0 + 20, 1120), '#3B3A37', { seed: 140, edge: .2 });
    const ys = -190;
    const sc = []; for (let x = X0; x <= X1; x += 150) { sc.push([x, ys]); sc.push([x + 75, ys + 70]); }
    wash([[X0, Y0 + 1100], [X1, Y0 + 1100], ...sc.reverse()], '#3B3A37', { seed: 141, edge: .25 });
    raw(); for (let x = X0; x < X1; x += 150) { g.fillStyle = '#C8C5BC'; g.beginPath(); g.arc(x + 75, ys + 80, 12, 0, TAU); g.fill(); g.strokeStyle = '#1E1D1B'; g.lineWidth = 2.5; g.stroke(); }
  }, false);
  return { back, front };
}
// raios do sol atrás (desenhados ao vivo, giram devagar); cx,cy no mundo
export function sunburst(sg, cam, cx, cy, ang, o = {}) {
  const z = cam.z, sx = 540 + (cx - cam.x) * z, sy = 960 + (cy - cam.y) * z, R = 3000;
  sg.save(); sg.setTransform(1, 0, 0, 1, 0, 0);
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a0 = ang + i / n * TAU, a1 = a0 + TAU / n / 2;
    sg.fillStyle = o.col || 'rgba(60,58,54,.22)'; sg.beginPath(); sg.moveTo(sx, sy); sg.lineTo(sx + Math.cos(a0) * R, sy + Math.sin(a0) * R); sg.lineTo(sx + Math.cos(a1) * R, sy + Math.sin(a1) * R); sg.fill();
  }
  sg.restore();
}
