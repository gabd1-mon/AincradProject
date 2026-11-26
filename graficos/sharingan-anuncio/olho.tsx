// Olho Sharingan desenhado em código (usado no anúncio 16:9 e no Reels).
import React from "react";

export const VERMELHO = "#E0141B";
export const ESCURO = "#060203";

const Tomoe: React.FC = () => (
  <g fill={ESCURO}>
    <circle r={9} />
    <path d="M -9 0 C -9 -14 2 -22 14 -24 C 6 -18 6 -8 9 0 Z" />
  </g>
);
const Lamina: React.FC = () => <path d="M 0 -12 C 30 -30 40 -60 26 -86 C 62 -62 60 -20 12 6 Z" fill={ESCURO} />;
export const Olho: React.FC<{ abre: number; giro: number; funde?: number; mangekyou?: number; brilho?: number; tam?: number }> = ({ abre, giro, funde = 0, mangekyou = 0, brilho = 1, tam = 1920 }) => (
  <svg viewBox="-165 -125 330 250" width={tam} height={(tam * 250) / 330} style={{ filter: `drop-shadow(0 0 ${60 * brilho}px rgba(224,20,27,${0.6 * abre}))` }}>
    <defs>
      <radialGradient id="iris" r="0.5">
        <stop offset="0" stopColor="#FF4A3A" />
        <stop offset="0.55" stopColor={VERMELHO} />
        <stop offset="1" stopColor="#5C0004" />
      </radialGradient>
      <radialGradient id="esclera" r="0.6">
        <stop offset="0.5" stopColor="#D9CFC8" />
        <stop offset="1" stopColor="#4A3A36" />
      </radialGradient>
      <linearGradient id="sombra" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#000" stopOpacity={0.75} />
        <stop offset="0.35" stopColor="#000" stopOpacity={0} />
      </linearGradient>
      <clipPath id="palpebra">
        <path d={`M -155 0 Q -60 ${-150 * abre} 0 ${-112 * abre} Q 60 ${-150 * abre} 155 0 Q 60 ${130 * abre} 0 ${100 * abre} Q -60 ${130 * abre} -155 0 Z`} />
      </clipPath>
      <clipPath id="irisClip">
        <circle r={80} />
      </clipPath>
    </defs>
    <g clipPath="url(#palpebra)">
      <rect x={-160} y={-120} width={320} height={240} fill="url(#esclera)" />
      <circle r={82} fill="url(#iris)" stroke={ESCURO} strokeWidth={4} />
      <g opacity={1 - mangekyou}>
        <circle r={48} fill="none" stroke={ESCURO} strokeWidth={1.6} opacity={0.55 * (1 - funde)} />
        {[0, 120, 240].map((a) => (
          <g key={a} transform={`rotate(${giro + a}) translate(0 ${-48 * (1 - funde)}) rotate(${90 * funde})`}>
            <Tomoe />
          </g>
        ))}
        <circle r={14 + 6 * funde} fill={ESCURO} />
      </g>
      <g clipPath="url(#irisClip)">
        <g opacity={mangekyou} transform={`rotate(${giro}) scale(${(0.4 + 0.6 * mangekyou) * 0.85})`}>
          <circle r={62} fill="none" stroke={ESCURO} strokeWidth={3} />
          {[0, 120, 240].map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <Lamina />
            </g>
          ))}
          <circle r={16} fill={ESCURO} />
        </g>
      </g>
      <ellipse cx={-28} cy={-34} rx={14} ry={9} fill="#FFF" opacity={0.35} transform="rotate(-30 -28 -34)" />
      <rect x={-160} y={-120} width={320} height={240} fill="url(#sombra)" />
    </g>
  </svg>
);
export const Brasas: React.FC<{ f: number; cor?: string; w?: number; h?: number }> = ({ f, cor = VERMELHO, w = 1920, h = 1080 }) => (
  <>
    {Array.from({ length: 36 }, (_, i) => {
      const x = (i * 331) % w;
      const y = h - ((f * (1.5 + (i % 5)) + i * 97) % (h + 120));
      const r = 2 + (i % 4);
      return <div key={i} style={{ position: "absolute", left: x + Math.sin((f + i * 11) / 14) * 18, top: y, width: r, height: r, borderRadius: r, background: cor, opacity: 0.4, boxShadow: `0 0 ${r * 4}px ${cor}` }} />;
    })}
  </>
);

