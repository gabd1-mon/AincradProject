// Peças em comum: fontes, texto posicionado pelas caixas do layout, fundo (vídeo com Ken Burns ou cor), grão e
// vinheta, e as curvas de entrada/saída. Tudo segue o DESIGN.md (valores no tema.ts).
import React, { createContext, useContext, useEffect, useState } from "react";
import { AbsoluteFill, OffthreadVideo, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import type { Caixa } from "./layout/pecas.ts";
import { COR, FONTE_ARQUIVO, MOVIMENTO, type NomeFonte } from "./tema.ts";

/**
 * Duração da peça em quadros. Sozinha, a peça é a composição inteira; dentro do vídeo montado, ela é uma cena
 * (Sequence) e a duração vem daqui, não da composição.
 */
export const DuracaoPeca = createContext<number | null>(null);
export function useDuracao(): number {
  const daPeca = useContext(DuracaoPeca);
  const { durationInFrames } = useVideoConfig();
  return daPeca ?? durationInFrames;
}

/** Carrega as 5 fontes antes do primeiro quadro (sem isso o primeiro quadro sai com a fonte errada). */
export function useFontes() {
  const [pausa] = useState(() => delayRender("carregando fontes"));
  useEffect(() => {
    Promise.all(
      (Object.entries(FONTE_ARQUIVO) as [NomeFonte, string][]).map(async ([nome, arq]) => {
        const f = new FontFace(nome, `url(${staticFile(arq)})`);
        await f.load();
        document.fonts.add(f);
      }),
    ).then(() => continueRender(pausa));
  }, [pausa]);
}

/** Texto de uma caixa do layout, linha por linha, sem kerning (bate com a conta do layout). */
export const Texto: React.FC<{ c: Caixa; estilo?: React.CSSProperties; linha?: (texto: string, i: number) => React.ReactNode }> = ({ c, estilo, linha }) => {
  const t = c.texto!;
  return (
    <div style={{ position: "absolute", left: c.x, top: c.y, width: c.w, height: c.h, ...estilo }}>
      {t.linhas.map((l, i) => (
        <div
          key={i}
          style={{
            fontFamily: t.fonte,
            fontSize: t.tamanho,
            lineHeight: t.entrelinha,
            letterSpacing: `${t.espacamento}em`,
            fontKerning: "none",
            whiteSpace: "pre",
            textAlign: t.alinhar,
            color: t.cor,
          }}
        >
          {linha ? linha(l, i) : l}
        </div>
      ))}
    </div>
  );
};

/** 0 → 1 com mola, começando em `atraso` quadros. */
export function useEntrada(atraso = 0, impacto = false) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - atraso, fps, config: impacto ? MOVIMENTO.molaImpacto : MOVIMENTO.mola });
}

/** 1 → 0 nos últimos quadros da peça (saída mais rápida que a entrada). */
export function useSaida() {
  const frame = useCurrentFrame();
  const durationInFrames = useDuracao();
  return interpolate(frame, [durationInFrames - MOVIMENTO.saida, durationInFrames - 1], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.cubic),
  });
}

export interface Fundo {
  /** arquivo em graficos/public (ex.: "tmp/clipe.mp4") ou endereço http */
  src: string;
  inicio_s: number;
}

/** Fundo da peça: vídeo com Ken Burns (aproxima devagar) e escurecido, ou cor. */
export const FundoVideo: React.FC<{ fundo?: Fundo; escurecer?: number; cor?: string; desfocar?: number }> = ({ fundo, escurecer = 0.55, cor = COR.fundo, desfocar = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationInFrames = useDuracao();
  const zoom = interpolate(frame, [0, durationInFrames], [1.04, 1.12], { easing: Easing.inOut(Easing.sin) });
  if (!fundo) return <AbsoluteFill style={{ backgroundColor: cor }} />;
  const src = /^https?:/.test(fundo.src) ? fundo.src : staticFile(fundo.src);
  return (
    <AbsoluteFill style={{ backgroundColor: COR.fundo, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${zoom})`, filter: `brightness(${1 - escurecer})${desfocar ? ` blur(${desfocar}px)` : ""}` }}>
        <OffthreadVideo src={src} trimBefore={Math.round(fundo.inicio_s * fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Fundo vermelho do canal: centro #852023, borda #571617. */
export const FundoVermelho: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, ${COR.vermelhoCentro} 0%, ${COR.vermelhoBorda} 75%, #2a0a0b 100%)` }} />
);

/** Grão de filme que muda a cada 2 quadros. */
export const Grao: React.FC = () => {
  const frame = useCurrentFrame();
  const semente = Math.floor(frame / 2) % 12;
  return (
    <AbsoluteFill style={{ opacity: MOVIMENTO.grao, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <svg width="100%" height="100%">
        <filter id={`grao${semente}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={semente} stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grao${semente})`} />
      </svg>
    </AbsoluteFill>
  );
};

export const Vinheta: React.FC<{ forca?: number }> = ({ forca = 0.65 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,${forca}) 100%)`, pointerEvents: "none" }} />
);

/** As duas camadas de cima, em toda peça. */
export const Acabamento: React.FC<{ vinheta?: number }> = ({ vinheta }) => (
  <>
    <Grao />
    <Vinheta forca={vinheta} />
  </>
);

/** Número formatado como no Brasil (2.908), contando até o valor. */
export function contar(alvo: string, progresso: number): string {
  // nota com decimal ("6,1" ou "8.6"): conta mantendo as casas e o separador escrito (antes virava "61")
  const dec = alvo.match(/^(\d+)([.,])(\d{1,2})$/);
  if (dec) {
    const casas = dec[3].length, n = Number(`${dec[1]}.${dec[3]}`);
    return (n * Math.min(1, Math.max(0, progresso))).toFixed(casas).replace(".", dec[2]);
  }
  const limpo = alvo.replace(/\./g, "").replace(",", ".");
  const n = Number(limpo);
  if (!Number.isFinite(n) || !/^\d[\d.,]*$/.test(alvo)) return alvo;
  const atual = Math.round(n * Math.min(1, Math.max(0, progresso)));
  return atual.toLocaleString("pt-BR");
}
