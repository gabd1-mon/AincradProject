// Tratamento: a direção do vídeo antes do plano de cenas, como no cinema. 3 estruturas candidatas e a escolhida,
// o arco (gancho → desenvolvimento → virada → clímax → CTA), a frase do clímax (a música para antes dela), o eco
// (o fim repete a abertura), gags e as batidas (o que acontece na tela numa palavra exata, com o som dela).
// O Claude escreve uma vez por fala (guardado em tratamento.json); o código usa para a trilha, os efeitos e o plano.
import type { Palavra } from "../fala/transcrever.ts";

export const PARTES = ["gancho", "desenvolvimento", "virada", "climax", "cta"] as const;
export const SONS_BATIDA = ["choque", "raio_x", "ding", "revela", "impacto", "whoosh", "nenhum"];

export interface Tratamento {
  candidatas: string[];
  escolhida: string;
  logline: string;
  arco: { parte: string; de: number; de_s: number; clima: string; mostra: string }[];
  climax: number;
  climax_s: number;
  eco: string;
  gags: string[];
  batidas: { palavra: number; t: number; acao: string; som: string }[];
}

export const pedidoTratamento = () =>
  `Antes do plano, escreva o TRATAMENTO do vídeo (direção de cinema, não a lista de cenas).
1. Pense em 3 estruturas possíveis para esta fala e escolha a que tem arco (problema → virada → resolução).
2. Arco em ordem cobrindo o vídeo todo: gancho (1º segundo prende), desenvolvimento, virada, clímax, cta.
3. Clímax = a frase mais forte; a música para meio segundo antes dela.
4. Eco: o final repete algo da abertura (mesmo plano, pose ou objeto).
5. Gags: ações visuais com graça que a própria fala sugere (nada fora do contexto).
6. Batidas: até 12 momentos em que algo acontece na tela exatamente numa palavra, com o som certo.
n = número da palavra [n] da FALA. Responda só JSON:
{"candidatas":["","",""],"escolhida":"qual e por quê","logline":"1 frase","arco":[{"parte":"gancho","de":0,"clima":"suspense|informativo|epico|emocional","mostra":"o que a imagem faz"}],"climax":n,"eco":"","gags":[""],"batidas":[{"palavra":n,"acao":"","som":"${SONS_BATIDA.join("|")}"}]}`;

/** Lê o JSON do Claude, prende tudo em palavras que existem e põe os tempos (s) da fala. */
type Cru = Record<string, unknown>;
export function lerTratamento(cru: Cru, palavras: Palavra[]): Tratamento {
  const lista = (x: unknown) => (Array.isArray(x) ? (x as Cru[]) : []);
  const ult = palavras.length - 1;
  const n = (x: unknown) => Math.max(0, Math.min(ult, Math.round(Number(x) || 0)));
  const t = (i: number) => palavras[i]?.inicio ?? 0;
  const arco = lista(cru.arco)
    .map((a) => ({ parte: PARTES.includes(a.parte as (typeof PARTES)[number]) ? String(a.parte) : "desenvolvimento", de: n(a.de), clima: String(a.clima || "informativo"), mostra: String(a.mostra || "") }))
    .sort((a, b) => a.de - b.de);
  if (arco.length) arco[0].de = 0;
  const climax = n(cru.climax);
  return {
    candidatas: lista(cru.candidatas).map(String).slice(0, 3),
    escolhida: String(cru.escolhida || ""),
    logline: String(cru.logline || ""),
    arco: arco.map((a) => ({ ...a, de_s: t(a.de) })),
    climax,
    climax_s: t(climax),
    eco: String(cru.eco || ""),
    gags: lista(cru.gags).map(String).slice(0, 6),
    batidas: lista(cru.batidas)
      .map((b) => ({ palavra: n(b.palavra), acao: String(b.acao || ""), som: SONS_BATIDA.includes(String(b.som)) ? String(b.som) : "nenhum" }))
      .map((b) => ({ ...b, t: t(b.palavra) }))
      .slice(0, 12),
  };
}

/** Texto curto para o plano (o Claude segue) e para o briefing (a pessoa lê). */
export function tratamentoMd(x: Tratamento, palavras: Palavra[]): string {
  const p = (i: number) => palavras[i]?.palavra.trim() ?? "";
  return [
    `## Tratamento`,
    `**Estruturas pensadas:** ${x.candidatas.join(" · ")}`,
    `**Escolhida:** ${x.escolhida}`,
    `**Logline:** ${x.logline}`,
    `**Arco:** ${x.arco.map((a) => `${a.parte} (${a.de_s.toFixed(1)} s, "${p(a.de)}", ${a.clima}): ${a.mostra}`).join(" → ")}`,
    `**Clímax:** "${p(x.climax)}" em ${x.climax_s.toFixed(1)} s (a música para antes)`,
    `**Eco:** ${x.eco}`,
    x.gags.length ? `**Gags:** ${x.gags.join(" · ")}` : "",
    x.batidas.length ? `**Batidas:** ${x.batidas.map((b) => `[${b.palavra}] "${p(b.palavra)}" ${b.acao}${b.som !== "nenhum" ? ` (${b.som})` : ""}`).join(" · ")}` : "",
  ].filter(Boolean).join("\n");
}

// cada parte do arco no seu clima e volume: o clímax sobe, a virada entra crescendo, o CTA abaixa
const NIVEL: Record<string, { nivel_db: number; subida_s?: number }> = {
  gancho: { nivel_db: 0 }, desenvolvimento: { nivel_db: -2 }, virada: { nivel_db: 0, subida_s: 3 }, climax: { nivel_db: 3 }, cta: { nivel_db: -3 },
};

/** Trilha do plano a partir do arco: um trecho por parte, no clima dela. */
export function trilhaDoArco(x: Tratamento, climas: string[]) {
  return x.arco.map((a) => ({ de_s: a.de_s, clima: climas.includes(a.clima) ? a.clima : "informativo", ...NIVEL[a.parte] }));
}
