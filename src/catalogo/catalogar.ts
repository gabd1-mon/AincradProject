// Catálogo dos clipes autorizados de um projeto: o que cada clipe tem, plano por plano, medido pelas
// ferramentas (duração, formato, cortes, rosto/pessoa/bola) e uma folha de quadros para o Claude olhar e
// escrever a descrição e as etiquetas (quem aparece, o que acontece). As etiquetas guiam o planejamento.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { z } from "zod";
import { cortesDoClipe } from "../enquadrar/enquadrar.ts";
import { medirAreaUtil } from "../enquadrar/area.ts";
import { Detectores } from "../enquadrar/detectar.ts";
import { encaixe, quadrosEncaixados } from "../enquadrar/quadros.ts";
import { lerFicha } from "../medir/ficha.ts";
import { folhaDeQuadros } from "../medir/folhas.ts";

const EXTENSOES = [".mp4", ".mov", ".m4v", ".mkv", ".webm"];

export const EsquemaPlanoDoClipe = z.object({
  de_s: z.number(),
  ate_s: z.number(),
  /** o que mais aparece no plano, medido: rosto (close), pessoa, bola ou nada achado */
  destaque: z.enum(["rosto", "pessoa", "bola", "nada"]),
  rostos: z.number(),
  pessoas: z.number(),
  bola: z.boolean(),
  /** o que aparece neste plano, escrito pelo Claude olhando a folha (opcional) */
  descricao: z.string().optional(),
});

export const EsquemaClipe = z.object({
  arquivo: z.string(),
  bytes: z.number(),
  duracao_s: z.number(),
  largura: z.number(),
  altura: z.number(),
  em_pe: z.boolean(),
  tem_audio: z.boolean(),
  planos: z.array(EsquemaPlanoDoClipe),
  folha: z.string(),
  /** escrito pelo Claude depois de olhar a folha */
  descricao: z.string(),
  etiquetas: z.array(z.string()),
  /** logos de emissora/canal gravados no clipe (fora da camisa), em fração do quadro: a montagem borra */
  logos: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })).optional(),
});

export const EsquemaCatalogo = z.object({ versao: z.literal(1), pasta: z.string(), clipes: z.array(EsquemaClipe) });

export type Clipe = z.infer<typeof EsquemaClipe>;
export type Catalogo = z.infer<typeof EsquemaCatalogo>;

/** Mede um clipe: planos e o que aparece em cada um (1 amostra por segundo). */
export async function medirClipe(video: string, pastaFolhas: string, det: Detectores): Promise<Omit<Clipe, "descricao" | "etiquetas" | "arquivo">> {
  const ficha = await lerFicha(video);
  const { area } = await medirAreaUtil(video, ficha);
  const cortes = await cortesDoClipe(video, ficha, area);
  const { razao } = encaixe(area);
  const cada = Math.max(1, Math.round(ficha.fps || 30));
  const amostras: { t: number; rostos: number; pessoas: number; bola: boolean }[] = [];
  let i = 0;
  for await (const q of quadrosEncaixados(video, area, cada)) {
    const cx = await det.detectar(q, razao);
    amostras.push({
      t: (i++ * cada) / (ficha.fps || 30),
      rostos: cx.filter((c) => c.classe === "rosto" && c.w > 0.06 * area.w).length,
      pessoas: cx.filter((c) => c.classe === "pessoa").length,
      bola: cx.some((c) => c.classe === "bola"),
    });
  }
  const bordas = [0, ...cortes, ficha.duracao_s];
  const planos = bordas.slice(1).map((ate, k) => {
    const de = bordas[k];
    const dentro = amostras.filter((a) => a.t >= de && a.t < ate);
    const media = (f: (a: (typeof amostras)[number]) => number) => (dentro.length ? dentro.reduce((s, a) => s + f(a), 0) / dentro.length : 0);
    const rostos = media((a) => a.rostos), pessoas = media((a) => a.pessoas);
    const bola = dentro.filter((a) => a.bola).length >= Math.max(1, dentro.length / 3);
    const destaque: z.infer<typeof EsquemaPlanoDoClipe>["destaque"] = rostos >= 0.5 ? "rosto" : bola ? "bola" : pessoas >= 0.5 ? "pessoa" : "nada";
    return { de_s: Math.round(de * 1000) / 1000, ate_s: Math.round(ate * 1000) / 1000, destaque, rostos: Math.round(rostos * 10) / 10, pessoas: Math.round(pessoas * 10) / 10, bola };
  });
  mkdirSync(pastaFolhas, { recursive: true });
  const nome = basename(video, extname(video));
  const tmp = join(pastaFolhas, nome);
  await folhaDeQuadros(video, tmp, Math.max(1, Math.round(ficha.duracao_s / 64)));
  return {
    bytes: statSync(video).size,
    duracao_s: ficha.duracao_s,
    largura: ficha.largura,
    altura: ficha.altura,
    em_pe: area.w / area.h < 1,
    tem_audio: ficha.tem_audio,
    planos,
    folha: join(tmp, "folha_01.jpg"),
  };
}

/**
 * Cataloga todos os clipes da pasta. Clipe que já está no catálogo (mesmo tamanho de arquivo) não é medido de
 * novo, e a descrição/etiquetas que o Claude escreveu são mantidas.
 */
export async function catalogar(pasta: string, arquivoCatalogo: string, aviso?: (m: string) => void): Promise<Catalogo> {
  const antigo: Catalogo | null = existsSync(arquivoCatalogo) ? EsquemaCatalogo.parse(JSON.parse(readFileSync(arquivoCatalogo, "utf8"))) : null;
  const det = await Detectores.criar();
  const clipes: Clipe[] = [];
  const pastaFolhas = join(arquivoCatalogo, "..", "folhas-clipes");
  for (const a of readdirSync(pasta).filter((f) => EXTENSOES.includes(extname(f).toLowerCase())).sort()) {
    const caminho = join(pasta, a);
    const velho = antigo?.clipes.find((c) => c.arquivo === a && c.bytes === statSync(caminho).size);
    if (velho) {
      clipes.push(velho);
      continue;
    }
    aviso?.(`olhando ${a}`);
    const m = await medirClipe(caminho, pastaFolhas, det);
    clipes.push({ arquivo: a, ...m, folha: relative(join(arquivoCatalogo, ".."), m.folha), descricao: "", etiquetas: [] });
  }
  const cat: Catalogo = { versao: 1, pasta, clipes };
  writeFileSync(arquivoCatalogo, JSON.stringify(EsquemaCatalogo.parse(cat), null, 2));
  return cat;
}
