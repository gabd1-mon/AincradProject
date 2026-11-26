import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { limpar, oQueLimpar } from "../src/limpar.ts";
import { PASTA } from "./videos.ts";

describe("limpeza do fim de projeto", () => {
  it("apaga vídeos e imagens baixados, guarda o final, a narração e o plano", () => {
    const raiz = join(PASTA, "limpar_raiz"), p = join(PASTA, "limpar_proj");
    for (const d of [join(p, "clipes"), join(p, "folhas-clipes", "x"), join(p, "montagem", "segmentos"), join(raiz, "graficos", "public", "tmp")]) mkdirSync(d, { recursive: true });
    const arq = (c: string) => (writeFileSync(c, "12345"), c);
    const apaga = [arq(join(p, "clipes", "a.mp4")), arq(join(p, "folhas-clipes", "x", "folha_01.jpg")), arq(join(p, "montagem", "segmentos", "s.mp4")), arq(join(p, "montagem", "bruto.mp4")), arq(join(raiz, "graficos", "public", "tmp", "t.mp4"))];
    const fica = [arq(join(p, "montagem", "final.mp4")), arq(join(p, "narracao.wav")), arq(join(p, "cenas.json")), arq(join(p, "fontes.tsv"))];
    const itens = oQueLimpar(p, { raiz });
    expect(itens.map((i) => i.arquivo).sort()).toEqual([...apaga].sort());
    expect(limpar(itens, p)).toBe(25);
    for (const a of apaga) expect(existsSync(a)).toBe(false);
    for (const a of fica) expect(existsSync(a)).toBe(true);
    expect(existsSync(join(p, "clipes"))).toBe(false);
    // com --tudo, o vídeo final também sai
    expect(oQueLimpar(p, { raiz, tudo: true }).map((i) => i.arquivo)).toEqual([join(p, "montagem", "final.mp4")]);
  });
});
