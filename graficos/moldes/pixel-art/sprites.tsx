// Sprites do molde pixel art (originais, desenhados em código): o ninja do SHARINGAN, ícones e cenário.
// Cada sprite é uma lista de linhas; cada letra é uma cor da paleta e "." é vazio.
import React from "react";

export const PAL: Record<string, string> = {
  K: "#111111", N: "#2B2F4A", n: "#1D2033", S: "#F2C9A0", s: "#D9A57A", R: "#EB1D20", r: "#A51216", W: "#FFFFFF", M: "#CFD3DC",
  Y: "#FFE14D", y: "#E0A800", O: "#FF8A1A", P: "#FF4F8B", p: "#C42B60", G: "#3CB043", g: "#2E8F36", B: "#3B8CFF", b: "#1F5BC4",
  C: "#7A4A26", c: "#5B3A1E", L: "#BDE8FF", A: "#9AA3B0",
};

export const Sprite: React.FC<{ linhas: string[]; cel: number; paleta?: Record<string, string>; virar?: boolean; style?: React.CSSProperties }> = ({ linhas, cel, paleta = PAL, virar, style }) => {
  const w = Math.max(...linhas.map((l) => l.length));
  return (
    <svg width={w * cel} height={linhas.length * cel} style={{ shapeRendering: "crispEdges", overflow: "visible", transform: virar ? "scaleX(-1)" : undefined, ...style }}>
      {linhas.flatMap((l, j) => [...l].map((ch, i) => (paleta[ch] ? <rect key={`${i}-${j}`} x={i * cel} y={j * cel} width={cel + 0.5} height={cel + 0.5} fill={paleta[ch]} /> : null)))}
    </svg>
  );
};

// ---------- o ninja (14 x 16), olhando para a direita; a fita da testa voa para trás
const CABECA = [
  ".....KKKKKK...",
  "....KNNNNNNK..",
  "RR.KRRRMMRRRK.",
  ".rRKRRRMMRRRK.",
  "...KNSSSSSSNK.",
  "...KNSWKSWKNK.",
  "...KNnnnnnnNK.",
  "....KNNNNNNK..",
];
const TRONCO = ["....KNNNNNNK..", "...SKNNNNNNKS.", "....KRRRRRRK..", "....KNNKKNNK.."];
const PERNAS: Record<string, string[]> = {
  parado: ["....KNK..KNK..", "....KKK..KKK.."],
  corre1: ["...KNK....KNK.", "...KK......KK."],
  corre2: [".....KNKKNK...", ".....KK..KK..."],
  pulo: ["....KNNKKNNK..", ".....KK..KK..."],
};
const troca = (l: string, i: number, ch: string) => l.slice(0, i) + ch + l.slice(i + 1);

export type PoseNinja = "parado" | "corre" | "pulo" | "acena" | "comemora";
/** Linhas do ninja na pose e no quadro (as pernas e o braço alternam a cada 4 quadros). */
export function ninja(pose: PoseNinja, f: number): string[] {
  const alterna = Math.floor(f / 4) % 2;
  const cab = [...CABECA];
  if (alterna) cab[2] = troca(troca(cab[2], 0, "."), 1, "R"), (cab[3] = troca(cab[3], 0, "r"));
  const tronco = [...TRONCO];
  if (pose === "acena" || pose === "comemora") {
    // braço direito para cima (acenando, sobe e desce); comemora = os dois
    const sobe = pose === "comemora" || alterna ? 4 : 5;
    cab[sobe] = troca(cab[sobe], 13, "S");
    cab[sobe + 1] = troca(cab[sobe + 1], 13, "N");
    tronco[1] = troca(tronco[1], 12, ".");
    if (pose === "comemora") {
      cab[sobe] = troca(cab[sobe], 1, "S"), (cab[sobe + 1] = troca(cab[sobe + 1], 1, "N"));
      tronco[1] = troca(tronco[1], 3, ".");
    }
  }
  const pernas = pose === "corre" ? PERNAS[alterna ? "corre1" : "corre2"] : pose === "pulo" || pose === "comemora" ? PERNAS.pulo : PERNAS.parado;
  return [...cab, ...tronco, ...pernas];
}

// ---------- ícones
export const ICONES: Record<string, string[]> = {
  coracao: [".KK...KK.", "KPPK.KPPK", "KPWPKPPPK", "KPPPPPPPK", ".KPPPPPK.", "..KPPPK..", "...KPK...", "....K...."],
  estrela: ["....K....", "...KYK...", "...KYK...", "KKKKYKKKK", "KYYYWYYYK", ".KYYYYYK.", "..KYYYK..", ".KYYKYYK.", "KYK...KYK", "KK.....KK"],
  moeda: ["..KKKK..", ".KYYYYK.", "KYWYYyyK", "KYWYYyyK", "KYWYYyyK", "KYYYYyyK", ".KyyyyK.", "..KKKK.."],
  sino: ["....K....", "...KYK...", "..KYYYK..", ".KYWYYYK.", ".KYWYYYK.", ".KYYYYYK.", "KYYYYYYYK", "KKKKKKKKK", "...KyK...", "....K...."],
  trofeu: ["KKKKKKKKK", "KYKYYYKYK", "KYKYWYKYK", ".KYYWYYK.", "..KYYYK..", "...KYK...", "...KYK...", "..KyyyK..", ".KKKKKKK."],
  raio: ["...KKKK", "..KYYK.", ".KYYK..", "KYYYKKK", "KKKYYYK", "..KYYK.", ".KYYK..", ".KYK...", "KYK....", "KK....."],
  bloco: ["KKKKKKKKKK", "KOOOOOOOOK", "KOYKKKYOOK", "KOYYYYKYOK", "KOOOOKKYOK", "KOOOKKYOOK", "KOOOOOOOOK", "KOOOKKOOOK", "KOOOOOOOOK", "KKKKKKKKKK"],
  cursor: ["K.......", "KK......", "KWK.....", "KWWK....", "KWWWK...", "KWWWWK..", "KWWWWWK.", "KWWKKKK.", "KWK.....", "KK......"],
};
/** Moeda girando: largura muda a cada 3 quadros. */
export function moeda(f: number): string[] {
  const k = Math.floor(f / 3) % 4;
  if (k === 0) return ICONES.moeda;
  if (k === 2) return ICONES.moeda.map((l) => "..." + l.slice(3, 5) + "...").map((l, j) => (j === 0 || j === 7 ? "...KK..." : "...KY..."));
  return ICONES.moeda.map((l) => "." + l.slice(1, 7).replace(/W/g, "Y") + ".");
}

const NUVEM = ["...KKKK.....", "..KWWWWK.KK.", ".KWWWWWWKWWK", "KWWWWWWWWWWK", "KLWWWWWWWWLK", ".KKKKKKKKKK."];
export const CENARIOS = {
  dia: { ceu: ["#4AA3FF", "#62B4FF", "#7CC4FF", "#98D3FF", "#B6E1FF"], morro: "#2E8F5A", morro2: "#3FAF6C", estrela: false },
  noite: { ceu: ["#1A1240", "#24185A", "#2E2070", "#3A2A86", "#4A389C"], morro: "#1B1238", morro2: "#2A1C52", estrela: true },
  rosa: { ceu: ["#FF8CC6", "#FF9FD0", "#FFB3DA", "#FFC6E3", "#FFDAEE"], morro: "#D96AA8", morro2: "#E888BC", estrela: true },
} as const;
export type NomeCenario = keyof typeof CENARIOS;

/**
 * Cenário de videogame: céu em faixas, nuvens, morros em degraus e chão de grama e terra. `anda` faz o chão e os
 * morros rolarem (personagem correndo). Tudo em múltiplos de `u` (o tamanho do pixel).
 */
export const Cenario: React.FC<{ f: number; w: number; h: number; u: number; tema?: NomeCenario; anda?: number; chao?: number }> = ({ f, w, h, u, tema = "dia", anda = 0, chao = 0.78 }) => {
  const t = CENARIOS[tema] ?? CENARIOS.dia;
  const yChao = Math.round((h * chao) / u) * u;
  const faixa = Math.ceil(yChao / t.ceu.length / u) * u;
  const bloco = 4 * u;
  const desloca = (vel: number) => Math.round((f * vel * u) / u) * u;
  const morro = (k: number, cor: string, vel: number, alt: number) =>
    Array.from({ length: Math.ceil(w / bloco) + 2 }, (_, i) => {
      const j = i + Math.floor(desloca(vel) / bloco);
      const hh = Math.round((alt + alt * 0.6 * Math.abs(Math.sin(j * 0.55 + k)) + alt * 0.35 * Math.abs(Math.sin(j * 1.7 + k))) / u) * u;
      return <rect key={`${k}-${i}`} x={i * bloco - (desloca(vel) % bloco)} y={yChao - hh} width={bloco + 1} height={hh} fill={cor} />;
    });
  return (
    <svg width={w} height={h} style={{ position: "absolute", inset: 0, shapeRendering: "crispEdges" }}>
      {t.ceu.map((c, i) => <rect key={i} x={0} y={i * faixa} width={w} height={i === t.ceu.length - 1 ? yChao : faixa + 1} fill={c} />)}
      {t.estrela && Array.from({ length: 26 }, (_, i) => <rect key={`e${i}`} x={Math.round(((i * 397) % w) / u) * u} y={Math.round(((i * 223) % (yChao * 0.6)) / u) * u} width={u} height={u} fill="#FFFFFF" opacity={(f + i * 5) % 24 < 12 ? 0.9 : 0.25} />)}
      {[0, 1, 2].map((i) => {
        const x = ((i * w * 0.45 - f * (0.6 + i * 0.2) * u * 0.25) % (w + 14 * u) + w + 14 * u) % (w + 14 * u) - 12 * u;
        return <g key={`n${i}`} transform={`translate(${Math.round(x / u) * u} ${Math.round((h * (0.08 + i * 0.1)) / u) * u})`}>{NUVEM.flatMap((l, j) => [...l].map((ch, k) => (PAL[ch] ? <rect key={`${j}-${k}`} x={k * u * 1.5} y={j * u * 1.5} width={u * 1.5 + 0.5} height={u * 1.5 + 0.5} fill={PAL[ch]} /> : null)))}</g>;
      })}
      {morro(0, t.morro, anda * 0.3, h * 0.16)}
      {morro(2, t.morro2, anda * 0.6, h * 0.08)}
      {Array.from({ length: Math.ceil(w / (2 * u)) + 2 }, (_, i) => {
        const x = i * 2 * u - (desloca(anda) % (4 * u));
        return <rect key={`g${i}`} x={x} y={yChao} width={2 * u + 0.5} height={2 * u} fill={i % 2 ? "#3CB043" : "#2E8F36"} />;
      })}
      <rect x={0} y={yChao + 2 * u} width={w} height={h - yChao} fill="#7A4A26" />
      {Array.from({ length: 30 }, (_, i) => (
        <rect key={`t${i}`} x={((Math.round(((i * 137) % w) / u) * u - desloca(anda)) % w + w) % w} y={yChao + 4 * u + Math.round(((i * 89) % (h - yChao - 6 * u)) / u) * u} width={2 * u} height={2 * u} fill="#5B3A1E" />
      ))}
    </svg>
  );
};
