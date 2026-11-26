import { describe, expect, it } from "vitest";
import { escolher, palavrasDe } from "../src/produzir/terreno.ts";

describe("terreno sob pedido", () => {
  it("traduz o lugar para palavras de busca", () => {
    expect(palavrasDe("polo_norte")).toEqual(expect.arrayContaining(["snow", "ice"]));
    expect(palavrasDe("pântano")).toContain("mud");
  });
  it("prefere chão a parede", () => {
    const cat = { snow_wall: { categories: ["wall"], tags: ["snow"] }, snow_02: { categories: ["terrain", "ground"], tags: ["snow", "ice"] } };
    expect(escolher(cat, ["snow", "ice"])).toBe("snow_02");
  });
});
