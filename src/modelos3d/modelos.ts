// Modelos 3D sob demanda: o produto não leva os modelos; quando um vídeo usa um animal (campo "modelo3d" nas cenas),
// ele é baixado SÓ para aquele vídeo, na pasta do projeto (<projeto>/modelos3d/<id>.glb): nada fica guardado na
// plataforma. Na hora do render, o arquivo é copiado para graficos/public/tmp (que o render já limpa sozinho).
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface Modelo3D { id: string; tipo: "animal" | "objeto"; nomes: string[]; titulo: string; autor: string; licenca: string; fonte: string; url: string; altura?: number }
export interface Textura { diff: string; nor: string; fonte: string; autor: string; licenca: string }
const RAIZ = join(import.meta.dirname, "..", "..");
export const PASTA_MODELOS = join(RAIZ, "graficos", "public", "modelos");
const JSON_CATALOGO = JSON.parse(readFileSync(join(import.meta.dirname, "catalogo.json"), "utf8"));
export const CATALOGO: Modelo3D[] = JSON_CATALOGO.modelos;
/** Objetos desenhados em código pela peça (não baixam nada). */
export const DESENHADOS: string[] = JSON_CATALOGO.desenhados.ids;
/** Texturas CC0 do Poly Haven por cenário (só no realismo "realista"). */
export const TEXTURAS: Record<string, Textura> = JSON_CATALOGO.texturas;
export const PASTA_TEXTURAS = join(RAIZ, "graficos", "public", "texturas");
const MAX_BYTES = 25e6;

const normal = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Animal do catálogo citado no texto ("um burro no sertão" → burro); o nome mais longo ganha ("cavalo branco"). */
export function acharModelo(texto: string, catalogo = CATALOGO): Modelo3D | null {
  const t = ` ${normal(texto).replace(/[^a-z0-9 ]+/g, " ")} `;
  const achados = catalogo.flatMap((m) => m.nomes.filter((n) => t.includes(` ${normal(n)} `) || t.includes(` ${normal(n)}s `)).map((n) => ({ m, n })));
  return achados.sort((a, b) => b.n.length - a.n.length)[0]?.m ?? null;
}

/** Garante o .glb do modelo na pasta (baixa se faltar). Só aceita modelo do catálogo, CC0 e arquivo glTF de verdade. */
export async function garantirModelo(id: string, pasta = PASTA_MODELOS, baixar: typeof fetch = fetch, catalogo = CATALOGO): Promise<string> {
  const m = catalogo.find((x) => x.id === id);
  if (!m) throw new Error(`modelo 3D fora do catálogo: ${id}`);
  if (m.licenca !== "CC0 1.0") throw new Error(`modelo ${id} não é CC0`);
  const arq = join(pasta, `${id}.glb`);
  if (existsSync(arq)) return arq;
  const r = await baixar(m.url);
  if (!r.ok) throw new Error(`não consegui baixar o modelo ${id} (${r.status})`);
  const dados = Buffer.from(await r.arrayBuffer());
  if (dados.length > MAX_BYTES || dados.toString("ascii", 0, 4) !== "glTF") throw new Error(`o arquivo do modelo ${id} não é um glb válido`);
  mkdirSync(pasta, { recursive: true });
  writeFileSync(`${arq}.parcial`, dados);
  renameSync(`${arq}.parcial`, arq);
  return arq;
}

/** Garante as texturas do cenário (cor e relevo), baixando o que faltar. Só JPEG, só do catálogo. */
export async function garantirTextura(cenario: string, pasta = PASTA_TEXTURAS, baixar: typeof fetch = fetch): Promise<void> {
  const t = TEXTURAS[cenario];
  if (!t) throw new Error(`textura fora do catálogo: ${cenario}`);
  for (const [tipo, url] of [["diff", t.diff], ["nor", t.nor]] as const) {
    const arq = join(pasta, `${cenario}_${tipo}.jpg`);
    if (existsSync(arq)) continue;
    const r = await baixar(url);
    if (!r.ok) throw new Error(`não consegui baixar a textura ${cenario} (${r.status})`);
    const dados = Buffer.from(await r.arrayBuffer());
    if (dados.length > MAX_BYTES || dados[0] !== 0xff || dados[1] !== 0xd8) throw new Error(`a textura ${cenario} não é um JPEG válido`);
    mkdirSync(pasta, { recursive: true });
    writeFileSync(`${arq}.parcial`, dados);
    renameSync(`${arq}.parcial`, arq);
  }
}

/** Pasta dos modelos 3D de um vídeo (só dele; apagar o projeto apaga os modelos). */
export const pastaModelosDo = (projeto: string) => join(projeto, "modelos3d");

/** Ficha de um modelo baixado/feito para o vídeo (<projeto>/modelos3d/<id>.json). */
export interface FichaModelo { id: string; tipo: "animal" | "objeto"; nomes: string[]; titulo?: string; autor?: string; licenca?: string; /** página de onde veio */ pagina?: string; url?: string; parecido?: string; animado?: boolean; acoes?: string[]; habitat?: string; principal?: boolean }
export function lerFicha(projeto: string, id: string): FichaModelo | null {
  const arq = join(pastaModelosDo(projeto), `${id}.json`);
  return existsSync(arq) ? (JSON.parse(readFileSync(arq, "utf8")) as FichaModelo) : null;
}

/** Copia para graficos/public/tmp (nome = hash do conteúdo) e devolve o caminho que o render enxerga. */
export function publicarTmp(arquivo: string, sub = ""): string {
  const nome = createHash("sha1").update(readFileSync(arquivo)).digest("hex").slice(0, 16) + ".glb";
  const pasta = join(RAIZ, "graficos", "public", "tmp", sub);
  mkdirSync(pasta, { recursive: true });
  const destino = join(pasta, nome);
  if (!existsSync(destino)) copyFileSync(arquivo, destino);
  return `tmp/${sub ? `${sub}/` : ""}${nome}`;
}

/**
 * Garante o .glb de cada animal/objeto 3D que as cenas usam NA PASTA DO PROJETO (baixa o que faltar: do catálogo ou da
 * ficha do elenco), publica em graficos/public/tmp e põe o caminho em dados.arquivo3d / dados.arquivo_objeto3d (a
 * peça e o Blender leem dali). Sem projeto (prévias de molde), usa a pasta antiga graficos/public/modelos.
 */
export async function prepararModelos3D(cenas: { dados?: Record<string, unknown> }[], projeto: string | null, avisar: (m: string) => void = () => {}, publicar: (arq: string) => string = (a) => publicarTmp(a), baixar: typeof fetch = fetch): Promise<string[]> {
  const pasta = projeto ? pastaModelosDo(projeto) : PASTA_MODELOS;
  const usados = new Set<string>();
  const garantir = async (id: string) => {
    const arq = join(pasta, `${id}.glb`);
    if (existsSync(arq)) return arq;
    const ficha = projeto ? lerFicha(projeto, id) : null;
    const doCatalogo = CATALOGO.find((m) => m.id === id);
    if (!doCatalogo && !ficha?.url) throw new Error(`o modelo 3D "${id}" não está no elenco deste vídeo (refaça o plano)`);
    avisar(`baixando o modelo 3D: ${id}`);
    if (doCatalogo) return garantirModelo(id, pasta, baixar);
    return baixarGlb(ficha!.url!, arq, baixar);
  };
  // personagens do elenco com cor ("cervo preto") ou que usam o modelo de outro (o amigo castanho = mesmo cervo)
  const elencoArq = projeto ? join(pasta, "elenco.json") : "";
  const personagens: { id: string; modelo?: string; cor?: string }[] = elencoArq && existsSync(elencoArq) ? JSON.parse(readFileSync(elencoArq, "utf8")).personagens ?? [] : [];
  const COR: Record<string, string> = { modelo3d: "cor_animal", companheiro: "cor_companheiro" };
  for (const c of cenas) {
    const d = c.dados;
    if (!d) continue;
    for (const [campo, destino] of [["modelo3d", "arquivo3d"], ["objeto3d", "arquivo_objeto3d"], ["companheiro", "arquivo_companheiro"]] as const) {
      const id = typeof d[campo] === "string" ? (d[campo] as string) : "";
      if (!id || DESENHADOS.includes(id)) continue;
      const p = personagens.find((x) => x.id === id);
      if (p?.cor && COR[campo] && !d[COR[campo]]) d[COR[campo]] = p.cor;
      const arq = await garantir(p?.modelo ?? id);
      d[destino] = publicar(arq);
      // animal sem animação (estátua): a peça dá o movimento; o Blender não renderiza essa cena
      if (campo === "modelo3d") { if (!animacoesDoGlb(arq).length) d.estatico = true; else delete d.estatico; }
      usados.add(id);
    }
  }
  return [...usados];
}

/** Baixa um .glb (só glTF de verdade, até 25 MB) para `arq`. */
export async function baixarGlb(url: string, arq: string, baixar: typeof fetch = fetch): Promise<string> {
  const r = await baixar(url);
  if (!r.ok) throw new Error(`não consegui baixar o modelo 3D (${r.status}): ${url}`);
  const dados = Buffer.from(await r.arrayBuffer());
  if (dados.length > MAX_BYTES || dados.toString("ascii", 0, 4) !== "glTF") throw new Error(`o arquivo não é um glb válido: ${url}`);
  mkdirSync(join(arq, ".."), { recursive: true });
  writeFileSync(`${arq}.parcial`, dados);
  renameSync(`${arq}.parcial`, arq);
  return arq;
}

/** Nomes das animações de um .glb (lê só o cabeçalho JSON). */
export function animacoesDoGlb(arq: string): string[] {
  const b = readFileSync(arq);
  if (b.toString("ascii", 0, 4) !== "glTF") return [];
  const tam = b.readUInt32LE(12);
  const j = JSON.parse(b.toString("utf8", 20, 20 + tam)) as { animations?: { name?: string }[] };
  return (j.animations ?? []).map((a, i) => a.name ?? `anim${i}`);
}

/** Ação da peça → pedaço do nome da animação (o mesmo mapa da peça e do Blender). */
export const ACOES_3D: Record<string, string[]> = { andar: ["walk"], galopar: ["gallop", "run"], comer: ["eating", "eat"], parado: ["idle"], pular: ["jump"], atacar: ["attack", "punch", "headbutt"], bater: ["hammer"], sentar: ["sit"], olhar: ["look"] };
/** Ações que um modelo sabe fazer, pelos nomes das animações dele. Sem animação: só "parado". */
export function acoesDe(animacoes: string[]): string[] {
  const nomes = animacoes.map((a) => a.toLowerCase().split("|").pop()!);
  const tem = Object.entries(ACOES_3D).filter(([, ps]) => ps.some((p) => nomes.some((n) => n.includes(p)))).map(([a]) => a);
  return tem.length ? tem : ["parado"];
}

/** (antigo) Baixa para graficos/public/modelos os modelos que as props citam. Use prepararModelos3D com o projeto. */
export async function garantirModelosDe(props: unknown, avisar: (m: string) => void = () => {}, pasta = PASTA_MODELOS, baixar: typeof fetch = fetch, pastaTexturas = PASTA_TEXTURAS) {
  const texto = JSON.stringify(props);
  if ((props as { qualidade3d?: string })?.qualidade3d === "realista" && texto.includes("lv_animal3d")) {
    const cenarios = new Set([...texto.matchAll(/"cenario":"([a-z]+)"/g)].map((x) => x[1]).filter((c) => TEXTURAS[c]));
    if (!cenarios.size) cenarios.add("deserto");
    for (const c of cenarios) await garantirTextura(c, pastaTexturas, baixar);
  }
  const ids = [...new Set([...texto.matchAll(/"(?:modelo3d|objeto3d)":"([a-z0-9-]+)"/g)].map((x) => x[1]))].filter((id) => !DESENHADOS.includes(id));
  for (const id of ids) {
    if (!existsSync(join(pasta, `${id}.glb`)) && CATALOGO.some((m) => m.id === id)) {
      avisar(`baixando o modelo 3D: ${id}`);
      await garantirModelo(id, pasta, baixar);
    }
  }
  return ids;
}

/** Texturas do cenário (realismo "realista"): continuam no banco da plataforma (são do chão, não do personagem). */
export async function garantirTexturasDe(props: unknown, baixar: typeof fetch = fetch, pastaTexturas = PASTA_TEXTURAS) {
  const texto = JSON.stringify(props);
  if ((props as { qualidade3d?: string })?.qualidade3d !== "realista" || !texto.includes("lv_animal3d")) return;
  const cenarios = new Set([...texto.matchAll(/"cenario":"([a-z]+)"/g)].map((x) => x[1]).filter((c) => TEXTURAS[c]));
  if (!cenarios.size) cenarios.add("deserto");
  for (const c of cenarios) await garantirTextura(c, pastaTexturas, baixar);
}
