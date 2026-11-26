// Formato do plano de cenas (cenas.json): o que aparece em cada trecho da narração. O Claude escreve (ou
// melhora o rascunho automático), o validador confere, o briefing mostra para a pessoa e só depois a
// montagem (Etapa 5) renderiza.
import { z } from "zod";

const TrechoDeClipe = z.object({ clipe: z.string(), inicio_s: z.number().min(0) });

export const EsquemaVisual = z.discriminatedUnion("tipo", [
  /** um trecho de um clipe do catálogo, enquadrado pela Etapa 2 */
  z.object({ tipo: z.literal("clipe"), ...TrechoDeClipe.shape }),
  /** uma peça gráfica do modo (Etapa 4), com os dados dela; pode ter um clipe atrás */
  z.object({
    tipo: z.literal("grafico"),
    modelo: z.string(),
    dados: z.record(z.string(), z.unknown()).default({}),
    fundo: TrechoDeClipe.optional(),
  }),
]);

export const EsquemaCena = z.object({
  id: z.string(),
  de_s: z.number().min(0),
  ate_s: z.number().positive(),
  /** o que a narração diz neste trecho */
  fala: z.string(),
  visual: EsquemaVisual,
  /** texto curto por cima da imagem (fora da legenda), se tiver */
  texto_na_tela: z.string().optional(),
  /** círculo de destaque no jogador ("olha isso aqui"): posição em fração do quadro (o enquadramento já põe o
   *  assunto no centro, então o padrão é o centro), raio e uma legenda curta opcional */
  destaque: z.object({ x: z.number().min(0).max(1).optional(), y: z.number().min(0).max(1).optional(), r: z.number().min(0.03).max(0.4).optional(), legenda: z.string().optional() }).optional(),
  /** cor por clima: frio (suspense), quente (lembrança), pb (queda, passado), duotone (vermelho do canal) */
  cor: z.enum(["frio", "quente", "pb", "duotone"]).optional(),
  /** como entra esta cena */
  transicao: z.enum(["corte", "flash", "fade", "zoom", "glitch", "luz", "zoomblur"]).default("corte"),
  sons: z.array(z.string()).default([]),
  /** por que esta imagem aqui (vai no briefing) */
  motivo: z.string(),
});

export const EsquemaPlano = z.object({
  versao: z.literal(1),
  modo: z.string(),
  narracao: z.object({ arquivo: z.string(), duracao_s: z.number().positive() }),
  cenas: z.array(EsquemaCena).min(1),
  /** trilha de fundo: de onde em diante vale cada clima (graficos/public/trilhas/<clima>.wav); vazio = sem trilha */
  trilha: z
    .array(
      z.object({
        de_s: z.number().min(0),
        clima: z.enum(["informativo", "emocional", "epico", "suspense"]),
        /** volume do trecho em relação à base (dB): + no clímax, − para a voz ficar sozinha (pausa dramática) */
        nivel_db: z.number().min(-30).max(8).optional(),
        /** entra subindo devagar por tantos segundos (crescendo) */
        subida_s: z.number().positive().max(20).optional(),
      }),
    )
    .optional(),
  notas: z.array(z.string()).default([]),
});

export type Visual = z.infer<typeof EsquemaVisual>;
export type Cena = z.infer<typeof EsquemaCena>;
export type Plano = z.infer<typeof EsquemaPlano>;
