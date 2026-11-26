import { describe, expect, it } from "vitest";
import { caminhoDaBiblioteca, climaDo, ehClima } from "../src/cortes/biblioteca.ts";
import { camAjustada } from "../src/cortes/render.ts";
import { EsquemaEdicao } from "../src/cortes/projeto.ts";

describe("biblioteca de músicas do YouTube", () => {
  it("o clima vem do diretor; sem ele, do tipo do momento", () => {
    expect(climaDo("epico", "chat")).toBe("epico");
    expect(climaDo(undefined, "polemica")).toBe("suspense");
    expect(climaDo("inventado", "engracado")).toBe("engracado");
    expect(climaDo(undefined, "qualquer")).toBe("animado");
    expect(ehClima("gamer")).toBe(true);
  });
  it("o caminho só sai de dentro da biblioteca", () => {
    expect(caminhoDaBiblioteca("yt:epico/../../segredo.mp3")).toBeNull();
    expect(caminhoDaBiblioteca("yt:naoexiste/x.mp3")).toBeNull();
  });
  it("a edição aceita som da biblioteca e recusa caminho fora dela", () => {
    const base = { clipes: [{ id: "c1", de: 0, ate: 5, velocidade: 1, volume: 1 }], textos: [], legenda: { mostrar: true, trocas: {} } };
    expect(EsquemaEdicao.safeParse({ ...base, audios: [{ id: "a", arquivo: "yt:suspense/Dark Music [abc].mp3", ini: 0, dur: null, volume: 0.3 }] }).success).toBe(true);
    expect(EsquemaEdicao.safeParse({ ...base, audios: [{ id: "a", arquivo: "yt:suspense/../x.mp3", ini: 0, dur: null, volume: 0.3 }] }).success).toBe(false);
  });
});

describe("câmera mexida à mão", () => {
  const c = { x: 670, y: 30, w: 1224, h: 690 };
  it("sem ajuste fica igual", () => expect(camAjustada(c, {}, 1920, 1080)).toEqual(c));
  it("zoom fecha no centro e o deslocamento anda sem sair da tela", () => {
    const z = camAjustada(c, { cam_zoom: 2 }, 1920, 1080);
    expect(z.w).toBe(612);
    expect(z.x + z.w / 2).toBeCloseTo(c.x + c.w / 2, -1);
    const longe = camAjustada(c, { cam_dx: 0.5 }, 1920, 1080);
    expect(longe.x + longe.w).toBeLessThanOrEqual(1920);
  });
});
