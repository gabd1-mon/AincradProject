import { describe, expect, it } from "vitest";
import { caminhoDoRosto } from "../src/montagem/rastro.ts";
import type { Caixa } from "../src/enquadrar/detectar.ts";

const rosto = (cx: number, cy: number, lado = 100): Caixa => ({ classe: "rosto", x: cx - lado / 2, y: cy - lado / 2, w: lado, h: lado, nota: 0.9 });

describe("caminho do rosto para o círculo de destaque", () => {
  it("segue o rosto que anda e segura a posição quando ele some", () => {
    const amostras = [0, 1, 2, 3, 4, 5].map((i) => ({ t: i / 10, caixas: i === 3 ? [] : [rosto(800 + i * 20, 400)] }));
    const c = caminhoDoRosto(amostras, 1920, 1080);
    expect(c).toHaveLength(6);
    expect(c[5].x).toBeGreaterThan(c[0].x);
    expect(c[0].y).toBeCloseTo(400 / 1080, 2);
    expect(c[0].r).toBeCloseTo((0.85 * 100) / 1080, 2);
  });

  it("começa no rosto mais perto da dica e não pula para outro rosto longe", () => {
    const amostras = [0, 1, 2].map((i) => ({ t: i / 10, caixas: i === 2 ? [rosto(1700, 300)] : [rosto(300, 500), rosto(1700, 300)] }));
    const c = caminhoDoRosto(amostras, 1920, 1080, { x: 0.15, y: 0.5 });
    expect(c.every((p) => p.x < 0.3)).toBe(true);
  });

  it("sem rosto no trecho devolve vazio (o círculo fica no ponto do plano)", () => {
    expect(caminhoDoRosto([{ t: 0, caixas: [] }], 1920, 1080)).toEqual([]);
  });
});
