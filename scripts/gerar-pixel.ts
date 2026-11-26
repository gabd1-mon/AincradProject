// Sons e trilhas de 8 bits do molde pixel art, sintetizados (onda quadrada, triângulo e ruído): sem licença de
// terceiros. Grava em graficos/public/pixel/sons/ e graficos/public/pixel/trilhas/<clima>.wav (os mesmos climas do
// plano: informativo, emocional, epico, suspense).
//
// uso: node scripts/gerar-pixel.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TAXA = 48000;
const PASTA = join(import.meta.dirname, "..", "graficos", "public", "pixel");
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function wav(arquivo: string, amostras: Float32Array) {
  const dados = Buffer.alloc(amostras.length * 2);
  amostras.forEach((v, i) => dados.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), i * 2));
  const cab = Buffer.alloc(44);
  cab.write("RIFF", 0); cab.writeUInt32LE(36 + dados.length, 4); cab.write("WAVE", 8); cab.write("fmt ", 12);
  cab.writeUInt32LE(16, 16); cab.writeUInt16LE(1, 20); cab.writeUInt16LE(1, 22); cab.writeUInt32LE(TAXA, 24);
  cab.writeUInt32LE(TAXA * 2, 28); cab.writeUInt16LE(2, 32); cab.writeUInt16LE(16, 34); cab.write("data", 36); cab.writeUInt32LE(dados.length, 40);
  writeFileSync(arquivo, Buffer.concat([cab, dados]));
}

type Onda = "quadrada" | "pulso" | "triangulo" | "ruido";
let ruido = 1;
const onda = (tipo: Onda, fase: number) => {
  const p = fase % 1;
  if (tipo === "quadrada") return p < 0.5 ? 1 : -1;
  if (tipo === "pulso") return p < 0.25 ? 1 : -1;
  if (tipo === "triangulo") return 4 * Math.abs(p - 0.5) - 1;
  ruido = (ruido * 1103515245 + 12345) & 0x7fffffff;
  return (ruido / 0x3fffffff) - 1;
};

/** Notas: [início s, duração s, frequência (Hz) ou função do tempo, onda, volume]. */
type Nota = [number, number, number | ((t: number) => number), Onda, number];
function tocar(notas: Nota[], dur: number): Float32Array {
  const out = new Float32Array(Math.round(dur * TAXA));
  for (const [ini, d, f, tipo, vol] of notas) {
    let fase = 0;
    const a = Math.round(ini * TAXA), n = Math.round(d * TAXA);
    for (let i = 0; i < n && a + i < out.length; i++) {
      const t = i / TAXA;
      const freq = typeof f === "number" ? f : f(t);
      fase += tipo === "ruido" ? 1 : freq / TAXA;
      // ataque curto e soltura curta (sem estalo), com caída leve
      const env = Math.min(1, t / 0.004) * Math.min(1, (d - t) / 0.012) * (tipo === "ruido" ? Math.exp(-t * 18) : 1);
      out[a + i] += onda(tipo, tipo === "ruido" ? fase : fase) * vol * env;
    }
  }
  return out;
}

// ---------- efeitos
const SONS: Record<string, () => Float32Array> = {
  moeda: () => tocar([[0, 0.07, hz(83), "quadrada", 0.35], [0.07, 0.35, hz(88), "quadrada", 0.35]], 0.45),
  pulo: () => tocar([[0, 0.2, (t) => 260 + t * 3600, "pulso", 0.32]], 0.22),
  powerup: () => tocar([60, 64, 67, 72, 76, 79, 84, 88].map((m, i) => [i * 0.045, 0.06, hz(m), "quadrada", 0.3] as Nota), 0.45),
  select: () => tocar([[0, 0.05, hz(84), "pulso", 0.3], [0.05, 0.05, hz(91), "pulso", 0.25]], 0.11),
  hit: () => tocar([[0, 0.14, (t) => 220 - t * 900, "quadrada", 0.35], [0, 0.18, 0, "ruido", 0.4]], 0.2),
  sino: () => tocar([[0, 0.7, hz(91), "triangulo", 0.45], [0, 0.7, hz(96), "triangulo", 0.3], [0.12, 0.6, hz(91), "triangulo", 0.25]], 0.8),
  clique: () => tocar([[0, 0.02, 0, "ruido", 0.5], [0, 0.03, hz(96), "pulso", 0.2]], 0.05),
  sobe: () => tocar(Array.from({ length: 16 }, (_, i) => [i * 0.04, 0.04, hz(60 + i * 2), "pulso", 0.22] as Nota), 0.68),
  // bipes de texto de RPG, 15 por segundo, em laço de 4 s (a peça corta no tamanho do texto)
  texto: () => tocar(Array.from({ length: 60 }, (_, i) => [i / 15, 0.025, hz(76 + ((i * 7) % 5)), "pulso", 0.18] as Nota), 4),
};

// ---------- trilhas chiptune (laço de 8 compassos): melodia em quadrada, baixo em triângulo, chimbal de ruído
const CLIMAS: Record<string, { bpm: number; raiz: number; escala: number[]; acordes: number[]; melodia: number[]; hat: boolean; vol: number }> = {
  informativo: { bpm: 118, raiz: 60, escala: [0, 2, 4, 7, 9], acordes: [0, 5, 7, 5], melodia: [0, 2, 4, 2, 3, 4, 2, 1], hat: true, vol: 1 },
  emocional: { bpm: 84, raiz: 57, escala: [0, 3, 5, 7, 10], acordes: [0, 8, 3, 10], melodia: [4, 3, 2, 1, 2, 3, 1, 0], hat: false, vol: 0.9 },
  epico: { bpm: 140, raiz: 62, escala: [0, 3, 5, 7, 10], acordes: [0, 10, 8, 7], melodia: [0, 1, 2, 4, 3, 2, 4, 5], hat: true, vol: 1 },
  suspense: { bpm: 76, raiz: 52, escala: [0, 1, 5, 7, 8], acordes: [0, 0, 1, 0], melodia: [0, -1, 1, -1, 2, -1, 1, -1], hat: false, vol: 0.85 },
};
function trilha(c: (typeof CLIMAS)[string]): Float32Array {
  const tempo = 60 / c.bpm, compasso = 4 * tempo, notas: Nota[] = [];
  const nota = (grau: number, oitava = 0) => c.raiz + 12 * (oitava + Math.floor(grau / c.escala.length)) + c.escala[((grau % c.escala.length) + c.escala.length) % c.escala.length];
  for (let b = 0; b < 8; b++) {
    const ac = c.acordes[b % c.acordes.length], t0 = b * compasso;
    // baixo: semínimas na raiz do acorde, oitava abaixo
    for (let k = 0; k < 4; k++) notas.push([t0 + k * tempo, tempo * 0.9, hz(c.raiz - 12 + ac + (k === 2 ? 7 : 0)), "triangulo", 0.32 * c.vol]);
    // arpejo em colcheias (fundo)
    for (let k = 0; k < 8; k++) notas.push([t0 + k * tempo * 0.5, tempo * 0.4, hz(c.raiz + ac + [0, 4, 7, 12][k % 4] - (c.escala[1] === 3 || c.escala[1] === 1 ? (k % 4 === 1 ? 1 : 0) : 0)), "pulso", 0.07 * c.vol]);
    // melodia: 4 notas por compasso, variando a cada volta
    for (let k = 0; k < 4; k++) {
      const g = c.melodia[(b * 4 + k) % c.melodia.length];
      if (g < 0) continue;
      notas.push([t0 + k * tempo, tempo * (k === 3 ? 0.95 : 0.7), hz(nota(g + (b % 4 === 3 ? 1 : 0), 1)), "quadrada", 0.13 * c.vol]);
    }
    if (c.hat) for (let k = 0; k < 8; k++) notas.push([t0 + k * tempo * 0.5, 0.04, 0, "ruido", k % 2 ? 0.05 : 0.09]);
  }
  return tocar(notas, 8 * compasso);
}

mkdirSync(join(PASTA, "sons"), { recursive: true });
mkdirSync(join(PASTA, "trilhas"), { recursive: true });
for (const [nome, gerar] of Object.entries(SONS)) wav(join(PASTA, "sons", `${nome}.wav`), gerar());
for (const [nome, c] of Object.entries(CLIMAS)) wav(join(PASTA, "trilhas", `${nome}.wav`), trilha(c));
console.log(`sons: ${Object.keys(SONS).join(", ")}\ntrilhas: ${Object.keys(CLIMAS).join(", ")} → ${PASTA}`);
