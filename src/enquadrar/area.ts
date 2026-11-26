// Área útil: o retângulo da imagem sem as faixas pretas que já vieram gravadas no vídeo
// (vídeo em pé com pilar, filme com tarja, print de celular...). Medida no clipe inteiro e também por plano,
// porque uma compilação pode ter um trecho em pé no meio de trechos deitados.
import { quadrosRgb } from "../ferramentas.ts";
import type { Ficha } from "../medir/ficha.ts";
import { medirFaixas, type Faixas, type TipoQuadro } from "../medir/imagem.ts";

export interface Retangulo {
  x: number;
  y: number;
  w: number;
  h: number;
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

/** Quadro de desenho (print ou texto sobre fundo escuro, tela preta): não serve para medir faixa. */
export const DESENHO: TipoQuadro[] = ["flutuante", "fundo_escuro", "preto"];

/**
 * Junta as faixas medidas em vários quadros num retângulo só.
 * Um lado só é cortado se a faixa aparece na maioria dos quadros que dá para medir.
 * `escala` converte pixels da amostra em pixels do vídeo; `folga` corta um pouco a mais (a beirada borrada).
 */
export function areaDasFaixas(amostras: Faixas[], largura: number, altura: number, escala: number, folga = 2): Retangulo {
  const medidos = amostras.filter((f) => !DESENHO.includes(f.tipo));
  const lado = (k: "esq" | "dir" | "topo" | "base") => {
    const com = medidos.map((f) => f[k]).filter((v) => v > 0);
    if (!medidos.length || com.length < medidos.length / 2) return 0;
    return Math.round(mediana(com) * escala) + folga;
  };
  const esq = lado("esq"), dir = lado("dir"), topo = lado("topo"), base = lado("base");
  // número par: o h264 com yuv420p não aceita recorte ímpar
  const par = (v: number) => v - (v % 2);
  const x = par(esq), y = par(topo);
  return { x, y, w: par(largura - x - dir), h: par(altura - y - base) };
}

export function intersecao(a: Retangulo, b: Retangulo): Retangulo {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.max(2, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(2, Math.min(a.y + a.h, b.y + b.h) - y) };
}

export interface MedidaDeArea {
  /** área útil do clipe inteiro, em pixels do vídeo */
  area: Retangulo;
  /** faixas de cada amostra (2 por segundo), para medir por plano */
  amostras: { t: number; faixas: Faixas }[];
  escala: number;
}

/** Mede as faixas em 2 quadros por segundo, numa cópia pequena do vídeo (320 de largura). */
export async function medirAreaUtil(video: string, ficha: Ficha): Promise<MedidaDeArea> {
  const largura = 320;
  const altura = Math.max(2, 2 * Math.round((largura * ficha.altura) / ficha.largura / 2));
  const cada = Math.max(1, Math.round((ficha.fps || 30) / 2));
  const amostras: MedidaDeArea["amostras"] = [];
  let i = 0;
  for await (const q of quadrosRgb(video, { largura, altura, fps: 0, cada })) {
    amostras.push({ t: (i++ * cada) / (ficha.fps || 30), faixas: medirFaixas(q, largura, altura) });
  }
  const escala = ficha.largura / largura;
  return { area: areaDasFaixas(amostras.map((a) => a.faixas), ficha.largura, ficha.altura, escala), amostras, escala };
}

/**
 * Momentos em que o desenho das faixas pretas muda (aparece, some ou muda de tamanho) e fica assim por pelo
 * menos `minimo_s`. Servem de corte extra: um print que entra por fusão não forma corte seco, mas muda a área
 * útil, e cada plano tem a sua. Quadro escuro (desenho) não conta como mudança.
 */
export function trocasDeArea(m: MedidaDeArea, largura: number, minimo_s = 1): number[] {
  const passo = Math.max(1, Math.round(0.02 * largura / m.escala)); // 2% da largura, em pixels da amostra
  const assinatura = (f: Faixas) => [f.esq, f.dir, f.topo, f.base].map((v) => Math.round(v / passo)).join(",");
  const validas = m.amostras.filter((a) => !DESENHO.includes(a.faixas.tipo));
  const trocas: number[] = [];
  let atual = validas.length ? assinatura(validas[0].faixas) : "";
  for (let i = 1; i < validas.length; i++) {
    const s = assinatura(validas[i].faixas);
    if (s === atual) continue;
    let fim = i;
    while (fim < validas.length && assinatura(validas[fim].faixas) === s) fim++;
    const dura = (fim < validas.length ? validas[fim].t : validas[validas.length - 1].t + 0.5) - validas[i].t;
    if (dura >= minimo_s) {
      trocas.push(validas[i].t);
      atual = s;
    }
  }
  return trocas;
}

/** Área útil só com as amostras de um trecho (dentro da área do clipe). */
export function areaDoTrecho(m: MedidaDeArea, de: number, ate: number, ficha: { largura: number; altura: number }): Retangulo {
  const dentro = m.amostras.filter((a) => a.t >= de - 1e-6 && a.t < ate - 1e-6);
  if (!dentro.length) return m.area;
  return intersecao(m.area, areaDasFaixas(dentro.map((a) => a.faixas), ficha.largura, ficha.altura, m.escala));
}
