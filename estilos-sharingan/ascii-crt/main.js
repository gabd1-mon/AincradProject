// SHARINGAN — ASCII / CRT (vertical 1080×1920). window.render(t) desenha o segundo t; window.EV exporta os eventos de som.
// O SHARINGAN é uma IA num terminal de fósforo verde: a pergunta chega, ela responde desenhando cada parte da fala em caracteres.
import { W, H, initTerm, glyph, text, inverse, cursor, makeRamp, pick, cellsFromImage } from './term.js';
import { makeCRT } from './crt.js';
import * as ART from './art.js';
import { SUBS } from './subs.js';

const out = document.getElementById('c');
const crt = makeCRT(out);
const scene = document.createElement('canvas'); scene.width = W; scene.height = H;
const g = scene.getContext('2d');
await initTerm();
const Q = new URLSearchParams(location.search);

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const eio = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const eo = t => 1 - Math.pow(1 - clamp(t), 3);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpLog = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));
const hsh = (a, b = 0) => { let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
function begin() { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; }
function blackRect(x, y, w, h) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(x, y, w, h); g.globalCompositeOperation = 'lighter'; }
// afterglow do fósforo: decai com τ depois de apagar (analítico, determinístico)
const TAU = .1;
const decay = (t, tOff) => t < tOff ? 1 : Math.exp(-(t - tOff) / TAU);
const blink = (t, t0 = 0, per = .53) => { const r = (t - t0) % per; return r < per / 2 ? 1 : decay(r, per / 2); };

const DUR = 60.0;
const EV = [];
const ev = (t, type, o = {}) => EV.push({ t: +t.toFixed(4), type, ...o });

// ======================= Grade e layout =======================
const TV = { ox: 81, oy: 262, cw: 27 };          // terminal de 34 colunas (fonte VT323 ~67 px)
const rowY = r => TV.oy + r * 54;
const SV = { ox: 81, oy: 196, cw: 15 };          // status line (abaixo da zona de UI do topo)
const STRIP_Y = 1366;                            // faixa LOG (legenda), meio-baixo; nada abaixo de ~1600

// ======================= Digitação =======================
// máquina: regular e rápida; humano: irregular, com pausas e rajadas; sincronizado às palavras da narração quando digita o que é dito
function M(str, t0, dt = .03, kind = 'mach') {
  const times = [...str].map((_, k) => t0 + k * dt);
  [...str].forEach((ch, k) => { if (ch !== ' ' && (dt >= .02 || k % 2 === 0)) ev(times[k], kind); });
  return { str, times };
}
function humanTimes(str, t0, t1, seed) {
  const w = [...str].map((c, k) => { let x = .55 + hsh(k * 1.3 + seed, seed * 7.1) * .9; if (k && str[k - 1] === ' ') x += .8 * hsh(k, seed + 3); if (hsh(k * .7, seed * 2.3) > .86) x += 1.3; return x; });
  const s = w.reduce((a, b) => a + b, 0); let acc = 0;
  return w.map(x => { const v = t0 + acc / s * (t1 - t0); acc += x; return v; });
}
function HS(parts, seed = 1) {
  let str = '', times = [];
  parts.forEach(([s, a, b], i) => { str += s; times = times.concat(humanTimes(s, a, b, seed + i * 3.7)); });
  [...str].forEach((ch, k) => ev(times[k], ch === ' ' ? 'space' : 'key'));
  return { str, times };
}
const nTyped = (ty, t) => { let n = 0; while (n < ty.times.length && ty.times[n] <= t) n++; return n; };
// desenha uma linha digitada; cursor enquanto digita (ou depois, se cur = 'after')
function put(ty, t, col, row, view = TV, a = 1, cur = true) {
  const n = nTyped(ty, t); if (n === 0) return 0;
  text(g, ty.str.slice(0, n), col, row, view, a);
  if (cur && ((n > 0 && n < ty.str.length) || cur === 'after')) cursor(g, col + n, row, view, a * (n < ty.str.length ? 1 : blink(t)));
  return n;
}
const enter = t => ev(t, 'enter');

// ======================= Imagem → células =======================
const pc = document.createElement('canvas'); const pg = pc.getContext('2d', { willReadFrequently: true });
const PCACHE = new Map();
function cells(paint, cols, rows, t, o = {}, key = null, lc = 0) {
  if (key && PCACHE.has(key)) return PCACHE.get(key);
  const sx = 3, sy = 6; pc.width = cols * sx; pc.height = rows * sy;
  pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalCompositeOperation = 'source-over'; pg.globalAlpha = 1; pg.fillStyle = '#000'; pg.fillRect(0, 0, pc.width, pc.height);
  paint(pg, pc.width, pc.height, t, o);
  const c = cellsFromImage(pg.getImageData(0, 0, pc.width, pc.height).data, pc.width, cols, rows, sx, sy);
  if (lc) {      // contraste local: m + lc·(m − média 3×3), mantém os contornos
    const A2 = new Float32Array(c.A.length);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let s = 0, n = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const x = i + u, y = j + v; if (x >= 0 && y >= 0 && x < cols && y < rows) { s += c.A[y * cols + x]; n++; } }
      const m = c.A[j * cols + i]; A2[j * cols + i] = clamp(m + lc * (m - s / n), 0, 1.2);
    }
    c.A = A2;
  }
  if (key) PCACHE.set(key, c);
  return c;
}
function drawCells(c, view, ramp, amp = 1, o = {}) {
  const { ox, oy, cw } = view, gam = o.gamma ?? 1.25, dith = o.dither ?? .6, thr = o.thr ?? .05;
  for (let j = 0; j < c.rows; j++) {
    const y = oy + j * cw * 2; if (y > H || y + cw * 2 < 0) continue;
    for (let i = 0; i < c.cols; i++) {
      const k = j * c.cols + i; let A = c.A[k], E = c.E[k], L, chan = 0;
      if (E > A) { L = E; chan = 1; } else L = A;
      if (o.invert && !chan) L = 1 - L;
      L = Math.pow(clamp(L, 0, 1.3), gam); if (L < thr) continue;
      const m = o.filter ? o.filter(i, j) : 1; if (m <= 0) continue;
      const rp = o.rampAt ? o.rampAt(i, j) : ramp;
      const lv = pick(rp, Math.min(1, L), i, j, dith); if (lv.ch === ' ') continue;
      glyph(g, lv.ch, ox + i * cw, y, cw, lv.a * amp * m * (L > 1 ? 1.15 : 1), chan);
    }
  }
}
const R_CLASSIC = makeRamp('.:-=+*#%@');
const R_RICH = makeRamp(".'`,:;-~=+*o#%@&");
const R_SIMPLE = makeRamp('.oO@', [1]);
const R_BIN = makeRamp('01');
const R_DOT = makeRamp('.:', [.42, .7, 1]);
const R_LET = makeRamp('SHARINGAN');
const R_RISK = makeRamp('/\\|-_');

// ======================= Faixa LOG (legenda = saída de terminal, digitada palavra por palavra) =======================
const SUBV = { ox: 81, cw: 24 }, SUB_COLS = 38;
const CUES = SUBS.map((c, k) => {
  let line = 0, col = 2;
  const words = c.words.map(w => {
    const s = w.w.toUpperCase();
    if (col + s.length > SUB_COLS && col > 2) { line++; col = 2; }
    const o = { s, t0: w.s, t1: w.e, line, col }; col += s.length + 1; return o;
  });
  return { t0: c.t0, t1: k + 1 < SUBS.length ? SUBS[k + 1].t0 : DUR + 1, words };
});
const NOSUB = Q.has('nosub');
function strip(t) {
  blackRect(0, STRIP_Y - 6, W, H - STRIP_Y + 6);
  if (NOSUB) return;
  text(g, '-'.repeat(61), 0, 0, { ox: 81, oy: STRIP_Y, cw: 15 }, .26);
  const tv = { ox: 81, oy: STRIP_Y + 24, cw: 18 };
  inverse(g, ' VOZ ', 0, 0, tv, .8);
  text(g, 'PALHAÇO OCULTO', 6, 0, tv, .45);
  const ss = Math.max(0, t), st = `00:${String(Math.floor(ss)).padStart(2, '0')}.${Math.floor((ss % 1) * 10)}`;
  text(g, st, 51 - st.length, 0, tv, .4);
  const cue = CUES.filter(c => t >= c.t0 && t < c.t1).pop();
  const v = { ox: SUBV.ox, oy: STRIP_Y + 72, cw: SUBV.cw };
  if (!cue) { text(g, '>', 0, 0, v, .7); cursor(g, 2, 0, v, blink(t) * .7); return; }
  text(g, '>', 0, 0, v, .9);
  let last = null;
  for (const w of cue.words) {
    if (t < w.t0) break;
    const n = Math.min(w.s.length, Math.ceil(w.s.length * clamp((t - w.t0) / Math.max(.06, Math.min(w.t1 - w.t0, w.s.length * .055)))));
    text(g, w.s.slice(0, n), w.col, w.line, v, 1);
    last = { col: w.col + n + (n === w.s.length ? 1 : 0), line: w.line, done: n === w.s.length };
  }
  if (last) cursor(g, Math.min(SUB_COLS, last.col), last.line, v, .85 * (t < cue.words[cue.words.length - 1].t1 + .05 ? 1 : blink(t)));
  else cursor(g, 2, 0, v, .8);
}
const MODES = [[0, 'ENTRADA'], [2.22, 'CHAT'], [10.8, 'RENDER'], [13.5, 'MOLDES'], [18.9, 'NÍVEIS'], [23.68, 'WORKFLOW'], [28.0, 'PEDIDO'], [32.2, 'CORREÇÃO'], [38.06, 'MEMÓRIA'], [43.3, 'GERAR'], [51.24, 'CONTATO'], [54.24, 'CHAT']];
function status(t) {
  const m = MODES.filter(x => t >= x[0]).pop()[1];
  text(g, 'SHARINGAN OS 1.0 · TTY1 · ' + m, 0, 0, SV, .5);
  const s = Math.floor(t);
  text(g, `00:00:${String(s).padStart(2, '0')}`, 53, 0, SV, .4);
}

// ======================= 0. Power on + perguntas chegando (0 – 2.22) =======================
ev(.02, 'relay'); ev(.08, 'degauss');
const FEED = ['@ana.edita: o sharingan edita bem?', '@leo_cortes: faz vídeo editado?', '@biazinha: edita igual pro?', '@canal.rafa: e vídeo complexo?',
  '@ju.criadora: edita sozinho?', '@marcos.vlog: a edição presta?', '@dona_lu: serve pro meu canal?', '@th.games: edita bem mesmo??', '@nanda.yt: e o estilo, muda?'];
const FEEDT = FEED.map((s, k) => M(s, .62 + k * .165, .011, 'remote'));
function sFeed(t, amp) {
  if (t < .55) return;
  inverse(g, ' ENTRADA ', 0, 0, TV, .85 * amp);
  const cnt = Math.floor(lerp(1, 128, eo(seg(t, .62, 2.1))));
  text(g, 'PERGUNTAS: ' + String(cnt).padStart(3, '0'), 11, 0, TV, .7 * amp);
  FEEDT.forEach((ty, k) => {
    const n = nTyped(ty, t); if (!n) return;
    const p = ty.str.indexOf(':') + 1, s = ty.str.slice(0, n);
    text(g, s.slice(0, p), 0, 2 + k * 2, TV, .5 * amp); text(g, s.slice(p), p, 2 + k * 2, TV, .95 * amp);
    if (n < ty.str.length) cursor(g, n, 2 + k * 2, TV, amp);
  });
}

// ======================= 1. Título (push-in) + pergunta + resposta com claquete (2.22 – 10.8) =======================
const TITLE = M('SHARINGAN', 2.24, .045, 'key');
ev(2.34, 'zoomIn', { d: .6 });
const QA = HS([['> ', 3.06, 3.1], ['consegue ', 3.10, 3.48], ['criar ', 3.5, 3.84], ['vídeos', 3.86, 4.22]], 11);
const QB = HS([['  mais ', 4.26, 4.52], ['bem ', 4.54, 4.76], ['editados?', 4.78, 5.2]], 17);
enter(5.32);
const ANS = M('SHARINGAN> SIM. VEJA:', 5.56, .03);
const STYLES = [[6.88, 'CLÁSSICO', R_CLASSIC], [9.04, 'BINÁRIO', R_BIN], [9.38, 'PONTILHADO', R_DOT], [9.64, 'LETRAS', R_LET], [9.84, 'RISCOS', R_RISK], [10.08, 'NEGATIVO', R_CLASSIC], [10.32, 'QUALQUER UM', null]];
STYLES.forEach(([t0], k) => { if (k) ev(t0, 'restyle'); });
ev(6.88, 'scan', { d: .42 }); ev(7.84, 'clack');
const CLAPV = { cw: 10, cols: 90, rows: 29, ox: 540 - 45 * 10, oy: 610 };
const MOSAIC = [R_CLASSIC, R_BIN, R_DOT, R_LET, R_RISK];
function clapDraw(t, k, amp, reveal) {
  const open = t < 7.74 ? 1 : 1 - eo(seg(t, 7.74, 7.86));
  const c = cells(ART.paintClapper, CLAPV.cols, CLAPV.rows, 0, { open }, 'clap' + Math.round(open * 20), .6);
  const [, name, ramp] = STYLES[k];
  const o = { filter: reveal == null ? null : (i, j) => j <= reveal * CLAPV.rows ? 1 : 0 };
  if (name === 'NEGATIVO') { o.invert = true; o.filter = (i, j) => (reveal == null || j <= reveal * CLAPV.rows) && i > 2 && i < CLAPV.cols - 3 && j > 0 && j < CLAPV.rows - 1 ? 1 : 0; }
  if (name === 'PONTILHADO') o.dither = 1;
  if (!ramp) o.rampAt = (i, j) => MOSAIC[Math.floor(hsh(Math.floor(i / 8), Math.floor(j / 4)) * 5)];
  drawCells(c, CLAPV, ramp || R_CLASSIC, amp, o);
}
function sQuestion(t, amp) {
  if (t < 3.06) {   // título digitado e empurrado (push-in: as células crescem)
    const p = eio(seg(t, 2.32, 2.95)), cw = lerpLog(27, 72, p);
    const cx = 540, cy = lerp(667, 800, p);
    const v = { ox: cx - 6.5 * cw, oy: cy - cw, cw };
    put(TITLE, t, 0, 0, v, 1.1 * amp, 'after');
    return;
  }
  // corte duro: o título vira a linha 1 do chat; o título grande decai no fósforo
  if (t < 3.6) { const v = { ox: 540 - 6.5 * 72, oy: 800 - 72, cw: 72 }; text(g, TITLE.str, 0, 0, v, 1.1 * decay(t, 3.06) * amp); }
  inverse(g, ' SHARINGAN ', 0, 0, TV, .9 * amp); text(g, 'CHAT', 16, 0, TV, .5 * amp);
  const qa = t < 5.5 ? 1 : lerp(1, .45, seg(t, 5.5, 5.8));
  const na = put(QA, t, 0, 2, TV, qa * amp, false), nb = put(QB, t, 0, 3, TV, qa * amp, false);
  if (t < 5.56) { if (nb) cursor(g, nb, 3, TV, amp * (nb < QB.str.length ? 1 : blink(t))); else cursor(g, Math.max(2, na), 2, TV, amp); }
  if (t >= 5.56) put(ANS, t, 0, 5, TV, amp, t < 6.88 ? 'after' : true);
  if (t >= 6.88) {
    let k = 0; STYLES.forEach((s, i) => { if (t >= s[0]) k = i; });
    if (k > 0) clapDraw(STYLES[k][0], k - 1, decay(t, STYLES[k][0]) * amp, null);      // estilo anterior: afterglow
    const t0 = STYLES[k][0], rv = k === 0 ? seg(t, 6.88, 7.3) : seg(t, t0, t0 + .12);
    clapDraw(t, k, amp, rv);
    inverse(g, ' ESTILO ', 0, 18, TV, .8 * amp);
    text(g, STYLES[k][1], 9, 18, TV, amp);
    cursor(g, 9 + STYLES[k][1].length + 1, 18, TV, blink(t) * amp);
  }
}

// ======================= 2. "100% editado por ela" (10.8 – 13.5) =======================
const R_HEAD = M('SHARINGAN> EDITANDO SOZINHA...', 10.84, .016);
const OPS = ['CORTES', 'LEGENDAS', 'TRILHA', 'EFEITOS', 'CORES'];
const OPST = OPS.map((s, k) => { ev(11.0 + k * .16, 'bootline'); return M(s.padEnd(18, '.') + ' [OK]', 11.0 + k * .16, .005, 'none'); });
for (let k = 1; k <= 20; k++) ev(11.02 + (1 - Math.pow(1 - k / 20, 1.6)) * .92, 'ratchet');
ev(11.94, 'clunk'); ev(11.95, 'zoomIn', { d: .45 });
const ED1 = M('EDITADO', 12.42, .045), ED2 = M('POR ELA.', 12.82, .045);
function sRender(t, amp) {
  const p = eio(seg(t, 11.95, 12.4)), cw = lerpLog(27, 110, p);
  const cx = lerp(81 + 25 * 27, 540, p), cy = lerp(rowY(10) + 27, 700, p);
  const v = { ox: cx - 25 * cw, oy: cy - 10.5 * 2 * cw, cw };
  const oa = amp * lerp(1, .07, p);
  inverse(g, ' RENDER ', 0, 0, v, .85 * oa); text(g, 'este_video.mp4', 9, 0, v, .7 * oa);
  put(R_HEAD, t, 0, 2, v, oa);
  OPST.forEach((ty, k) => put(ty, t, 0, 4 + k, v, .85 * oa, false));
  if (t >= 11.0) {
    const q = 1 - Math.pow(1 - seg(t, 11.0, 11.94), 1.6), n = Math.floor(q * 20), pct = Math.round(q * 100);
    text(g, '[' + '#'.repeat(n) + '.'.repeat(20 - n) + ']', 0, 10, v, oa);
    text(g, String(pct).padStart(3, ' ') + '%', 23, 10, v, (pct === 100 ? 1.15 : 1) * amp);
  }
  put(ED1, t, 21.5, 11, v, amp); put(ED2, t, 21.5, 12, v, amp, t < 13.2 ? true : false);
}

// ======================= 3. Aba MOLDES (13.5 – 18.9) =======================
ev(13.74, 'key'); ev(13.76, 'bootline');
const MHEAD = M('MOLDE: meu_estilo.txt', 14.12, .025);
const BOX = ['+' + '-'.repeat(32) + '+', ...Array(8).fill('|' + ' '.repeat(32) + '|'), '+' + '-'.repeat(32) + '+'];
ev(14.5, 'scan', { d: .2 });
const MOL = [HS([['cortes rápidos no ritmo', 15.9, 16.55]], 31), HS([['legenda grande no meio', 16.62, 17.3]], 37), HS([['clima sombrio, de cinema', 17.36, 17.95]], 41), HS([['zoom em cada frase forte', 18.0, 18.48]], 47)];
enter(18.55);
const MOK = M('SHARINGAN> MOLDE SALVO.', 18.62, .012);
function sMoldes(t, amp) {
  const sel = t < 13.74 ? 0 : 1;
  ['EDITOR', 'MOLDES', 'THUMBS'].forEach((s, k) => { if (k === sel) inverse(g, ' ' + s + ' ', k * 9, 0, TV, amp); else text(g, '[' + s + ']', k * 9, 0, TV, .55 * amp); });
  text(g, '[+]', 28, 0, TV, .45 * amp);
  text(g, '-'.repeat(34), 0, 1, TV, .3 * amp);
  put(MHEAD, t, 0, 3, TV, amp);
  if (t >= 14.5) BOX.forEach((s, k) => { if (t >= 14.5 + k * .02) text(g, s, 0, 4 + k, TV, .6 * amp); });
  let active = -1;
  MOL.forEach((ty, k) => { const n = put(ty, t, 2, 5 + k * 1.5 | 0, TV, amp, false); if (n > 0) active = k; });
  if (t >= 14.6 && t < 18.55) {
    let k = Math.max(0, active), n = nTyped(MOL[k], t);
    if (n === MOL[k].str.length && k < 3) { k++; n = 0; }
    if (active < 0) { k = 0; n = 0; }
    cursor(g, 2 + n, 5 + k * 1.5 | 0, TV, blink(t) * amp);
  }
  if (t >= 14.5) { if (t >= 18.55) inverse(g, ' SALVAR ', 2, 12, TV, amp * (1 + .4 * Math.exp(-(t - 18.55) / .15))); else text(g, '[SALVAR]', 2, 12, TV, .6 * amp); }
  put(MOK, t, 0, 15, TV, amp, false);
}

// ======================= 4. Simples → complexa → cinematográfica (18.9 – 23.68): pull-out da grade =======================
const LHEAD = M('NÍVEL DE EDIÇÃO:', 18.92, .02);
const LV_T = [[20.0, 'SIMPLES'], [21.54, 'COMPLEXA'], [22.7, 'CINEMATOGRÁFICA']];
LV_T.forEach(([t0]) => ev(t0, 'hit'));
ev(19.05, 'scan', { d: .35 }); ev(20.82, 'zoomOut', { d: .48 }); ev(22.3, 'zoomOut', { d: .5 });
const PIC = { x: 81, y: 343, w: 918, h: 987, cx: 540, cy: 836 };
const CINE = M('UM FILME FEITO POR IA', 22.9, .02);
function sLevels(t, amp) {
  put(LHEAD, t, 0, 0, TV, .75 * amp, false);
  const nm = LV_T.filter(x => t >= x[0]).pop();
  if (nm) inverse(g, ' ' + nm[1] + ' ', 16.5, 0, TV, amp * (1 + .5 * Math.exp(-(t - nm[0]) / .15)));
  else cursor(g, 17, 0, TV, blink(t) * amp);
  if (t < 19.05) return;
  const lv = t < 20.95 ? 0 : t < 22.5 ? 1 : 2;
  const cw = t < 20.82 ? 30 : t < 21.3 ? lerpLog(30, 15, eio(seg(t, 20.82, 21.3))) : t < 22.3 ? 15 : lerpLog(15, 7, eio(seg(t, 22.3, 22.8)));
  const lb = eio(seg(t, 22.3, 22.8)), hv = lerp(PIC.h / 2, 300, lb);   // letterbox: a imagem é recomposta para a janela visível
  const cols = Math.floor(PIC.w / cw), rows = Math.floor(2 * hv / (2 * cw));
  const v = { ox: PIC.cx - cols * cw / 2, oy: PIC.cy - rows * cw, cw };
  const c = cells(ART.paintSea, cols, rows, t, { level: lv }, null, 0);
  const rv = seg(t, 19.05, 19.4);
  drawCells(c, v, lv === 0 ? R_SIMPLE : lv === 1 ? R_CLASSIC : R_RICH, amp, {
    dither: lv === 0 ? 0 : .6, thr: lv === 0 ? .15 : .09,
    filter: (i, j) => { const y = v.oy + (j + .5) * cw * 2; return Math.abs(y - PIC.cy) < hv && j <= rv * rows ? 1 : 0; } });
  if (lb > .9) put(CINE, t, (34 - 21) / 2, 0, { ox: TV.ox, oy: PIC.cy + 330, cw: 27 }, .55 * amp, false);
}

// ======================= 5. Workflow de aprendizado constante (23.68 – 28.0) =======================
const FHEAD = M('SHARINGAN> WORKFLOW', 23.98, .03);
function blank() { return Array(34).fill(' '); }
const DG = Array.from({ length: 8 }, blank);
const place = (r, c, s) => { for (let k = 0; k < s.length; k++) DG[r][c + k] = s[k]; };
place(0, 1, '+---------+'); place(1, 1, '|  PEDIR  |'); place(2, 1, '+---------+');
place(0, 20, '+----------+'); place(1, 20, '| ENTREGAR |'); place(2, 20, '+----------+');
place(1, 12, '-------->');
place(3, 6, '^'); place(4, 6, '|'); place(3, 26, '|'); place(4, 26, 'v');
place(5, 1, '+----------+'); place(6, 1, '| APRENDER |'); place(7, 1, '+----------+');
place(5, 20, '+----------+'); place(6, 20, '| CORRIGIR |'); place(7, 20, '+----------+');
place(6, 13, '<------');
const DGS = DG.map(r => r.join(''));
DGS.forEach((s, r) => ev(24.3 + r * .07, 'bootline'));
const NODES = [[1, 4, 'PEDIR'], [1, 22, 'ENTREGAR'], [6, 22, 'CORRIGIR'], [6, 3, 'APRENDER']];
const PATHS = [[[1, 12], [1, 13], [1, 14], [1, 15], [1, 16], [1, 17], [1, 18], [1, 19]], [[3, 26], [4, 26]], [[6, 19], [6, 18], [6, 17], [6, 16], [6, 15], [6, 14], [6, 13]], [[4, 6], [3, 6]]];
const STEP0 = 25.0, STEP = .545;
for (let k = 0; k < 6; k++) ev(STEP0 + k * STEP, 'node');
ev(26.14, 'hit');
for (let k = 0; k < 24; k++) ev(26.8 + (1 - Math.pow(1 - k / 24, 2)) * 1.0, 'ratchet');
function sFlow(t, amp) {
  put(FHEAD, t, 0, 0, TV, amp, false);
  const r0 = 3;
  DGS.forEach((s, r) => { const n = Math.floor(clamp((t - (24.3 + r * .07)) / .07) * 34); if (n > 0) text(g, s.slice(0, n), 0, r0 + r, TV, .65 * amp); });
  if (t >= STEP0) {
    const k = Math.floor((t - STEP0) / STEP), ph = (t - STEP0) / STEP - k, nd = NODES[k % 4];
    inverse(g, nd[2], nd[1], r0 + nd[0], TV, amp);
    for (let j = 1; j <= 4; j++) { const pd = NODES[(k - j + 400) % 4]; if (t - (STEP0 + (k - j + 1) * STEP) < .6 && k - j >= 0) text(g, pd[2], pd[1], r0 + pd[0], TV, .35 * decay(t, STEP0 + (k - j + 1) * STEP) * amp); }
    const P = PATHS[k % 4], q = Math.floor(ph * P.length * 1.4);
    if (q < P.length) text(g, '@', P[q][1], r0 + P[q][0], TV, 1.2 * amp);
  }
  if (t >= 26.14) inverse(g, ' APRENDIZADO CONSTANTE ', 5, 13, TV, amp * (1 + .5 * Math.exp(-(t - 26.14) / .15)));
  if (t >= 26.6) {
    const n = Math.floor(1 + 145 * (1 - Math.pow(1 - seg(t, 26.8, 27.8), 2)));
    text(g, 'APRENDIZADOS ....... ' + String(n).padStart(4, '0'), 3, 15, TV, .8 * amp);
  }
}

// ======================= 6. O erro: resultado reprovado (28.0 – 32.2) =======================
const PED = HS([['> ', 28.1, 28.3], ['pedido: ', 28.32, 28.6], ['thumbnail ', 28.62, 29.0], ['de terror', 29.02, 29.55]], 53);
enter(29.6);
const GER = M('SHARINGAN> GERANDO...', 29.64, .012), ENT = M('SHARINGAN> ENTREGUE:', 29.9, .015);
ev(29.95, 'scan', { d: .35 });
const REPT = [31.4, 31.7, 32.0];
REPT.forEach((x, k) => ev(x, k < 2 ? 'err' : 'err2')); ev(31.42, 'degauss');
const NOTA = M('NOTA DO USUÁRIO: 1/5', 31.66, .02);
const THV = { cw: 9, cols: 96, rows: 21, ox: 540 - 48 * 9, oy: rowY(7) };
function sFail(t, amp) {
  inverse(g, ' PEDIDO ', 0, 0, TV, .85 * amp);
  put(PED, t, 0, 2, TV, amp, t < 29.62);
  put(GER, t, 0, 4, TV, .8 * amp, false); put(ENT, t, 0, 5, TV, amp, false);
  if (t >= 29.92) {
    text(g, '+' + '-'.repeat(32) + '+', 0, 6, TV, .5 * amp); for (let r = 7; r < 14; r++) { text(g, '|', 0, r, TV, .5 * amp); text(g, '|', 33, r, TV, .5 * amp); } text(g, '+' + '-'.repeat(32) + '+', 0, 14, TV, .5 * amp);
    const c = cells(ART.paintThumbBad, THV.cols, THV.rows, 0, {}, 'bad');
    const rv = seg(t, 29.95, 30.3), gl = t >= 31.4 && t < 31.9;
    const v = gl ? { ...THV, ox: THV.ox + (Math.floor(hsh(Math.floor(t * 24)) * 5) - 2) * THV.cw } : THV;
    drawCells(c, v, R_CLASSIC, amp, { filter: (i, j) => j <= rv * THV.rows ? (gl && hsh(j, Math.floor(t * 24)) > .7 ? 0 : 1) : 0 });
  }
  if (t >= 31.4) {
    let on = 0; REPT.forEach(x => { if (t >= x) on = t < x + .2 ? 1 : decay(t, x + .2); });
    inverse(g, ' !! RESULTADO REPROVADO !! ', 3.5, 16, TV, amp * Math.max(on, .25));
  }
  put(NOTA, t, 7, 17, TV, .8 * amp, false);
}

// ======================= 7. Corrigir → aprendeu (32.2 – 38.06) =======================
const COR1 = HS([['> ', 32.22, 32.3], ['corrija: ', 32.32, 32.84], ['texto ', 32.86, 33.18], ['MAIOR', 33.2, 33.68]], 61);
const COR2 = HS([['  e mais ', 33.72, 33.95], ['contraste', 33.96, 34.2]], 67);
enter(34.26);
const PRONTO = M('SHARINGAN> PRONTO.', 34.34, .03);
const APR = M('APRENDENDO', 34.68, .02);
for (let k = 1; k <= 10; k++) ev(34.78 + k * .095, 'ratchet');
ev(35.8, 'clunk');
const REG = M('REGRA #0147 SALVA NA MEMÓRIA', 35.88, .018);
const BLQ = M('ERRO BLOQUEADO PRA SEMPRE.', 36.42, .018);
const NUNCA = M('NUNCA MAIS.', 36.88, .045, 'key');
ev(37.0, 'zoomIn', { d: .6 });
function sFix(t, amp) {
  const p = eio(seg(t, 37.0, 37.6)), cw = lerpLog(27, 88, p);
  const cx = lerp(81 + 5.5 * 27, 540, p), cy = lerp(rowY(11) + 27, 840, p);
  const v = { ox: cx - 5.5 * cw, oy: cy - 11.5 * 2 * cw, cw };
  const oa = amp * lerp(1, .07, p);
  inverse(g, ' CORREÇÃO ', 0, 0, v, .85 * oa);
  put(COR1, t, 0, 2, v, oa, false); const n2 = put(COR2, t, 0, 3, v, oa, false);
  if (t < 34.34) { const n1 = nTyped(COR1, t); if (n2) cursor(g, n2, 3, v, amp); else if (n1) cursor(g, n1, 2, v, amp); }
  put(PRONTO, t, 0, 5, v, oa, false);
  if (put(APR, t, 0, 6, v, oa, false) === APR.str.length) {
    const q = seg(t, 34.78, 35.75), n = Math.floor(q * 10);
    text(g, '[' + '#'.repeat(n) + '.'.repeat(10 - n) + '] ' + String(Math.round(q * 100)).padStart(3, ' ') + '%', 11, 6, v, oa);
  }
  put(REG, t, 0, 8, v, oa, false); put(BLQ, t, 0, 9, v, oa, false);
  put(NUNCA, t, 0, 11, v, 1.1 * amp, 'after');
}

// ======================= 8. Quanto mais usa, mais inteligente: o log vira cérebro (38.06 – 43.3) =======================
const TPL = ['legenda maior', 'corte no ritmo', 'zoom na fala forte', 'cor mais escura', 'título curto', 'thumb com rosto', 'trilha mais baixa',
  'sem tela preta', 'gancho em 3s', 'texto contrastado', 'menos transição', 'efeito sutil', 'som em cada corte', 'nada de fonte fina', 'pausa antes do fim', 'rosto no centro'];
const lesson = k => `#${String(148 + k).padStart(4, '0')} ${TPL[(k * 7 + (k >> 2)) % TPL.length].padEnd(19, '.')} OK`;
const B0 = 38.06, FREEZE = 41.36, LAUNCH = 41.62;
const scrollF = t => { const d = Math.max(0, Math.min(t, FREEZE) - B0); return 3 * d + 5.2 * d * d * d; };
const BROWS = 15, BR0 = 3;
for (let k = 1; k < Math.floor(scrollF(FREEZE)); k++) {   // som da rolagem: um tique por linha (cap. pela taxa)
  let lo = B0, hi = FREEZE; for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (scrollF(m) < k) lo = m; else hi = m; }
  if (k % (k > 60 ? 3 : 1) === 0) ev(lo, 'scrolltick');
}
const BV = { cw: 9, cols: 102, rows: 50, ox: 540 - 51 * 9, oy: 392 };
const LETTERS = [...new Set(Array.from({ length: 40 }, (_, k) => lesson(k)).join('').replace(/ /g, ''))].join('');
const R_BRAIN = makeRamp(LETTERS);
const brainC = cells(ART.paintBrain, BV.cols, BV.rows, 0, {}, 'brain', .5);
const PARTS = [];
(function buildBrain() {
  const top = Math.floor(scrollF(FREEZE)), src = [];
  for (let r = 0; r < BROWS; r++) { const s = lesson(top + r); for (let i = 0; i < s.length; i++) if (s[i] !== ' ') src.push({ ch: s[i], x: TV.ox + i * 27, y: rowY(BR0 + r) }); }
  const byCh = {}; for (const s of src) (byCh[s.ch] ||= []).push(s);
  for (let j = 0; j < BV.rows; j++) for (let i = 0; i < BV.cols; i++) {
    const k = j * BV.cols + i, L = Math.pow(clamp(brainC.A[k]), 1.25); if (L < .05) continue;
    const lv = pick(R_BRAIN, L, i, j, .6); if (lv.ch === ' ') continue;
    const pool = byCh[lv.ch] || src, s = pool[Math.floor(hsh(i * 1.7, j * 2.3) * pool.length)];
    const tx = BV.ox + i * BV.cw, ty = BV.oy + j * BV.cw * 2;
    const u = clamp(Math.hypot((i - BV.cols / 2) / BV.cols, (j - BV.rows / 2) / BV.rows) * 1.5 + hsh(j, i) * .2);
    const t0 = LAUNCH + u * .78, d = .42 + hsh(i, j * 3) * .16;
    PARTS.push({ ch: lv.ch, a: lv.a, sx: s.x + (hsh(i, j + 5) - .5) * 14, sy: s.y + (hsh(j, i + 5) - .5) * 30, tx, ty, t0, t1: t0 + d });
  }
  const bins = {}; for (const p of PARTS) { const f = Math.floor(p.t1 * 24); bins[f] = (bins[f] || 0) + 1; }
  for (const f in bins) ev(f / 24, 'land', { n: bins[f] });
})();
ev(42.9, 'swellUp', { d: .5 });
function sBrain(t, amp) {
  const top = Math.floor(scrollF(t));
  const used = PARTS.length ? PARTS.filter(p => t >= p.t0).length / PARTS.length : 0;
  inverse(g, ' MEMÓRIA ', 0, 0, TV, .85 * amp);
  text(g, 'LIÇÕES: ' + String(147 + top + (t > FREEZE ? 0 : 0)).padStart(4, '0'), 11, 0, TV, .75 * amp);
  const iq = t < LAUNCH ? seg(t, B0, FREEZE) * .5 : .5 + .5 * seg(t, LAUNCH, 42.9);
  const n = Math.floor(iq * 10);
  text(g, 'INTELIGÊNCIA [' + '#'.repeat(n) + '.'.repeat(10 - n) + ']' + (t >= 42.9 ? ' MÁX' : ''), 0, 1, TV, (t >= 42.9 ? 1.1 : .75) * amp);
  // buffer rolando (degraus de linha inteira)
  const bufA = Math.pow(1 - used, 1.5) * amp;
  if (bufA > .02) for (let r = 0; r < BROWS; r++) {
    const s = lesson(top + r), jit = t > FREEZE && t < LAUNCH + .4 ? 1 : 0;
    if (!jit) { text(g, s, 0, BR0 + r, TV, (r === BROWS - 1 && t < FREEZE ? 1 : .7) * bufA); continue; }
    for (let i = 0; i < s.length; i++) glyph(g, s[i], TV.ox + i * 27 + (hsh(i + r * 40, Math.floor(t * 24)) - .5) * 4, rowY(BR0 + r) + (hsh(r + i * 40, Math.floor(t * 24)) - .5) * 4, 27, .7 * bufA);
  }
  // partículas: saem de pontos aleatórios dentro das letras, pequenas, esmaecidas, e assentam na célula com um flash
  if (t >= LAUNCH) for (const p of PARTS) {
    if (t < p.t0) continue;
    if (t >= p.t1) { const fl = 1 + .9 * Math.exp(-(t - p.t1) / .12) + (t >= 42.9 ? .5 * Math.exp(-(t - 42.9) / .3) : 0); glyph(g, p.ch, p.tx, p.ty, BV.cw, p.a * fl * amp); continue; }
    const u = (t - p.t0) / (p.t1 - p.t0), e = eio(u);
    const cw = lerp(16, BV.cw, eo(u)), x = lerp(p.sx, p.tx, e), y = lerp(p.sy, p.ty, u * (.6 + .4 * u));
    glyph(g, p.ch, x, y, cw, p.a * clamp(u / .25) * .85 * amp);
  }
}

// ======================= 9. Gera do zero: thumbnail, título, descrição (43.3 – 51.24) =======================
const GCMD = HS([['> ', 43.36, 43.45], ['sharingan gerar ', 43.48, 44.05], ['--do-zero', 44.1, 44.5]], 71);
enter(44.56);
const GNOT = M('SHARINGAN> NÃO É SÓ EDIÇÃO.', 44.62, .02);
const GER0 = M('GERANDO DO ZERO', 45.62, .02);
const TH_T = M('[1] THUMBNAIL', 47.38, .02);
ev(47.45, 'scan', { d: .45 });
const TT_T = M('[2] TÍTULO', 48.04, .02), TT = M('O erro que destrói seus vídeos', 48.12, .018);
const DS_T = M('[3] DESCRIÇÃO', 48.76, .02), DS1 = M('Neste vídeo eu mostro como a IA', 48.86, .012, 'remote'), DS2 = M('faz tudo por você, do zero.', 49.28, .012, 'remote');
const OKT = [49.72, 49.92, 50.12]; OKT.forEach(x => ev(x, 'ok'));
ev(50.6, 'hit');
const GTV = { cw: 9, cols: 96, rows: 26, ox: 540 - 48 * 9, oy: rowY(4) + 18 };
function sGen(t, amp) {
  put(GCMD, t, 0, 0, TV, amp, t < 44.6);
  if (t >= 50.6) inverse(g, ' TUDO 100% AUTOMÁTICO ', 0, 1, TV, amp * (1 + .5 * Math.exp(-(t - 50.6) / .15)));
  else put(GNOT, t, 0, 1, TV, .85 * amp, false);
  if (t < 47.38) {
    if (put(GER0, t, 0, 3, TV, .8 * amp, false) === GER0.str.length) text(g, '|/-\\'[Math.floor(t * 12) % 4], 16, 3, TV, amp);
  } else {
    put(TH_T, t, 0, 3, TV, amp, false);
    const c = cells(ART.paintThumbGood, GTV.cols, GTV.rows, 0, {}, 'good', .4);
    const rv = seg(t, 47.45, 47.9);
    drawCells(c, GTV, R_CLASSIC, amp, { filter: (i, j) => j <= rv * GTV.rows ? 1 : 0 });
  }
  put(TT_T, t, 0, 14, TV, .8 * amp, false); put(TT, t, 0, 15, TV, amp, false);
  put(DS_T, t, 0, 16.5, TV, .8 * amp, false); put(DS1, t, 0, 17.5, TV, .85 * amp, false); put(DS2, t, 0, 18.5, TV, .85 * amp, false);
  [[3, 0], [14, 1], [16.5, 2]].forEach(([r, k]) => { if (t >= OKT[k]) inverse(g, ' OK ', 29, r, TV, amp * (1 + .6 * Math.exp(-(t - OKT[k]) / .12))); });
}

// ======================= 10. CTA: chame na DM (51.24 – 54.24) =======================
const CT1 = M('SHARINGAN> INTERESSADO?', 51.94, .022);
ev(52.56, 'zoomIn', { d: .5 });
const CTA1 = M('CHAME NA DM —', 52.62, .05, 'key'), CTA2 = M('@seucanal', 53.3, .04, 'key'), CTA3 = M('INSTAGRAM', 53.66, .03);
function sCTA(t, amp) {
  const p = eio(seg(t, 52.56, 53.05)), cw = lerpLog(27, 64, p);
  const ax = lerp(81 + 2 * 27, 92, p), ay = lerp(rowY(7), 600, p);
  const v = { ox: ax - 2 * cw, oy: ay - 7 * 2 * cw, cw };
  const oa = amp * lerp(1, .07, p);
  inverse(g, ' CONTATO ', 0, 0, v, .85 * oa);
  put(CT1, t, 0, 2, v, oa, t < 52.56 ? 'after' : false);
  put(CTA1, t, 2, 7, v, 1.1 * amp, false); put(CTA2, t, 2, 8, v, 1.1 * amp, t < 53.66);
  put(CTA3, t, 2, 9.4, v, .6 * amp, false);
  if (t >= 53.66 + .3) cursor(g, 2 + 9 + 1, 9.4, v, blink(t) * .6 * amp);
}

// ======================= 11. A mesma pergunta, respondida: SIM (54.24 – 60) =======================
const HES = HS([['será que', 55.0, 55.5]], 83);
const BS0 = 55.75, BSD = .055; for (let k = 0; k < 8; k++) ev(BS0 + k * BSD, 'bs');
const EQA = HS([['consegue ', 56.12, 56.48], ['editar ', 56.5, 56.78], ['em', 56.8, 56.98]], 89);
const EQB = HS([['  qualquer ', 57.0, 57.22], ['estilo?', 57.24, 57.48]], 97);
enter(57.52);
const SIM = M('SHARINGAN> SIM.', 57.62, .03), SIM2 = M(' ELA CONSEGUE.', 58.36, .035);
ev(57.62, 'bel'); ev(57.62, 'scan', { d: .45 });
const LMV = { cw: 9, cols: 102, rows: 38, ox: 540 - 51 * 9, oy: rowY(6.5) };
function sEnd(t, amp) {
  inverse(g, ' SHARINGAN ', 0, 0, TV, .9 * amp); text(g, 'CHAT', 16, 0, TV, .5 * amp);
  text(g, '>', 0, 2, TV, amp);
  if (t < 56.12) {
    const n = nTyped(HES, t), del = t >= BS0 ? Math.min(8, Math.floor((t - BS0) / BSD) + 1) : 0, s = HES.str.slice(0, Math.max(0, n - del));
    text(g, s, 2, 2, TV, .9 * amp);
    cursor(g, 2 + s.length, 2, TV, amp * (n > 0 && n < 8 || (t >= BS0 && del < 8) ? 1 : blink(t, 54.24)));
  } else {
    const na = put(EQA, t, 2, 2, TV, amp, false), nb = put(EQB, t, 0, 3, TV, amp, false);
    if (t < 57.62) { if (nb) cursor(g, nb, 3, TV, amp); else cursor(g, 2 + na, 2, TV, amp); }
  }
  if (t >= 57.62) {
    // a única segunda cor: a lâmpada do Mascote acende em violeta, de baixo para cima, e fica
    const c = cells(ART.paintLamp, LMV.cols, LMV.rows, t, { k: 1 }, null, .3);
    const rv = seg(t, 57.62, 58.05), fl = 1 + .7 * Math.exp(-(t - 57.62) / .25);
    drawCells(c, LMV, R_RICH, amp * fl, { filter: (i, j) => (LMV.rows - j) <= rv * LMV.rows ? 1 : 0, dither: .65 });
    const n1 = put(SIM, t, 0, 5, TV, 1.15 * amp, false), n2 = put(SIM2, t, 11, 5, TV, 1.15 * amp, false);
    // o cursor para de piscar: estado final, aceso
    cursor(g, n2 ? 11 + n2 : n1, 5, TV, amp * (t < 59.0 ? (n2 && n2 < SIM2.str.length ? 1 : blink(t)) : 1));
  }
}

// ======================= Montagem =======================
const SC = [[0, 2.22, sFeed], [2.22, 10.8, sQuestion], [10.8, 13.5, sRender], [13.5, 18.9, sMoldes], [18.9, 23.68, sLevels], [23.68, 28.0, sFlow],
  [28.0, 32.2, sFail], [32.2, 38.06, sFix], [38.06, 43.3, sBrain], [43.3, 51.24, sGen], [51.24, 54.24, sCTA], [54.24, 60.1, sEnd]];
SC.forEach(([a], k) => { if (k) ev(a, 'clear'); });
function film(t) {
  begin();
  for (const [a, b, fn] of SC) if (t >= a && t < b + .6) fn(Math.min(t, b), t < b ? 1 : decay(t, b));
  if (t >= .55) status(t);
  if (t >= .55) strip(t);
  const P = { power: seg(t, .05, .55) };
  if (t < .05) P.expo = 0;
  if (t >= 31.4 && t < 32.4) { const d = t - 31.4; P.zoom = 1 + .035 * Math.sin(d * 2 * Math.PI * 7) * Math.exp(-d / .22); P.expo = 1 + .5 * Math.exp(-d / .08); }
  if (t >= 57.62 && t < 58.4) P.earthSat = 1 + .3 * Math.exp(-(t - 57.62) / .3);
  return P;
}

EV.sort((a, b) => a.t - b.t);
window.DUR = DUR; window.EV = EV;
window.render = t => { const P = film(t); crt.render(scene, Math.round(t * 24), P); };
window.READY = true;
