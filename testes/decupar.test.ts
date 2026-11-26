import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rodar } from "../src/ferramentas.ts";
import { PADRAO_DECUPAR, acertarPelaOnda, corrigirPalavras, cortarSilenciosInternos, decupar, dentroDeCorte, paraODecupado, tirarCortes, trechosDeFala } from "../src/fala/decupar.ts";
import type { Palavra, Transcricao } from "../src/fala/transcrever.ts";
import { PASTA } from "./videos.ts";

const p = (palavra: string, inicio: number, fim: number): Palavra => ({ palavra, inicio, fim, confianca: 1 });

describe("decupagem: contas", () => {
  it("pausa curta fica dentro do trecho; pausa longa corta, e cada lado ganha a margem", () => {
    const t = trechosDeFala([p("a", 1, 1.4), p("b", 1.5, 2), p("c", 3, 3.5)]);
    expect(t).toEqual([{ de: 0.92, ate: 2.12 }, { de: 2.92, ate: 3.62 }]);
  });

  it("silêncio que a onda mostra dentro do trecho (palavra esticada) é cortado; começo e fim aparados", () => {
    // 10 ms por janela: fala de 1,0 a 1,5 s, silêncio até 2,4 s, fala até 2,8 s, silêncio até 3,5 s
    const db = new Float32Array(400).fill(-80);
    for (let i = 100; i < 150; i++) db[i] = -20;
    for (let i = 240; i < 280; i++) db[i] = -20;
    const t = cortarSilenciosInternos([{ de: 0.9, ate: 3.5 }], db);
    expect(t.length).toBe(2);
    expect(t[0].ate).toBeLessThan(1.6);
    expect(t[1].de).toBeGreaterThan(2.3);
    expect(t[1].ate).toBeLessThanOrEqual(2.8 + PADRAO_DECUPAR.depois + 0.011);
  });

  it("a borda anda pela onda para não comer o rabo da palavra", () => {
    const db = new Float32Array(300).fill(-80);
    for (let i = 100; i < 160; i++) db[i] = -25; // a palavra soa até 1,6 s
    const [t] = acertarPelaOnda([{ de: 1.0, ate: 1.45 }], db);
    expect(t.ate).toBeGreaterThanOrEqual(1.6);
  });

  it("leva o tempo do original para o decupado", () => {
    const tr = [{ de: 1, ate: 2 }, { de: 5, ate: 6 }];
    expect(paraODecupado(1.5, tr)).toBe(0.5);
    expect(paraODecupado(5.25, tr)).toBe(1.25);
    expect(paraODecupado(3, tr)).toBeNull();
  });

  it("corte do editor (tomada repetida) sai do meio do trecho, mesmo sem pausa", () => {
    const tr = tirarCortes([{ de: 1, ate: 5 }, { de: 6, ate: 7 }], [{ de: 2, ate: 3 }, { de: 6.5, ate: 9 }]);
    expect(tr).toEqual([{ de: 1, ate: 2 }, { de: 3, ate: 5 }, { de: 6, ate: 6.5 }]);
    expect(dentroDeCorte(p("x", 2.1, 2.6), [{ de: 2, ate: 3 }])).toBe(true);
    expect(dentroDeCorte(p("y", 1.5, 2.2), [{ de: 2, ate: 3 }])).toBe(false);
  });

  it("corrige o nome e mantém a pontuação", () => {
    expect(corrigirPalavras([p("Amal.", 0, 1), p("KZTV", 1, 2), p("Messi,", 2, 3)], { Amal: "Yamal", KZTV: "CazéTV" }).map((x) => x.palavra)).toEqual(["Yamal.", "CazéTV", "Messi,"]);
  });
});

describe("decupagem do começo ao fim (áudio sintético)", () => {
  it("tira os silêncios, inclusive o que ficou escondido numa palavra esticada", async () => {
    // silêncio 0,5 · tom 1,0 · silêncio 1,0 · tom 0,8 · silêncio 1,0 (o "Whisper" estica a 2ª palavra até 4,0 s)
    const wav = join(PASTA, "decupar_entrada.wav");
    await rodar("ffmpeg", [
      "-v", "error", "-y", "-f", "lavfi",
      "-i", "aevalsrc='0.3*sin(2*PI*220*t)*(between(t\\,0.5\\,1.5)+between(t\\,2.5\\,3.3))':d=4.3:s=16000",
      wav,
    ]);
    const t: Transcricao = {
      modelo: "teste", dispositivo: "cpu", idioma: "pt", duracao_s: 4.3, segundos_gastos: 0,
      segmentos: [{ inicio: 0.5, fim: 4, texto: "um dois", palavras: [p("um", 0.5, 1.5), p("dois", 2.5, 4.0)] }],
    };
    const saida = join(PASTA, "decupar_saida.wav");
    const r = await decupar(wav, t, saida);
    // fala de verdade: 1,0 + 0,8 s, cada trecho com ~0,2 s de margem
    expect(r.duracao_s).toBeGreaterThan(1.8);
    expect(r.duracao_s).toBeLessThan(2.4);
    const { stderr } = await rodar("ffmpeg", ["-hide_banner", "-i", saida, "-af", "silencedetect=n=-42dB:d=0.25", "-f", "null", "-"]);
    expect(stderr).not.toMatch(/silence_end/);
    const { stdout } = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", saida]);
    expect(Number(stdout.toString().trim())).toBeCloseTo(r.duracao_s, 1);
    expect(r.transcricao.segmentos[0].palavras.map((x) => x.palavra)).toEqual(["um", "dois"]);
  });
});
