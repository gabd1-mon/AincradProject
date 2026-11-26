// Briefing: o plano de cenas em português simples, para a pessoa aprovar ANTES de qualquer render.
import type { Catalogo } from "../catalogo/catalogar.ts";
import type { Plano } from "./esquema.ts";
import type { Validacao } from "./validar.ts";

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const s1 = (x: number) => x.toFixed(1).replace(".", ",");

const NOMES_GRAFICOS: Record<string, string> = {
  maquina_de_escrever: "texto vermelho sendo digitado no fundo preto",
  numero_grande: "número grande na tela",
  nome_gigante: "nome gigante, letra por letra, com o clipe escurecido atrás",
  quadro_vermelho: "imagem num quadro sobre fundo vermelho",
  print_materia: "print de matéria com marca-texto",
  placar: "placar do jogo",
  ranking: "ranking (tabela)",
  trofeus: "taças douradas aparecendo uma a uma",
  foto: "foto (quadro congelado num cartão branco)",
};

function oQueAparece(c: Plano["cenas"][number], catalogo: Catalogo | null): string {
  const v = c.visual;
  // nome curto do clipe (até os dois-pontos da descrição); se o Claude descreveu o plano, usa a do plano
  const clipe = (arquivo: string, inicio: number) => {
    const c = catalogo?.clipes.find((x) => x.arquivo === arquivo);
    const doPlano = c?.planos.find((p) => inicio >= p.de_s - 1e-6 && inicio < p.ate_s)?.descricao;
    const curto = doPlano || (c?.descricao ?? "").split(":")[0].slice(0, 60);
    return `${curto ? `${curto} ` : ""}(${arquivo} @ ${s1(inicio)} s)`;
  };
  if (v.tipo === "clipe") return clipe(v.clipe, v.inicio_s);
  const nome = NOMES_GRAFICOS[v.modelo] ?? v.modelo;
  const dados = Object.entries(v.dados ?? {}).map(([k, x]) => `${k}: ${typeof x === "string" ? `"${x}"` : JSON.stringify(x)}`).join("; ");
  return `**${nome}**${dados ? ` (${dados})` : ""}${v.fundo ? `, por cima de ${clipe(v.fundo.clipe, v.fundo.inicio_s)}` : ""}`;
}

export function briefing(plano: Plano, validacao: Validacao, catalogo: Catalogo | null, titulo = "Briefing do vídeo"): string {
  const r = validacao.ritmo;
  const clipes = new Set(plano.cenas.flatMap((c) => (c.visual.tipo === "clipe" ? [c.visual.clipe] : c.visual.fundo ? [c.visual.fundo.clipe] : [])));
  const graficos = plano.cenas.filter((c) => c.visual.tipo === "grafico").length;
  const l: string[] = [];
  l.push(`# ${titulo}`, "");
  l.push(`Narração: ${plano.narracao.arquivo} · ${mmss(plano.narracao.duracao_s)} · modo \`${plano.modo}\` · formato 16:9.`, "");
  l.push("## Resumo", "");
  l.push(`- ${r.cenas} cenas. A imagem troca a cada ${s1(r.mediana_s)} s (típico), ${s1(r.trocas_por_min)} trocas por minuto.`);
  l.push(`- ${clipes.size} clipes diferentes e ${graficos} peças gráficas.`);
  l.push(`- Cena mais curta ${s1(r.menor_s)} s, mais longa ${s1(r.maior_s)} s.`);
  if (validacao.max_plano_clipe_s) {
    const quebra = validacao.erros.some((e) => e.includes("seguidos da mesma imagem"));
    l.push(`- Regra dos ${s1(validacao.max_plano_clipe_s)} s aplicada: nenhuma imagem de clipe fica mais que isso seguida sem picotar${quebra ? " (**tem cena passando, ver problemas**)" : " (conferido)"}.`);
  }
  if (validacao.erros.length) l.push(`- **${validacao.erros.length} problema(s) que impedem o render** (lista no fim).`);
  if (validacao.avisos.length) l.push(`- ${validacao.avisos.length} aviso(s) de estilo (lista no fim).`);
  l.push("");
  l.push("## Cena a cena", "");
  l.push("| # | Tempo | Narração | O que aparece | Entrada | Por quê |");
  l.push("|---|---|---|---|---|---|");
  for (const c of plano.cenas) {
    const texto = c.texto_na_tela ? ` + texto "${c.texto_na_tela}"` : "";
    const entrada = [c.transicao, ...c.sons].join(" + ");
    l.push(`| ${c.id} | ${mmss(c.de_s)}–${mmss(c.ate_s)} (${s1(c.ate_s - c.de_s)} s) | ${c.fala.replace(/\|/g, "/")} | ${oQueAparece(c, catalogo)}${texto} | ${entrada} | ${c.motivo} |`);
  }
  l.push("");
  if (plano.trilha?.length) {
    const ord = [...plano.trilha].sort((a, b) => a.de_s - b.de_s);
    l.push("## Trilha de fundo", "", "Sintetizada pelo projeto (sem licença de terceiros), ~22 dB abaixo da voz e abaixando sob a fala.", "");
    for (const [i, t] of ord.entries()) l.push(`- ${mmss(t.de_s)}–${mmss(ord[i + 1]?.de_s ?? plano.narracao.duracao_s)}: ${t.clima}${t.nivel_db ? ` (${t.nivel_db > 0 ? "+" : ""}${t.nivel_db} dB${t.nivel_db <= -12 ? ", quase some: a voz fica sozinha" : t.nivel_db > 0 ? ", sobe: clímax" : ""})` : ""}${t.subida_s ? `, entra subindo em ${t.subida_s} s` : ""}`);
    l.push("");
  }
  if (plano.notas.length) l.push("## Notas", "", ...plano.notas.map((n) => `- ${n}`), "");
  if (validacao.erros.length) l.push("## Problemas (corrigir antes do render)", "", ...validacao.erros.map((e) => `- ${e}`), "");
  if (validacao.avisos.length) l.push("## Avisos de estilo", "", ...validacao.avisos.map((e) => `- ${e}`), "");
  l.push("## Próximo passo", "", "Aprovado este briefing, a montagem renderiza o vídeo. Pedido de mudança: diga o número da cena e o que trocar.", "");
  return l.join("\n");
}
