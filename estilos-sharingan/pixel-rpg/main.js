// main.js — o filme: 13 planos, transições do próprio meio, legendas na caixa de diálogo, eventos de som
import { W, H, C, T, FB, LUT, PROTECT, makeOut, mosaic, swirl, darken, whiten, bayer, clamp, lerp, seg, ss, eo, eio, back, hash } from './px.js';
import { text, textW, textOutlined, wrap } from './font.js';
import { win, dialog, DLG, topMsg, hand, bar, sparkle, centerText } from './ui.js';
import { clown, portrait, sharingan, LAMP, badClap, chest, ICON, letter, crowd, bubble, shadedDisc } from './art.js';
import { tent, TENT, pedestal, spotlight, menuBG, ringTop, battleBG, backstage, LIGHT } from './scenes.js';
import { SUBS, WORDS } from './subs.js';

const Q = new URLSearchParams(location.search);
const cv = document.getElementById('c'); const out = makeOut(cv); const fb = new FB();
const DUR = 60.0; window.DUR = DUR;
const F = t => Math.floor(t * 24);

// ——— eventos de som (o mix lê events.json) ———
const EV = [];
const ev = (t, type, o = {}) => EV.push({ t: +t.toFixed(3), type, ...o });

// ——— utilidades ———
const POP = [[1.55, 38], [1.95, 120], [3.5, 70], [3.86, 155], [4.3, 22], [4.78, 104]];   // (t, x) dos balões "?"
const CROWD_Y = 190;
function dissolveText(s, x, y, col, f, sc = 1, outline = C.ink) {   // título que entra/sai por Bayer
  if (f <= 0) return; const tmp = new FB(W, 40); tmp.d.fill(T);
  if (outline !== null) textOutlined(tmp, s, x, 4, col, outline, sc); else text(tmp, s, x, 4, col, null, sc);
  for (let j = 0; j < tmp.h; j++) for (let i = 0; i < W; i++) { const c = tmp.d[j * W + i]; if (c !== T && bayer(i, j + y) < f) fb.px(i, y - 4 + j, c); }
}
const goldGrad = (r) => r < 2 ? C.white : r < 6 ? C.auL : r < 11 ? C.au : C.auD;
function title(t0, t1, y = 16) {   // SHARINGAN
  const fin = seg(t0, t0 + .35, tt), fout = 1 - seg(t1, t1 + .3, tt), f = Math.min(fin, fout); if (f <= 0) return;
  dissolveText('YOUTUBE', Math.round((W - textW('YOUTUBE', 2)) / 2), y, C.white, f, 2);
  const g = 'SHARINGAN'; dissolveText(g, Math.round((W - textW(g, 4)) / 2), y + 20, r => goldGrad(r / 1.5), f, 4, C.ink);
}
let tt = 0;
function shake(u32, t0, t) {   // 3–2–1 px em 8 frames
  const k = F(t) - F(t0); if (k < 0 || k >= 8) return; const a = [3, -3, 2, -2, 1, -1, 1, 0][k];
  const src = u32.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = x - a, sy = y + (k & 1 ? 1 : 0); u32[y * W + x] = (sx >= 0 && sx < W && sy < H) ? src[sy * W + sx] : 0xff000000; }
}
function smoke(x, y, t0, t, n = 6, col = [C.gL, C.gM, C.gD]) {   // nuvem roxa em puffs
  const u = (t - t0) / .5; if (u < 0 || u > 1) return;
  for (let i = 0; i < n; i++) { const a = i / n * 6.28 + .4, r = 3 + u * 12; shadedDisc(fb, x + Math.cos(a) * r, y + Math.sin(a) * r * .7, (1 - u) * 5 + 1, ...col); }
}
function clownAt(x, feetY, o = {}, flip = false) { const s = clown(o); fb.blit(s, Math.round(x - 16), Math.round(feetY - 41), flip); }
function sharinganAt(x, bottomY, o = {}, flip = false) { const s = sharingan(o); fb.blit(s, Math.round(x - 32), Math.round(bottomY - 83), flip); }
const talking = t => WORDS.some(w => t >= w.s && t < w.e - .03) && Math.floor(t * 10) % 2 === 0;
const blinkAt = t => (t * 1.1) % 4 < .12;

// ——— PLANO 1–3 e 13: o picadeiro ———
const LAMPX = 90, CY_END = 160;
function stage(t, o) {
  const cy = o.cy ?? CY_END; tent(fb, cy, t, { allOn: o.allOn });
  const sy = (wy) => wy - cy;
  if (o.spot) spotlight(fb, 90, sy(150), 6, 90, sy(TENT.floor + 6), 30, sy(TENT.floor + 12));
  pedestal(fb, LAMPX, sy(TENT.floor - 21));
  const lampY = sy(TENT.floor - 21) - LAMP.h;
  if (o.lampGlow) for (let r = 4; r < 14; r += 3) for (let a = 0; a < 40; a++) { const q = a / 40 * 6.28, x = LAMPX + Math.cos(q) * r * 1.4, y = lampY + 5 + Math.sin(q) * r * .8; if (bayer(Math.round(x), Math.round(y)) < .5 - r / 30) fb.px(x, y, C.auL); }
  fb.blit(LAMP, LAMPX - 8, lampY);
  sparkle(fb, LAMPX - 5, lampY + 2, t + .3); sparkle(fb, LAMPX + 6, lampY - 2, t);
  return { cy, sy, lampY };
}
function crowdLayer(t, cy, bubbles, bang = null) {
  const dy = CY_END - cy; if (dy > 120) return;
  crowd(fb, CROWD_Y + dy, t, 0, [C.ink, C.night]);
  for (let y = CROWD_Y + dy + 14; y < DLG.y + 2; y++) for (let x = 0; x < W; x++) fb.px(x, y, bayer(x, y) < .5 ? C.ink : C.night);
  for (const [t0, x] of bubbles) {
    const p = seg(t0, t0 + .12, t); if (p <= 0) continue;
    const isBang = bang && bang(x);
    bubble(fb, x, CROWD_Y + dy - 14 - (Math.floor(t * 3 + x) % 4 === 0 ? 1 : 0), isBang ? '!' : '?', p);
  }
}

function shotStage(t) {           // 0 – 13.45
  const cy = Math.round(CY_END * eio(seg(.15, 1.9, t)));
  const spot = t >= 2.24;
  const st = stage(t, { cy, spot, lampGlow: t >= 2.24 && t < 5.6 && Math.floor(t * 4) % 2 === 0 });
  const feet = st.sy(TENT.floor);
  // Narrador entra andando pela esquerda e para ao lado do pedestal
  const cx = lerp(-14, 64, eo(seg(.9, 3.3, t)));
  const walking = t > .9 && t < 3.3;
  let arms = 'down';
  if (t > 4.95 && t < 5.55) arms = Math.floor(t * 10) % 2 ? 'cast' : 'point';     // esfrega a lâmpada
  if (t >= 7.16 && t < 9.3) arms = 'point';
  if (t >= 10.98) arms = 'wave';
  // Mascote
  const gRise = seg(5.6, 6.35, t);
  if (gRise > 0) {
    const bottom = st.lampY + 2, top = lerp(bottom + 70, bottom, back(gRise));
    let pose = t < 6.56 ? 'cast' : t < 7.16 ? 'cross' : t < 10.9 ? 'cast' : 'snap';
    if (t >= 9.3 && t < 10.9) pose = 'cross';
    const prev = fb.clip; fb.clip = [0, 0, W, bottom + 1];
    sharinganAt(LAMPX + 4, top + Math.round(Math.sin(t * 2.5) * 1.5), { pose, t, tail: clamp(gRise * 1.4, 0, 1) });
    fb.clip = prev;
  }
  if (t > 5.55 && t < 6.2) smoke(LAMPX, st.lampY, 5.6, t, 8);
  clownAt(cx, feet, { walk: walking ? Math.floor(t * 8) : 0, arms, blink: blinkAt(t), breath: !walking && Math.floor(t * 1.5) % 2 === 0 });
  // telas flutuantes (vídeos mais complexos)
  for (const [t0, x, y] of [[7.16, 6, 74], [7.4, 150, 62], [7.76, 148, 108]]) {
    const p = seg(t0, t0 + .15, t); if (p <= 0 || t > 10.75) continue;
    const bob = Math.round(Math.sin(t * 3 + x) * 1.5), w = 24, h = 17;
    fb.rect(x - 1, y - 1 + bob, w + 2, h + 2, C.ink); fb.rect(x, y + bob, w, h, C.silver);
    const k = Math.floor(t * 6 + x) % 3;
    fb.gradV(x + 2, y + 2 + bob, w - 4, h - 6, k === 0 ? [C.plum, C.night] : k === 1 ? [C.crimson, C.ink] : [C.gM, C.gD]);
    fb.rect(x + 9, y + 5 + bob, 1, 5, C.white); fb.rect(x + 10, y + 6 + bob, 1, 3, C.white); fb.px(x + 11, y + 7 + bob, C.white);
    fb.hline(x + 2, x + 2 + Math.round((w - 5) * ((t * .7 + x / 50) % 1)), y + h - 3 + bob, C.red);
  }
  crowdLayer(t, cy, POP);
  title(2.24, 10.75);
  // janela "EDITANDO..." (plano 3)
  if (t >= 10.8) {
    const yy = Math.round(lerp(-50, 12, eo(seg(10.8, 11.1, t))));
    win(fb, 14, yy, 152, 46);
    const done = t >= 12.42;
    text(fb, done ? 'EDITADO POR: SHARINGAN' : 'EDITANDO VÍDEO' + '...'.slice(0, 1 + Math.floor(t * 4) % 3), 24, yy + 10, done ? C.auL : C.white, C.ink);
    if (done) text(fb, '✓', 150, yy + 10, C.lime, C.ink);
    const p = clamp((t - 11.0) / (11.8 - 11.0), 0, 1);
    bar(fb, 24, yy + 26, 104, p, C.gL, C.gM);
    const pct = Math.round(p * 100) + '%'; text(fb, pct, 160 - textW(pct) - 4, yy + 26, p >= 1 ? C.yellow : C.silver, C.ink);
    if (done) { sparkle(fb, 20, yy + 6, t); sparkle(fb, 160, yy + 38, t + .3); }
  }
}

// ——— PLANO 4–5: aba Moldes ———
const PROMPT = 'Quero edição em pixel art, estética sombria de circo, legenda em caixa de diálogo e trilha 8-bit.';
function shotMoldes(t) {
  menuBG(fb, t);
  const X = 6, Y = 10, Wd = 168, Hd = 190;
  win(fb, X, Y, Wd, Hd);
  // abas
  const tabs = ['ROTEIRO', 'MOLDES', 'THUMBS']; let tx = X + 8; const sel = t >= 13.74 ? 1 : 0;
  const tabX = [];
  tabs.forEach((s, i) => { const w = textW(s) + 10; tabX.push(tx); fb.rect(tx, Y + 8, w, 14, i === sel ? C.au : C.ink); fb.rect(tx + 1, Y + 9, w - 2, 12, i === sel ? C.crimson : C.night); text(fb, s, tx + 5, Y + 11, i === sel ? C.auL : C.steel, C.ink); tx += w + 3; });
  if (t < 14.3) { const hx = lerp(tabX[0], tabX[1], eo(seg(13.55, 13.72, t))); hand(fb, Math.round(hx) - 2, Y + 24, t, t > 13.74 ? false : true); }
  fb.hline(X + 6, X + Wd - 7, Y + 23, C.au);
  if (t < 18.88) {
    text(fb, 'NOVO MOLDE', X + 10, Y + 32, C.auL, C.ink);
    text(fb, 'Como deve ser o vídeo?', X + 10, Y + 44, C.silver, C.ink);
    fb.rect(X + 9, Y + 56, Wd - 18, 76, C.ink); fb.rect(X + 10, Y + 57, Wd - 20, 74, C.night);
    const n = Math.max(0, Math.floor((t - 15.9) * 37)); const typed = PROMPT.slice(0, n);
    const lines = wrap(PROMPT, Wd - 30); let used = 0, cx = X + 14, cyy = Y + 61;
    lines.forEach((ln, i) => { const vis = ln.slice(0, Math.max(0, n - used)); used += ln.length + 1; if (vis.length) { const e = text(fb, vis, X + 14, Y + 61 + i * 12, C.white, null); if (vis.length > 0) { cx = e + 1; cyy = Y + 61 + i * 12; } } });
    if (Math.floor(t * 3) % 2 === 0 && t > 15.3) text(fb, '_', n === 0 ? X + 14 : cx, cyy, C.gL, null);
    // botão salvar
    const pressed = t >= 18.4;
    fb.rect(X + 44, Y + 140, 80, 16, C.ink); fb.rect(X + 45, Y + 141, 78, 14, pressed ? C.au : C.plum);
    text(fb, pressed ? 'MOLDE SALVO ✓' : 'SALVAR MOLDE', X + 84 - Math.round(textW(pressed ? 'MOLDE SALVO ✓' : 'SALVAR MOLDE') / 2), Y + 145, pressed ? C.ink : C.white, null);
    if (t > 17.9 && t < 18.4) hand(fb, X + 32, Y + 145, t);
    // Mascote espiando no rodapé do painel
    const prev = fb.clip; fb.clip = [X + 3, Y + 3, X + Wd - 3, Y + Hd - 3];
    sharinganAt(X + 140, Y + Hd + 58 - Math.round(eo(seg(14.3, 14.8, t)) * 22), { pose: 'cross', t });
    fb.clip = prev;
  } else {
    // lista de estilos + prévia
    text(fb, 'ESTILO DE EDIÇÃO', X + 10, Y + 32, C.auL, C.ink);
    const rows = ['SIMPLES', 'COMPLEXA', 'CINEMATOGRÁFICA'], cur = t < 21.54 ? 0 : t < 22.7 ? 1 : 2;
    const mv = cur === 0 ? 0 : cur === 1 ? 1 * eo(seg(21.54, 21.7, t)) : 1 + eo(seg(22.7, 22.86, t));
    rows.forEach((s, i) => text(fb, s, X + 26, Y + 48 + i * 13, i === cur ? C.yellow : C.silver, C.ink));
    hand(fb, X + 12, Math.round(Y + 48 + mv * 13), t, !(t > 22.86));
    // prévia
    const px0 = 18, py0 = 98, pw = 144, ph = 92;
    fb.rect(px0 - 2, py0 - 2, pw + 4, ph + 4, C.ink); fb.rect(px0 - 1, py0 - 1, pw + 2, ph + 2, C.au);
    preview(t, px0, py0, pw, ph, cur);
    PREV = { x: px0, y: py0, w: pw, h: ph, duo: cur === 0 };
  }
}
let PREV = null;
function preview(t, x0, y0, w, h, lvl) {
  const prev = fb.clip; fb.clip = [x0, y0, x0 + w, y0 + h];
  const pan = lvl >= 1 ? Math.round(t * 10) % 60 : 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    let c = y < y0 + 58 ? (lvl === 0 ? C.silver : ((Math.floor((x + pan * .5) / 10) & 1) ? C.crimson : C.night)) : (lvl === 0 ? C.steel : ((y - y0) % 6 === 0 ? C.umber : C.brown));
    fb.d[y * W + x] = c;
  }
  if (lvl >= 1) for (let k = 0; k < 4; k++) { const bx = x0 + ((k * 46 - pan + 400) % 184) - 20; fb.rect(bx, y0 + 30, 12, 28, C.dbrown); fb.rect(bx + 1, y0 + 31, 10, 6, C.amber); }
  if (lvl >= 2) spotlight(fb, x0 + w / 2, y0, 4, x0 + w / 2, y0 + h - 18, 26, y0 + h);
  clownAt(x0 + w / 2 - 14, y0 + h - 22, { walk: lvl >= 1 ? Math.floor(t * 8) : 0, arms: lvl >= 2 ? 'wave' : 'down', blink: blinkAt(t) });
  if (lvl >= 1) { text(fb, lvl >= 2 ? 'ATO I' : 'TÍTULO', x0 + 6, y0 + 6, C.auL, C.ink); }
  if (lvl >= 2) { fb.rect(x0, y0, w, 11, C.ink); fb.rect(x0, y0 + h - 11, w, 11, C.ink); text(fb, 'ATO I', x0 + w / 2 - 12, y0 + 14, C.auL, C.ink); sparkle(fb, x0 + 20, y0 + 40, t); sparkle(fb, x0 + w - 24, y0 + 30, t + .4); }
  fb.clip = prev;
}

// ——— PLANO 6: o workflow como um loop no picadeiro (visto de cima) ———
const NODES = [['PEDIR', 0], ['ENTREGAR', 1], ['CORRIGIR', 2], ['APRENDER', 3]];
function shotLoop(t) {
  const pan = Math.round(lerp(14, 0, eo(seg(23.4, 25.0, t))));
  const cx = 90, cy = 108 + pan, R = 62;
  ringTop(fb, t, cx, cy, R);
  const pos = k => { const a = -Math.PI / 2 + k * Math.PI / 2; return [cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)]; };
  // trilha de setas em ciclo (cores girando)
  const fr = Math.floor(t * 12);
  for (let i = 0; i < 48; i++) { const a = -Math.PI / 2 + i / 48 * 6.283, x = cx + Math.cos(a) * (R - 12), y = cy + Math.sin(a) * (R - 12); const ph = ((i - fr) % 6 + 6) % 6; fb.px(x, y, [C.yellow, C.amber, C.orange, C.rust, C.dbrown, C.dbrown][ph]); if (ph === 0) fb.px(x + 1, y, C.yellow); }
  // ficha do Mascote dando voltas (acelera)
  const s0 = 24.3; const u = t < s0 ? 0 : (t - s0) / 2.2 + Math.max(0, t - 26.1) ** 2 * .35;
  const a = -Math.PI / 2 + u * 6.283, gx = cx + Math.cos(a) * (R - 12), gy = cy + Math.sin(a) * (R - 12);
  const passed = k => u >= k / 4 - .02;
  NODES.forEach(([s, k]) => {
    const [x, y] = pos(k), lit = t >= s0 && passed(k);
    shadedDisc(fb, x, y, 6, lit ? C.auL : C.steel, lit ? C.au : C.slate, lit ? C.auD : C.dslate);
    const w = textW(s) + 10, lx = clamp(Math.round(x - w / 2), 2, W - w - 2), ly = Math.round(k === 0 ? y - 26 : k === 2 ? y + 10 : y - 24);
    win(fb, lx, ly, w, 16); text(fb, s, lx + 5, ly + 5, lit ? C.auL : C.silver, C.ink);
  });
  shadedDisc(fb, gx, gy - 2, 5, C.gL, C.gM, C.gD); fb.px(gx - 2, gy - 3, C.gW); fb.px(gx + 2, gy - 3, C.gW); fb.disc(gx, gy - 8, 1.5, C.night);
  // centro: "APRENDIZADO CONSTANTE"
  if (t >= 26.14) { const f = seg(26.14, 26.4, t); dissolveTextAt('APRENDIZADO', cy - 10, f, C.au); dissolveTextAt('CONSTANTE', cy + 2, seg(26.6, 26.85, t), C.auL); }
  else { const f = seg(24.3, 24.55, t); dissolveTextAt('WORKFLOW', cy - 4, f, C.white); }
  // letterbox herdado da prévia cinematográfica
  const lb = Math.round(22 * (1 - seg(24.4, 25.0, t)));
  if (lb > 0) { fb.rect(0, 0, W, lb, C.ink); fb.rect(0, H - lb - 120, W, lb, C.ink); }
}
function dissolveTextAt(s, y, f, col) { if (f <= 0) return; dissolveText(s, Math.round((W - textW(s)) / 2), y, col, f, 1); }

// ——— PLANO 7–8: batalha ———
const EN = { x: 40, feet: 142 }, PARTY = { cx: 136, feet: 182 };
function shotBattle(t) {
  battleBG(fb, t);
  spotlight(fb, 40, 0, 4, 40, 144, 26, 156); spotlight(fb, 140, 0, 4, 140, 184, 28, 200);
  // inimigo
  const appear = t >= 30.2, koStart = 34.1, gone = t >= 34.34;
  if (appear && !gone) {
    const hurt = t >= 34.0 && t < 34.1;
    const blinkKO = t >= koStart && Math.floor(t * 24) % 2 === 0;
    if (!blinkKO) { const s = badClap(t, hurt); fb.blit(s, EN.x - 26, EN.feet - 53 + (t < 30.35 ? Math.round((30.35 - t) * 80) : 0)); }
    const hp = t < 34.0 ? 1 : clamp(1 - (t - 34.0) / .1, 0, 1);
    text(fb, 'RESULTADO RUIM', EN.x - 30, EN.feet - 72, C.white, C.ink); bar(fb, EN.x - 30, EN.feet - 62, 60, hp, C.lime, C.green);
  }
  if (t > 29.88 && t < 30.4) smoke(EN.x, EN.feet - 20, 29.9, t, 8);
  if (t > 34.3 && t < 34.85) smoke(EN.x, EN.feet - 22, 34.34, t, 10, [C.white, C.silver, C.steel]);
  // dano
  if (t >= 34.0 && t < 34.8) { const u = (t - 34.0); text(fb, '-999', EN.x + 22, EN.feet - 30 - Math.round(Math.min(u, .25) * 40) + (u > .25 ? 0 : 0), C.yellow, C.ink, 1); }
  // golpe de caneta vermelha (correção)
  if (t >= 33.95 && t < 34.15) { const u = seg(33.95, 34.08, t); const x1 = lerp(EN.x + 30, EN.x - 26, u), y1 = lerp(EN.feet - 50, EN.feet - 4, u); fb.thick(EN.x + 30, EN.feet - 50, x1, y1, 1.5, C.red); fb.line(EN.x + 30, EN.feet - 50, x1, y1, C.white); }
  // Mascote (atrás) e Narrador (frente)
  let gpose = t < 29.88 ? 'cross' : t < 30.4 ? 'cast' : t < 35.22 ? 'cross' : 'cast';
  const lv = t >= 35.22;
  if (lv) for (let r = 0; r < 3; r++) { const rr = ((t - 35.22) * 40 + r * 12) % 36; for (let a = 0; a < 60; a++) { const q = a / 60 * 6.28; fb.px(PARTY.cx + 22 + Math.cos(q) * rr, 100 + Math.sin(q) * rr * .8, bayer(a, r) < .6 ? C.gW : C.gL); } }
  sharinganAt(PARTY.cx + 22, PARTY.feet - 30 + Math.round(Math.sin(t * 2.5) * 1.5), { pose: gpose, t });
  let cx = PARTY.cx - 12, hop = 0, arms = 'down';
  if (t >= 28.6 && t < 29.4) arms = 'point';
  if (t >= 31.4 && t < 32.2) arms = 'thumb';
  if (t >= 33.75 && t < 34.7) {   // antecipação → salto → golpe → volta
    const a = seg(33.75, 33.85, t), b = seg(33.85, 33.98, t), c = seg(34.4, 34.7, t);
    cx = lerp(cx, 78, eo(b)) + (cx - 78) * eo(c); hop = -Math.round(Math.sin(b * Math.PI) * 10) + (a > 0 && b === 0 ? 1 : 0) - Math.round(Math.sin(c * Math.PI) * 6);
    arms = b > 0 && c === 0 ? 'cast' : 'down';
  }
  if (t >= 35.22) arms = 'up';
  clownAt(cx, PARTY.feet + hop, { arms, blink: blinkAt(t), breath: Math.floor(t * 1.5) % 2 === 0, walk: 0 }, true);
  // janelas
  if (t >= 30.3 && t < 32.2) topMsg(fb, 'RESULTADO RUIM APARECEU!', t - 30.3);
  if (t >= 32.18 && t < 34.0) {
    const xx = Math.round(lerp(-90, 4, eo(seg(32.18, 32.45, t))) + (t > 33.75 ? -eo(seg(33.75, 33.95, t)) * 94 : 0));
    win(fb, xx, 150, 84, 54);
    const opts = ['CORRIGIR', 'REFAZER', 'FUGIR']; const cur = t < 33.0 ? 1 : 0;
    const my = t < 33.0 ? 1 : 1 - eo(seg(33.0, 33.15, t));
    opts.forEach((s, i) => text(fb, s, xx + 22, 160 + i * 13, i === 2 ? C.slate : (i === cur ? C.yellow : C.white), C.ink));
    hand(fb, xx + 7, Math.round(160 + my * 13), t, !(t > 33.15 && t < 33.72));
  }
  if (t >= 34.0 && t < 35.22) topMsg(fb, 'CORRIGIR!', t - 34.0, 6, C.auL);
  if (t >= 35.22) topMsg(fb, 'SHARINGAN SUBIU DE NÍVEL!', t - 35.22, 6, C.auL);
  if (t >= 35.88) {
    const yy = Math.round(lerp(-40, 30, eo(seg(35.88, 36.15, t))));
    win(fb, 16, yy, 148, 36, 'ouro');
    text(fb, 'APRENDEU:', 26, yy + 8, C.auL, C.ink); text(fb, 'NUNCA REPETIR ESTE ERRO', 26, yy + 21, C.white, C.ink);
    sparkle(fb, 156, yy + 6, t); sparkle(fb, 22, yy + 30, t + .3);
  }
}

// ——— PLANO 9: tela de status ———
function shotStatus(t) {
  menuBG(fb, t);
  win(fb, 8, 12, 164, 186);
  const prev = fb.clip; fb.clip = [11, 15, 169, 195];
  const pose = t >= 42.14 ? 'cast' : 'cross';
  if (t >= 42.14) for (let r = 0; r < 3; r++) { const rr = ((t - 42.14) * 40 + r * 12) % 40; for (let a = 0; a < 60; a++) { const q = a / 60 * 6.28; fb.px(46 + Math.cos(q) * rr, 70 + Math.sin(q) * rr, bayer(a, r) < .6 ? C.gW : C.gL); } }
  sharinganAt(46, 150 + Math.round(Math.sin(t * 2.5) * 1.5), { pose, t });
  fb.clip = prev;
  const x = 86;
  text(fb, 'SHARINGAN', x, 24, C.auL, C.ink, 2);
  // contadores acelerando
  const g = seg(40.5, 42.14, t), acc = g * g;
  const lv = Math.round(lerp(8, 99, acc)), uses = Math.round(lerp(1, 9999, acc ** 1.5));
  text(fb, 'LV', x, 50, C.silver, C.ink); text(fb, String(lv), x + 16, 46, lv >= 99 ? C.yellow : C.white, C.ink, 2);
  text(fb, 'USOS', x, 72, C.silver, C.ink); text(fb, String(uses), x + 28, 72, C.white, C.ink);
  text(fb, 'INT', x, 90, C.silver, C.ink); bar(fb, x + 20, 90, 54, lerp(.32, 1, acc), C.gL, C.gM);
  text(fb, 'EDIÇÃO', x, 104, C.silver, C.ink); bar(fb, x + 34, 104, 40, lerp(.45, 1, acc), C.auL, C.au);
  text(fb, 'ESTILOS', x, 118, C.silver, C.ink); text(fb, t >= 42.14 ? 'TODOS' : String(Math.round(lerp(3, 60, acc))), x + 46, 118, C.white, C.ink);
  if (t >= 42.14) {
    const fl = Math.floor(t * 8) % 2;
    text(fb, 'INT MAX!', x + 4, 140, fl ? C.yellow : C.white, C.ink, 2);
    sparkle(fb, x + 2, 136, t); sparkle(fb, 164, 160, t + .4); sparkle(fb, x + 60, 134, t + .2);
  }
  // linha do topo: frase-chave
  if (t >= 40.5 && t < 42.14) text(fb, 'MAIS USO = MAIS INTELIGENTE', 24, 180, C.gL, C.ink);
}

// ——— PLANO 10–11: bastidores e baús ———
const CHX = [98, 124, 150];
function shotBackstage(t, noUI = false) {
  const camx = 200 * eio(seg(43.3, 45.5, t));
  backstage(fb, camx, t);
  const walking = t < 45.5;
  const floor = 186;
  // baús surgem da fumaça
  const make = 46.88;
  if (t > 46.5 && t < 47.3) CHX.forEach((x, i) => smoke(x, floor - 10, 46.6 + i * .06, t, 7));
  if (t >= make) CHX.forEach((x, i) => {
    const o = [47.38, 48.04, 48.76][i], open = t >= o ? 1 : 0;
    fb.blit(chest(open, open && t < o + .6), x - 12, floor - 22);
    if (open) {   // item sobe do baú
      const u = eo(seg(o, o + .35, t)); let ix = x, iy = floor - 30 - u * 22;
      if (t >= 49.72) { const v = eo(seg(49.72, 50.1, t)); ix = lerp(x, 62 + (i - 1) * 20, v); iy = lerp(iy, 112, v); }
      const ic = [ICON.thumb, ICON.title, ICON.desc][i](); fb.blit(ic, ix - 9, iy - 7 + Math.round(Math.sin(t * 4 + i) * 1));
      if (t < o + .5) { sparkle(fb, ix - 10, iy - 8, t); sparkle(fb, ix + 10, iy + 4, t + .3); }
    }
  });
  // Mascote flutua atrás, Narrador anda
  sharinganAt(30, floor - 18 + Math.round(Math.sin(t * 2.5) * 2), { pose: t >= 46.44 && t < 47.0 ? 'snap' : t >= 49.72 ? 'cast' : 'cross', t });
  let arms = t >= 49.72 ? 'up' : 'down';
  clownAt(62, floor, { walk: walking ? Math.floor(t * 8) : 0, arms, blink: blinkAt(t), breath: !walking && Math.floor(t * 1.5) % 2 === 0 });
  // mensagens
  if (noUI) return;
  if (t >= 47.38 && t < 49.72) { const k = t < 48.04 ? 0 : t < 48.76 ? 1 : 2, s = ['OBTEVE: THUMBNAILS!', 'OBTEVE: TÍTULOS!', 'OBTEVE: DESCRIÇÕES!'][k]; topMsg(fb, s, t - [47.38, 48.04, 48.76][k], 6, C.auL); }
  if (t >= 49.72) {
    const yy = 6; win(fb, 22, yy, 136, 42, 'ouro');
    centerText(fb, 'TUDO 100%', yy + 8, C.white, C.ink, 2); centerText(fb, 'AUTOMÁTICO', yy + 28, C.auL, C.ink);
    sparkle(fb, 28, yy + 6, t); sparkle(fb, 152, yy + 34, t + .3);
  }
}

// ——— PLANO 12: a carta (DM) ———
function shotDM(t) {
  shotBackstage(Math.min(t, 51.2), true);
  for (let y = 0; y < DLG.y; y++) for (let x = 0; x < W; x++) if (bayer(x, y) < .5) fb.d[y * W + x] = C.ink;   // escurece o fundo
  const yy = Math.round(lerp(H, 30, eo(seg(51.24, 51.55, t))));
  win(fb, 12, yy, 156, 168);
  centerText(fb, 'CHAME NA DM', yy + 12, C.auL, C.ink, 2);
  centerText(fb, 'INSTAGRAM', yy + 34, C.silver, C.ink);
  // carta
  const fly = seg(53.0, 53.6, t), lx = 73 + Math.round(fly * 60), ly = yy + 52 - Math.round(eo(fly) * 120);
  if (fly < 1) fb.blit(letter(0), lx, ly);
  if (fly > 0) for (let i = 0; i < 8; i++) { const u = fly - i * .04; if (u < 0) continue; sparkle(fb, 90 + Math.round(u * 60) - 4, yy + 64 - Math.round(eo(u) * 120) + i * 3, t + i * .1, C.gW, C.gL); }
  centerText(fb, '@seucanal', yy + 88, C.white, C.ink);
  const pressed = t >= 52.88, sent = t >= 53.6;
  fb.rect(46, yy + 108, 88, 18, C.ink); fb.rect(47, yy + 109, 86, 16, pressed ? C.au : C.crimson);
  const bl = sent ? 'ENVIADO ✓' : 'ENVIAR ▶'; text(fb, bl, 90 - Math.round(textW(bl) / 2), yy + 114, pressed ? C.ink : C.white, null);
  if (t > 52.2 && t < 52.88) hand(fb, 34, yy + 114, t); if (t >= 52.88 && t < 53.2) hand(fb, 36, yy + 115, t, false);
  if (sent) centerText(fb, 'SÓ CHAMAR!', yy + 140, C.gL, C.ink);
}

// ——— PLANO 13: final — a pergunta respondida ———
function shotFinal(t) {
  const st = stage(t, { spot: true, allOn: t >= 57.62 });
  const feet = st.sy(TENT.floor);
  const pose = t >= 58.36 ? 'bow' : t >= 57.62 ? 'cast' : 'cross';
  sharinganAt(LAMPX + 4, st.lampY + 2 + Math.round(Math.sin(t * 2.5) * 1.5), { pose, t });
  clownAt(64, feet, { arms: t >= 57.62 ? 'wave' : 'down', blink: blinkAt(t), breath: Math.floor(t * 1.5) % 2 === 0 });
  const R = (t - 57.62) * 260;
  crowdLayer(t, CY_END, POP, x => t >= 57.62 && Math.hypot(x - LAMPX, CROWD_Y - 14 - st.lampY) < R);
  // pergunta
  if (t < 58.6) {
    const yy = Math.round(lerp(-70, 10, eo(seg(54.24, 54.55, t))) + (t > 58.3 ? -eo(seg(58.3, 58.6, t)) * 90 : 0));
    win(fb, 8, yy, 164, 58);
    const q1 = 'ELA CONSEGUE EDITAR', q2 = 'EM QUALQUER ESTILO?'; const n = Math.floor((t - 54.4) * 40);
    centerText(fb, q1.slice(0, Math.max(0, n)), yy + 9, C.white); if (n > q1.length) centerText(fb, q2.slice(0, n - q1.length), yy + 21, C.white);
    // SIM / NÃO + cursor que hesita
    const chosen = t >= 57.62, fl = chosen && Math.floor(t * 12) % 2 === 0;
    text(fb, 'SIM', 50, yy + 39, chosen ? (fl ? C.white : C.yellow) : C.white, C.ink);
    text(fb, 'NÃO', 112, yy + 39, chosen ? C.slate : C.white, C.ink);
    if (n > q1.length + q2.length) {
      // NÃO → SIM → NÃO → SIM (para e hesita) → escolhe
      const keys = [[55.0, 1], [56.12, 0], [56.5, 1], [56.8, 0]]; let pos = 1, from = 1, k0 = 55.0;
      for (const [k, p] of keys) if (t >= k) { from = pos; pos = p; k0 = k; }
      const mx = lerp(from, pos, eo(seg(k0, k0 + .12, t)));
      hand(fb, Math.round(lerp(38, 100, mx)), yy + 39, t, !(t >= 56.95 && t < 57.62));
    }
  }
  if (t >= 58.5) title(58.5, 99, 18);
}

// ——— roteiro dos planos ———
function sceneAt(t) {
  if (t < 13.45) return shotStage;
  if (t < 23.3) return shotMoldes;
  if (t < 28.55) return shotLoop;
  if (t < 38.02) return shotBattle;
  if (t < 43.3) return shotStatus;
  if (t < 51.24) return shotBackstage;
  if (t < 54.24) return shotDM;
  return shotFinal;
}

function render(t) {
  tt = t;
  fb.clip = [0, 0, W, H];
  const sc = sceneAt(t); PREV = null; sc(t);
  // rodapé abaixo da legenda (zona da interface do Reels): escuro, com a última fileira da plateia nos planos do palco
  for (let y = DLG.y + DLG.h; y < H; y++) for (let x = 0; x < W; x++) fb.d[y * W + x] = bayer(x, y) < .2 ? C.night : C.ink;
  if (sc === shotStage || sc === shotFinal) crowd(fb, 276, t, 3, [C.night, C.night]);
  // legenda (caixa de diálogo)
  if (!Q.has('nosub')) {
    const s = SUBS.find(c => t >= c.t0 && t < c.t1);
    if (s) dialog(fb, { text: s.text, words: s.words, t, portrait: portrait({ talk: talking(t), blink: blinkAt(t), smile: t >= 57.62 }) });
    else { win(fb, DLG.x, DLG.y, DLG.w, DLG.h); }
  }
  // chão abaixo da legenda (zona da interface do Reels)
  // paleta do plano
  let lut = LUT.full, lutB = null, pick = null;
  const swaps = [[9.38, LUT.gb4Keep], [9.64, LUT.nesKeep], [9.84, LUT.faded], [10.08, LUT.c4], [10.32, LUT.duo], [10.62, null]];
  for (const [k, L] of swaps) if (t >= k && t < 10.62) lut = L || LUT.full;
  if (t >= 5.6 && t < 5.7) lut = whiten(LUT.full, .5);
  if (PREV && PREV.duo) { lutB = LUT.duo; pick = (x, y) => x >= PREV.x && x < PREV.x + PREV.w && y >= PREV.y && y < PREV.y + PREV.h; }
  if (t >= 33.98 && t < 34.03) lut = whiten(LUT.full, .75);
  // final: mundo apagado até o SIM; a cor volta numa onda de dither saindo da lâmpada
  if (t >= 54.24) {
    const dim = darken(LUT.full, .5); for (const i of PROTECT) dim[i] = LUT.full[i];
    if (t < 57.62) lut = dim;
    else { const R = (t - 57.62) * 260; lutB = LUT.full; lut = dim; pick = (x, y) => Math.hypot(x - LAMPX, (y - 150) * 1.2) + bayer(x, y) * 14 < R; }
  }
  // transições: passos de paleta (nunca alpha)
  const stepFade = (a, b) => { const u = Math.max(seg(a, b, t) * (t < b ? 1 : 0), 0); return u; };
  if (t >= 43.1 && t < 43.3) lut = darken(lut, seg(43.1, 43.3, t));
  if (t >= 43.3 && t < 43.5) lut = darken(lut, 1 - seg(43.3, 43.5, t));
  if (t >= 59.5) lut = darken(lut, seg(59.5, 59.95, t));
  if (t >= 28.0 && t < 28.55) lut = whiten(lut, seg(28.2, 28.55, t));
  if (t >= 28.55 && t < 28.8) lut = whiten(lut, 1 - seg(28.55, 28.8, t));
  out.present(fb, lut, lutB, pick);
  // pós em RGB: mosaico, redemoinho, tremida
  const mos = (a, m, b) => t >= a && t < b ? (t < m ? 1 + 7 * seg(a, m, t) : 1 + 7 * (1 - seg(m, b, t))) : 1;
  out.post(u => {
    let n = Math.max(mos(13.2, 13.45, 13.7), mos(37.8, 38.02, 38.25), mos(54.0, 54.24, 54.45));
    if (t >= 22.95 && t < 23.3) n = 1 + 9 * seg(22.95, 23.3, t);
    if (t >= 23.3 && t < 23.68) n = 1 + 9 * (1 - seg(23.3, 23.68, t));
    if (t >= 28.0 && t < 28.55) { swirl(u, seg(28.0, 28.55, t) * 1.2); n = 1 + 5 * seg(28.1, 28.55, t); }
    if (n > 1) mosaic(u, n, t >= 22.95 && t < 23.3 ? 90 : W / 2, t >= 22.95 && t < 23.3 ? 144 : H / 2);
    shake(u, 5.6, t); shake(u, 33.98, t); shake(u, 57.62, t);
  });
  out.show();
}

// ——— eventos de som (fixos no tempo) ———
(function events() {
  for (let k = 0; k < 20; k++) { const t = .9 + k * .125; if (t < 3.3) ev(t, 'step'); }
  for (const [t] of POP) ev(t, 'pop');
  ev(2.24, 'spot'); ev(2.3, 'chime');
  for (let k = 0; k < 5; k++) ev(4.98 + k * .11, 'rub');
  ev(5.6, 'poof'); ev(5.62, 'rise');
  for (const t of [7.16, 7.4, 7.76]) ev(t, 'blip');
  for (const t of [9.38, 9.64, 9.84, 10.08, 10.32, 10.62]) ev(t, 'bitdrop');
  ev(10.8, 'slide'); ev(10.98, 'snap');
  for (let k = 0; k < 16; k++) ev(11.0 + k * .05, 'tick');
  ev(11.8, 'ding'); ev(12.42, 'jingle');
  ev(13.2, 'whoosh'); ev(13.72, 'select');
  for (let i = 0; i < PROMPT.length; i += 2) ev(15.9 + i / 37, 'key');
  ev(18.4, 'select'); ev(18.45, 'jingle');
  ev(18.9, 'slide'); ev(21.54, 'blip'); ev(22.7, 'blip'); ev(22.95, 'whoosh');
  ev(24.3, 'blip'); ev(26.14, 'chime');
  ev(28.0, 'swirl');
  ev(28.6, 'blip'); ev(29.88, 'poof'); ev(30.2, 'sting');
  ev(31.4, 'buzz');
  ev(32.18, 'slide'); ev(33.0, 'blip'); ev(33.72, 'select');
  ev(33.86, 'jump'); ev(33.96, 'slash'); ev(34.0, 'hit');
  for (let k = 0; k < 3; k++) ev(34.1 + k * .083, 'koblink');
  ev(34.34, 'vanish'); ev(34.42, 'jump');
  ev(35.22, 'levelup'); ev(35.88, 'jingle');
  ev(37.8, 'whoosh');
  { let tq = 40.5; while (tq < 42.1) { ev(tq, 'tick'); tq += Math.max(.035, .16 * (1 - (tq - 40.5) / 1.64)); } }
  ev(42.14, 'fanfare');
  ev(43.1, 'whoosh');
  for (let k = 0; k < 18; k++) { const t = 43.35 + k * .125; if (t < 45.5) ev(t, 'step'); }
  ev(46.44, 'snap'); ev(46.6, 'poof');
  ev(47.38, 'item'); ev(48.04, 'item'); ev(48.76, 'item'); ev(49.72, 'fanfare');
  ev(51.24, 'slide'); ev(52.88, 'select'); ev(53.0, 'whoosh'); ev(53.6, 'ding');
  ev(54.0, 'whoosh');
  ev(55.0, 'blip'); ev(56.12, 'blip'); ev(56.5, 'blip'); ev(56.8, 'blip');
  ev(57.62, 'select'); ev(57.64, 'final');
  ev(58.36, 'chime');
})();
EV.sort((a, b) => a.t - b.t);
window.EV = EV;
window.render = render;
render(Number(Q.get('t') || 0));
window.READY = true;
