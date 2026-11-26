// ui.js — janelas, caixa de diálogo (legenda), mensagem do topo, menus, mão-cursor, barras
import { W, H, C, T, bayer, sprFromRows, clamp } from './px.js';
import { text, textW, wrap } from './font.js';

// Janela 16-bit na pele do canal: borda tinta/branco/prata, fundo roxo-noite em dither
export function win(fb, x, y, w, h, skin = 'circo') {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  fb.rect(x + 2, y, w - 4, h, C.ink); fb.rect(x, y + 2, w, h - 4, C.ink); fb.rect(x + 1, y + 1, w - 2, h - 2, C.ink);
  fb.rect(x + 2, y + 1, w - 4, h - 2, C.white); fb.rect(x + 1, y + 2, w - 2, h - 4, C.white);
  fb.rect(x + 2, y + 2, w - 4, h - 4, C.silver);
  if (skin === 'ouro') fb.gradV(x + 3, y + 3, w - 6, h - 6, [C.crimson, C.umber, C.ink]);
  else fb.gradV(x + 3, y + 3, w - 6, h - 6, [C.plum, C.night, C.night, C.ink]);
  fb.hline(x + 3, x + w - 4, y + 3, skin === 'ouro' ? C.red : C.rose);
}

// Caixa de diálogo = legenda. o: {text, words:[{w,s,e}], t (tempo absoluto), portrait}
export const DLG = { x: 3, y: 206, w: 174, h: 47 };
export function dialog(fb, o) {
  const { x: X, y: Y, w: Wd, h: Hd } = DLG;
  win(fb, X, Y, Wd, Hd);
  let tx = X + 9;
  if (o.portrait) {
    const p = o.portrait, px = X + 5, py = Y + Math.round((Hd - p.h) / 2);
    fb.rect(px - 1, py - 1, p.w + 2, p.h + 2, C.ink); fb.gradV(px, py, p.w, p.h, [C.plum, C.night]);
    fb.blit(p, px, py); tx = px + p.w + 5;
  }
  // letras reveladas no ritmo das palavras faladas
  let n = 0; const s = o.text;
  { let pos = 0; for (const w of o.words) { const L = w.w.length; const f = clamp((o.t - w.s) / Math.max(.08, Math.min(.3, w.e - w.s)), 0, 1); if (f > 0) n = pos + Math.round(L * f) + (f >= 1 ? 1 : 0); pos += L + 1; } }
  const lines = wrap(s, X + Wd - tx - 7);
  let used = 0;
  lines.forEach((ln, i) => { const vis = ln.slice(0, Math.max(0, n - used)); used += ln.length + 1; text(fb, vis, tx, Y + 8 + i * 12, C.white, C.ink); });
  if (n >= s.length && Math.floor(o.t * 3) % 2 === 0) text(fb, '▼', X + Wd - 12, Y + Hd - 10, C.auL);
  return lines;
}
// Janela fina do topo (mensagens de sistema/batalha)
export function topMsg(fb, s, t, y = 6, col = C.white) {
  const w = Math.min(W - 8, Math.max(100, textW(s) + 20)), x = Math.round((W - w) / 2);
  win(fb, x, y, w, 19);
  const n = Math.floor(t * 40); text(fb, s.slice(0, n), x + Math.round((w - textW(s)) / 2), y + 6, col, C.ink);
}
const HAND = sprFromRows([
  '.kk......',
  'kwwk.....',
  'kwwwkkkk.',
  'kwwwwwwwk',
  'kwwwwkkk.',
  'kwwwwk...',
  '.kkkk....',
], { k: C.ink, w: C.white });
export function hand(fb, x, y, t, bob = true) { fb.blit(HAND, x + (bob && Math.floor(t * 4) % 2 ? 1 : 0), y); }
export function bar(fb, x, y, w, f, c1, c2) {
  fb.rect(x - 1, y, w + 2, 6, C.ink); fb.rect(x, y + 1, w, 4, C.night);
  const fw = Math.round(w * clamp(f, 0, 1)); fb.rect(x, y + 1, fw, 2, c1); fb.rect(x, y + 3, fw, 2, c2);
}
// Brilhinho de 4 pontas
export function sparkle(fb, x, y, t, c1 = C.white, c2 = C.auL) {
  const k = Math.floor(t * 8) % 3; if (k === 2) return;
  fb.px(x, y, c1); if (k === 0) { fb.px(x - 1, y, c2); fb.px(x + 1, y, c2); fb.px(x, y - 1, c2); fb.px(x, y + 1, c2); }
}
export function centerText(fb, s, y, col, sh = C.ink, sc = 1) { const w = textW(s, sc); return text(fb, s, Math.round((W - w) / 2), y, col, sh, sc); }
