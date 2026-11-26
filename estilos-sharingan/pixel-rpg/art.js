// art.js — personagens e objetos desenhados em código (rig simples + contorno de 1 px)
import { C, T, FB, sprite, sprFromRows, bayer, clamp } from './px.js';

// disco com 3 tons de luz vinda do alto-esquerda
export function shadedDisc(fb, cx, cy, r, L, M, D, rx = r, ry = r) {
  cx = Math.round(cx); cy = Math.round(cy);
  for (let y = -Math.ceil(ry); y <= ry; y++) for (let x = -Math.ceil(rx); x <= rx; x++) {
    const nx = x / (rx + .5), ny = y / (ry + .5), d = nx * nx + ny * ny; if (d > 1) continue;
    const dot = -nx * .62 - ny * .74 + .15;
    fb.px(cx + x, cy + y, dot > .55 ? L : dot < -.25 ? D : M);
  }
}

// ——— Narrador (herói / narrador) ———
// p: {walk: 0..3, arms: 'down'|'up'|'cast'|'point'|'thumb'|'wave', blink, nod}
export function clown(p = {}) {
  return sprite(32, 42, s => {
    const step = [0, 1, 0, -1][(p.walk ?? 0) & 3], bob = Math.abs(step) ? 0 : 0;
    const by = 2 + (p.breath ? 1 : 0) + bob;           // deslocamento do corpo (respiração)
    // braço de trás
    const arm = (sx, sy, hx, hy, c, glove) => { s.thick(sx, sy, hx, hy, 1, c); s.disc(hx, hy, 1.5, glove); };
    const A = { down: [[13, 21, 11, 29], [19, 21, 21, 29]], up: [[13, 21, 10, 8], [19, 21, 22, 8]], cast: [[13, 21, 12, 28], [19, 21, 28, 17]],
      point: [[13, 21, 11, 29], [19, 21, 28, 15]], thumb: [[13, 21, 11, 29], [19, 21, 26, 26]], wave: [[13, 21, 11, 29], [19, 21, 25, 9]] }[p.arms || 'down'];
    arm(A[0][0], A[0][1] + by, A[0][2], A[0][3] + by, C.night, C.silver);
    // pernas + sapatos grandes
    s.thick(15, 30 + by, 14 + step * 2, 38, 1, C.dslate); s.thick(17, 30 + by, 18 - step * 2, 38, 1, C.night);
    s.ell(15 + step * 2, 39, 3, 1.4, C.red); s.ell(19 - step * 2, 39, 3, 1.4, C.crimson);
    // tronco: terno escuro com losangos carmim
    shadedDisc(s, 16, 25 + by, 6, C.dslate, C.night, C.ink, 5, 6);
    s.px(16, 22 + by, C.crimson); s.px(15, 25 + by, C.red); s.px(17, 25 + by, C.red); s.px(16, 24 + by, C.crimson); s.px(16, 26 + by, C.crimson); s.px(16, 28 + by, C.crimson);
    // gola de babado
    for (let x = 9; x <= 23; x++) s.px(x, 19 + by + ((x & 1) ? 1 : 0), (x & 1) ? C.silver : C.white);
    s.hline(10, 22, 18 + by, C.white);
    // cabeça
    const hy = 13 + by + (p.nod ? 1 : 0);
    shadedDisc(s, 16, hy, 4.6, C.white, C.white, C.silver);
    s.px(19, hy - 1, p.blink ? C.silver : C.ink);                 // olho
    s.px(19, hy + 1, C.crimson); s.px(19, hy + 2, C.crimson);      // lágrima-losango
    s.px(21, hy, C.red); s.px(21, hy + 1, C.red); s.px(22, hy, C.hot);   // nariz
    s.px(18, hy + 3, C.crimson); s.px(19, hy + 3, C.crimson);
    // cartola
    s.rect(11, hy - 7 - 5, 10, 8, C.night); s.vline(12, hy - 12, hy - 6, C.dslate); s.rect(11, hy - 6, 10, 1, C.crimson);
    s.rect(9, hy - 4, 15, 1, C.night);
    // braço da frente
    arm(A[1][0], A[1][1] + by, A[1][2], A[1][3] + by, C.dslate, C.white);
  });
}

// ——— Retrato 32×32 do Narrador (falando / sorrindo) ———
export function portrait(o = {}) {
  return sprite(32, 32, s => {
    // gola
    for (let x = 3; x <= 28; x++) { s.px(x, 29 + ((x & 1) ? 1 : 0), (x & 1) ? C.silver : C.white); s.px(x, 30 + ((x & 1) ? 0 : 1), C.white); }
    s.rect(4, 31, 24, 1, C.white);
    // rosto
    shadedDisc(s, 16, 18, 9, C.white, C.white, C.silver, 9, 10);
    // cartola
    s.rect(7, 0, 18, 8, C.night); s.rect(9, 0, 2, 7, C.dslate); s.rect(7, 6, 18, 2, C.crimson); s.rect(3, 8, 26, 2, C.night); s.hline(4, 27, 8, C.dslate);
    // sobrancelhas, olhos e losangos
    const bl = o.blink;
    s.hline(10, 13, 13, C.ink); s.hline(19, 22, 13, C.ink); if (o.raise) { s.px(10, 12, C.ink); s.px(22, 12, C.ink); }
    if (bl) { s.hline(11, 13, 16, C.ink); s.hline(19, 21, 16, C.ink); }
    else { s.rect(11, 15, 2, 3, C.ink); s.rect(20, 15, 2, 3, C.ink); s.px(11, 15, C.white); s.px(20, 15, C.white); }
    for (const ex of [11.5, 20.5]) { s.px(Math.floor(ex), 19, C.crimson); s.px(Math.floor(ex) + 1, 19, C.crimson); s.px(Math.floor(ex), 20, C.crimson); s.px(Math.floor(ex) + 1, 20, C.crimson); s.px(Math.floor(ex), 21, C.red); }
    // nariz
    shadedDisc(s, 16, 21, 2.2, C.pink, C.red, C.crimson);
    // boca
    if (o.talk) { s.ell(16, 25, 3, 1.6, C.ink); s.px(16, 26, C.red); s.px(15, 26, C.red); s.hline(14, 18, 24, C.crimson); }
    else { s.hline(13, 19, 25, C.crimson); s.px(12, 24, C.crimson); s.px(20, 24, C.crimson); if (o.smile) { s.px(11, 23, C.crimson); s.px(21, 23, C.crimson); } }
  });
}

// ——— Mascote (roxo protegido + ouro) ———
// g: {pose: 'cross'|'cast'|'snap'|'bow', t, tail (0..1 tamanho da cauda de fumaça), glow}
export function sharingan(g = {}) {
  const t = g.t || 0, f = Math.floor(t * 8);
  return sprite(64, 84, s => {
    const bow = g.pose === 'bow' ? 4 : 0;
    // cauda de fumaça em espiral até embaixo
    const tl = g.tail ?? 1;
    for (let i = 0; i <= 24; i++) {
      const u = i / 24; if (u > tl) break;
      const x = 32 + Math.sin(u * 5 + f * .5) * (3 + u * 5) * (1 - u * .3), y = 48 + u * 33, r = 6.5 - u * 4.5;
      shadedDisc(s, x, y, r, C.gL, C.gM, C.gD);
    }
    // tronco em V
    for (let y = 24; y <= 49; y++) {
      const u = (y - 24) / 25, hw = 12 - u * 6.5;
      for (let x = -hw; x <= hw; x++) { const nx = x / hw; s.px(32 + x, y + bow, nx < -.45 ? C.gL : nx > .5 ? C.gD : C.gM); }
    }
    s.hline(26, 38, 44 + bow, C.au); s.hline(27, 37, 45 + bow, C.auD);      // faixa dourada
    // cabeça
    const hy = 15 + bow * 2;
    shadedDisc(s, 32, hy, 7.5, C.gL, C.gM, C.gD, 7, 8);
    // orelhas + brincos
    s.disc(24.5, hy + 1, 1.6, C.gM); s.disc(39.5, hy + 1, 1.6, C.gD); s.px(24, hy + 4, C.au); s.px(40, hy + 4, C.auL);
    // coque com argola de ouro
    s.disc(32, hy - 9, 2.4, C.night); s.hline(30, 34, hy - 7, C.au); s.px(32, hy - 12, C.night); s.px(33, hy - 13, C.night);
    // olhos (fendas brilhantes) e sorriso
    const shut = g.pose === 'bow' || (Math.floor(t * 1.3) % 5 === 0 && (t * 1.3) % 1 < .12);
    if (shut) { s.hline(27, 30, hy, C.ink); s.hline(34, 37, hy, C.ink); }
    else { s.hline(27, 30, hy, C.gW); s.hline(34, 37, hy, C.gW); s.px(29, hy, C.ink); s.px(35, hy, C.ink); }
    s.line(27, hy - 3, 30, hy - 2, C.ink); s.line(37, hy - 3, 34, hy - 2, C.ink);
    s.hline(29, 35, hy + 4, C.gD); s.px(28, hy + 3, C.gD); s.px(36, hy + 3, C.gD);
    s.hline(30, 34, hy + 6, C.night); s.px(32, hy + 7, C.night);         // cavanhaque
    // braços
    const arm = (sx, sy, ex, ey, hx, hy2, sh) => { s.thick(sx, sy, ex, ey, 2.4, sh); s.thick(ex, ey, hx, hy2, 2, sh); s.disc((ex + hx) / 2, (ey + hy2) / 2, 2.6, C.au); s.disc(hx, hy2, 2.2, C.gL); };
    const sy = 27 + bow;
    if (g.pose === 'cast') { arm(21, sy, 13, 18, 10, 6 - (f & 1), C.gM); arm(43, sy, 51, 18, 54, 6 - ((f + 1) & 1), C.gD); }
    else if (g.pose === 'snap') { arm(21, sy, 15, 36, 22, 42, C.gM); arm(43, sy, 52, 24, 50, 12, C.gD); }
    else if (g.pose === 'bow') { arm(21, sy, 17, 38, 26, 44, C.gM); arm(43, sy, 50, 32, 58, 24, C.gD); }
    else { arm(21, sy, 18, 37, 40, 36, C.gM); arm(43, sy, 46, 37, 25, 34, C.gD); s.hline(26, 38, 35 + bow, C.gD); }
  });
}

// ——— Lâmpada (ouro protegido) ———
export const LAMP = sprFromRows([
  '......kk.........',
  '.....kLLk........',
  '....kkLakk.......',
  '..kkLLaaaakkk...kk',
  '.kLLaaaaaaaaakkkLk',
  'kLkLaaaaaaaaaaaak.',
  'kakkaaaaaaaaaadk..',
  '.k..kdaaaaaaddk...',
  '.....kkdddddkk....',
  '.......kaaak......',
  '.....kkdddddkk....',
], { k: C.ink, L: C.auL, a: C.au, d: C.auD });

// ——— Inimigo: claquete amassada "RESULTADO RUIM" ———
export function badClap(t = 0, hurt = false) {
  const f = Math.floor(t * 6), open = [2, 6, 3, 7][f & 3];
  return sprite(52, 54, s => {
    const body = hurt ? C.white : C.silver, dark = hurt ? C.silver : C.steel;
    // corpo (tábua torta)
    for (let y = 18; y <= 44; y++) { const sk = Math.round((y - 18) * .15); for (let x = 8 + sk; x <= 42 + sk - ((y * 7) % 5 === 0 ? 1 : 0); x++) s.px(x, y, (x + y * 3) % 11 === 0 ? dark : body); }
    s.line(12, 26, 22, 30, dark); s.line(30, 40, 40, 33, dark); s.line(18, 41, 24, 36, dark);   // vincos
    // claquete (abre e fecha)
    const ang = -open * .05;
    for (let i = 0; i < 36; i++) for (let j = 0; j < 6; j++) {
      const x = 8 + i * Math.cos(ang) - j * Math.sin(ang), y = 17 - j + i * Math.sin(ang) * 1.0 - (i * open) / 40;
      s.px(x, y, ((i + j) >> 2) & 1 ? C.ink : C.white);
    }
    for (let i = 0; i < 36; i++) s.px(8 + i, 18, ((i >> 2) & 1) ? C.white : C.ink);
    // olhos bravos e boca serrilhada
    s.line(14, 24, 21, 27, C.ink); s.line(36, 24, 29, 27, C.ink);
    s.disc(18, 29, 1.6, C.hot); s.disc(32, 29, 1.6, C.hot); s.px(18, 29, C.white); s.px(32, 29, C.white);
    for (let x = 14; x <= 36; x++) s.px(x, 37 + ((x >> 1) & 1), C.ink);
    for (let x = 15; x <= 35; x += 4) { s.px(x, 36, C.white); }
    // perninhas
    s.thick(16, 45, 14, 51, 1, C.ink); s.thick(34, 45, 37, 51, 1, C.ink); s.hline(11, 16, 52, C.ink); s.hline(35, 41, 52, C.ink);
  });
}

// ——— Baú ———
export function chest(open = 0, glow = false) {
  return sprite(24, 22, s => {
    s.rect(2, 10, 20, 10, C.brown); s.rect(2, 10, 20, 2, C.clay); s.rect(2, 18, 20, 2, C.dbrown);
    s.vline(6, 10, 19, C.au); s.vline(17, 10, 19, C.au); s.rect(10, 12, 4, 4, C.auL); s.px(11, 14, C.ink);
    if (open < .5) { s.rect(2, 4, 20, 6, C.clay); s.rect(3, 3, 18, 1, C.clay); s.hline(3, 20, 4, C.sand); s.vline(6, 3, 9, C.au); s.vline(17, 3, 9, C.au); }
    else { s.rect(2, 1, 20, 3, C.dbrown); s.hline(2, 21, 1, C.clay); s.rect(3, 4, 18, 6, glow ? C.gW : C.ink); if (glow) s.rect(5, 5, 14, 4, C.auL); }
  });
}

// ——— Ícones de item ———
export const ICON = {
  thumb: () => sprite(18, 14, s => { s.rect(1, 1, 16, 12, C.white); s.rect(2, 2, 14, 10, C.crimson); s.gradV(2, 2, 14, 10, [C.red, C.crimson, C.plum]); s.disc(6, 7, 2.5, C.white); s.px(5, 6, C.ink); s.px(7, 6, C.ink); s.px(6, 8, C.red); s.rect(10, 4, 5, 2, C.yellow); s.rect(10, 7, 4, 2, C.white); }),
  title: () => sprite(18, 14, s => { s.rect(2, 2, 14, 10, C.sand); s.rect(1, 1, 2, 12, C.tan); s.rect(15, 1, 2, 12, C.tan); s.rect(5, 4, 8, 2, C.ink); s.rect(8, 6, 2, 4, C.ink); }),
  desc: () => sprite(18, 14, s => { s.rect(1, 1, 16, 12, C.plum); s.rect(2, 2, 14, 10, C.white); s.vline(9, 2, 11, C.silver); for (const y of [4, 6, 8, 10]) { s.hline(3, 7, y, C.steel); s.hline(11, 15, y, C.steel); } }),
};

// ——— Carta (DM) com selo roxo ———
export function letter(open = 0) {
  return sprite(34, 24, s => {
    s.rect(1, 3, 32, 20, C.white); s.rect(1, 19, 32, 4, C.silver);
    s.line(1, 3, 17, 14, C.silver); s.line(33, 3, 17, 14, C.silver);
    if (open < .5) { s.line(1, 3, 17, 13, C.steel); s.line(32, 3, 17, 13, C.steel); s.disc(17, 13, 3, C.gM); s.px(16, 12, C.gL); s.px(17, 13, C.gW); }
  });
}

// ——— Plateia em silhueta ———
export function crowd(fb, y0, t, seed = 0, cols = [C.ink, C.night]) {
  for (let i = 0; i < 12; i++) {
    const x = -6 + i * 17 + ((i * 7 + seed) % 5), y = y0 + ((i * 3) % 4) + (Math.floor(t * 2 + i) % 7 === 0 ? -1 : 0), c = cols[i & 1];
    fb.ell(x, y + 12, 9, 7, c); fb.disc(x, y, 5, c);
    if (i % 4 === 1) { fb.rect(x - 4, y - 9, 8, 5, c); fb.hline(x - 6, x + 6, y - 4, c); }       // cartola
    if (i % 4 === 3) { fb.disc(x - 4, y - 4, 2, c); fb.disc(x + 4, y - 4, 2, c); }                 // laços/cabelo
  }
}
// balão com "?" ou "!" sobre a plateia
export function bubble(fb, x, y, ch, pop = 1) {
  if (pop <= 0) return; const r = pop < 1 ? 2 : 0;
  fb.rect(x - 4 + r, y - 5 + r, 9 - r * 2, 10 - r * 2, C.white); fb.hline(x - 3, x + 3, y - 6 + r, C.white); fb.hline(x - 3, x + 3, y + 5 - r, C.white);
  fb.px(x - 1, y + 6, C.white); fb.px(x - 2, y + 7, C.white);
  if (pop >= 1) {
    if (ch === '?') { fb.hline(x - 1, x + 1, y - 3, C.ink); fb.px(x + 2, y - 2, C.ink); fb.px(x + 1, y - 1, C.ink); fb.px(x, y, C.ink); fb.px(x, y + 2, C.ink); }
    else { fb.vline(x, y - 3, y, C.crimson); fb.px(x, y + 2, C.crimson); }
  }
}
