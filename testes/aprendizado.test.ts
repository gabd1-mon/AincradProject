import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { aprendizadoNoPedido, colherNotas, guardarAprendizado, juntar } from "../src/produzir/aprendizado.ts";

function projeto() {
  const raiz = mkdtempSync(join(tmpdir(), "aprend-"));
  const molde = join(raiz, "molde"); mkdirSync(molde);
  const p = join(raiz, "video"); mkdirSync(p);
  writeFileSync(join(p, "molde.json"), JSON.stringify({ nome: "x", pasta: molde }));
  return { p, molde };
}

describe("aprendizado do molde", () => {
  it("junta sem repetir e corta os mais antigos", () => {
    expect(juntar(["Bicho grande"], ["bicho  GRANDE!", "texto curto"], 2)).toEqual(["Bicho grande", "texto curto"]);
    expect(juntar(["regra um", "regra dois"], ["regra três"], 2)).toEqual(["regra dois", "regra três"]);
  });
  it("colhe as notas da IA, guarda no molde e entra no próximo pedido", () => {
    const { p, molde } = projeto();
    expect(aprendizadoNoPedido(p)).toBe("");
    const estilo = join(p, "estilo"); mkdirSync(estilo);
    writeFileSync(join(estilo, "NOTAS-DIRETOR.md"), "## LICOES\n- mapa do Ceará sempre com a cidade marcada\n## NOTAS\n- use mapaCeara() para lugar\n");
    expect(colherNotas(p, estilo)).toBe(2);
    expect(existsSync(join(estilo, "NOTAS-DIRETOR.md"))).toBe(false);
    const pedido = aprendizadoNoPedido(p);
    expect(pedido).toContain("mapa do Ceará sempre com a cidade marcada");
    expect(pedido).toContain("use mapaCeara() para lugar");
    expect(guardarAprendizado(p, { notas: ["use mapaCeara() para lugar"] })).toBe(0);
    expect(readFileSync(join(molde, "aprendizado.md"), "utf8")).toContain("## Lições do Paulo");
  });
});
