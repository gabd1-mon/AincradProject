// Quadros da área útil, reduzidos para caber em 640x640 e completados com cinza (o "encaixe" que os
// detectores pedem). A redução é sempre a mesma no clipe, então `razao` desfaz a conta.
import { quadrosRgb } from "../ferramentas.ts";
import { LADO } from "./detectar.ts";
import type { Retangulo } from "./area.ts";

export function encaixe(area: Retangulo) {
  const razao = Math.min(LADO / area.w, LADO / area.h);
  return { razao, w: Math.max(2, Math.round(area.w * razao)), h: Math.max(2, Math.round(area.h * razao)) };
}

/**
 * Um quadro a cada `cada` quadros do original, a partir de `inicio`.
 * O quadro i entregue é o de tempo inicio + i * cada / fpsOriginal.
 */
export async function* quadrosEncaixados(video: string, area: Retangulo, cada: number, inicio?: number, duracao?: number) {
  const { w, h } = encaixe(area);
  const filtro = `crop=${area.w}:${area.h}:${area.x}:${area.y},scale=${w}:${h}:flags=area,pad=${LADO}:${LADO}:0:0:color=0x727272`;
  yield* quadrosRgb(video, { largura: LADO, altura: LADO, fps: 0, inicio, duracao, filtroAntes: filtro, cada });
}
