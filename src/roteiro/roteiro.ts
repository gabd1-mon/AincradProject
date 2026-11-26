// Roteiro: a estrutura de roteiro de um molde (tirada da fala do vídeo de referência) e o agente roteirista viral.
// A estrutura sai quase toda do código (Whisper local, frases, tempos, gancho e chamada); uma chamada curta só
// rotula os blocos, a virada e o tom. O roteirista faz uma chamada `claude -p` por pedido, com as regras da skill
// roteirista-viral como system prompt (cache) e só o resumo da estrutura do molde como contexto.
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { dividirEmFrases, type Frase } from "../fala/frases.ts";
import { palavrasDe, transcrever, type Transcricao } from "../fala/transcrever.ts";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador, Pedido } from "../produzir/claude.ts";
import { cerebroPara } from "../cerebro/cerebro.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const VIDEO = /\.(mp4|mov|mkv|webm|m4v)$/i;
/** fala típica em PT-BR quando o molde não tem referência com fala */
export const PALAVRAS_POR_S = 2.6;
const CHAMADA = /\b(inscrev|segu[ei]|comenta|coment[áa]rio|curt[ae]|compartilh|salv[ae]|link|bio|clica|ativa o sininho|manda pra|marca)/i;

export const EsquemaRoteiro = z.object({
  molde: z.string(),
  fonte: z.string(),
  duracao_s: z.number(),
  palavras_por_s: z.number(),
  frases: z.object({ total: z.number(), segundos_media: z.number(), palavras_media: z.number() }),
  gancho: z.object({ texto: z.string(), ate_s: z.number() }),
  blocos: z.array(z.object({ nome: z.string(), funcao: z.string(), de_s: z.number(), ate_s: z.number(), frases: z.number() })),
  virada: z.object({ texto: z.string(), em_s: z.number(), parte: z.number() }).nullable(),
  chamada: z.object({ texto: z.string(), tipo: z.string(), em_s: z.number() }).nullable(),
  tom: z.string(),
  formula: z.string(),
  criado: z.string(),
});
export type Roteiro = z.infer<typeof EsquemaRoteiro>;

const um = (x: number) => Math.round(x * 10) / 10;
const palavras = (t: string) => t.split(/\s+/).filter(Boolean).length;

/** O que o código mede sozinho na fala: frases, tempo, gancho (até 3 s) e a chamada final. */
export function medirFala(frases: Frase[]) {
  const dur = frases.at(-1)!.ate_s;
  const fala = frases.reduce((t, f) => t + f.ate_s - f.de_s, 0);
  const total = frases.reduce((t, f) => t + palavras(f.texto), 0);
  const gancho = frases.filter((f, i) => i === 0 || f.de_s < 3);
  // chamada: a última frase com cara de pedido, no último terço
  const ch = [...frases].reverse().find((f) => f.de_s >= dur * 0.65 && CHAMADA.test(f.texto));
  return {
    duracao_s: um(dur),
    palavras_por_s: um(total / fala),
    frases: { total: frases.length, segundos_media: um(fala / frases.length), palavras_media: um(total / frases.length) },
    gancho: { texto: gancho.map((f) => f.texto).join(" "), ate_s: um(gancho.at(-1)!.ate_s) },
    chamada: ch ? { texto: ch.texto, tipo: "pedido", em_s: um(ch.de_s) } : null,
  };
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
/** Frases numeradas para a chamada; referência longa vai só com o começo e o fim (o meio quase não muda a forma). */
export function frasesNumeradas(frases: Frase[], max = 80) {
  const linha = (f: Frase, i: number) => `${i + 1}. [${mmss(f.de_s)}] ${f.texto}`;
  if (frases.length <= max) return frases.map(linha).join("\n");
  const fim = Math.floor(max / 4);
  return [...frases.slice(0, max - fim).map(linha), `... (${frases.length - max} frases do meio fora)`, ...frases.slice(-fim).map((f, k) => linha(f, frases.length - fim + k))].join("\n");
}

const REGRAS_ESTRUTURA = `Você analisa a ESTRUTURA DE ROTEIRO da fala de um vídeo de referência (não o conteúdo).
Responda só um JSON, sem explicação.`;

export function pedidoEstrutura(frases: Frase[]): Pedido {
  return {
    ponto: "roteiro-estrutura",
    regras: REGRAS_ESTRUTURA,
    modelo: "sonnet",
    tarefa: `Fala da referência, uma frase por linha (número, [tempo] texto):
${frasesNumeradas(frases)}

JSON:
{"blocos": [{"nome": "Gancho|Contexto|Problema|Prova|Virada|Revelação|Lista|Clímax|Chamada|...", "funcao": "o que o bloco faz, em poucas palavras", "de": nº da 1ª frase}] (na ordem; o 1º começa na frase 1),
 "virada": nº da frase onde a história muda (ou null),
 "chamada": nº da frase que pede uma ação (seguir, comentar...) ou null, "tipo_chamada": "seguir|comentar|salvar|link|..." ou null,
 "tom": "tom da fala em poucas palavras (ex.: íntimo e provocador, 2ª pessoa)",
 "formula": "a fórmula do roteiro numa linha, reaproveitável em outro tema (ex.: choque → explica com metáforas → resume → repete o gancho)"}`,
  };
}

/** Junta a medida do código com a leitura do Claude. */
export function montarRoteiro(molde: string, fonte: string, frases: Frase[], resposta: any): Roteiro {
  const m = medirFala(frases);
  const nFrase = (n: unknown) => (Number.isInteger(n) && (n as number) >= 1 && (n as number) <= frases.length ? frases[(n as number) - 1] : null);
  const bl = (Array.isArray(resposta.blocos) ? resposta.blocos : []).filter((b: any) => nFrase(b.de)).sort((a: any, b: any) => a.de - b.de);
  const blocos = bl.map((b: any, i: number) => {
    const ate = i + 1 < bl.length ? bl[i + 1].de - 1 : frases.length;
    return { nome: String(b.nome), funcao: String(b.funcao ?? ""), de_s: um(frases[b.de - 1].de_s), ate_s: um(frases[ate - 1].ate_s), frases: ate - b.de + 1 };
  });
  const v = nFrase(resposta.virada), c = nFrase(resposta.chamada);
  return EsquemaRoteiro.parse({
    molde, fonte, ...m, blocos,
    virada: v ? { texto: v.texto, em_s: um(v.de_s), parte: Math.round((v.de_s / m.duracao_s) * 100) / 100 } : null,
    chamada: c ? { texto: c.texto, tipo: String(resposta.tipo_chamada ?? "pedido"), em_s: um(c.de_s) } : m.chamada,
    tom: String(resposta.tom ?? ""), formula: String(resposta.formula ?? ""), criado: new Date().toISOString(),
  });
}

/**
 * Transcreve a referência do molde (Whisper local, guarda em medida/fala.json) e grava <molde>/roteiro.json.
 * Sem fala na referência (só música), devolve null e não grava nada.
 */
export async function roteiroDoMolde(pasta: string, chamar: Chamador, op: { video?: string; transcrever?: (a: string, s: string) => Promise<Transcricao> } = {}): Promise<Roteiro | null> {
  const molde = JSON.parse(readFileSync(join(pasta, "molde.json"), "utf8"));
  const video = op.video ?? readdirSync(pasta).filter((f) => VIDEO.test(f) && f !== "previa.mp4").map((f) => join(pasta, f))[0];
  if (!video) throw new Error(`o molde ${molde.nome} não tem vídeo de referência`);
  mkdirSync(join(pasta, "medida"), { recursive: true });
  const t = await (op.transcrever ?? transcrever)(video, join(pasta, "medida", "fala.json"));
  const frases = dividirEmFrases(palavrasDe(t));
  if (frases.length < 2) return null;
  const r = await chamar(pedidoEstrutura(frases));
  const roteiro = montarRoteiro(molde.nome, video.split(/[\\/]/).pop()!, frases, extrairJson(r.texto));
  writeFileSync(join(pasta, "roteiro.json"), JSON.stringify(roteiro, null, 2));
  return roteiro;
}

// ---------- agente roteirista viral

export const ACOES = ["remodelar", "melhorar", "escrever"] as const;
export type Acao = (typeof ACOES)[number];
type Ritmo = { cena_min_s?: number; cena_max_s?: number; alvo?: string };
export interface Entrada { acao: Acao; molde: { nome: string; ritmo?: Ritmo }; estrutura: Roteiro | null; texto?: string; tema?: string; /** estrutura de um vídeo de referência (link) */ referencia?: Roteiro | null }

/** Regras fixas = as da skill (sem o cabeçalho nem o "como usar"): iguais em toda chamada, para o cache valer. */
export function regrasRoteirista(): string {
  const s = readFileSync(join(RAIZ, ".claude", "skills", "roteirista-viral", "SKILL.md"), "utf8").replace(/^---[\s\S]*?---\n/, "");
  return s.replace(/## Como usar[\s\S]*?(?=## Regras)/, "").trim();
}

/** Quantos segundos cada frase deve durar: o alvo do molde ("3 a 5 s"), senão a faixa de cena, senão 2 a 5 s. */
export function faixaDoMolde(r?: Ritmo): [number, number] {
  const a = /(\d+(?:[.,]\d+)?)\s*a\s*(\d+(?:[.,]\d+)?)/.exec(r?.alvo ?? "");
  if (a) return [Number(a[1].replace(",", ".")), Number(a[2].replace(",", "."))];
  return [r?.cena_min_s ?? 2, Math.min(r?.cena_max_s ?? 5, Math.max(5, r?.cena_min_s ?? 2))];
}

const v = (x: number) => String(x).replace(".", ",");
/** O contexto do molde em poucas linhas (nunca a transcrição inteira). */
export function resumoEstrutura(e: Roteiro | null): string {
  if (!e) return "O molde não tem referência com fala: use a estrutura viral padrão das regras.";
  return [
    `Referência: ${v(e.duracao_s)} s, ${e.frases.total} frases, média ${v(e.frases.segundos_media)} s e ${v(e.frases.palavras_media)} palavras por frase, ${v(e.palavras_por_s)} palavras/s.`,
    `Gancho (até ${v(e.gancho.ate_s)} s): "${e.gancho.texto}"`,
    `Blocos: ${e.blocos.map((b, i) => `${i + 1}. ${b.nome} (${b.frases} fr., ${b.funcao})`).join("; ")}`,
    e.virada ? `Virada em ${Math.round(e.virada.parte * 100)}% do vídeo: "${e.virada.texto}"` : "Virada: nenhuma marcada.",
    e.chamada ? `Chamada (${e.chamada.tipo}) em ${v(e.chamada.em_s)} s: "${e.chamada.texto}"` : "Chamada: a referência não tem.",
    `Tom: ${e.tom}`,
    `Fórmula: ${e.formula}`,
  ].join("\n");
}

const PEDIDO: Record<Acao, string> = {
  remodelar: "REMODELAR: ponha o conteúdo do roteiro abaixo na estrutura deste molde (mesmo tipo de gancho, mesma ordem de blocos, virada no mesmo ponto, mesma chamada). Os fatos são os da pessoa.",
  melhorar: "MELHORAR: mantenha a estrutura e os fatos do roteiro abaixo; gancho mais forte, corte o que enrola, frases mais faladas e no ritmo, chamada no fim.",
  escrever: "ESCREVER DO ZERO: um roteiro sobre o tema abaixo, na estrutura deste molde. Só fatos seguros; o incerto fica fora do texto e vai para notas.conferir.",
};

export function pedidoRoteiro(e: Entrada): Pedido {
  const [min, max] = faixaDoMolde(e.molde.ritmo);
  const pps = e.estrutura?.palavras_por_s ?? PALAVRAS_POR_S;
  if (!(e.acao === "escrever" ? e.tema : e.texto)?.trim()) throw new Error(e.acao === "escrever" ? "escreva o tema" : "cole o roteiro");
  const entrada = e.acao === "escrever" ? `TEMA: ${e.tema!.trim()}${e.texto?.trim() ? `\nANOTAÇÕES DA PESSOA:\n${e.texto.trim()}` : ""}` : `ROTEIRO DA PESSOA:\n${e.texto!.trim()}`;
  return {
    ponto: `roteiro-${e.acao}`,
    regras: `${regrasRoteirista()}${cerebroPara("roteiro", 1400) ? `\n\nCÉREBRO DO AINCRAD (siga; [aprendido] vence o resto)\n${cerebroPara("roteiro", 1400)}` : ""}`,
    modelo: "sonnet",
    tarefa: [
      PEDIDO[e.acao],
      `MOLDE "${e.molde.nome}". Cada frase vira uma cena de ${v(min)} a ${v(max)} s: com ${v(pps)} palavras/s, são ${Math.round(min * pps)} a ${Math.round(max * pps)} palavras por frase.`,
      // link de referência: a estrutura vem do vídeo do link (só a forma); o ritmo continua o do molde
      e.referencia
        ? "ESTRUTURA DO VÍDEO DE REFERÊNCIA (use no lugar da do molde; copie só a forma de prender: tipo de gancho, ordem dos blocos, onde vira, como fecha. Nunca copie frases, piadas ou fatos dele: o assunto e as palavras são da pessoa)\n" + resumoEstrutura(e.referencia)
        : "ESTRUTURA DO MOLDE\n" + resumoEstrutura(e.estrutura),
      entrada,
    ].join("\n\n"),
  };
}

export interface Resultado {
  frases: { texto: string; s: number; fora: "longa" | "curta" | null }[];
  notas: { gancho: string; virada: string; chamada: string; mudancas: string[]; conferir: string[] };
  texto: string;
  segundos: number;
}

/**
 * Uma frase só com o que a voz fala (ElevenLabs): tira marcador, rótulo, markdown, emoji e aspas, e põe por extenso
 * os símbolos que a voz lê errado. O roteirista já escreve assim; isto pega o que escapar.
 */
export function falaLimpa(f: string): string {
  return f
    .replace(/\[[^\]]*\]/g, " ") // [GANCHO], [CONFERIR: ...]
    .replace(/^\s*(?:[-*•>#]+|\d+[.)]|(?:gancho|virada|chamada|bloco\s*\d*|cta)\s*[:—–-])\s*/i, "")
    .replace(/[*_`#]+/g, "")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/["“”«»]/g, "")
    .replace(/\b1\.000\.000\b/g, "1 milhão").replace(/(\d+)\.000\.000\b/g, "$1 milhões").replace(/(\d+)\.000\b/g, "$1 mil")
    .replace(/\s*%/g, " por cento").replace(/R\$\s*(\d[\d.]*(?:,\d+)?)/g, "$1 reais").replace(/(\d)km\b/gi, "$1 km").replace(/\bkm\b/gi, "quilômetros").replace(/\s&\s/g, " e ")
    .replace(/\s+/g, " ").replace(/\s+([,.!?…:;])/g, "$1").trim();
}

/** Lê o JSON do roteirista e confere o tempo de cada frase no ritmo do molde. */
export function lerResposta(texto: string, pps = PALAVRAS_POR_S, [min, max]: [number, number] = [2, 5]): Resultado {
  const j = extrairJson(texto);
  const lista: string[] = (Array.isArray(j.frases) ? j.frases : []).map((f: unknown) => falaLimpa(String(f))).filter(Boolean);
  if (!lista.length) throw new Error("o roteirista não devolveu frases");
  const frases = lista.map((t) => {
    const s = um(palavras(t) / pps);
    return { texto: t, s, fora: s > max + 0.5 ? ("longa" as const) : s < min - 0.5 ? ("curta" as const) : null };
  });
  const n = j.notas ?? {};
  const arr = (x: unknown) => (Array.isArray(x) ? x.map(String) : x ? [String(x)] : []);
  return {
    frases,
    notas: { gancho: String(n.gancho ?? ""), virada: String(n.virada ?? ""), chamada: String(n.chamada ?? ""), mudancas: arr(n.mudancas), conferir: arr(n.conferir) },
    texto: lista.join("\n"),
    segundos: um(frases.reduce((t, f) => t + f.s, 0)),
  };
}

/** Lê o molde (molde.json + roteiro.json, se tiver) de uma pasta. */
export function lerMoldeRoteiro(pasta: string): Pick<Entrada, "molde" | "estrutura"> {
  const m = JSON.parse(readFileSync(join(pasta, "molde.json"), "utf8"));
  const f = join(pasta, "roteiro.json");
  return { molde: { nome: m.nome, ritmo: m.ritmo }, estrutura: existsSync(f) ? EsquemaRoteiro.parse(JSON.parse(readFileSync(f, "utf8"))) : null };
}

// ---------- moldes de roteiro (estilos de escrita, não de vídeo): moldes-roteiro/<id>/SKILL.md, no formato de skill.
// O corpo da skill vira as regras da chamada; o resultado sai no formato que a skill manda, e a fala limpa é tirada dele.

export const PASTA_MOLDES_ROTEIRO = join(RAIZ, "moldes-roteiro");
export interface MoldeRoteiro { id: string; nome: string; descricao: string }

const frente = (s: string) => {
  const m = /^---\n([\s\S]*?)\n---/.exec(s.replace(/\r\n/g, "\n"));
  const campo = (k: string) => new RegExp(`^${k}:\\s*(.*)$`, "m").exec(m?.[1] ?? "")?.[1]?.trim() ?? "";
  return { nome: campo("name"), descricao: campo("description") };
};

export function listarMoldesRoteiro(pasta = PASTA_MOLDES_ROTEIRO): MoldeRoteiro[] {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta).filter((id) => existsSync(join(pasta, id, "SKILL.md"))).map((id) => {
    const f = frente(readFileSync(join(pasta, id, "SKILL.md"), "utf8"));
    return { id, nome: f.nome ? f.nome[0].toUpperCase() + f.nome.slice(1) : id, descricao: f.descricao };
  });
}

/** Texto legível de uma página (notícia): sem script, estilo, menu e tags. */
export function textoDaPagina(html: string): string {
  const titulo = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const corpo = html
    .replace(/<(script|style|noscript|svg|nav|header|footer|form|aside)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|h\d|li|br|article|section)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 40).join("\n");
  return `${titulo.trim()}\n\n${corpo}`.trim().slice(0, 16_000);
}

/** As falas do roteiro (sem ganchos alternativos, rótulos [PARTE], contagem e fonte), prontas para gravar. */
export function falaDoRoteiro(texto: string): string {
  const ini = texto.search(/🎬|ROTEIRO/);
  const fim = texto.search(/⏱️|⏱/);
  const miolo = texto.slice(ini >= 0 ? texto.indexOf("\n", ini) + 1 : 0, fim > ini ? fim : undefined);
  return miolo.split("\n").map((l) => l.trim()).filter((l) => l && !/^\[[^\]]+\]$/.test(l) && !/^```/.test(l)).map(falaLimpa).filter(Boolean).join("\n");
}

export async function roteiroNoMolde(id: string, entrada: { texto?: string; link?: string }, chamar: Chamador, baixar: typeof fetch = fetch) {
  const arq = join(PASTA_MOLDES_ROTEIRO, id.replace(/[^\w-]/g, ""), "SKILL.md");
  if (!existsSync(arq)) throw new Error(`molde de roteiro não existe: ${id}`);
  const regras = readFileSync(arq, "utf8").replace(/^---[\s\S]*?---\s*/, "").trim();
  let fonte = String(entrada.texto ?? "").trim(), origem = "texto enviado";
  const link = String(entrada.link ?? "").trim();
  if (link) {
    if (!/^https?:\/\/\S+$/i.test(link)) throw new Error("o link precisa começar com http:// ou https://");
    let html = "";
    try {
      const r = await baixar(link, { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", "accept-language": "pt-BR,pt;q=0.9" }, signal: AbortSignal.timeout(20_000) });
      html = r.ok ? await r.text() : "";
    } catch { /* cai no aviso abaixo */ }
    const lido = textoDaPagina(html);
    if (lido.length < 300 && !fonte) throw new Error("não consegui ler a notícia desse link (o site bloqueia ou pede login). Cole o texto da notícia no campo de texto.");
    if (lido.length >= 300) { fonte = `${lido}${fonte ? `\n\nANOTAÇÕES DA PESSOA:\n${fonte}` : ""}`; origem = link; }
  }
  if (!fonte) throw new Error("cole o link da notícia ou o texto");
  const r = await chamar({
    ponto: `roteiro-molde-${id}`,
    regras,
    modelo: "sonnet",
    tarefa: `A plataforma já leu a fonte para você (não precisa abrir link nenhum). Fonte: ${origem}\n\nTEXTO DA FONTE\n${fonte}`,
  });
  const fala = falaDoRoteiro(r.texto);
  const palavras = fala.split(/\s+/).filter(Boolean).length;
  return { completo: r.texto.trim(), texto: fala, palavras, segundos: um(palavras / PALAVRAS_POR_S) };
}

export async function roteirista(e: Entrada, chamar: Chamador): Promise<Resultado> {
  const r = await chamar(pedidoRoteiro(e));
  return lerResposta(r.texto, e.estrutura?.palavras_por_s ?? PALAVRAS_POR_S, faixaDoMolde(e.molde.ritmo));
}

/** As notas do agente em texto (gancho, virada, chamada, o que mudou, o que conferir); o roteiro limpo é `r.texto`. */
export function notasEmTexto(r: Resultado): string {
  const fora = r.frases.filter((f) => f.fora).map((f) => `- frase ${r.frases.indexOf(f) + 1} ${f.fora === "longa" ? "longa" : "curta"} (${v(f.s)} s)`);
  return [
    `# Notas do roteirista (~${v(r.segundos)} s de fala, ${r.frases.length} frases)`, "",
    `- Gancho: ${r.notas.gancho}`, `- Virada: ${r.notas.virada}`, `- Chamada: ${r.notas.chamada}`,
    ...r.notas.mudancas.map((m) => `- ${m}`),
    ...(r.notas.conferir.length ? ["", "## Conferir", ...r.notas.conferir.map((c) => `- ${c}`)] : []),
    ...(fora.length ? ["", "## Fora do ritmo do molde", ...fora] : []),
    "",
  ].join("\n");
}
