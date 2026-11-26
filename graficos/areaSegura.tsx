// Área segura dos vídeos curtos (Reels e TikTok, AGENTS.md seção 4): no vertical 1080x1920, tudo o que precisa ser
// lido ou visto fica em x 60–940 e y 250–1470 (livres ~250 px no topo, ~450 px na base e ~140 px à direita, onde
// ficam a legenda, o @, a música e os botões do app). Em 4:5 vale proporcional; em 16:9 e 1:1 a tela toda.
// <Seguro> mede o texto no render e avisa no log ("[area-segura] ...") quando ele sai da caixa; a folha de
// miniaturas (scripts/folha-molde.ts) mostra esses avisos.
import React, { useLayoutEffect, useRef } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

export interface Caixa { x0: number; y0: number; x1: number; y1: number }
// frações do 1080x1920
const VERTICAL = { esq: 60 / 1080, dir: 140 / 1080, topo: 250 / 1920, base: 450 / 1920 };

/** Caixa segura para o tamanho do vídeo (a tela toda quando não é vertical). */
export function areaSegura(w: number, h: number): Caixa {
  if (h / w < 1.2) return { x0: 0, y0: 0, x1: w, y1: h };
  return { x0: Math.round(w * VERTICAL.esq), y0: Math.round(h * VERTICAL.topo), x1: Math.round(w * (1 - VERTICAL.dir)), y1: Math.round(h * (1 - VERTICAL.base)) };
}
/** Margens (padding) que deixam o conteúdo de um AbsoluteFill dentro da área segura. */
export function useMargemSegura() {
  const { width: w, height: h } = useVideoConfig();
  const c = areaSegura(w, h);
  return { estilo: { paddingLeft: c.x0, paddingRight: w - c.x1, paddingTop: c.y0, paddingBottom: h - c.y1 }, larguraUtil: c.x1 - c.x0, caixa: c };
}
/** Fica dentro da caixa: a coordenada y (topo do elemento) não passa do topo seguro nem desce além do fim seguro. */
export const dentroY = (y: number, c: Caixa, altura = 0) => Math.min(Math.max(y, c.y0), c.y1 - altura);

/** Envolve um texto: no render, mede e avisa no log se ele saiu da área segura (só no vertical). */
export const Seguro: React.FC<{ nome: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ nome, children, style }) => {
  const ref = useRef<HTMLDivElement>(null);
  const { width: w, height: h } = useVideoConfig();
  const f = useCurrentFrame();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || h / w < 1.2) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // mede em relação ao quadro do vídeo: o ancestral mais de fora com a proporção do vídeo (o render pode
    // deslocar e escalar a página, ex.: folha a 30%)
    // no render a janela é o próprio quadro (talvez em escala, ex.: folha a 30%); cena montada fora da tela
    // (a próxima, pré-carregada) não conta
    const e = w / (window.innerWidth || w);
    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return;
    const c = areaSegura(w, h);
    const x0 = r.left * e, x1 = r.right * e, y0 = r.top * e, y1 = r.bottom * e;
    if (x0 < c.x0 - 2 || x1 > c.x1 + 2 || y0 < c.y0 - 2 || y1 > c.y1 + 2)
      console.warn(`[area-segura] ${nome} no quadro ${f}: caixa x ${Math.round(x0)}–${Math.round(x1)}, y ${Math.round(y0)}–${Math.round(y1)} (seguro: x ${c.x0}–${c.x1}, y ${c.y0}–${c.y1})`);
  });
  return <div ref={ref} style={{ display: "inline-block", maxWidth: "100%", ...style }}>{children}</div>;
};
