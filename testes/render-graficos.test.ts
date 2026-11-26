// Do layout ao pixel: renderiza a peça de verdade (Remotion + Chrome) e confere que o texto desenhado está onde
// a conta disse, e dentro da zona segura, no quadro em que a câmera está mais perto.
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rodar } from "../src/ferramentas.ts";
import { renderizarGrafico } from "../src/graficos/renderizar.ts";
import { lerFicha } from "../src/medir/ficha.ts";
import { LAYOUTS, type ModeloGrafico } from "../graficos/layout/pecas.ts";
import { MOVIMENTO, SEGURA, TELA, ZOOM_CAMERA_MAX } from "../graficos/tema.ts";
import { PASTA } from "./videos.ts";

async function pixels(png: string): Promise<Uint8Array> {
  const { stdout } = await rodar("ffmpeg", ["-v", "error", "-i", png, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  return new Uint8Array(stdout);
}

/** Retângulo que cobre os pixels que passam no filtro. */
function caixaDosPixels(px: Uint8Array, filtro: (r: number, g: number, b: number) => boolean) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < TELA.altura; y++) {
    for (let x = 0; x < TELA.largura; x++) {
      const k = (y * TELA.largura + x) * 3;
      if (filtro(px[k], px[k + 1], px[k + 2])) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return { x0, y0, x1, y1 };
}

const CASOS: [ModeloGrafico, Record<string, unknown>, (r: number, g: number, b: number) => boolean][] = [
  ["maquina_de_escrever", { texto: "O Japão montou o programa de desenvolvimento de talentos mais implacável e meticuloso do mundo inteiro" }, (r, g, b) => r > 150 && r > 2.5 * g && r > 2.5 * b],
  ["nome_gigante", { nome: "Erling Haaland" }, (r, g, b) => Math.max(r, g, b) > 150],
];

describe("peça renderizada bate com o layout", () => {
  it.each(CASOS)("%s", async (modelo, dados, filtro) => {
    const duracao_s = 3;
    // último quadro antes da saída: a câmera está no ponto mais perto
    const quadro = Math.round(duracao_s * TELA.fps) - MOVIMENTO.saida - 1;
    const png = join(PASTA, `render_${modelo}.png`);
    await renderizarGrafico({ modelo, dados, duracao_s, quadro, saida: png });
    const px = await pixels(png);
    const desenho = caixaDosPixels(px, filtro);
    // tudo dentro da zona segura
    expect(desenho.x0).toBeGreaterThanOrEqual(SEGURA.x);
    expect(desenho.y0).toBeGreaterThanOrEqual(SEGURA.y);
    expect(desenho.x1).toBeLessThanOrEqual(SEGURA.x + SEGURA.w);
    expect(desenho.y1).toBeLessThanOrEqual(SEGURA.y + SEGURA.h);
    // largura do desenho = largura da conta (com o zoom da câmera), com folga de 3%
    const textos = LAYOUTS[modelo](dados).caixas.filter((c) => c.papel === "texto");
    const largura = (Math.max(...textos.map((c) => c.x + c.w)) - Math.min(...textos.map((c) => c.x))) * ZOOM_CAMERA_MAX;
    expect((desenho.x1 - desenho.x0) / largura).toBeGreaterThan(0.88);
    expect((desenho.x1 - desenho.x0) / largura).toBeLessThan(1.03);
  }, 180_000);

  it("vídeo da peça sai com a duração pedida e 1920x1080", async () => {
    const mp4 = join(PASTA, "render_placar.mp4");
    await renderizarGrafico({ modelo: "placar", dados: { time_a: "Japão", gols_a: 2, time_b: "Espanha", gols_b: 1 }, duracao_s: 2, saida: mp4 });
    const f = await lerFicha(mp4);
    expect([f.largura, f.altura]).toEqual([1920, 1080]);
    expect(Math.abs(f.duracao_s - 2)).toBeLessThan(0.1);
  }, 180_000);
});
