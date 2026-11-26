// Trilhas de fundo do canal, sintetizadas por nós (somas de senoides, sem amostra de ninguém): sem licença de
// terceiros, sem risco de Content ID. Uma por clima do vídeo: informativo, emocional, épico. Cada uma é um laço
// que emenda sem costura (as notas e o eco dão a volta no fim do laço), para a montagem repetir quanto precisar.
// Grava em graficos/public/trilhas/. O plano de cenas escolhe o clima por trecho (cenas.json, campo "trilha").
//
// uso: node scripts/gerar-trilhas.ts
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../src/ferramentas.ts";

const PASTA = join(import.meta.dirname, "..", "graficos", "public", "trilhas");
const TAXA = 48000;

/** Frequência de uma nota MIDI (69 = Lá 440). */
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

interface Nota {
  /** começo em segundos dentro do laço */
  t: number;
  dur: number;
  nota: number;
  vol: number;
  timbre: "pad" | "piano" | "pluck" | "grave" | "tambor";
}

/** Uma amostra de cada timbre no tempo `x` desde o começo da nota. */
function som(n: Nota, x: number, lado: number): number {
  const f = hz(n.nota);
  if (n.timbre === "pad") {
    // dente de serra suave (6 harmônicos), duas vozes desafinadas, ataque e saída lentos
    const env = Math.min(1, x / 1.6) * Math.min(1, Math.max(0, (n.dur - x) / 1.6));
    let s = 0;
    for (let h = 1; h <= 6; h++) s += Math.sin(2 * Math.PI * f * h * (1 + lado * 0.0018) * x) / (h * h * 0.7 + 0.3);
    return 0.22 * env * s;
  }
  if (n.timbre === "piano") {
    const env = Math.exp(-x * 1.4) * Math.min(1, x / 0.005) * Math.min(1, Math.max(0, (n.dur - x) / 0.3));
    return 0.5 * env * (Math.sin(2 * Math.PI * f * x) + 0.35 * Math.sin(4 * Math.PI * f * x) * Math.exp(-x * 3) + 0.12 * Math.sin(6 * Math.PI * f * x) * Math.exp(-x * 5));
  }
  if (n.timbre === "pluck") {
    const env = Math.exp(-x * 7) * Math.min(1, x / 0.004);
    return 0.4 * env * (Math.sin(2 * Math.PI * f * x) + 0.25 * Math.sin(4 * Math.PI * f * x));
  }
  if (n.timbre === "grave") {
    const env = Math.min(1, x / 0.02) * Math.exp(-x * 3.5);
    return 0.55 * env * (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(4 * Math.PI * f * x));
  }
  // tambor grave (tímpano): senoide que cai de afinação, com um pouco de ruído no ataque
  const env = Math.exp(-x * 4.5) * Math.min(1, x / 0.003);
  const fase = 2 * Math.PI * (f * x + (f * 0.6 * (1 - Math.exp(-x * 25))) / 25);
  return 0.9 * env * Math.sin(fase) + 0.08 * (Math.random() * 2 - 1) * Math.exp(-x * 40);
}

/** Desenha as notas num laço de `dur` segundos; o que passa do fim dá a volta para o começo. */
function desenhar(notas: Nota[], dur: number): [Float32Array, Float32Array] {
  const n = Math.round(dur * TAXA);
  const e = new Float32Array(n), d = new Float32Array(n);
  for (const nota of notas) {
    const ini = Math.round(nota.t * TAXA), tam = Math.round((nota.timbre === "pad" ? nota.dur : Math.min(nota.dur + 2.5, dur)) * TAXA);
    // abre a nota no estéreo um pouco (cada nota num lugar), mas o grave fica no meio
    const pan = nota.timbre === "grave" || nota.timbre === "tambor" ? 0 : Math.sin(nota.nota * 1.7) * 0.4;
    for (let k = 0; k < tam; k++) {
      const x = k / TAXA, i = (ini + k) % n;
      e[i] += nota.vol * som(nota, x, -1) * (1 - pan);
      d[i] += nota.vol * som(nota, x, 1) * (1 + pan);
    }
  }
  return [e, d];
}

/** Eco de sala (filtros em pente + passa-tudo, Schroeder), rodado duas voltas para o laço emendar sem costura. */
export function sala(x: Float32Array, molhado: number, semente: number): Float32Array {
  const n = x.length;
  const pentes = [1557, 1617, 1491, 1422].map((a) => a + semente), passa = [225, 556];
  const saida = new Float32Array(n);
  const bufs = pentes.map((a) => new Float32Array(a)), pos = pentes.map(() => 0);
  const bufsP = passa.map((a) => new Float32Array(a)), posP = passa.map(() => 0);
  for (let volta = 0; volta < 3; volta++) {
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let c = 0; c < pentes.length; c++) {
        const b = bufs[c], y = b[pos[c]];
        b[pos[c]] = x[i] + y * 0.86;
        pos[c] = (pos[c] + 1) % b.length;
        s += y;
      }
      s /= pentes.length;
      for (let c = 0; c < passa.length; c++) {
        const b = bufsP[c], y = b[posP[c]];
        b[posP[c]] = s + y * 0.5;
        posP[c] = (posP[c] + 1) % b.length;
        s = y - s * 0.5;
      }
      if (volta === 2) saida[i] = x[i] * (1 - molhado) + s * molhado * 2.2;
    }
  }
  return saida;
}

// acordes em notas MIDI (raiz grave + vozes do meio)
const ACORDES: Record<string, number[]> = {
  Dmaj7: [50, 62, 66, 69, 73], Bm7: [47, 62, 66, 69, 71], Gmaj7: [43, 59, 62, 66, 71], A: [45, 61, 64, 69, 73],
  Am: [45, 60, 64, 69, 72], F: [41, 60, 65, 69, 72], C: [48, 60, 64, 67, 72], G: [43, 59, 62, 67, 71],
  Dm: [38, 57, 62, 65, 69], Bb: [34, 58, 62, 65, 70], Fm: [41, 57, 60, 65, 69], C2: [36, 55, 60, 64, 67],
};

function pads(sequencia: string[], porAcorde: number, vol: number): Nota[] {
  return sequencia.flatMap((a, i) =>
    ACORDES[a].slice(1).map((nota) => ({ t: i * porAcorde - 0.8, dur: porAcorde + 1.6, nota, vol, timbre: "pad" as const })),
  ).map((n) => ({ ...n, t: n.t < 0 ? n.t + sequencia.length * porAcorde : n.t }));
}

export const TRILHAS: Record<string, { descricao: string; notas: () => Nota[]; dur: number; molhado: number; filtro: string }> = {
  informativo: {
    descricao: "Ré maior, 90 bpm: tapete suave + arpejo leve em colcheias (explicação, contexto, números)",
    dur: 4 * (8 * 60 / 90 / 2) * 2, // 4 acordes de 2 compassos
    molhado: 0.35,
    filtro: "lowpass=f=4200,highpass=f=60",
    notas: () => {
      const seq = ["Dmaj7", "Bm7", "Gmaj7", "A"], porAcorde = 8 * 60 / 90 / 2 * 2, colcheia = 60 / 90 / 2;
      const arpejo = seq.flatMap((a, i) => Array.from({ length: Math.round(porAcorde / colcheia) }, (_, k) => {
        const vozes = ACORDES[a].slice(1);
        return { t: i * porAcorde + k * colcheia, dur: colcheia, nota: vozes[[0, 2, 1, 3, 2, 1, 3, 2][k % 8]] + 12, vol: k % 2 ? 0.16 : 0.22, timbre: "pluck" as const };
      }));
      const grave = seq.flatMap((a, i) => [0, 1].map((m) => ({ t: i * porAcorde + m * porAcorde / 2, dur: porAcorde / 2, nota: ACORDES[a][0], vol: 0.35, timbre: "grave" as const })));
      return [...pads(seq, porAcorde, 0.55), ...arpejo, ...grave];
    },
  },
  emocional: {
    descricao: "Lá menor, lento: tapete + piano em notas longas (crítica, virada, momento humano)",
    dur: 4 * 6,
    molhado: 0.5,
    filtro: "lowpass=f=3200,highpass=f=50",
    notas: () => {
      const seq = ["Am", "F", "C", "G"], porAcorde = 6;
      const piano = seq.flatMap((a, i) => {
        const v = ACORDES[a].slice(1);
        return [
          { t: i * porAcorde, dur: 3, nota: v[0] + 12, vol: 0.35, timbre: "piano" as const },
          { t: i * porAcorde + 1.5, dur: 1.5, nota: v[2] + 12, vol: 0.22, timbre: "piano" as const },
          { t: i * porAcorde + 3, dur: 3, nota: v[1] + 12, vol: 0.28, timbre: "piano" as const },
          { t: i * porAcorde + 4.5, dur: 1.5, nota: v[3], vol: 0.2, timbre: "piano" as const },
        ];
      });
      return [...pads(seq, porAcorde, 0.6), ...piano, ...seq.map((a, i) => ({ t: i * porAcorde, dur: porAcorde, nota: ACORDES[a][0], vol: 0.3, timbre: "grave" as const }))];
    },
  },
  suspense: {
    descricao: "Ré menor, lento: grave contínuo, batida de coração e notas agudas soltas (mistério, antes da revelação)",
    dur: 4 * 6,
    molhado: 0.6,
    filtro: "lowpass=f=2600,highpass=f=30",
    notas: () => {
      const dur = 24;
      // grave contínuo (Ré e Lá graves) que não muda: a tensão vem de não resolver
      // (duas camadas de 13,6 s defasadas meio laço: uma entra enquanto a outra sai, sem buraco)
      const drone = [0, 12].flatMap((t0) => [38, 45, 50].map((nota) => ({ t: t0, dur: 13.6, nota, vol: nota === 50 ? 0.35 : 0.55, timbre: "pad" as const })));
      // batida de coração: duas pancadas graves a cada 1,5 s
      const coracao = Array.from({ length: dur / 1.5 }, (_, k) => [
        { t: k * 1.5, dur: 1, nota: 31, vol: 0.55, timbre: "tambor" as const },
        { t: k * 1.5 + 0.28, dur: 1, nota: 31, vol: 0.38, timbre: "tambor" as const },
      ]).flat();
      // notas agudas soltas, dissonantes (segunda menor), bem baixinho
      const agudas = [[2, 74], [7.5, 75], [13, 74], [18.5, 70]].map(([t, nota]) => ({ t, dur: 3, nota, vol: 0.14, timbre: "piano" as const }));
      return [...drone, ...coracao, ...agudas];
    },
  },
  epico: {
    descricao: "Ré menor, 80 bpm: tapete grave + pulso em colcheias + tímpano nos tempos fortes (jogo decisivo, título)",
    dur: 4 * (4 * 60 / 80) * 2,
    molhado: 0.4,
    filtro: "lowpass=f=3800,highpass=f=35",
    notas: () => {
      const seq = ["Dm", "Bb", "F", "C2"], tempo = 60 / 80, porAcorde = 8 * tempo;
      const pulso = seq.flatMap((a, i) => Array.from({ length: 16 }, (_, k) => ({ t: i * porAcorde + k * tempo / 2, dur: tempo / 2, nota: ACORDES[a][0] + 12, vol: k % 4 === 0 ? 0.42 : 0.26, timbre: "grave" as const })));
      const tambor = seq.flatMap((_, i) => [0, 4].map((b) => ({ t: i * porAcorde + b * tempo, dur: 2, nota: 33, vol: 0.5, timbre: "tambor" as const })));
      const tema = seq.map((a, i) => ({ t: i * porAcorde + 2 * tempo, dur: 4, nota: ACORDES[a][3] + 12, vol: 0.18, timbre: "piano" as const }));
      return [...pads(seq, porAcorde, 0.6), ...pulso, ...tambor, ...tema];
    },
  },
};

if (import.meta.main) {
  mkdirSync(PASTA, { recursive: true });
  for (const [nome, t] of Object.entries(TRILHAS)) {
    const [e, d] = desenhar(t.notas(), t.dur);
    const se = sala(e, t.molhado, 0), sd = sala(d, t.molhado, 23);
    let pico = 1e-9;
    for (let i = 0; i < se.length; i++) pico = Math.max(pico, Math.abs(se[i]), Math.abs(sd[i]));
    const bruto = new Float32Array(se.length * 2);
    for (let i = 0; i < se.length; i++) {
      bruto[2 * i] = (se[i] / pico) * 0.8;
      bruto[2 * i + 1] = (sd[i] / pico) * 0.8;
    }
    const raw = join(PASTA, `${nome}.f32`);
    writeFileSync(raw, Buffer.from(bruto.buffer));
    await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-f", "f32le", "-ar", String(TAXA), "-ac", "2", "-i", raw, "-af", t.filtro, "-c:a", "pcm_s16le", join(PASTA, `${nome}.wav`)]);
    rmSync(raw);
    console.log(`${nome}.wav (${t.dur.toFixed(1)} s, laço): ${t.descricao}`);
  }
  writeFileSync(
    join(PASTA, "LICENCA.md"),
    "# Trilhas de fundo\n\nSintetizadas pelo próprio projeto (`node scripts/gerar-trilhas.ts`): somas de senoides geradas em código, sem\namostra, loop ou gravação de terceiros. Licença: obra própria do SHARINGAN, uso livre.\nNão há música comercial nem conteúdo de bibliotecas externas aqui.\n",
  );
}
