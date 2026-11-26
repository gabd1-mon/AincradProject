// scenes.js — cenários: lona do circo (com tilt), menu, picadeiro visto de cima, batalha, bastidores (paralaxe)
import { W, H, C, T, bayer, hash, clamp } from './px.js';
import { text, textW } from './font.js';

// Luz por passo de índice (sem alpha)
export const LIGHT = { [C.ink]: C.night, [C.night]: C.dslate, [C.dslate]: C.slate, [C.slate]: C.steel, [C.steel]: C.silver, [C.silver]: C.white,
  [C.crimson]: C.red, [C.red]: C.pink, [C.umber]: C.dbrown, [C.dbrown]: C.brown, [C.brown]: C.clay, [C.clay]: C.tan, [C.tan]: C.sand, [C.sand]: C.white,
  [C.plum]: C.rose, [C.rose]: C.pink, [C.rust]: C.clay, [C.amber]: C.yellow, [C.orange]: C.amber, [C.yellow]: C.white };
export const DARK = { [C.night]: C.ink, [C.dslate]: C.night, [C.slate]: C.dslate, [C.red]: C.crimson, [C.crimson]: C.umber, [C.brown]: C.dbrown, [C.dbrown]: C.umber,
  [C.clay]: C.brown, [C.tan]: C.clay, [C.sand]: C.tan, [C.white]: C.silver, [C.silver]: C.steel, [C.plum]: C.night, [C.rose]: C.plum, [C.steel]: C.slate };

// holofote: cone de luz em dither (50 % no miolo, 25 % na borda)
export function spotlight(fb, x0, y0, rTop, xb, yb, rBot, y1 = H) {
  for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, y1); y++) {
    const u = (y - y0) / (yb - y0), cx = x0 + (xb - x0) * u, r = rTop + (rBot - rTop) * u;
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++) {
      const e = Math.abs(x - cx) / r, th = e < .7 ? .5 : .25;
      if (bayer(x, y) < th) { const c = fb.get(x, y); if (LIGHT[c] !== undefined) fb.px(x, y, LIGHT[c]); }
    }
  }
}

// ——— A lona: mundo vertical de 480 px; cy = topo da câmera no mundo ———
export const TENT = { floor: 338, stageTop: 300 };
export function tent(fb, cy, t, o = {}) {
  cy = Math.round(cy);
  const AX = 90, AY = -30;
  for (let y = 0; y < H; y++) {
    const wy = y + cy;
    for (let x = 0; x < W; x++) {
      let c;
      if (wy < 232) {          // teto listrado (raios saindo do mastro)
        const a = Math.atan2(x - AX, wy - AY), k = Math.floor((a + 3.2) * 7.5);
        const shade = (wy - AY) / 260 + Math.abs(x - AX) / 300;
        c = (k & 1) ? (bayer(x, y) < shade - .55 ? C.umber : C.crimson) : (bayer(x, y) < shade - .5 ? C.ink : C.night);
        if (Math.abs(x - AX) <= 1 && wy < 60) c = C.dbrown;
      } else if (wy < TENT.stageTop) {   // cortina do fundo em pregas
        const fold = Math.sin(x * .45) * .5 + .5;
        c = bayer(x, y) < fold * .8 ? C.crimson : C.umber;
        if (wy < 240) c = (x >> 2) & 1 ? C.au : C.auD;          // sanefa dourada
        else if (wy < 246) c = ((x + (wy - 240)) % 8 < 4) ? C.crimson : C.red;
      } else if (wy < 380) {   // tablado
        const row = Math.floor((wy - TENT.stageTop) / 6);
        c = (wy - TENT.stageTop) % 6 === 0 ? C.umber : (row & 1 ? C.dbrown : C.brown);
        if (((x + row * 13) % 37) === 0) c = C.umber;
        if (wy >= 370) c = (Math.floor(x / 8) & 1) ? C.red : C.white;     // borda do picadeiro
        if (wy >= 374) c = C.crimson;
      } else c = bayer(x, y) < .3 ? C.night : C.ink;       // escuro da plateia
      fb.d[y * W + x] = c;
    }
  }
  // varais de luzes (catenárias)
  for (let k = 0; k < 4; k++) {
    const xa = -10 + k * 66, xb2 = xa + 66;
    for (let i = 0; i <= 66; i++) {
      const x = xa + i, u = i / 66, wy = 150 + k % 2 * 18 + Math.sin(u * Math.PI) * 22, y = wy - cy;
      fb.px(x, y, C.ink);
      if (i % 8 === 4) { const on = (Math.floor(t * 4) + i + k) % 3 !== 0 || o.allOn; fb.px(x, y + 1, on ? C.yellow : C.dbrown); fb.px(x, y + 2, on ? C.amber : C.umber); }
    }
  }
  // cortinas laterais (em primeiro plano)
  for (let y = 0; y < H; y++) {
    const wy = y + cy; if (wy < 200 || wy > 400) continue;
    const open = 22 + Math.max(0, (wy - 330)) * .25;
    for (let x = 0; x < W; x++) {
      const dx = x < W / 2 ? x : W - 1 - x; if (dx > open) continue;
      fb.d[y * W + x] = bayer(x, y) < (Math.sin(dx * .8) * .5 + .5) * .7 ? C.red : C.crimson;
      if (dx === Math.floor(open)) fb.d[y * W + x] = C.umber;
    }
    if (wy > 300 && wy < 306) { fb.px(18, y, C.au); fb.px(W - 19, y, C.au); }
  }
}
export function pedestal(fb, x, y) {   // y = topo
  fb.rect(x - 9, y, 18, 3, C.silver); fb.rect(x - 7, y + 3, 14, 16, C.steel); fb.vline(x - 5, y + 3, y + 18, C.silver); fb.vline(x + 5, y + 3, y + 18, C.slate);
  fb.rect(x - 10, y + 18, 20, 3, C.silver); fb.hline(x - 10, x + 9, y + 20, C.slate);
  for (const [a, b] of [[x - 10, y], [x - 11, y + 18]]) { fb.px(a, b, C.ink); }
}

// ——— Fundo de menu: losangos de arlequim rolando ———
export function menuBG(fb, t) {
  const o = Math.floor(t * 8);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x + o, Y = y + o, d = (Math.abs(((X % 24) + 24) % 24 - 12) + Math.abs(((Y % 24) + 24) % 24 - 12));
    fb.d[y * W + x] = d < 11 ? (((Math.floor(X / 24) + Math.floor(Y / 24)) & 1) ? C.night : C.ink) : (d < 12 ? C.plum : C.ink);
  }
}

// ——— Picadeiro visto de cima (overworld) ———
export function ringTop(fb, t, cx = 90, cy = 112, R = 62) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - cx, (y - cy) * 1.0); let c;
    if (d < R - 4) c = bayer(x, y) < .35 + hash(x >> 1, y >> 1) * .2 ? C.tan : C.sand;          // serragem
    else if (d < R) { const a = Math.atan2(y - cy, x - cx); c = (Math.floor((a + 4) * 8) & 1) ? C.red : C.white; }
    else if (d < R + 3) c = C.crimson;
    else { const row = Math.floor((d - R) / 7); c = (d - R) % 7 < 2 ? C.ink : (row & 1 ? C.night : C.dslate); if (row > 6) c = bayer(x, y) < .5 ? C.ink : C.night; }
    fb.d[y * W + x] = c;
  }
}

// ——— Batalha: coxia com cortina, chão e luz em cima de cada lado ———
export function battleBG(fb, t) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c;
    if (y < 132) { const fold = Math.sin(x * .5 + 1) * .5 + .5; c = bayer(x, y) < fold * .55 + y / 400 ? C.umber : C.crimson; if (y < 10) c = (x >> 2) & 1 ? C.au : C.auD; }
    else if (y < 206) { const row = Math.floor((y - 132) / 7); c = (y - 132) % 7 === 0 ? C.umber : (row & 1 ? C.dbrown : C.brown); }
    else c = bayer(x, y) < .25 ? C.night : C.ink;
    fb.d[y * W + x] = c;
  }
}

// ——— Bastidores: paralaxe em 3 camadas (camx em px de mundo) ———
export function backstage(fb, camx, t) {
  const far = Math.round(camx * .3), mid = Math.round(camx * .6), near = Math.round(camx);
  for (let y = 0; y < 206; y++) for (let x = 0; x < W; x++) {
    const X = x + far; let c = (Math.floor(X / 12) & 1) ? C.crimson : C.night;
    if (y > 120) c = bayer(x, y) < .5 ? DARK[c] ?? c : c;
    if (y >= 150) { const row = Math.floor((y - 150) / 8); c = (y - 150) % 8 === 0 ? C.umber : (row & 1 ? C.dbrown : C.brown); }
    fb.d[y * W + x] = c;
  }
  for (let y = 206; y < H; y++) for (let x = 0; x < W; x++) fb.d[y * W + x] = bayer(x, y) < .25 ? C.night : C.ink;
  // camada do meio: cartazes, caixotes, lanternas
  for (let k = -1; k < 8; k++) {
    const bx = k * 90 - mid;
    if (bx < -60 || bx > W + 10) continue;
    if (k % 2 === 0) {   // cartaz "FUJA DO CIRCO"
      fb.rect(bx + 6, 34, 46, 62, C.ink); fb.rect(bx + 8, 36, 42, 58, C.sand); fb.rect(bx + 10, 38, 38, 30, C.crimson);
      fb.disc(bx + 29, 52, 9, C.white); fb.px(bx + 26, 50, C.ink); fb.px(bx + 32, 50, C.ink); fb.px(bx + 29, 54, C.red); fb.disc(bx + 29, 54, 1.4, C.red);
      fb.rect(bx + 22, 40, 14, 4, C.night); fb.rect(bx + 20, 44, 18, 1, C.night);
      text(fb, 'FUJA DO', bx + 12, 72, C.crimson, null); text(fb, 'CIRCO', bx + 16, 82, C.ink, null);
    } else {             // caixotes + lanterna
      fb.rect(bx + 10, 118, 30, 32, C.brown); fb.rect(bx + 10, 118, 30, 2, C.clay); fb.line(bx + 10, 118, bx + 39, 149, C.dbrown); fb.line(bx + 39, 118, bx + 10, 149, C.dbrown);
      fb.rect(bx + 42, 128, 22, 22, C.dbrown); fb.rect(bx + 42, 128, 22, 2, C.brown);
      fb.vline(bx + 30, 0, 60, C.ink); const on = Math.floor(t * 6 + k) % 5 !== 0;
      fb.rect(bx + 27, 60, 7, 9, C.ink); fb.rect(bx + 28, 61, 5, 7, on ? C.amber : C.orange); fb.px(bx + 30, 63, C.yellow);
    }
  }
  // camada da frente: mastros e cordas
  for (let k = -1; k < 6; k++) {
    const bx = k * 140 - near + 60; if (bx < -10 || bx > W + 10) continue;
    fb.rect(bx, 0, 5, 206, C.ink); fb.vline(bx + 1, 0, 205, C.umber);
    for (let i = 0; i < 40; i++) fb.px(bx + 5 + i, 20 + Math.sin(i / 40 * Math.PI) * 14, C.tan);
  }
}
