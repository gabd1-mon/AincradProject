import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rodar } from "../src/ferramentas.ts";
import { medirLufs, montarTrilha, trechosDaTrilha } from "../src/montagem/montar.ts";
import { PASTA } from "./videos.ts";

describe("trilha de fundo", () => {
  it("cada clima vai até a próxima mudança; o último até o fim", () => {
    expect(trechosDaTrilha([{ de_s: 10, clima: "epico" }, { de_s: 0, clima: "informativo" }], 25)).toEqual([
      { de_s: 0, ate_s: 10, clima: "informativo" },
      { de_s: 10, ate_s: 25, clima: "epico" },
    ]);
    expect(trechosDaTrilha([{ de_s: 0, clima: "emocional" }, { de_s: 30, clima: "epico" }], 25)).toEqual([{ de_s: 0, ate_s: 25, clima: "emocional" }]);
  });

  it("volume por trecho: o clímax (+8 dB) fica mais alto que a pausa dramática (-12 dB)", async () => {
    mkdirSync(PASTA, { recursive: true });
    const voz = join(PASTA, "trilha_voz_silencio.wav");
    await rodar("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc='0.4*sin(2*PI*180*t)*lt(t\\,0.5)':d=12:s=48000", voz]);
    const saida = join(PASTA, "trilha_niveis.wav");
    await montarTrilha(trechosDaTrilha([{ de_s: 0, clima: "suspense", nivel_db: -12 }, { de_s: 6, clima: "epico", nivel_db: 8 }], 12), voz, 12, saida);
    const pedaco = async (de: number) => {
      const p = join(PASTA, `trilha_pedaco_${de}.wav`);
      await rodar("ffmpeg", ["-v", "error", "-y", "-ss", String(de), "-t", "3", "-i", saida, p]);
      return medirLufs(p);
    };
    expect((await pedaco(8.5)) - (await pedaco(1.5))).toBeGreaterThan(12);
  }, 60000);

  it("fica ~22 dB abaixo da voz e tem a duração do vídeo", async () => {
    mkdirSync(PASTA, { recursive: true });
    // "voz": tom modulado como fala (sílabas de 0,2 s), 8 s, levado a -16 LUFS
    const voz = join(PASTA, "trilha_voz.wav");
    await rodar("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc='0.4*sin(2*PI*180*t)*(0.6+0.4*sin(2*PI*5*t))':d=8:s=48000", "-af", "loudnorm=I=-16:TP=-2", "-ar", "48000", voz]);
    const saida = join(PASTA, "trilha_saida.wav");
    const r = await montarTrilha(trechosDaTrilha([{ de_s: 0, clima: "informativo" }, { de_s: 4, clima: "emocional" }], 8), voz, 8, saida);
    expect(r.diferenca_db).toBeGreaterThan(20.5);
    expect(r.diferenca_db).toBeLessThan(23.5);
    expect(await medirLufs(saida)).toBeCloseTo(r.trilha_lufs, 1);
    const { stdout } = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", saida]);
    expect(Number(stdout.toString().trim())).toBeCloseTo(8, 1);
  }, 60000);
});
