// film.js — pós de película anos 30 para o quadro vertical: janela arredondada, tremor de projeção, cintilação,
// riscos, poeira, fios de cabelo, vinheta, perfurações nas laterais e "escorregão" do fotograma (o filme como objeto físico).
// Técnica adaptada de film.js do demo rubber-hose.
import { hash, vnoise } from '/core/lib.js';
import { STYLE } from './style.js';
// Cartaz de Guerra: quantiza para a paleta de pôster + retícula (meio-tom) por luminância
const PAL = [[30, 27, 24], [44, 62, 92], [176, 58, 46], [95, 107, 58], [221, 169, 58], [239, 228, 200], [143, 163, 176], [120, 86, 58], [176, 192, 202], [205, 212, 214], [111, 123, 133]];
function posterize(cv) {
  const g = cv.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, W = cv.width;
  for (let i = 0, n = d.length; i < n; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2]; let best = 0, bd = 1e9;
    for (let k = 0; k < PAL.length; k++) { const p = PAL[k], dr = r - p[0], dg = gg - p[1], db = b - p[2], dd = dr * dr * .3 + dg * dg * .59 + db * db * .11; if (dd < bd) { bd = dd; best = k; } }
    const p = PAL[best], px = (i >> 2) % W, py = (i >> 2) / W | 0;
    // retícula: pontos a 45° nas áreas médias
    const lum = (r * .3 + gg * .59 + b * .11) / 255, u = ((px + py) % 9) - 4, v = ((px - py + 9000) % 9) - 4, dot = (u * u + v * v) < (1 - lum) * 14 ? .82 : 1;
    d[i] = p[0] * dot; d[i + 1] = p[1] * dot; d[i + 2] = p[2] * dot;
  }
  g.putImageData(im, 0, 0);
}
const FILTER = { pb: 'grayscale(1) blur(0.5px) contrast(1.14)', tech: 'saturate(1.45) sepia(.1) contrast(1.06) blur(0.45px)', cartaz: 'none' }[STYLE] || 'blur(0.5px) contrast(1.14)';
export const W = 1080, H = 1920;
export const GATE = { x: 30, y: 96, w: 1020, h: 1728, r: 30 };

export function makeFilm(main) {
  const g = main.getContext('2d');
  const scene = document.createElement('canvas'); scene.width = W; scene.height = H;
  return { g, scene, sg: scene.getContext('2d') };
}

// o.jump = salto extra no corte; o.slip = escorregão do fotograma em px (mostra a linha entre quadros); o.clean = sem defeitos
export function post(F, t, o = {}) {
  const g = F.g, f = Math.floor(t * 24 + 1e-6);
  if (STYLE === 'cartaz') posterize(F.scene);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = STYLE === 'cartaz' ? '#E9DDBF' : '#000'; g.fillRect(0, 0, W, H);
  // perfurações fracas nas margens (a película)
  const slip = o.slip || 0;
  g.fillStyle = STYLE === 'cartaz' ? 'rgba(0,0,0,0)' : 'rgba(70,68,64,.55)';
  for (let y = -60 + ((slip * .5) % 60 + 60) % 60; y < H; y += 60) { g.beginPath(); g.roundRect(6, y, 16, 26, 4); g.fill(); g.beginPath(); g.roundRect(W - 22, y, 16, 26, 4); g.fill(); }
  const wx = (vnoise(t * 1.3) - .5) * 2.4 + (hash(f * 7.1) > .985 ? (hash(f) - .5) * 5 : 0);
  const wy = (vnoise(t * 1.1 + 40) - .5) * 2.6 + (hash(f * 3.3) > .985 ? (hash(f + 9) - .5) * 6 : 0) + (o.jump || 0);
  const { x, y, w, h, r } = GATE;
  g.save();
  g.beginPath(); g.roundRect(x + .5, y, w - 1, h, r); g.clip();
  g.filter = FILTER;
  if (slip) {   // o quadro escorrega: o fotograma de cima aparece com a linha preta entre eles
    g.drawImage(F.scene, wx, wy + slip);
    g.drawImage(F.scene, wx, wy + slip - (h + 40));
    g.filter = 'none'; g.fillStyle = '#050505'; g.fillRect(0, y + slip - 40 + wy, W, 40);
  } else g.drawImage(F.scene, wx, wy);
  g.filter = 'none';
  if (!o.clean && STYLE !== 'cartaz') {
    const fl = (hash(f * 1.618) - .5) * .08 + (vnoise(t * 3) - .5) * .04;
    if (fl > 0) { g.fillStyle = `rgba(255,252,240,${fl})`; g.fillRect(x, y, w, h); } else { g.fillStyle = `rgba(0,0,0,${-fl})`; g.fillRect(x, y, w, h); }
    const seg = Math.floor(t * 2.3);
    for (let i = 0; i < 3; i++) {
      if (hash(seg * 13.7 + i * 3.1) < .45) continue;
      const sx = x + hash(seg * 5.3 + i) * w + Math.sin(t * 7 + i) * 6, light = hash(seg + i * 9) > .4;
      g.strokeStyle = light ? 'rgba(245,242,230,.5)' : 'rgba(10,10,8,.45)'; g.lineWidth = .8 + hash(seg * 2 + i) * 1.4;
      g.beginPath(); const y0 = y + hash(seg * 3 + i) * h * .5; g.moveTo(sx, y0); g.lineTo(sx + (hash(f + i) - .5) * 3, y0 + h * (.4 + hash(seg + i * 5) * .6)); g.stroke();
    }
    const nd = 3 + Math.floor(hash(f * 2.7) * 6);
    for (let i = 0; i < nd; i++) {
      const dx = x + hash(f * 11.1 + i * 1.7) * w, dy = y + hash(f * 17.3 + i * 2.9) * h, rr = .8 + hash(f + i * 4.4) * 2.8, dark = hash(f * 1.3 + i) > .35;
      g.fillStyle = dark ? 'rgba(12,11,10,.75)' : 'rgba(250,248,240,.7)';
      g.beginPath(); g.ellipse(dx, dy, rr * (1 + hash(i + f) * 1.5), rr, hash(i * 3 + f) * 3, 0, 7); g.fill();
    }
    if (hash(Math.floor(t * 1.5) * 9.9) > .82) {
      const s0 = Math.floor(t * 1.5), hx = x + hash(s0 * 2.2) * w, hy = y + hash(s0 * 4.4) * h;
      g.strokeStyle = 'rgba(15,14,12,.6)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(hx, hy);
      for (let i = 1; i <= 8; i++) g.lineTo(hx + i * 7 + Math.sin(i * 1.3 + s0) * 8, hy + Math.sin(i * .9 + s0 * 2) * 10 + i * 3);
      g.stroke();
    }
  }
  if (STYLE === 'tech') { g.fillStyle = 'rgba(255,214,150,.07)'; g.fillRect(x, y, w, h); }
  if (STYLE === 'cartaz') { for (let i = 0; i < 1400; i++) { const px = x + hash(i * 1.7) * w, py = y + hash(i * 2.3) * h; g.fillStyle = hash(i * 3.1) > .5 ? 'rgba(60,40,20,.08)' : 'rgba(255,250,235,.1)'; g.fillRect(px, py, 2 + hash(i) * 3, 2 + hash(i * 9) * 3); } }
  const vg = g.createRadialGradient(540, 960, 420, 540, 960, 1150);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(.7, 'rgba(0,0,0,.2)'); vg.addColorStop(1, 'rgba(0,0,0,.62)');
  g.fillStyle = vg; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 14; g.filter = 'blur(6px)'; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); g.filter = 'none';
  g.restore();
}
