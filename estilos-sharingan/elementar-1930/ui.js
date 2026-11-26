// ui.js — letreiros (Shrikhand gordo com contorno de nanquim e sombra, letras pulando em onda) e a legenda como
// cartão-título de época (placa quase preta, filete duplo branco, ornamentos ponto-e-anel, IM Fell English SC).
import { P } from './parts.js';
export function fatTitle(g, text, cx, cy, size, { font = 'Shrikhand', bounce = null, face = P.white, shadow = P.ink, track = 0, rot = 0 } = {}) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); if (rot) { g.translate(cx, cy); g.rotate(rot); g.translate(-cx, -cy); }
  g.font = `${size}px ${font}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round';
  const chars = [...text], ws = chars.map(c => g.measureText(c).width + track), total = ws.reduce((a, b) => a + b, 0) - track;
  let x = cx - total / 2;
  const glyphs = chars.map((c, i) => { const o = { c, x, dy: bounce ? bounce(i) : 0 }; x += ws[i]; return o; });
  const base = cy + size * .35;
  for (const L of glyphs) { g.fillStyle = shadow; g.strokeStyle = shadow; g.lineWidth = size * .16; g.strokeText(L.c, L.x + size * .06, base + L.dy + size * .07); g.fillText(L.c, L.x + size * .06, base + L.dy + size * .07); }
  for (const L of glyphs) { g.strokeStyle = P.ink; g.lineWidth = size * .14; g.strokeText(L.c, L.x, base + L.dy); }
  for (const L of glyphs) { g.fillStyle = face; g.fillText(L.c, L.x, base + L.dy); }
  g.restore();
  return total;
}
// linha em Limelight caixa-alta com contorno
export function limeLine(g, text, cx, cy, size, { face = P.white, outline = P.ink, ow = .16 } = {}) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = `${size}px Limelight`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.strokeStyle = outline; g.lineWidth = size * ow * 2; g.strokeText(text, cx, cy); g.fillStyle = face; g.fillText(text, cx, cy); g.restore();
}
// placa ornamentada (cartão de época) de w×h centrada em cx,cy
export function plate(g, cx, cy, w, h, { r = 14 } = {}) {
  const x0 = cx - w / 2, y0 = cy - h / 2;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = 'rgba(12,11,10,.93)'; g.beginPath(); g.roundRect(x0, y0, w, h, r); g.fill();
  g.strokeStyle = P.paper; g.lineWidth = 2.6; g.beginPath(); g.roundRect(x0 + 8, y0 + 8, w - 16, h - 16, r * .7); g.stroke();
  g.lineWidth = 1.2; g.beginPath(); g.roundRect(x0 + 14, y0 + 14, w - 28, h - 28, r * .5); g.stroke();
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const ax = sx > 0 ? x0 + 14 : x0 + w - 14, ay = sy > 0 ? y0 + 14 : y0 + h - 14;
    g.fillStyle = P.paper; g.beginPath(); g.arc(ax + sx * 8, ay + sy * 8, 3.6, 0, 7); g.fill();
    g.lineWidth = 1.5; g.beginPath(); g.arc(ax + sx * 8, ay + sy * 8, 8.5, 0, 7); g.stroke();
  }
  g.restore();
}
// cartão de legenda: linhas; palavras já faladas em branco, as seguintes em cinza claro
export function subCard(g, card, t, cy, { size = 48, maxW = 960 } = {}) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  let fs = size; g.font = `${fs}px "IM Fell English SC"`;
  const widest = () => Math.max(...card.lines.map(l => g.measureText(l).width));
  while (widest() > maxW - 90 && fs > 30) { fs -= 1; g.font = `${fs}px "IM Fell English SC"`; }
  const lh = fs * 1.22, n = card.lines.length, w = Math.min(maxW, widest() + 96), h = n * lh + fs * 1.1;
  plate(g, 540, cy, w, h);
  g.font = `${fs}px "IM Fell English SC"`; g.textBaseline = 'middle'; g.textAlign = 'left';
  const sp = g.measureText(' ').width;
  for (let li = 0; li < n; li++) {
    const ws = card.words.filter(x => x.line === li), lw = g.measureText(card.lines[li]).width;
    let x = 540 - lw / 2; const y = cy - (n - 1) * lh / 2 + li * lh + fs * .04;
    for (const wd of ws) {
      const said = t >= wd.s - .02;
      g.fillStyle = said ? P.white : 'rgba(200,197,188,.62)';
      g.fillText(wd.w, x, y); x += g.measureText(wd.w).width + sp;
    }
  }
  g.restore();
  return { y0: cy - h / 2, y1: cy + h / 2 };
}
