// Economia de tokens da linha de produção (ideias estudadas no hypit, escritas do nosso jeito):
// 1. resposta guardada: pergunta igual não vai ao Claude de novo;
// 2. remendo: a correção do plano devolve só as linhas trocadas;
// 3. consertos no código: erro mecânico do plano não vira chamada;
// 4. reaproveitar o plano: fala mudou num trecho, o Claude planeja só o trecho;
// 5. custo previsto pelo histórico e trava de gasto;
// 6. variantes em lote: várias aberturas de um plano só, numa chamada.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plano, Cena } from "../plano/esquema.ts";
import type { Chamador, Pedido, Uso } from "./claude.ts";
import { colunas } from "./compacto.ts";

const ZERO: Uso = { entrada: 0, saida: 0, cache_lido: 0, cache_criado: 0, custo_usd: 0, segundos: 0 };
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);

// ---- 1. resposta guardada
/** Chave da pergunta: modelo, regras, tarefa e as imagens que o Claude pode ler (nome, tamanho e data). */
export function chavePedido(p: Pedido): string {
  const arquivos = (p.ler ?? []).flatMap((d) => (existsSync(d) ? readdirSync(d).sort().map((f) => { const s = statSync(join(d, f)); return `${f}:${s.size}:${s.mtimeMs}`; }) : []));
  return hash(JSON.stringify([p.modelo ?? "", p.regras, p.tarefa, arquivos]));
}

/** Envolve um chamador: a resposta de uma pergunta igual sai de <projeto>/respostas, com 0 token. */
export const guardado = (projeto: string, base: Chamador): Chamador => async (p) => {
  const pasta = join(projeto, "respostas");
  const f = join(pasta, `${p.ponto}-${chavePedido(p)}.txt`);
  if (!p.novo && existsSync(f)) return { texto: readFileSync(f, "utf8"), uso: { ...ZERO } };
  const r = await base(p);
  mkdirSync(pasta, { recursive: true });
  writeFileSync(f, r.texto);
  return r;
};

// ---- 2. remendo da lista compacta
const indiceDe = (l: string) => {
  const t = l.trim().split(/\s+/);
  if (t[0] === "T") return { trilha: true, i: Number(t[1]?.replace(/[[\]]/g, "")) };
  return { trilha: false, i: Number(colunas(l)[0].replace(/[[\]]/g, "")) };
};
/** Colunas de volta numa linha (coluna vazia fica "| |"). */
const juntar = (c: unknown[]) => c.map(String).map((x) => x.trim()).join(" | ").replace(/\|\s+\|/g, "| |").replace(/\|\s+\|/g, "| |");
const linhasDe = (lista: string) => lista.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !l.startsWith("```"));

/**
 * Aplica um remendo na lista: linha com o mesmo número de palavra troca a antiga, `-N` apaga a cena da palavra N,
 * linha nova entra no lugar. Trilha (T) troca a do mesmo número. A lista sai em ordem de palavra.
 */
export function aplicarRemendo(lista: string, remendo: string): string {
  const cenas = new Map<string, string>();
  const chave = (l: string) => { const x = indiceDe(l); return Number.isNaN(x.i) ? l : `${x.trilha ? "T" : "c"}${x.i}`; };
  for (const l of linhasDe(lista)) cenas.set(chave(l), l);
  for (const l of linhasDe(remendo)) {
    const apaga = l.match(/^-\s*\[?(\d+)\]?$/);
    if (apaga) { cenas.delete(`c${apaga[1]}`); continue; }
    if (Number.isNaN(indiceDe(l).i)) continue;
    cenas.set(chave(l), l);
  }
  return [...cenas.values()].sort((a, b) => indiceDe(a).i - indiceDe(b).i || (indiceDe(a).trilha ? 1 : -1)).join("\n");
}

// ---- 3. consertos no código
const distanciaTexto = (a: string, b: string) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};

/** A peça do kit para um nome escrito errado: a mais perto (até 2 letras) ou, num kit de uma peça só, ela. */
export const pecaCerta = (nome: string, modelos: string[]) => {
  if (modelos.includes(nome)) return nome;
  const perto = modelos.map((m) => ({ m, d: distanciaTexto(m, nome) })).sort((a, b) => a.d - b.d)[0];
  return perto && perto.d <= 2 ? perto.m : modelos.length === 1 ? modelos[0] : nome;
};

/**
 * Conserta a lista antes de ler (medido no Jumento: o Claude escreveu "g burro" e "g {..}" sem peça num kit que só
 * tem lv_animal3d, e isso custou 2 correções): peça sem nome ou com nome errado vira a peça certa do kit.
 */
export function consertarLista(lista: string, modelos: string[]): string {
  return lista.split("\n").flatMap((l) => {
    const t = l.trim();
    if (!t || /^T\s/.test(t) || t.startsWith("#") || t.startsWith("```")) return [l];
    // comentário da IA no meio da lista ("Corrigindo um erro: ..."): sai, em vez de derrubar a lista inteira
    // (no cervo isso custou a lista inteira reescrita, 7 mil tokens de saída)
    if (!l.includes("|")) return [];
    // a IA às vezes escreve a 1ª coluna como na fala ("[13] prego!"): fica só o número
    const n = /^\s*\[(\d+)\][^|]*\|/.exec(l);
    if (n) l = l.replace(/^\s*\[\d+\][^|]*\|/, `${n[1]} |`);
    const c = colunas(l);
    if (c[0].split(/\s+/).length > 2) return [];
    const vis = c[1] ?? "";
    const sem = vis.match(/^g\s*(\{.*)$/);
    const com = vis.match(/^g\s+(\w+)(.*)$/);
    let novo = vis;
    if (sem && modelos.length === 1) novo = `g ${modelos[0]} ${sem[1]}`;
    else if (com) novo = `g ${pecaCerta(com[1], modelos)}${com[2]}`;
    return [novo === vis ? l : juntar([c[0], novo, ...c.slice(2)])];
  }).join("\n");
}

/**
 * Erros mecânicos que o código conserta sem chamar o Claude: peça com nome quase certo (até 2 letras de diferença)
 * vira a peça do kit; clipe que acaba antes da cena volta o início para caber (se o clipe dura a cena).
 */
export function consertar(plano: Plano, modelos: string[], duracaoClipe: (arquivo: string) => number | undefined, max = Infinity): Plano {
  const cenas = plano.cenas.map((c) => {
    let v = c.visual;
    if (v.tipo === "grafico") v = { ...v, modelo: pecaCerta(v.modelo, modelos) };
    const alvo = v.tipo === "clipe" ? v : v.fundo;
    const dur = alvo && duracaoClipe(alvo.clipe);
    const precisa = Math.min(c.ate_s - c.de_s, max);
    if (alvo && dur !== undefined && alvo.inicio_s + precisa > dur + 0.05 && dur >= precisa) {
      const inicio_s = Math.max(0, Math.floor((dur - precisa - 0.05) * 100) / 100);
      v = v.tipo === "clipe" ? { ...v, inicio_s } : { ...v, fundo: { clipe: alvo.clipe, inicio_s } };
    }
    return { ...c, visual: v } as Cena;
  });
  return { ...plano, cenas };
}

// ---- 4. reaproveitar o plano quando a fala muda num trecho
/** 1ª coluna sempre em número de palavra (o Claude às vezes escreve a própria palavra; a busca é a mesma do expandir). */
export function numerarLista(lista: string, palavras: string[]): string {
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  let ultima = 0;
  const numero = (s: string) => {
    const n = Number(s.replace(/[[\]]/g, ""));
    if (s && !Number.isNaN(n)) return n;
    const k = palavras.findIndex((p, j) => j >= ultima && norm(p) === norm(s));
    return k < 0 ? s : k;
  };
  return linhasDe(lista).map((l) => {
    const t = l.match(/^T\s+(\S+)(.*)$/);
    if (t) return `T ${numero(t[1])}${t[2]}`;
    const [c0, ...resto] = colunas(l);
    const n = numero(c0);
    if (typeof n === "number") ultima = n + 1;
    return juntar([n, ...resto]);
  }).join("\n");
}

/** Para cada palavra velha, o índice dela na fala nova (-1 = saiu). Maior sequência comum. */
export function mapaPalavras(velhas: string[], novas: string[]): number[] {
  const n = velhas.length, m = novas.length;
  const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = velhas[i] === novas[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const mapa = Array(n).fill(-1);
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (velhas[i] === novas[j]) { mapa[i++] = j++; continue; }
    if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  }
  return mapa;
}

/**
 * Plano velho + fala nova: as cenas cujo trecho não mudou ficam (com o número da palavra novo); o resto vira faixas
 * de palavras [de, ate] para o Claude planejar. Trilha fica se a palavra dela ficou.
 */
export function reaproveitar(lista: string, velhas: string[], novas: string[]): { manter: string; faixas: [number, number][] } {
  const mapa = mapaPalavras(velhas, novas);
  const linhas = linhasDe(lista);
  const inicios = linhas.filter((l) => !indiceDe(l).trilha).map((l) => indiceDe(l).i).sort((a, b) => a - b);
  const coberto = new Array(novas.length).fill(false);
  const manter: string[] = [];
  const troca = (l: string, i: number) => l.replace(/^(T\s+)?\[?\d+\]?/, (_, t) => `${t ?? ""}${i}`);
  for (const l of linhas) {
    const { trilha, i } = indiceDe(l);
    if (trilha) { if (mapa[i] >= 0) manter.push(troca(l, mapa[i])); continue; }
    const fim = inicios.find((x) => x > i) ?? velhas.length;
    const ok = mapa[i] >= 0 && Array.from({ length: fim - i }, (_, k) => mapa[i + k] === mapa[i] + k).every(Boolean);
    if (!ok) continue;
    manter.push(troca(l, mapa[i]));
    for (let k = 0; k < fim - i; k++) coberto[mapa[i] + k] = true;
  }
  const faixas: [number, number][] = [];
  coberto.forEach((c, k) => {
    if (c) return;
    const ult = faixas[faixas.length - 1];
    if (ult && ult[1] === k - 1) ult[1] = k; else faixas.push([k, k]);
  });
  return { manter: manter.join("\n"), faixas };
}

// ---- 5. custo previsto e trava
/** Média de US$ e tokens por ponto, lida dos custo.jsonl já medidos (resposta guardada, de 0 token, não conta). */
export function preverCusto(arquivos: string[]): Record<string, { usd: number; tokens: number; vezes: number }> {
  const soma: Record<string, { usd: number; tokens: number; vezes: number }> = {};
  for (const f of arquivos.filter(existsSync)) {
    for (const l of readFileSync(f, "utf8").split("\n").filter(Boolean)) {
      const u = JSON.parse(l);
      // resposta guardada grava zero; chamada pelo Hermes não tem US$, mas conta pelos tokens
      if (!u.custo_usd && u.ia !== "hermes") continue;
      const s = (soma[u.ponto] ??= { usd: 0, tokens: 0, vezes: 0 });
      s.usd += u.custo_usd; s.tokens += u.entrada + u.saida + u.cache_lido + u.cache_criado; s.vezes++;
    }
  }
  return Object.fromEntries(Object.entries(soma).map(([p, s]) => [p, { usd: s.usd / s.vezes, tokens: Math.round(s.tokens / s.vezes), vezes: s.vezes }]));
}

/** Todos os custo.jsonl das pastas dadas (um nível: projetos/X/custo.jsonl). */
export const historicoDeCusto = (pastas: string[]) => pastas.filter(existsSync).flatMap((p) => readdirSync(p).map((n) => join(p, n, "custo.jsonl")).filter(existsSync));

/** Envolve um chamador: antes de cada chamada, se o gasto + o previsto do ponto passa do limite, para. */
export const comTrava = (limite_usd: number, previsto: Record<string, { usd: number }>, base: Chamador, gasto = { usd: 0 }): Chamador => async (p) => {
  const prev = previsto[p.ponto]?.usd ?? 0;
  if (gasto.usd + prev > limite_usd) throw new Error(`trava de gasto: já foram US$ ${gasto.usd.toFixed(3)}, o ponto "${p.ponto}" costuma custar US$ ${prev.toFixed(3)} e o limite é US$ ${limite_usd}`);
  const r = await base(p);
  gasto.usd += r.uso.custo_usd;
  return r;
};

// ---- 6. variantes em lote
/** Cenas da abertura (as que começam antes de `ate_s`) com texto na tela: é o que muda de uma variante para outra. */
/** Texto que aparece na cena: o texto na tela ou, nas peças que levam o texto dentro (ex.: animal 3D), dados.texto. */
export const textoDa = (c: Cena) => c.texto_na_tela ?? (c.visual.tipo === "grafico" && typeof c.visual.dados?.texto === "string" ? c.visual.dados.texto : undefined);
export const cenasDaAbertura = (plano: Plano, ate_s = 6) => plano.cenas.filter((c) => c.de_s < ate_s && textoDa(c));

/** Troca os textos das cenas indicadas; o resto do plano (e o cache de render das outras cenas) fica igual. */
export const aplicarVariante = (plano: Plano, textos: Record<string, string>): Plano => ({
  ...plano,
  cenas: plano.cenas.map((c) => {
    const t = textos[c.id];
    if (!t) return c;
    return c.texto_na_tela || c.visual.tipo !== "grafico" ? { ...c, texto_na_tela: t } : ({ ...c, visual: { ...c.visual, dados: { ...c.visual.dados, texto: t } } } as Cena);
  }),
});

/** Uma chamada só para N variantes da abertura. Resposta: [{"C01":"texto",...}, ...]. */
export async function pedirVariantes(plano: Plano, n: number, chamar: Chamador, regras: string, ate_s = 6): Promise<Plano[]> {
  const abertura = cenasDaAbertura(plano, ate_s);
  if (!abertura.length) throw new Error(`nenhuma cena com texto na tela nos primeiros ${ate_s} s: não há o que variar`);
  const tarefa = `Escreva ${n} variantes do texto na tela da abertura (o gancho). Mesma fala, mesmo tamanho de texto (| = quebra de linha), ganchos diferentes entre si.\nResponda JSON: lista de ${n} objetos {"id da cena":"texto"}.\n\n${abertura.map((c) => `${c.id} | fala: ${c.fala} | texto: ${textoDa(c)}`).join("\n")}`;
  const r = await chamar({ ponto: "variantes", regras, tarefa });
  const t = r.texto;
  const lista: Record<string, string>[] = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
  const ids = new Set(abertura.map((c) => c.id));
  return lista.slice(0, n).map((v) => aplicarVariante(plano, Object.fromEntries(Object.entries(v).filter(([id]) => ids.has(id)))));
}
