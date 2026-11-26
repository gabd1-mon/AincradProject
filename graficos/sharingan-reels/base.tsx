// Peças comuns do Reels do SHARINGAN (1080x1920): curvas, tremor, troca de canal de TV e texto em pixel.
import React from "react";
import { AbsoluteFill, Easing, interpolate, random, spring } from "remotion";

export const FPS = 30;
export const W = 1080;
export const H = 1920;
export type Cena = React.FC<{ f: number; d: number }>;

export const s = (f: number, a: number, b: number, de = 0, ate = 1, ease = Easing.inOut(Easing.cubic)) =>
  interpolate(f, [a, b], [de, ate], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
export const mola = (f: number, atraso = 0, impacto = false) =>
  spring({ frame: f - atraso, fps: FPS, config: impacto ? { damping: 12, stiffness: 170, mass: 0.7 } : { damping: 200, stiffness: 120, mass: 0.6 } });
export const tremor = (f: number, forca: number) => `translate(${(random(`x${f}`) - 0.5) * forca}px, ${(random(`y${f}`) - 0.5) * forca}px)`;

/** Chiado de TV nos primeiros quadros e o número do canal no canto (cada estilo é um canal). */
export const Canal: React.FC<{ f: number; n: number; nome: string; children: React.ReactNode }> = ({ f, n, nome, children }) => (
  <AbsoluteFill>
    {children}
    {f < 7 && (
      <AbsoluteFill style={{ background: "#777" }}>
        {Array.from({ length: 160 }, (_, i) => (
          <div key={i} style={{ position: "absolute", left: 0, right: 0, top: random(`ch${f}-${i}`) * H, height: 4 + random(`chh${f}-${i}`) * 14, background: random(`chc${f}-${i}`) > 0.5 ? "#EEE" : "#111", opacity: 0.8 }} />
        ))}
      </AbsoluteFill>
    )}
    <div style={{ position: "absolute", left: 60, top: 90, fontFamily: "BebasNeue", fontSize: 64, color: "#3DFF6E", textShadow: "0 0 12px #3DFF6E, 3px 3px 0 #000", opacity: f < 40 ? 1 : s(f, 40, 50, 1, 0.55) }}>
      CH {String(n).padStart(2, "0")} · {nome}
    </div>
  </AbsoluteFill>
);

export const TextoPixel: React.FC<{ texto: string; f: number; y: number; cor?: string; tam?: number }> = ({ texto, f, y, cor = "#FFE14D", tam = 150 }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: "BebasNeue", fontSize: tam, color: cor, letterSpacing: 10, textShadow: "8px 8px 0 #000, -4px -4px 0 #FF2D9A", transform: `translateY(${f < 8 ? (8 - Math.floor(f / 2) * 2) * 10 : 0}px)` }}>{texto}</div>
);

/** Desenho em pixels a partir de linhas de texto; cada letra é uma cor da paleta, "." é vazio. */
export const Sprite: React.FC<{ linhas: string[]; paleta: Record<string, string>; cel: number; virar?: boolean; style?: React.CSSProperties }> = ({ linhas, paleta, cel, virar, style }) => {
  const w = Math.max(...linhas.map((l) => l.length));
  return (
    <svg width={w * cel} height={linhas.length * cel} style={{ shapeRendering: "crispEdges", transform: virar ? "scaleX(-1)" : undefined, overflow: "visible", ...style }}>
      {linhas.flatMap((l, j) => [...l].map((ch, i) => (paleta[ch] ? <rect key={`${i}-${j}`} x={i * cel} y={j * cel} width={cel + 0.5} height={cel + 0.5} fill={paleta[ch]} /> : null)))}
    </svg>
  );
};

/** Moldura de editor por cima de uma cena: cantos de visor, "EDITANDO…" e a linha do tempo cortando. */
export const Editando: React.FC<{ f: number; cor?: string }> = ({ f, cor = "#E0141B" }) => (
  <>
    {[[50, 230, 1, 1], [W - 50, 230, -1, 1], [50, 1330, 1, -1], [W - 50, 1330, -1, -1]].map(([x, y, sx, sy], i) => (
      <div key={i} style={{ position: "absolute", left: x - (sx < 0 ? 70 : 0), top: y - (sy < 0 ? 70 : 0), width: 70, height: 70, borderLeft: sx > 0 ? `6px solid ${cor}` : undefined, borderRight: sx < 0 ? `6px solid ${cor}` : undefined, borderTop: sy > 0 ? `6px solid ${cor}` : undefined, borderBottom: sy < 0 ? `6px solid ${cor}` : undefined }} />
    ))}
    <div style={{ position: "absolute", left: 60, right: 60, top: 1400, height: 150, background: "rgba(10,10,14,.85)", borderRadius: 20, border: "2px solid #333", overflow: "hidden" }}>
      {Array.from({ length: 7 }, (_, k) => (
        <div key={k} style={{ position: "absolute", left: 20 + k * 138, top: 25, width: 128, height: 100, borderRadius: 8, background: k % 2 ? "#3a3f7a" : "#6b3a7a", opacity: f > k * 5 ? 1 : 0.15 }} />
      ))}
      <div style={{ position: "absolute", top: 0, bottom: 0, left: 20 + ((f * 16) % 960), width: 5, background: cor, boxShadow: `0 0 16px ${cor}` }} />
    </div>
    <div style={{ position: "absolute", left: 60, top: 1580, fontFamily: "BarlowExtraBold", fontSize: 50, color: "#FFF" }}>
      <span style={{ color: cor, opacity: f % 14 < 7 ? 1 : 0.2 }}>●</span> EDITANDO{".".repeat(1 + (Math.floor(f / 6) % 3))}
    </div>
    {f % 18 < 9 && f > 4 && <div style={{ position: "absolute", right: 70, top: 1572, fontFamily: "BarlowExtraBold", fontSize: 50, color: "#FFE14D" }}>✂ CORTE</div>}
  </>
);
