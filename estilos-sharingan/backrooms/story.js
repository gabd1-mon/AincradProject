// Linha do tempo (fonte única): tempos reais da narração (faster-whisper), câmera, foco, luz, fita.
// Coordenadas em metros: x = leste, z = sul (−z = norte, direção do corredor A); yaw 0 = olhando para o norte, +π/2 = oeste, −π/2 = leste
import { track, monotone } from '/core/lib.js';
const PI = Math.PI;
export const DUR = 60.0;

export const T = {
  rollIn: 0.0,            // a fita "liga" rolando
  title: [0.55, 4.7],     // gerador de títulos da câmera
  bankPan: 5.5,           // "E bom" → parede de monitores
  rec: [10.2, 13.9],      // monitor que mostra a própria fita (recursão)
  selo: 11.8,             // "100%"
  moldesTab: 13.74,       // "moldes"
  typing: [15.35, 17.95], // digitação do pedido na aba Moldes
  save: 18.35,
  simple: 18.9,
  zoom: [20.3, 21.9], unzoom: [22.95, 23.75], afLock: 22.7,
  mural: 27.3,
  strike: [31.25, 31.95], // a regra 4 é riscada sozinha ("não gostou")
  flick: [33.1, 40.45],   // piscadas de luz (0,1 s de apagão); 1ª: aparece o bilhete; 2ª: a parede se enche de regras
  hush: [33.86, 34.32],   // silêncio digital
  tear: [34.32, 34.86],   // rasgo de tracking ("pronto") → relógio pula, aviso REV. 2
  back: [38.0, 43.2],
  turn: [43.2, 44.6],
  on: [47.38, 48.04, 48.76], stamp: 49.82,
  signZoom: [51.55, 52.75], signFlip: 52.88,
  die: [54.5, 57.1],      // luzes morrem do fundo até a câmera
  restrike: 57.62,        // "sim" → tudo reacende
  recOff: 59.35,
};

// —— Lugares ——
export const ZC = -18.6;            // centro do corredor transversal (B a oeste, C a leste)
export const P = {
  bank: { x: 1.38, z: [-5.6, -6.32, -7.04], y: [0.66, 1.2, 1.74] },
  rec: { x: 1.32, z: -9.0, y: 1.30 },
  moldes: { x: -0.98, z: -12.5, y: 1.22 },
  simple: { x: 1.15, z: -15.0, y: 1.08 },
  cinema: { x: 0.1, z: -36.0, y: 1.55, w: 2.4, h: 1.35 },
  mural: { x: -5.4, z: ZC, y: 1.42 },
  cart: { x: 6.0, z: ZC, y: [0.62, 1.16, 1.70] },
  sign: { x: 12.0, z: ZC, y: 2.38 },
};

// —— Câmera (posição / direção / inclinação / altura / campo de visão vertical / foco) ——
export const POS = track([
  [0, [0.05, 1.6]], [5.5, [0.15, -4.2]], [6.8, [0.05, -5.0]], [9.4, [0.0, -6.9]], [10.6, [0.12, -8.75]],
  [11.4, [0.3, -9.0]], [13.2, [0.5, -9.0]], [14.7, [-0.05, -12.3]], [15.3, [-0.1, -12.5]], [18.9, [-0.1, -12.5]],
  [20.1, [0.1, -13.6]], [22.7, [0.1, -15.6]], [24.4, [-0.25, ZC]], [27.3, [-4.25, ZC]], [38.0, [-4.25, ZC]],
  [43.2, [0.35, ZC]], [44.6, [0.55, ZC]], [47.3, [3.4, ZC]], [50.9, [4.25, ZC]], [51.2, [4.27, ZC - 0.05]], [52.3, [4.55, ZC - 0.75]], [60.0, [4.55, ZC - 0.75]],
]);
export const YAW = monotone([
  [0, 0.0], [5.5, 0.0], [6.8, -1.05], [9.4, -1.42], [10.6, -1.5], [11.4, -PI / 2], [13.2, -PI / 2],
  [14.7, PI / 2 - 0.15], [15.3, PI / 2], [18.9, PI / 2], [20.1, 0.0], [22.7, 0.0], [23.6, 0.6], [24.4, PI / 2],
  [27.3, PI / 2], [43.2, PI / 2], [44.6, -PI / 2], [51.0, -PI / 2], [52.3, -PI / 2 - 0.106], [60.0, -PI / 2 - 0.106],
]);
export const PITCH = monotone([
  [0, -0.03], [5.5, -0.03], [6.8, -0.02], [10.6, -0.03], [13.2, -0.02], [15.3, 0.0], [18.9, 0.0], [20.1, -0.01], [22.7, 0.0],
  [24.4, -0.02], [27.3, 0.0], [38.0, 0.0], [43.2, -0.01], [44.6, -0.02], [47.3, -0.03], [50.9, -0.02],
  [51.3, 0.0], [52.3, 0.109], [60.0, 0.109],
]);
// altura (agacha para a lente ficar paralela à tela/folha)
export const CAMH = monotone([
  [0, 0], [10.6, 0], [11.6, -0.2], [13.2, -0.2], [14.7, -0.28], [15.3, -0.34], [18.9, -0.34], [19.9, 0],
  [24.4, 0], [27.3, -0.14], [38.0, -0.14], [40.0, 0], [45.5, 0], [47.3, -0.26], [50.9, -0.3], [51.6, 0], [60.0, 0],
]);
export const FOV = monotone([
  [0, 64], [20.3, 64], [21.9, 15], [22.95, 15], [23.75, 64], [51.55, 64], [52.75, 23], [54.5, 23], [56.4, 34], [57.62, 30], [60.0, 30],
]);
export const FOCUS = monotone([
  [0, 0.35], [0.5, 0.6], [0.9, 9], [1.3, 4.0], [5.5, 4.0], [6.4, 0.8], [6.9, 1.7], [10.2, 1.6],
  [10.9, 0.6], [11.3, 1.2], [11.7, 0.88], [13.2, 0.88], [14.3, 0.5], [14.8, 1.3], [15.2, 0.9], [18.9, 0.9],
  [19.6, 2.2], [20.3, 2.2], [20.9, 40], [21.4, 7], [22.1, 13], [22.7, 20.5], [22.95, 20.5], [23.75, 6],
  [26.6, 0.6], [27.0, 1.8], [27.4, 1.18], [38.0, 1.18], [40.5, 3.5], [43.2, 3], [47.3, 2.1], [50.9, 1.75],
  [51.6, 3], [52.0, 15], [52.4, 5.5], [52.75, 7.7], [54.5, 7.7], [55.2, 2], [55.9, 30], [56.6, 4], [57.62, 7.7], [60, 7.7],
]);
export const APER = monotone([[0, 3.2], [20.3, 3.2], [21.9, 13], [22.95, 13], [23.75, 3.2], [51.55, 3.2], [52.75, 9], [60, 9]]);
export const FEAR = monotone([[0, 0.12], [23, 0.15], [30, 0.3], [33.0, 0.6], [34.9, 0.75], [38, 0.45], [43, 0.35], [51, 0.3], [54.5, 0.55], [57.5, 0.85], [58.5, 0.5], [60, 0.5]]);

// —— OSD (o relógio é prova) ——
export const DATE = 'OUT.27.1996';
export function clock(t) {
  if (t < T.tear[0] + 0.25) return t < 19.0 ? 'PM 10:42' : 'PM 10:43';
  return t < 50.0 ? 'AM  3:17' : 'AM  3:18';
}
export const battery = t => t < T.tear[0] + 0.25 ? 3 : t < T.die[0] ? 2 : 1;
