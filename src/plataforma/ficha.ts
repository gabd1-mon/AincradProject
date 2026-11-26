// Ficha de estilo de um molde criado de referência: o Claude olha as folhas de quadros da referência (medidas pelo
// `medir`) e escreve o tema do kit universal (graficos/moldes/livre): cores, fontes, animação do texto, legenda,
// vinheta e grão. Grava <molde>/tema.json e liga o molde ao modo "livre".
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { z } from "zod";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";

const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const EsquemaTema = z.object({
  descricao: z.string(),
  fundo: z.enum(["papel", "escuro", "cor"]),
  cor_fundo: cor, cor_texto: cor, cor_destaque: cor, cor_legenda: cor,
  fonte: z.enum(["Barlow", "Anton", "Bebas", "Georgia", "Arial", "Impact"]),
  fonte_destaque: z.enum(["Georgia", "Script", "Anton", "Bebas", "Barlow", "Impact"]),
  destaque_italico: z.boolean(),
  legenda: z.boolean(),
  vinheta: z.number().min(0).max(1),
  grao: z.number().min(0).max(1),
  animacao_texto: z.enum(["sobe", "desfoca", "escala", "digita"]),
  zoom_pessoa: z.number().min(1).max(1.3),
  // regras aprendidas da referência (vão para o molde.json, não para o kit)
  faz: z.array(z.string()).optional(),
  acerta: z.array(z.string()).optional(),
  evitar: z.array(z.string()).optional(),
});
export type Tema = z.infer<typeof EsquemaTema>;

const REGRAS = `Você descreve o ESTILO DE EDIÇÃO (motions) de um vídeo de referência para um kit de motion em código.
Responda só um JSON, sem explicação. Copie os motions e o acabamento, não as imagens.`;

// Biblioteca que aprende: antes de pedir a ficha ao Claude, procura entre os moldes já fichados (os da pessoa e os
// prontos) um com a medida quase igual (ritmo, luz, cor, vinheta). Achou: reaproveita o tema dele, sem gastar token.
type Estilo = { ritmo: { cortes_por_min: number; plano_mediana_s: number }; imagem: { brilho_medio: number; saturacao_media: number; vinheta_razao: number; matizes?: { parcela: number }[] } };
/** Assinatura da medida: números entre ~0 e 1, para comparar dois estilos. */
export const assinatura = (e: Estilo) => [
  Math.min(1, Math.log1p(e.ritmo.cortes_por_min) / Math.log1p(120)), Math.min(1, e.ritmo.plano_mediana_s / 6),
  e.imagem.brilho_medio / 255, e.imagem.saturacao_media, Math.min(1, e.imagem.vinheta_razao),
  ...(e.imagem.matizes ?? []).map((m) => m.parcela),
];
export const distancia = (a: number[], b: number[]) => Math.sqrt(a.reduce((t, v, i) => t + (v - (b[i] ?? 0)) ** 2, 0));
/** Até onde a medida conta como "o mesmo estilo" (medido nas referências da biblioteca: estilos diferentes ficaram acima de 0,15). */
export const PARECIDO = 0.12;

const lerEstilo = (d: string): Estilo | null => {
  const f = join(d, "medida", "estilo.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};
/** Moldes já fichados mais parecidos com a medida dada, do mais perto ao mais longe. */
export function fichasParecidas(e: Estilo, bibliotecas: string[], fora?: string) {
  const alvo = assinatura(e);
  return bibliotecas.filter(existsSync).flatMap((b) => readdirSync(b).map((n) => join(b, n)))
    .filter((d) => resolve(d) !== fora && existsSync(join(d, "tema.json")) && lerEstilo(d))
    .map((d) => ({ pasta: d, nome: basename(d), dist: distancia(alvo, assinatura(lerEstilo(d)!)) }))
    .sort((a, b) => a.dist - b.dist);
}

export async function fichaDoMolde(pasta: string, chamar: Chamador, bibliotecas = [dirname(resolve(pasta)), resolve("moldes-prontos")]): Promise<Tema> {
  const molde = JSON.parse(readFileSync(join(pasta, "molde.json"), "utf8"));
  const medida = join(pasta, "medida");
  if (!existsSync(join(medida, "estilo.json"))) throw new Error(`o molde ${molde.nome} ainda não tem a referência medida`);
  const e = JSON.parse(readFileSync(join(medida, "estilo.json"), "utf8"));
  const perto = fichasParecidas(e, bibliotecas, resolve(pasta))[0];
  if (perto && perto.dist <= PARECIDO) {
    const base = JSON.parse(readFileSync(join(perto.pasta, "molde.json"), "utf8"));
    const tema = EsquemaTema.parse(JSON.parse(readFileSync(join(perto.pasta, "tema.json"), "utf8")));
    writeFileSync(join(pasta, "tema.json"), JSON.stringify(tema, null, 2));
    writeFileSync(join(pasta, "molde.json"), JSON.stringify({ ...molde, regras: molde.regras || base.regras || "", modo: "livre", base: perto.nome }, null, 2));
    return tema;
  }
  const folhas = existsSync(join(medida, "folhas")) ? readdirSync(join(medida, "folhas")).filter((f) => f.endsWith(".jpg")).map((f) => resolve(medida, "folhas", f)) : [];
  const tarefa = `Olhe as folhas de quadros da referência (Read) e escreva a ficha do estilo.
Folhas: ${folhas.join(", ") || "(nenhuma)"}
Medida: ${e.ficha.largura}x${e.ficha.altura}, ${e.ritmo.cortes_por_min} cortes/min, plano típico ${e.ritmo.plano_mediana_s} s, paleta ${JSON.stringify(e.imagem.paleta?.slice(0, 5))}, brilho ${e.imagem.brilho_medio}, vinheta ${e.imagem.vinheta_razao}.
Regras da pessoa para este molde: ${molde.regras || "(nenhuma)"}

JSON:
{"descricao": "1 frase: como são os motions (texto, transições, acabamento)",
 "fundo": "papel|escuro|cor" (fundo das telas de texto), "cor_fundo": "#rrggbb", "cor_texto": "#rrggbb", "cor_destaque": "#rrggbb" (palavra de destaque), "cor_legenda": "#rrggbb",
 "fonte": "Barlow|Anton|Bebas|Georgia|Arial|Impact" (a mais parecida com a do texto principal),
 "fonte_destaque": "Georgia|Script|Anton|Bebas|Barlow|Impact" (a mais parecida com a das palavras de destaque; Script = cursiva),
 "destaque_italico": true|false, "legenda": true|false (tem legenda pequena da fala?),
 "vinheta": 0..1, "grao": 0..1, "animacao_texto": "sobe|desfoca|escala|digita" (como as palavras entram), "zoom_pessoa": 1..1.3 (o quanto a câmera aproxima na pessoa),
 "faz": ["3 a 5 frases curtas: o que o estilo faz (motions, texto, cor, ritmo, transições)"],
 "acerta": ["2 a 4 frases: o que ele faz bem e prende quem assiste"],
 "evitar": ["2 a 4 frases: erros que estragariam este estilo"]}`;
  const r = await chamar({ ponto: "ficha", regras: REGRAS, tarefa, ler: folhas.length ? [resolve(medida, "folhas")] : undefined });
  const { faz, acerta, evitar, ...tema } = EsquemaTema.parse(extrairJson(r.texto));
  const aprendido = { faz: faz ?? [], acerta: acerta ?? [], evitar: evitar ?? [] };
  const regras = molde.regras || [...aprendido.faz, ...aprendido.acerta, ...aprendido.evitar.map((x) => `evitar: ${x}`)].map((x) => `- ${x}`).join("\n");
  writeFileSync(join(pasta, "tema.json"), JSON.stringify(tema, null, 2));
  writeFileSync(join(pasta, "molde.json"), JSON.stringify({ ...molde, regras, aprendido, modo: "livre" }, null, 2));
  return tema;
}
