// O que passa nas telas: o SHARINGAN editando em vários estilos, a aba Moldes, miniatura/título/descrição gerados.
// Canvas2D, determinístico em t. Paleta contida (o único verde saturado é a placa de saída).
const F = (w, s, fam = 'IBM Plex Sans Condensed') => `${w} ${s}px '${fam}'`;
const fr = t => t - Math.floor(t);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
function h(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }

// Faixa de edição do SHARINGAN (base de cada monitor): clipes, agulha andando, nome do estilo
function editorStrip(x, W, H, t, label, seed) {
  const sh = Math.round(H * .24), y0 = H - sh;
  x.fillStyle = '#16140f'; x.fillRect(0, y0, W, sh);
  x.fillStyle = '#d8d2bc'; x.font = F(600, Math.round(sh * .3)); x.textBaseline = 'top';
  x.fillText('SHARINGAN ▸ ' + label, 6, y0 + 3);
  const ty = y0 + sh * .52, th = sh * .3;
  let cx = 6;
  for (let k = 0; cx < W - 6; k++) {
    const w = 14 + h(seed * 7 + k) * 40; x.fillStyle = ['#8a7a52', '#6f7b78', '#9a8c6a', '#5f5a4c'][k % 4];
    x.fillRect(cx, ty, Math.min(w, W - 6 - cx) - 2, th); cx += w;
  }
  const ph = 6 + fr(t * .11 + seed * .37) * (W - 12);
  x.fillStyle = '#f2eee0'; x.fillRect(ph, ty - 4, 2, th + 8);
  x.textBaseline = 'alphabetic';
}
function label(x, W, txt) {
  x.font = F(700, 15); const w = x.measureText(txt).width + 10;
  x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(4, 4, w, 20); x.fillStyle = '#efe9d6'; x.fillText(txt, 9, 19);
}

// —— estilos ——
const STY = {
  pixel(x, W, H, t) {
    const p = 8, cols = Math.ceil(W / p), rows = Math.ceil(H * .76 / p);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const sky = j < rows * .55; let c = sky ? (j < rows * .25 ? '#6f8794' : '#8fa3a0') : ((i + j) % 3 ? '#6b7a45' : '#5b693a');
      const hill = rows * .55 - 3 * Math.sin((i + Math.floor(t * 4)) * .35);
      if (!sky || j > hill) c = j > rows * .7 ? '#7a6038' : '#6b7a45';
      x.fillStyle = c; x.fillRect(i * p, j * p, p, p);
    }
    const hx = Math.floor((fr(t * .15) * (cols + 4) - 2)) * p, hy = Math.floor(rows * .55) * p - 3 * p, st = Math.floor(t * 6) % 2;
    x.fillStyle = '#e8d8b0'; x.fillRect(hx, hy, p * 2, p * 2); x.fillStyle = '#3b3326'; x.fillRect(hx, hy + 2 * p, p * 2, p);
    x.fillRect(hx + (st ? 0 : p), hy + 3 * p, p, p);
    label(x, W, 'PIXEL');
  },
  recorte(x, W, H, t) {
    x.fillStyle = '#d9cfb4'; x.fillRect(0, 0, W, H);
    const lay = [['#a89870', .35, .2], ['#8a7d5c', .5, .45], ['#6e6449', .62, .8], ['#4f4836', .72, 1.3]];
    lay.forEach(([c, y, sp], k) => {
      x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.moveTo(0, H);
      for (let i = 0; i <= 12; i++) { const xx = i / 12 * W, o = (t * sp * 30) % W; x.lineTo(xx, H * y + 3 + Math.sin((xx + o) * .03 + k) * 14); } x.lineTo(W, H); x.fill();
      x.fillStyle = c; x.beginPath(); x.moveTo(0, H);
      for (let i = 0; i <= 12; i++) { const xx = i / 12 * W, o = (t * sp * 30) % W; x.lineTo(xx, H * y + Math.sin((xx + o) * .03 + k) * 14); } x.lineTo(W, H); x.fill();
    });
    x.fillStyle = '#efe6cc'; x.beginPath(); x.arc(W * .72, H * .2, 16, 0, 7); x.fill();
    label(x, W, 'RECORTE');
  },
  cinema(x, W, H, t) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2b2a2a'); g.addColorStop(.5, '#9c7a52'); g.addColorStop(.75, '#3a2c20'); g.addColorStop(1, '#1a1410');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#f0d7a0'; x.beginPath(); x.arc(W * .5 + Math.sin(t * .2) * 10, H * .5, 20, 0, 7); x.fill();
    x.fillStyle = '#120e0b'; const fx = W * (.3 + .3 * fr(t * .05)); x.fillRect(fx, H * .38, 8, H * .3); x.beginPath(); x.arc(fx + 4, H * .36, 6, 0, 7); x.fill();
    x.fillRect(0, H * .62, W, H);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H * .16); x.fillRect(0, H * .6, W, H * .16);
    label(x, W, 'CINEMA');
  },
  quadrinho(x, W, H, t) {
    x.fillStyle = '#ebe3cf'; x.fillRect(0, 0, W, H);
    const k = Math.floor(t * 1.2) % 3;
    x.strokeStyle = '#1b1814'; x.lineWidth = 3;
    const pn = [[6, 26, W * .48, H * .5], [W * .52, 26, W * .46, H * .5]];
    pn.forEach(([a, b, c, d], i) => { x.strokeRect(a, b, c, d); if (i === 1) { x.fillStyle = '#c9b98a'; x.fillRect(a + 2, b + 2, c - 4, d - 4); } });
    x.fillStyle = '#1b1814'; x.beginPath(); x.arc(W * .25, H * .42, 16, 0, 7); x.fill();
    x.save(); x.translate(W * .75, H * .38); x.rotate(-.15 + .05 * k); x.font = F(700, 30); x.textAlign = 'center';
    x.fillStyle = '#fbf6e8'; x.strokeStyle = '#1b1814'; x.lineWidth = 5; x.strokeText('POW!', 0, 10); x.fillText('POW!', 0, 10); x.restore();
    label(x, W, 'QUADRINHO');
  },
  aquarela(x, W, H, t) {
    x.fillStyle = '#efe8d8'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {
      const r = 20 + h(i) * 30 + Math.sin(t * .7 + i) * 4; x.fillStyle = ['rgba(120,140,150,.28)', 'rgba(170,140,100,.28)', 'rgba(110,120,90,.28)'][i % 3];
      x.beginPath(); x.arc(h(i * 3) * W, 20 + h(i * 5) * H * .6, r, 0, 7); x.fill();
    }
    label(x, W, 'AQUARELA');
  },
  tipografia(x, W, H, t) {
    x.fillStyle = '#1d1c19'; x.fillRect(0, 0, W, H);
    const ws = ['CORTE', 'ZOOM', 'RITMO', 'FOCO'], k = Math.floor(t * 1.6) % 4, u = fr(t * 1.6);
    x.font = F(700, 64); x.textAlign = 'center'; x.fillStyle = '#e9e2cc';
    x.save(); x.translate(W / 2, H * .45); x.scale(1 + u * .15, 1 + u * .15); x.fillText(ws[k], 0, 22); x.restore();
    x.fillStyle = '#9a8c6a'; x.fillRect(W * .2, H * .58, W * .6 * u, 4); x.textAlign = 'left';
    label(x, W, 'TIPOGRAFIA');
  },
  documentario(x, W, H, t) {
    x.fillStyle = '#2a261f'; x.fillRect(0, 0, W, H);
    const s = 1.08 + .1 * fr(t * .08);
    x.save(); x.translate(W / 2, H * .38); x.scale(s, s);
    x.fillStyle = '#b9aa88'; x.fillRect(-W * .4, -H * .3, W * .8, H * .6);
    x.fillStyle = '#6d6150'; x.fillRect(-W * .3, -H * .05, W * .25, H * .3); x.beginPath(); x.arc(W * .12, -H * .05, 22, 0, 7); x.fill(); x.fillRect(W * .07, H * .02, 12, H * .25);
    x.restore();
    x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, H * .58, W, 18); x.fillStyle = '#ece4cc'; x.font = F(600, 13); x.fillText('ARQUIVO, 1987', 8, H * .58 + 14);
    label(x, W, 'DOCUMENTÁRIO');
  },
  tresd(x, W, H, t) {
    x.fillStyle = '#20231f'; x.fillRect(0, 0, W, H); x.strokeStyle = '#c8c3ad'; x.lineWidth = 2;
    const a = t * .8, P = [];
    for (const [i, j, k] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) {
      const xx = i * Math.cos(a) - k * Math.sin(a), zz = i * Math.sin(a) + k * Math.cos(a), yy = j * Math.cos(.5) - zz * Math.sin(.5), z2 = j * Math.sin(.5) + zz * Math.cos(.5);
      const s = 34 / (3.5 + z2) * 3; P.push([W / 2 + xx * s, H * .38 + yy * s]);
    }
    x.beginPath(); for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) { x.moveTo(...P[p]); x.lineTo(...P[q]); } x.stroke();
    label(x, W, '3D');
  },
  desenho(x, W, H, t) {
    x.fillStyle = '#d9cfa9'; x.fillRect(0, 0, W, H);
    const u = fr(t * .9), by = H * .62 - Math.abs(Math.sin(u * Math.PI)) * H * .4, sq = u < .08 || u > .92 ? 1.3 : 1;
    x.fillStyle = '#5a5244'; x.fillRect(0, H * .62 + 14, W, 4);
    x.fillStyle = '#2b2620'; x.beginPath(); x.ellipse(W * .5, by, 16 * sq, 16 / sq, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(W * .5, H * .62 + 14, 18 * (1.2 - (H * .62 - by) / H), 4, 0, 0, 7); x.fill();
    label(x, W, 'DESENHO ANIMADO');
  },
};
export const BANK = ['pixel', 'recorte', 'cinema', 'quadrinho', 'tipografia', 'aquarela', 'documentario', 'tresd', 'desenho'];
const LBL = { pixel: 'PIXEL', recorte: 'RECORTE', cinema: 'CINEMA', quadrinho: 'QUADRINHO', aquarela: 'AQUARELA', tipografia: 'TIPOGRAFIA', documentario: 'DOCUMENTÁRIO', tresd: '3D', desenho: 'DESENHO' };
export function drawStyle(x, W, H, kind, t, seed = 1) {
  x.save(); x.beginPath(); x.rect(0, 0, W, H * .76); x.clip(); STY[kind](x, W, H, t); x.restore();
  editorStrip(x, W, H, t, 'EDITANDO · ' + LBL[kind], seed);
}

// Monitor da recursão: só o que vai por cima da imagem da própria câmera (transparente)
export function drawRecOverlay(x, W, H, t, selo) {
  x.clearRect(0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,.75)'; x.fillRect(0, 0, W, 26);
  x.font = F(700, 17); x.fillStyle = '#efe9d6'; x.fillText('SHARINGAN ▸ EDITANDO: FITA 01', 8, 19);
  if (Math.floor(t * 2) % 2) { x.fillStyle = '#efe9d6'; x.beginPath(); x.arc(W - 16, 13, 6, 0, 7); x.fill(); }
  if (selo > 0) {
    const s = 1 + (1 - selo) * .5; x.save(); x.globalAlpha = Math.min(1, selo * 2); x.translate(W / 2, H * .62); x.rotate(-.06); x.scale(s, s);
    x.fillStyle = 'rgba(240,236,220,.92)'; x.fillRect(-118, -38, 236, 76); x.strokeStyle = '#1d1b17'; x.lineWidth = 4; x.strokeRect(-112, -32, 224, 64);
    x.fillStyle = '#1d1b17'; x.textAlign = 'center'; x.font = F(700, 36); x.fillText('100% EDITADO', 0, 0); x.font = F(700, 22); x.fillText('POR ELA', 0, 24);
    x.restore(); x.textAlign = 'left';
  }
}

// Aba Moldes (monitor em pé, 384×512)
export const PEDIDO = 'Câmera na mão, luz fluorescente, fita VHS. Legenda branca em caixa preta.';
export function drawMoldes(x, W, H, t, T) {
  x.fillStyle = '#e7e2d2'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#23211c'; x.fillRect(0, 0, W, 46);
  x.fillStyle = '#efe9d6'; x.font = F(700, 26); x.fillText('SHARINGAN', 14, 32);
  const tabs = ['Editor', 'Moldes', 'Publicar'], on = t >= T.moldesTab ? 1 : 0, flash = t >= T.moldesTab && t < T.moldesTab + .25;
  let tx = 10;
  tabs.forEach((s, i) => {
    x.font = F(700, 24); const w = x.measureText(s).width + 24;
    const act = i === on;
    x.fillStyle = act ? (flash ? '#ffffff' : '#fbf8ee') : '#c9c2ad'; x.fillRect(tx, 56, w, 40);
    if (act) { x.fillStyle = '#23211c'; x.fillRect(tx, 92, w, 4); }
    x.fillStyle = act ? '#1d1b17' : '#5d584b'; x.fillText(s, tx + 12, 85); tx += w + 6;
  });
  x.fillStyle = '#fbf8ee'; x.fillRect(10, 100, W - 20, H - 110);
  if (!on) {   // ainda no editor: linha do tempo
    x.fillStyle = '#5d584b'; x.font = F(600, 22); x.fillText('Projeto: fita_01.mp4', 24, 140);
    for (let k = 0; k < 6; k++) { x.fillStyle = ['#8a7a52', '#6f7b78', '#9a8c6a'][k % 3]; x.fillRect(24 + k * 54, 170, 50, 60); }
    return;
  }
  x.fillStyle = '#1d1b17'; x.font = F(700, 30); x.fillText('Novo molde', 24, 142);
  x.font = F(600, 19); x.fillStyle = '#5d584b'; x.fillText('Nome', 24, 176);
  x.strokeStyle = '#8f8a7a'; x.lineWidth = 2; x.strokeRect(24, 184, W - 48, 38);
  x.fillStyle = '#1d1b17'; x.font = F(600, 23); x.fillText('Fita achada', 34, 211);
  x.font = F(600, 19); x.fillStyle = '#5d584b'; x.fillText('Como você quer o vídeo?', 24, 254);
  x.strokeRect(24, 262, W - 48, 172);
  const n = Math.floor(PEDIDO.length * seg(t, T.typing[0], T.typing[1]));
  const txt = PEDIDO.slice(0, n);
  x.font = F(600, 25); x.fillStyle = '#1d1b17';
  const words = txt.split(' '); let line = '', y = 294; const lines = [];
  for (const w of words) { const tt = line ? line + ' ' + w : w; if (x.measureText(tt).width > W - 72 && line) { lines.push(line); line = w; } else line = tt; }
  lines.push(line);
  lines.forEach((l, i) => x.fillText(l, 34, y + i * 31));
  if (Math.floor(t * 2.5) % 2 || (t > T.typing[0] && t < T.typing[1])) {
    const ll = lines[lines.length - 1]; x.fillRect(34 + x.measureText(ll).width + 2, y + (lines.length - 1) * 31 - 21, 3, 25);
  }
  const sv = t >= T.save; x.fillStyle = sv ? '#23211c' : '#bdb6a2'; x.fillRect(W - 194, H - 64, 170, 44);
  x.fillStyle = sv ? '#fbf8ee' : '#4d493e'; x.font = F(700, 23); x.fillText(sv ? 'Molde salvo ✓' : 'Salvar molde', W - 180, H - 34);
}

// Monitor "edição simples": corte seco, plano parado
export function drawSimple(x, W, H, t) {
  const k = Math.floor((t - 18.9) / .9) % 2;
  x.fillStyle = k ? '#7d7766' : '#8a8270'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#3a362d'; const cx = W * (k ? .42 : .55);
  x.beginPath(); x.arc(cx, H * .38, 26, 0, 7); x.fill(); x.fillRect(cx - 40, H * .52, 80, H * .3);
  x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(0, H - 38, W, 38); x.fillStyle = '#efe9d6'; x.font = F(700, 22); x.fillText('EDIÇÃO SIMPLES', 10, H - 12);
}
// Tela de projeção no fundo do corredor: "cinematográfica"
export function drawCinemaBig(x, W, H, t) {
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2c2826'); g.addColorStop(.48, '#b48a58'); g.addColorStop(.62, '#4a3624'); g.addColorStop(1, '#16110d');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,230,180,.85)'; x.beginPath(); x.arc(W * .62, H * .5, H * .1, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,220,170,.18)'; x.beginPath(); x.arc(W * .62, H * .5, H * .22, 0, 7); x.fill();
  x.fillStyle = '#0f0c0a'; x.fillRect(0, H * .58, W, H);
  const fx = W * (.36 + .04 * Math.sin(t * .3)); x.fillRect(fx, H * .36, H * .05, H * .24); x.beginPath(); x.arc(fx + H * .025, H * .33, H * .04, 0, 7); x.fill();
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H * .17); x.fillRect(0, H * .83, W, H * .17);
  x.fillStyle = '#e9dfc6'; x.font = F(700, Math.round(H * .095)); x.textAlign = 'center'; x.fillText('CINEMATOGRÁFICA', W / 2, H * .79); x.textAlign = 'left';
}
// Carrinho: miniatura / título / descrição gerados (320×240). p = 0..1 do conteúdo, stamp = carimbo 100% AUTOMÁTICO
export function drawThumb(x, W, H, t, t0, stamp) {
  const u = t - t0;
  x.fillStyle = '#2a2722'; x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#7b6a4a'); g.addColorStop(1, '#2f2a22');
  x.fillStyle = g; x.fillRect(10, 10, W - 20, H * .62);
  x.fillStyle = '#d8c8a2'; x.beginPath(); x.arc(W * .74, H * .4, 34, 0, 7); x.fill(); x.fillRect(W * .74 - 44, H * .52, 88, 30);
  x.fillStyle = '#1b1814'; x.beginPath(); x.arc(W * .74 - 12, H * .37, 4, 0, 7); x.arc(W * .74 + 12, H * .37, 4, 0, 7); x.fill();
  if (u > .15) { x.font = F(700, 34); x.lineWidth = 6; x.strokeStyle = '#111'; x.fillStyle = '#fbf6e2';
    for (const [s, yy] of [['ELA EDITA', 52], ['SOZINHA', 90]]) { x.strokeText(s, 22, yy); x.fillText(s, 22, yy); } }
  x.fillStyle = '#d8d2bc'; x.font = F(700, 21); x.fillText('MINIATURA', 12, H - 40);
  x.fillStyle = '#5a5444'; x.fillRect(12, H - 28, W - 24, 10); x.fillStyle = '#e8e2cc'; x.fillRect(12, H - 28, (W - 24) * seg(u, 0, .5), 10);
  if (stamp > 0) stampIt(x, W, H, stamp);
}
export function drawTitle(x, W, H, t, t0, stamp) {
  const u = t - t0; x.fillStyle = '#1f1d19'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#d8d2bc'; x.font = F(700, 21); x.fillText('TÍTULO', 12, 30);
  const s = 'Editei 12 estilos sem tocar no vídeo'; const n = Math.floor(s.length * seg(u, .05, .55));
  x.font = F(700, 33); x.fillStyle = '#f2ecd8';
  const a = s.slice(0, n), cut = a.length > 18 ? a.lastIndexOf(' ', 18) : -1;
  if (cut > 0) { x.fillText(a.slice(0, cut), 12, 96); x.fillText(a.slice(cut + 1), 12, 138); } else x.fillText(a, 12, 96);
  x.fillStyle = '#8f8a7a'; x.font = F(600, 18); x.fillText(n >= s.length ? '36 caracteres · ok' : 'gerando…', 12, H - 20);
  if (stamp > 0) stampIt(x, W, H, stamp);
}
export function drawDesc(x, W, H, t, t0, stamp) {
  const u = t - t0; x.fillStyle = '#1f1d19'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#d8d2bc'; x.font = F(700, 21); x.fillText('DESCRIÇÃO', 12, 30);
  const L = ['Neste vídeo, o SHARINGAN', 'editou tudo sozinho: cortes,', 'legendas e trilha.', '#edição #youtube #sharingan'];
  x.font = F(600, 22); x.fillStyle = '#e8e2cc';
  L.forEach((l, i) => { const p = seg(u, .05 + i * .14, .2 + i * .14); if (p > 0) x.fillText(l.slice(0, Math.ceil(l.length * p)), 12, 70 + i * 34); });
  if (stamp > 0) stampIt(x, W, H, stamp);
}
function stampIt(x, W, H, k) {
  const s = 1 + (1 - k) * .6; x.save(); x.globalAlpha = Math.min(1, k * 2); x.translate(W / 2, H * .55); x.rotate(-.12); x.scale(s, s);
  x.fillStyle = 'rgba(236,230,210,.94)'; x.fillRect(-138, -34, 276, 68); x.strokeStyle = '#1d1b17'; x.lineWidth = 4; x.strokeRect(-131, -27, 262, 54);
  x.fillStyle = '#1d1b17'; x.font = F(700, 34); x.textAlign = 'center'; x.fillText('100% AUTOMÁTICO', 0, 12); x.restore(); x.textAlign = 'left';
}
// Tela desligada / ligando (linha horizontal que abre)
export function crtOn(x, W, H, u) {
  if (u >= 1) return;
  const k = clamp(u / .6);   // 0..1 abre
  x.fillStyle = '#000'; const hh = H * k * .5;
  x.fillRect(0, 0, W, H / 2 - hh); x.fillRect(0, H / 2 + hh, W, H / 2 - hh + 1);
  if (k < 1) { x.fillStyle = 'rgba(255,255,250,.9)'; x.fillRect(W * (.5 - .5 * Math.min(1, u * 6)), H / 2 - 2, W * Math.min(1, u * 6), 4); }
}
