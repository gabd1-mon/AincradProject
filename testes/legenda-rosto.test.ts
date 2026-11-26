// A legenda nunca cai em cima do rosto do streamer (o caso do "POUCO DECEPCIONADO" na cara dele).
import { describe, expect, it } from "vitest";
import { acharMoldeCorte } from "../src/cortes/moldes.ts";
import { gerarAss, montagem, rostosNaTela } from "../src/cortes/render.ts";

const cam = { tipo: "canto", largura: 1920, altura: 1080, caixa: { x: 1280, y: 600, w: 640, h: 480 } } as any;
const yDasLegendas = (ass: string) => [...ass.matchAll(/Legenda,,0,0,0,,\{\\an5\\pos\(\d+,(\d+)\)/g)].map((x) => Number(x[1]));

describe("legenda x rosto", () => {
  const mo = acharMoldeCorte("talking-head");

  it("rosto grande (streamer perto da câmera): a legenda desce para baixo do queixo", () => {
    // rosto ocupando 60% da altura da webcam, no meio dela
    const dir = { rosto: [{ t: 0, x: 1600, y: 820, h: 290 }] };
    const m = montagem(mo, cam, 1920, 1080, 10, 0, {}, "0:v", dir);
    const r = m.rostos![0];
    // na altura do molde (62% da tela) a legenda cairia na cara
    expect(1920 * 0.62).toBeGreaterThan(r.topo);
    expect(1920 * 0.62).toBeLessThan(r.queixo);
    const ys = yDasLegendas(gerarAss(mo, m, [{ t: "pouco", de: 1, ate: 1.4 }, { t: "decepcionado", de: 1.4, ate: 2 }], []));
    expect(ys.length).toBeGreaterThan(0);
    for (const y of ys) expect(y).toBeGreaterThan(r.queixo);
    for (const y of ys) expect(y).toBeLessThan(1920 - 100);
  });

  it("rosto pequeno e alto: a legenda fica onde o molde manda", () => {
    const dir = { rosto: [{ t: 0, x: 1600, y: 700, h: 90 }] };
    const m = montagem(mo, cam, 1920, 1080, 10, 0, {}, "0:v", dir);
    const ys = yDasLegendas(gerarAss(mo, m, [{ t: "oi", de: 1, ate: 1.4 }], []));
    expect(ys).toEqual([Math.round(1920 * 0.62)]);
  });

  it("câmera parada (sem rastreio): supõe o rosto no meio do quadrado e tira a legenda de lá", () => {
    const m = montagem(mo, cam, 1920, 1080, 10, 0, { cam_fixa: true } as any, "0:v", { rosto: [{ t: 0, x: 1600, y: 820, h: 290 }] });
    const r = m.rostos![0];
    const ys = yDasLegendas(gerarAss(mo, m, [{ t: "oi", de: 1, ate: 1.4 }], []));
    for (const y of ys) expect(y < r.topo || y > r.queixo).toBe(true);
  });

  it("no zoom o rosto cresce e a conta acompanha", () => {
    const dir = { rosto: [{ t: 0, x: 1600, y: 820, h: 200 }], planos: [{ ini: 2, fim: 4, plano: "zoom" as const }] };
    const rs = rostosNaTela(cam.caixa, 1080, 1920, dir);
    const antes = rs.find((x) => x.t === 0)!, zoom = rs.find((x) => x.t === 2)!;
    expect(zoom.queixo - zoom.topo).toBeGreaterThan(antes.queixo - antes.topo);
  });
});

describe("legenda x rosto em qualquer molde", () => {
  it("rosto dentro da região de baixo (câmera achada errada): leva o rosto para lá e a legenda desvia", async () => {
    const { rostosPelasRegioes } = await import("../src/cortes/render.ts");
    const regioes = [
      { fonte: "live" as const, src: { x: 90, y: 52, w: 286, h: 204 }, dst: { x: 0, y: 0, w: 1080, h: 770 }, modo: "cobrir" as const },
      { fonte: "live" as const, src: { x: 454, y: 0, w: 1012, h: 1080 }, dst: { x: 0, y: 770, w: 1080, h: 1150 }, modo: "cobrir" as const },
    ];
    // rosto grande no meio da live (fora da caixa da câmera achada)
    const [r] = rostosPelasRegioes([{ t: 0, x: 900, y: 600, h: 400 }], regioes, {}, 1080, 1920);
    const k = 1080 / 1012, centro = 770 + 600 * k;
    expect(r.topo).toBe(Math.round(centro - 400 * k * 0.62));
    expect(r.queixo).toBe(Math.round(centro + 400 * k * 0.58));
    // a legenda do molde (62% = 1190) cai na cara
    expect(1190).toBeGreaterThan(r.topo);
    expect(1190).toBeLessThan(r.queixo);
  });
  it("rosto fora de todas as regiões: não desvia nada", async () => {
    const { rostosPelasRegioes } = await import("../src/cortes/render.ts");
    const [r] = rostosPelasRegioes([{ t: 0, x: 10, y: 1000, h: 100 }], [{ fonte: "live", src: { x: 454, y: 0, w: 1012, h: 900 }, dst: { x: 0, y: 0, w: 1080, h: 1920 }, modo: "cobrir" }]);
    expect(r.topo).toBe(-1);
  });
});
