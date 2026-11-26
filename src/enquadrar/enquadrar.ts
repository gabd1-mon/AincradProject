// Enquadrar um clipe: área útil → cortes → assunto em cada amostra → câmera por plano → exportar → conferir.
// Grava <saida>/enquadramento.json (o que a montagem da Etapa 5 vai usar) e <saida>/<nome>_16x9.mp4.
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { quadrosRgb } from "../ferramentas.ts";
import { detectarEventos, diferenca } from "../medir/cortes.ts";
import { lerFicha, type Ficha } from "../medir/ficha.ts";
import { classificarBorda, type TipoQuadro } from "../medir/imagem.ts";
import type { Modo } from "../modos.ts";
import { areaDoTrecho, medirAreaUtil, trocasDeArea, type Retangulo } from "./area.ts";
import { planejarClipe, rostosGrandes, type Amostra, type PlanoCamera } from "./camera.ts";
import { Detectores } from "./detectar.ts";
import { encaixe, quadrosEncaixados } from "./quadros.ts";
import { exportar } from "./render.ts";

export interface Enquadramento {
  versao: 1;
  modo: string;
  video: string;
  fonte: { largura: number; altura: number; fps: number; duracao_s: number };
  area_util: Retangulo;
  saida: { largura: number; altura: number; fps: number };
  /** pontos e recortes em pixels do vídeo original (área útil já somada) */
  planos: (PlanoCamera & { ampliacao: number })[];
  avisos: string[];
  conferencia?: Conferencia;
}

export interface Conferencia {
  amostras: number;
  com_borda_preta: number;
  /** segundos das amostras com faixa preta criada pelo enquadramento */
  bordas_em: number[];
  /** segundos com cara de faixa que já estava no original (print flutuando, desenho): não é falha do enquadramento */
  bordas_herdadas_em: number[];
  rostos_conferidos: number;
  rostos_no_centro: number;
  rostos_fora_por_limite: number;
  rostos_fora_sem_motivo: { t: number; centro_x: number }[];
  passou: boolean;
}

/**
 * Cortes do clipe (em segundos), com o detector da Etapa 1, olhando só a área útil: com faixa preta grande
 * (vídeo em pé dentro do 16:9), a faixa parada esconderia o corte.
 */
export async function cortesDoClipe(video: string, ficha: Ficha, area: Retangulo): Promise<number[]> {
  const fps = Math.min(60, Math.round(ficha.fps) || 30);
  const g: number[] = [0], f: number[] = [0];
  let ant: Uint8Array | null = null;
  const filtroAntes = `crop=${area.w}:${area.h}:${area.x}:${area.y},scale=64:36:flags=area`;
  for await (const q of quadrosRgb(video, { largura: 64, altura: 36, fps, filtroAntes })) {
    if (ant) {
      const d = diferenca(ant, q, 64, 36);
      g.push(d.g);
      f.push(d.f);
    }
    ant = q;
  }
  return detectarEventos(g, f, fps).cortes.map((i) => i / fps);
}

export async function enquadrarClipe(
  video: string,
  modo: Modo,
  pasta: string,
  op: { aviso?: (m: string) => void; semExportar?: boolean; detectores?: Detectores } = {},
): Promise<Enquadramento> {
  const avisar = op.aviso ?? (() => {});
  mkdirSync(pasta, { recursive: true });
  const regras = modo.enquadramento;
  const ficha = await lerFicha(video);
  const fps = ficha.fps || 30;
  const avisos: string[] = [];

  avisar("procurando faixa preta no original");
  const medida = await medirAreaUtil(video, ficha);
  const area = medida.area;
  if (area.w < ficha.largura || area.h < ficha.altura) {
    avisos.push(`O original tem faixa preta: usando só ${area.w}x${area.h} a partir de (${area.x}, ${area.y}).`);
  }

  avisar("achando os cortes do clipe");
  const cortesSecos = await cortesDoClipe(video, ficha, area);
  // mudança no desenho das faixas pretas (print que entra por fusão, trecho em pé no meio) também separa plano
  const extras = trocasDeArea(medida, ficha.largura).filter((t) => cortesSecos.every((c) => Math.abs(c - t) > 0.6));
  const cortes = [...cortesSecos, ...extras].sort((a, b) => a - b);

  avisar("procurando rosto, bola e jogadores");
  const det = op.detectores ?? (await Detectores.criar());
  const cada = Math.max(1, Math.round(fps / regras.camera.amostras_por_s));
  const { razao } = encaixe(area);
  const amostras: Amostra[] = [];
  let i = 0;
  for await (const q of quadrosEncaixados(video, area, cada)) {
    amostras.push({ t: (i * cada) / fps, caixas: await det.detectar(q, razao) });
    i++;
  }

  const proporcao = modo.formato.largura / modo.formato.altura;
  // planos que voltam para o enquadramento seguro (sem zoom extra) depois de uma conferência com borda
  const seguros = new Set<number>();
  // área de cada plano, em pixels da área útil do clipe
  const trecho = (de: number, ate: number) => {
    const a = areaDoTrecho(medida, de, ate, ficha);
    return { limite: { x: a.x - area.x, y: a.y - area.y, w: a.w, h: a.h }, seguro: seguros.has(de) };
  };
  const planejar = () => planejarClipe(amostras, cortes, ficha.duracao_s, area.w, area.h, proporcao, regras, trecho);
  const paraOVideo = (planosArea: PlanoCamera[]) =>
    planosArea.map((p) => ({
      ...p,
      // no fundo desfocado o vídeo vai na altura da tela; no recorte, na largura
      ampliacao: Math.round((p.layout === "desfoque" ? modo.formato.altura / p.h : modo.formato.largura / p.w) * 100) / 100,
      pontos: p.pontos.map((q) => ({ ...q, x: q.x + area.x, y: q.y + area.y })),
    }));

  let planosArea = planejar();
  const enq: Enquadramento = {
    versao: 1,
    modo: modo.nome,
    video: basename(video),
    fonte: { largura: ficha.largura, altura: ficha.altura, fps, duracao_s: ficha.duracao_s },
    area_util: area,
    saida: modo.formato,
    planos: paraOVideo(planosArea),
    avisos,
  };
  const json = join(pasta, "enquadramento.json");
  writeFileSync(json, JSON.stringify(enq, null, 2));
  if (op.semExportar) return enq;

  const arquivo = join(pasta, `${basename(video, extname(video))}_${modo.nome}.mp4`);
  // exporta, confere e, se algum plano mostrou borda, refaz só ele no enquadramento seguro (até 2 voltas)
  for (let volta = 0; volta < 3; volta++) {
    avisar(volta ? `exportando de novo (volta ${volta + 1})` : "exportando o clipe enquadrado");
    const saida = { ...modo.formato, desfoque: regras.vertical.desfoque, opacidade_fundo: regras.vertical.opacidade_fundo };
    await exportar(video, area, planosArea, fps, saida, arquivo, ficha.tem_audio);
    avisar("conferindo o resultado");
    enq.conferencia = await conferir(arquivo, enq, det, regras.permitir_borda, video);
    if (regras.permitir_borda || !enq.conferencia.bordas_em.length || volta === 2) break;
    const comBorda = enq.planos.filter((p) => !seguros.has(p.de_s) && enq.conferencia!.bordas_em.some((t) => t >= p.de_s - 1e-6 && t < p.ate_s - 1e-6));
    if (!comBorda.length) break;
    for (const p of comBorda) {
      seguros.add(p.de_s);
      avisos.push(`Plano ${p.de_s.toFixed(1)}–${p.ate_s.toFixed(1)} s: o zoom fez aparecer borda; voltou para o enquadramento seguro.`);
    }
    planosArea = planejar();
    enq.planos = paraOVideo(planosArea);
  }
  for (const p of enq.planos) {
    if (p.ampliacao > regras.ampliacao_aviso) avisos.push(`Plano ${p.de_s.toFixed(1)}–${p.ate_s.toFixed(1)} s ampliado ${p.ampliacao}x: a imagem pode ficar mole.`);
  }
  writeFileSync(json, JSON.stringify(enq, null, 2));
  return enq;
}

const COM_FAIXA: TipoQuadro[] = ["pilar", "tarja", "janela", "borda_parcial"];
const PARECE_FAIXA: TipoQuadro[] = [...COM_FAIXA, "flutuante"];

/** Copia o canto de cima à esquerda (w x h) de um quadro RGB de 640 de largura. */
function recortar(q: Uint8Array, w: number, h: number): Uint8Array {
  if (w === 640) return q.subarray(0, 640 * h * 3);
  const r = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) r.set(q.subarray(y * 640 * 3, y * 640 * 3 + w * 3), y * w * 3);
  return r;
}

/**
 * Confere o arquivo exportado: nenhuma faixa preta (se o modo não permite) e rosto no centro.
 * Rosto no centro = o meio do rosto a até 10% da largura do meio da tela. Só nos planos de rosto (plano de
 * grupo não tem um rosto só para centralizar). Quando o recorte já está encostado
 * na beirada da área útil e mesmo assim o rosto não chega no meio, conta como "fora por limite" (não dava).
 * Borda que já estava no original naquele instante (print flutuando sobre fundo escuro) vai em
 * `bordas_herdadas_em` e não reprova: não foi o enquadramento que criou.
 */
export async function conferir(arquivo: string, enq: Enquadramento, det: Detectores, permitirBorda: boolean, original?: string): Promise<Conferencia> {
  const { largura: W, altura: H } = enq.saida;
  const ficha = await lerFicha(arquivo);
  const cada = Math.max(1, Math.round(ficha.fps / 2));
  let amostras = 0, comBorda = 0, conferidos = 0, noCentro = 0, porLimite = 0;
  const semMotivo: Conferencia["rostos_fora_sem_motivo"] = [];
  const bordasEm: number[] = [];
  const herdadas: number[] = [];
  const area = { x: 0, y: 0, w: W, h: H };
  const { razao } = encaixe(area);
  // o original, na área útil, nos mesmos instantes: para saber se a "borda" já vinha dele
  const fonte = original ? quadrosEncaixados(original, enq.area_util, Math.max(1, Math.round(enq.fonte.fps / 2)))[Symbol.asyncIterator]() : null;
  const encOriginal = encaixe(enq.area_util);
  let i = 0;
  for await (const q of quadrosEncaixados(arquivo, area, cada)) {
    const t = (i * cada) / ficha.fps;
    i++;
    amostras++;
    const qOriginal = fonte ? (await fonte.next()).value : undefined;
    // borda: mede só a parte do quadro encaixado que tem imagem (sem o cinza do encaixe)
    if (COM_FAIXA.includes(classificarBorda(recortar(q, Math.round(W * razao), Math.round(H * razao)), Math.round(W * razao), Math.round(H * razao)))) {
      const jaEra = qOriginal && PARECE_FAIXA.includes(classificarBorda(recortar(qOriginal, encOriginal.w, encOriginal.h), encOriginal.w, encOriginal.h));
      if (jaEra) herdadas.push(Math.round(t * 100) / 100);
      else {
        comBorda++;
        bordasEm.push(Math.round(t * 100) / 100);
      }
    }
    const plano = enq.planos.find((p) => t >= p.de_s - 1e-6 && t < p.ate_s - 1e-6) ?? enq.planos[enq.planos.length - 1];
    if (plano.assunto !== "rosto" || plano.layout === "desfoque") continue;
    // o rosto que conta é o mais perto do meio entre os rostos grandes (rosto pequeno no fundo não conta)
    const dist = (c: { x: number; w: number }) => Math.abs(c.x + c.w / 2 - W / 2);
    const rosto = rostosGrandes(await det.detectar(q, razao)).sort((a, b) => dist(a) - dist(b))[0];
    if (!rosto) continue;
    conferidos++;
    const cx = (rosto.x + rosto.w / 2) / W;
    if (Math.abs(cx - 0.5) <= 0.1) { noCentro++; continue; }
    // o recorte estava encostado na beirada, do lado para onde o rosto precisava ir?
    const p = plano.pontos.reduce((m, q2) => (Math.abs(q2.t - t) < Math.abs(m.t - t) ? q2 : m), plano.pontos[0]);
    const a = enq.area_util;
    const naBorda = cx < 0.5 ? p.x <= a.x + 2 : p.x + plano.w >= a.x + a.w - 2;
    if (naBorda) porLimite++;
    else semMotivo.push({ t: Math.round(t * 100) / 100, centro_x: Math.round(cx * 100) / 100 });
  }
  const passouRosto = conferidos === 0 || (noCentro + porLimite) / conferidos >= 0.95;
  return {
    amostras,
    com_borda_preta: Math.round((comBorda / (amostras || 1)) * 1000) / 1000,
    bordas_em: bordasEm,
    bordas_herdadas_em: herdadas,
    rostos_conferidos: conferidos,
    rostos_no_centro: noCentro,
    rostos_fora_por_limite: porLimite,
    rostos_fora_sem_motivo: semMotivo,
    passou: (permitirBorda || comBorda === 0) && passouRosto,
  };
}

