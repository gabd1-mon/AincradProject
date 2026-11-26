// Modos de edição: cada estilo de vídeo (fut, institucional, música...) é um arquivo em modos/<nome>.json.
// O código lê as regras do modo; nada de estilo fica escrito no código. Novo estilo = novo arquivo.
// Partes que ainda não existem (gráficos, som...) entram como campos novos opcionais, sem quebrar os modos antigos.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const PASTA_MODOS = join(import.meta.dirname, "..", "modos");

const Formato = z.object({
  largura: z.number().int().positive(),
  altura: z.number().int().positive(),
  fps: z.number().positive(),
});

const Assunto = z.enum(["rosto", "bola", "pessoa", "centro"]);

export const EsquemaEnquadramento = z.object({
  /** o que procurar para pôr no centro, na ordem de preferência */
  prioridade: z.array(Assunto).min(1),
  /** zoom mínimo sobre a área útil (1 = só o necessário para cobrir a tela) */
  zoom_minimo: z.number().min(1),
  /** até quanto pode aproximar a mais para conseguir centralizar o assunto */
  zoom_maximo: z.number().min(1),
  /** false = nunca sobra faixa preta na saída */
  permitir_borda: z.boolean(),
  /** acima disso, avisa que a imagem foi ampliada demais e pode ficar mole */
  ampliacao_aviso: z.number().positive(),
  /**
   * Original mais estreito que o limite (vídeo em pé): "preencher" corta e amplia até encher a tela;
   * "desfoque" põe o vídeo inteiro no meio e, atrás dele, o mesmo vídeo ampliado, desfocado e mais escuro.
   */
  vertical: z
    .object({
      estilo: z.enum(["preencher", "desfoque"]),
      /** largura/altura da área útil abaixo da qual o plano é tratado como em pé (1 = quadrado) */
      usar_se_proporcao_menor_que: z.number().positive(),
      /** 0 a 1; 1 = desfoque com raio de 5% da altura da saída */
      desfoque: z.number().min(0).max(1),
      /** 0 a 1; opacidade do fundo sobre o preto */
      opacidade_fundo: z.number().min(0).max(1),
    })
    .default({ estilo: "preencher", usar_se_proporcao_menor_que: 1, desfoque: 0.44, opacidade_fundo: 0.6 }),
  camera: z.object({
    /** amostras por segundo para procurar o assunto */
    amostras_por_s: z.number().positive(),
    /** se o assunto andar menos que isso (fração da tela) no plano inteiro, a câmera fica parada */
    parada_se_mover_menos_que: z.number().min(0).max(1),
    /** janela de suavização, em segundos */
    suavizar_s: z.number().positive(),
    /** velocidade máxima da câmera, em larguras de tela por segundo */
    velocidade_max: z.number().positive(),
  }),
});

const Faixa = z.tuple([z.number(), z.number()]);

export const EsquemaAvaliacao = z.object({
  lufs: z.number().default(-14),
  lufs_tolerancia: z.number().default(1),
  pico_max_dbtp: z.number().default(-1),
  /** acima disso a imagem foi ampliada demais */
  ampliacao_max: z.number().default(2.5),
  graficos_por_min: Faixa.default([4, 14]),
  efeitos_por_min: Faixa.default([8, 30]),
  /** entradas que não são corte seco (flash, zoom, fade, glitch) */
  transicoes_por_min: Faixa.default([6, 30]),
  /** imagem de clipe contínua mais longa permitida (s); passou disso, picotar. null = sem limite */
  max_plano_clipe_s: z.number().positive().nullable().default(null),
  /** peso de cada parte na nota geral */
  pesos: z.record(z.string(), z.number()).default({ tecnica: 2, ritmo: 2, visual: 1, narracao: 1.5, coerencia: 2, enquadramento: 1, dinamica: 1.5 }),
});

export const EsquemaModo = z.object({
  nome: z.string().regex(/^[a-z0-9-]+$/),
  descricao: z.string(),
  formato: Formato,
  /** perfil de estilo medido (Etapa 1) que serve de régua para este modo */
  perfil_estilo: z.string().nullable(),
  enquadramento: EsquemaEnquadramento,
  /** peças gráficas que o plano de cenas pode pedir neste modo (a Etapa 4 desenha cada uma) */
  graficos: z.object({ modelos: z.array(z.string()) }).default({ modelos: [] }),
  // Próximas etapas: som, legenda. Opcionais para os modos antigos continuarem válidos.
  som: z.unknown().optional(),
  /** perfil montado com os vídeos aprovados deste modo (o estilo do nosso canal, que evolui) */
  perfil_canal: z.string().nullable().default(null),
  /** metas do avaliador (Etapa 6) */
  avaliacao: EsquemaAvaliacao.default(EsquemaAvaliacao.parse({})),
  /** composição do Remotion que monta o vídeo (graficos/Raiz.tsx) */
  composicao: z.string().default("documentario"),
  /** pasta em graficos/public com as trilhas por clima (<pasta>/<clima>.wav) */
  trilhas: z.string().default("trilhas"),
  /** modos de molde (AINCRAD): o que cada peça mostra e os dados dela, para o Claude planejar sem outro estilo */
  pecas: z.record(z.string(), z.object({ descricao: z.string(), dados: z.record(z.string(), z.string()), obrigatorios: z.array(z.string()).default([]) })).optional(),
});

export type Modo = z.infer<typeof EsquemaModo>;
export type RegrasEnquadramento = z.infer<typeof EsquemaEnquadramento>;

export function listarModos(): string[] {
  if (!existsSync(PASTA_MODOS)) return [];
  return readdirSync(PASTA_MODOS).filter((a) => a.endsWith(".json")).map((a) => a.slice(0, -5)).sort();
}

export function carregarModo(nome: string): Modo {
  const arq = join(PASTA_MODOS, `${nome}.json`);
  if (!existsSync(arq)) throw new Error(`modo "${nome}" não existe. Modos: ${listarModos().join(", ") || "nenhum"}`);
  const modo = EsquemaModo.parse(JSON.parse(readFileSync(arq, "utf8")));
  if (modo.nome !== nome) throw new Error(`modos/${nome}.json diz que se chama "${modo.nome}"`);
  return modo;
}
