// Bloco fixo de regras: igual em todas as chamadas (system prompt), para o cache valer. Vem da skill de
// montagem (passos 4 a 6 e lições), do DESIGN.md e do formato da lista compacta. Cada ponto de decisão só
// acrescenta a tarefa.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Modo } from "../modos.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const ler = (a: string) => readFileSync(join(RAIZ, a), "utf8");

const FORMATO = `FORMATO DE RESPOSTA: só o que a tarefa pede, sem explicação. Você é o editor; o código faz o resto.
LISTA COMPACTA DE CENAS (uma linha por cena; a 1ª palavra da cena é o número entre colchetes na fala):
  <palavra> | c <clipe> <inicio_s> | extras | motivo curto
  <palavra> | g <modelo> {json dos dados} [f <clipe> <inicio_s>] | extras | motivo curto
  T <palavra> <clima> [nivel_db] [subida_s]
extras (opcionais, separados por espaço): texto=PALAVRA~complemento (o ~ vira |)  tr=flash|fade|zoom|glitch|luz|zoomblur  sons=a,b  cor=frio|quente|pb|duotone
Nenhuma cena de clipe passa de 3 s (a cena vai da palavra dela até a palavra da próxima). Sem imagem certa: use g com motivo "FALTA: ...".`;

export function blocoFixo(): string {
  const skill = ler(".claude/skills/montagem-documentario/SKILL.md").replace(/^---[\s\S]*?---\n/, "");
  const passos = skill.slice(skill.indexOf("4. **Revisar como editor**"), skill.indexOf("7. **Montar**"));
  const resto = skill.slice(skill.indexOf("## Lições do vídeo do Yamal"));
  return [
    "Você edita documentários de futebol 16:9 no estilo documentário de futebol. Responda em português, direto.",
    "REGRAS DE EDIÇÃO\n" + passos,
    resto,
    "IDENTIDADE VISUAL (DESIGN.md)\n" + ler("graficos/DESIGN.md"),
    FORMATO,
  ].join("\n\n");
}

/**
 * Regras para um molde do AINCRAD com kit próprio (modos/<molde>.json com "pecas"): o estilo é só o do molde.
 * Nada do canal de futebol entra aqui.
 */
export function blocoMolde(modo: Modo, molde: { nome: string; regras?: string; ritmo?: { cena_min_s?: number; cena_max_s?: number; alvo?: string }; transicoes?: string[] }): string {
  const pecas = Object.entries(modo.pecas ?? {}).map(([n, p]) => `- ${n}: ${p.descricao}\n  dados: ${JSON.stringify(p.dados)}`).join("\n");
  return [
    `Você é o editor de vídeo do AINCRAD. Molde "${molde.nome}": ${modo.descricao} Responda em português, direto.`,
    "REGRAS DO MOLDE (escritas pela pessoa; são ordens)\n" + (molde.regras?.trim() || "(nenhuma)"),
    // lições aprendidas com os erros apontados pela pessoa: valem para todo molde
    ler("src/produzir/licoes-gerais.md").trim(),
    [
      "COMO EDITAR",
      "- Cada cena ilustra o que a fala diz naquele trecho (leia a fala inteira antes).",
      molde.ritmo?.cena_min_s
        ? `- Ritmo: cada cena dura NO MÍNIMO ${String(molde.ritmo.cena_min_s).replace(".", ",")} s${molde.ritmo.cena_max_s ? ` e no máximo ${molde.ritmo.cena_max_s} s` : ""}${molde.ritmo.alvo ? `, a maioria entre ${molde.ritmo.alvo}` : ""} (junte frases numa cena só). Cada cena começa no começo de uma frase (o [n] da 1ª palavra da linha da fala) e nunca corta uma frase no meio: a imagem acompanha a ideia inteira. Dê tempo de quem assiste entender: quando a fala explica uma parte (ex.: a orelha que dissipa o calor), a cena fica nessa parte, com close nela e o rótulo, até a explicação acabar. O movimento vem da câmera dentro da cena.${molde.transicoes?.length ? ` Transições só: ${molde.transicoes.join(", ")} (a maioria corte).` : ""}`
        : "- Ritmo: troque de cena a cada 1 a 2,5 s; nunca a mesma peça duas vezes seguidas; varie as transições.",
      "- Use SÓ as peças abaixo, com os dados no formato pedido. Nenhuma peça, cor ou assunto de outro estilo.",
      "- Textos curtos e tirados da fala. Abertura forte; quando a fala pedir para se inscrever, destaque isso com a peça mais forte do molde.",
      "- Clipe (c) só se houver clipes no catálogo; ele aparece pixelado.",
      "- Trilha: T 0 <clima> no começo; mude o clima quando o tom mudar. Clima é só: informativo, emocional, epico ou suspense.",
    ].join("\n"),
    "PEÇAS DESTE MOLDE (use: g <peça> {json dos dados})\n" + pecas,
    FORMATO,
  ].join("\n\n");
}
