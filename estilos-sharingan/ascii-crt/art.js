// Negativos procedurais em tons de cinza para o pipeline imagem → células.
// Convenção: canal R = brilho do fósforo verde, canal G = brilho da segunda cor (violeta do Mascote). Fundo preto.
// Cada pintor recebe (g, w, h, t, o): w×h é a tela de amostras (3×6 amostras por célula = pixels quadrados).
const hsh = (a, b = 0) => { let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const C = (r, gg = 0) => `rgb(${Math.round(clamp(r) * 255)},${Math.round(clamp(gg) * 255)},0)`;
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(.1, r), 0, Math.PI * 2); g.fill(); }
function radial(g, x, y, r0, r1, c0, c1) { const gr = g.createRadialGradient(x, y, r0, x, y, r1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; }

// ---------- Claquete (resposta: "editar vídeos mais complexos") ----------
export function paintClapper(g, w, h, t, o = {}) {
  const open = o.open ?? 0;                 // 0 = fechada, 1 = aberta
  const bx = w * .08, by = h * .34, bw = w * .84, bh = h * .6;
  // corpo: placa escura com moldura clara
  g.fillStyle = C(.1); g.fillRect(bx, by, bw, bh);
  g.fillStyle = C(.95); const lw = Math.max(2, h * .018);
  g.fillRect(bx, by, bw, lw); g.fillRect(bx, by + bh - lw, bw, lw); g.fillRect(bx, by, lw * .7, bh); g.fillRect(bx + bw - lw * .7, by, lw * .7, bh);
  // grade do formulário
  g.fillStyle = C(.7);
  g.fillRect(bx, by + bh * .42, bw, lw * .6); g.fillRect(bx, by + bh * .7, bw, lw * .6);
  g.fillRect(bx + bw * .5, by + bh * .42, lw * .5, bh * .28);
  g.fillRect(bx + bw * .33, by + bh * .7, lw * .5, bh * .3); g.fillRect(bx + bw * .66, by + bh * .7, lw * .5, bh * .3);
  // escrita nos campos
  g.fillStyle = C(1); g.font = `bold ${Math.round(bh * .22)}px Arial Black, Impact, sans-serif`; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  g.fillText('SHARINGAN', bx + bw * .5, by + bh * .33);
  g.font = `bold ${Math.round(bh * .15)}px Arial Black, Impact, sans-serif`;
  g.fillText('01', bx + bw * .25, by + bh * .63); g.fillText('07', bx + bw * .75, by + bh * .63);
  g.font = `bold ${Math.round(bh * .12)}px Arial Black, Impact, sans-serif`; g.fillStyle = C(.75);
  g.fillText('CENA', bx + bw * .166, by + bh * .9); g.fillText('TAKE', bx + bw * .5, by + bh * .9); g.fillText('ROLO', bx + bw * .833, by + bh * .9);
  // faixa listrada fixa e braço que bate (gira na dobradiça da esquerda)
  const sh = h * .1;
  stripes(g, bx, by - sh, bw, sh, 0);
  g.save(); g.translate(bx, by - sh); g.rotate(-open * .38);
  stripes(g, 0, -sh * 1.04, bw, sh, 1);
  g.restore();
  g.fillStyle = C(1); circle(g, bx + w * .012, by - sh, h * .022);
}
function stripes(g, x, y, ww, hh, ph) {
  g.save(); g.beginPath(); g.rect(x, y, ww, hh); g.clip();
  g.fillStyle = C(.12); g.fillRect(x, y, ww, hh);
  g.fillStyle = C(.95);
  const n = 7, sw = ww / n;
  for (let k = -1; k < n + 1; k++) { const sx = x + k * sw + ph * sw * .5; g.beginPath(); g.moveTo(sx, y + hh); g.lineTo(sx + sw * .5, y + hh); g.lineTo(sx + sw, y); g.lineTo(sx + sw * .5, y); g.closePath(); g.fill(); }
  g.restore();
  g.fillStyle = C(.8); g.fillRect(x, y, ww, Math.max(1, hh * .06)); g.fillRect(x, y + hh * .94, ww, Math.max(1, hh * .06));
}

// ---------- Paisagem: lua sobre o mar, falésia e farol (simples → complexa → cinematográfica) ----------
// silhuetas claras: céu quase preto (só estrelas), lua cheia brilhante, mar escuro com reflexo em traços, falésia média com borda clara
export function paintSea(g, w, h, t, o = {}) {
  const lv = o.level ?? 0;
  const S = Math.min(w, h);
  const hz = h * .6;
  const mx = w * .68, my = h * .27, mr = S * (lv === 0 ? .17 : .15);
  // brilho baixo no horizonte (para a falésia se recortar)
  if (lv >= 1) { const gr = g.createLinearGradient(0, hz - h * .2, 0, hz); gr.addColorStop(0, C(0)); gr.addColorStop(1, C(.2)); g.fillStyle = gr; g.fillRect(0, hz - h * .2, w, h * .2); }
  if (lv >= 1) for (let k = 0; k < 60; k++) {
    const x = hsh(k, 1) * w, y = hsh(k, 2) * hz * .75, tw = lv >= 2 ? .6 + .4 * Math.sin(t * 3 + k * 1.7) : 1;
    if (Math.hypot(x - mx, y - my) < mr * 1.6) continue;
    g.fillStyle = C((.5 + hsh(k, 3) * .5) * tw); circle(g, x, y, S * (.004 + hsh(k, 4) * .004));
  }
  // lua
  if (lv >= 1) { g.fillStyle = radial(g, mx, my, mr, mr * 1.7, C(.18), C(0)); circle(g, mx, my, mr * 1.7); }
  g.fillStyle = C(1); circle(g, mx, my, mr);
  if (lv >= 1) {
    g.fillStyle = C(.62); [[-.3, -.2, .22], [.28, .18, .16], [-.05, .42, .13], [.36, -.34, .1], [-.45, .22, .09]].forEach(([a, b, r]) => circle(g, mx + a * mr, my + b * mr, r * mr));
  }
  if (lv >= 2) {   // nuvem fina passando na frente da lua
    g.fillStyle = 'rgba(0,0,0,.75)';
    const cx = mx - mr * 1.6 + ((t - 22) * .25) * mr;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(cx + k * mr * .7, my + mr * (.35 + .12 * Math.sin(k * 2)), mr * .6, mr * .09, 0, 0, Math.PI * 2); g.fill(); }
  }
  // mar: quase preto + linha do horizonte
  g.fillStyle = C(lv === 0 ? 0 : .04); g.fillRect(0, hz, w, h - hz);
  g.fillStyle = C(lv === 0 ? .8 : .55); g.fillRect(0, hz, w, Math.max(2, h * .006));
  // reflexo da lua em traços horizontais
  const nref = lv === 0 ? 6 : 22;
  for (let k = 0; k < nref; k++) {
    const u = k / nref, y = hz + (h - hz) * (.06 + u * .88);
    const sh = lv >= 1 ? Math.sin(t * (2.2 + hsh(k) * 2) + k * 2.1) : 0;
    const len = S * (.08 + u * .2) * (.75 + .25 * sh), x = mx + (hsh(k, 7) - .5) * S * .06 * (1 + u) + sh * S * .012;
    g.fillStyle = C(1 - u * .45);
    g.fillRect(x - len / 2, y, len, Math.max(2, h * (lv === 0 ? .018 : .009)));
  }
  // falésia à esquerda
  const cliff = [[0, hz - h * .2], [w * .1, hz - h * .23], [w * .22, hz - h * .2], [w * .3, hz - h * .12], [w * .36, hz - h * .03], [w * .42, hz + h * .1], [w * .34, h]];
  g.fillStyle = C(lv === 0 ? .45 : .13);
  g.beginPath(); g.moveTo(0, h); cliff.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill();
  g.strokeStyle = C(.9); g.lineWidth = Math.max(2, S * (lv === 0 ? .02 : .012)); g.lineJoin = 'round';
  g.beginPath(); cliff.slice(0, 6).forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  if (lv >= 1) for (let k = 0; k < 6; k++) { g.fillStyle = C(.4 + .5 * Math.max(0, Math.sin(t * 2.4 + k))); g.fillRect(w * (.37 + k * .015), hz + h * (.03 + k * .014), S * .04, Math.max(2, h * .006)); }
  // farol
  const fx = w * .13, fy = hz - h * .225, fw = S * .07, fh = h * .14;
  g.fillStyle = C(.85);
  g.beginPath(); g.moveTo(fx - fw * .6, fy); g.lineTo(fx + fw * .6, fy); g.lineTo(fx + fw * .4, fy - fh); g.lineTo(fx - fw * .4, fy - fh); g.closePath(); g.fill();
  if (lv >= 1) { g.fillStyle = C(.2); for (let k = 1; k < 4; k++) g.fillRect(fx - fw * .6, fy - fh * k / 4, fw * 1.2, fh * .08); }
  g.fillStyle = C(1); g.fillRect(fx - fw * .45, fy - fh - fw * .7, fw * .9, fw * .7);
  g.beginPath(); g.moveTo(fx - fw * .6, fy - fh - fw * .7); g.lineTo(fx + fw * .6, fy - fh - fw * .7); g.lineTo(fx, fy - fh - fw * 1.3); g.closePath(); g.fill();
  if (lv >= 1) {   // facho de luz girando
    const a = -.25 + Math.sin(t * 1.2) * .35, L = w * 1.3, lx = fx, ly = fy - fh - fw * .35;
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(lx, ly, lx + Math.cos(a) * L, ly + Math.sin(a) * L);
    gr.addColorStop(0, C(lv >= 2 ? .45 : .32)); gr.addColorStop(1, C(0)); g.fillStyle = gr;
    g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + Math.cos(a - .07) * L, ly + Math.sin(a - .07) * L); g.lineTo(lx + Math.cos(a + .07) * L, ly + Math.sin(a + .07) * L); g.closePath(); g.fill();
    g.restore();
  }
  if (lv >= 2) {   // barquinho no reflexo e vinheta
    const bx = mx + Math.sin(t * .7) * S * .01, by = hz + (h - hz) * .3 + Math.sin(t * 1.9) * h * .003;
    g.fillStyle = C(0); g.beginPath(); g.moveTo(bx - S * .09, by); g.lineTo(bx + S * .09, by); g.lineTo(bx + S * .065, by + S * .03); g.lineTo(bx - S * .065, by + S * .03); g.closePath(); g.fill();
    g.fillRect(bx - S * .004, by - S * .12, S * .008, S * .12);
    g.beginPath(); g.moveTo(bx, by - S * .115); g.lineTo(bx + S * .07, by - S * .012); g.lineTo(bx, by - S * .012); g.closePath(); g.fill();
    g.fillStyle = radial(g, w * .5, h * .5, S * .4, Math.hypot(w, h) * .62, 'rgba(0,0,0,0)', 'rgba(0,0,0,.6)'); g.fillRect(0, 0, w, h);
  }
}

// ---------- Thumbnails: a ruim (entregue) e a boa (corrigida / gerada do zero) ----------
export function paintThumbBad(g, w, h) {
  g.fillStyle = C(.16); g.fillRect(0, 0, w, h);
  g.fillStyle = C(.42); circle(g, w * .5, h * .58, h * .3);
  g.fillStyle = C(.16); g.fillRect(w * .46, h * .5, w * .02, h * .06); g.fillRect(w * .52, h * .5, w * .02, h * .06);
  g.fillStyle = C(.5); g.font = `${Math.round(h * .12)}px sans-serif`; g.textAlign = 'center'; g.fillText('meu video novo', w * .5, h * .2);
}
export function paintThumbGood(g, w, h, t = 0) {
  g.fillStyle = C(.03); g.fillRect(0, 0, w, h);
  g.fillStyle = radial(g, w * .26, h * .45, h * .1, h * .8, C(.35), C(0)); g.fillRect(0, 0, w * .6, h);
  // rosto em 3/4 com capuz (silhueta clara, lado da sombra escuro)
  const fx = w * .25, fy = h * .58, fr = h * .3;
  g.fillStyle = C(.06); g.beginPath(); g.ellipse(fx, fy - fr * .1, fr * 1.25, fr * 1.45, 0, 0, Math.PI * 2); g.fill();   // capuz
  g.fillStyle = C(.9); g.beginPath(); g.ellipse(fx, fy, fr * .78, fr, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(0,0,0,.75)'; g.beginPath(); g.ellipse(fx + fr * .45, fy, fr * .5, fr * 1.02, 0, 0, Math.PI * 2); g.fill();   // lado em sombra
  g.fillStyle = C(0);
  g.beginPath(); g.ellipse(fx - fr * .3, fy - fr * .18, fr * .17, fr * .22, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(fx + fr * .18, fy - fr * .18, fr * .14, fr * .2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = C(1); circle(g, fx - fr * .28, fy - fr * .2, fr * .05); circle(g, fx + fr * .19, fy - fr * .2, fr * .04);
  g.fillStyle = C(0); g.beginPath(); g.ellipse(fx - fr * .05, fy + fr * .45, fr * .22, fr * .2, 0, 0, Math.PI * 2); g.fill();   // boca aberta (susto)
  g.strokeStyle = C(.9); g.lineWidth = h * .025; g.beginPath(); g.moveTo(fx - fr * .5, fy - fr * .5); g.lineTo(fx - fr * .1, fy - fr * .42); g.stroke();
  // texto grande da thumb: três palavras curtas empilhadas, ocupando a metade direita
  g.fillStyle = C(1); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const words = ['NÃO', 'FAÇA', 'ISSO!'];
  let fs = h * .3; g.font = `bold ${Math.round(fs)}px Arial Black, Impact, sans-serif`;
  const mw = Math.max(...words.map(s => g.measureText(s).width)); if (mw > w * .46) fs *= w * .46 / mw;
  g.font = `bold ${Math.round(fs)}px Arial Black, Impact, sans-serif`;
  words.forEach((s, k) => g.fillText(s, w * .74, h * (.33 + k * .3)));
}

// ---------- Cérebro (feito das lições) ----------
export function paintBrain(g, w, h) {
  const cx = w * .5, cy = h * .45, R = Math.min(w * .44, h * .36);
  // tronco e cerebelo
  g.fillStyle = C(.35); g.beginPath(); g.moveTo(cx + R * .05, cy + R * .45); g.lineTo(cx + R * .28, cy + R * .5); g.lineTo(cx + R * .22, cy + R * 1.05); g.lineTo(cx + R * .06, cy + R * 1.05); g.closePath(); g.fill();
  g.fillStyle = C(.55); g.beginPath(); g.ellipse(cx + R * .48, cy + R * .58, R * .36, R * .22, -.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = C(.15); for (let k = 0; k < 5; k++) g.fillRect(cx + R * .2, cy + R * (.46 + k * .06), R * .6, R * .015);
  // contorno geral do cérebro
  g.fillStyle = C(.05); g.beginPath(); g.ellipse(cx, cy, R * 1.0, R * .68, 0, 0, Math.PI * 2); g.fill();
  // giros: muitos lóbulos claros com borda escura (luz de cima à esquerda)
  for (let k = 0; k < 95; k++) {
    const a = hsh(k, 11) * Math.PI * 2, rr = Math.sqrt(hsh(k, 12));
    const x = cx + Math.cos(a) * rr * R * .9, y = cy + Math.sin(a) * rr * R * .58;
    const r = R * (.1 + hsh(k, 13) * .07);
    const lit = clamp(.55 + .45 * (-(x - cx) / R * .6 - (y - cy) / R * .9));
    g.fillStyle = radial(g, x - r * .3, y - r * .35, r * .1, r, C(.45 + .55 * lit), C(.06));
    g.beginPath(); g.ellipse(x, y, r * 1.15, r * .8, hsh(k, 14) * 3, 0, Math.PI * 2); g.fill();
  }
  // sulco central e cisura lateral
  g.strokeStyle = C(0); g.lineWidth = R * .035; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - R * .1, cy - R * .66); g.bezierCurveTo(cx - R * .02, cy - R * .3, cx + R * .12, cy - R * .1, cx + R * .05, cy + R * .2); g.stroke();
  g.beginPath(); g.moveTo(cx - R * .55, cy + R * .3); g.bezierCurveTo(cx - R * .2, cy + R * .12, cx + R * .2, cy + R * .2, cx + R * .45, cy + R * .1); g.stroke();
  // recorta fora do contorno
  g.globalCompositeOperation = 'destination-in';
  g.beginPath(); g.ellipse(cx, cy, R * 1.0, R * .68, 0, 0, Math.PI * 2);
  g.ellipse(cx + R * .48, cy + R * .58, R * .36, R * .22, -.2, 0, Math.PI * 2); g.rect(cx + R * .05, cy + R * .4, R * .25, R * .66); g.fill();
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  // borda iluminada fina
  g.strokeStyle = C(.75); g.lineWidth = R * .02; g.beginPath(); g.ellipse(cx, cy, R * 1.0, R * .68, 0, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
}

// ---------- A lâmpada do Mascote (segunda cor, só no final) ----------
export function paintLamp(g, w, h, t, o = {}) {
  const k = o.k ?? 1;            // intensidade
  const V = v => C(0, v * k);
  const cx = w * .47, by = h * .86, S = Math.min(w * .9, h * 1.2);
  // fumaça: pufes subindo do bico, em espiral, crescendo e sumindo
  const sx = cx + S * .36, sy = by - S * .3;
  for (let n = 0; n < 60; n++) {
    const u = ((n / 60) + t * .16) % 1;
    const x = sx - u * S * .42 + Math.sin(u * 7 + t * 1.4 + n * .3) * S * .09 * u, y = sy - u * h * .7;
    const r = S * (.025 + u * .11);
    g.fillStyle = radial(g, x, y, 0, r, V(.5 * (1 - u) + .1), 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'lighter'; circle(g, x, y, r); g.globalCompositeOperation = 'source-over';
  }
  // pé
  g.fillStyle = V(.55); g.beginPath(); g.ellipse(cx, by, S * .17, S * .035, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(cx - S * .07, by - S * .08, S * .14, S * .08);
  // corpo
  g.fillStyle = radial(g, cx - S * .1, by - S * .2, S * .03, S * .36, V(1), V(.28));
  g.beginPath(); g.ellipse(cx, by - S * .16, S * .3, S * .13, 0, 0, Math.PI * 2); g.fill();
  // bico (curva fina até a ponta)
  g.beginPath(); g.moveTo(cx + S * .2, by - S * .22); g.bezierCurveTo(cx + S * .32, by - S * .2, cx + S * .34, by - S * .26, cx + S * .4, by - S * .32);
  g.lineTo(cx + S * .41, by - S * .29); g.bezierCurveTo(cx + S * .36, by - S * .18, cx + S * .3, by - S * .1, cx + S * .2, by - S * .1); g.closePath(); g.fill();
  // alça
  g.strokeStyle = V(.7); g.lineWidth = S * .03; g.beginPath(); g.ellipse(cx - S * .32, by - S * .18, S * .09, S * .07, 0, Math.PI * .45, Math.PI * 1.6); g.stroke();
  // tampa e botão
  g.fillStyle = V(.8); g.beginPath(); g.ellipse(cx - S * .02, by - S * .29, S * .13, S * .04, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = V(1); g.beginPath(); g.ellipse(cx - S * .02, by - S * .35, S * .045, S * .05, 0, 0, Math.PI * 2); g.fill();
  circle(g, cx - S * .02, by - S * .41, S * .018);
  // brilho especular
  g.fillStyle = V(1.2); g.beginPath(); g.ellipse(cx - S * .14, by - S * .21, S * .06, S * .02, -.3, 0, Math.PI * 2); g.fill();
}
