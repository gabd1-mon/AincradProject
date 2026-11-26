// bgfeb.js — cenários da campanha da Itália (inverno 1944–45), desenhados a partir de fotos reais
// (refs/: Monte Castelo com a torre no cume, casa de pedra dos Apeninos, árvores secas, neve).
import * as T from './toon.js';
import { wash, withCanvas, makeBG, FLOOR } from './bg.js';
import { C } from './style.js';
import { mulberry, TAU, lerp } from '/core/lib.js';
const { ell, arc, rr, rect, spline } = T;

function bareTree(g, x, y, h, seed, col = '#3B342C') {
  const rnd = mulberry(seed);
  const br = (x0, y0, a, len, w, d) => {
    if (d > 4 || len < 8) return;
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 + (rnd() - .5) * len * .3, (y0 + y1) / 2, x1, y1); g.stroke();
    const n = d < 1 ? 3 : 2;
    for (let i = 0; i < n; i++) br(x1, y1, a + (rnd() - .5) * 1.3, len * (.55 + rnd() * .2), w * .62, d + 1);
  };
  br(x, y, -Math.PI / 2 + (rnd() - .5) * .2, h * .45, Math.max(3, h * .045), 0);
}

// ——— Monte Castelo no inverno: céu, serras, o morro com a torre no cume, casa de pedra, neve, trincheira ———
export function paintMonte(o = {}) {
  const X0 = -900, X1 = 2000, Y0 = -900, Y1 = 1900, bg = makeBG(X0, Y0, X1, Y1, 1.1), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    // céu em faixas (aguada)
    const sky = o.night ? ['#232A3B', '#2C3448', '#36405A', '#414C66', '#4D5873'] : ['#93A9BA', '#A3B6C4', '#B4C3CD', '#C5D0D5', '#D6DCDB'];
    sky.forEach((c, i) => wash(rect(X0 - 10, Y0 + i * 240, W + 20, 250), c, { line: false, seed: 1 + i, edge: 0 }));
    // nuvens de inverno
    for (const [cx, cy, s] of [[-500, -560, 1.3], [300, -700, 1], [1100, -560, 1.4], [1750, -680, 1.1]]) for (const [dx, dy, r] of [[-90, 20, 70], [-20, -20, 95], [70, 0, 80], [140, 30, 55]]) wash(ell(cx + dx * s, cy + dy * s, r * s, r * .7 * s), o.night ? '#58617A' : '#E6E9E6', { seed: cx + dx, edge: .05, lw: 2.4 });
    // serra distante
    wash(spline([[X0 - 20, 260], [-600, 40], [-350, 120], [-60, -40], [250, 90], [600, 0], [950, 110], [1300, -20], [1650, 80], [X1 + 20, 10], [X1 + 20, 520], [X0 - 20, 520]], true, 6), C.mountFar, { seed: 30, edge: .1, lw: 2.4 });
    // MONTE CASTELO (morro grande à direita do centro), com neve na crista e a torrezinha no cume
    const mx = 760, my = -250;
    wash(spline([[-300, 620], [0, 420], [300, 200], [520, 20], [640, -120], [mx - 40, my + 30], [mx + 60, my + 20], [900, -110], [1060, -60], [1250, 40], [1500, 220], [1800, 420], [1900, 700], [-300, 700]], true, 7), C.mount, { seed: 40, edge: .22 });
    wash(spline([[560, -40], [640, -120], [mx - 40, my + 34], [mx + 60, my + 24], [900, -106], [1060, -56], [1150, 0], [1040, -10], [960, -50], [880, -30], [800, -80], [720, -30], [640, -10]], true, 6), C.snow, { seed: 41, edge: .06, lw: 2.4 });
    // sombras/ravinas
    raw(); g.strokeStyle = 'rgba(40,46,52,.35)'; g.lineWidth = 5; for (const [a, b, c2, d] of [[700, -60, 560, 300], [840, -40, 980, 280], [620, 120, 420, 420], [1000, 140, 1220, 420]]) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c2) / 2 + 30, (b + d) / 2, c2, d); g.stroke(); }
    // torre/ruína no cume (como na foto do assalto)
    wash(rect(mx - 22, my - 70, 44, 90), C.stone, { seed: 42, lw: 2.4 }); wash([[mx - 30, my - 70], [mx + 30, my - 70], [mx, my - 104]], C.roof, { seed: 43, lw: 2.2 });
    wash(rect(mx + 20, my - 20, 50, 40), C.stoneD, { seed: 44, lw: 2.2 });
    // morros médios com neve
    wash(spline([[X0 - 20, 520], [-500, 380], [-200, 460], [150, 400], [500, 520], [900, 470], [1300, 540], [1650, 470], [X1 + 20, 520], [X1 + 20, 900], [X0 - 20, 900]], true, 6), '#C3CCD2', { seed: 50, edge: .12, lw: 2.6 });
    // fileira de árvores secas no meio
    raw(); const rnd = mulberry(7); for (let i = 0; i < 26; i++) { const x = X0 + 40 + i * (W / 26) + rnd() * 40, y = 520 + Math.sin(i) * 30; bareTree(g, x, y, 110 + rnd() * 90, 100 + i, 'rgba(55,50,44,.75)'); }
    // casa de pedra dos Apeninos (esquerda), telhado de telha meio quebrado
    const hx = -420, hb = 900;
    wash(rect(hx - 210, hb - 330, 420, 330), C.stone, { seed: 60, edge: .2 });
    raw(); const r2 = mulberry(11); for (let yy = hb - 320; yy < hb; yy += 34) for (let xx = hx - 210 + ((yy / 34) % 2) * 20; xx < hx + 200; xx += 46 + r2() * 14) { g.strokeStyle = 'rgba(60,54,46,.45)'; g.lineWidth = 2; g.beginPath(); g.roundRect(xx, yy, 40 + r2() * 10, 28, 6); g.stroke(); }
    wash([[hx - 240, hb - 330], [hx + 240, hb - 330], [hx + 140, hb - 450], [hx - 30, hb - 450], [hx - 60, hb - 400], [hx - 140, hb - 450]], C.roof, { seed: 61 });
    raw(); for (let x = hx - 220; x < hx + 230; x += 24) { g.strokeStyle = 'rgba(70,30,20,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, hb - 332); g.lineTo(x + 10, hb - 440); g.stroke(); }
    wash(spline([[hx - 240, hb - 336], [hx - 100, hb - 360], [hx + 60, hb - 352], [hx + 240, hb - 336], [hx + 120, hb - 326], [hx - 120, hb - 326]], true, 5), C.snow, { seed: 62, edge: 0, lw: 2 });
    wash(rr(hx - 150, hb - 260, 80, 100, 8), '#2E2A26', { seed: 63 }); wash(rr(hx + 60, hb - 260, 80, 100, 8), '#2E2A26', { seed: 64 });
    wash(rr(hx - 40, hb - 180, 90, 180, 10), '#4A3426', { seed: 65 });
    // chão de neve (onde os personagens pisam), montes de neve e marcas de bota
    wash(spline([[X0 - 20, 880], [-300, 860], [200, 900], [700, 870], [1200, 905], [X1 + 20, 870], [X1 + 20, Y1 + 20], [X0 - 20, Y1 + 20]], true, 6), C.snow, { line: true, seed: 70, edge: .05, lw: 2.6 });
    raw(); const r3 = mulberry(21); for (let i = 0; i < 160; i++) { const x = X0 + r3() * W, y = 920 + r3() * (Y1 - 920); g.fillStyle = 'rgba(120,140,160,.16)'; g.beginPath(); g.ellipse(x, y, 30 + r3() * 90, 6 + r3() * 10, 0, 0, TAU); g.fill(); }
    // trincheira de sacos de areia (à direita, primeiro plano médio)
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) wash(rr(1180 + i * 92 + r * 46, 930 - r * 52, 96, 56, 24), r ? '#B9A982' : '#A89870', { seed: 80 + r * 10 + i, edge: .14, lw: 2.4 });
    raw(); for (let i = 0; i < 6; i++) bareTree(g, -820 + i * 520 + (i % 2) * 140, 1000 + (i % 3) * 30, 300 + (i % 2) * 120, 300 + i, '#3A332B');
    // cerca de madeira tombada
    for (let i = 0; i < 5; i++) wash(rect(80 + i * 70, 860 - (i % 2) * 8, 16, 120), C.woodD, { seed: 90 + i, lw: 2 });
    wash([[60, 890], [420, 870], [420, 884], [60, 904]], C.wood, { seed: 96, lw: 2 });
  });
  return bg;
}

// ——— RIO 1940: Pão de Açúcar e Corcovado (silhuetas das fotos), mar, calçadão de ondas de Copacabana, coqueiros ———
export function paintRio() {
  const X0 = -900, X1 = 2000, Y0 = -900, Y1 = 1900, bg = makeBG(X0, Y0, X1, Y1, 1.1), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    ['#9DC3D6', '#AECDDC', '#BFD7E1', '#D0E0E5', '#E1E9E8'].forEach((c, i) => wash(rect(X0 - 10, Y0 + i * 260, W + 20, 270), c, { line: false, seed: 1 + i, edge: 0 }));
    wash(ell(1500, -500, 110, 110), '#F6E7B0', { seed: 9, edge: 0, lw: 2.4 });
    for (const [cx, cy, s] of [[-400, -600, 1.2], [500, -700, 1], [1200, -620, .9]]) for (const [dx, dy, r] of [[-90, 20, 70], [-20, -20, 95], [70, 0, 80], [140, 30, 55]]) wash(ell(cx + dx * s, cy + dy * s, r * s, r * .7 * s), '#F4F3EE', { seed: cx + dx, edge: .05, lw: 2.4 });
    // Corcovado (à esquerda, com o Cristo pequenininho) e Pão de Açúcar (à direita) + Morro da Urca
    wash(spline([[X0 - 20, 420], [-700, 200], [-560, -40], [-470, -260], [-430, -300], [-380, -250], [-300, 0], [-120, 260], [100, 420]], true, 6), '#5E7A6A', { seed: 20, edge: .2 });
    raw(); g.fillStyle = '#2A2927'; g.fillRect(-436, -360, 12, 60); g.fillRect(-462, -344, 64, 10);
    wash(spline([[700, 430], [820, 200], [900, 60], [980, -120], [1060, -230], [1150, -240], [1210, -120], [1260, 100], [1330, 300], [1420, 430]], true, 7), '#6F8676', { seed: 21, edge: .22 });
    wash(spline([[380, 430], [460, 260], [560, 200], [660, 230], [760, 330], [820, 430]], true, 6), '#5E7A6A', { seed: 22, edge: .2 });
    raw(); g.strokeStyle = '#2A2927'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(620, 210); g.lineTo(1080, -226); g.stroke(); g.fillStyle = '#B5352A'; g.fillRect(840, -14, 22, 16);
    // mar
    wash(rect(X0 - 10, 420, W + 20, 260), '#5E8FA6', { line: false, seed: 30, edge: 0 });
    raw(); for (let i = 0; i < 40; i++) { const x = X0 + (i * 137) % W, y = 450 + (i * 53) % 200; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30, y - 10, x + 60, y); g.stroke(); }
    // areia
    wash(spline([[X0 - 20, 680], [0, 660], [900, 690], [X1 + 20, 670], [X1 + 20, 900], [X0 - 20, 900]], true, 5), '#E9D9A8', { seed: 31, edge: .08 });
    // calçadão de ondas (Copacabana) — chão onde pisam
    wash(rect(X0 - 10, 880, W + 20, Y1 - 870), '#F1EEE6', { line: false, seed: 32, edge: 0 });
    raw(); g.fillStyle = '#2A2927';
    for (let row = 0; row < 14; row++) { const y = 900 + row * 70; g.beginPath(); g.moveTo(X0, y); for (let x = X0; x <= X1; x += 20) g.lineTo(x, y + Math.sin((x + row * 60) * .012) * 22); for (let x = X1; x >= X0; x -= 20) g.lineTo(x, y + 26 + Math.sin((x + row * 60) * .012) * 22); g.closePath(); if (row % 2 === 0) g.fill(); }
    wash(rect(X0 - 10, 868, W + 20, 18), '#8C8981', { seed: 33, edge: 0 });
    // coqueiros
    for (const [cx, h] of [[-650, 520], [1500, 600], [1800, 460]]) {
      raw(); g.strokeStyle = '#5A4632'; g.lineWidth = 26; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, 880); g.quadraticCurveTo(cx + 60, 880 - h * .5, cx + 30, 880 - h); g.stroke();
      for (let i = 0; i < 7; i++) { const a = -Math.PI + i * Math.PI / 6 + .1; wash(spline([[cx + 30, 880 - h], [cx + 30 + Math.cos(a) * 120, 880 - h + Math.sin(a) * 60 - 20], [cx + 30 + Math.cos(a) * 220, 880 - h + Math.sin(a) * 40 + 60], [cx + 30 + Math.cos(a) * 120, 880 - h + Math.sin(a) * 60 + 10]], true, 5), '#4F7A48', { seed: cx + i, edge: .1, lw: 2.4 }); }
    }
  });
  return bg;
}

// ——— QUARTEL no Brasil (1943): muro, alojamentos, mastro, campo de terra ———
export function paintQuartel() {
  const X0 = -900, X1 = 2000, Y0 = -900, Y1 = 1900, bg = makeBG(X0, Y0, X1, Y1, 1.1), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    ['#A9C4D2', '#B8CED8', '#C8D8DE', '#D8E2E3', '#E6EBE8'].forEach((c, i) => wash(rect(X0 - 10, Y0 + i * 300, W + 20, 310), c, { line: false, seed: 1 + i, edge: 0 }));
    wash(spline([[X0 - 20, 420], [-400, 250], [100, 330], [600, 220], [1100, 320], [1600, 240], [X1 + 20, 330], [X1 + 20, 600], [X0 - 20, 600]], true, 6), '#7E9A7E', { seed: 5, edge: .15 });
    for (let i = 0; i < 3; i++) { const bx = -700 + i * 900;
      wash([[bx - 30, 420], [bx + 630, 420], [bx + 560, 300], [bx + 40, 300]], C.roof, { seed: 10 + i });
      wash(rect(bx, 420, 600, 300), '#EDE6D2', { seed: 20 + i, edge: .12 });
      for (let j = 0; j < 5; j++) wash(rr(bx + 40 + j * 112, 480, 64, 90, 6), '#4F4D49', { seed: 30 + i * 9 + j, lw: 2.2 });
      wash(rect(bx, 690, 600, 30), '#B5A88A', { seed: 40 + i, edge: 0 }); }
    raw(); g.fillStyle = '#2A2927'; g.font = '44px Limelight'; g.textAlign = 'center'; g.fillText('QUARTEL — 1943', 0 + 300 - 400 + 300, 400);
    wash(rect(X0 - 10, 720, W + 20, Y1 - 710), '#C9B48A', { line: false, seed: 50, edge: 0 });
    raw(); const rnd = mulberry(4); for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(90,70,40,.18)'; g.beginPath(); g.ellipse(X0 + rnd() * W, 740 + rnd() * (Y1 - 740), 10 + rnd() * 40, 3 + rnd() * 6, 0, 0, TAU); g.fill(); }
  });
  return bg;
}

// ——— VILA ITALIANA hoje: praça de pedra, casas coloridas de pedra, campanário, bandeirinhas ———
export function paintVila() {
  const X0 = -900, X1 = 2000, Y0 = -900, Y1 = 1900, bg = makeBG(X0, Y0, X1, Y1, 1.1), W = X1 - X0;
  withCanvas(bg, (g, raw) => {
    ['#A4C0D4', '#B3CBDA', '#C3D5DF', '#D3DFE3', '#E3E9E7'].forEach((c, i) => wash(rect(X0 - 10, Y0 + i * 260, W + 20, 270), c, { line: false, seed: 1 + i, edge: 0 }));
    wash(spline([[X0 - 20, 300], [-300, 80], [300, 160], [800, 40], [1400, 150], [X1 + 20, 60], [X1 + 20, 500], [X0 - 20, 500]], true, 6), '#8FA58A', { seed: 4, edge: .15 });
    // campanário
    wash(rect(820, -420, 160, 860), C.stone, { seed: 6, edge: .2 }); wash([[800, -420], [1000, -420], [900, -560]], C.roof, { seed: 7 });
    wash(rr(860, -360, 80, 110, 40), '#2E2A26', { seed: 8 }); raw(); g.fillStyle = '#C9A44A'; g.beginPath(); g.arc(900, -300, 22, 0, TAU); g.fill();
    // casas
    const cols = ['#D9B48C', '#E2CDA4', '#C99A78', '#DCC7A0', '#CDB089', '#E0BC8E'];
    for (let i = 0; i < 6; i++) { const hx = -880 + i * 480, hh = 520 + (i % 3) * 90, hw = 440;
      if (i === 3) continue;
      wash(rect(hx, 860 - hh, hw, hh), cols[i], { seed: 20 + i, edge: .16 });
      wash([[hx - 20, 860 - hh], [hx + hw + 20, 860 - hh], [hx + hw - 30, 860 - hh - 70], [hx + 30, 860 - hh - 70]], C.roof, { seed: 30 + i });
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { wash(rr(hx + 50 + c * 130, 860 - hh + 60 + r * 150, 70, 100, 6), '#4A5A4A', { seed: 40 + i * 9 + r * 3 + c, lw: 2.2 }); }
      wash(rr(hx + hw / 2 - 50, 700, 100, 160, 40), '#5A3E2A', { seed: 70 + i }); }
    // bandeirinhas Itália–Brasil
    raw(); g.strokeStyle = '#2A2927'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-800, 120); g.quadraticCurveTo(450, 260, 1900, 120); g.stroke();
    for (let i = 0; i < 26; i++) { const u = i / 25, x = lerp(-800, 1900, u), y = lerp(120, 120, u) + 4 * 140 * u * (1 - u) * .5 * 2; const c = [['#2F8A3A', '#FCFBF7', '#B5352A'], ['#2F8A3A', '#E8B92E', '#2C4C8C']][i % 2][i % 3]; g.fillStyle = c; g.beginPath(); g.moveTo(x - 22, y); g.lineTo(x + 22, y); g.lineTo(x, y + 48); g.closePath(); g.fill(); g.stroke(); }
    // praça de pedra
    wash(rect(X0 - 10, 860, W + 20, Y1 - 850), '#B8AE9A', { line: false, seed: 90, edge: 0 });
    raw(); for (let r = 0; r < 16; r++) { const y = 870 + r * r * 4 + r * 30; for (let x = X0 + (r % 2) * 30; x < X1; x += 60 + r * 3) { g.strokeStyle = 'rgba(60,54,46,.35)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y + 10, 26 + r, 10 + r * 2, 0, 0, TAU); g.stroke(); } }
  });
  return bg;
}
