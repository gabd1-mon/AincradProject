// Camadas do editor (estilo CapCut): mover, mudar o tamanho e esconder cada região do molde.
import { describe, expect, it } from "vitest";
import { EsquemaEdicao } from "../src/cortes/projeto.ts";
import { caixaDaCamada, camadasMexidas, filtroCamadas, type Regiao } from "../src/cortes/render.ts";

const regioes: Regiao[] = [
  { fonte: "live", src: { x: 0, y: 0, w: 1920, h: 1080 }, dst: { x: 0, y: 0, w: 1080, h: 1920 }, modo: "borrado" },
  { fonte: "live", src: { x: 1280, y: 600, w: 640, h: 480 }, dst: { x: 0, y: 400, w: 1080, h: 1080 }, modo: "cobrir" },
];

describe("camadas", () => {
  it("escala em volta do centro e anda em fração da tela", () => {
    const c = caixaDaCamada({ x: 0, y: 400, w: 1080, h: 1080 }, { dx: 0.1, dy: -0.05, escala: 0.5 }, 1080, 1920);
    expect(c).toEqual({ x: 270 + 108, y: 400 + 270 - 96, w: 540, h: 540 });
  });

  it("sem nada mexido, o molde vale como era", () => {
    expect(camadasMexidas({})).toBe(false);
    expect(camadasMexidas({ r1: { dx: 0, dy: 0, escala: 1 } })).toBe(false);
    expect(camadasMexidas({ r1: { dx: 0.01, dy: 0, escala: 1 } })).toBe(true);
    expect(camadasMexidas({ r0: { dx: 0, dy: 0, escala: 1, oculta: true } })).toBe(true);
  });

  it("o filtro põe cada camada no lugar novo e deixa a escondida de fora", () => {
    const f = filtroCamadas(regioes, { r0: { dx: 0, dy: 0, escala: 1, oculta: true }, r1: { dx: 0.1, dy: 0.2, escala: 0.6 } }, 1080, 1920, "cv");
    expect(f).toContain("split=1[l0]");
    expect(f).not.toContain("gblur");
    expect(f).toContain("scale=648:648");
    expect(f).toMatch(/overlay=324:1000:shortest=1/);
    expect(f.endsWith("null[v]")).toBe(true);
  });

  it("a edição guarda as camadas (e edição antiga, sem elas, continua valendo)", () => {
    const antiga = EsquemaEdicao.parse({ clipes: [{ id: "c1", de: 0, ate: 5 }] });
    expect(antiga.camadas).toEqual({});
    const nova = EsquemaEdicao.parse({ clipes: [{ id: "c1", de: 0, ate: 5 }], camadas: { r1: { dx: 0.2, escala: 1.5 } } });
    expect(nova.camadas.r1).toEqual({ dx: 0.2, dy: 0, escala: 1.5, oculta: false, lw: 1, lh: 1, rz: 1, rx: 0, ry: 0 });
  });

  it("caixa mais larga mostra mais da live (sem esticar) e o recorte nunca sai da live", async () => {
    const { recorteDaCamada, caixaDaCamada } = await import("../src/cortes/render.ts");
    const src = { x: 600, y: 0, w: 720, h: 1080 };
    const cm = { dx: 0, dy: 0, escala: 1, lw: 2, lh: 1, rz: 1, rx: 0, ry: 0 };
    expect(recorteDaCamada(src, cm, 1920, 1080)).toEqual({ x: 240, y: 0, w: 1440, h: 1080 });
    expect(caixaDaCamada({ x: 0, y: 0, w: 540, h: 960 }, cm, 1080, 1920).w).toBe(1080);
    // zoom para fora além da live: fica a live inteira, dentro dela
    expect(recorteDaCamada(src, { ...cm, lw: 1, rz: 0.25 }, 1920, 1080)).toEqual({ x: 0, y: 0, w: 1920, h: 1080 });
    expect(recorteDaCamada(src, { ...cm, lw: 1, rx: 1 }, 1920, 1080).x).toBe(1200);
  });
});
