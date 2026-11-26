// sharingan.js — o Mascote (personagem original): corpo de feijão branco com colete escuro, cabeça redonda,
// orelhinhas, olhos de torta, braços de mangueira com luvas brancas e um rabo de fumaça que sai do bico da lamparina.
// O rabo de fumaça carrega o humor (feliz = ondula, triste = murcha, susto = reto e tremendo, bravo = zigue-zague).
// Coordenadas locais: origem = junção do rabo (base do tronco), y positivo para baixo; altura do corpo ≈ 300.
import * as T from './toon.js';
import { P, ribbon, union, fillLocal, pieEye, brow, mouth, glove, hose } from './parts.js';
import { clamp, lerp, TAU, hash } from '/core/lib.js';
const { shape, stroke, ell, arc, spline, quad, push, pop, translate, rotate, scale, dot, S, rect, rr } = T;

function clipTo(paths, fn) {
  const g = T.g, all = new Path2D(); paths.forEach(p => all.addPath(p));
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(all); fn(); g.restore();
}
export const star = (x, y, r, rot = 0, fill = P.white) => {
  const pts = []; for (let i = 0; i < 10; i++) { const a = rot + i / 10 * TAU - Math.PI / 2, rr_ = i % 2 ? r * .45 : r; pts.push([x + Math.cos(a) * rr_, y + Math.sin(a) * rr_]); }
  shape(pts, { fill, lw: S.lw * .7 });
};

// ——— Rabo de fumaça (em coordenadas do mundo) ———
// from = base do corpo, to = ponta (bico da lamparina) ou null (rabo solto, termina em caracol)
export function smokeTail(from, to, k, t, mood = 'happy', o = {}) {
  const free = !to; const B = to || [from[0] + 40 * k, from[1] + 170 * k];
  const A = from, dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const bend = (o.bend ?? 0.28) * L;
  const C = [(A[0] + B[0]) / 2 + nx * bend, (A[1] + B[1]) / 2 + ny * bend];
  const N = 18, pts = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, v = 1 - u;
    let x = v * v * A[0] + 2 * v * u * C[0] + u * u * B[0], y = v * v * A[1] + 2 * v * u * C[1] + u * u * B[1];
    let off = 0;
    if (mood === 'happy') off = Math.sin(u * Math.PI * 2.5 - t * 7) * 16 * k * Math.sin(u * Math.PI);
    else if (mood === 'sad') { off = Math.sin(u * Math.PI) * 6 * k; y += Math.sin(u * Math.PI) * 30 * k; }
    else if (mood === 'alarm') off = Math.sin(i * 2.7 + t * 40) * 3 * k;
    else if (mood === 'angry') off = ((i % 2) ? 1 : -1) * 14 * k * Math.sin(u * Math.PI);
    pts.push([x + nx * off, y + ny * off]);
  }
  if (free) { // caracol na ponta
    const e = pts[pts.length - 1];
    for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI * 1.4, r = (22 - i * 1.6) * k; pts.push([e[0] - r + Math.cos(a) * r, e[1] - Math.sin(a) * r * .9]); }
  }
  const c = mood === 'angry' ? pts : spline(pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1), false, 5);
  shape(ribbon(c, (o.w0 ?? 54) * k, (o.w1 ?? (free ? 6 : 14)) * k), { fill: P.white, lw: S.lw * .9 });
  // fiozinhos de fumaça dentro do rabo
  const m = Math.floor(c.length * .25), m2 = Math.floor(c.length * .55);
  if (c.length > 8) { stroke(c.slice(m, m + 4).map(p => [p[0] + 8 * k, p[1]]), S.lw * .45, { line: P.mid }); stroke(c.slice(m2, m2 + 3).map(p => [p[0] - 6 * k, p[1]]), S.lw * .45, { line: P.mid }); }
}

// ——— Chapéus (centro = topo da cabeça) ———
export function hat(type, k = 1, t = 0, o = {}) {
  if (!type || type === 'none') return;
  push(); scale(k, k); if (o.tilt) rotate(o.tilt);
  const lw = S.lw;
  if (type === 'turbante') {
    // pluma atrás
    const sw = Math.sin(t * 6) * 6;
    shape(ribbon(spline([[4, -26], [14, -70], [36 + sw, -104], [60 + sw, -112]], false, 6), 18, 4), { fill: P.white, lw: lw * .8 });
    shape(spline([[-70, -6], [-64, -40], [-30, -58], [10, -62], [50, -52], [72, -24], [68, 4], [0, 12]], true, 6), { fill: P.pale, shade: () => fillLocal([[30, -80], [90, -80], [90, 20], [40, 20]], P.light) });
    stroke(quad([-62, -16], [0, -50], [56, -40]), lw * .55); stroke(quad([-58, 0], [0, -26], [64, -12]), lw * .55);
    shape(ell(0, -18, 13, 16, 18), { fill: P.ink, lw: lw * .7 }); shape(ell(-4, -23, 4, 5, 10), { fill: P.white, stroke: false, boil: 0 });
  } else if (type === 'cartola') {
    shape(rr(-44, -120, 88, 122, 8), { fill: P.ink, lw, shade: () => fillLocal(rect(-44, -36, 88, 16), P.dmid) });
    shape(ell(0, 0, 82, 15, 30), { fill: P.ink, lw });
    shape(ribbon([[-30, -110], [-30, -56]], 6, 6), { fill: P.dark, stroke: false, boil: 0 });
  } else if (type === 'boina') {
    shape(spline([[-76, 4], [-70, -30], [-20, -52], [50, -46], [86, -14], [70, 10], [0, 8]], true, 6), { fill: P.dark, lw, shade: () => fillLocal([[-80, -12], [90, -12], [90, 20], [-80, 20]], P.ink) });
    shape(ribbon(spline([[0, -48], [6, -64], [16, -70]], false, 4), 10, 6), { fill: P.dark, lw: lw * .7 });
  } else if (type === 'caubói') {
    shape(spline([[-48, -6], [-44, -70], [-14, -90], [0, -76], [14, -90], [44, -70], [48, -6]], true, 6), { fill: P.dmid, lw, shade: () => fillLocal(rect(-50, -30, 100, 18), P.dark) });
    shape(spline([[-104, -30], [-80, -6], [0, 6], [80, -6], [104, -30], [92, 4], [0, 22], [-92, 4]], true, 6), { fill: P.dmid, lw });
  } else if (type === 'coroa') {
    const pts = [[-58, 4], [-62, -60], [-34, -26], [-16, -78], [0, -34], [16, -78], [34, -26], [62, -60], [58, 4]];
    shape(pts, { fill: P.white, lw, shade: () => fillLocal(rect(-70, -12, 140, 20), P.light) });
    for (const [x, y] of [[-62, -64], [-16, -82], [16, -82], [62, -64]]) shape(ell(x, y, 8, 8, 12), { fill: P.white, lw: lw * .7 });
    shape(ell(0, -6, 10, 10, 14), { fill: P.ink, lw: lw * .6 });
  } else if (type === 'capelo') {
    shape([[-50, 4], [-46, -30], [46, -30], [50, 4]], { fill: P.dark, lw });
    shape([[-110, -40], [0, -72], [110, -40], [0, -10]], { fill: P.ink, lw });
    const sw = Math.sin(t * 5) * .25;
    shape(ribbon(spline([[0, -42], [60, -38], [86 + sw * 20, 0], [88 + sw * 30, 40]], false, 5), 6, 6), { fill: P.white, lw: lw * .6 });
    shape(ribbon([[86 + sw * 30, 30], [90 + sw * 32, 66]], 16, 6), { fill: P.white, lw: lw * .6 });
  }
  pop();
}

// ——— O mascote ———
// p: { x,y,k, sx,sy, lean, t, mood(rabo), tailTo:[x,y] mundo | null, tailBend, eyes:{type,lx,ly,lid}, mouth:{type,open,w}, brows,
//      armL/armR/armL2/armR2: {x,y,hand,bend,rot,front,hk,via,item(fn)}, hat, hatTilt, headK, glasses, bandage, stars, faceX, blush, sweat }
export function sharingan(p) {
  const k = p.k || 1, t = p.t || 0;
  // rabo (mundo)
  const layer = p.layer || 'all';
  if (p.tail !== false && layer !== 'arms') smokeTail([p.x, p.y - 8 * k * (p.sy || 1)], p.tailTo || null, k, t, p.mood || 'happy', { bend: p.tailBend });
  push(); translate(p.x, p.y); scale(k); if (p.lean) rotate(p.lean); scale(p.sx || 1, p.sy || 1);
  const hk = p.headK || 1, hy = -160 - 58 * hk, fx = (p.faceX || 0) * 20;
  const arm = (key, s, sh) => {
    const A = p[key]; if (!A) return;
    let ang;
    if (A.via) { const c = spline([sh, ...A.via, [A.x, A.y]], false, 10); shape(ribbon(c, 14, 14), { fill: P.ink, lw: S.lw * .8 }); const q = c[c.length - 3]; ang = A.rot ?? Math.atan2(A.y - q[1], A.x - q[0]); }
    else { hose(sh, [A.x, A.y], A.bend ?? s * -16, 14); ang = A.rot ?? Math.atan2(A.y - sh[1], A.x - sh[0]); }
    if (A.item && A.itemBack) A.item(A.x, A.y, ang);
    glove(A.x, A.y, ang, A.hand || 'open', A.hk || 1.05, { flip: A.flip ?? s < 0 });
    if (A.item && !A.itemBack) A.item(A.x, A.y, ang);
  };
  const SH = { armL: [-52, -118, -1], armR: [52, -118, 1], armL2: [-50, -70, -1], armR2: [50, -70, 1] };
  if (layer === 'arms') { for (const key of ['armL2', 'armR2', 'armL', 'armR']) if (p[key]) arm(key, SH[key][2], SH[key].slice(0, 2)); pop(); return; }
  if (layer === 'all') for (const key of ['armL2', 'armR2', 'armL', 'armR']) if (p[key] && !p[key].front) arm(key, SH[key][2], SH[key].slice(0, 2));
  // corpo
  const torso = spline([[-30, -2], [-54, -40], [-62, -92], [-46, -140], [0, -156], [46, -140], [62, -92], [54, -40], [30, -2], [0, 6]], true, 6);
  const head = ell(0, hy, 74 * hk, 70 * hk, 48);
  const earL = ell(-72 * hk, hy + 4 * hk, 15 * hk, 22 * hk, 18), earR = ell(72 * hk, hy + 4 * hk, 15 * hk, 22 * hk, 18);
  const ps = union([torso, head, earL, earR], P.white);
  clipTo(ps, () => {
    fillLocal([...arc(-18 * hk, hy - 10 * hk, 78 * hk, 76 * hk, -Math.PI / 2, Math.PI / 2, 20), [200, hy + 120], [200, hy - 120]], P.light);
    fillLocal([[38, -150], [46, -100], [40, -40], [22, 2], [140, 2], [140, -150]], P.light);
  });
  clipTo([ps[0]], () => {
    fillLocal([[-90, -165], [-18, -165], [-26, -104], [-12, -44], [-16, 12], [-90, 12]], P.dark);
    fillLocal([[90, -165], [18, -165], [26, -104], [12, -44], [16, 12], [90, 12]], P.dark);
  });
  stroke([[-18, -150], [-26, -104], [-12, -44], [-16, 2]], S.lw * .6); stroke([[18, -150], [26, -104], [12, -44], [16, 2]], S.lw * .6);
  // orelhas: miolo
  stroke(arc(-72 * hk, hy + 4 * hk, 7 * hk, 12 * hk, Math.PI * .6, Math.PI * 1.4, 8), S.lw * .5); stroke(arc(72 * hk, hy + 4 * hk, 7 * hk, 12 * hk, -Math.PI * .4, Math.PI * .4, 8), S.lw * .5);
  // rosto
  const E = p.eyes || {}, ey = hy - 4 * hk, ex = 25 * hk;
  pieEye(fx - ex, ey, 20 * hk, 30 * hk, { ...E, lidCol: P.white, side: 1 });
  pieEye(fx + ex, ey, 20 * hk, 30 * hk, { ...E, lidCol: P.white, side: -1 });
  if (p.brows) { brow(fx - ex, ey - 44 * hk, 30 * hk, p.brows, -1); brow(fx + ex, ey - 44 * hk, 30 * hk, p.brows, 1); }
  if (p.glasses) { for (const s of [-1, 1]) stroke(ell(fx + s * ex, ey + 2, 27 * hk, 30 * hk, 30), S.lw * .8); stroke(quad([fx - ex + 26 * hk, ey - 4], [fx, ey - 14], [fx + ex - 26 * hk, ey - 4]), S.lw * .7); }
  const ny = hy + 30 * hk;
  shape(ell(fx * 1.3, ny, 12 * hk, 9 * hk, 16), { fill: P.ink, lw: S.lw * .6 });
  shape(ell(fx * 1.3 - 3, ny - 3, 3, 2.2, 8), { fill: P.white, stroke: false, boil: 0 });
  const M = p.mouth || { type: 'smile' };
  mouth(fx * 1.2, hy + 50 * hk, (M.w || 54) * hk, M.type, M);
  if (p.blush) { shape(ell(fx - ex - 18, hy + 34 * hk, 11, 6), { fill: P.light, stroke: false, boil: .3 }); shape(ell(fx + ex + 18, hy + 34 * hk, 11, 6), { fill: P.light, stroke: false, boil: .3 }); }
  if (p.sweat) for (const [sx, sy, r] of p.sweat) shape(spline([[sx, sy - r * 1.6], [sx + r, sy], [sx, sy + r], [sx - r, sy]], true, 5), { fill: P.white, lw: S.lw * .6 });
  // topete (sem chapéu)
  if (!p.hat || p.hat === 'none') shape(ribbon(spline([[0, hy - 66 * hk], [-6, hy - 92 * hk], [12, hy - 108 * hk], [26, hy - 92 * hk], [14, hy - 82 * hk]], false, 5), 16, 6), { fill: P.ink, lw: S.lw * .6 });
  push(); translate(0, hy - 58 * hk + (p.hatDy || 0)); hat(p.hat, hk * (p.hatK || 1), t, { tilt: p.hatTilt }); pop();
  if (p.bandage) {
    push(); translate(38 * hk, hy - 46 * hk); rotate(.5);
    for (const a of [0, Math.PI / 2]) { push(); rotate(a); shape(rr(-34, -10, 68, 20, 4), { fill: P.paper, lw: S.lw * .6 }); for (const d of [-14, 0, 14]) stroke([[d, -6], [d, 6]], S.lw * .35, { line: P.mid }); pop(); }
    pop();
  }
  if (p.stars) { const n = 4; for (let i = 0; i < n; i++) { const a = t * 7 + i / n * TAU; star(Math.cos(a) * 100 * hk, hy - 70 * hk + Math.sin(a) * 22 * hk, 16, t * 4 + i); } }
  if (layer === 'all') for (const key of ['armL2', 'armR2', 'armL', 'armR']) if (p[key] && p[key].front) arm(key, SH[key][2], SH[key].slice(0, 2));
  pop();
}
// ponto de mundo de um ponto local do mascote (para câmera/iris)
export function sharinganHead(p) { const k = p.k || 1, hk = p.headK || 1; return [p.x, p.y + (-160 - 58 * hk) * k * (p.sy || 1)]; }

// ——— A lamparina (sem rosto; é a casa do mascote) ———
// o: { x,y (base), k, sx, sy, shake, t, lid (0..1 tampa levantada), peek(fn) desenha algo sob a tampa }
export function lamp(o) {
  const k = o.k || 1, sh = o.shake ? [Math.sin(o.t * 90) * o.shake, Math.cos(o.t * 77) * o.shake * .4] : [0, 0];
  push(); translate(o.x + sh[0], o.y + sh[1]); scale(k); scale(o.sx || 1, o.sy || 1);
  const lw = S.lw;
  // alça
  shape(ribbon(spline([[-76, -58], [-122, -86], [-152, -62], [-130, -30], [-82, -30]], false, 6), 17, 17), { fill: P.dmid, lw: lw * .9 });
  // bico
  shape(spline([[52, -74], [100, -76], [146, -96], [176, -110], [180, -98], [152, -78], [104, -46], [62, -36]], true, 5), { fill: P.dmid, lw, shade: () => fillLocal([[40, -54], [200, -96], [200, -20], [40, -20]], P.dark) });
  shape(ell(176, -104, 8, 5, 14, -.5), { fill: P.ink, lw: lw * .5 });
  // tampa + algo espiando
  const lidUp = (o.lid || 0) * 46;
  if (o.peek && lidUp > 2) { push(); o.peek(0, -84); pop(); }
  // corpo
  shape(spline([[-92, -42], [-66, -78], [0, -90], [66, -78], [98, -46], [66, -22], [0, -16], [-66, -22]], true, 6), {
    fill: P.dmid, shade: () => {
      fillLocal([[-120, -40], [120, -48], [120, 0], [-120, 0]], P.dark);
      fillLocal(ribbon(spline([[-64, -64], [-30, -78], [10, -80]], false, 4), 9, 5), P.pale);
    }
  });
  stroke(quad([-88, -46], [0, -36], [94, -50]), lw * .55);
  // pé
  shape([[-34, -18], [34, -18], [48, 0], [-48, 0]], { fill: P.dark, lw });
  // tampa
  push(); translate(0, -lidUp); rotate(-(o.lid || 0) * .25);
  shape([...arc(0, -88, 42, 30, Math.PI, TAU, 16), ...arc(0, -88, 42, 8, 0, Math.PI, 10)], { fill: P.mid, lw: lw * .9, shade: () => fillLocal([[14, -140], [60, -140], [60, -80], [14, -80]], P.dmid) });
  shape(ell(0, -122, 9, 9, 14), { fill: P.dmid, lw: lw * .7 });
  pop();
  pop();
  return [o.x + sh[0] + 176 * k * (o.sx || 1), o.y + sh[1] - 104 * k * (o.sy || 1)];
}
