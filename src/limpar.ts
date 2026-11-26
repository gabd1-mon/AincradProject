// Limpeza do fim de projeto (/clean): apaga os vídeos e imagens que o projeto baixou ou gerou no caminho
// (clipes baixados, folhas de quadros, trechos enquadrados, brutos de render, cache do Remotion), para não pesar
// no PC. Fica o que vale guardar: o vídeo final, a narração, transcrições, plano, briefing, fontes.tsv e notas.
// Nunca toca fora da pasta do projeto (os originais da pessoa, ex. E:\, ficam intactos), exceto o cache
// graficos/public/tmp, que é só cópia.
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const MIDIA = /\.(mp4|mov|mkv|webm|m4v|avi|jpg|jpeg|png|webp|gif|part|ytdl)$/i;
/** entregas: só saem com --tudo */
const ENTREGA = new Set(["final.mp4", "previa.mp4"]);

export interface ItemLimpeza {
  arquivo: string;
  bytes: number;
}

function varrer(pasta: string, saida: ItemLimpeza[], manterEntrega: boolean) {
  if (!existsSync(pasta)) return;
  for (const nome of readdirSync(pasta)) {
    const p = join(pasta, nome);
    const st = statSync(p);
    if (st.isDirectory()) varrer(p, saida, manterEntrega);
    else if (MIDIA.test(nome) && !(manterEntrega && ENTREGA.has(nome))) saida.push({ arquivo: p, bytes: st.size });
  }
}

/** O que a limpeza apagaria (nada é apagado aqui). */
export function oQueLimpar(projeto: string, op: { tudo?: boolean; raiz?: string } = {}): ItemLimpeza[] {
  const r: ItemLimpeza[] = [];
  varrer(resolve(projeto), r, !op.tudo);
  varrer(join(op.raiz ?? join(import.meta.dirname, ".."), "graficos", "public", "tmp"), r, false);
  return r;
}

/** Apaga a lista e as pastas que ficaram vazias de mídia (clipes/, folhas-clipes/, montagem/segmentos/). */
export function limpar(itens: ItemLimpeza[], projeto: string): number {
  let total = 0;
  for (const i of itens) {
    rmSync(i.arquivo, { force: true });
    total += i.bytes;
  }
  for (const sub of ["clipes", "folhas-clipes", join("montagem", "segmentos")]) {
    const p = join(resolve(projeto), sub);
    if (existsSync(p) && !temArquivo(p)) rmSync(p, { recursive: true, force: true });
  }
  return total;
}

function temArquivo(pasta: string): boolean {
  return readdirSync(pasta).some((n) => {
    const p = join(pasta, n);
    return statSync(p).isDirectory() ? temArquivo(p) : !n.endsWith(".json");
  });
}

export const tamanho = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
export const nomeCurto = (p: string) => basename(p);
