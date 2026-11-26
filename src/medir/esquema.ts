// Formato do estilo.json. Tudo que sai do medidor passa por aqui antes de ser gravado.
import { z } from "zod";

const parcela = z.number().min(0).max(1);

export const EsquemaEstilo = z.object({
  versao: z.literal(1),
  ferramenta: z.enum(["sharingan-medir", "travinhaeditai-medir"]),
  medido_em: z.string(),
  arquivo: z.object({ nome: z.string(), bytes: z.number().int().nonnegative(), sha256: z.string().length(64) }),
  ficha: z.object({
    duracao_s: z.number().positive(),
    largura: z.number().int().positive(),
    altura: z.number().int().positive(),
    fps: z.number().positive(),
    fps_variavel: z.boolean(),
    codec_video: z.string(),
    tem_audio: z.boolean(),
    codec_audio: z.string().nullable(),
  }),
  ritmo: z.object({
    fps_analise: z.number().positive(),
    cortes: z.number().int().nonnegative(),
    cortes_por_min: z.number().nonnegative(),
    plano_medio_s: z.number().nonnegative(),
    plano_mediana_s: z.number().nonnegative(),
    plano_p10_s: z.number().nonnegative(),
    plano_p90_s: z.number().nonnegative(),
    faixas: z.object({ ate_1s: parcela, de_1_a_2s: parcela, de_2_a_4s: parcela, de_4_a_8s: parcela, acima_8s: parcela }),
    mudancas: z.number().int().nonnegative(),
    mudancas_por_min: z.number().nonnegative(),
    trocas_por_min: z.number().nonnegative(),
    maior_trecho_sem_troca_s: z.number().nonnegative(),
    tempos_cortes_s: z.array(z.number().nonnegative()),
    tempos_mudancas_s: z.array(z.number().nonnegative()),
  }),
  imagem: z.object({
    amostras: z.number().int().positive(),
    amostras_por_s: z.number().positive(),
    bordas: z.object({
      cheio: parcela, pilar: parcela, tarja: parcela, janela: parcela,
      borda_parcial: parcela, flutuante: parcela, fundo_escuro: parcela, preto: parcela,
    }),
    com_borda_preta: parcela,
    trechos_com_borda: z.array(z.object({ de_s: z.number(), ate_s: z.number(), tipo: z.string() })),
    vinheta_razao: z.number().nullable(),
    saturacao_media: parcela,
    brilho_medio: z.number().min(0).max(255),
    paleta: z.array(z.object({ hex: z.string().regex(/^#[0-9a-f]{6}$/), parcela })),
    matizes: z.array(z.object({ de_grau: z.number(), parcela })),
    vermelho: parcela,
  }),
  audio: z.object({ lufs_integrado: z.number(), pico_real_dbtp: z.number(), lra: z.number() }).nullable(),
  limites: z.array(z.string()),
});

export type Estilo = z.infer<typeof EsquemaEstilo>;
