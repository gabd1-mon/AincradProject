// Divide a fala em frases (onde a narração respira ou o ponto fecha a ideia). As frases são a unidade que o
// planejamento usa: uma cena nunca começa no meio de uma palavra, e mudar de imagem cai bem no fim de frase.
import type { Palavra } from "./transcrever.ts";

export interface Frase {
  id: string;
  de_s: number;
  ate_s: number;
  texto: string;
  /** índices (na lista de palavras) da primeira e da última palavra */
  primeira: number;
  ultima: number;
}

/** Pausa que conta como fim de frase, em segundos. */
export const PAUSA_FRASE = 0.35;
/** Frase muito longa é quebrada na maior pausa interna. */
export const FRASE_MAXIMA_S = 12;

const fechaFrase = (p: Palavra) => /[.!?…:;]["”')]*$/.test(p.palavra);

export function dividirEmFrases(palavras: Palavra[]): Frase[] {
  const grupos: [number, number][] = [];
  let inicio = 0;
  for (let i = 0; i < palavras.length; i++) {
    const ultima = i === palavras.length - 1;
    const pausa = ultima ? Infinity : palavras[i + 1].inicio - palavras[i].fim;
    if (ultima || fechaFrase(palavras[i]) || pausa >= PAUSA_FRASE) {
      grupos.push([inicio, i]);
      inicio = i + 1;
    }
  }
  // quebra as longas demais na maior pausa (ou vírgula) do meio
  const final: [number, number][] = [];
  const quebrar = (a: number, b: number) => {
    if (palavras[b].fim - palavras[a].inicio <= FRASE_MAXIMA_S || b - a < 3) return void final.push([a, b]);
    let melhor = a + 1, maior = -Infinity;
    for (let i = a + 1; i < b - 1; i++) {
      const v = palavras[i + 1].inicio - palavras[i].fim + (/,$/.test(palavras[i].palavra) ? 0.2 : 0);
      if (v > maior) { maior = v; melhor = i; }
    }
    quebrar(a, melhor);
    quebrar(melhor + 1, b);
  };
  for (const [a, b] of grupos) quebrar(a, b);
  return final.map(([a, b], k) => ({
    id: `F${String(k + 1).padStart(2, "0")}`,
    de_s: palavras[a].inicio,
    ate_s: palavras[b].fim,
    texto: palavras.slice(a, b + 1).map((p) => p.palavra).join(" "),
    primeira: a,
    ultima: b,
  }));
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0").replace(".", ",")}`;

/** A fala em texto, uma frase por linha, com o tempo: para ler e conferir nomes. */
export function falaEmTexto(frases: Frase[]): string {
  return ["# Fala", "", ...frases.map((f) => `- **${mmss(f.de_s)}–${mmss(f.ate_s)}** ${f.texto}`), ""].join("\n");
}
