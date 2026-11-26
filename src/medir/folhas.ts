// Imagens para conferir com o olho: folha de quadros e pares antes/depois de cada corte.
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../ferramentas.ts";

const FONTE_WINDOWS = "C:/Windows/Fonts/arial.ttf";

/** Carimbo de tempo no quadro (só se a fonte existir; sem ela, a imagem sai sem texto). */
function carimbo(tamanho: number): string {
  if (!existsSync(FONTE_WINDOWS)) return "";
  const fonte = FONTE_WINDOWS.replace(":", "\\:");
  return `,drawtext=fontfile='${fonte}':text='%{pts\\:hms}':x=3:y=3:fontsize=${tamanho}:fontcolor=yellow:box=1:boxcolor=black@0.6`;
}

function limpar(pasta: string, prefixo: string) {
  mkdirSync(pasta, { recursive: true });
  for (const a of readdirSync(pasta)) if (a.startsWith(prefixo)) rmSync(join(pasta, a));
}

/** Um quadro a cada `intervalo` segundos, 8x8 por folha. */
export async function folhaDeQuadros(video: string, pasta: string, intervalo = 2): Promise<string[]> {
  limpar(pasta, "folha_");
  await rodar("ffmpeg", [
    "-v", "error", "-nostdin", "-y", "-i", video, "-an",
    // select pelo tempo de verdade: o carimbo mostra o tempo do quadro que aparece (o filtro fps mostrava o
    // tempo da grade e pegava um quadro até um intervalo depois)
    "-vf", `select='isnan(prev_selected_t)+gte(t-prev_selected_t\,${intervalo}-0.001)',scale=240:-2${carimbo(14)},tile=8x8`,
    "-fps_mode", "passthrough", "-q:v", "4", join(pasta, "folha_%02d.jpg"),
  ]);
  return readdirSync(pasta).filter((a) => a.startsWith("folha_")).sort();
}

/**
 * Para cada corte, o último quadro antes e o primeiro depois, lado a lado (4 pares por linha, 32 por folha).
 * `fps` tem que ser o mesmo usado na detecção: os índices dos quadros batem com ele.
 */
export async function paresDeCorte(video: string, pasta: string, cortes: number[], fps: number, prefixo = "cortes_"): Promise<string[]> {
  limpar(pasta, prefixo);
  for (let i = 0; i < cortes.length; i += 32) {
    const lote = cortes.slice(i, i + 32);
    const expr = lote.map((c) => `eq(n\\,${c - 1})+eq(n\\,${c})`).join("+");
    await rodar("ffmpeg", [
      "-v", "error", "-nostdin", "-y", "-i", video, "-an",
      "-vf", `fps=${fps},select='${expr}',scale=200:-2${carimbo(12)},tile=8x8`,
      "-frames:v", "1", "-q:v", "4", join(pasta, `${prefixo}${String(i / 32 + 1).padStart(2, "0")}.jpg`),
    ]);
  }
  return readdirSync(pasta).filter((a) => a.startsWith(prefixo)).sort();
}
