// sheet.js — folha de modelo (?mode=sheet): o mascote em poses/expressões, chapéus e objetos, com o código real
import * as T from './toon.js';
import { P } from './parts.js';
import { sharingan, lamp } from './sharingan.js';
import * as PR from './props.js';
import { paintRoom, drawBG } from './bg.js';
export function sheet(t) {
  const g = T.g; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#8C8981'; g.fillRect(0, 0, 1080, 1920);
  T.frame(t);
  const tip = lamp({ x: 200, y: 640, k: 1, t });
  sharingan({ x: 300, y: 420, k: .8, t, tailTo: tip, hat: 'turbante', armL: { x: -120, y: -180, hand: 'open' }, armR: { x: 130, y: -260, hand: 'point', front: true }, mouth: { type: 'grin' } });
  sharingan({ x: 800, y: 470, k: .8, t, mood: 'sad', hat: 'none', bandage: true, eyes: { type: 'open', lid: .45 }, brows: 'sad', mouth: { type: 'frown' }, armL: { x: -80, y: -40, hand: 'open' }, armR: { x: 80, y: -40, hand: 'open' } });
  const hats = ['cartola', 'boina', 'caubói', 'coroa', 'capelo'];
  hats.forEach((h, i) => sharingan({ x: 110 + i * 215, y: 1030, k: .5, t, mood: ['happy', 'alarm', 'angry', 'happy', 'happy'][i], hat: h, glasses: i === 4, headK: i === 4 ? 1.25 : 1, stars: i === 1, eyes: { type: ['open', 'wide', 'open', 'happy', 'open'][i] }, brows: ['up', 'up', 'angry', null, null][i], mouth: { type: ['smile', 'o', 'frown', 'beam', 'grin'][i] }, armL: { x: -90, y: -120, hand: 'thumb' }, armR: { x: 90, y: -150, hand: 'wave' } }));
  PR.moviola({ x: 250, y: 1700, k: .7, spin: t * 3, crank: t * 4, screen: (x, y, w, h) => { PR.genCard('titulo', x + w / 2, y + h / 2, .35); } });
  PR.typewriter({ x: 760, y: 1400, k: .7, lines: ['COMO EU QUERO O VÍDEO:', '- cartoon anos 30', '- cortes no ritmo'], keys: [3, 8], paperH: 200 });
  PR.sign({ x: 760, y: 1560, k: .6, text: 'ERRO' });
  PR.bulb({ x: 980, y: 1520, k: .6, on: 1, t });
  PR.genCard('thumb', 640, 1780, .7); PR.genCard('desc', 900, 1760, .6);
  PR.pencil(480, 1500, -.6, .5);
}
