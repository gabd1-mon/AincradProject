// props.js — objetos vivos da sala de montagem (todos respiram no tempo): moviola, máquina de escrever, arquivo MOLDES,
// placa ERRO, lápis gigante, lâmpada da ideia, livros, telefone de castiçal, engrenagem do aprendizado, cartões (thumbnail,
// título, descrição), rolo de filme, claquete, tesoura, nuvem de POOF.
import * as T from './toon.js';
import { P, ribbon, fillLocal, glove } from './parts.js';
import { clamp, lerp, TAU, hash } from '/core/lib.js';
const { shape, stroke, ell, arc, spline, quad, push, pop, translate, rotate, scale, S, rect, rr, text } = T;
const LIME = (px) => `${px}px Limelight`, FELL = (px) => `${px}px "IM Fell English SC"`, SHRK = (px) => `${px}px Shrikhand`;

// ——— rolo de filme (disco com 3 furos girando) ———
export function reel(x, y, r, spin = 0, o = {}) {
  push(); translate(x, y);
  shape(ell(0, 0, r, r, 40), { fill: o.fill || P.mid, lw: S.lw * .9, shade: () => fillLocal([...arc(-r * .12, -r * .12, r * 1.02, r * 1.02, -Math.PI / 2, Math.PI / 2, 16), [r * 2, r * 2], [r * 2, -r * 2]], P.dmid) });
  shape(ell(0, 0, r * .62, r * .62, 30), { fill: P.dark, lw: S.lw * .5 });
  for (let i = 0; i < 3; i++) { const a = spin + i / 3 * TAU; push(); rotate(a); shape(ell(r * .78, 0, r * .13, r * .11, 14), { fill: P.ink, lw: S.lw * .4 }); pop(); }
  for (let i = 0; i < 3; i++) { const a = spin + Math.PI / 3 + i / 3 * TAU; push(); rotate(a); shape(ell(r * .4, 0, r * .16, r * .1, 14), { fill: P.mid, lw: S.lw * .4 }); pop(); }
  shape(ell(0, 0, r * .14, r * .14, 14), { fill: P.light, lw: S.lw * .5 });
  pop();
}
// tira de filme (fotogramas) ao longo de uma linha central
export function filmStrip(c, w = 40, o = {}) {
  shape(ribbon(c, w, w, false), { fill: P.ink, lw: S.lw * .5 });
  // fotogramas claros
  let acc = 0;
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1], b = c[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += d;
    if (i % (o.every || 3) === 0) { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]); push(); translate(b[0], b[1]); rotate(ang); shape(rect(-w * .32, -w * .3, w * .64, w * .6), { fill: o.frameCol || P.light, stroke: false, boil: 0 }); pop(); }
  }
}

// ——— moviola ——— o: { x,y (chão), k, sy, spin, crank(rad), screen(x0,y0,w,h) }
export function moviola(o) {
  const k = o.k || 1; push(); translate(o.x, o.y); scale(k); scale(1 / (o.sy || 1) ** .5, o.sy || 1);
  const lw = S.lw;
  // pernas
  for (const [x0, x1] of [[-120, -112], [120, 128]]) shape(ribbon([[x0 + 40, -270], [x1 + 40, 0]], 18, 18), { fill: P.dark, lw: lw * .8 });
  for (const [x0, x1] of [[-130, -140], [130, 142]]) shape(ribbon([[x0, -262], [x1, 0]], 22, 22), { fill: P.ink, lw: lw * .8 });
  shape(rect(-134, -150, 268, 16), { fill: P.dark, lw: lw * .7 });
  // reels atrás
  const sp = o.spin || 0;
  reel(196, -650, 76, -sp * 1.3, { fill: P.light });
  // filme entre os rolos e a cabeça
  filmStrip(spline([[196, -574], [160, -540], [80, -560], [40, -600], [56, -690]], false, 6), 26, { every: 4 });
  reel(30, -680, 82, sp, { fill: P.light });
  // gabinete 3D (visto de cima)
  shape([[-150, -470], [150, -470], [190, -500], [-110, -500]], { fill: P.mid, lw });
  shape([[150, -470], [190, -500], [190, -290], [150, -260]], { fill: P.dark, lw });
  shape(rect(-150, -470, 300, 210), { fill: P.dmid, lw, shade: () => fillLocal([[110, -480], [160, -480], [160, -250], [110, -250]], P.dark) });
  // painel: botões e mostrador
  for (const x of [-100, -60]) shape(ell(x, -300, 13, 13, 16), { fill: P.white, lw: lw * .6 });
  shape(ell(40, -340, 46, 46, 30), { fill: P.paper, lw: lw * .7 });
  push(); translate(40, -340); rotate((o.spin || 0) * .3); stroke([[0, 0], [0, -36]], lw * .7); pop();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; stroke([[40 + Math.cos(a) * 36, -340 + Math.sin(a) * 36], [40 + Math.cos(a) * 44, -340 + Math.sin(a) * 44]], lw * .4); }
  shape(rr(-120, -440, 120, 40, 6), { fill: P.paper, lw: lw * .6 });
  text('MOVIOLA', -60, -419, { font: LIME(22), fill: P.ink });
  // manivela (lado direito)
  push(); translate(172, -380);
  shape(ell(0, 0, 16, 18, 16), { fill: P.mid, lw: lw * .7 });
  const ca = o.crank || 0; rotate(ca);
  shape(ribbon([[0, 0], [0, -64]], 12, 12), { fill: P.ink, lw: lw * .5 });
  shape(ell(0, -66, 14, 14, 14), { fill: P.white, lw: lw * .7 });
  pop();
  // visor (capuz) com tela
  shape([[-140, -500], [-10, -500], [-16, -600], [-134, -600]], { fill: P.dark, lw });
  shape([[-134, -600], [-16, -600], [8, -618], [-112, -618]], { fill: P.dmid, lw: lw * .8 });
  shape(rect(-126, -588, 102, 76), { fill: P.paper, lw: lw * .7 });
  if (o.screen) { const g = T.g; g.save(); const cl = shape(rect(-126, -588, 102, 76), { stroke: false, boil: 0 }); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(cl); o.screen(-126, -588, 102, 76); g.restore(); stroke(rect(-126, -588, 102, 76), lw * .7, { closed: true }); }
  pop();
}

// ——— máquina de escrever ——— o: { x,y, k, sy, carr (deslocamento do carro), keys:[índices apertados], lines:[texto], reveal (nº de caracteres), paperH }
export function typewriter(o) {
  const k = o.k || 1; push(); translate(o.x, o.y); scale(k); scale(1, o.sy || 1);
  const lw = S.lw, cx = o.carr || 0;
  // papel (atrás do rolo)
  const ph = o.paperH || 300;
  push(); translate(cx, 0);
  if (ph > 1) shape(rect(-170, -260 - ph, 340, ph + 20), { fill: P.white, lw: lw * .8, shade: () => fillLocal(rect(120, -270 - ph, 60, ph + 40), P.pale) });
  let left = o.reveal ?? 9999; const lines = o.lines || [];
  lines.forEach((ln, i) => { if (left <= 0) return; const s = ln.slice(0, left); left -= ln.length; text(s, -150, -230 - ph + 56 + i * 52, { font: i === 0 ? LIME(30) : FELL(36), fill: P.ink, align: 'left' }); });
  if (o.part === 'paper') { pop(); pop(); return; }
  // rolo
  shape(rr(-210, -282, 420, 44, 20), { fill: P.ink, lw });
  for (const s of [-1, 1]) shape(ell(s * 226, -260, 22, 26, 16), { fill: P.dark, lw: lw * .8 });
  shape(ribbon([[-250, -292], [-300, -320]], 12, 12), { fill: P.mid, lw: lw * .6 });
  pop();
  // corpo
  shape(spline([[-250, -236], [250, -236], [290, -40], [270, 0], [-270, 0], [-290, -40]], true, 4), { fill: P.dark, lw, shade: () => fillLocal([[180, -260], [320, -260], [320, 10], [200, 10]], P.ink) });
  shape(rr(-210, -228, 420, 36, 10), { fill: P.dmid, lw: lw * .6 });
  // teclas
  const pressed = new Set(o.keys || []);
  let idx = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 7 - (r === 2 ? 1 : 0); c++) {
    const x = -200 + c * 66 + r * 22, y = -160 + r * 52, pr = pressed.has(idx++) ? 8 : 0;
    stroke([[x, y + pr + 10], [x, y + 26]], lw * .6);
    shape(ell(x, y + pr, 24, 20, 16), { fill: P.white, lw: lw * .7 });
  }
  shape(rr(-120, -26 + (pressed.has(99) ? 6 : 0), 240, 22, 10), { fill: P.white, lw: lw * .7 });
  pop();
}

// ——— arquivo de gavetas ——— o: { x,y,k, sy, open (0..1), label }
export function cabinet(o) {
  const k = o.k || 1; push(); translate(o.x, o.y); scale(k); scale(1, o.sy || 1);
  const lw = S.lw;
  shape([[-130, -620], [130, -620], [160, -646], [-100, -646]], { fill: P.mid, lw });
  shape([[130, -620], [160, -646], [160, -26], [130, 0]], { fill: P.dark, lw });
  shape(rect(-130, -620, 260, 620), { fill: P.dmid, lw });
  const drawer = (y, lab, op) => {
    push(); translate(0, y + op * 60); scale(1 + op * .16);
    shape(rr(-112, -88, 224, 176, 8), { fill: op ? P.mid : P.dmid, lw: lw * .8 });
    shape(rr(-98, -70, 196, 70, 4), { fill: P.paper, lw: lw * .6 });
    if (lab) text(lab, 0, -33, { font: LIME(44), fill: P.ink });
    shape(rr(-40, 22, 80, 22, 10), { fill: P.light, lw: lw * .6 });
    pop();
  };
  drawer(-110, '', 0); drawer(-310, '', 0);
  // gaveta de cima (MOLDES) abre para a frente
  const op = o.open || 0;
  if (op > 0) shape([[-112 - op * 10, -500 + op * 40], [112 + op * 10, -500 + op * 40], [100, -600], [-100, -600]], { fill: P.dark, lw: lw * .6 });
  drawer(-510, o.label || 'MOLDES', op);
  pop();
}

// ——— placa ——— o: { x,y,k, rot, text, erase (0..1), text2, write (0..1), w,h }
export function sign(o) {
  const k = o.k || 1, w = o.w || 300, h = o.h || 130; push(); translate(o.x, o.y); scale(k); if (o.rot) rotate(o.rot);
  const lw = S.lw;
  shape(rr(-w / 2, -h / 2, w, h, 12), { fill: P.light, lw, shade: () => { fillLocal(rect(-w / 2, h / 2 - 22, w, 30), P.mid); } });
  for (let i = 0; i < 3; i++) stroke(quad([-w / 2 + 20, -h / 2 + 26 + i * 30], [0, -h / 2 + 18 + i * 30], [w / 2 - 20, -h / 2 + 30 + i * 30]), lw * .3, { line: P.mid });
  for (const [x, y] of [[-w / 2 + 18, -h / 2 + 18], [w / 2 - 18, -h / 2 + 18]]) shape(ell(x, y, 7, 7, 10), { fill: P.dark, lw: lw * .4 });
  if (o.text) {
    const g = T.g; text(o.text, 0, 6, { font: LIME(o.size || 72), fill: P.ink });
    if (o.erase) { const ex = -w / 2 + 10 + (w - 20) * o.erase; shape([[-w / 2 + 8, -h / 2 + 30], [ex, -h / 2 + 30], [ex, h / 2 - 24], [-w / 2 + 8, h / 2 - 24]], { fill: P.light, stroke: false, boil: .4 }); for (let i = 0; i < 4; i++) stroke(quad([-w / 2 + 20, -30 + i * 18], [lerp(-w / 2, ex, .5), -40 + i * 18], [ex - 10, -26 + i * 18]), lw * .3, { line: P.pale }); }
  }
  if (o.text2 && o.write > 0) {
    const g = T.g; g.save(); const cl = shape(rect(-w / 2, -h / 2, w * o.write, h), { stroke: false, boil: 0 }); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(cl);
    text(o.text2, 0, 8, { font: SHRK(o.size2 || 66), fill: P.ink }); g.restore();
  }
  pop();
}

// ——— lápis gigante ——— ponta em (x,y), ang = direção da ponta para o corpo
export function pencil(x, y, ang, k = 1) {
  push(); translate(x, y); rotate(ang); scale(k);
  const lw = S.lw;
  shape([[0, 0], [70, -26], [70, 26]], { fill: P.paper, lw });
  shape([[0, 0], [24, -9], [24, 9]], { fill: P.ink, lw: lw * .6 });
  shape(rect(70, -26, 380, 52), { fill: P.pale, lw, shade: () => fillLocal(rect(70, 8, 380, 20), P.light) });
  stroke([[70, -9], [450, -9]], lw * .4, { line: P.mid }); stroke([[70, 9], [450, 9]], lw * .4, { line: P.mid });
  shape(rect(450, -28, 46, 56), { fill: P.mid, lw }); for (const d of [462, 476]) stroke([[d, -26], [d, 26]], lw * .5);
  shape(rr(494, -26, 56, 52, 14), { fill: P.light, lw });
  pop();
}

// ——— lâmpada da ideia ——— o: { x,y,k, on (0..1), t }
export function bulb(o) {
  push(); translate(o.x, o.y); scale(o.k || 1);
  const lw = S.lw, on = o.on || 0;
  if (on > 0) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + (o.t || 0) * .5, r0 = 82, r1 = 82 + 50 * on * (i % 2 ? .7 : 1); shape(ribbon([[Math.cos(a) * r0, -40 + Math.sin(a) * r0], [Math.cos(a) * r1, -40 + Math.sin(a) * r1]], 10, 4), { fill: P.white, lw: lw * .6 }); }
  shape(spline([[-26, 30], [-34, 0], [-62, -30], [-62, -80], [-30, -110], [30, -110], [62, -80], [62, -30], [34, 0], [26, 30]], true, 6), { fill: on > .3 ? P.white : P.pale, lw });
  stroke([[-14, 10], [-10, -40], [-2, -56], [6, -40], [12, -56], [14, 10]], lw * .6);
  shape(rr(-30, 28, 60, 44, 6), { fill: P.mid, lw: lw * .8 }); for (const y of [40, 54]) stroke([[-28, y], [28, y + 4]], lw * .5);
  shape(ell(0, 76, 12, 8, 10), { fill: P.ink, lw: lw * .5 });
  pop();
}

// ——— livros empilhados ——— o: { x,y,k, sy }
export function books(o) {
  push(); translate(o.x, o.y); scale(o.k || 1); scale(1, o.sy || 1);
  const B = [[-90, -60, 190, 60, P.dmid], [-70, -110, 160, 50, P.light], [-84, -170, 176, 60, P.dark]];
  for (const [x, y, w, h, c] of B) { shape(rr(x, y, w, h, 6), { fill: c, lw: S.lw * .8 }); stroke([[x + 18, y + 8], [x + 18, y + h - 8]], S.lw * .4, { line: P.paper }); stroke([[x + w - 30, y + h * .5], [x + w - 6, y + h * .5]], S.lw * .4, { line: P.paper }); }
  pop();
}

// ——— telefone de castiçal ——— o: { x,y,k, sy, ring (0..1 tremor), off (fone tirado) }
export function phone(o) {
  const k = o.k || 1, j = o.ring ? Math.sin((o.t || 0) * 70) * 8 * o.ring : 0;
  push(); translate(o.x, o.y); scale(k); rotate(j * .01); scale(1, o.sy || 1);
  const lw = S.lw;
  shape(spline([[-80, 0], [-70, -30], [0, -40], [70, -30], [80, 0]], true, 5), { fill: P.ink, lw });
  shape(rect(-14, -330, 28, 300), { fill: P.ink, lw });
  shape(spline([[-16, -330], [-50, -380], [-52, -400], [52, -400], [50, -380], [16, -330]], true, 4), { fill: P.ink, lw, shade: () => fillLocal([[-30, -400], [-10, -400], [-8, -340], [-24, -360]], P.dmid) });
  shape(ell(0, -398, 50, 10, 20), { fill: P.dark, lw: lw * .6 });
  // gancho + fone
  shape(ribbon([[14, -280], [64, -300]], 10, 10), { fill: P.ink, lw: lw * .5 });
  if (!o.off) { push(); translate(70, -270 + j); shape(rr(-18, -60, 36, 120, 14), { fill: P.ink, lw }); shape(ell(0, -60, 30, 14, 16), { fill: P.dark, lw: lw * .6 }); pop(); }
  pop();
}

// ——— engrenagem do aprendizado ——— o: { x,y,r, ang, labels[] }
export function gear(o) {
  const r = o.r || 300, n = 12; push(); translate(o.x, o.y);
  const pts = [];
  for (let i = 0; i < n; i++) { const a0 = o.ang + i / n * TAU; for (const [da, rr_] of [[-.11, r], [-.07, r * 1.14], [.07, r * 1.14], [.11, r]]) pts.push([Math.cos(a0 + da) * rr_, Math.sin(a0 + da) * rr_]); }
  shape(pts, { fill: P.mid, lw: S.lw, shade: () => fillLocal([...arc(-r * .1, -r * .1, r * 1.2, r * 1.2, -Math.PI / 2, Math.PI / 2, 20), [r * 2, r * 2], [r * 2, -r * 2]], P.dmid) });
  shape(ell(0, 0, r * .78, r * .78, 60), { fill: P.light, lw: S.lw * .7 });
  shape(ell(0, 0, r * .2, r * .2, 30), { fill: P.dark, lw: S.lw * .8 });
  for (let i = 0; i < 4; i++) { const a = o.ang + i / 4 * TAU; stroke([[Math.cos(a) * r * .22, Math.sin(a) * r * .22], [Math.cos(a) * r * .76, Math.sin(a) * r * .76]], S.lw * .7); }
  (o.labels || []).forEach((lab, i) => {
    const a = o.ang + (i + .5) / 4 * TAU, x = Math.cos(a) * r * .5, y = Math.sin(a) * r * .5;
    const on = o.hi === i;
    push(); translate(x, y); shape(rr(-96, -28, 192, 56, 10), { fill: on ? P.white : P.paper, lw: S.lw * (on ? .9 : .6) }); text(lab, 0, 3, { font: LIME(lab.length > 7 ? 28 : 34), fill: P.ink }); pop();
  });
  pop();
}

// ——— cartões gerados ——— tipo: thumb | titulo | desc
export function genCard(type, x, y, k = 1, rot = 0) {
  push(); translate(x, y); rotate(rot); scale(k);
  const lw = S.lw;
  if (type === 'thumb') {
    shape(rr(-120, -70, 240, 140, 10), { fill: P.dark, lw });
    shape(rr(-108, -58, 216, 116, 6), { fill: P.light, lw: lw * .5 });
    shape(ell(-46, 4, 34, 34, 20), { fill: P.white, lw: lw * .6 }); for (const s of [-1, 1]) shape(ell(-46 + s * 11, -2, 6, 9, 10), { fill: P.ink, stroke: false, boil: 0 });
    stroke(quad([-62, 16], [-46, 28], [-30, 16]), lw * .6);
    shape([[22, -26], [22, 30], [70, 2]], { fill: P.white, lw: lw * .7 });
    text('THUMBNAIL', 0, 98, { font: LIME(28), fill: P.white, outlineW: 7, outlineCol: P.ink });
  } else if (type === 'titulo') {
    shape(rr(-130, -60, 260, 120, 10), { fill: P.paper, lw });
    text('TÍTULO', 0, -6, { font: SHRK(48), fill: P.ink });
    stroke([[-90, 30], [90, 30]], lw * .5, { line: P.mid });
  } else if (type === 'desc') {
    shape(rr(-100, -110, 200, 220, 8), { fill: P.white, lw, shade: () => fillLocal(rect(60, -120, 50, 240), P.pale) });
    shape(rr(-112, -126, 224, 30, 14), { fill: P.light, lw: lw * .7 }); shape(rr(-112, 96, 224, 30, 14), { fill: P.light, lw: lw * .7 });
    text('DESCRIÇÃO', 0, -70, { font: LIME(26), fill: P.ink });
    for (let i = 0; i < 5; i++) stroke([[-76, -30 + i * 26], [lerp(76, 20, hash(i) * .6), -30 + i * 26]], lw * .45, { line: P.dmid });
  }
  pop();
}

// ——— claquete ——— o: { x,y,k, rot, open (0..1) }
export function clapper(o) {
  push(); translate(o.x, o.y); scale(o.k || 1); if (o.rot) rotate(o.rot);
  const lw = S.lw;
  shape(rect(-110, -60, 220, 140), { fill: P.dark, lw });
  text('CENA 1', -40, -16, { font: LIME(22), fill: P.paper }); text('TOMADA 1', -30, 30, { font: LIME(22), fill: P.paper });
  stroke([[-100, 4], [100, 4]], lw * .4, { line: P.paper }); stroke([[-100, 50], [100, 50]], lw * .4, { line: P.paper });
  push(); translate(-110, -60); rotate(-(o.open || 0) * .7);
  shape(rect(0, -36, 220, 36), { fill: P.white, lw, shade: () => { for (let i = 0; i < 5; i++) fillLocal([[i * 50 + 10, -36], [i * 50 + 36, -36], [i * 50 + 14, 0], [i * 50 - 12, 0]], P.ink); } });
  pop();
  pop();
}
// ——— tesoura ——— (x,y) = ponto de corte, open (0..1)
export function scissors(x, y, ang, k = 1, open = 0) {
  push(); translate(x, y); rotate(ang); scale(k);
  for (const s of [-1, 1]) {
    push(); rotate(s * (.08 + open * .35));
    shape([[0, 0], [90, -6 * s], [96, 0], [10, 8 * s]], { fill: P.light, lw: S.lw * .7 });
    shape(ell(-46, 14 * s, 26, 18, 16), { fill: P.ink, lw: S.lw * .7 }); shape(ell(-46, 14 * s, 14, 9, 12), { fill: P.mid, stroke: false, boil: 0 });
    shape(ribbon([[-24, 10 * s], [4, 2 * s]], 12, 10), { fill: P.ink, lw: S.lw * .5 });
    pop();
  }
  shape(ell(0, 0, 6, 6, 10), { fill: P.dark, lw: S.lw * .4 });
  pop();
}

// ——— nuvem de POOF (bolotas espalhadas que crescem) ——— u = 0..1
export function poof(x, y, r, u, seed = 1) {
  if (u <= 0 || u >= 1) return;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = hash(i * 3.1 + seed) * TAU, d = r * (.3 + hash(i * 7.7 + seed) * .9) * (.4 + u * .9), rr_ = r * (.25 + hash(i * 5.3 + seed) * .3) * Math.sin(Math.min(1, u * 1.4) * Math.PI) ;
    if (rr_ > 2) shape(ell(x + Math.cos(a) * d, y + Math.sin(a) * d * .8 - u * r * .4, rr_, rr_ * .9, 20), { fill: i % 3 ? P.white : P.pale, lw: S.lw * .8 });
  }
}
// ——— avião de papel ———
export function plane(x, y, ang, k = 1) {
  push(); translate(x, y); rotate(ang); scale(k);
  shape([[60, 0], [-50, -36], [-30, 0]], { fill: P.white, lw: S.lw * .8 });
  shape([[60, 0], [-30, 0], [-50, 30]], { fill: P.pale, lw: S.lw * .8 });
  pop();
}
// ——— filme embolado (macarrão) ———
export function tangle(x, y, r, t, u = 1) {
  const n = Math.max(1, Math.round(9 * u));
  for (let i = 0; i < n; i++) {
    const cx = x + (hash(i * 3.3) - .5) * r * 1.6, cy = y + (hash(i * 5.1) - .5) * r * .9 + Math.sin(t * 6 + i) * 3, rx = r * (.3 + hash(i * 7.7) * .45), ry = rx * (.5 + hash(i * 1.9) * .5);
    const pts = T.ell(cx, cy, rx, ry, 28, hash(i) * 6).slice(0, 24);
    stroke(pts, 14, { line: P.ink }); stroke(pts, 4, { line: P.light, boil: .8 });
  }
}
