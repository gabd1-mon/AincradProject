// Números das contas, lidos do painel da própria rede com o navegador logado (sem API): perfil (foto, seguidores,
// seguindo, posts) e as métricas dos últimos 7, 28 e 30 dias e de todo o período. Período que a rede não tem fica
// sem número (o Instagram não tem 28 dias e guarda no máximo 90). Guardado em .contas/numeros/<id>.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PASTA_CONTAS, lerContas, gravarContas, type Conta } from "./contas.ts";
import { comNavegador, type Pagina } from "./navegador.ts";

export type Periodo = "7" | "28" | "30" | "total";
export interface Numeros {
  atualizado: string;
  perfil: { nome?: string; usuario?: string; seguidores?: number; seguindo?: number; posts?: number; foto?: boolean };
  /** métrica → valor, por período */
  periodos: Partial<Record<Periodo, Record<string, number>>>;
  notas?: string[];
}

const pasta = () => join(PASTA_CONTAS(), "numeros");
export const arqFoto = (id: string) => join(pasta(), `${id}.jpg`);
export const lerNumeros = (id: string): Numeros | null => (existsSync(join(pasta(), `${id}.json`)) ? JSON.parse(readFileSync(join(pasta(), `${id}.json`), "utf8")) : null);

/** "7.300" → 7300, "5,2 mil" → 5200, "1,4 mi" → 1400000, "--" → NaN */
export function numero(t: string): number {
  const m = t.trim().toLowerCase().match(/^(-?[\d.,]+)\s*(mil|mi|bi|k|m|b)?$/);
  if (!m) return NaN;
  const mult = { mil: 1e3, k: 1e3, mi: 1e6, m: 1e6, bi: 1e9, b: 1e9 }[m[2] ?? ""] ?? 1;
  const v = m[2] ? Number(m[1].replace(/\./g, "").replace(",", ".")) : Number(m[1].replace(/[.,](?=\d{3}\b)/g, "").replace(",", "."));
  return Math.round(v * mult);
}

/** Valor que vem logo depois do rótulo (as telas de insights são "rótulo / número"). */
export function depoisDe(linhas: string[], rotulo: string, a = 0): number | undefined {
  for (let i = a; i < linhas.length - 1; i++) if (linhas[i] === rotulo && !isNaN(numero(linhas[i + 1]))) return numero(linhas[i + 1]);
}

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Texto da página quando parar de mudar (os números chegam aos poucos). */
async function textoFirme(n: Pagina, ms = 20_000): Promise<string[]> {
  let a = "", b = "";
  const ate = Date.now() + ms;
  do { await dormir(1500); a = b; b = await n.avaliar<string>("document.body.innerText"); } while (a !== b && Date.now() < ate);
  return b.split("\n").map((s) => s.trim()).filter(Boolean);
}

const LER: Partial<Record<Conta["rede"], (n: Pagina, c: Conta, foto: string) => Promise<Omit<Numeros, "atualizado">>>> = {
  async instagram(n, c, foto) {
    await n.ir("https://www.instagram.com/");
    const usuario = await n.esperar<string>(`document.querySelector('img[alt^="Foto do perfil de"]')?.alt.replace("Foto do perfil de ", "")`, 30_000, "não achei o perfil (a conta saiu?)");
    await n.ir(`https://www.instagram.com/${usuario}/`);
    const cab = await n.esperar<string>(`document.querySelector("header")?.innerText`, 20_000);
    const quanto = (r: RegExp) => { const m = cab.match(r); return m ? numero(m[1]) : undefined; };
    const nome = cab.split("\n").map((s) => s.trim()).filter(Boolean)[2];
    const urlFoto = await n.avaliar<string>(`document.querySelector('meta[property="og:image"]')?.content ?? ""`);
    const temFoto = urlFoto ? await baixar(urlFoto, foto) : false;
    const periodos: Numeros["periodos"] = {};
    for (const [p, t] of [["7", "7"], ["30", "30"], ["total", "90"]] as const) {
      await n.ir(`https://www.instagram.com/accounts/insights/?timeframe=${t}`);
      const l = await textoFirme(n);
      const ini = l.indexOf("Insights sobre a conta");
      if (ini < 0) throw new Error("o painel profissional não abriu (a conta precisa ser profissional)");
      periodos[p] = limpar({
        visualizacoes: depoisDe(l, "Visualizações", ini),
        alcance: depoisDe(l, "Visualizadores", ini),
        interacoes: depoisDe(l, "Interações", ini),
        engajadas: depoisDe(l, "Contas com engajamento", ini),
        visitas_perfil: depoisDe(l, "Perfil", ini),
      });
    }
    return {
      perfil: { usuario: `@${usuario}`, nome, seguidores: quanto(/([\d.,]+\s*(?:mil|mi)?)\s+seguidores/i), seguindo: quanto(/([\d.,]+\s*(?:mil|mi)?)\s+seguindo/i), posts: quanto(/([\d.,]+\s*(?:mil|mi)?)\s+posts?/i), foto: temFoto },
      periodos,
      notas: ["O Instagram não tem o período de 28 dias.", "“Todo o período” no Instagram são os últimos 90 dias (o máximo que ele guarda)."],
    };
  },
};

const limpar = (o: Record<string, number | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !isNaN(v))) as Record<string, number>;
async function baixar(url: string, para: string) {
  try {
    const r = await fetch(url);
    if (!r.ok) return false;
    writeFileSync(para, new Uint8Array(await r.arrayBuffer()));
    return true;
  } catch { return false; }
}

const lendo = new Set<string>();
export const lendoNumeros = (id: string) => lendo.has(id);

/** Abre a conta escondido, lê tudo e guarda. Também acerta o nome da conta (@usuário). */
export async function atualizarNumeros(c: Conta): Promise<Numeros> {
  const ler = LER[c.rede];
  if (!c.perfil) throw new Error("só contas ligadas pelo navegador");
  if (!ler) throw new Error(`os números do ${c.rede} ainda estão em teste`);
  if (lendo.has(c.id)) throw new Error("já estou lendo os números dessa conta");
  lendo.add(c.id);
  try {
    mkdirSync(pasta(), { recursive: true });
    const r = await comNavegador(c.perfil, (n) => ler(n, c, arqFoto(c.id)));
    const num: Numeros = { atualizado: new Date().toISOString(), ...r };
    writeFileSync(join(pasta(), `${c.id}.json`), JSON.stringify(num, null, 1));
    if (r.perfil.usuario && c.nome !== r.perfil.usuario) {
      const cs = lerContas();
      const x = cs.find((y) => y.id === c.id);
      if (x) { x.nome = r.perfil.usuario; gravarContas(cs); }
    }
    return num;
  } finally { lendo.delete(c.id); }
}
