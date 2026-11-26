// Música do anúncio do SHARINGAN (30 s), sintetizada: sem direito de terceiros. 133,33 BPM = 1 compasso a cada
// 1,8 s, o tamanho de cada cena do anúncio. Intro tensa (compassos 1-2), drop no olho (3,6 s), groove, trecho
// chiptune nos estilos (14,4-19,8 s), riser (25,2 s), batida final (27 s) e cauda até 30 s.
//
// uso: node scripts/gerar-musica-promo.ts   → graficos/public/promo/musica.wav (-14 LUFS)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../src/ferramentas.ts";

const TAXA = 48000, DUR = 30, BEAT = 0.45, BAR = 1.8;
const L = new Float32Array(DUR * TAXA), R = new Float32Array(DUR * TAXA);
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
let semente = 7;
const ruido = () => ((semente = (semente * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1;

/** Soma um som gerado por amostra (t = tempo desde o início da nota) no estéreo, com panorâmica. */
function por(ini: number, dur: number, f: (t: number) => number, vol = 1, pan = 0) {
  const a = Math.round(ini * TAXA), n = Math.round(dur * TAXA);
  for (let i = 0; i < n && a + i < L.length; i++) {
    const v = f(i / TAXA) * vol;
    L[a + i] += v * (1 - Math.max(0, pan));
    R[a + i] += v * (1 + Math.min(0, pan));
  }
}
const env = (t: number, ataque: number, queda: number) => Math.min(1, t / ataque) * Math.exp(-t / queda);
const serra = (fase: number) => 2 * (fase % 1) - 1;

const bumbo = (t0: number, vol = 0.9) => por(t0, 0.4, (t) => Math.sin(2 * Math.PI * (45 * t + 90 * (1 - Math.exp(-t * 30)) / 30)) * env(t, 0.002, 0.14), vol);
const palma = (t0: number, vol = 0.35) => { let lp = 0; por(t0, 0.25, (t) => ((lp += (ruido() - lp) * 0.5), lp) * env(t, 0.003, 0.06), vol); };
const chimbal = (t0: number, vol = 0.12, aberto = false) => { let ant = 0; por(t0, aberto ? 0.2 : 0.05, (t) => { const x = ruido(); const hp = x - ant; ant = x; return hp * env(t, 0.001, aberto ? 0.08 : 0.015); }, vol, 0.3); };
function baixo(t0: number, dur: number, nota: number, vol = 0.28) {
  let fase = 0, lp = 0;
  por(t0, dur, (t) => { fase += hz(nota) / TAXA; lp += (serra(fase) - lp) * 0.08; return (lp + 0.6 * Math.sin(2 * Math.PI * fase)) * Math.min(1, t / 0.005) * Math.min(1, (dur - t) / 0.02); }, vol);
}
function acorde(t0: number, dur: number, notas: number[], vol = 0.06) {
  notas.forEach((n, k) => {
    for (const desafina of [-0.08, 0.08]) {
      let fase = 0, lp = 0;
      por(t0, dur, (t) => { fase += hz(n + desafina) / TAXA; lp += (serra(fase) - lp) * 0.05; return lp * Math.min(1, t / 0.05) * Math.min(1, (dur - t) / 0.08); }, vol, desafina > 0 ? 0.4 : -0.4);
    }
    void k;
  });
}
const pluck = (t0: number, nota: number, vol = 0.1, pan = 0) => { let fase = 0; por(t0, 0.3, (t) => { fase += hz(nota) / TAXA; return ((fase % 1) < 0.5 ? 1 : -1) * env(t, 0.002, 0.07); }, vol, pan); };
function riser(t0: number, dur: number, vol = 0.25) {
  let ant = 0;
  por(t0, dur, (t) => { const x = ruido(); const k = 0.02 + 0.6 * (t / dur); ant += (x - ant) * k; return ant * (t / dur) ** 2; }, vol);
  let fase = 0;
  por(t0, dur, (t) => { fase += (200 + 1800 * (t / dur) ** 2) / TAXA; return Math.sin(2 * Math.PI * fase) * (t / dur) ** 2; }, vol * 0.25);
}
const prato = (t0: number, vol = 0.3) => { let ant = 0; por(t0, 2.5, (t) => { const x = ruido(); const hp = x - ant; ant = x; return hp * env(t, 0.002, 0.8); }, vol); };

// progressão (lá menor): Am F C G, um acorde por compasso
const PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const RAIZ = [45, 41, 48, 43];
const ARPEJO = [0, 2, 1, 2, 0, 2, 1, 2];

for (let bar = 0; bar < 16; bar++) {
  const t0 = bar * BAR;
  const k = bar % 4;
  const raiz = RAIZ[k];
  if (bar < 2) {
    // intro: pulso grave em colcheias, tensão crescendo
    for (let i = 0; i < 8; i++) baixo(t0 + i * BEAT / 2, BEAT / 2 * 0.8, raiz, 0.12 + 0.06 * bar + 0.01 * i);
    for (let i = 0; i < 4; i++) chimbal(t0 + i * BEAT + BEAT / 2, 0.06);
    if (bar === 1) riser(t0, BAR, 0.3);
    continue;
  }
  if (bar === 14) {
    // riser antes da batida final: sem bumbo, caixa acelerando
    riser(t0, BAR, 0.35);
    for (let i = 0; i < 16; i++) palma(t0 + i * BAR / 16, 0.12 + 0.015 * i);
    acorde(t0, BAR, PROG[k], 0.04);
    continue;
  }
  if (bar === 15) {
    // batida final e cauda
    bumbo(t0, 1); prato(t0, 0.35); acorde(t0, 3, PROG[0], 0.08); baixo(t0, 2.5, 45, 0.3);
    continue;
  }
  if (bar === 2) prato(t0, 0.3);
  const chiptune = bar >= 8 && bar <= 10;
  for (let i = 0; i < 4; i++) {
    bumbo(t0 + i * BEAT);
    if (i % 2) palma(t0 + i * BEAT);
    chimbal(t0 + i * BEAT + BEAT / 2, 0.1, i === 3);
    // baixo no contratempo (bombeando com o bumbo)
    baixo(t0 + i * BEAT + BEAT / 2, BEAT / 2 * 0.9, raiz + (i === 3 ? 12 : 0));
  }
  acorde(t0, BAR, PROG[k], chiptune ? 0.03 : 0.06);
  // arpejo: pluck nas partes normais, quadrada aguda (8 bits) no trecho dos estilos
  for (let i = 0; i < 8; i++) {
    const n = PROG[k][ARPEJO[i]] + 12 + (chiptune ? 12 : 0);
    pluck(t0 + i * BEAT / 2, n, chiptune ? 0.08 : 0.06, i % 2 ? 0.35 : -0.35);
  }
}

// grava estéreo 16 bits e acerta em -14 LUFS / -1,5 dBTP
const PASTA = join(import.meta.dirname, "..", "graficos", "public", "promo");
mkdirSync(PASTA, { recursive: true });
const cru = join(PASTA, "musica_cru.wav");
const dados = Buffer.alloc(L.length * 4);
let pico = 0;
for (let i = 0; i < L.length; i++) pico = Math.max(pico, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.9 / Math.max(pico, 1e-6);
for (let i = 0; i < L.length; i++) {
  dados.writeInt16LE(Math.round(Math.tanh(L[i] * g) * 32000), i * 4);
  dados.writeInt16LE(Math.round(Math.tanh(R[i] * g) * 32000), i * 4 + 2);
}
const cab = Buffer.alloc(44);
cab.write("RIFF", 0); cab.writeUInt32LE(36 + dados.length, 4); cab.write("WAVE", 8); cab.write("fmt ", 12); cab.writeUInt32LE(16, 16);
cab.writeUInt16LE(1, 20); cab.writeUInt16LE(2, 22); cab.writeUInt32LE(TAXA, 24); cab.writeUInt32LE(TAXA * 4, 28); cab.writeUInt16LE(4, 32); cab.writeUInt16LE(16, 34);
cab.write("data", 36); cab.writeUInt32LE(dados.length, 40);
writeFileSync(cru, Buffer.concat([cab, dados]));
await rodar("ffmpeg", ["-v", "error", "-y", "-i", cru, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", join(PASTA, "musica.wav")]);
console.log(`música → ${join(PASTA, "musica.wav")}`);
