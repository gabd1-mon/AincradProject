import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { acharTrilha, moldeDoProjeto, sonsDoMolde } from "../src/montagem/sons.ts";

describe("sons e trilha do molde", () => {
  it("troca o nome curto pelo som do kit e põe entrada alternada nos gráficos sem som", () => {
    const cenas = [
      { tipo: "grafico", modelo: "lv_numero", sons: ["boing"] },
      { tipo: "grafico", modelo: "lv_numero", sons: [] },
      { tipo: "grafico", modelo: "lv_palavra", sons: [] },
      { tipo: "grafico", modelo: "lv_animal3d", sons: [] },
      { tipo: "grafico", sons: ["whoosh"] },
    ];
    const r = sonsDoMolde(cenas, "cartoon-anos-30").map((c) => c.sons);
    expect(r[0]).toEqual(["cartoon-anos-30/boing"]);
    expect(r[1][0]).not.toBe(r[2][0]);
    expect(r[3]).toEqual([]); // o animal traz os próprios sons
    expect(r[4]).toEqual(["whoosh"]); // som geral continua o geral
  });

  it("acha a trilha do projeto antes da do molde, e a do molde antes da do modo", () => {
    const p = mkdtempSync(join(tmpdir(), "trilha-"));
    const achar = acharTrilha(p, "3d-explicativo", "trilhas");
    expect(achar("epico")).toMatch(/3d-explicativo[\\/]epico\.wav$/);
    mkdirSync(join(p, "trilhas"));
    writeFileSync(join(p, "trilhas", "epico.wav"), "");
    expect(achar("epico")).toBe(join(p, "trilhas", "epico.wav"));
  });

  it("molde novo feito de referência usa os sons do molde pronto de onde veio", () => {
    const p = mkdtempSync(join(tmpdir(), "molde-")), m = join(p, "meu-molde");
    mkdirSync(m);
    writeFileSync(join(m, "molde.json"), JSON.stringify({ nome: "Meu molde", base: "backroom-3d" }));
    writeFileSync(join(p, "molde.json"), JSON.stringify({ nome: "Meu molde", pasta: m }));
    expect(moldeDoProjeto(p)).toBe("backroom-3d");
  });
});
