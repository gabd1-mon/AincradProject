// Fonte pixelada do molde pixel art, desenhada em código (5x7 pixels por letra, só maiúsculas). Acento vai em 2
// linhas acima da letra; cedilha, 2 abaixo. Sem arquivo de fonte: cada pixel é um <rect>.
import React from "react";
import { Seguro } from "../../areaSegura.tsx";

const G: Record<string, string[]> = {
  A: [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  B: ["XXXX.", "X...X", "X...X", "XXXX.", "X...X", "X...X", "XXXX."],
  C: [".XXX.", "X...X", "X....", "X....", "X....", "X...X", ".XXX."],
  D: ["XXXX.", "X...X", "X...X", "X...X", "X...X", "X...X", "XXXX."],
  E: ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"],
  F: ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "X...."],
  G: [".XXX.", "X...X", "X....", "X.XXX", "X...X", "X...X", ".XXXX"],
  H: ["X...X", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  I: [".XXX.", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
  J: ["..XXX", "...X.", "...X.", "...X.", "...X.", "X..X.", ".XX.."],
  K: ["X...X", "X..X.", "X.X..", "XX...", "X.X..", "X..X.", "X...X"],
  L: ["X....", "X....", "X....", "X....", "X....", "X....", "XXXXX"],
  M: ["X...X", "XX.XX", "X.X.X", "X.X.X", "X...X", "X...X", "X...X"],
  N: ["X...X", "X...X", "XX..X", "X.X.X", "X..XX", "X...X", "X...X"],
  O: [".XXX.", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
  P: ["XXXX.", "X...X", "X...X", "XXXX.", "X....", "X....", "X...."],
  Q: [".XXX.", "X...X", "X...X", "X...X", "X.X.X", "X..X.", ".XX.X"],
  R: ["XXXX.", "X...X", "X...X", "XXXX.", "X.X..", "X..X.", "X...X"],
  S: [".XXXX", "X....", "X....", ".XXX.", "....X", "....X", "XXXX."],
  T: ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "..X.."],
  U: ["X...X", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
  V: ["X...X", "X...X", "X...X", "X...X", "X...X", ".X.X.", "..X.."],
  W: ["X...X", "X...X", "X...X", "X.X.X", "X.X.X", "X.X.X", ".X.X."],
  X: ["X...X", "X...X", ".X.X.", "..X..", ".X.X.", "X...X", "X...X"],
  Y: ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
  Z: ["XXXXX", "....X", "...X.", "..X..", ".X...", "X....", "XXXXX"],
  "0": [".XXX.", "X...X", "X..XX", "X.X.X", "XX..X", "X...X", ".XXX."],
  "1": ["..X..", ".XX..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
  "2": [".XXX.", "X...X", "....X", "...X.", "..X..", ".X...", "XXXXX"],
  "3": ["XXXX.", "....X", "....X", ".XXX.", "....X", "....X", "XXXX."],
  "4": ["...X.", "..XX.", ".X.X.", "X..X.", "XXXXX", "...X.", "...X."],
  "5": ["XXXXX", "X....", "XXXX.", "....X", "....X", "X...X", ".XXX."],
  "6": ["..XX.", ".X...", "X....", "XXXX.", "X...X", "X...X", ".XXX."],
  "7": ["XXXXX", "....X", "...X.", "..X..", ".X...", ".X...", ".X..."],
  "8": [".XXX.", "X...X", "X...X", ".XXX.", "X...X", "X...X", ".XXX."],
  "9": [".XXX.", "X...X", "X...X", ".XXXX", "....X", "...X.", ".XX.."],
  ".": [".....", ".....", ".....", ".....", ".....", ".XX..", ".XX.."],
  ",": [".....", ".....", ".....", ".....", ".XX..", "..X..", ".X..."],
  "!": ["..X..", "..X..", "..X..", "..X..", "..X..", ".....", "..X.."],
  "?": [".XXX.", "X...X", "....X", "...X.", "..X..", ".....", "..X.."],
  ":": [".....", ".XX..", ".XX..", ".....", ".XX..", ".XX..", "....."],
  ";": [".....", ".XX..", ".XX..", ".....", ".XX..", "..X..", ".X..."],
  "-": [".....", ".....", ".....", ".XXX.", ".....", ".....", "....."],
  "'": ["..X..", "..X..", ".X...", ".....", ".....", ".....", "....."],
  '"': [".X.X.", ".X.X.", ".....", ".....", ".....", ".....", "....."],
  "/": ["....X", "....X", "...X.", "..X..", ".X...", "X....", "X...."],
  "%": ["XX..X", "XX..X", "...X.", "..X..", ".X...", "X..XX", "X..XX"],
  "+": [".....", "..X..", "..X..", "XXXXX", "..X..", "..X..", "....."],
  "(": ["...X.", "..X..", ".X...", ".X...", ".X...", "..X..", "...X."],
  ")": [".X...", "..X..", "...X.", "...X.", "...X.", "..X..", ".X..."],
  "#": [".X.X.", ".X.X.", "XXXXX", ".X.X.", "XXXXX", ".X.X.", ".X.X."],
  "=": [".....", ".....", "XXXXX", ".....", "XXXXX", ".....", "....."],
  $: ["..X..", ".XXXX", "X.X..", ".XXX.", "..X.X", "XXXX.", "..X.."],
  "✓": [".....", "....X", "...XX", "X.XX.", "XXX..", ".X...", "....."],
  "♥": [".....", ".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X..", "....."],
  "★": ["..X..", "..X..", "XXXXX", ".XXX.", ".X.X.", "X...X", "....."],
  "▼": [".....", ".....", "XXXXX", ".XXX.", "..X..", ".....", "....."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};

const ACENTO: Record<string, string[]> = { "´": ["...X.", "..X.."], "`": [".X...", "..X.."], "^": ["..X..", ".X.X."], "~": [".XX.X", "X..X."], "¨": [".X.X.", "....."] };
const COM_ACENTO: Record<string, [string, string]> = {
  Á: ["A", "´"], À: ["A", "`"], Â: ["A", "^"], Ã: ["A", "~"], Ä: ["A", "¨"], É: ["E", "´"], È: ["E", "`"], Ê: ["E", "^"], Ë: ["E", "¨"],
  Í: ["I", "´"], Ì: ["I", "`"], Î: ["I", "^"], Ï: ["I", "¨"], Ó: ["O", "´"], Ò: ["O", "`"], Ô: ["O", "^"], Õ: ["O", "~"], Ö: ["O", "¨"],
  Ú: ["U", "´"], Ù: ["U", "`"], Û: ["U", "^"], Ü: ["U", "¨"], Ñ: ["N", "~"],
};

/** Pixels de uma letra (x, y em células; y negativo = acento, y 7 e 8 = cedilha). */
export function pixelsDaLetra(ch: string): [number, number][] {
  const c = ch.toUpperCase();
  const [base, acento] = c === "Ç" ? ["C", null] : COM_ACENTO[c] ?? [c, null];
  const out: [number, number][] = [];
  (G[base] ?? G["?"]).forEach((l, y) => [...l].forEach((p, x) => p === "X" && out.push([x, y])));
  if (acento) ACENTO[acento].forEach((l, y) => [...l].forEach((p, x) => p === "X" && out.push([x, y - 2])));
  if (c === "Ç") out.push([2, 7], [1, 8]);
  return out;
}

/** Linha de texto ocupa 6 células por letra; a altura da linha (com acento e cedilha) é 12 células. */
export const LARG_LETRA = 6;
export const ALT_LINHA = 12;

/** Quebra o texto em linhas de no máximo `max` letras (palavra maior que a linha fica sozinha na linha dela). */
export function quebrar(texto: string, max: number): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const p of texto.trim().split(/\s+/).filter(Boolean)) {
    // palavra maior que a linha fica inteira: quem chama (caber) diminui o pixel até caber
    const palavra = p;
    if (!atual) atual = palavra;
    else if (atual.length + 1 + palavra.length <= max) atual += " " + palavra;
    else { linhas.push(atual); atual = palavra; }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** Maior tamanho de pixel (até `uMax`) em que o texto cabe na largura em até `linhasMax` linhas. */
export function caber(texto: string, largura: number, uMax: number, linhasMax: number): { u: number; linhas: string[] } {
  for (let u = Math.floor(uMax); u >= 2; u--) {
    const max = Math.floor(largura / (LARG_LETRA * u));
    const linhas = quebrar(texto, Math.max(1, max));
    if (linhas.length <= linhasMax && linhas.every((l) => l.length <= max)) return { u, linhas };
  }
  const max = Math.max(1, Math.floor(largura / (LARG_LETRA * 2)));
  return { u: 2, linhas: quebrar(texto, max).slice(0, linhasMax).map((l) => l.slice(0, max)) };
}

/**
 * Texto em pixels. `mostrar` = quantas letras aparecem (máquina de escrever); contorno e sombra dura deixam
 * legível em cima de qualquer cenário.
 */
export const PixelTexto: React.FC<{
  linhas: string[]; u: number; cor?: string; contorno?: string; sombra?: string; mostrar?: number; alinhar?: "centro" | "esquerda"; style?: React.CSSProperties;
}> = ({ linhas, u, cor = "#FFFFFF", contorno = "#111111", sombra, mostrar = Infinity, alinhar = "centro", style }) => {
  const max = Math.max(...linhas.map((l) => l.length), 1);
  const w = max * LARG_LETRA * u, h = linhas.length * ALT_LINHA * u;
  const px: [number, number][] = [];
  let n = 0;
  linhas.forEach((l, j) => {
    const x0 = alinhar === "centro" ? ((max - l.length) * LARG_LETRA) / 2 : 0;
    [...l].forEach((ch, i) => {
      if (n++ >= mostrar) return;
      for (const [x, y] of pixelsDaLetra(ch)) px.push([(x0 + i * LARG_LETRA + x) * u, (j * ALT_LINHA + 2 + y) * u]);
    });
  });
  const camada = (dx: number, dy: number, c: string, k: string) => px.map(([x, y], i) => <rect key={`${k}${i}`} x={x + dx} y={y + dy} width={u} height={u} fill={c} />);
  const o = Math.max(1, Math.round(u / 3));
  return (
    <Seguro nome="texto pixel" style={{ display: "inline-flex" }}>
    <svg width={w + 2 * o + (sombra ? u : 0)} height={h + 2 * o + (sombra ? u : 0)} viewBox={`${-o} ${-o} ${w + 2 * o + (sombra ? u : 0)} ${h + 2 * o + (sombra ? u : 0)}`} style={{ shapeRendering: "crispEdges", overflow: "visible", ...style }}>
      {sombra ? camada(u, u, sombra, "s") : null}
      {contorno ? [camada(-o, 0, contorno, "a"), camada(o, 0, contorno, "b"), camada(0, -o, contorno, "c"), camada(0, o, contorno, "d")] : null}
      {camada(0, 0, cor, "t")}
    </svg>
    </Seguro>
  );
};
