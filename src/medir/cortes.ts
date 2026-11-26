// Cortes secos e mudanças parciais na tela, a partir da diferença entre quadros vizinhos.
//
// Para cada quadro i guardamos duas medidas contra o quadro i-1:
//   g[i]: diferença média de cor no quadro inteiro (0 a 255)
//   f[i]: fração das células de uma grade 8x6 que mudaram de verdade
// Um evento é um pico de g bem acima da vizinhança. Pico que muda a tela quase toda é corte;
// pico que muda só uma parte (texto, placar, print entrando) é mudança.
// Limite conhecido: fusão, fade e transição de vários quadros não formam pico e não são contados.

export const GRADE_X = 8;
export const GRADE_Y = 6;

export interface OpcoesDeteccao {
  /** diferença mínima de uma célula para contar como "mudou" (0 a 255) */
  limiarCelula: number;
  /** g mínimo para ser evento */
  pisoMudanca: number;
  /** g mínimo para ser corte */
  pisoCorte: number;
  /** quantas vezes acima da vizinhança o pico precisa estar */
  razao: number;
  /** fração mínima de células mudadas para ser corte */
  fracaoCorte: number;
}

export const PADRAO: OpcoesDeteccao = {
  limiarCelula: 12,
  pisoMudanca: 3,
  pisoCorte: 8,
  razao: 3,
  fracaoCorte: 0.6,
};

/** Diferença entre dois quadros RGB do mesmo tamanho. */
export function diferenca(
  anterior: Uint8Array,
  atual: Uint8Array,
  largura: number,
  altura: number,
  limiarCelula = PADRAO.limiarCelula,
): { g: number; f: number } {
  const celulas = new Float64Array(GRADE_X * GRADE_Y);
  const contagem = new Float64Array(GRADE_X * GRADE_Y);
  let total = 0;
  for (let y = 0; y < altura; y++) {
    const cy = Math.floor((y * GRADE_Y) / altura);
    for (let x = 0; x < largura; x++) {
      const k = (y * largura + x) * 3;
      const d =
        (Math.abs(atual[k] - anterior[k]) + Math.abs(atual[k + 1] - anterior[k + 1]) + Math.abs(atual[k + 2] - anterior[k + 2])) / 3;
      total += d;
      const c = cy * GRADE_X + Math.floor((x * GRADE_X) / largura);
      celulas[c] += d;
      contagem[c]++;
    }
  }
  let mudaram = 0;
  for (let c = 0; c < celulas.length; c++) if (celulas[c] / contagem[c] > limiarCelula) mudaram++;
  return { g: total / (largura * altura), f: mudaram / celulas.length };
}

function mediana(valores: number[]): number {
  if (!valores.length) return 0;
  const s = [...valores].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export interface Eventos {
  /** índices dos quadros onde começa um plano novo */
  cortes: number[];
  /** índices dos quadros onde parte da tela muda sem corte */
  mudancas: number[];
}

/** Acha os eventos nas séries g e f (índice 0 é o primeiro quadro, sem anterior). */
export function detectarEventos(g: ArrayLike<number>, f: ArrayLike<number>, fps: number, op: OpcoesDeteccao = PADRAO): Eventos {
  const n = g.length;
  const meia = Math.max(5, Math.round(fps / 2));
  const cortes: number[] = [];
  const mudancas: number[] = [];
  for (let i = 1; i < n; i++) {
    if (g[i] < op.pisoMudanca) continue;
    // precisa ser o maior pico em ±2 quadros (um flash branco vira um evento só)
    let maior = true;
    for (let j = Math.max(1, i - 2); j <= Math.min(n - 1, i + 2); j++) {
      if (j !== i && (g[j] > g[i] || (g[j] === g[i] && j < i))) maior = false;
    }
    if (!maior) continue;
    // vizinhança: ignora quadros repetidos (g quase 0), comuns em vídeo convertido de 15 ou 24 qps
    const viz: number[] = [];
    for (let j = Math.max(1, i - meia); j <= Math.min(n - 1, i + meia); j++) {
      if (Math.abs(j - i) > 2 && g[j] >= 0.5) viz.push(g[j]);
    }
    const base = viz.length >= 5 ? mediana(viz) : 0;
    if (g[i] < op.razao * base + 2) continue;
    if (f[i] >= op.fracaoCorte && g[i] >= op.pisoCorte) cortes.push(i);
    else mudancas.push(i);
  }
  return { cortes, mudancas };
}

export interface ResumoRitmo {
  cortes: number;
  cortes_por_min: number;
  plano_medio_s: number;
  plano_mediana_s: number;
  plano_p10_s: number;
  plano_p90_s: number;
  faixas: { ate_1s: number; de_1_a_2s: number; de_2_a_4s: number; de_4_a_8s: number; acima_8s: number };
  mudancas: number;
  mudancas_por_min: number;
  trocas_por_min: number;
  maior_trecho_sem_troca_s: number;
}

function percentil(s: number[], p: number): number {
  if (!s.length) return 0;
  const pos = (s.length - 1) * p;
  const a = Math.floor(pos);
  const b = Math.ceil(pos);
  return s[a] + (s[b] - s[a]) * (pos - a);
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Números do ritmo a partir dos tempos (em segundos) dos cortes e das mudanças. */
export function resumirRitmo(temposCortes: number[], temposMudancas: number[], duracao: number): ResumoRitmo {
  const bordas = [0, ...temposCortes, duracao];
  const planos = bordas.slice(1).map((t, i) => t - bordas[i]).filter((d) => d > 0);
  const s = [...planos].sort((a, b) => a - b);
  const conta = (min: number, max: number) => planos.filter((d) => d >= min && d < max).length / (planos.length || 1);
  const trocas = [0, ...[...temposCortes, ...temposMudancas].sort((a, b) => a - b), duracao];
  let maior = 0;
  for (let i = 1; i < trocas.length; i++) maior = Math.max(maior, trocas[i] - trocas[i - 1]);
  const min = duracao / 60;
  return {
    cortes: temposCortes.length,
    cortes_por_min: r2(temposCortes.length / min),
    plano_medio_s: r2(duracao / planos.length),
    plano_mediana_s: r2(percentil(s, 0.5)),
    plano_p10_s: r2(percentil(s, 0.1)),
    plano_p90_s: r2(percentil(s, 0.9)),
    faixas: {
      ate_1s: r3(conta(0, 1)),
      de_1_a_2s: r3(conta(1, 2)),
      de_2_a_4s: r3(conta(2, 4)),
      de_4_a_8s: r3(conta(4, 8)),
      acima_8s: r3(conta(8, Infinity)),
    },
    mudancas: temposMudancas.length,
    mudancas_por_min: r2(temposMudancas.length / min),
    trocas_por_min: r2((temposCortes.length + temposMudancas.length) / min),
    maior_trecho_sem_troca_s: r2(maior),
  };
}
