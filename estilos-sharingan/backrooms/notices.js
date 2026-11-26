// Avisos da "Gerência", bilhete, placas verdes — tudo em PT-BR, procedural (Canvas2D), determinístico
import * as THREE from 'three';
import { mulberry } from '/core/lib.js';

export const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function tex(c, { srgb = true, aniso = 16 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
export function grain(x, w, h, n, a, R, cols) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = cols[Math.floor(R() * cols.length)]; x.globalAlpha = a * (0.3 + R() * 0.7);
    const s = 1 + R() * 2; x.fillRect(R() * w, R() * h, s, s);
  }
  x.globalAlpha = 1;
}
function wrapText(x, text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
function paper(x, W, H, R, age) {
  x.fillStyle = age > .5 ? '#ece4c6' : '#f2eedd'; x.fillRect(0, 0, W, H);
  const eg = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
  eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(1, `rgba(150,120,50,${0.18 + age * 0.2})`);
  x.fillStyle = eg; x.fillRect(0, 0, W, H);
  grain(x, W, H, Math.round(W * H / 46), 0.06, R, ['#8c7c55', '#fff9e6']);
}
function specks(x, W, H, R) {
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(30,30,30,${R() * 0.25})`; x.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 2); }
  x.fillStyle = 'rgba(0,0,0,.05)'; x.fillRect(0, H * 0.52, W, 3); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(0, H * 0.52 + 3, W, 2);
}
export const RULES1 = [
  'Câmera na mão, sempre.',
  'Luz fluorescente, sem sombras.',
  'Cortar só quando a fita falhar.',
  'Legenda amarela, piscando.',
  'Sem trilha. Só o zumbido.',
  'Aviso na parede não tem legenda.',
];
export const RULES2 = [RULES1[0], RULES1[1], RULES1[2], 'Legenda branca em caixa preta.', RULES1[4], RULES1[5], 'Erro corrigido não se repete.'];
// Folha principal do mural: 0.42 × 0.56 m, 1050×1400 px. rev = 1 | 2. Devolve o canvas (o risco da regra 4 é desenhado por cima, em main)
export function muralSheet(rev) {
  const W = 1050, H = 1400, c = cv(W, H), x = c.getContext('2d'), R = mulberry(rev * 17 + 3);
  paper(x, W, H, R, rev === 1 ? .7 : .35);
  const ink = '#1d1b17', M = 78;
  x.fillStyle = ink; x.textBaseline = 'alphabetic';
  x.font = "700 32px 'IBM Plex Sans Condensed'"; x.fillText('MOLDES — LEIA COM ATENÇÃO', M, 112);
  const fm = `FORM. GN-01 (REV. ${rev})`; x.fillText(fm, W - M - x.measureText(fm).width, 112);
  x.fillRect(M, 130, W - 2 * M, 5);
  x.font = "700 104px 'IBM Plex Sans Condensed'"; x.fillText('REGRAS DE', M, 252); x.fillText('EDIÇÃO', M, 356);
  x.font = "400 34px 'IBM Plex Sans'"; x.fillStyle = '#3a362d'; x.fillText('Valem para todos os vídeos desta fita.', M, 414);
  x.fillStyle = ink; x.fillRect(M, 440, W - 2 * M, 2);
  const rules = rev === 1 ? RULES1 : RULES2, fs = rev === 1 ? 50 : 46, gap = rev === 1 ? 44 : 30;
  let y = 528; const ys = [];
  rules.forEach((r, i) => {
    x.font = `700 ${fs}px 'IBM Plex Sans'`; x.fillText(`${i + 1}.`, M, y);
    x.font = `600 ${fs}px 'IBM Plex Sans'`; const y0 = y;
    for (const ln of wrapText(x, r, W - 2 * M - 74)) { x.fillText(ln, M + 74, y); y += fs * 1.22; }
    ys.push([y0, x.measureText(r).width]); y += gap;
  });
  x.fillRect(M, H - 168, W - 2 * M, 2);
  x.font = "400 32px 'IBM Plex Sans'"; x.fillStyle = '#3a362d';
  x.fillText(rev === 1 ? 'Obrigado pela colaboração.' : 'Aprendido nesta fita. Obrigado.', M, H - 116);
  x.fillText('— A Gerência', M, H - 74);
  if (rev === 2) {   // carimbo "NOVO" ao lado da regra corrigida e da nova
    for (const k of [3, 6]) {
      x.font = "700 30px 'IBM Plex Sans Condensed'"; x.fillStyle = '#2d2a24'; x.strokeStyle = '#2d2a24'; x.lineWidth = 3;
      const yy = ys[k][0]; x.strokeRect(W - M - 110, yy - 34, 110, 44); x.fillText('NOVO', W - M - 88, yy);
    }
  }
  specks(x, W, H, R);
  c.ruleY = ys; c.M = M; c.fs = fs;
  return c;
}
// Bilhete adesivo, letra de caneta (condensada, inclinada)
export function postit() {
  const W = 420, H = 420, c = cv(W, H), x = c.getContext('2d'), R = mulberry(77);
  x.fillStyle = '#efe08a'; x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,.08)'); g.addColorStop(.25, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(120,90,0,.12)');
  x.fillStyle = g; x.fillRect(0, 0, W, H); grain(x, W, H, 4000, .08, R, ['#9c8a3a', '#fff6c0']);
  x.save(); x.translate(34, 70); x.rotate(-.05); x.fillStyle = '#1e2430';
  x.font = "700 84px 'IBM Plex Sans Condensed'"; x.fillText('CORRIGIR:', 0, 52);
  x.font = "600 58px 'IBM Plex Sans Condensed'"; x.fillText('legenda branca,', 0, 154); x.fillText('caixa preta.', 0, 222);
  x.lineWidth = 6; x.strokeStyle = '#1e2430'; x.beginPath(); x.moveTo(0, 262); x.quadraticCurveTo(150, 250, 300, 266); x.stroke();
  x.restore();
  return tex(c);
}
const POOL = ['Corte no tempo da fala.', 'Zoom só com foco travado.', 'Título com até 7 palavras.', 'Miniatura: rosto + 3 palavras.',
  'Legenda nunca cobre o rosto.', 'Respiro de 1 s antes da virada.', 'Uma cor saturada só.', 'Voz sempre acima da música.',
  'Não repetir o mesmo plano.', 'Todo texto com acento certo.', 'Gancho nos 3 primeiros segundos.', 'Som em toda ação visível.',
  'Nada importante na base da tela.', 'Fala sem cortes, sem repetir.', 'Estilo do molde até o fim.', 'Erro corrigido não se repete.'];
// Folha A4 menor: 0.21 × 0.297 m, 630×890 px
export function smallSheet(k) {
  const W = 630, H = 890, c = cv(W, H), x = c.getContext('2d'), R = mulberry(300 + k * 13);
  paper(x, W, H, R, .2 + R() * .7);
  const ink = '#1d1b17', M = 52; x.fillStyle = ink;
  const rev = 3 + k * 2 + Math.floor(R() * 3);
  x.font = "700 24px 'IBM Plex Sans Condensed'"; x.fillText('MOLDES', M, 72); const fm = `GN-01 (REV. ${rev})`; x.fillText(fm, W - M - x.measureText(fm).width, 72);
  x.fillRect(M, 86, W - 2 * M, 4);
  x.font = "700 70px 'IBM Plex Sans Condensed'"; x.fillText('REGRA', M, 176); x.fillText('APRENDIDA', M, 250);
  x.fillRect(M, 280, W - 2 * M, 2);
  let y = 352;
  for (let i = 0; i < 3; i++) {
    const r = POOL[(k * 3 + i * 5) % POOL.length];
    x.font = "700 36px 'IBM Plex Sans'"; x.fillText(`${rev * 3 + i - 6}.`, M, y);
    x.font = "600 36px 'IBM Plex Sans'";
    for (const ln of wrapText(x, r, W - 2 * M - 70)) { x.fillText(ln, M + 70, y); y += 46; }
    y += 30;
  }
  x.font = "400 24px 'IBM Plex Sans'"; x.fillStyle = '#3a362d'; x.fillText('— A Gerência', M, H - 56);
  specks(x, W, H, R);
  return tex(c);
}
// Placa de saída verde (o único sinal saturado). mode: 'saida' | 'dm'
export function drawSign(c, mode, arrow = 'down') {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  x.fillStyle = '#0d120e'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#18ff6a'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (mode === 'saida') {
    x.font = "700 200px 'IBM Plex Sans Condensed'"; x.fillText('SAÍDA', W / 2 - 70, H / 2 + 14);
    if (arrow === 'right') { x.beginPath(); x.moveTo(W - 50, H / 2); x.lineTo(W - 140, H / 2 - 70); x.lineTo(W - 140, H / 2 + 70); x.closePath(); x.fill(); x.fillRect(W - 200, H / 2 - 22, 70, 44); }
    if (arrow === 'down') { x.beginPath(); x.moveTo(W - 120, H / 2 + 120); x.lineTo(W - 195, H / 2 + 30); x.lineTo(W - 45, H / 2 + 30); x.closePath(); x.fill(); x.fillRect(W - 142, H / 2 - 110, 44, 145); }
  } else {
    x.font = "700 134px 'IBM Plex Sans Condensed'"; x.fillText('CHAME NA DM', W / 2, H * .32 + 6);
    x.font = "600 104px 'IBM Plex Sans Condensed'"; x.fillText('@seucanal', W / 2, H * .74);
  }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
}
