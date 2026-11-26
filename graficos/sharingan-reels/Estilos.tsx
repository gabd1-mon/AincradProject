// Cenas de estilo do Reels: pixel art (luta e fofo), cartoon de 1930, motion glass, desinstalação do After
// Effects e documentário. Cada uma recebe f (quadro local) e d (duração em quadros).
import React from "react";
import { AbsoluteFill, Easing, interpolate, random } from "remotion";
import { Canal, type Cena, Editando, H, mola, s, Sprite, TextoPixel, tremor, W } from "./base.tsx";
import { VERMELHO } from "../sharingan-anuncio/olho.tsx";

export const APPLE = "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";
export const AE = "M8.54 10.73c-.1-.31-.19-.61-.29-.92s-.19-.6-.27-.89c-.08-.28-.15-.54-.22-.78h-.02c-.09.43-.2.86-.34 1.29-.15.48-.3.98-.46 1.48-.13.51-.29.98-.44 1.4h2.54c-.06-.21-.14-.46-.23-.72-.09-.27-.18-.56-.27-.86zm8.58-.29c-.55-.03-1.07.26-1.33.76-.12.23-.19.47-.22.72h2.109c.26 0 .45 0 .57-.01.08-.01.16-.03.23-.08v-.1c0-.13-.021-.25-.061-.37-.178-.56-.708-.94-1.298-.92zM19.75.3H4.25C1.9.3 0 2.2 0 4.55v14.9c0 2.35 1.9 4.25 4.25 4.25h15.5c2.35 0 4.25-1.9 4.25-4.25V4.55C24 2.2 22.1.3 19.75.3zm-7.04 16.511h-2.09c-.07.01-.14-.041-.16-.11l-.82-2.4H5.92l-.76 2.36c-.02.09-.1.15-.19.14H3.09c-.11 0-.14-.06-.11-.18L6.2 7.39c.03-.1.06-.19.1-.31.04-.21.06-.43.06-.65-.01-.05.03-.1.08-.11h2.59c.07 0 .12.03.13.08l3.65 10.25c.03.11.001.161-.1.161zm7.851-3.991c-.021.189-.031.33-.041.42-.01.07-.069.13-.14.13-.06 0-.17.01-.33.021-.159.02-.35.029-.579.029-.23 0-.471-.04-.73-.04h-3.17c.039.31.14.62.31.89.181.271.431.48.729.601.4.17.841.26 1.281.25.35-.011.699-.04 1.039-.11.311-.039.61-.119.891-.23.05-.039.08-.02.08.08v1.531c0 .039-.01.08-.021.119-.021.03-.04.051-.069.07-.32.14-.65.24-1 .3-.471.09-.94.13-1.42.12-.761 0-1.4-.12-1.92-.35-.49-.211-.921-.541-1.261-.95-.319-.39-.55-.83-.69-1.31-.14-.471-.209-.961-.209-1.461 0-.539.08-1.07.25-1.59.16-.5.41-.96.75-1.37.33-.4.739-.72 1.209-.95.471-.23 1.03-.31 1.67-.31.531-.01 1.06.09 1.55.31.41.18.77.45 1.05.8.26.34.47.72.601 1.14.129.4.189.81.189 1.22 0 .24-.01.45-.019.64z";

export const LogoAE: React.FC<{ tam: number }> = ({ tam }) => (
  <svg viewBox="0 0.3 24 23.4" width={tam} height={tam}>
    <rect x={0} y={0.3} width={24} height={23.4} rx={4.25} fill="#9999FF" />
    <path d={AE} fill="#00005B" />
  </svg>
);

// ---------- pixel art ----------
const KAKASHI = [
  "....W..W..W...", "...WWW.WW.WW..", "..WWWWWWWWWW..", ".wWWWWWWWWWWw.", "..wWWWWWWWWw..", "..BMMMMMMMMB..", "..BMMMKMMMMB..",
  "..NSSSSSSSSN..", "..NSKSSSSRSN..", "..NNNNNNNNNN..", "...NNNNNNNN...", "..GGGGGGGGGG..", ".GGgGGGGGgGGG.", "SGGgGGGGGgGGGS",
  "SNGGGGGGGGGGNS", ".NNNNNNNNNNNN.", "..NNNN..NNNN..", "..NNNN..NNNN..", "..NNN....NNN..", "..MMM....MMM..", ".KKKK....KKKK.",
];
const NARUTO = [
  "..Y.Y.Y.Y.Y...", ".YYYYYYYYYYY..", "YYYYYYYYYYYYY.", ".YYYYYYYYYYY..", "..BMMMMMMMMB..", ".YBMMMKMMMMBY.", "..SSSSSSSSSS..",
  "..SUSSSSSUSS..", "..SkSSSSSSkS..", "..SSSKKKKSSS..", "...SSSSSSSS...", "..OOOOKKOOOO..", ".OOOoOKKOoOOO.", "SOOOoOOOOoOOOS",
  "SOOOOOOOOOOOOS", ".KKKKKKKKKKKK.", "..OOOO..OOOO..", "..OOOO..OOOO..", "..OOO....OOO..", "..BBB....BBB..", ".KKKK....KKKK.",
];
const PAL: Record<string, string> = {
  W: "#E3E8EF", w: "#9AA3B0", M: "#8C9AAB", B: "#1F2A44", S: "#F2C9A0", N: "#1E2340", G: "#4F6B3A", g: "#3A5029", K: "#111111",
  R: "#E0141B", Y: "#FFD23F", O: "#FF7A1A", o: "#C85400", U: "#2C7BE5", k: "#9A6A4A", P: "#FF6FB5", L: "#FFE14D", V: "#3CB043",
};
const FLOR = ["..P.P..", ".PPLPP.", "..PPP..", "...V...", "..VV...", "...V..."];
const CORACAO = [".PP.PP.", "PPPPPPP", "PPPPPPP", ".PPPPP.", "..PPP..", "...P..."];
const BALAO = 16;

const CenarioPixel: React.FC<{ f: number; rosa?: boolean }> = ({ f, rosa }) => {
  const ceu = rosa ? ["#FF9FD0", "#FFB8DC", "#FFD0E8", "#FFE4F1"] : ["#2B1B5E", "#3D2A80", "#5A3EA0", "#8A5CC0"];
  return (
    <AbsoluteFill>
      {ceu.map((c, i) => <div key={i} style={{ position: "absolute", left: 0, right: 0, top: i * 200, height: 200, background: c }} />)}
      <div style={{ position: "absolute", left: 0, right: 0, top: 800, bottom: 0, background: ceu[3] }} />
      <svg width={W} height={H} style={{ position: "absolute", shapeRendering: "crispEdges" }}>
        {Array.from({ length: 27 }, (_, i) => {
          const h = 6 + Math.round(5 * Math.abs(Math.sin(i * 0.7)) + 3 * Math.abs(Math.sin(i * 1.9)));
          return <rect key={i} x={((i * 40 - f * 2) % 1120 + 1120) % 1120 - 40} y={1050 - h * 40} width={41} height={h * 40} fill={rosa ? "#E58BC0" : "#24164F"} />;
        })}
        {Array.from({ length: 28 }, (_, i) => <rect key={`g${i}`} x={i * 40} y={1050} width={40} height={40} fill={i % 2 ? "#3CB043" : "#2E8F36"} />)}
        <rect x={0} y={1090} width={W} height={H - 1090} fill="#5B3A1E" />
        {Array.from({ length: 40 }, (_, i) => <rect key={`t${i}`} x={(i * 137) % W} y={1110 + ((i * 89) % 250)} width={20} height={20} fill="#4A2E16" />)}
      </svg>
      {Array.from({ length: 24 }, (_, i) => (
        <div key={i} style={{ position: "absolute", left: (i * 397) % W, top: (i * 223) % 760, width: 10, height: 10, background: rosa ? "#FFF" : "#FFE14D", opacity: (f + i * 5) % 20 < 10 ? 1 : 0.2 }} />
      ))}
    </AbsoluteFill>
  );
};
const BarraVida: React.FC<{ x: number; nome: string; vida: number; cor: string; dir?: boolean }> = ({ x, nome, vida, cor, dir }) => (
  <div style={{ position: "absolute", left: x, top: 230, width: 440 }}>
    <div style={{ fontFamily: "BebasNeue", fontSize: 54, color: "#FFF", textShadow: "4px 4px 0 #000", textAlign: dir ? "right" : "left" }}>{nome}</div>
    <div style={{ height: 34, background: "#000", border: "5px solid #FFF", display: "flex", justifyContent: dir ? "flex-end" : "flex-start" }}>
      <div style={{ width: `${vida}%`, background: cor }} />
    </div>
  </div>
);

const CHOQUES = [14, 33, 50];
export const Luta: Cena = ({ f }) => {
  const perto = Math.max(...CHOQUES.map((c) => Math.max(0, 1 - Math.abs(f - c) / 8)));
  const kx = 90 + 210 * perto, nx = W - 90 - 280 - 210 * perto;
  const pulo = f > 26 && f < 40 ? Math.sin(((f - 26) / 14) * Math.PI) * 220 : 0;
  const golpes = CHOQUES.filter((c) => f >= c).length;
  const choque = CHOQUES.find((c) => f >= c && f < c + 6);
  const kunai = f >= 18 && f < 28 ? (f - 18) / 10 : -1;
  return (
    <Canal f={f} n={1} nome="PIXEL ART">
      <AbsoluteFill style={{ transform: choque !== undefined ? `${tremor(f, 24)} scale(${1.08 - (f - choque) * 0.012})` : undefined }}>
        <CenarioPixel f={f} />
        <div style={{ position: "absolute", left: kx, top: 1050 - 420 - (Math.floor(f / 4) % 2) * 8 }}><Sprite linhas={KAKASHI} paleta={PAL} cel={20} /></div>
        <div style={{ position: "absolute", left: nx, top: 1050 - 420 - pulo - (Math.floor(f / 4 + 1) % 2) * 8 }}><Sprite linhas={NARUTO} paleta={PAL} cel={20} virar /></div>
        {kunai >= 0 && <div style={{ position: "absolute", left: kx + 280 + kunai * 420, top: 800, width: 60, height: 14, background: "#C8D0DA", clipPath: "polygon(0 30%, 70% 30%, 100% 50%, 70% 70%, 0 70%)", transform: `rotate(${kunai * 40}deg)` }} />}
        {choque !== undefined &&
          Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2, r = (f - choque) * 36;
            return <div key={i} style={{ position: "absolute", left: 540 + Math.cos(a) * r - 12, top: 820 - pulo / 2 + Math.sin(a) * r - 12, width: 24, height: 24, background: i % 2 ? "#FFE14D" : "#FFF" }} />;
          })}
        <BarraVida x={60} nome="KAKASHI" vida={100 - golpes * 12} cor="#3DFF6E" />
        <BarraVida x={W - 500} nome="NARUTO" vida={100 - golpes * 22} cor="#FF7A1A" dir />
        <TextoPixel texto="PIXEL ART" f={f} y={380} />
      </AbsoluteFill>
      <Editando f={f} />
    </Canal>
  );
};

const MOCA = [
  "..Y.YYYYY.Y...", ".YYYYYYYYYYY..", "YYYYYYYYYYYYY.", "YYSSSSSSSSSYY.", "YYKUSSSSSKUYY.", "YYSSSSSSSSSYY.", "YYSSSSPPSSSYY.",
  "YY.SSSSSSSS.YY", "YY..SSSSSS..YY", "Y..OOOOOOOO..Y", "Y.SOOOOOOOOS.Y", "..SOOoOOoOOS..", "...OOOOOOOO...", "....OOOOOO....",
  "...OOOOOOOO...", "..OOOOOOOOOO..", ".OOOOOOOOOOOO.", "...SS....SS...", "...SS....SS...", "...SS....SS...", "..PPP....PPP..",
];
const MOCA_PISCA = MOCA.map((l, j) => (j === 4 ? "YYKUSSSSSKKYY." : l));
const FUMACA = Array.from({ length: 9 }, (_, i) => ({ x: Math.cos(i * 0.7) * 140, y: Math.sin(i * 1.3) * 160 }));

export const Fofo: Cena = ({ f }) => {
  const tapinha = f < 12 ? Math.floor(f / 4) % 2 : 0;
  const flor = f < 24 ? s(f, 2, 10) : 0;
  const balao = f >= 12 && f < 30 ? mola(f, 12, true) : 0;
  const puff = s(f, 18, 30), virou = f >= 24;
  const apaixonado = f >= 28;
  const pulsa = 1 + 0.25 * Math.abs(Math.sin(f / 3));
  return (
    <Canal f={f + 60} n={1} nome="PIXEL ART">
      <AbsoluteFill style={{ transform: apaixonado ? `scale(${1 + s(f, 28, 50, 0, 0.06)})` : undefined }}>
        <CenarioPixel f={f + 59} />
        <AbsoluteFill style={{ background: "#FF6FB5", opacity: s(f, 28, 38, 0, 0.35) }} />
        <BarraVida x={60} nome="KAKASHI" vida={64} cor="#3DFF6E" />
        <BarraVida x={W - 500} nome="NARUTO" vida={34} cor="#FF7A1A" dir />
        {Array.from({ length: apaixonado ? 14 : 0 }, (_, i) => {
          const t = (f * 6 + i * 40) % 340;
          return <div key={i} style={{ position: "absolute", left: 80 + ((i * 151) % 900), top: 1000 - t * 2, opacity: 1 - t / 340 }}><Sprite linhas={CORACAO} paleta={PAL} cel={14} /></div>;
        })}
        <div style={{ position: "absolute", left: s(f, 0, 10, 90, 160), top: 630 - (apaixonado ? Math.abs(Math.sin(f / 2.5)) * 40 : 0) }}>
          <Sprite linhas={KAKASHI} paleta={PAL} cel={20} />
          {apaixonado && [80, 180].map((x) => (
            <div key={x} style={{ position: "absolute", left: x - 10, top: 150, transform: `scale(${pulsa})` }}><Sprite linhas={CORACAO} paleta={{ P: "#FF1F5A" }} cel={7} /></div>
          ))}
          {!virou && <div style={{ position: "absolute", left: 280, top: -30 + tapinha * 30, width: 60, height: 40, background: PAL.S, border: "6px solid #111" }} />}
        </div>
        <div style={{ position: "absolute", left: s(f, 0, 10, 710, 580), top: 630 + tapinha * 10, opacity: virou ? 0 : 1 }}><Sprite linhas={NARUTO} paleta={PAL} cel={20} virar /></div>
        {flor > 0 && <div style={{ position: "absolute", left: 520, top: 900 - flor * 140, opacity: flor, transform: `scale(${0.5 + flor * 0.5})` }}><Sprite linhas={FLOR} paleta={PAL} cel={18} /></div>}
        {virou && (
          <div style={{ position: "absolute", left: 580, top: 630, transform: `scale(${mola(f, 24, true)})`, transformOrigin: "50% 100%" }}>
            <Sprite linhas={Math.floor(f / 8) % 3 === 0 ? MOCA_PISCA : MOCA} paleta={PAL} cel={20} virar />
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} style={{ position: "absolute", left: [-40, 280, 300, -20][i], top: [40, 20, 300, 260][i], width: 24, height: 24, background: "#FFF", transform: "rotate(45deg)", opacity: (f + i * 4) % 12 < 6 ? 1 : 0.2 }} />
            ))}
          </div>
        )}
        {puff > 0 && puff < 1 && FUMACA.map((p, i) => (
          <div key={i} style={{ position: "absolute", left: 720 + p.x * puff - 70, top: 830 + p.y * puff - 70, width: 140, height: 140, background: "#F4F4F4", border: "8px solid #BDBDBD", opacity: 1 - puff * 0.8, transform: `scale(${0.6 + puff})` }} />
        ))}
        {balao > 0 && (
          <div style={{ position: "absolute", left: 500, top: 545, transform: `scale(${balao})`, transformOrigin: "70% 100%" }}>
            <div style={{ background: "#FFF", border: "8px solid #111", padding: "10px 24px", fontFamily: "BebasNeue", fontSize: 62, color: "#111", boxShadow: "8px 8px 0 #111" }}>SEXY NO JUTSU!</div>
            <div style={{ position: "absolute", right: 120, bottom: -40, width: 40, height: 40, background: "#111" }} />
          </div>
        )}
        <TextoPixel texto="FOFO DEMAIS" f={f} y={380} cor="#FF4FA0" />
      </AbsoluteFill>
      <Editando f={f + 59} />
    </Canal>
  );
};

// ---------- cartoon de 1930: barquinho e tubarões ----------
export const Filme: React.FC<{ f: number }> = ({ f }) => (
  <>
    {Array.from({ length: 140 }, (_, i) => (
      <div key={i} style={{ position: "absolute", left: random(`gx${f}-${i}`) * W, top: random(`gy${f}-${i}`) * H, width: 4, height: 4, borderRadius: 2, background: i % 2 ? "#000" : "#FFF", opacity: 0.35 }} />
    ))}
    {[0, 1].map((k) => (random(`r${Math.floor(f / 3)}-${k}`) > 0.4 ? <div key={k} style={{ position: "absolute", left: random(`rx${Math.floor(f / 3)}-${k}`) * W, top: 0, bottom: 0, width: 3, background: "#2a1a08", opacity: 0.5 }} /> : null))}
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 45%, rgba(40,20,0,.85) 100%)" }} />
    <AbsoluteFill style={{ background: "#000", opacity: random(`fl${f}`) * 0.12 }} />
  </>
);
const TINTA = "#1A0F05";
const Marinheiro: React.FC<{ x: number; f: number; olhar: number; fase: number }> = ({ x, f, olhar, fase }) => {
  const rema = Math.sin(f / 3 + fase) * 40;
  return (
    <g transform={`translate(${x + (random(`tr${f}${x}`) - 0.5) * 8} 0)`}>
      <path d={`M -30 1030 Q ${-90 + rema} 1000 ${-130 + rema} ${1080 + rema / 2}`} stroke={TINTA} strokeWidth={14} fill="none" strokeLinecap="round" />
      <line x1={-200 + rema} y1={1010 + rema / 2} x2={-60 + rema} y2={1200} stroke="#6B4A22" strokeWidth={12} />
      <ellipse cx={0} cy={1060} rx={60} ry={70} fill={TINTA} />
      <circle cx={0} cy={940} r={70} fill={TINTA} />
      <ellipse cx={-24} cy={930} rx={24} ry={34} fill="#FFF8E8" />
      <ellipse cx={24} cy={930} rx={24} ry={34} fill="#FFF8E8" />
      <circle cx={-24 + olhar * 12} cy={936} r={8} fill={TINTA} />
      <circle cx={24 + olhar * 12} cy={936} r={8} fill={TINTA} />
      <ellipse cx={0} cy={985} rx={22} ry={14} fill="#FFF8E8" />
      {[0, 1].map((k) => {
        const t = ((f + k * 9 + x) % 18) / 18;
        return <path key={k} d="M 0 0 Q 10 16 0 22 Q -10 16 0 0 Z" fill="#FFF8E8" stroke={TINTA} strokeWidth={3} transform={`translate(${(k ? 80 : -80) * (0.6 + t)} ${880 - t * 60})`} opacity={1 - t} />;
      })}
    </g>
  );
};
export const Cartoon: Cena = ({ f, d }) => {
  const iris = s(f, d - 12, d, 1500, 0, Easing.in(Easing.cubic));
  const balanco = Math.sin(f / 7) * 4;
  const fins = [0, 2.1, 4.2].map((k) => {
    const a = f / 14 + k;
    return { x: 540 + Math.cos(a) * 430, y: 1250 + Math.sin(a) * 110, z: Math.sin(a), lado: -Math.sin(a) };
  });
  const Fin = ({ x, y, z, lado }: (typeof fins)[number]) => (
    <path d="M -60 0 Q -10 -40 10 -150 Q 40 -60 70 0 Z" fill="#3A2E1E" stroke={TINTA} strokeWidth={5} transform={`translate(${x} ${y}) scale(${(0.75 + 0.35 * z) * (lado > 0 ? 1 : -1)} ${0.75 + 0.35 * z})`} />
  );
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ background: "linear-gradient(#EEDCB5, #E2C996 50%, #B89A62 52%, #8C7040)", clipPath: `circle(${iris}px at 50% 55%)` }}>
        <Canal f={f} n={2} nome="CARTOON ANTIGO">
          <div style={{ position: "absolute", left: 140, right: 140, top: 230, border: `12px double ${TINTA}`, borderRadius: 30, background: "#F3E4C2", textAlign: "center", padding: "20px 0", transform: `rotate(${Math.sin(f / 4) * 1.5}deg) scale(${mola(f, 0, true)})` }}>
            <div style={{ fontFamily: "Anton", fontSize: 130, color: TINTA, lineHeight: 1.05 }}>CARTOON</div>
            <div style={{ fontFamily: "BarlowExtraBold", fontSize: 54, color: "#7A5A2E", letterSpacing: 20 }}>DE 1930</div>
          </div>
          <svg width={W} height={H} style={{ position: "absolute" }}>
            {fins.filter((p) => p.z < 0).map((p, i) => <Fin key={`a${i}`} {...p} />)}
            <g transform={`rotate(${balanco} 540 1150)`}>
              <Marinheiro x={420} f={f} olhar={fins[0].lado > 0 ? 1 : -1} fase={0} />
              <Marinheiro x={680} f={f} olhar={fins[0].lado > 0 ? 1 : -1} fase={1.5} />
              <path d="M 230 1100 L 850 1100 Q 800 1230 540 1230 Q 280 1230 230 1100 Z" fill="#7A4E22" stroke={TINTA} strokeWidth={8} />
              <line x1={260} y1={1140} x2={820} y2={1140} stroke={TINTA} strokeWidth={5} />
            </g>
            {fins.filter((p) => p.z >= 0).map((p, i) => <Fin key={`b${i}`} {...p} />)}
            {Array.from({ length: 5 }, (_, r) => (
              <path key={r} d={Array.from({ length: 14 }, (_, k) => `${k ? "L" : "M"} ${k * 90 - 40} ${1300 + r * 110 + Math.sin(k + f / 5 + r) * 18}`).join(" ")} stroke={TINTA} strokeWidth={5} fill="none" opacity={0.5} />
            ))}
          </svg>
          <div style={{ position: "absolute", left: 0, right: 0, top: 1580, textAlign: "center", fontFamily: "Anton", fontSize: 130, color: TINTA, opacity: s(f, 81, 88), transform: `scale(${0.6 + 0.4 * mola(f, 81, true)}) rotate(-3deg)` }}>MUITO LEGAL!</div>
          <Filme f={f} />
        </Canal>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- motion glass (ícones da Apple em vidro) ----------
export const Manchas: React.FC<{ f: number }> = ({ f }) => (
  <>
    {[["#FF2D55", 200, 400], ["#5856D6", 900, 300], ["#FF9500", 800, 1300], ["#30D158", 200, 1600], ["#0A84FF", 600, 900]].map(([c, x, y], i) => (
      <div key={i} style={{ position: "absolute", left: (x as number) + Math.sin((f + i * 30) / 25) * 160 - 400, top: (y as number) + Math.cos((f + i * 20) / 30) * 160 - 400, width: 800, height: 800, borderRadius: 400, background: c as string, filter: "blur(130px)", opacity: 0.9 }} />
    ))}
  </>
);
export const vidro: React.CSSProperties = { position: "absolute", background: "rgba(255,255,255,0.16)", backdropFilter: "blur(28px) saturate(170%)", border: "2px solid rgba(255,255,255,0.55)", boxShadow: "0 30px 80px rgba(0,0,0,.25), inset 0 2px 0 rgba(255,255,255,.6)" };
export const ICONES: { cor: string; g: string; nome: string }[] = [
  { cor: "#34C759", g: "💬", nome: "Mensagens" }, { cor: "#8E8E93", g: "📷", nome: "Câmera" }, { cor: "#FFFFFF", g: "🌸", nome: "Fotos" }, { cor: "#FF2D55", g: "♪", nome: "Música" },
  { cor: "#1C1C1E", g: "🕘", nome: "Relógio" }, { cor: "#0A84FF", g: "☀", nome: "Tempo" }, { cor: "#30D158", g: "📍", nome: "Mapas" }, { cor: "#8E8E93", g: "⚙", nome: "Ajustes" },
  { cor: "#0A84FF", g: "🧭", nome: "Safari" }, { cor: "#FFD60A", g: "📝", nome: "Notas" }, { cor: "#FFFFFF", g: "28", nome: "Calendário" }, { cor: "#34C759", g: "🎥", nome: "FaceTime" },
  { cor: "#0A84FF", g: "A", nome: "App Store" }, { cor: "#FFFFFF", g: "❤", nome: "Saúde" }, { cor: "#BF5AF2", g: "🎙", nome: "Podcasts" }, { cor: "#1C1C1E", g: "💳", nome: "Carteira" },
];
const DOCK = ["🙂", "🧭", "APPLE", "AE"];
export const DOCK_AE = { x: 540 + 1.5 * 205, y: 1730 };
export const Icone: React.FC<{ i: number; tam: number }> = ({ i, tam }) => {
  const ic = ICONES[i];
  return (
    <div style={{ width: tam, height: tam, borderRadius: tam * 0.24, background: `linear-gradient(160deg, ${ic.cor}, ${ic.cor}AA)`, border: "2px solid rgba(255,255,255,.6)", boxShadow: "0 16px 40px rgba(0,0,0,.3), inset 0 3px 0 rgba(255,255,255,.5)", display: "flex", justifyContent: "center", alignItems: "center", fontSize: tam * 0.5, fontFamily: "BarlowExtraBold", color: ic.cor === "#FFFFFF" ? "#FF3B30" : "#FFF" }}>{ic.g}</div>
  );
};
export const Dock: React.FC<{ semAE?: number }> = ({ semAE = 1 }) => (
  <div style={{ ...vidro, left: 90, right: 90, top: 1630, height: 200, borderRadius: 60, display: "flex", justifyContent: "space-evenly", alignItems: "center" }}>
    {DOCK.map((g, i) => (
      <div key={i} style={{ width: 160, height: 160, borderRadius: 38, overflow: "hidden", display: "flex", justifyContent: "center", alignItems: "center", fontSize: 90, background: g === "AE" ? "transparent" : "linear-gradient(160deg,#5AC8FA,#0A84FF)", transform: g === "AE" ? `scale(${semAE})` : undefined }}>
        {g === "AE" ? <LogoAE tam={160} /> : g === "APPLE" ? <svg viewBox="0 0 24 24" width={100} height={100}><path d={APPLE} fill="#FFF" /></svg> : g}
      </div>
    ))}
  </div>
);
export const pos = (i: number) => ({ x: 95 + (i % 4) * 230, y: 300 + Math.floor(i / 4) * 290 });
export const Glass: Cena = ({ f }) => {
  const cam = f < 40 ? s(f, 0, 40, 1.6, 1, Easing.out(Easing.cubic)) : f < 66 ? 1 + (f - 40) * 0.002 : s(f, 66, 90, 1.05, 0.82);
  const pill = mola(f, 66, true), apple = mola(f, 100, true);
  return (
    <Canal f={f} n={3} nome="MOTION GLASS">
      <AbsoluteFill style={{ background: "#120A2A" }}>
        <Manchas f={f} />
        <AbsoluteFill style={{ transform: `scale(${cam}) rotate(${Math.sin(f / 30) * 2}deg)`, filter: f > 66 ? `blur(${s(f, 66, 80, 0, 6)}px)` : undefined }}>
          {ICONES.map((_, i) => {
            const p = pos(i), z = 0.4 + random(`z${i}`) * 0.8, e = mola(f, i * 2, true);
            return (
              <div key={i} style={{ position: "absolute", left: p.x + Math.sin(f / 20) * 40 * z, top: p.y + Math.cos(f / 25) * 30 * z, transform: `scale(${e}) translateZ(0)`, textAlign: "center" }}>
                <Icone i={i} tam={190} />
                <div style={{ fontFamily: "BarlowSemiBold", fontSize: 30, color: "#FFF", marginTop: 8 }}>{ICONES[i].nome}</div>
              </div>
            );
          })}
          <Dock />
        </AbsoluteFill>
        <div style={{ ...vidro, left: 100, right: 100, top: 900, height: 230, borderRadius: 115, display: "flex", justifyContent: "center", alignItems: "center", transform: `scale(${pill})`, opacity: pill }}>
          <div style={{ fontFamily: "BarlowExtraBold", fontSize: 120, color: "#FFF", letterSpacing: -2 }}>MOTION GLASS</div>
        </div>
        <div style={{ ...vidro, left: 540 - 180, top: 520, width: 360, height: 360, borderRadius: 180, display: "flex", justifyContent: "center", alignItems: "center", transform: `scale(${apple}) rotate(${(1 - apple) * -40}deg)`, opacity: apple }}>
          <svg viewBox="0 0 24 24" width={200} height={200}><path d={APPLE} fill="#FFF" /></svg>
        </div>
      </AbsoluteFill>
    </Canal>
  );
};

// ---------- After Effects: abre, fecha, desinstala, tudo cai ----------
const Cursor: React.FC<{ x: number; y: number; clique: boolean }> = ({ x, y, clique }) => (
  <svg width={70} height={100} viewBox="0 0 14 20" style={{ position: "absolute", left: x, top: y, transform: `scale(${clique ? 0.85 : 1})`, filter: "drop-shadow(0 4px 6px rgba(0,0,0,.5))" }}>
    <path d="M 0 0 L 0 16 L 4 12 L 7 19 L 9 18 L 6 11 L 11 11 Z" fill="#000" stroke="#FFF" strokeWidth={1.2} />
  </svg>
);
const caminho = (f: number, pontos: [number, number, number][]) => {
  const ts = pontos.map((p) => p[0]);
  return {
    x: interpolate(f, ts, pontos.map((p) => p[1]), { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }),
    y: interpolate(f, ts, pontos.map((p) => p[2]), { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }),
  };
};
export const FIM_AE = 88;
export const Desinstala: Cena = ({ f }) => {
  const ae = DOCK_AE;
  const c = caminho(f, [[0, 540, 1000], [14, ae.x, ae.y], [38, ae.x, ae.y], [46, 130, 470], [54, 130, 470], [62, ae.x, ae.y], [70, ae.x + 20, ae.y - 150], [72, ae.x + 20, ae.y - 150], [78, 720, 1090]]);
  const clique = [15, 46, 62, 70, 78].some((k) => f >= k && f < k + 3);
  const janela = f < 16 ? 0 : f < 46 ? mola(f, 16) : s(f, 46, 54, 1, 0);
  const menu = f >= 62 && f < 71 ? mola(f, 62) : 0;
  const dialogo = f >= 70 && f < FIM_AE ? mola(f, 70) : 0;
  const prog = s(f, 78, 87, 0, 100, Easing.linear);
  const cai = Math.max(0, f - FIM_AE);
  const queda = (i: number) => `translate(${(random(`qx${i}`) - 0.5) * cai * 6}px, ${cai * cai * (1.2 + random(`qy${i}`))}px) rotate(${(random(`qr${i}`) - 0.5) * cai * 8}deg)`;
  const e = mola(f, FIM_AE + 2, true);
  return (
    <AbsoluteFill style={{ background: "#120A2A" }}>
      <Manchas f={f + 118} />
      <AbsoluteFill style={{ transform: f > FIM_AE && f < FIM_AE + 10 ? tremor(f, 40) : undefined }}>
        <AbsoluteFill style={{ transform: "scale(0.82)" }}>
          {ICONES.map((_, i) => (
            <div key={i} style={{ position: "absolute", left: pos(i).x, top: pos(i).y, transform: queda(i), textAlign: "center" }}>
              <Icone i={i} tam={190} />
              <div style={{ fontFamily: "BarlowSemiBold", fontSize: 30, color: "#FFF", marginTop: 8 }}>{ICONES[i].nome}</div>
            </div>
          ))}
        </AbsoluteFill>
        <div style={{ position: "absolute", inset: 0, transform: queda(99) }}>
          <Dock semAE={f < 15 ? 1 : f < 20 ? 1 + 0.25 * Math.sin(((f - 15) / 5) * Math.PI) : f >= 86 ? s(f, 86, 90, 1, 0) : 1} />
        </div>
        {janela > 0 && (
          <div style={{ position: "absolute", left: 90, top: 420, width: 900, height: 1000, borderRadius: 30, overflow: "hidden", background: "#00005B", boxShadow: "0 40px 100px rgba(0,0,0,.6)", transform: `scale(${janela})`, transformOrigin: `${ae.x - 90}px ${ae.y - 420}px` }}>
            <div style={{ height: 70, background: "#1E1E2E", display: "flex", alignItems: "center", gap: 18, paddingLeft: 26 }}>
              {["#FF5F57", "#FEBC2E", "#28C840"].map((cor) => <div key={cor} style={{ width: 30, height: 30, borderRadius: 15, background: cor }} />)}
            </div>
            <div style={{ fontFamily: "BarlowExtraBold", fontSize: 380, color: "#9999FF", textAlign: "center", lineHeight: 1.2, marginTop: 60 }}>Ae</div>
            <div style={{ fontFamily: "BarlowBold", fontSize: 52, color: "#FFF", textAlign: "center" }}>Adobe After Effects</div>
            <div style={{ margin: "60px 120px 0", height: 16, borderRadius: 8, background: "#222266" }}><div style={{ height: 16, borderRadius: 8, width: `${s(f, 16, 46, 0, 30)}%`, background: "#9999FF" }} /></div>
            <div style={{ fontFamily: "BarlowSemiBold", fontSize: 36, color: "#9999FF", textAlign: "center", marginTop: 26 }}>Carregando plug-ins… (isso demora)</div>
          </div>
        )}
        {menu > 0 && (
          <div style={{ ...vidro, background: "rgba(40,40,50,.75)", left: ae.x - 330, top: ae.y - 470, width: 420, borderRadius: 26, padding: 14, transform: `scale(${menu})`, transformOrigin: "80% 100%" }}>
            {["Abrir", "Mostrar no Finder", "Opções  ▸", "Desinstalar"].map((t, i) => (
              <div key={t} style={{ fontFamily: "BarlowSemiBold", fontSize: 44, color: i === 3 ? "#FFF" : "#DDD", padding: "14px 22px", borderRadius: 14, background: i === 3 && f >= 68 ? "#FF3B30" : "transparent" }}>{t}</div>
            ))}
          </div>
        )}
        {dialogo > 0 && (
          <div style={{ ...vidro, background: "rgba(30,30,40,.82)", left: 110, top: 700, width: 860, borderRadius: 44, padding: 50, textAlign: "center", transform: `scale(${dialogo})` }}>
            <LogoAE tam={170} />
            <div style={{ fontFamily: "BarlowExtraBold", fontSize: 58, color: "#FFF", marginTop: 20 }}>Desinstalar o After Effects?</div>
            {f < 78 ? (
              <div style={{ display: "flex", gap: 30, marginTop: 40 }}>
                <div style={{ flex: 1, padding: 26, borderRadius: 24, background: "rgba(255,255,255,.15)", fontFamily: "BarlowBold", fontSize: 46, color: "#FFF" }}>Cancelar</div>
                <div style={{ flex: 1, padding: 26, borderRadius: 24, background: "#FF3B30", fontFamily: "BarlowBold", fontSize: 46, color: "#FFF" }}>Desinstalar</div>
              </div>
            ) : (
              <div style={{ marginTop: 50, height: 26, borderRadius: 13, background: "rgba(255,255,255,.15)" }}><div style={{ height: 26, borderRadius: 13, width: `${prog}%`, background: "#FF3B30" }} /></div>
            )}
          </div>
        )}
        {f < FIM_AE && <Cursor x={c.x} y={c.y} clique={clique} />}
      </AbsoluteFill>
      {f >= FIM_AE && (
        <>
          <div style={{ ...vidro, background: "rgba(30,30,40,.85)", left: 120, right: 120, top: 260, borderRadius: 40, padding: "26px 40px", fontFamily: "BarlowBold", fontSize: 44, color: "#FFF", transform: `translateY(${(1 - mola(f, FIM_AE)) * -300}px)` }}>🗑 After Effects foi desinstalado.</div>
          <AbsoluteFill style={{ background: VERMELHO, opacity: s(f, FIM_AE, FIM_AE + 6, 0.7, 0) }} />
          <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
            <div style={{ fontFamily: "Anton", fontSize: 280, color: VERMELHO, transform: `scale(${2.2 - 1.2 * e}) rotate(-6deg) ${tremor(f, 10)}`, opacity: e, textShadow: "0 0 60px #000, 0 0 30px rgba(224,20,27,.7)" }}>FUDIDO.</div>
          </AbsoluteFill>
        </>
      )}
    </AbsoluteFill>
  );
};

// ---------- documentário: mapa antigo e gráfico ----------
export const Doc: Cena = ({ f }) => {
  const data = "28 DE OUTUBRO DE 2026";
  const n = Math.floor(s(f, 4, 22, 0, data.length, Easing.linear));
  const rota = s(f, 0, 26);
  return (
    <Canal f={f} n={5} nome="DOCUMENTÁRIO">
      <AbsoluteFill style={{ background: "radial-gradient(circle, #F2E8D0 30%, #B89E6E 100%)", transform: `scale(${1.05 + f * 0.004})` }}>
        <svg width={W} height={H} style={{ position: "absolute" }}>
          {Array.from({ length: 8 }, (_, i) => <line key={`v${i}`} x1={i * 160} y1={0} x2={i * 160} y2={H} stroke="#8a7350" strokeOpacity={0.25} />)}
          {Array.from({ length: 13 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 160} x2={W} y2={i * 160} stroke="#8a7350" strokeOpacity={0.25} />)}
          <path d="M 80 560 C 200 450 330 520 420 470 C 520 420 560 560 470 660 C 400 740 300 820 330 960 C 350 1060 230 1100 150 1000 C 60 880 40 700 80 560 Z" fill="#D9C79E" stroke="#6B5530" strokeWidth={5} />
          <path d="M 620 700 C 760 620 960 660 1010 780 C 1050 900 930 980 870 1100 C 820 1200 700 1180 660 1060 C 620 950 520 800 620 700 Z" fill="#D9C79E" stroke="#6B5530" strokeWidth={5} />
          <g transform="translate(880 470)" opacity={0.7}>
            <polygon points="0,-90 18,-18 90,0 18,18 0,90 -18,18 -90,0 -18,-18" fill="#6B5530" />
            <circle r={26} fill="#F2E8D0" stroke="#6B5530" strokeWidth={4} />
          </g>
          <path d="M 250 760 C 420 640 560 900 760 820 S 900 1000 840 1060" fill="none" stroke={VERMELHO} strokeWidth={9} strokeDasharray="1300" strokeDashoffset={1300 * (1 - rota)} strokeLinecap="round" />
          <g transform={`translate(840 ${1060 - 30 * mola(f, 24, true)})`} opacity={rota > 0.97 ? 1 : 0}>
            <path d="M 0 0 C -30 -40 -30 -80 0 -80 C 30 -80 30 -40 0 0 Z" fill={VERMELHO} />
            <circle cy={-55} r={10} fill="#FFF" />
          </g>
          {[0.35, 0.5, 0.45, 0.7, 0.95].map((v, i) => {
            const h = 330 * v * s(f, 6 + i * 3, 20 + i * 3, 0, 1, Easing.out(Easing.back(1.4)));
            return <rect key={i} x={170 + i * 160} y={1650 - h} width={110} height={h} fill={i === 4 ? VERMELHO : "#6B5530"} />;
          })}
          <line x1={140} y1={1652} x2={940} y2={1652} stroke="#3A2410" strokeWidth={5} />
        </svg>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 80, top: 190, background: VERMELHO, color: "#FFF", fontFamily: "Anton", fontSize: 110, padding: "6px 36px", transform: `translateX(${(1 - mola(f)) * -900}px)` }}>DOCUMENTÁRIO</div>
      <div style={{ position: "absolute", left: 90, top: 360, fontFamily: "BebasNeue", fontSize: 80, color: "#3A2410", letterSpacing: 4 }}>{data.slice(0, n)}<span style={{ opacity: f % 14 < 7 ? 1 : 0, color: VERMELHO }}>|</span></div>
    </Canal>
  );
};
