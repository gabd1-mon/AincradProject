// Lê as fontes de graficos/public/fontes e grava graficos/metricas.json: a largura de cada letra (sem kerning),
// a altura de maiúscula e as linhas de cima/baixo. As contas de layout usam isso, no teste e no render.
//
// uso: node scripts/gerar-metricas.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import opentype from "opentype.js";
import { FONTE_ARQUIVO, type NomeFonte } from "../graficos/tema.ts";

const RAIZ = join(import.meta.dirname, "..", "graficos");
const LETRAS = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  ...Array.from({ length: 96 }, (_, i) => String.fromCharCode(160 + i)),
  ..."–—“”‘’…•·×€",
];

const metricas: Record<string, unknown> = {};
for (const [nome, arq] of Object.entries(FONTE_ARQUIVO) as [NomeFonte, string][]) {
  const b = readFileSync(join(RAIZ, "public", arq));
  const f = opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const larguras: Record<string, number> = {};
  for (const l of LETRAS) {
    const g = f.charToGlyph(l);
    if (g && g.index !== 0) larguras[l] = Math.round((g.advanceWidth ?? 0) * 1000 / f.unitsPerEm) / 1000;
  }
  const os2 = f.tables.os2 as { sCapHeight?: number } | undefined;
  metricas[nome] = {
    // tudo em "em" (multiplicar pelo tamanho da fonte em px)
    ascendente: f.ascender / f.unitsPerEm,
    descendente: -f.descender / f.unitsPerEm,
    maiuscula: (os2?.sCapHeight ?? f.ascender * 0.7) / f.unitsPerEm,
    padrao: larguras["n"] ?? 0.5,
    larguras,
  };
}
writeFileSync(join(RAIZ, "metricas.json"), JSON.stringify(metricas));
console.log(Object.keys(metricas).join(", "), "→ graficos/metricas.json");
