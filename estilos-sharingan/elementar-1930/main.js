// main.js — ponto de entrada. ?mode=sheet = folha de modelo; padrão = o filme. ?nosub=1 tira as legendas.
import * as T from './toon.js';
const Q = new URLSearchParams(location.search), MODE = Q.get('mode') || 'film';
const cv = document.getElementById('c');
cv.width = 1080; cv.height = 1920; cv.style.width = '1080px'; cv.style.height = '1920px';
T.init(cv);
await document.fonts.ready;
for (const f of ['46px Limelight', '40px "IM Fell English SC"', '40px Shrikhand']) await document.fonts.load(f);
let draw = null;
if (MODE === 'sheet') { const { sheet } = await import('./sheet.js'); draw = t => sheet(t); window.DUR = 4; }
else {
  const { makeFilm, post } = await import('./film.js');
  const F = makeFilm(cv); T.init(F.scene);
  const { loadImages } = await import('./bg2.js'); await loadImages();
  const SC = await import('./' + (Q.get('scene') || 'scenes') + '.js');
  SC.init(F.sg);
  const nosub = Q.get('nosub') === '1';
  draw = t => {
    t = Math.min(t, SC.DUR - 1e-4);
    const o = SC.renderScene(t, { nosub });
    post(F, t, o);
  };
  window.DUR = SC.DUR;
  window.EV = SC.EV;
  window.TEXTS = SC.TEXTS;
}
window.render = t => draw(t);
window.READY = true;
