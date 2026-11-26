// Caderno de aprendizado do molde: o AINCRAD lembra de um vídeo para o outro sem reler tudo do zero.
// Fica em <pasta do molde>/aprendizado.md com duas seções:
//   - "Lições do Paulo": regras gerais tiradas dos ajustes que a pessoa pediu (valem como ordem nos próximos vídeos)
//   - "Notas do diretor": atalhos que a IA descobriu (funções do motor, armadilhas) para não perder tempo de novo
// A IA escreve NOTAS-DIRETOR.md na pasta do estilo ao terminar; o código junta aqui, sem repetir e com limite.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LICOES = "## Lições do Paulo";
const NOTAS = "## Notas do diretor";
const MAX = { [LICOES]: 40, [NOTAS]: 30 } as const;

/** aprendizado.md do molde escolhido no projeto (projeto/molde.json → pasta); undefined sem molde. */
export function arquivoAprendizado(projeto: string): string | undefined {
  const f = join(projeto, "molde.json");
  if (!existsSync(f)) return undefined;
  try {
    const pasta = JSON.parse(readFileSync(f, "utf8"))?.pasta;
    return pasta && existsSync(pasta) ? join(pasta, "aprendizado.md") : undefined;
  } catch { return undefined; }
}

const itens = (texto: string, secao: string): string[] => {
  const i = texto.indexOf(secao);
  if (i < 0) return [];
  const resto = texto.slice(i + secao.length);
  const fim = resto.search(/\n## /);
  return (fim < 0 ? resto : resto.slice(0, fim)).split("\n").map((l) => l.trim()).filter((l) => /^[-*] /.test(l)).map((l) => l.slice(2).trim()).filter(Boolean);
};

const chave = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

/** Junta itens novos aos antigos sem repetir; quando passa do limite, saem os mais antigos. */
export function juntar(antigos: string[], novos: string[], max: number): string[] {
  const vistos = new Set(antigos.map(chave));
  const todos = [...antigos];
  for (const n of novos) { const k = chave(n); if (k.length > 3 && !vistos.has(k)) { vistos.add(k); todos.push(n); } }
  return todos.slice(-max);
}

export function lerAprendizado(projeto: string): string {
  const a = arquivoAprendizado(projeto);
  return a && existsSync(a) ? readFileSync(a, "utf8").trim() : "";
}

/** Bloco para pôr no pedido da IA ("" quando o molde ainda não aprendeu nada). */
export function aprendizadoNoPedido(projeto: string): string {
  const t = lerAprendizado(projeto);
  if (!t) return "";
  const l = itens(t, LICOES), n = itens(t, NOTAS);
  if (!l.length && !n.length) return "";
  return `\n\nO QUE ESTE MOLDE JÁ APRENDEU NOS VÍDEOS ANTERIORES (não precisa redescobrir; siga):` +
    (l.length ? `\nLições do Paulo (são ordens):\n${l.map((x) => `- ${x}`).join("\n")}` : "") +
    (n.length ? `\nNotas do diretor (atalhos de vídeos anteriores):\n${n.map((x) => `- ${x}`).join("\n")}` : "");
}

/** Grava lições/notas novas no aprendizado.md do molde. Devolve quantas entraram. */
export function guardarAprendizado(projeto: string, novas: { licoes?: string[]; notas?: string[] }): number {
  const a = arquivoAprendizado(projeto);
  if (!a) return 0;
  const t = existsSync(a) ? readFileSync(a, "utf8") : "";
  const velhasL = itens(t, LICOES), velhasN = itens(t, NOTAS);
  const l = juntar(velhasL, novas.licoes ?? [], MAX[LICOES]);
  const n = juntar(velhasN, novas.notas ?? [], MAX[NOTAS]);
  const entrou = l.filter((x) => !velhasL.includes(x)).length + n.filter((x) => !velhasN.includes(x)).length;
  if (!entrou) return 0;
  writeFileSync(a, `# Aprendizado do molde\nO AINCRAD atualiza este arquivo a cada vídeo. Pode editar à mão.\n\n${LICOES}\n${l.map((x) => `- ${x}`).join("\n")}\n\n${NOTAS}\n${n.map((x) => `- ${x}`).join("\n")}\n`);
  return entrou;
}

/** Lê o NOTAS-DIRETOR.md que a IA deixou na pasta do estilo, guarda no molde e apaga o arquivo. */
export function colherNotas(projeto: string, pastaEstilo: string): number {
  const f = join(pastaEstilo, "NOTAS-DIRETOR.md");
  if (!existsSync(f)) return 0;
  const t = readFileSync(f, "utf8");
  rmSync(f, { force: true });
  return guardarAprendizado(projeto, { licoes: itens(t, "## LICOES").concat(itens(t, "## LIÇÕES")), notas: itens(t, "## NOTAS") });
}

/** Ajustes que a pessoa pediu no briefing (ajustes-briefing.json), em texto para o pedido da IA. */
export function ajustesDoBriefing(projeto: string): string {
  const f = join(projeto, "ajustes-briefing.json");
  if (!existsSync(f)) return "";
  try {
    const aj = JSON.parse(readFileSync(f, "utf8"));
    const porCena = Object.entries((aj.cenas ?? {}) as Record<string, string>).filter(([, t]) => String(t).trim()).map(([id, t]) => `- cena ${id}: ${t}`);
    const geral = String(aj.geral ?? "").trim();
    if (!geral && !porCena.length) return "";
    return [geral ? `- geral: ${geral}` : "", ...porCena].filter(Boolean).join("\n");
  } catch { return ""; }
}
