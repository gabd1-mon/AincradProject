// Elenco 3D do vídeo: o bicho principal (o "você" da fala) e os bichos/objetos que a fala cita. Cada um vira um modelo
// achado e baixado SÓ para este vídeo, na pasta dele (<projeto>/modelos3d): nada fica guardado na plataforma.
// Ordem: modelo que já está na pasta do vídeo (ex.: feito sob medida) → objeto desenhado em código → catálogo → busca na
// internet (Poly Pizza), com a IA olhando as miniaturas e escolhendo o bicho certo ou um PARECIDO de verdade (nunca
// outro bicho: gato no lugar de macaco foi o erro que criou esta etapa).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../ferramentas.ts";
import type { Chamador, Uso } from "../produzir/claude.ts";
import { CATALOGO, DESENHADOS, acharModelo, acoesDe, animacoesDoGlb, baixarGlb, pastaModelosDo, type FichaModelo } from "./modelos.ts";

/** cor: pelagem/cor do personagem quando a fala distingue (cervo preto); modelo_de: usa o modelo de outro personagem (o amigo castanho é o mesmo cervo). */
export interface Personagem { id: string; tipo: "animal" | "objeto"; principal?: boolean; nomes: string[]; busca: string[]; habitat?: string; cor?: string; modelo_de?: string }
/** Personagem resolvido: de onde veio o modelo e o que ele sabe fazer. modelo = id do .glb quando é o de outro personagem. */
export interface Escalado extends FichaModelo { fonte: "projeto" | "desenhado" | "catalogo" | "busca"; cor?: string; modelo?: string }
export interface Elenco { chave: string; personagens: Escalado[]; faltando: string[] }

const json = (o: unknown) => JSON.stringify(o, null, 1);
export const normal = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const slug = (t: string) => normal(t).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "modelo";
/** Pega o 1º JSON da resposta da IA. */
const extrair = (t: string) => JSON.parse(t.slice(t.search(/[[{]/), Math.max(t.lastIndexOf("}"), t.lastIndexOf("]")) + 1));

/** Objetos que a peça desenha em código (sem baixar nada) e as palavras da fala que os chamam. */
export const DESENHO_NOMES: Record<string, RegExp> = {
  pedra: /\bpedr|\brocha|seixo/, castanha: /castanh|\bnoz\b|nozes|coquinho|semente/, tronco: /tronco|\btora\b|madeira|bigorna/,
  ferramentas: /ferrament|machad|lasca/, lampada: /lampad|ideia/, livro: /\blivro|estud/, coroa: /\bcoroa|\brei\b|rainha/, ampulheta: /ampulheta/, capelo: /capelo|formatura|diploma/,
  panela: /panela/, fogo: /\bfogo|chama|fogueira/, gota: /\bgota|agua\b/, coracao: /coracao/, sol: /\bsol\b/,
};

export function pedidoElenco(fala: string): string {
  return [
    "Leia a fala inteira e monte o ELENCO 3D do vídeo: o bicho principal (quem a fala chama de \"você\" ou de quem ela fala o tempo todo) e cada outro bicho ou objeto CONCRETO que a fala cita e que dá para mostrar na tela (ex.: pedra, castanha, tronco, cobra, cavalo). Não liste ideias abstratas (inteligência, tradição) nem partes do corpo.",
    "Responda só JSON: {\"personagens\":[{\"id\":\"macaco-prego\",\"tipo\":\"animal\",\"principal\":true,\"nomes\":[\"macaco\",\"macaco-prego\",\"macaco prego\"],\"busca\":[\"capuchin monkey\",\"capuchin\",\"monkey\"],\"habitat\":\"sertao\"},{\"id\":\"pedra\",\"tipo\":\"objeto\",\"nomes\":[\"pedra\",\"pedras\"],\"busca\":[\"rock\",\"stone\"]}]}",
    "- id: o nome do bicho/objeto em português, minúsculo, com hífen (macaco-prego, onca-pintada, tronco).",
    "- nomes: as palavras EXATAS da fala que se referem a ele (singular e plural, com e sem hífen).",
    "- busca: 2 a 4 termos em INGLÊS para achar o modelo 3D, do mais exato (a espécie) ao mais genérico (a família).",
    "- habitat (só no principal): o lugar real onde a fala põe o bicho, como cenário 3D: deserto, sertao (caatinga seca do Nordeste, inclusive Serra da Capivara), campo, fazenda, neve, ou outro lugar em 1 palavra (floresta, praia, savana, pantano, montanha).",
    "- Exatamente 1 personagem com principal=true (o bicho do vídeo).",
    "- cor (opcional): quando a fala diz a cor ou a pelagem de um personagem (cervo PRETO, onça branca), \"cor\" em hex. Preto vira um tom bem escuro mas que ainda se vê no vídeo (#3A322E, nunca #000000); branco vira #EDEAE4.",
    "- Dois personagens do MESMO bicho que a fala separa (o cervo preto e o amigo castanho; a mãe e o filhote): um personagem para cada, com id próprio (cervo-preto, cervo-amigo), e o segundo com \"modelo_de\": \"<id do primeiro>\" (usa o mesmo modelo 3D, com a cor dele). Ex.: {\"id\":\"cervo-amigo\",\"tipo\":\"animal\",\"modelo_de\":\"cervo-preto\",\"nomes\":[\"amigo\",\"seu amigo\"],\"busca\":[]}.",
    "",
    "FALA:",
    fala,
  ].join("\n");
}

/** Lê e limpa a resposta da IA. */
export function lerPersonagens(resposta: unknown): Personagem[] {
  const lista = (Array.isArray(resposta) ? resposta : (resposta as { personagens?: unknown[] })?.personagens ?? []) as Partial<Personagem>[];
  const vistos = new Set<string>();
  const ps = lista
    .filter((p) => p && typeof p.id === "string")
    .map((p) => ({
      id: slug(p.id!), tipo: p.tipo === "objeto" ? ("objeto" as const) : ("animal" as const), principal: p.principal === true,
      nomes: [...new Set([p.id!, ...(Array.isArray(p.nomes) ? p.nomes : [])].map((n) => normal(String(n)).trim()).filter(Boolean))],
      busca: (Array.isArray(p.busca) ? p.busca : []).map(String).filter(Boolean).slice(0, 4),
      habitat: typeof p.habitat === "string" ? slug(p.habitat).replace(/-/g, "_") : undefined,
      // preto puro some no vídeo: escurece só até um tom que ainda mostra o bicho
      cor: typeof p.cor === "string" && /^#[0-9a-f]{6}$/i.test(p.cor) ? (/^#0{6}$/.test(p.cor) ? "#3A322E" : p.cor.toUpperCase()) : undefined,
      modelo_de: typeof p.modelo_de === "string" && p.modelo_de.trim() ? slug(p.modelo_de) : undefined,
    }))
    .filter((p) => !vistos.has(p.id) && vistos.add(p.id));
  if (!ps.some((p) => p.principal)) { const a = ps.find((p) => p.tipo === "animal"); if (a) a.principal = true; }
  return ps;
}

// ---------- busca na internet (Poly Pizza: modelos CC0 e CC-BY, a página de busca não pede chave)
export interface Candidato { pagina: string; titulo: string; autor: string; miniatura?: string; licenca?: string; url?: string; arquivo?: string; animacoes?: string[] }
const UA = { "User-Agent": "Mozilla/5.0 (AINCRAD)" };

export async function buscarPolyPizza(termo: string, baixar: typeof fetch = fetch): Promise<Candidato[]> {
  const r = await baixar(`https://poly.pizza/search/${encodeURIComponent(termo)}`, { headers: UA });
  if (!r.ok) return [];
  const html = await r.text();
  const out: Candidato[] = [];
  // cada cartão: <a href="/m/ID"> ... <img src="...webp" ... alt="TÍTULO"> ... href="/u/AUTOR"
  for (const pedaco of html.split('<a href="/m/').slice(1)) {
    const id = /^([A-Za-z0-9_-]+)"/.exec(pedaco)?.[1];
    const img = /<img src="(https:\/\/static\.poly\.pizza\/[^"]+\.webp)"[^>]*alt="([^"]*)"/.exec(pedaco);
    if (!id || !img || out.some((c) => c.pagina === id)) continue;
    const autor = /href="\/u\/([^"]+)"/.exec(html.slice(html.indexOf(`href="/m/${id}">`)))?.[1] ?? "";
    out.push({ pagina: id, titulo: decodeURIComponent(img[2]).replace(/&amp;/g, "&"), autor: decodeURIComponent(autor), miniatura: img[1] });
  }
  return out;
}

/** Licença e arquivo .glb da página do modelo. */
export async function fichaPolyPizza(pagina: string, baixar: typeof fetch = fetch): Promise<{ licenca: string; url: string | null }> {
  const r = await baixar(`https://poly.pizza/m/${pagina}`, { headers: UA });
  if (!r.ok) return { licenca: "?", url: null };
  const s = await r.text();
  const licenca = s.includes("CC0 1.0") ? "CC0 1.0" : s.includes("CC-BY 3.0") ? "CC-BY 3.0" : s.includes("CC-BY 4.0") ? "CC-BY 4.0" : "?";
  return { licenca, url: /https:\/\/static\.poly\.pizza\/[A-Za-z0-9%/._-]+\.glb/.exec(s)?.[0] ?? null };
}

/** Folha com as miniaturas numeradas (1, 2, 3...) para a IA olhar. */
async function folhaDeMiniaturas(cands: Candidato[], pasta: string, baixar: typeof fetch): Promise<string | null> {
  const fonte = existsSync("C:/Windows/Fonts/arialbd.ttf") ? "fontfile='C\\:/Windows/Fonts/arialbd.ttf':" : "";
  let n = 0;
  for (const [i, c] of cands.entries()) {
    if (!c.miniatura) continue;
    const r = await baixar(c.miniatura, { headers: UA }).catch(() => null);
    if (!r?.ok) continue;
    const webp = join(pasta, `m${i + 1}.webp`);
    writeFileSync(webp, Buffer.from(await r.arrayBuffer()));
    await rodar("ffmpeg", ["-v", "error", "-y", "-i", webp, "-vf", `scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2:color=white,drawtext=${fonte}text='${i + 1}':x=10:y=8:fontsize=44:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=6`, join(pasta, `q_${String(n).padStart(3, "0")}.jpg`)]).catch(() => null);
    if (existsSync(join(pasta, `q_${String(n).padStart(3, "0")}.jpg`))) n++;
  }
  if (!n) return null;
  const folha = join(pasta, "folha.jpg");
  const col = Math.min(4, n);
  await rodar("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", join(pasta, "q_%03d.jpg"), "-vf", `tile=${col}x${Math.ceil(n / col)}:padding=6:color=black`, "-frames:v", "1", "-q:v", "3", folha]);
  return existsSync(folha) ? folha : null;
}

const ordemLicenca = (l?: string) => (l === "CC0 1.0" ? 0 : l?.startsWith("CC-BY") ? 1 : 9);

/** Acha, mostra para a IA e baixa o modelo de um personagem. null = nada serve. */
async function buscarNaInternet(p: Personagem, principal: Personagem | undefined, projeto: string, chamar: Chamador, regras: string, usos: Record<string, Uso>, avisar: (m: string) => void, baixar: typeof fetch): Promise<Escalado | null> {
  const termos = p.busca.length ? p.busca : [p.id.replace(/-/g, " ")];
  const achados: Candidato[] = [];
  for (const termo of termos.slice(0, 3)) for (const c of (await buscarPolyPizza(termo, baixar).catch(() => [])).slice(0, 8)) if (!achados.some((x) => x.pagina === c.pagina)) achados.push(c);
  if (!achados.length) return null;
  const pasta = join(pastaModelosDo(projeto), "_candidatos", p.id);
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  // licença e animações dos 8 primeiros (baixa o .glb; os que não forem escolhidos são apagados no fim)
  const cands: Candidato[] = [];
  for (const c of achados.slice(0, 10)) {
    if (cands.length >= 8) break;
    const f = await fichaPolyPizza(c.pagina, baixar).catch(() => null);
    if (!f?.url || ordemLicenca(f.licenca) > 1) continue;
    const arq = join(pasta, `${c.pagina}.glb`);
    try { await baixarGlb(f.url, arq, baixar); } catch { continue; }
    cands.push({ ...c, licenca: f.licenca, url: f.url, arquivo: arq, animacoes: animacoesDoGlb(arq) });
  }
  if (!cands.length) return null;
  const folha = await folhaDeMiniaturas(cands, pasta, baixar);
  const lista = cands.map((c, i) => `${i + 1}. "${c.titulo}" de ${c.autor} (${c.licenca}) — ${c.animacoes!.length ? `ANIMADO (${acoesDe(c.animacoes!).join(", ")})` : "sem animação (estátua)"}`).join("\n");
  const catalogo = p.tipo === "animal" ? `\nTambém dá para usar um animal do catálogo da plataforma (todos animados, low-poly): ${CATALOGO.filter((m) => m.tipo === "animal").map((m) => m.id).join(", ")} — escreva "catalogo:<id>".` : "";
  const tarefa = [
    `O vídeo é sobre: ${principal ? `${principal.id} (na fala: ${principal.nomes.join(", ")})` : p.id}.`,
    `Escolha o modelo 3D de "${p.id}" (${p.tipo}; a fala chama de: ${p.nomes.join(", ")}).`,
    folha ? `A imagem ${folha} mostra a miniatura de cada candidato, com o número no canto: OLHE a imagem antes de escolher.` : "(sem miniaturas)",
    "CANDIDATOS:",
    lista + catalogo,
    "",
    "Prioridade: (1) o bicho/objeto EXATO; (2) um PARECIDO de verdade (mesma família e mesma forma, ex.: chimpanzé no lugar de macaco-prego, onça no lugar de gato-do-mato); (3) nenhum. NUNCA um bicho de outro tipo (gato, cachorro ou burro no lugar de macaco). Entre os que servem: animado vence estátua; realista ou low-poly bonito vence desenho, brinquedo, personagem de jogo ou monstro.",
    'Responda só JSON: {"escolha": <número> | "catalogo:<id>" | null, "parecido": "" ou "<o que o modelo é, se não for o exato>", "motivo": "<curto>"}',
  ].join("\n");
  const r = await chamar({ ponto: `elenco_${p.id}`, regras, tarefa, ler: folha ? [pasta] : undefined, imagem: folha ?? undefined });
  usos[`elenco_${p.id}`] = r.uso;
  let e: { escolha?: unknown; parecido?: string; motivo?: string };
  try { e = extrair(r.texto); } catch { e = {}; }
  const fim = (x: Escalado | null) => { rmSync(join(pastaModelosDo(projeto), "_candidatos"), { recursive: true, force: true }); return x; };
  if (typeof e.escolha === "string" && e.escolha.startsWith("catalogo:")) {
    const m = CATALOGO.find((x) => x.id === String(e.escolha).slice(9));
    if (m) return fim(await doCatalogo(m.id, p, projeto, baixar, e.parecido));
  }
  const n = Number(e.escolha);
  const c = Number.isInteger(n) && n >= 1 && n <= cands.length ? cands[n - 1] : null;
  if (!c) { avisar(`elenco: nenhum modelo serve para "${p.id}" (${e.motivo ?? "sem motivo"})`); return fim(null); }
  const destino = join(pastaModelosDo(projeto), `${p.id}.glb`);
  renameSync(c.arquivo!, destino);
  avisar(`elenco: ${p.id} → "${c.titulo}" de ${c.autor} (${c.licenca})${e.parecido ? ` — parecido: ${e.parecido}` : ""}`);
  return fim({ id: p.id, tipo: p.tipo, principal: p.principal, nomes: p.nomes, habitat: p.habitat, fonte: "busca", titulo: c.titulo, autor: c.autor, licenca: c.licenca, pagina: `https://poly.pizza/m/${c.pagina}`, url: c.url, parecido: e.parecido || undefined, animado: c.animacoes!.length > 0, acoes: acoesDe(c.animacoes!) });
}

async function doCatalogo(idCatalogo: string, p: Personagem, projeto: string, baixar: typeof fetch, parecido?: string): Promise<Escalado> {
  const m = CATALOGO.find((x) => x.id === idCatalogo)!;
  const arq = join(pastaModelosDo(projeto), `${m.id}.glb`);
  if (!existsSync(arq)) await baixarGlb(m.url, arq, baixar);
  return { id: m.id, tipo: p.tipo, principal: p.principal, nomes: [...new Set([...p.nomes, ...m.nomes])], habitat: p.habitat, fonte: "catalogo", titulo: m.titulo, autor: m.autor, licenca: m.licenca, pagina: m.fonte, url: m.url, parecido: parecido || undefined, animado: true, acoes: acoesDe(animacoesDoGlb(arq)) };
}

/** Modelos que já estão na pasta do vídeo (com ficha .json): feitos sob medida ou escolhidos antes. */
function fichasDoProjeto(projeto: string): FichaModelo[] {
  const pasta = pastaModelosDo(projeto);
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta).filter((f) => f.endsWith(".json") && f !== "elenco.json" && existsSync(join(pasta, f.replace(/\.json$/, ".glb"))))
    .map((f) => { try { return JSON.parse(readFileSync(join(pasta, f), "utf8")) as FichaModelo; } catch { return null; } })
    .filter((x): x is FichaModelo => !!x?.id);
}

/**
 * Resolve o elenco: cada personagem ganha um modelo (ou um desenho em código). Grava <projeto>/modelos3d/<id>.json
 * (ficha), elenco.json e creditos.txt (modelos CC-BY pedem crédito na descrição do vídeo).
 */
export async function resolverElenco(projeto: string, personagens: Personagem[], chamar: Chamador, regras: string, usos: Record<string, Uso>, avisar: (m: string) => void = () => {}, baixar: typeof fetch = fetch): Promise<Elenco> {
  const pasta = pastaModelosDo(projeto);
  mkdirSync(pasta, { recursive: true });
  const principal = personagens.find((p) => p.principal);
  const prontos = fichasDoProjeto(projeto);
  const saida: Escalado[] = [];
  const faltando: string[] = [];
  // personagem da fala → modelo escolhido (o que usa o modelo de outro acha o dele aqui)
  const resolvidos = new Map<string, Escalado>();
  const poe = (p: Personagem, e: Escalado) => {
    const x = p.cor ? { ...e, cor: p.cor } : e;
    saida.push(x);
    resolvidos.set(p.id, x);
  };
  // quem tem modelo próprio primeiro; depois quem usa o modelo de outro (o amigo castanho usa o cervo do principal)
  for (const p of [...personagens.filter((x) => !x.modelo_de), ...personagens.filter((x) => x.modelo_de)]) {
    const base = p.modelo_de ? resolvidos.get(p.modelo_de) : undefined;
    if (base) {
      poe(p, { ...base, id: p.id, principal: p.principal, nomes: p.nomes, habitat: p.habitat ?? base.habitat, cor: undefined, modelo: base.modelo ?? base.id });
      continue;
    }
    const casa = (nomes: string[]) => nomes.some((n) => p.nomes.includes(normal(n)) || n === p.id);
    // 1. já está na pasta do vídeo (ex.: modelo feito sob medida)
    const pronto = prontos.find((f) => f.id === p.id || casa(f.nomes ?? []));
    if (pronto) {
      const arq = join(pasta, `${pronto.id}.glb`);
      const anims = animacoesDoGlb(arq);
      poe(p, { ...pronto, tipo: pronto.tipo ?? p.tipo, principal: p.principal, nomes: [...new Set([...(pronto.nomes ?? []), ...p.nomes])], habitat: p.habitat ?? pronto.habitat, fonte: "projeto", animado: anims.length > 0, acoes: acoesDe(anims) });
      continue;
    }
    // 2. objeto que a peça desenha em código
    if (p.tipo === "objeto") {
      const d = DESENHADOS.find((id) => id === p.id || DESENHO_NOMES[id]?.test(` ${p.nomes.join(" ")} `));
      if (d) { poe(p, { id: d, tipo: "objeto", nomes: p.nomes, fonte: "desenhado" }); continue; }
    }
    // 3. catálogo (pelo nome)
    const m = acharModelo(p.nomes.join(" | ")) ?? CATALOGO.find((x) => x.id === p.id);
    if (m && m.tipo === p.tipo) { poe(p, await doCatalogo(m.id, p, projeto, baixar)); continue; }
    // 4. internet, com a IA olhando
    avisar(`elenco: procurando modelo 3D de "${p.id}" na internet`);
    const achado = await buscarNaInternet(p, principal, projeto, chamar, regras, usos, avisar, baixar).catch((e) => { avisar(`elenco: busca de "${p.id}" falhou (${(e as Error).message})`); return null; });
    rmSync(join(pasta, "_candidatos"), { recursive: true, force: true });
    if (achado) poe(p, achado);
    else faltando.push(p.id);
  }
  // fichas no disco (a montagem acha o arquivo e os créditos por elas); quem usa o modelo de outro não tem ficha própria
  for (const e of saida) if (e.fonte !== "desenhado" && !e.modelo) writeFileSync(join(pasta, `${e.id}.json`), json(e));
  const chave = createHash("sha256").update(JSON.stringify(personagens)).digest("hex").slice(0, 16);
  const elenco: Elenco = { chave, personagens: saida, faltando };
  writeFileSync(join(pasta, "elenco.json"), json(elenco));
  const creditos = saida.filter((e) => !e.modelo && e.licenca && e.licenca !== "CC0 1.0").map((e) => `- "${e.titulo}" por ${e.autor} (${e.licenca})${e.pagina ? ` — ${e.pagina}` : ""}`);
  if (creditos.length) writeFileSync(join(projeto, "creditos.txt"), `Modelos 3D (coloque na descrição do vídeo):\n${creditos.join("\n")}\n`);
  else rmSync(join(projeto, "creditos.txt"), { force: true });
  return elenco;
}

/** Bloco do pedido do plano: quem é quem, o que cada um sabe fazer e onde. */
export function elencoNoPedido(el: Elenco): string {
  const l = el.personagens.map((e) => {
    const quem = e.tipo === "animal" ? (e.principal ? "BICHO DO VÍDEO" : "outro bicho (só na cena que a fala cita)") : "objeto (objeto3d, só na cena que a fala cita)";
    const sabe = e.tipo === "animal" ? ` — ações: ${(e.acoes ?? ["parado"]).join("|")}${e.animado === false ? " (modelo sem animação: use parado)" : ""}` : "";
    const cor = e.cor ? ` — COR ${e.cor} (a peça já pinta; é assim em TODA cena dele)` : e.modelo ? " — cor normal do modelo" : "";
    return `- "${e.id}" = ${quem}; na fala: ${e.nomes.join(", ")}${e.parecido ? ` (o modelo é um ${e.parecido}, parecido)` : ""}${sabe}${cor}${e.habitat ? ` — lugar: ${e.habitat}` : ""}`;
  });
  if (el.personagens.filter((e) => e.tipo === "animal").length > 1) l.push("- Dois personagens na mesma cena (comparação, \"os dois\", o amigo junto): modelo3d = um, companheiro = o outro (lado a lado, camera dupla).");
  if (el.faltando.length) l.push(`- sem modelo 3D (mostre com rótulo/texto, nunca com outro bicho): ${el.faltando.join(", ")}`);
  return `ELENCO 3D (use SÓ estes ids em modelo3d/objeto3d; o bicho do vídeo em todas as cenas com animal):\n${l.join("\n")}`;
}

/** Valores aceitos nos dados da peça, pelo elenco. */
export function idsDoElenco(el: Elenco | null): { animais: string[]; objetos: string[]; principal?: string } {
  if (!el) return { animais: CATALOGO.filter((m) => m.tipo === "animal").map((m) => m.id), objetos: [...CATALOGO.filter((m) => m.tipo === "objeto").map((m) => m.id), ...DESENHADOS] };
  return {
    animais: el.personagens.filter((e) => e.tipo === "animal").map((e) => e.id),
    objetos: [...new Set([...el.personagens.filter((e) => e.tipo === "objeto").map((e) => e.id), ...DESENHADOS, ...CATALOGO.filter((m) => m.tipo === "objeto").map((m) => m.id)])],
    principal: el.personagens.find((e) => e.principal)?.id,
  };
}

export function lerElenco(projeto: string): Elenco | null {
  const arq = join(pastaModelosDo(projeto), "elenco.json");
  return existsSync(arq) ? (JSON.parse(readFileSync(arq, "utf8")) as Elenco) : null;
}

/** Faz (ou reaproveita) o elenco do projeto: 1 decisão da IA para listar + 1 por personagem que precisar de busca. */
export async function elencoDoVideo(projeto: string, fala: string, chamar: Chamador, regras: string, usos: Record<string, Uso>, avisar: (m: string) => void, novo = false, baixar: typeof fetch = fetch): Promise<Elenco> {
  const chaveFala = createHash("sha256").update(fala).digest("hex").slice(0, 16);
  const velho = lerElenco(projeto);
  // versao 2: personagens com cor e modelo de outro (elenco antigo é refeito uma vez)
  if (!novo && velho && (velho as { fala?: string }).fala === chaveFala && (velho as { versao?: number }).versao === 2 && velho.personagens.length) return velho;
  const r = await chamar({ ponto: "elenco", regras, tarefa: pedidoElenco(fala) });
  usos.elenco = r.uso;
  const personagens = lerPersonagens(extrair(r.texto));
  if (!personagens.length) throw new Error("a IA não achou nenhum bicho na fala (elenco vazio)");
  avisar(`elenco: ${personagens.map((p) => `${p.id}${p.principal ? " (principal)" : ""}`).join(", ")}`);
  const el = await resolverElenco(projeto, personagens, chamar, regras, usos, avisar, baixar);
  const principal = el.personagens.find((e) => e.principal);
  if (!principal) throw new Error(`não achei modelo 3D para o bicho do vídeo (${personagens.find((p) => p.principal)?.id}) nem um parecido. Ponha um .glb em ${pastaModelosDo(projeto)} e rode de novo.`);
  writeFileSync(join(pastaModelosDo(projeto), "elenco.json"), json({ ...el, fala: chaveFala, versao: 2 }));
  return el;
}

/** Seção do briefing: quem é cada personagem, de onde veio o modelo e o crédito que vai na descrição. */
export function elencoNoBriefing(el: Elenco): string {
  const origem: Record<string, string> = { projeto: "modelo da pasta do vídeo", desenhado: "desenhado em código", catalogo: "catálogo da plataforma", busca: "achado na internet" };
  const l = el.personagens.map((e) => `- **${e.id}**${e.principal ? " (bicho do vídeo)" : ""}${e.cor ? ` (cor ${e.cor})` : ""}${e.modelo ? ` (mesmo modelo de ${e.modelo})` : ""}: ${origem[e.fonte] ?? e.fonte}${e.titulo ? ` — "${e.titulo}" de ${e.autor} (${e.licenca})` : ""}${e.parecido ? ` — é um ${e.parecido} (parecido)` : ""}${e.tipo === "animal" ? ` — ${e.animado === false ? "sem animação (a peça dá o movimento)" : `ações: ${(e.acoes ?? []).join(", ")}`}` : ""}`);
  if (el.faltando.length) l.push(`- sem modelo 3D: ${el.faltando.join(", ")} (aparece só como rótulo/texto)`);
  const cred = el.personagens.filter((e) => e.licenca && e.licenca !== "CC0 1.0").map((e) => `"${e.titulo}" por ${e.autor} (${e.licenca})${e.pagina ? ` ${e.pagina}` : ""}`);
  return `## Elenco 3D\n\n${l.join("\n")}${cred.length ? `\n\n**Créditos (cole na descrição do vídeo):** ${cred.join("; ")}` : ""}\n`;
}
