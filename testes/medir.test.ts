import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { medirVideo } from "../src/medir/medir.ts";
import { EsquemaEstilo } from "../src/medir/esquema.ts";
import { comparar, montarPerfil } from "../src/perfil.ts";
import { PASTA, cortes, mudancas } from "./videos.ts";

describe("medir do começo ao fim", () => {
  it("grava estilo.json válido, guia, eventos e folhas", async () => {
    const saida = join(PASTA, "saida_cortes");
    const e = await medirVideo(cortes.arquivo, { saida });
    const lido = EsquemaEstilo.parse(JSON.parse(readFileSync(join(saida, "estilo.json"), "utf8")));
    expect(lido.ritmo.cortes).toBe(4);
    expect(lido.ritmo.tempos_cortes_s).toEqual([2, 3.5, 6, 8.2]);
    expect(lido.ficha.duracao_s).toBeCloseTo(10, 1);
    expect(lido.imagem.com_borda_preta).toBe(0);
    expect(lido.audio).toBeNull();
    expect(e.arquivo.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(readFileSync(join(saida, "estilo.md"), "utf8")).toContain("cortes por minuto");
    expect(existsSync(join(saida, "eventos.csv"))).toBe(true);
    const folhas = readdirSync(join(saida, "folhas"));
    expect(folhas).toContain("folha_01.jpg");
    expect(folhas).toContain("cortes_01.jpg");
  });
});

describe("perfil e comparação", () => {
  it("um vídeo comparado com o perfil feito dele mesmo dá distância 0", async () => {
    const a = await medirVideo(cortes.arquivo, { saida: join(PASTA, "saida_a"), semFolhas: true });
    const b = await medirVideo(mudancas.arquivo, { saida: join(PASTA, "saida_b"), semFolhas: true });
    expect(comparar(a, montarPerfil("so-a", [a])).distancia_media).toBe(0);
    // e fica mais perto do próprio perfil do que o outro vídeo
    expect(comparar(b, montarPerfil("so-a", [a])).distancia_media).toBeGreaterThan(0.5);
  });
});
