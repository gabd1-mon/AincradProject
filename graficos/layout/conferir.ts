// Teste de colisão: nenhum texto fora da zona segura, nenhum texto encostado em outro, nenhum texto pequeno
// demais, e caixa de dentro sempre dentro do pai.
import { FOLGA, SEGURA, TEXTO_MINIMO, ZOOM_CAMERA_MAX } from "../tema.ts";
import type { Caixa, Layout } from "./pecas.ts";

const dentro = (a: Caixa, b: { x: number; y: number; w: number; h: number }, tol = 0.5) =>
  a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.w <= b.x + b.w + tol && a.y + a.h <= b.y + b.h + tol;

const encostam = (a: Caixa, b: Caixa, folga: number) =>
  a.x < b.x + b.w + folga && b.x < a.x + a.w + folga && a.y < b.y + b.h + folga && b.y < a.y + a.h + folga;

export function problemasDoLayout(l: Layout): string[] {
  const p: string[] = [];
  const textos = l.caixas.filter((c) => c.papel === "texto");
  // a caixa como fica no fim do empurrão da câmera (aumentada a partir do centro da tela)
  const comZoom = (c: Caixa): Caixa => ({ ...c, x: 960 + (c.x - 960) * ZOOM_CAMERA_MAX, y: 540 + (c.y - 540) * ZOOM_CAMERA_MAX, w: c.w * ZOOM_CAMERA_MAX, h: c.h * ZOOM_CAMERA_MAX });
  for (const c of l.caixas) {
    if ((c.papel === "texto" || c.papel === "cartao" || c.papel === "quadro") && !dentro(comZoom(c), SEGURA)) p.push(`${c.id} sai da zona segura (com o zoom da câmera)`);
    if (c.texto && c.texto.tamanho < TEXTO_MINIMO) p.push(`${c.id} com ${c.texto.tamanho} px (mínimo ${TEXTO_MINIMO})`);
    if (c.dentroDe) {
      const pai = l.caixas.find((x) => x.id === c.dentroDe);
      if (!pai) p.push(`${c.id}: pai "${c.dentroDe}" não existe`);
      else if (!dentro(c, pai)) p.push(`${c.id} sai de ${pai.id}`);
    }
  }
  for (let i = 0; i < textos.length; i++) {
    for (let j = i + 1; j < textos.length; j++) {
      if (encostam(textos[i], textos[j], FOLGA)) p.push(`${textos[i].id} encosta em ${textos[j].id}`);
    }
  }
  return p;
}
