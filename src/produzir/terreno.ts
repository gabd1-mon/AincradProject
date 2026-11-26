// Terreno sob pedido (3D Poly): o plano pode pedir qualquer lugar ("polo_norte", "pantano"...). Se o chão ainda não
// está no banco (graficos/public/texturas), busca uma textura CC0 no Poly Haven pelas palavras do lugar, baixa e
// guarda com a cor média (para o céu, a névoa e os morros combinarem). O que já foi baixado fica: zero token depois.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PASTA = join(import.meta.dirname, "..", "..", "graficos", "public", "texturas");
const INDICE = join(PASTA, "indice.json");
// cenários desenhados que já existem (não precisam baixar nada)
export const PRONTOS = ["deserto", "sertao", "campo", "neve", "serra_da_capivara"];
// lugar que um cenário pronto já mostra bem: usa o pronto (o "pantano" baixado do Poly Haven saiu um chão preto
// listrado; o campo verde com lago é o que a pessoa aprovou para o Pantanal)
export const APELIDOS: Record<string, string> = { pantano: "campo", pantanal: "campo", brejo: "campo", varzea: "campo", alagado: "campo", pasto: "campo", fazenda: "fazenda" };
const UA = { "User-Agent": "sharingan/1.0" };

export type Terreno = { id: string; fonte: string; cor: string; busca: string };
export const lerIndice = (): Record<string, Terreno> => (existsSync(INDICE) ? JSON.parse(readFileSync(INDICE, "utf8")) : {});

// português → palavras do Poly Haven (inglês); o resto vai como está
const TRADUZ: Record<string, string> = {
  polo: "snow ice", norte: "snow ice", gelo: "ice snow", neve: "snow", artico: "snow ice", antartida: "snow ice",
  pantano: "mud swamp", lama: "mud", brejo: "mud", floresta: "forest ground leaves", mata: "forest ground", selva: "forest ground leaves",
  praia: "beach sand", areia: "sand", savana: "dry grass", cerrado: "dry grass ground", pasto: "grass", campo: "grass",
  montanha: "rock", pedra: "rock", rocha: "rock", vulcao: "volcanic rock", caverna: "rock", deserto: "sand desert",
  sertao: "cracked dry mud", seca: "cracked dry", cidade: "asphalt", rua: "asphalt", fazenda: "farm soil", estrada: "dirt road gravel",
};
export const palavrasDe = (nome: string, busca = "") =>
  [...new Set(`${nome} ${busca}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z]+/).flatMap((p) => (TRADUZ[p] ?? p).split(" ")).filter((p) => p.length > 2))];

/** Melhor textura do catálogo para as palavras: nome, tags e categorias que batem (chão primeiro). */
export function escolher(catalogo: Record<string, { name?: string; tags?: string[]; categories?: string[] }>, palavras: string[]): string | undefined {
  let melhor: [string, number] | undefined;
  for (const [id, a] of Object.entries(catalogo)) {
    const campos = [id, a.name ?? "", ...(a.tags ?? []), ...(a.categories ?? [])].join(" ").toLowerCase();
    let nota = palavras.reduce((n, p) => n + (campos.includes(p) ? (id.includes(p) ? 3 : 1) : 0), 0);
    if (!nota) continue;
    if ((a.categories ?? []).some((c) => /ground|terrain|floor|natural/.test(c))) nota += 1.5;
    if ((a.categories ?? []).some((c) => /wall|man made|plaster|brick|wood|fabric/.test(c))) nota -= 2;
    if (!melhor || nota > melhor[1]) melhor = [id, nota];
  }
  return melhor?.[0];
}

const corMedia = (arq: string) => {
  // 1 pixel com a média da imagem
  const px = execFileSync("ffmpeg", ["-v", "error", "-i", arq, "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { windowsHide: true });
  return `#${[...px.subarray(0, 3)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
};

/** Garante o chão do cenário no banco; devolve o terreno (ou undefined se é um cenário pronto ou não achou nada). */
export async function garantirTerreno(nome: string, busca = ""): Promise<Terreno | undefined> {
  if (PRONTOS.includes(nome)) return undefined;
  const indice = lerIndice();
  if (indice[nome] && existsSync(join(PASTA, `${nome}_diff.jpg`))) return indice[nome];
  const palavras = palavrasDe(nome, busca);
  const catalogo = await (await fetch("https://api.polyhaven.com/assets?t=textures", { headers: UA })).json();
  const id = escolher(catalogo, palavras);
  if (!id) return undefined;
  const arquivos = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA })).json();
  mkdirSync(PASTA, { recursive: true });
  for (const [mapa, saida] of [["Diffuse", "diff"], ["nor_gl", "nor"]] as const) {
    const url = arquivos[mapa]?.["1k"]?.jpg?.url;
    if (!url) throw new Error(`textura ${id} sem ${mapa}`);
    writeFileSync(join(PASTA, `${nome}_${saida}.jpg`), Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer()));
  }
  const t: Terreno = { id, fonte: `https://polyhaven.com/a/${id} (CC0)`, cor: corMedia(join(PASTA, `${nome}_diff.jpg`)), busca: palavras.join(" ") };
  writeFileSync(INDICE, JSON.stringify({ ...lerIndice(), [nome]: t }, null, 2));
  return t;
}

/** Depois do plano: baixa o chão de cada cenário novo e põe a cor dele nos dados da cena (cor_chao). */
type Visual = { modelo?: string; dados?: Record<string, unknown> };
export async function terrenosDoPlano(cenas: { visual?: unknown }[]): Promise<string[]> {
  const novos: string[] = [];
  for (const cena of cenas) {
    const c = (cena.visual ?? cena) as Visual;
    const d = c.dados;
    if (c.modelo !== "lv_animal3d" || !d || typeof d.cenario !== "string") continue;
    const lido = d.cenario.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_");
    const nome = APELIDOS[lido] ?? lido;
    d.cenario = nome;
    if (APELIDOS[lido]) { delete d.cor_chao; delete d.terreno_busca; continue; }
    const t = await garantirTerreno(nome, typeof d.terreno_busca === "string" ? d.terreno_busca : "").catch(() => undefined);
    if (t) { d.cor_chao = t.cor; if (!novos.includes(nome)) novos.push(nome); }
    else if (!PRONTOS.includes(nome)) d.cenario = "deserto";
  }
  return novos;
}
