// sheet.js — folha de modelo do protagonista (?mode=sheet)
import * as T from './toon.js';
import { P } from './parts.js';
import { kid, suitcase } from './kid.js';
export function sheet(t) {
  const g = T.g; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = P.paper; g.fillRect(0, 0, 1080, 1920);
  T.frame(t);
  kid({ x: 270, y: 860, k: .9, t, armL: { x: -140, y: -200, hand: 'open' }, armR: { x: 150, y: -420, hand: 'wave' } });
  kid({ x: 800, y: 860, k: .9, t, outfit: 'cadete', hat: 'quepe', eyes: { type: 'open' }, mouth: { type: 'smile' }, armL: { x: -100, y: -190, hand: 'fist' }, armR: { x: 96, y: -500, hand: "open", rot: -2.0, front: true } });
  kid({ x: 270, y: 1700, k: .9, t, outfit: 'tfm', legs: 'run', phase: t * 12, dir: 1, eyes: { type: 'squeeze' }, mouth: { type: 'wavy' }, sweat: [[90, -480, 10]], bags: true, armL: { x: -150, y: -250, hand: 'fist' }, armR: { x: 150, y: -230, hand: 'fist' } });
  kid({ x: 760, y: 1700, k: .9, t, legs: 'sit', dir: 1, hair: 'side', glasses: false, shirt: P.mid, eyes: { type: 'happy' }, mouth: { type: 'grin' }, armL: { x: 60, y: -260, hand: 'grab', front: true }, armR: { x: 140, y: -250, hand: 'grab', front: true } });
  suitcase(980, 1560, .6);
}
