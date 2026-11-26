import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rodar } from "../src/ferramentas.ts";
import { filtroBorrarLogos } from "../src/montagem/montar.ts";
import { PASTA } from "./videos.ts";

/** Desvio padrão do brilho num recorte (quanto detalhe tem ali). */
async function detalhe(arquivo: string, crop: string): Promise<number> {
  const { stdout } = await rodar("ffmpeg", ["-v", "error", "-i", arquivo, "-frames:v", "1", "-vf", `crop=${crop},format=gray`, "-f", "rawvideo", "-"]);
  const px = [...stdout];
  const m = px.reduce((s, x) => s + x, 0) / px.length;
  return Math.sqrt(px.reduce((s, x) => s + (x - m) ** 2, 0) / px.length);
}

describe("logo de emissora borrado", () => {
  it("o canto do logo perde o detalhe; o resto do quadro fica igual", async () => {
    mkdirSync(PASTA, { recursive: true });
    const entrada = join(PASTA, "logo_entrada.mp4"), saida = join(PASTA, "logo_saida.mp4");
    // autômato celular (detalhe fino em todo o quadro), 640x360, 1 s
    await rodar("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "cellauto=s=640x360:rule=110:r=25,trim=duration=1,format=yuv420p", entrada]);
    const logos = [{ x: 0.85, y: 0.04, w: 0.1, h: 0.12 }, { x: 0.02, y: 0.03, w: 0.12, h: 0.06 }];
    await rodar("ffmpeg", ["-v", "error", "-y", "-i", entrada, "-filter_complex", filtroBorrarLogos(logos), "-map", "[v]", "-c:v", "libx264", "-crf", "12", saida]);
    const canto = "60:40:548:16";
    expect(await detalhe(saida, canto)).toBeLessThan((await detalhe(entrada, canto)) * 0.6);
    const meio = "200:120:220:120";
    expect(Math.abs((await detalhe(saida, meio)) - (await detalhe(entrada, meio)))).toBeLessThan(3);
  }, 30000);
});
