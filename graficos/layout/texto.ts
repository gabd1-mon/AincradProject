// Medir e encaixar texto com as larguras reais das fontes (metricas.json, sem kerning; o CSS também roda sem
// kerning, então a conta bate com o quadro renderizado).
import metricas from "../metricas.json" with { type: "json" };
import type { NomeFonte } from "../tema.ts";

type Metrica = { ascendente: number; descendente: number; maiuscula: number; padrao: number; larguras: Record<string, number> };
const M = metricas as unknown as Record<NomeFonte, Metrica>;

/** Largura em px de um texto numa fonte e tamanho; `espacamento` em em (letter-spacing). */
export function medir(texto: string, fonte: NomeFonte, tamanho: number, espacamento = 0): number {
  const m = M[fonte];
  let w = 0;
  for (const c of texto) w += m.larguras[c] ?? m.padrao;
  // o letter-spacing do CSS entra depois de cada letra, inclusive a última
  return (w + espacamento * [...texto].length) * tamanho;
}

export function alturaMaiuscula(fonte: NomeFonte, tamanho: number): number {
  return M[fonte].maiuscula * tamanho;
}

export interface Encaixe {
  tamanho: number;
  linhas: string[];
  /** largura da maior linha */
  largura: number;
  /** altura do bloco (linhas × tamanho × entrelinha) */
  altura: number;
  coube: boolean;
}

export interface PedidoDeTexto {
  texto: string;
  fonte: NomeFonte;
  max: number;
  min: number;
  larguraMax: number;
  linhasMax: number;
  entrelinha: number;
  espacamento?: number;
}

/** Quebra em linhas de no máximo `larguraMax` (por palavra). Palavra maior que a linha fica sozinha. */
export function quebrar(texto: string, fonte: NomeFonte, tamanho: number, larguraMax: number, espacamento = 0): string[] {
  const palavras = texto.split(/\s+/).filter(Boolean);
  const linhas: string[] = [];
  let atual = "";
  for (const p of palavras) {
    const tentativa = atual ? `${atual} ${p}` : p;
    if (!atual || medir(tentativa, fonte, tamanho, espacamento) <= larguraMax) atual = tentativa;
    else {
      linhas.push(atual);
      atual = p;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** O maior tamanho (de `max` até `min`, de 2 em 2 px) em que o texto cabe na largura e no número de linhas. */
export function encaixar(p: PedidoDeTexto): Encaixe {
  const esp = p.espacamento ?? 0;
  let ultimo: Encaixe | null = null;
  for (let t = p.max; t >= p.min; t -= 2) {
    const linhas = quebrar(p.texto, p.fonte, t, p.larguraMax, esp);
    const largura = Math.max(0, ...linhas.map((l) => medir(l, p.fonte, t, esp)));
    ultimo = { tamanho: t, linhas, largura, altura: linhas.length * t * p.entrelinha, coube: linhas.length <= p.linhasMax && largura <= p.larguraMax };
    if (ultimo.coube) return ultimo;
  }
  return ultimo!;
}
