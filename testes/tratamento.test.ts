import { describe, expect, it } from "vitest";
import { eventosDe } from "../src/montagem/efeitos.ts";
import { lerTratamento, trilhaDoArco, tratamentoMd } from "../src/produzir/tratamento.ts";

const palavras = "seu pai é um touro ele tem chifres que usa para brigar e o cupim é músculo".split(" ").map((p, i) => ({ palavra: p, inicio: i * 0.5, fim: i * 0.5 + 0.4, confianca: 0.9 }));

describe("tratamento", () => {
  const t = lerTratamento(
    {
      candidatas: ["a", "b", "c"], escolhida: "b", logline: "x",
      arco: [{ parte: "virada", de: 9, clima: "suspense", mostra: "" }, { parte: "gancho", de: 2, clima: "inventado", mostra: "olho" }, { parte: "climax", de: 14, clima: "epico", mostra: "" }],
      climax: 99, eco: "o olho de novo",
      batidas: [{ palavra: 7, acao: "chifre acende", som: "ding" }, { palavra: 11, acao: "", som: "trovao" }],
    },
    palavras,
  );
  it("põe o arco em ordem, começando no 0, com os tempos da fala", () => {
    expect(t.arco.map((a) => a.parte)).toEqual(["gancho", "virada", "climax"]);
    expect(t.arco[0].de_s).toBe(0);
    expect(t.arco[1].de_s).toBe(4.5);
  });
  it("prende clímax e batidas em palavras que existem e só aceita sons conhecidos", () => {
    expect(t.climax).toBe(palavras.length - 1);
    expect(t.batidas[0]).toMatchObject({ t: 3.5, som: "ding" });
    expect(t.batidas[1].som).toBe("nenhum");
  });
  it("a trilha segue o arco: clima de cada parte, clímax mais alto", () => {
    const tr = trilhaDoArco(t, ["informativo", "suspense", "epico", "emocional"]);
    expect(tr.map((x) => x.clima)).toEqual(["informativo", "suspense", "epico"]);
    expect(tr[2].nivel_db).toBeGreaterThan(tr[0].nivel_db);
    expect(tratamentoMd(t, palavras)).toContain("Clímax");
  });
});

describe("efeitos por ação", () => {
  it("briga, raio X, parte e rótulo soam; sons colados viram um", () => {
    const cenas = [
      { de_s: 0, ate_s: 3, modelo: "lv_animal3d", dados: { briga: true } },
      { de_s: 3, ate_s: 6, modelo: "lv_animal3d", dados: { raiox: true, orgao: "chifre", rotulo: "NÃO É OCO" } },
    ];
    const ev = eventosDe(cenas, null).map((e) => e.som);
    expect(ev).toContain("choque");
    expect(ev).toContain("raio_x");
    expect(ev).toContain("revela");
    expect(eventosDe([{ de_s: 0, ate_s: 1, modelo: "lv_animal3d", dados: { destaque: "chifres", raiox: true, orgao: "chifre" } }], null).length).toBeLessThanOrEqual(2);
  });
});
