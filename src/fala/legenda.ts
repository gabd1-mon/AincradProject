// Legenda palavra por palavra: cada cena recebe as palavras da fala com os tempos do Whisper (transcrição decupada,
// a mesma do plano), para o kit mostrar uma palavra por vez, no tempo certo.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EsquemaTranscricao, palavrasDe } from "./transcrever.ts";

export interface PalavraNaTela { t: string; de_s: number; ate_s: number }

export function palavrasDoProjeto(projeto: string): PalavraNaTela[] {
  const arq = ["transcricao_decupada.json", "transcricao.json"].map((f) => join(projeto, f)).find(existsSync);
  if (!arq) return [];
  const trocar = trocasDaLegenda(projeto);
  return agrupar(palavrasDe(EsquemaTranscricao.parse(JSON.parse(readFileSync(arq, "utf8")))).map((p) => ({ t: trocar(p.palavra.trim()), de_s: p.inicio, ate_s: p.fim })));
}

/** Palavra que a pessoa quer escrita de outro jeito só na legenda (<projeto>/legenda.json {"trocar": {"cervo": "VEADO"}});
 * a fala e o plano não mudam. Mantém a pontuação colada ("cervo!" → "VEADO!"). */
export function trocasDaLegenda(projeto: string): (t: string) => string {
  const arq = join(projeto, "legenda.json");
  const mapa: Record<string, string> = existsSync(arq) ? JSON.parse(readFileSync(arq, "utf8")).trocar ?? {} : {};
  const chave = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const m = new Map(Object.entries(mapa).map(([de, para]) => [chave(de), para]));
  if (!m.size) return (t) => t;
  return (t) => {
    const [, antes, nucleo, depois] = /^([^\p{L}\p{N}]*)([\p{L}\p{N}-]*)(.*)$/u.exec(t) ?? ["", "", t, ""];
    const novo = m.get(chave(nucleo));
    return novo === undefined ? t : `${antes}${novo}${depois}`;
  };
}

// palavras curtas que não ficam sozinhas na tela: entram junto com a seguinte ("o jumento", "de descanso", "e isso")
const LIGA = new Set(["a", "o", "as", "os", "um", "uma", "uns", "umas", "e", "é", "de", "do", "da", "dos", "das", "no", "na", "nos", "nas", "em", "ao", "aos", "à", "às", "que", "se", "te", "me", "com", "por", "pra", "pro", "seu", "sua", "seus", "suas", "meu", "minha", "isso", "esse", "essa"]);

/** Junta a palavra curta (artigo, preposição...) com a seguinte, até 3 palavras e ~16 letras por vez. */
export function agrupar(palavras: PalavraNaTela[]): PalavraNaTela[] {
  const out: PalavraNaTela[] = [];
  let grupo: PalavraNaTela | null = null;
  for (const p of palavras) {
    grupo = grupo ? { t: `${grupo.t} ${p.t}`, de_s: grupo.de_s, ate_s: p.ate_s } : { ...p };
    const nua = p.t.toLowerCase().replace(/[^\p{L}]/gu, "");
    const fimDeFrase = /[.,!?;:]$/.test(p.t);
    if (!LIGA.has(nua) || fimDeFrase || grupo.t.split(" ").length >= 3 || grupo.t.length >= 16) { out.push(grupo); grupo = null; }
  }
  if (grupo) out.push(grupo);
  return out;
}

/** Põe em cada cena as palavras que começam dentro dela (a palavra fica até a próxima começar). */
export function anexarPalavras<C extends { de_s: number; ate_s: number; palavras?: PalavraNaTela[] }>(cenas: C[], palavras: PalavraNaTela[]): C[] {
  for (const c of cenas) c.palavras = palavras.filter((p) => p.de_s >= c.de_s - 0.05 && p.de_s < c.ate_s);
  return cenas;
}
