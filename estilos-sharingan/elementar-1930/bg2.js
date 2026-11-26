// bg2.js — fundos deste filme, em aguada cinza (mesma técnica de bg.js): casa (sala + quarto de estudo),
// fachada da EPCAR (a partir da foto de referência) com pátio, e alojamento à noite.
import * as T from './toon.js';
import { P } from './parts.js';
import { wash, withCanvas, makeBG, FLOOR } from './bg.js';
import { mulberry, TAU } from '/core/lib.js';
const { ell, arc, rr, rect, spline, quad } = T;
export const IMG = {};
export async function loadImages() {
  const L = (k, src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { IMG[k] = im; ok(); }; im.onerror = no; im.src = src; });
  await Promise.all([L('elementar', 'img/elementar.png'), L('epcar', 'img/epcar.png'), L('fachada', 'img/fachada.jpg')]);
}
// imagem em coordenadas do mundo (usa a matriz atual do toon)
export function img(im, x, y, w, h, o = {}) {
  const g = T.g, M = T.getM(); g.save(); g.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
  if (o.alpha != null) g.globalAlpha = o.alpha; if (o.filter) g.filter = o.filter;
  g.drawImage(im, x, y, w, h); g.restore();
}
function imgRaw(g, im, x, y, w, h, filter) { g.save(); if (filter) g.filter = filter; g.drawImage(im, x, y, w, h); g.restore(); }
const wallStripes = (g, x0, x1, y0, y1, step = 70, a = .07) => { for (let x = x0; x < x1; x += step) { g.fillStyle = `rgba(255,253,245,${a})`; g.fillRect(x, y0, step * .34, y1 - y0); } };

// ——— CASA: sala (x < -60) | parede com porta | quarto (x > 0) ———
export const DOOR = [-160, 20];
export function paintHouse() {
  const X0 = -1500, X1 = 1700, bg = makeBG(X0, -500, X1, 1700, 1.2), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    // quarto
    wash(rect(-60, -510, X1 + 70, 1520), '#8C8981', { line: false, seed: 1, edge: 0 });
    raw(); wallStripes(g, -60, X1, -500, 1000);
    for (let x = 20; x < X1; x += 140) for (let y = -460; y < 980; y += 104) { g.fillStyle = 'rgba(30,28,24,.18)'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
    // janela noturna com lua
    wash(rr(940, 120, 330, 380, 10), '#4F4D49', { seed: 3 });
    wash(rect(962, 142, 286, 336), '#2E2D2A', { seed: 4, edge: .2 });
    wash(ell(1180, 220, 40, 40), '#E2DFD6', { seed: 5, edge: 0 }); wash(ell(1196, 210, 34, 34), '#2E2D2A', { seed: 6, edge: 0, line: false });
    raw(); for (const [sx, sy] of [[1010, 200], [1060, 330], [1150, 400], [1220, 300], [1000, 420]]) { g.fillStyle = '#E2DFD6'; g.beginPath(); g.arc(sx, sy, 4, 0, TAU); g.fill(); }
    wash(rect(1100, 142, 12, 336), '#4F4D49', { seed: 7 }); wash(rect(962, 304, 286, 12), '#4F4D49', { seed: 8 });
    wash(rect(920, 492, 370, 26), '#5A5853', { seed: 9 });
    // cortininhas
    wash([[925, 104], [990, 104], [1000, 530], [925, 530]], '#C8C5BC', { seed: 10, edge: .2 });
    wash([[1220, 104], [1285, 104], [1285, 530], [1210, 530]], '#C8C5BC', { seed: 11, edge: .2 });
    wash(rect(905, 92, 400, 16), '#3B3A37', { seed: 12 });
    // pôster do ELEMENTAR na parede (referência do curso)
    wash(rr(300, -80, 330, 400, 8), '#3B3A37', { seed: 12 }); wash(rr(316, -64, 298, 368, 4), '#F1EEE6', { seed: 13, edge: .06 });
    raw(); imgRaw(g, IMG.elementar, 330, -54, 270, 270, 'contrast(1.05)');
    g.fillStyle = '#0E0D0C'; g.font = '30px Limelight'; g.textAlign = 'center'; g.fillText('FOCO NA EPCAR', 465, 278);
    // foto da EPCAR (a meta) presa com fita
    wash(rect(680, 40, 210, 170), '#F1EEE6', { seed: 14, edge: .06 });
    raw(); imgRaw(g, IMG.fachada, 692, 52, 186, 124, 'grayscale(1) contrast(1.1)');
    g.fillStyle = '#0E0D0C'; g.font = '22px Limelight'; g.fillText('MEU SONHO', 785, 200);
    wash(rect(760, 26, 50, 22), '#C8C5BC', { seed: 15, edge: 0 });
    // prateleira com livros
    wash(rect(-10, 120, 260, 22), '#4F4D49', { seed: 16 });
    const rnd = mulberry(5); let bx = 0; for (let i = 0; i < 8; i++) { const w = 22 + rnd() * 14, h = 70 + rnd() * 40; wash(rect(bx, 120 - h, w, h), ['#5A5853', '#3B3A37', '#7C7972', '#6B6963'][i % 4], { seed: 20 + i, edge: .05, lw: 2.2 }); bx += w + 3; }
    // rodapé + piso de tacos
    wash(rect(-60, FLOOR - 30, X1 + 70, 30), '#4F4D49', { seed: 30 });
    wash(rect(X0 - 10, FLOOR, W + 20, 710), '#7C7972', { line: false, seed: 31, edge: 0 });
    raw(); for (let r = 0; r < 12; r++) { const y = FLOOR + r * r * 6 + r * 34; g.strokeStyle = 'rgba(30,28,25,.35)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X0, y); g.lineTo(X1, y); g.stroke(); for (let x = X0 + (r % 2) * 60; x < X1; x += 120 + r * 8) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 34 + r * 12); g.stroke(); } }
    // SALA (à esquerda): papel de parede escuro com losangos
    wash(rect(X0 - 10, -510, -200 - X0 + 10, 1510), '#6E6B65', { line: false, seed: 40, edge: 0 });
    raw(); for (let x = X0 + 35; x < -200; x += 110) for (let y = -460; y < 980; y += 110) { g.fillStyle = 'rgba(255,253,245,.08)'; g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 11, y); g.lineTo(x, y + 14); g.lineTo(x - 11, y); g.fill(); }
    wash(rect(X0 - 10, FLOOR - 30, 1310, 30), '#3B3A37', { seed: 41 });
    // quadro torto na sala
    wash(rr(-1020, 60, 220, 160, 6), '#3B3A37', { seed: 42 }); wash(rr(-1006, 74, 192, 132, 4), '#A9A69E', { seed: 43, edge: .1 });
    wash(spline([[-990, 190], [-940, 120], [-900, 160], [-860, 110], [-830, 190]], true, 4), '#6E6B64', { seed: 44, edge: 0 });
    // tapete
    wash(ell(-760, FLOOR + 120, 420, 70), '#5A5853', { seed: 45 });
    raw(); g.strokeStyle = 'rgba(240,238,230,.35)'; g.lineWidth = 4; g.beginPath(); g.ellipse(-760, FLOOR + 120, 380, 56, 0, 0, TAU); g.stroke();
    // parede divisória com porta (vão)
    wash(rect(-200, -510, 200, 1510), '#5A5853', { seed: 46, edge: .2 });
    wash(rect(-176, 300, 152, 700), '#2A2927', { seed: 47, edge: .1 });
    wash(rect(-190, 286, 180, 22), '#3B3A37', { seed: 48 });
  });
  return bg;
}

// ——— EPCAR: céu, fachada (desenho da foto de referência), gramado com o caminho em círculo, pátio ———
export const BLD = { x: 540, base: 860 };
export function paintEpcar() {
  const X0 = -1200, X1 = 2300, Y0 = -900, Y1 = 1800, bg = makeBG(X0, Y0, X1, Y1, 1.1), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    // céu em faixas
    const cols = ['#B5B2AA', '#BEBBB3', '#C8C5BC', '#D2CFC7', '#DCD9D1'];
    cols.forEach((c, i) => wash(rect(X0 - 10, Y0 + i * 290, W + 20, 300), c, { line: false, seed: 1 + i, edge: 0 }));
    // nuvens fofas
    for (const [cx, cy, s] of [[-500, -420, 1.3], [180, -560, 1], [900, -380, 1.4], [1600, -520, 1.1], [2000, -300, .9], [-900, -200, .9]]) {
      for (const [dx, dy, r] of [[-90, 20, 70], [-20, -20, 95], [70, 0, 80], [140, 30, 55], [0, 40, 70]]) wash(ell(cx + dx * s, cy + dy * s, r * s, r * .8 * s), '#F1EEE6', { seed: cx + dx, edge: .05, lw: 2.6 });
    }
    // árvores ao fundo
    for (const [cx, r] of [[-640, 170], [-480, 120], [1560, 150], [1720, 190], [1900, 130]]) { wash(rect(cx - 18, BLD.base - 140, 36, 140), '#3B3A37', { seed: cx + 3 }); wash(ell(cx, BLD.base - 200 - r * .3, r, r * 1.05), '#5A5853', { seed: cx, edge: .25 }); }
    const bx = BLD.x, by = BLD.base;
    // alas laterais (telhado de telha + paredes brancas + janelas)
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? bx - 900 : bx + 230, x1 = s < 0 ? bx - 230 : bx + 900;
      wash([[x0 - 20, by - 330], [x1 + 20, by - 330], [x1 - 10, by - 400], [x0 + 10, by - 400]], '#6B6963', { seed: 50 + s });
      raw(); for (let x = x0; x < x1; x += 22) { g.strokeStyle = 'rgba(20,18,16,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, by - 330); g.lineTo(x + 6, by - 398); g.stroke(); }
      wash(rect(x0, by - 330, x1 - x0, 330), '#EDEAE2', { seed: 52 + s, edge: .12 });
      wash(rect(x0 - 6, by - 172, x1 - x0 + 12, 14), '#C8C5BC', { seed: 54 + s, edge: 0 });
      const n = 6; for (let i = 0; i < n; i++) {
        const wx = x0 + 40 + i * (x1 - x0 - 120) / (n - 1);
        for (const wy of [by - 300, by - 140]) { wash(rr(wx, wy, 70, 110, 30), '#4F4D49', { seed: wx + wy, edge: .1, lw: 2.4 }); wash(rr(wx - 8, wy - 8, 86, 126, 34), 'rgba(0,0,0,0)', { seed: wx + wy + 1, edge: 0, lw: 2.2 }); raw(); g.strokeStyle = '#C8C5BC'; g.lineWidth = 3; g.beginPath(); g.moveTo(wx + 35, wy + 10); g.lineTo(wx + 35, wy + 110); g.moveTo(wx, wy + 60); g.lineTo(wx + 70, wy + 60); g.stroke(); }
      }
    }
    // bloco central mais alto com frontão curvo
    const cx0 = bx - 240, cx1 = bx + 240;
    wash(rect(cx0, by - 420, cx1 - cx0, 420), '#F1EEE6', { seed: 60, edge: .12 });
    wash([[cx0 - 20, by - 420], [cx1 + 20, by - 420], [cx1 + 20, by - 440], [cx0 - 20, by - 440]], '#C8C5BC', { seed: 61 });
    // frontão com volutas
    wash(spline([[bx - 250, by - 440], [bx - 220, by - 520], [bx - 150, by - 530], [bx - 120, by - 600], [bx - 60, by - 650], [bx, by - 668], [bx + 60, by - 650], [bx + 120, by - 600], [bx + 150, by - 530], [bx + 220, by - 520], [bx + 250, by - 440]], true, 6), '#F1EEE6', { seed: 62, edge: .14 });
    wash(spline([[bx - 210, by - 470], [bx - 180, by - 500], [bx - 130, by - 505], [bx - 100, by - 570], [bx, by - 630], [bx + 100, by - 570], [bx + 130, by - 505], [bx + 180, by - 500], [bx + 210, by - 470]], false, 6), 'rgba(0,0,0,0)', { seed: 63, edge: 0, line: true, lw: 3 });
    // letreiro EPCAR + brasão (imagem do escudo)
    raw(); g.fillStyle = '#2A2927'; g.font = '52px Limelight'; g.textAlign = 'center'; g.fillText('EPCAR', bx, by - 548);
    imgRaw(g, IMG.epcar, bx - 34, by - 528, 68, 82, 'grayscale(1) contrast(1.1)');
    // três janelas em arco
    for (const dx of [-140, 0, 140]) { wash(rr(bx + dx - 46, by - 390, 92, 170, 46), '#4F4D49', { seed: 70 + dx, edge: .1 }); raw(); g.strokeStyle = '#C8C5BC'; g.lineWidth = 3; g.beginPath(); g.moveTo(bx + dx, by - 380); g.lineTo(bx + dx, by - 220); g.moveTo(bx + dx - 46, by - 300); g.lineTo(bx + dx + 46, by - 300); g.stroke(); }
    // sacada com balaústre
    wash(rect(bx - 220, by - 214, 440, 22), '#C8C5BC', { seed: 80 });
    raw(); for (let x = bx - 210; x < bx + 210; x += 22) { g.fillStyle = '#E2DFD6'; g.strokeStyle = '#2A2927'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + 8, by - 176, 7, 16, 0, 0, TAU); g.fill(); g.stroke(); }
    wash(rect(bx - 220, by - 162, 440, 14), '#C8C5BC', { seed: 81 });
    // porta + colunas
    wash(rect(bx - 60, by - 148, 120, 148), '#2A2927', { seed: 82 });
    for (const dx of [-110, 90]) wash(rect(bx + dx, by - 148, 22, 148), '#C8C5BC', { seed: 83 + dx });
    // escadaria dupla
    for (const s of [-1, 1]) {
      const pts = [[bx + s * 230, by - 160], [bx + s * 230, by], [bx + s * 470, by], [bx + s * 470, by - 14]];
      wash(pts, '#D2CFC7', { seed: 90 + s, edge: .1 });
      raw(); for (let i = 0; i < 9; i++) { const x = bx + s * (240 + i * 26), y = by - 150 + i * 17; g.strokeStyle = 'rgba(30,28,25,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, by); g.stroke(); }
      raw(); g.strokeStyle = '#2A2927'; g.lineWidth = 3; g.beginPath(); g.moveTo(bx + s * 230, by - 200); g.lineTo(bx + s * 480, by - 40); g.stroke();
      for (let i = 0; i < 10; i++) { const x = bx + s * (240 + i * 25), y = by - 194 + i * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 36); g.stroke(); }
    }
    // gramado + caminho em círculo de pedras
    wash(rect(X0 - 10, by, W + 20, Y1 - by + 10), '#8C8981', { line: false, seed: 100, edge: 0 });
    raw(); const rnd = mulberry(9); for (let i = 0; i < 900; i++) { const x = X0 + rnd() * W, y = by + rnd() * (Y1 - by); g.strokeStyle = `rgba(40,38,34,${.15 + rnd() * .2})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 6, y - 8 - rnd() * 8); g.stroke(); }
    // calçada larga na frente do prédio
    wash(rect(X0 - 10, by, W + 20, 70), '#C8C5BC', { seed: 101, edge: .05 });
    // pátio de pedras (onde os personagens pisam)
    wash([[X0 - 10, FLOOR - 40], [X1 + 10, FLOOR - 40], [X1 + 10, Y1 + 10], [X0 - 10, Y1 + 10]], '#A9A69E', { line: false, seed: 102, edge: 0 });
    raw(); for (let r = 0; r < 14; r++) { const y = FLOOR - 40 + r * r * 5 + r * 30; for (let x = X0 + (r % 2) * 30; x < X1; x += 60 + r * 4) { g.strokeStyle = 'rgba(40,38,34,.32)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y + 12 + r * 4, 26 + r * 2, 10 + r * 3, 0, 0, TAU); g.stroke(); } }
    wash(rect(X0 - 10, FLOOR - 46, W + 20, 12), '#6B6963', { seed: 103, edge: 0 });
  });
  return bg;
}

// ——— ALOJAMENTO à noite: parede de azulejo, beliche fica nos props, armários, janela com lua ———
export function paintDorm() {
  const X0 = -700, X1 = 1800, bg = makeBG(X0, -600, X1, 1700, 1.2), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    wash(rect(X0 - 10, -610, W + 20, 1610), '#6E6B65', { line: false, seed: 1, edge: 0 });
    raw(); for (let y = 560; y < FLOOR; y += 40) for (let x = X0; x < X1; x += 60) { g.strokeStyle = 'rgba(20,18,16,.18)'; g.lineWidth = 1.5; g.strokeRect(x + ((y / 40) % 2) * 30, y, 60, 40); }
    wash(rect(X0 - 10, 540, W + 20, 20), '#4F4D49', { seed: 2 });
    // janela com lua
    wash(rr(1180, 60, 300, 360, 8), '#3B3A37', { seed: 3 }); wash(rect(1200, 80, 260, 320), '#1E1D1B', { seed: 4, edge: .2 });
    wash(ell(1400, 160, 36, 36), '#E2DFD6', { seed: 5, edge: 0 }); wash(ell(1414, 150, 30, 30), '#1E1D1B', { seed: 6, edge: 0, line: false });
    wash(rect(1325, 80, 10, 320), '#3B3A37', { seed: 7 }); wash(rect(1200, 236, 260, 10), '#3B3A37', { seed: 8 });
    // armários
    for (let i = 0; i < 4; i++) { const x = -640 + i * 150; wash(rect(x, 300, 140, 700), '#5A5853', { seed: 10 + i, edge: .15 }); raw(); g.fillStyle = 'rgba(20,18,16,.5)'; for (let j = 0; j < 5; j++) g.fillRect(x + 30, 340 + j * 14, 80, 6); wash(ell(x + 120, 640, 8, 8), '#C8C5BC', { seed: 20 + i, edge: 0 }); }
    // quadro de avisos "HORÁRIOS"
    wash(rr(740, 80, 300, 220, 6), '#4F4D49', { seed: 30 }); wash(rr(756, 96, 268, 188, 4), '#A9A69E', { seed: 31, edge: .1 });
    raw(); g.fillStyle = '#0E0D0C'; g.font = '30px Limelight'; g.textAlign = 'center'; g.fillText('HORÁRIOS', 890, 140);
    g.font = '24px "IM Fell English SC"'; ['05:30  ALVORADA', '06:00  FORMATURA', '07:00  AULAS', '22:00  SILÊNCIO'].forEach((s, i) => g.fillText(s, 890, 180 + i * 30));
    // piso
    wash(rect(X0 - 10, FLOOR, W + 20, 710), '#5A5853', { line: false, seed: 40, edge: 0 });
    raw(); for (let r = 0; r < 12; r++) { const y = FLOOR + r * r * 6 + r * 34; g.strokeStyle = 'rgba(20,18,16,.3)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X0, y); g.lineTo(X1, y); g.stroke(); }
    wash(rect(X0 - 10, FLOOR - 8, W + 20, 14), '#2A2927', { seed: 41, edge: 0 });
  });
  return bg;
}
