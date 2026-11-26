import { describe, expect, it } from "vitest";
import { quadrosRgb } from "../src/ferramentas.ts";
import { detectarEventos, diferenca, resumirRitmo } from "../src/medir/cortes.ts";
import { CORTES_ESPERADOS, FPS, MUDANCAS_ESPERADAS, cortes, mudancas, pan } from "./videos.ts";

async function eventos(arquivo: string) {
  const g: number[] = [0], f: number[] = [0];
  let anterior: Uint8Array | null = null;
  for await (const q of quadrosRgb(arquivo, { largura: 64, altura: 36, fps: FPS })) {
    if (anterior) {
      const d = diferenca(anterior, q, 64, 36);
      g.push(d.g);
      f.push(d.f);
    }
    anterior = q;
  }
  return detectarEventos(g, f, FPS);
}

/** Cada esperado tem um achado a no máximo `folga` quadros, e não sobra achado. */
function bate(achados: number[], esperados: number[], folga: number) {
  expect(achados.length, `achados ${achados} x esperados ${esperados}`).toBe(esperados.length);
  for (const e of esperados) expect(Math.min(...achados.map((a) => Math.abs(a - e))), `esperado ${e}, achados ${achados}`).toBeLessThanOrEqual(folga);
}

describe("cortes em vídeo sintético", () => {
  it("acha os 4 cortes secos com erro de no máximo 1 quadro e nenhum a mais", async () => {
    const ev = await eventos(cortes.arquivo);
    bate(ev.cortes, CORTES_ESPERADOS, 1);
  });

  it("caixa que entra e sai sem corte vira mudança, não corte", async () => {
    const ev = await eventos(mudancas.arquivo);
    expect(ev.cortes).toEqual([]);
    bate(ev.mudancas, MUDANCAS_ESPERADAS, 2);
  });

  it("câmera andando não gera corte nem mudança", async () => {
    const ev = await eventos(pan.arquivo);
    expect(ev.cortes).toEqual([]);
    expect(ev.mudancas).toEqual([]);
  });
});

describe("detector com séries feitas à mão", () => {
  it("flash de 2 quadros conta como um corte só", () => {
    const g = Array(90).fill(1.5), f = Array(90).fill(0.05);
    g[40] = 80; f[40] = 1; // vai para o branco
    g[42] = 70; f[42] = 1; // volta do branco para a cena nova
    expect(detectarEventos(g, f, 30).cortes).toEqual([40]);
  });

  it("movimento rápido constante não vira corte", () => {
    const g = Array.from({ length: 120 }, (_, i) => 20 + 3 * Math.sin(i));
    const f = Array(120).fill(0.9);
    expect(detectarEventos(g, f, 30)).toEqual({ cortes: [], mudancas: [] });
  });

  it("vídeo de 15 qps convertido para 30 (quadro repetido) não inventa mudanças", () => {
    const g = Array.from({ length: 120 }, (_, i) => (i % 2 ? 4 : 0));
    const f = Array.from({ length: 120 }, (_, i) => (i % 2 ? 0.3 : 0));
    expect(detectarEventos(g, f, 30).mudancas).toEqual([]);
  });
});

describe("resumo do ritmo", () => {
  it("calcula planos, faixas e trocas", () => {
    const r = resumirRitmo([2, 3.5, 6, 8.2], [5], 10);
    expect(r.cortes).toBe(4);
    expect(r.cortes_por_min).toBe(24);
    expect(r.plano_mediana_s).toBe(2);
    expect(r.faixas.de_1_a_2s).toBe(0.4); // 1,5 e 1,8
    expect(r.faixas.de_2_a_4s).toBe(0.6); // 2,0 · 2,5 · 2,2
    expect(r.trocas_por_min).toBe(30);
    expect(r.maior_trecho_sem_troca_s).toBe(2.2);
  });
});
