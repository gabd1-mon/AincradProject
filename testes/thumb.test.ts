import { describe, expect, it } from "vitest";
import { linhasDaCapa } from "../src/cortes/thumb.ts";

describe("thumbnail dos cortes", () => {
  it("quebra o texto em até 3 linhas curtas, em caixa alta", () => {
    expect(linhasDaCapa("levei taser do policial", 10)).toEqual(["LEVEI", "TASER DO", "POLICIAL"]);
    expect(linhasDaCapa("O chat me trollou", 10)).toEqual(["O CHAT ME", "TROLLOU"]);
    const l = linhasDaCapa("um texto bem comprido que nunca deveria caber em tres linhas da capa");
    expect(l.length).toBeLessThanOrEqual(3);
  });
  it("texto vazio vira um padrão", () => expect(linhasDaCapa("  ")).toEqual(["ASSISTA"]));
});
