// Caminho do rosto dentro de um trecho já enquadrado, para o círculo de destaque seguir o jogador em vez de
// ficar parado no centro (o jogador anda e o enquadramento mexe; o círculo ficava fora da cara).

import { rodar } from "../ferramentas.ts";
import { rostosGrandes } from "../enquadrar/camera.ts";
import type { Caixa, Detectores } from "../enquadrar/detectar.ts";
import { encaixe, quadrosEncaixados } from "../enquadrar/quadros.ts";

/** Um ponto do caminho: tempo em s desde o início do trecho; x, y e raio em fração do quadro (raio pela altura). */
export interface PontoRastro { t: number; x: number; y: number; r: number }

const AMOSTRAS_POR_S = 10;
/** raio do círculo em relação ao lado maior da caixa do rosto (a caixa do YuNet pega só o rosto, sem cabelo) */
const RAIO_POR_ROSTO = 0.85;
/** pulo maior que isso (fração da largura) entre amostras seguidas é outro rosto: fica no de antes */
const PULO_MAX = 0.18;

/**
 * Escolhe, em cada amostra, o rosto mais perto do anterior (o primeiro: o mais perto de `dica`), segura a última
 * posição nas amostras sem rosto e suaviza com média móvel. Sem nenhum rosto no trecho devolve [].
 */
export function caminhoDoRosto(amostras: { t: number; caixas: Caixa[] }[], W: number, H: number, dica = { x: 0.5, y: 0.45 }): PontoRastro[] {
  const brutos: (PontoRastro | null)[] = [];
  let atual: { x: number; y: number } = dica;
  let achou = false;
  for (const a of amostras) {
    const rostos = rostosGrandes(a.caixas).map((c) => ({ x: (c.x + c.w / 2) / W, y: (c.y + c.h / 2) / H, r: (RAIO_POR_ROSTO * Math.max(c.w, c.h)) / H }));
    const dist = (p: { x: number; y: number }) => Math.hypot(p.x - atual.x, p.y - atual.y);
    const perto = rostos.sort((p, q) => dist(p) - dist(q))[0];
    if (perto && (!achou || dist(perto) <= PULO_MAX)) {
      brutos.push({ t: a.t, ...perto });
      atual = perto;
      achou = true;
    } else brutos.push(null);
  }
  if (!achou) return [];
  // buracos: antes do primeiro rosto usa o primeiro; depois, segura o último visto
  const primeiro = brutos.find((p) => p) as PontoRastro;
  let ultimo = primeiro;
  const cheios = brutos.map((p, i) => (p ? (ultimo = p) : { ...ultimo, t: amostras[i].t }));
  const JANELA = 2;
  return cheios.map((p, i) => {
    const viz = cheios.slice(Math.max(0, i - JANELA), i + JANELA + 1);
    const m = (k: "x" | "y" | "r") => Math.round((viz.reduce((s, v) => s + v[k], 0) / viz.length) * 1000) / 1000;
    return { t: Math.round(p.t * 1000) / 1000, x: m("x"), y: m("y"), r: m("r") };
  });
}

/** Roda o detector no trecho enquadrado e devolve o caminho do rosto ([] se não achar rosto). */
export async function rastrearRosto(segmento: string, det: Detectores, dica?: { x?: number; y?: number }): Promise<PontoRastro[]> {
  const { stdout } = await rodar("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "csv=p=0", segmento]);
  const [w, h, taxa] = stdout.toString().trim().split(",");
  const W = Number(w), H = Number(h);
  const [n, d] = taxa.split("/").map(Number);
  const fps = n / (d || 1);
  const area = { x: 0, y: 0, w: W, h: H };
  const { razao } = encaixe(area);
  const cada = Math.max(1, Math.round(fps / AMOSTRAS_POR_S));
  const amostras: { t: number; caixas: Caixa[] }[] = [];
  let i = 0;
  for await (const q of quadrosEncaixados(segmento, area, cada)) {
    amostras.push({ t: (i * cada) / fps, caixas: await det.detectar(q, razao) });
    i++;
  }
  return caminhoDoRosto(amostras, W, H, { x: dica?.x ?? 0.5, y: dica?.y ?? 0.45 });
}
