// Cérebro do AINCRAD: a inteligência que evolui (o mesmo princípio do Hermes/Genie: cada correção vira uma regra
// escrita, com a origem e a data, no lugar onde ela vai ser lida da próxima vez).
// Camadas (de baixo para cima, a de cima vence):
//   1) cerebro-base/regras.md  — vem no zip: o que todo AINCRAD já sabe (regras gerais validadas)
//   2) <projetos>/_cerebro/aprendidas.md — o que ESTE PC aprendeu: pedidos da pessoa ("sempre/nunca"), correções no
//      editor, desempenho no YouTube, e as lições do revisor e do estagiário (<projetos>/_estagiario)
//   3) <projetos>/_cerebro/ajustes.json — padrões que o próprio AINCRAD mudou (ex.: volume da música), com histórico e desfazer
// Economia de tokens: cada agente recebe SÓ as seções dele (roteamento), com teto de tamanho; aprender com a edição e
// com o YouTube é conta feita pelo PC (zero tokens).
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pastaProjetos } from "../config.ts";
import { aprendizados } from "../cortes/estagiario.ts";

const RAIZ = resolve(import.meta.dirname, "..", "..");
export const pastaCerebro = () => join(pastaProjetos(), "_cerebro");
const arqBase = () => join(RAIZ, "cerebro-base", "regras.md");
const arqAprendidas = () => join(pastaCerebro(), "aprendidas.md");
const arqAjustes = () => join(pastaCerebro(), "ajustes.json");
const arqHistorico = () => join(pastaCerebro(), "historico.jsonl");
const arqContadores = () => join(pastaCerebro(), "contadores.json");
const arqDesempenho = () => join(pastaCerebro(), "desempenho.json");

export const SECOES = ["Geral", "Roteiro", "Edição", "Revisão", "Postagem", "Vídeos narrados"] as const;
export type Secao = (typeof SECOES)[number];
export type Agente = "roteirista" | "diretor" | "revisor" | "postagem" | "narrado" | "roteiro";
/** Roteamento: a fatia do cérebro que cada agente lê (menos tokens, nada fora do assunto dele). */
const FATIA: Record<Agente, Secao[]> = {
  roteirista: ["Geral", "Roteiro"],
  diretor: ["Edição"],
  revisor: ["Revisão", "Roteiro", "Edição"],
  postagem: ["Postagem"],
  narrado: ["Geral", "Vídeos narrados", "Roteiro"],
  roteiro: ["Roteiro", "Vídeos narrados"],
};
/** No máximo tantas regras aprendidas por seção (as mais novas ficam): o cérebro condensa em vez de inchar. */
const TETO_SECAO = 14;

const ler = (f: string) => { try { return readFileSync(f, "utf8"); } catch { return ""; } };
const lerJson = <T>(f: string, padrao: T): T => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return padrao; } };
const gravarJson = (f: string, d: unknown) => { mkdirSync(pastaCerebro(), { recursive: true }); writeFileSync(f, JSON.stringify(d, null, 1)); };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)\s*$/, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Um .md com "## Seção" → as linhas "- ..." de cada seção. */
export function secoesDe(md: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  let atual = "Geral";
  for (const l of md.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(l);
    if (h) { atual = h[1]; continue; }
    const r = /^\s*-\s+(.+)$/.exec(l);
    if (r) (out[atual] ??= []).push(r[1].trim());
  }
  return out;
}
const mdDe = (s: Record<string, string[]>) => SECOES.filter((k) => s[k]?.length).map((k) => `## ${k}\n${s[k].map((x) => `- ${x}`).join("\n")}`).join("\n\n") + "\n";

/** A fatia do cérebro para um agente: base + aprendidas (que vencem) + lições do revisor/estagiário, com teto. */
export function cerebroPara(agente: Agente, max = 2200): string {
  const base = secoesDe(ler(arqBase())), apr = secoesDe(ler(arqAprendidas()));
  const partes: string[] = [];
  for (const s of FATIA[agente]) {
    const linhas = [...(apr[s] ?? []).map((x) => `${x} [aprendido]`), ...(base[s] ?? [])];
    if (linhas.length) partes.push(`${s.toUpperCase()}:\n${linhas.map((x) => `- ${x}`).join("\n")}`);
  }
  // o que o estagiário viu nos virais e os erros que o revisor pegou (só para quem decide conteúdo e edição)
  const extra = ["roteirista", "diretor", "narrado"].includes(agente) ? aprendizados(Math.round(max * 0.35)) : "";
  const corpo = partes.join("\n");
  return [corpo.slice(0, max - extra.length), extra].filter(Boolean).join("\n");
}

/** Em que seção uma regra solta entra, pelo assunto dela. */
export function secaoDe(texto: string): Secao {
  const t = norm(texto);
  if (/titulo|postar|posta|descricao|hashtag|thumb/.test(t)) return "Postagem";
  if (/legenda|musica|som|camera|zoom|corte seco|b roll|broll|layout|molde|transicao|tela|enquadr|fonte|cor |volume/.test(t)) return "Edição";
  if (/revis|nota/.test(t)) return "Revisão";
  if (/narra|narrado|voz/.test(t)) return "Vídeos narrados";
  if (/gancho|historia|contexto|duracao|segundos|curto|longo|fim|comeco|momento|headline/.test(t)) return "Roteiro";
  return "Geral";
}

function historico(evento: Record<string, unknown>) {
  mkdirSync(pastaCerebro(), { recursive: true });
  appendFileSync(arqHistorico(), JSON.stringify({ em: new Date().toISOString(), ...evento }) + "\n");
}
export function lerHistorico(n = 40): Record<string, any>[] {
  return ler(arqHistorico()).split(/\r?\n/).filter(Boolean).slice(-n).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean).reverse();
}

/** Ensina uma regra ao cérebro (sem repetir; teto por seção). Devolve false se já sabia. */
export function ensinar(texto: string, origem: "pedido" | "edição" | "youtube" | "revisor" | "chat" | "manual", secao?: Secao): boolean {
  const t = texto.replace(/\s+/g, " ").trim().slice(0, 240);
  if (t.length < 8) return false;
  const s = secoesDe(ler(arqAprendidas())), sec = secao ?? secaoDe(t);
  if (Object.values(s).flat().some((x) => norm(x) === norm(t))) return false;
  const data = new Date().toLocaleDateString("pt-BR");
  s[sec] = [...(s[sec] ?? []), `${t} (${origem}, ${data})`].slice(-TETO_SECAO);
  mkdirSync(pastaCerebro(), { recursive: true });
  writeFileSync(arqAprendidas(), `# O que este AINCRAD aprendeu\n\n${mdDe(s)}`, "utf8");
  historico({ tipo: "regra", secao: sec, texto: t, origem });
  return true;
}
export function esquecer(texto: string): boolean {
  const s = secoesDe(ler(arqAprendidas()));
  let achou = false;
  for (const k of Object.keys(s)) { const n = s[k].length; s[k] = s[k].filter((x) => norm(x) !== norm(texto)); achou ||= s[k].length < n; }
  if (achou) { writeFileSync(arqAprendidas(), `# O que este AINCRAD aprendeu\n\n${mdDe(s)}`, "utf8"); historico({ tipo: "esqueceu", texto }); }
  return achou;
}
export const regrasAprendidas = () => secoesDe(ler(arqAprendidas()));
export const regrasBase = () => secoesDe(ler(arqBase()));

// ---------- ajustes automáticos (autonomia livre, sempre com histórico e desfazer)
export interface Ajustes { musica_volume?: number; corte_max_s?: number }
export const lerAjustes = (): Ajustes => lerJson<Ajustes>(arqAjustes(), {});
export function mudarAjuste<K extends keyof Ajustes>(chave: K, valor: Ajustes[K], motivo: string) {
  const a = lerAjustes(), antes = a[chave];
  if (antes === valor) return;
  a[chave] = valor;
  gravarJson(arqAjustes(), a);
  historico({ tipo: "ajuste", chave, antes: antes ?? null, depois: valor, motivo });
}
/** Desfaz o ajuste automático mais recente daquela chave (volta ao valor de antes). */
export function desfazerAjuste(chave: keyof Ajustes): boolean {
  const ult = lerHistorico(400).find((h) => h.tipo === "ajuste" && h.chave === chave);
  if (!ult) return false;
  const a = lerAjustes();
  if (ult.antes === null) delete a[chave]; else (a as any)[chave] = ult.antes;
  gravarJson(arqAjustes(), a);
  historico({ tipo: "desfez", chave, voltou_para: ult.antes });
  return true;
}

// ---------- aprender com a edição à mão (conta do PC, zero tokens)
type Contadores = { musica: number[]; musica_tirada: number; comeco_cortado: number[]; fim_cortado: number[]; camada_mexida: number; legenda_desligada: number; edicoes: number };
const vazio = (): Contadores => ({ musica: [], musica_tirada: 0, comeco_cortado: [], fim_cortado: [], camada_mexida: 0, legenda_desligada: 0, edicoes: 0 });
const mediana = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/**
 * Compara o que a IA montou com o que a pessoa deixou no editor e aprende com o padrão: depois de 3 vezes a mesma
 * correção, vira regra (e, quando dá, muda o padrão sozinho, com desfazer).
 */
export function aprenderDaEdicao(antes: { trechos: { de: number; ate: number }[]; musicaVolume: number }, depois: { clipes: { de: number; ate: number }[]; audios: { arquivo: string; volume: number; fundo?: boolean }[]; camadas?: Record<string, unknown>; legenda?: { mostrar?: boolean } }) {
  const c = { ...vazio(), ...lerJson<Contadores>(arqContadores(), vazio()) };
  c.edicoes++;
  const ehMusica = (a: { arquivo: string; fundo?: boolean }) => !!a.fundo || /^(trilha|yt|musica):/.test(a.arquivo);
  const mus = depois.audios.filter(ehMusica);
  if (!mus.length && antes.musicaVolume > 0) c.musica_tirada++;
  else if (mus.length) c.musica = [...c.musica, mus[0].volume].slice(-12);
  const ini0 = antes.trechos[0]?.de, ini1 = depois.clipes[0]?.de, fim0 = antes.trechos.at(-1)?.ate, fim1 = depois.clipes.at(-1)?.ate;
  if (ini0 != null && ini1 != null && ini1 - ini0 > 0.5) c.comeco_cortado = [...c.comeco_cortado, ini1 - ini0].slice(-12);
  if (fim0 != null && fim1 != null && fim0 - fim1 > 0.5) c.fim_cortado = [...c.fim_cortado, fim0 - fim1].slice(-12);
  if (Object.keys(depois.camadas ?? {}).length) c.camada_mexida++;
  if (depois.legenda?.mostrar === false) c.legenda_desligada++;
  gravarJson(arqContadores(), c);
  // 3 vezes a mesma coisa = padrão
  if (c.musica_tirada >= 3) ensinar("A pessoa costuma tirar a música de fundo dos cortes: deixe bem mais baixa ou sem música", "edição", "Edição");
  if (c.musica.length >= 3) {
    const v = Math.round(mediana(c.musica.slice(-6)) * 100) / 100;
    const atual = lerAjustes().musica_volume ?? 0.1;
    if (Math.abs(v - atual) >= 0.02) mudarAjuste("musica_volume", Math.max(0, Math.min(0.5, v)), `nas últimas edições a música ficou em ~${Math.round(v * 100)}%`);
  }
  if (c.comeco_cortado.length >= 3) ensinar(`A pessoa corta em média ${mediana(c.comeco_cortado).toFixed(1)} s do começo dos cortes: comece mais perto do gancho`, "edição", "Roteiro");
  if (c.fim_cortado.length >= 3) ensinar(`A pessoa corta em média ${mediana(c.fim_cortado).toFixed(1)} s do fim dos cortes: termine logo depois da reação`, "edição", "Roteiro");
  if (c.camada_mexida >= 3) ensinar("A pessoa costuma reposicionar as camadas (jogo/câmera) no editor: confira se o molde mostra o que importa", "edição", "Edição");
  if (c.legenda_desligada >= 3) ensinar("A pessoa costuma desligar a legenda dos cortes", "edição", "Edição");
}

// ---------- aprender com o YouTube (views dos cortes postados; yt-dlp, sem API e sem tokens)
export interface Postado { link: string; duracao: number; gancho: boolean; molde: string; nota?: number; em: string; views?: number; medido?: string }
export function registrarPostagem(p: Omit<Postado, "views" | "medido">) {
  const d = lerJson<Postado[]>(arqDesempenho(), []);
  if (!d.some((x) => x.link === p.link)) { d.push(p); gravarJson(arqDesempenho(), d.slice(-300)); }
}
const views = (link: string) => new Promise<number | null>((ok) => {
  const l = join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");
  let out = "";
  const k = spawn(existsSync(l) ? l : "yt-dlp", ["--skip-download", "--no-warnings", "--print", "%(view_count)s", link], { windowsHide: true });
  k.stdout.on("data", (x) => (out += x));
  k.on("error", () => ok(null));
  k.on("close", () => { const n = Number(out.trim()); ok(Number.isFinite(n) ? n : null); });
});
/**
 * Mede as views dos cortes postados há mais de 2 dias (no máximo 1 vez por dia cada) e aprende o que funciona:
 * duração e gancho. Com dados suficientes, muda o padrão sozinho (com desfazer).
 */
export async function aprenderDoYouTube(aviso: (m: string) => void = () => {}) {
  // os cortes que já subiram (fila da aba Uploads) com o que o AINCRAD anotou na hora de postar
  try {
    const { lerAgenda } = await import("../uploads/rotas.ts");
    for (const i of lerAgenda()) {
      const sh = i.dados?.sharingan;
      if (i.estado === "feito" && i.link && sh) registrarPostagem({ link: i.link, duracao: Number(sh.duracao) || 0, gancho: !!sh.gancho, molde: String(sh.molde ?? ""), nota: sh.nota, em: i.quando ?? i.criado });
    }
  } catch { /* sem fila */ }
  const d = lerJson<Postado[]>(arqDesempenho(), []);
  const agora = Date.now();
  let medidos = 0;
  for (const x of d) {
    if (agora - Date.parse(x.em) < 2 * 864e5 || (x.medido && agora - Date.parse(x.medido) < 864e5)) continue;
    const v = await views(x.link);
    if (v != null) { x.views = v; x.medido = new Date().toISOString(); medidos++; }
    if (medidos >= 20) break;
  }
  if (medidos) gravarJson(arqDesempenho(), d);
  const com = d.filter((x) => x.views != null);
  if (com.length < 8) return;
  const med = (xs: Postado[]) => mediana(xs.map((x) => x.views!));
  const curtos = com.filter((x) => x.duracao <= 35), longos = com.filter((x) => x.duracao > 35);
  if (curtos.length >= 4 && longos.length >= 4) {
    const r = med(curtos) / Math.max(1, med(longos));
    if (r >= 1.5) { ensinar(`No seu canal, cortes de até 35 s têm ${r.toFixed(1)}x mais views que os mais longos (${com.length} vídeos medidos)`, "youtube", "Roteiro"); mudarAjuste("corte_max_s", 45, `cortes curtos rendem ${r.toFixed(1)}x mais no seu canal`); }
    if (r <= 0.66) { ensinar(`No seu canal, cortes de mais de 35 s têm ${(1 / r).toFixed(1)}x mais views que os curtos (${com.length} vídeos medidos): não encurte demais`, "youtube", "Roteiro"); mudarAjuste("corte_max_s", 120, "cortes longos rendem mais no seu canal"); }
  }
  const cg = com.filter((x) => x.gancho), sg = com.filter((x) => !x.gancho);
  if (cg.length >= 4 && sg.length >= 4) {
    const r = med(cg) / Math.max(1, med(sg));
    if (r >= 1.3) ensinar(`No seu canal, cortes com flash-forward no começo têm ${r.toFixed(1)}x mais views: use mais`, "youtube", "Roteiro");
    if (r <= 0.75) ensinar(`No seu canal, cortes SEM flash-forward rendem mais (${(1 / r).toFixed(1)}x): use o flash-forward só quando o começo for muito fraco`, "youtube", "Roteiro");
  }
  aviso(`cérebro: ${com.length} cortes postados medidos no YouTube`);
}

/** Pedido da pessoa que vale para sempre ("sempre…", "nunca…", "daqui pra frente…") vira regra fixa. */
export function pedidoQueEnsina(texto: string): boolean {
  return /\b(sempre|nunca|daqui (pra|para) frente|a partir de agora|todos? os (cortes|v[ií]deos)|em todo (corte|v[ií]deo)|nos pr[oó]ximos)\b/i.test(texto);
}
