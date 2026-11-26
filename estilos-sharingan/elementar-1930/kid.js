// kid.js — o protagonista (estudante → cadete) e os colegas, no traço rubber-hose dos anos 30.
// Protagonista: cabelo curto cacheado escuro, óculos redondos pretos grossos, sorrisão, camiseta preta.
// Coordenadas locais: origem = entre os pés no chão, y para cima negativo; altura ≈ 560.
import * as T from './toon.js';
import { P, ribbon, union, fillLocal, pieEye, brow, mouth, glove, shoe, hose } from './parts.js';
import { clamp, lerp, TAU, hash } from '/core/lib.js';
import { C } from './style.js';
const { shape, stroke, ell, arc, spline, quad, push, pop, translate, rotate, scale, S, rect, rr, text } = T;
const LW = k => S.lw * k;

function clipTo(paths, fn) {
  const g = T.g, all = new Path2D(); paths.forEach(p => all.addPath(p));
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(all); fn(); g.restore();
}

// ——— cabelo cacheado: calota de bolinhas por cima da cabeça ———
function curls(hy, hk, style = 'curly') {
  const rx = 80 * hk, ry = 84 * hk;
  if (style === 'buzz') { shape([...arc(0, hy, rx * 1.02, ry * 1.02, Math.PI * 1.08, Math.PI * 1.92, 20), ...arc(0, hy - ry * .55, rx * .7, ry * .2, -.1, Math.PI + .1, 10).reverse()], { fill: P.dark, lw: LW(.7) }); return; }
  if (style === 'side') { // franja lateral lisa
    shape(spline([[-rx * 1.02, hy + 6], [-rx * .95, hy - ry * .7], [-rx * .2, hy - ry * 1.12], [rx * .7, hy - ry * .9], [rx * 1.04, hy - ry * .2], [rx * .9, hy - ry * .3], [rx * .2, hy - ry * .62], [-rx * .5, hy - ry * .45], [-rx * .82, hy - 10]], true, 6), { fill: P.ink, lw: LW(.7) });
    return;
  }
  // cacheado curto: base escura + bolinhas na borda
  const base = [...arc(0, hy - 8, rx * 1.02, ry * 1.0, Math.PI * 1.06, Math.PI * 1.94, 26)];
  const bumps = [];
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1.06 + .88 * i / n), r = 12 * hk;
    bumps.push(ell(Math.cos(a) * rx * .98, hy - 8 + Math.sin(a) * ry * .98, r, r * .92, 12));
  }
  const fr = []; // franja de cachinhos sobre a testa
  for (let i = 0; i < 6; i++) { const x = lerp(-rx * .62, rx * .62, i / 5); fr.push(ell(x * 1.05, hy - ry * .74 + Math.abs(i - 2.5) * 6 * hk, 15 * hk, 12 * hk, 12)); }
  union([[...base, [rx * .9, hy - ry * .45], [-rx * .9, hy - ry * .45]], ...bumps, ...fr], P.ink, LW(.7));
  // brilho dos cachos
  for (let i = 0; i < 4; i++) { const x = lerp(-rx * .5, rx * .4, i / 3); stroke(arc(x, hy - ry * .78 + (i % 2) * 8, 10 * hk, 7 * hk, Math.PI * 1.1, Math.PI * 1.7, 6), LW(.35), { line: P.dmid }); }
}

// ——— quepe de cadete (centro = topo da cabeça) ———
function quepe(k = 1, tilt = 0) {
  push(); scale(k); if (tilt) rotate(tilt);
  shape(spline([[-84, 6], [-90, -30], [-60, -62], [0, -72], [60, -62], [90, -30], [84, 6]], true, 6), { fill: P.light, lw: LW(1), shade: () => fillLocal([[30, -80], [100, -80], [100, 10], [44, 10]], P.mid) });
  shape(rr(-78, -8, 156, 26, 6), { fill: P.ink, lw: LW(.8) });
  shape(spline([[-70, 16], [0, 30], [70, 16], [64, 40], [0, 52], [-64, 40]], true, 6), { fill: P.ink, lw: LW(.8), shade: () => fillLocal([[-40, 24], [30, 26], [20, 34], [-36, 32]], P.dark) });
  // brasãozinho (asas)
  shape(spline([[-26, -40], [-8, -46], [0, -36], [8, -46], [26, -40], [10, -30], [0, -24], [-10, -30]], true, 5), { fill: P.white, lw: LW(.5) });
  pop();
}


// ——— capacete M1 da FEB (centro = topo da cabeça) + cachinhos escapando nas laterais ———
function m1(hy, hk, tilt = 0) {
  push(); translate(0, hy - 58 * hk); rotate(tilt); scale(hk, hk * .82);
  // jugular (tira do queixo) por trás
  stroke([[-84, 0], [-70, 90]], LW(.5), { line: C.khaki }); stroke([[84, 0], [70, 90]], LW(.5), { line: C.khaki });
  shape(spline([[-104, 6], [-98, -40], [-70, -86], [0, -104], [70, -86], [98, -40], [104, 6], [114, 18], [0, 22], [-114, 18]], true, 7), {
    fill: C.helmet, lw: LW(1), shade: () => { fillLocal([[40, -120], [130, -120], [130, 24], [60, 24]], C.helmetD); fillLocal([[-70, -70], [-30, -92], [-24, -80], [-62, -58]], C.oliveL); }
  });
  shape(spline([[-118, 12], [0, 26], [118, 12], [112, 26], [0, 38], [-112, 26]], true, 6), { fill: C.helmetD, lw: LW(.8) });
  // rede/textura: pontinhos
  for (const [x, y] of [[-40, -60], [10, -76], [52, -50], [-10, -40], [30, -20], [-60, -20]]) T.dot(x, y, 3);
  pop();
}
function sideCurls(hy, hk) {
  for (const s of [-1, 1]) for (const [dx, dy, r] of [[70, -30, 14], [80, -14, 12], [58, -40, 13]]) shape(ell(s * dx * hk, hy + dy * hk, r * hk, r * .9 * hk, 12), { fill: P.ink, lw: LW(.5) });
}
// ——— distintivo "A cobra vai fumar" (escudo amarelo, borda vermelha, faixa azul BRASIL, cobra verde de cachimbo) ———
export function snakePatch(x, y, k = 1, rot = 0, o = {}) {
  push(); translate(x, y); rotate(rot); scale(k);
  const sh = [[-44, -58], [44, -58], [54, -46], [54, 36], [30, 60], [-30, 60], [-54, 36], [-54, -46]];
  shape(sh, { fill: C.red, lw: LW(.8) });
  shape(sh.map(([a, b]) => [a * .84, b * .86]), { fill: C.yellow, lw: LW(.4) });
  shape([[-37, -50], [37, -50], [45, -40], [45, -22], [-45, -22], [-45, -40]], { fill: C.blue, lw: LW(.4) });
  if (o.text !== false) text('BRASIL', 0, -35, { font: '19px Limelight', fill: C.white });
  // corpo da cobra em S (como no distintivo real): cabeça em cima à direita, cachimbo, rabo enrolado embaixo
  const zw = T.zoom(), body = spline([[14, -10], [-4, -6], [-22, 6], [-24, 22], [-6, 30], [18, 32], [30, 42], [14, 52], [-20, 50], [-34, 44]], false, 8);
  stroke(body, 13 * zw, { line: C.ink }); stroke(body, 9 * zw, { line: C.green });
  shape(ell(17, -12, 15, 11, 16), { fill: C.green, lw: 1.8 * zw });
  shape(ell(14, -16, 4.2, 4.2, 10), { fill: C.white, lw: .9 * zw }); shape(ell(15, -16, 2, 2.4, 8), { fill: C.ink, stroke: false });
  stroke([[2, -8], [-8, -4], [-12, -8]], 1.4 * zw, { line: C.red });
  // cachimbo + fumaça
  stroke([[26, -9], [36, -4]], 3 * zw, { line: C.woodD }); shape(rr(33, -16, 11, 15, 3), { fill: C.wood, lw: 1.4 * zw });
  if (o.smoke !== undefined) for (let i = 0; i < 3; i++) { const u = ((o.smoke + i / 3) % 1); shape(ell(46 + u * 14 + Math.sin(u * 6 + i) * 3, -20 - u * 22, 2 + u * 3.5, 2 + u * 3.5, 10), { fill: 'rgba(240,240,236,' + (1 - u).toFixed(2) + ')', lw: .8 * zw * (1 - u) }); }
  pop();
}

// p: { x,y,k, sx,sy, lean, t, outfit: casual|cadete|tfm, hair: curly|buzz|side, glasses, eyes{type,lx,ly,lid}, mouth{type,open,w}, brows,
//      armL/armR: {x,y,hand,bend,rot,front,item,itemBack}, legs: stand|sit|walk|run|march (phase), headK, hat: quepe, hatTilt, sweat, blush, bags (olheiras), skin }
export function kid(p) {
  const k = p.k || 1, t = p.t || 0;
  push(); translate(p.x, p.y); scale(k); if (p.lean) rotate(p.lean); scale(p.sx || 1, p.sy || 1);
  const outfit = p.outfit || 'casual', skin = p.skin || P.white;
  const feb = outfit === 'feb';
  const shirt = feb ? C.olive : outfit === 'casual' ? (p.shirt || P.ink) : outfit === 'tfm' ? P.white : P.light;
  const pants = feb ? C.oliveD : outfit === 'casual' ? P.dmid : outfit === 'tfm' ? P.dark : P.dark;
  const hk = p.headK || 1, hy = -430 - 0 * hk, fx = (p.faceX || 0) * 18;
  const legs = p.legs || 'stand', ph = p.phase || 0;
  // ——— pernas ———
  const hipL = [-30, -190], hipR = [30, -190];
  let fL = [-44, 0], fR = [44, 0], bL = -10, bR = 10, dirL = -1, dirR = 1, angL = 0, angR = 0;
  if (legs === 'sit') { fL = [-40, 0]; fR = [40, 0]; }
  if (legs === 'walk' || legs === 'run' || legs === 'march') {
    const A = legs === 'run' ? 1 : legs === 'march' ? .55 : .6, s = Math.sin(ph), c = Math.cos(ph);
    fL = [-12 + s * 90 * A, -Math.max(0, c) * 60 * A * (legs === 'march' ? 1.6 : 1)]; fR = [12 - s * 90 * A, -Math.max(0, -c) * 60 * A * (legs === 'march' ? 1.6 : 1)];
    bL = -s * 26 * A; bR = s * 26 * A; dirL = dirR = p.dir || 1; angL = -s * .35 * A; angR = s * .35 * A;
  }
  const legW = 26;
  if (legs === 'sit') {
    // sentado: coxas para frente (+x = dir), canelas para baixo
    const d = p.dir || 1;
    for (const [hx, side] of [[-22, -1], [22, 1]]) {
      const hip = [hx, -190], knee = [hx * .4 + d * 130, -200], foot = [hx * .4 + d * 150, 0];
      shape(ribbon([hip, knee], legW + 18, legW + 8), { fill: pants, lw: LW(.8) });
      hose(knee, foot, 0, legW, pants);
      shoe(foot[0] - 12 * d, foot[1], d, 1.25);
    }
  } else {
    hose(hipL, fL, bL, legW, pants); hose(hipR, fR, bR, legW, pants);
    shoe(fL[0] - 8 * dirL, fL[1], dirL, 1.25, angL); shoe(fR[0] - 8 * dirR, fR[1], dirR, 1.25, angR);
  }
  // ——— braços de trás ———
  const SH = { armL: [-68, -330, -1], armR: [68, -330, 1] };
  const sleeve = shirt;
  const arm = key => {
    const A = p[key]; if (!A) return; const [sx, sy, s] = SH[key];
    const sh = [sx, sy];
    hose(sh, [A.x, A.y], A.bend ?? s * -18, feb ? 30 : 22, feb ? shirt : skin);
    // manga curta
    const ang0 = Math.atan2(A.y - sy, A.x - sx);
    if (!feb) { push(); translate(sx, sy); rotate(ang0); shape(rr(-20, -22, 66, 44, 16), { fill: sleeve, lw: LW(.8) }); pop(); }
    const ang = A.rot ?? ang0;
    if (A.item && A.itemBack) A.item(A.x, A.y, ang);
    glove(A.x, A.y, ang, A.hand || 'open', A.hk || 1.15, { flip: A.flip ?? s < 0 });
    if (A.item && !A.itemBack) A.item(A.x, A.y, ang);
  };
  for (const key of ['armL', 'armR']) if (p[key] && !p[key].front) arm(key);
  // ——— tronco ———
  const torso = spline([[-58, -180], [-74, -250], [-80, -320], [-56, -350], [0, -358], [56, -350], [80, -320], [74, -250], [58, -180], [0, -170]], true, 6);
  shape(torso, {
    fill: shirt, lw: LW(1), shade: () => {
      fillLocal([[48, -360], [90, -360], [90, -170], [56, -170]], feb ? C.oliveD : outfit === 'casual' ? '#242321' : P.mid);
      if (feb) fillLocal(rect(-90, -208, 180, 28), C.khaki); else if (outfit !== 'casual') fillLocal(rect(-90, -206, 180, 26), P.ink);   // cinto
    }
  });
  if (feb) {
    // jaqueta de campo: gola, botões, bolsos com aba, cantil e distintivo da cobra no ombro
    shape([[-34, -358], [0, -322], [34, -358], [20, -366], [0, -344], [-20, -366]], { fill: C.oliveD, lw: LW(.6) });
    for (const y of [-300, -262, -228]) T.dot(0, y, 4.5);
    for (const sx of [-1, 1]) { shape(rr(sx * 40 - 20, -320, 40, 38, 5), { fill: C.oliveL, lw: LW(.5) }); shape(rr(sx * 40 - 22, -324, 44, 14, 4), { fill: C.olive, lw: LW(.45) }); }
    shape(rect(-14, -208, 28, 28), { fill: C.paper, lw: LW(.5) });
    for (const x of [-64, -40, 40, 64]) shape(rr(x - 9, -206, 18, 24, 3), { fill: C.khaki, lw: LW(.4) });
    if (p.patch !== false) snakePatch(-72, -318, .42, -.12);
  } else if (outfit === 'cadete') {
    // gola, botões, platinas
    shape([[-30, -356], [0, -318], [30, -356], [16, -362], [0, -340], [-16, -362]], { fill: P.white, lw: LW(.6) });
    for (const y of [-300, -262, -224]) T.dot(0, y, 4.5);
    for (const s of [-1, 1]) shape(rr(s * 66 - 22, -356, 44, 14, 4), { fill: P.ink, lw: LW(.5) });
    shape(rr(26, -312, 34, 26, 4), { fill: P.pale, lw: LW(.5) });   // bolso
    shape(rr(-66, -326, 30, 12, 2), { fill: P.white, lw: LW(.4) });   // tarja nome
    shape(rect(-12, -206, 24, 26), { fill: P.pale, lw: LW(.5) });     // fivela
  } else if (outfit === 'casual') {
    stroke(arc(0, -356, 26, 14, .1, Math.PI - .1, 10), LW(.55), { line: P.dmid });
  } else if (outfit === 'tfm') {
    stroke(arc(0, -356, 26, 14, .1, Math.PI - .1, 10), LW(.55));
  }
  // pescoço
  shape(rr(-20, -380, 40, 30, 8), { fill: skin, lw: LW(.8) });
  // ——— cabeça ———
  const head = ell(0, hy, 80 * hk, 84 * hk, 52);
  const earL = ell(-80 * hk, hy + 10 * hk, 14 * hk, 20 * hk, 16), earR = ell(80 * hk, hy + 10 * hk, 14 * hk, 20 * hk, 16);
  const ps = union([head, earL, earR], skin);
  clipTo(ps, () => { fillLocal([...arc(-14 * hk, hy - 6 * hk, 84 * hk, 86 * hk, -Math.PI / 2, Math.PI / 2, 20), [200, hy + 140], [200, hy - 140]], P.pale); });
  stroke(arc(-80 * hk, hy + 10 * hk, 6 * hk, 11 * hk, Math.PI * .6, Math.PI * 1.4, 8), LW(.5)); stroke(arc(80 * hk, hy + 10 * hk, 6 * hk, 11 * hk, -Math.PI * .4, Math.PI * .4, 8), LW(.5));
  // cabelo
  if (p.hat === 'm1') sideCurls(hy, hk);
  else if (p.hat !== 'quepe') curls(hy, hk, p.hair || 'curly');
  else curls(hy, hk, 'buzz');
  // rosto
  const E = p.eyes || {}, ey = hy + 2 * hk, ex = 30 * hk;
  pieEye(fx - ex, ey, 14 * hk, 19 * hk, { ...E, lidCol: skin, side: 1, lwk: .6 });
  pieEye(fx + ex, ey, 14 * hk, 19 * hk, { ...E, lidCol: skin, side: -1, lwk: .6 });
  if (p.bags) for (const s of [-1, 1]) { stroke(arc(fx + s * ex, ey + 22 * hk, 16 * hk, 8 * hk, .3, Math.PI - .3, 8), LW(.5), { line: P.mid }); stroke(arc(fx + s * ex, ey + 30 * hk, 13 * hk, 6 * hk, .4, Math.PI - .4, 8), LW(.4), { line: P.mid }); }
  if (p.glasses !== false) {
    for (const s of [-1, 1]) { const P2 = ell(fx + s * ex, ey + 2, 33 * hk, 31 * hk, 34); stroke([...P2, P2[0]], LW(1.25)); }
    stroke(quad([fx - ex + 31 * hk, ey - 4], [fx, ey - 12], [fx + ex - 31 * hk, ey - 4]), LW(1));
    stroke([[fx - ex - 33 * hk, ey - 4], [-78 * hk, ey - 8]], LW(.9)); stroke([[fx + ex + 33 * hk, ey - 4], [78 * hk, ey - 8]], LW(.9));
  }
  if (p.brows) { brow(fx - ex, ey - 44 * hk, 30 * hk, p.brows, -1); brow(fx + ex, ey - 44 * hk, 30 * hk, p.brows, 1); }
  const ny = hy + 36 * hk;
  stroke(quad([fx * 1.25 - 4, ny - 10], [fx * 1.25 + 10, ny + 4], [fx * 1.25 - 2, ny + 8]), LW(.7));
  const M = p.mouth || { type: 'beam' };
  mouth(fx * 1.15, hy + 56 * hk, (M.w || 58) * hk, M.type, M);
  if (p.blush) for (const s of [-1, 1]) shape(ell(fx + s * (ex + 26), hy + 44 * hk, 12, 6), { fill: P.light, stroke: false, boil: .3 });
  if (p.sweat) for (const [sx, sy, r] of p.sweat) shape(spline([[sx, sy - r * 1.6], [sx + r, sy], [sx, sy + r], [sx - r, sy]], true, 5), { fill: P.white, lw: LW(.6) });
  if (p.hat === 'm1') m1(hy + (p.hatDy || 0), hk * (p.hatK || 1), p.hatTilt || 0);
  if (p.hat === 'quepe') { push(); translate(0, hy - 62 * hk + (p.hatDy || 0)); quepe(hk * (p.hatK || 1), p.hatTilt || 0); pop(); }
  for (const key of ['armL', 'armR']) if (p[key] && p[key].front) arm(key);
  pop();
}
export const kidHead = p => [p.x, p.y - 430 * (p.k || 1)];

// ——— mala de viagem (alça em x,y) ———
export function suitcase(x, y, k = 1, rot = 0) {
  push(); translate(x, y); rotate(rot); scale(k);
  shape(rr(-20, -6, 40, 22, 8), { fill: P.ink, lw: LW(.6) });
  shape(rr(-90, 12, 180, 130, 12), { fill: P.dmid, lw: LW(.9), shade: () => fillLocal(rect(40, 0, 60, 160), P.dark) });
  for (const x0 of [-60, 52]) shape(rect(x0, 12, 10, 130), { fill: P.ink, stroke: false, boil: 0 });
  shape(ell(-30, 90, 22, 16, 14), { fill: P.light, lw: LW(.5) });
  pop();
}
