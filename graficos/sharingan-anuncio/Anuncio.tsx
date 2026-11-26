// Anúncio do SHARINGAN (34,8 s, 16:9): todas as cenas desenhadas em código, sem clipes.
// Tempos das cenas = tempos das palavras na narração decupada (projetos/sharingan/briefing.md).
// O áudio (voz, trilha, efeitos) é mixado depois no ffmpeg; este arquivo só gera a imagem.
import React from "react";
import { AbsoluteFill, Composition, Easing, interpolate, random, registerRoot, spring, useCurrentFrame } from "remotion";
import { useFontes } from "../comum.tsx";
import { Brasas, ESCURO, Olho, VERMELHO } from "./olho.tsx";

const FPS = 30;
const APPLE = "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";
const AE = "M8.54 10.73c-.1-.31-.19-.61-.29-.92s-.19-.6-.27-.89c-.08-.28-.15-.54-.22-.78h-.02c-.09.43-.2.86-.34 1.29-.15.48-.3.98-.46 1.48-.13.51-.29.98-.44 1.4h2.54c-.06-.21-.14-.46-.23-.72-.09-.27-.18-.56-.27-.86zm8.58-.29c-.55-.03-1.07.26-1.33.76-.12.23-.19.47-.22.72h2.109c.26 0 .45 0 .57-.01.08-.01.16-.03.23-.08v-.1c0-.13-.021-.25-.061-.37-.178-.56-.708-.94-1.298-.92zM19.75.3H4.25C1.9.3 0 2.2 0 4.55v14.9c0 2.35 1.9 4.25 4.25 4.25h15.5c2.35 0 4.25-1.9 4.25-4.25V4.55C24 2.2 22.1.3 19.75.3zm-7.04 16.511h-2.09c-.07.01-.14-.041-.16-.11l-.82-2.4H5.92l-.76 2.36c-.02.09-.1.15-.19.14H3.09c-.11 0-.14-.06-.11-.18L6.2 7.39c.03-.1.06-.19.1-.31.04-.21.06-.43.06-.65-.01-.05.03-.1.08-.11h2.59c.07 0 .12.03.13.08l3.65 10.25c.03.11.001.161-.1.161zm7.851-3.991c-.021.189-.031.33-.041.42-.01.07-.069.13-.14.13-.06 0-.17.01-.33.021-.159.02-.35.029-.579.029-.23 0-.471-.04-.73-.04h-3.17c.039.31.14.62.31.89.181.271.431.48.729.601.4.17.841.26 1.281.25.35-.011.699-.04 1.039-.11.311-.039.61-.119.891-.23.05-.039.08-.02.08.08v1.531c0 .039-.01.08-.021.119-.021.03-.04.051-.069.07-.32.14-.65.24-1 .3-.471.09-.94.13-1.42.12-.761 0-1.4-.12-1.92-.35-.49-.211-.921-.541-1.261-.95-.319-.39-.55-.83-.69-1.31-.14-.471-.209-.961-.209-1.461 0-.539.08-1.07.25-1.59.16-.5.41-.96.75-1.37.33-.4.739-.72 1.209-.95.471-.23 1.03-.31 1.67-.31.531-.01 1.06.09 1.55.31.41.18.77.45 1.05.8.26.34.47.72.601 1.14.129.4.189.81.189 1.22 0 .24-.01.45-.019.64z";

type Cena = React.FC<{ f: number; d: number }>;
const s = (f: number, a: number, b: number, de = 0, ate = 1, ease = Easing.inOut(Easing.cubic)) =>
  interpolate(f, [a, b], [de, ate], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
const mola = (f: number, atraso = 0, impacto = false) =>
  spring({ frame: f - atraso, fps: FPS, config: impacto ? { damping: 12, stiffness: 170, mass: 0.7 } : { damping: 200, stiffness: 120, mass: 0.6 } });
const tremor = (f: number, forca: number) => `translate(${(random(`x${f}`) - 0.5) * forca}px, ${(random(`y${f}`) - 0.5) * forca}px)`;

const Fundo: React.FC<{ cor?: string; children?: React.ReactNode }> = ({ cor = `radial-gradient(circle, #2a0507 0%, ${ESCURO} 65%)`, children }) => (
  <AbsoluteFill style={{ background: cor, overflow: "hidden" }}>{children}</AbsoluteFill>
);
const Titulo: React.FC<{ texto: string; f: number; y?: number; tam?: number; cor?: string; fonte?: string; atraso?: number; sombra?: string }> = ({ texto, f, y = 820, tam = 150, cor = "#F5F5F2", fonte = "Anton", atraso = 0, sombra = "0 8px 40px rgba(0,0,0,.7)" }) => {
  const e = mola(f, atraso, true);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: fonte, fontSize: tam, color: cor, letterSpacing: 4, lineHeight: 1, opacity: e, transform: `translateY(${(1 - e) * 60}px) scale(${0.8 + 0.2 * e})`, textShadow: sombra }}>{texto}</div>
  );
};

// ---------- C01 / C06: balões de pergunta ----------
const PERGUNTAS = [
  { t: "Como funciona?", x: 180, y: 140 },
  { t: "Qual é o segredo?", x: 1180, y: 110 },
  { t: "Que IA é essa?", x: 760, y: 330 },
  { t: "Como você edita?", x: 120, y: 560 },
  { t: "Me ensina?? 🙏", x: 1260, y: 520 },
  { t: "É pago?", x: 640, y: 760 },
  { t: "Faz pra mim?", x: 1300, y: 830 },
];
const Baloes: React.FC<{ f: number; sumir?: boolean }> = ({ f, sumir }) => (
  <>
    {PERGUNTAS.map((p, i) => {
      const e = sumir ? 1 - s(f, i * 2, i * 2 + 10) : mola(f, i * 7, true);
      return (
        <div key={i} style={{ position: "absolute", left: p.x, top: p.y + Math.sin((f + i * 9) / 12) * 8, transform: `scale(${e})`, transformOrigin: "left bottom", opacity: Math.min(1, e * 1.5) }}>
          <div style={{ background: "#F5F5F2", color: "#141414", fontFamily: "BarlowExtraBold", fontSize: 54, padding: "22px 40px", borderRadius: 48, boxShadow: "0 12px 40px rgba(0,0,0,.55)" }}>{p.t}</div>
          <div style={{ position: "absolute", left: 40, bottom: -22, width: 0, height: 0, borderLeft: "22px solid transparent", borderRight: "22px solid transparent", borderTop: "30px solid #F5F5F2" }} />
        </div>
      );
    })}
  </>
);
const C01: Cena = ({ f }) => (
  <Fundo>
    <Brasas f={f} />
    <Baloes f={f} />
  </Fundo>
);
const C06: Cena = ({ f }) => {
  const q = mola(f, 16, true);
  return (
    <Fundo cor="#000">
      <Baloes f={f} sumir />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ fontFamily: "Anton", fontSize: 520, color: VERMELHO, opacity: q, transform: `scale(${(0.6 + 0.4 * q) * (1 + 0.04 * Math.sin(f / 4))})`, textShadow: `0 0 80px ${VERMELHO}` }}>?</div>
      </AbsoluteFill>
    </Fundo>
  );
};

// ---------- C02: olho abre + nome ----------
const C02: Cena = ({ f }) => (
  <Fundo>
    <Brasas f={f} />
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", top: -170 }}>
      <Olho abre={s(f, 0, 10, 0, 1, Easing.out(Easing.cubic))} giro={f * 9} tam={1080} />
    </AbsoluteFill>
    <Titulo texto="SHARINGAN" f={f} atraso={6} y={830} tam={190} cor={VERMELHO} sombra={`0 0 50px rgba(224,20,27,.8)`} />
  </Fundo>
);

// ---------- C03 / C14 / C15: linha do tempo ----------
const Linha: React.FC<{ f: number; ae?: boolean; queda?: number }> = ({ f, ae, queda = -1 }) => {
  const cores = ae ? ["#9999FF", "#4FD1C5", "#F6AD55", "#9999FF"] : [VERMELHO, "#F5F5F2", "#8A8A8F", VERMELHO];
  const fundoUI = ae ? "#232323" : "#111114";
  const cai = (i: number) => (queda < 0 ? "" : `translateY(${Math.pow(Math.max(0, queda - i * 1.5), 2) * 2.2}px) rotate(${Math.max(0, queda - i * 1.5) * (i % 2 ? 2.5 : -2)}deg)`);
  return (
    <div style={{ position: "absolute", left: 140, top: 330, width: 1640, height: 600, background: fundoUI, borderRadius: 28, border: `2px solid ${ae ? "#3a3a3a" : "#2a0a0c"}`, boxShadow: "0 30px 80px rgba(0,0,0,.6)", overflow: "visible", transform: cai(0) }}>
      {/* régua */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 60, borderBottom: "2px solid #333", display: "flex" }}>
        {Array.from({ length: 16 }, (_, i) => (
          <div key={i} style={{ flex: 1, borderLeft: "2px solid #333", color: "#777", fontFamily: "BarlowBold", fontSize: 24, paddingLeft: 8, paddingTop: 14 }}>{`0:${String(i * 2).padStart(2, "0")}`}</div>
        ))}
      </div>
      {[0, 1, 2, 3].map((t) => (
        <div key={t} style={{ position: "absolute", left: 20, right: 20, top: 90 + t * 125, height: 100, background: "#0007", borderRadius: 12, transform: cai(t + 1) }}>
          {Array.from({ length: ae ? 3 : 6 }, (_, k) => {
            const w = ae ? 520 : 230;
            const alvo = k * (w + 12) + (t % 2) * 60;
            const e = ae ? 1 : mola(f, t * 3 + k * 2);
            const x = ae ? alvo : interpolate(e, [0, 1], [1700, alvo]);
            return (
              <div key={k} style={{ position: "absolute", left: x, top: 10, width: w, height: 80, borderRadius: 10, background: cores[t], opacity: ae ? 0.55 : 0.9 }}>
                {ae && Array.from({ length: 9 }, (_, j) => (
                  <div key={j} style={{ position: "absolute", left: 20 + j * 55, top: 28, width: 22, height: 22, background: "#FFF", transform: "rotate(45deg)", opacity: 0.85 }} />
                ))}
              </div>
            );
          })}
        </div>
      ))}
      {/* agulha */}
      <div style={{ position: "absolute", top: 0, bottom: 0, left: ae ? 100 + f * 1.2 : (f * 38) % 1640, width: 4, background: ae ? "#4FD1C5" : VERMELHO, boxShadow: `0 0 20px ${ae ? "#4FD1C5" : VERMELHO}` }} />
      {!ae && f > 8 && (f % 10 < 5) && <div style={{ position: "absolute", top: -70, left: ((f * 38) % 1640) - 30, fontSize: 60 }}>✂️</div>}
    </div>
  );
};
const C03: Cena = ({ f }) => (
  <Fundo>
    <Linha f={f} />
    <Titulo texto="QUALQUER VÍDEO" f={f} y={110} tam={150} />
  </Fundo>
);
const LogoAE: React.FC<{ tam: number }> = ({ tam }) => (
  <svg viewBox="0 0.3 24 23.4" width={tam} height={tam}>
    <rect x={0} y={0.3} width={24} height={23.4} rx={4.25} fill="#9999FF" />
    <path d={AE} fill="#00005B" />
  </svg>
);
const C14: Cena = ({ f }) => {
  const e = mola(f, 0, true);
  const pct = Math.floor(s(f, 0, 43, 1, 3, Easing.linear));
  return (
    <Fundo cor="#161616">
      <Linha f={f} ae />
      <div style={{ position: "absolute", left: 140, top: 70, display: "flex", alignItems: "center", gap: 40, transform: `scale(${e})`, transformOrigin: "left center" }}>
        <LogoAE tam={200} />
        <div style={{ fontFamily: "Anton", fontSize: 130, color: "#F5F5F2", letterSpacing: 3 }}>AFTER EFFECTS</div>
      </div>
      <div style={{ position: "absolute", right: 160, top: 960, fontFamily: "BarlowBold", fontSize: 44, color: "#aaa" }}>Renderizando… {pct}% · faltam 9 h</div>
    </Fundo>
  );
};
const C15: Cena = ({ f }) => {
  const e = mola(f, 4, true);
  return (
    <Fundo cor="#161616">
      <AbsoluteFill style={{ transform: tremor(f, f < 12 ? 40 : 6) }}>
        <Linha f={f + 44} ae queda={f} />
        <div style={{ position: "absolute", left: 140, top: 70, display: "flex", alignItems: "center", gap: 40, transform: `translateY(${f * f * 1.5}px) rotate(${-f * 1.2}deg)` }}>
          <LogoAE tam={200} />
          <div style={{ fontFamily: "Anton", fontSize: 130, color: "#F5F5F2" }}>AFTER EFFECTS</div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: VERMELHO, opacity: s(f, 0, 6, 0.7, 0) }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ fontFamily: "Anton", fontSize: 300, color: VERMELHO, transform: `scale(${2.2 - 1.2 * e}) rotate(-4deg)`, opacity: e, textShadow: "0 0 60px #000, 0 0 30px rgba(224,20,27,.7)" }}>FUDIDO.</div>
      </AbsoluteFill>
    </Fundo>
  );
};

// ---------- C04 / C05: prompt ----------
const C04: Cena = ({ f, d }) => {
  const frase = "edita esse vídeo pra mim";
  const n = Math.floor(s(f, 4, d - 14, 0, frase.length, Easing.linear));
  const envia = mola(f, d - 8, true);
  return (
    <Fundo>
      <div style={{ position: "absolute", left: 260, top: 420, width: 1400, height: 200, borderRadius: 100, background: "#141418", border: `3px solid ${VERMELHO}`, boxShadow: `0 0 ${40 + 20 * Math.sin(f / 5)}px rgba(224,20,27,.55)`, display: "flex", alignItems: "center", paddingLeft: 80, transform: `scale(${mola(f) * 0.1 + 0.9})` }}>
        <div style={{ fontFamily: "BarlowSemiBold", fontSize: 72, color: "#F5F5F2" }}>
          {frase.slice(0, n)}
          <span style={{ opacity: f % 16 < 8 ? 1 : 0, color: VERMELHO }}>|</span>
        </div>
        <div style={{ position: "absolute", right: 30, width: 140, height: 140, borderRadius: 70, background: VERMELHO, display: "flex", justifyContent: "center", alignItems: "center", transform: `scale(${1 - 0.15 * envia + 0.15 * envia * envia})`, fontSize: 80, color: "#FFF", fontFamily: "BarlowExtraBold" }}>↑</div>
      </div>
      <Titulo texto="UM ÚNICO PROMPT" f={f} y={190} tam={110} cor="#8A8A8F" />
    </Fundo>
  );
};
const C05: Cena = ({ f }) => {
  const e = mola(f, 0, true);
  return (
    <Fundo cor={VERMELHO}>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", flexDirection: "row", gap: 50, transform: `${tremor(f, f < 6 ? 30 : 0)} scale(${1.6 - 0.6 * e})` }}>
        <div style={{ fontFamily: "Anton", fontSize: 560, color: "#FFF", lineHeight: 1 }}>1</div>
        <div style={{ fontFamily: "Anton", fontSize: 260, color: ESCURO, lineHeight: 1 }}>PROMPT</div>
      </AbsoluteFill>
    </Fundo>
  );
};

// ---------- C07: grade dos estilos ----------
const ESTILOS = [
  { nome: "PIXEL ART", fundo: "repeating-conic-gradient(#3B1F6B 0 25%, #4C2A85 0 50%) 0 0 / 60px 60px", cor: "#FFE14D" },
  { nome: "CARTOON", fundo: "radial-gradient(circle, #E8D3A8 30%, #7A5A2E 120%)", cor: "#3A2410" },
  { nome: "MOTION GLASS", fundo: "linear-gradient(135deg, #FF2D55, #5856D6 50%, #FF9500)", cor: "#FFF" },
  { nome: "TERROR & DOC", fundo: "radial-gradient(circle, #3a0000, #000 80%)", cor: VERMELHO },
];
const C07: Cena = ({ f }) => {
  const ativo = Math.floor(f / 9) % 4;
  return (
    <Fundo cor="#000">
      {ESTILOS.map((e, i) => {
        const m = mola(f, i * 3);
        const on = i === ativo;
        return (
          <div key={i} style={{ position: "absolute", left: 160 + (i % 2) * 820, top: 90 + Math.floor(i / 2) * 470, width: 780, height: 430, borderRadius: 30, background: e.fundo, transform: `scale(${m * (on ? 1.04 : 0.96)})`, border: on ? `6px solid ${VERMELHO}` : "6px solid #222", boxShadow: on ? `0 0 60px rgba(224,20,27,.7)` : "none", display: "flex", justifyContent: "center", alignItems: "center", filter: on ? "none" : "brightness(.45)" }}>
            <div style={{ fontFamily: "Anton", fontSize: 100, color: e.cor, textShadow: "0 6px 20px rgba(0,0,0,.5)" }}>{e.nome}</div>
          </div>
        );
      })}
    </Fundo>
  );
};

// ---------- C08 / C09: pixel art ----------
const N = 31;
const corPixelOlho = (i: number, j: number, giro: number) => {
  const dx = i - 15, dy = j - 15, r = Math.hypot(dx, dy);
  if (Math.abs(dy) > 11 * (1 - (dx / 16) ** 2)) return null;
  if (r > 11.5) return "#D8D0E8";
  if (r > 10.2) return "#5C0004";
  if (r < 2.6) return "#0A0010";
  for (let k = 0; k < 3; k++) {
    const a = ((giro + k * 120) * Math.PI) / 180;
    if (Math.hypot(dx - Math.sin(a) * 6.2, dy + Math.cos(a) * 6.2) < 1.7) return "#0A0010";
    const b = a - 0.42;
    if (Math.hypot(dx - Math.sin(b) * 6.6, dy + Math.cos(b) * 6.6) < 0.95) return "#0A0010";
  }
  if (r > 5.6 && r < 6.6) return "#A00010";
  return r < 5 ? "#FF4A3A" : VERMELHO;
};
const Estrelas: React.FC<{ f: number }> = ({ f }) => (
  <>
    {Array.from({ length: 30 }, (_, i) => (
      <div key={i} style={{ position: "absolute", left: (i * 397) % 1900, top: (i * 223) % 1060, width: 12, height: 12, background: "#FFE14D", opacity: (f + i * 5) % 20 < 10 ? 1 : 0.2 }} />
    ))}
  </>
);
const TextoPixel: React.FC<{ texto: string; f: number; y: number; cor?: string }> = ({ texto, f, y, cor = "#FFE14D" }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: "BebasNeue", fontSize: 150, color: cor, letterSpacing: 12, textShadow: "8px 8px 0 #000, -4px -4px 0 #FF2D9A", transform: `translateY(${f < 8 ? (8 - Math.floor(f / 2) * 2) * 10 : 0}px)` }}>{texto}</div>
);
const C08: Cena = ({ f }) => {
  const cel = 24;
  const giro = Math.floor(f / 3) * 30; // gira em passos, como animação 8-bit
  return (
    <Fundo cor="repeating-conic-gradient(#2A1550 0 25%, #331A61 0 50%) 0 0 / 48px 48px">
      <Estrelas f={f} />
      <svg width={N * cel} height={N * cel} style={{ position: "absolute", left: 960 - (N * cel) / 2, top: 30, shapeRendering: "crispEdges" }}>
        {Array.from({ length: N * N }, (_, k) => {
          const i = k % N, j = Math.floor(k / N);
          const c = corPixelOlho(i, j, giro);
          return c ? <rect key={k} x={i * cel} y={j * cel} width={cel} height={cel} fill={c} /> : null;
        })}
      </svg>
      <TextoPixel texto="PIXEL ART" f={f} y={800} />
    </Fundo>
  );
};
const CORACAO = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];
const Bitmap: React.FC<{ linhas: string[]; cel: number; cor: string }> = ({ linhas, cel, cor }) => (
  <svg width={linhas[0].length * cel} height={linhas.length * cel} style={{ shapeRendering: "crispEdges" }}>
    {linhas.flatMap((l, j) => [...l].map((ch, i) => (ch === "X" ? <rect key={`${i}-${j}`} x={i * cel} y={j * cel} width={cel} height={cel} fill={cor} /> : null)))}
  </svg>
);
const C09: Cena = ({ f }) => {
  const cel = 26, W = 22, H = 16;
  const pulo = Math.abs(Math.sin(f / 5));
  const amassa = pulo < 0.15 ? 0.85 : 1;
  const celulas: React.ReactNode[] = [];
  const dentro = (i: number, j: number) => j <= 15 && j >= 0 && ((i - 10.5) / 10.5) ** 2 + ((j - 15) / 13) ** 2 <= 1;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      if (!dentro(i, j)) continue;
      const borda = !dentro(i - 1, j) || !dentro(i + 1, j) || !dentro(i, j - 1);
      let c = borda ? "#1E7A3A" : j < 6 ? "#8CF5A5" : "#5BE37D";
      if ((i === 7 || i === 14) && (j === 8 || j === 9)) c = "#0A0010";
      if ((i === 7 || i === 14) && j === 8) c = "#0A0010";
      if ((i === 5 || i === 6 || i === 15 || i === 16) && j === 11) c = "#FF8FB8";
      if (j === 11 && i >= 9 && i <= 12) c = "#0A0010";
      celulas.push(<rect key={`${i}-${j}`} x={i * cel} y={j * cel} width={cel} height={cel} fill={c} />);
    }
  return (
    <Fundo cor="repeating-conic-gradient(#2A1550 0 25%, #331A61 0 50%) 0 0 / 48px 48px">
      <Estrelas f={f} />
      {Array.from({ length: 8 }, (_, i) => {
        const t = (f * 4 + i * 45) % 360;
        return <div key={i} style={{ position: "absolute", left: 300 + ((i * 211) % 1300), top: 760 - t * 2, opacity: 1 - t / 360 }}><Bitmap linhas={CORACAO} cel={14} cor="#FF2D9A" /></div>;
      })}
      <svg width={W * cel} height={H * cel} style={{ position: "absolute", left: 960 - (W * cel) / 2, top: 300 - pulo * 160, shapeRendering: "crispEdges", transform: `scaleY(${amassa}) scaleX(${2 - amassa})`, transformOrigin: "center bottom" }}>{celulas}</svg>
      <div style={{ position: "absolute", left: 960 - 260, top: 735, width: 520, height: 30, background: "#0005", transform: `scaleX(${1.2 - pulo * 0.5})` }} />
      <TextoPixel texto="FOFO DEMAIS" f={f} y={800} cor="#FF8FB8" />
    </Fundo>
  );
};

// ---------- C10 / C11: cartoon anos 30 ----------
const Filme: React.FC<{ f: number }> = ({ f }) => (
  <>
    {Array.from({ length: 120 }, (_, i) => (
      <div key={i} style={{ position: "absolute", left: random(`gx${f}-${i}`) * 1920, top: random(`gy${f}-${i}`) * 1080, width: 3, height: 3, borderRadius: 2, background: i % 2 ? "#000" : "#FFF", opacity: 0.35 }} />
    ))}
    {[0, 1].map((k) => (random(`r${Math.floor(f / 3)}-${k}`) > 0.4 ? <div key={k} style={{ position: "absolute", left: random(`rx${Math.floor(f / 3)}-${k}`) * 1920, top: 0, bottom: 0, width: 2, background: "#2a1a08", opacity: 0.5 }} /> : null))}
    <AbsoluteFill style={{ background: "radial-gradient(circle, transparent 40%, rgba(40,20,0,.85) 100%)" }} />
    <AbsoluteFill style={{ background: "#000", opacity: random(`fl${f}`) * 0.12 }} />
  </>
);
const SEPIA = "radial-gradient(circle, #EEDCB5 20%, #C9A86A 100%)";
const C10: Cena = ({ f }) => {
  const e = mola(f, 0, true);
  return (
    <Fundo cor={SEPIA}>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `rotate(${Math.sin(f / 3) * 1.2}deg) scale(${0.85 + 0.15 * e})` }}>
        <div style={{ border: "14px double #3A2410", borderRadius: 40, padding: "50px 120px", textAlign: "center", background: "#F3E4C2" }}>
          <div style={{ fontFamily: "BarlowExtraBold", fontSize: 60, color: "#7A5A2E", letterSpacing: 18 }}>★ ESTILO ★</div>
          <div style={{ fontFamily: "Anton", fontSize: 260, color: "#3A2410", lineHeight: 1.05 }}>CARTOON</div>
          <div style={{ fontFamily: "BarlowExtraBold", fontSize: 70, color: "#7A5A2E", letterSpacing: 24 }}>ANTIGO</div>
        </div>
      </AbsoluteFill>
      <Filme f={f} />
    </Fundo>
  );
};
const Boneco: React.FC<{ f: number }> = ({ f }) => {
  const b = Math.abs(Math.sin(f / 4)) * 40;
  const braco = Math.sin(f / 4) * 60;
  return (
    <svg viewBox="0 0 400 420" width={620} height={651} style={{ overflow: "visible" }}>
      <g transform={`translate(0 ${-b})`} stroke="#140A02" strokeLinecap="round" fill="none">
        <path d={`M 150 220 Q 90 ${170 - braco} 60 ${120 - braco}`} strokeWidth={14} />
        <path d={`M 250 220 Q 310 ${170 + braco} 340 ${120 + braco}`} strokeWidth={14} />
        <path d={`M 175 280 Q ${160 - braco / 3} 330 ${150 - braco / 2} ${380 + b}`} strokeWidth={14} />
        <path d={`M 225 280 Q ${240 + braco / 3} 330 ${250 + braco / 2} ${380 + b}`} strokeWidth={14} />
        <ellipse cx={150 - braco / 2} cy={392 + b} rx={36} ry={18} fill="#140A02" />
        <ellipse cx={250 + braco / 2} cy={392 + b} rx={36} ry={18} fill="#140A02" />
        <circle cx={200} cy={220} r={85} fill="#140A02" />
        <ellipse cx={170} cy={195} rx={22} ry={34} fill="#FFF8E8" stroke="none" />
        <ellipse cx={230} cy={195} rx={22} ry={34} fill="#FFF8E8" stroke="none" />
        <path d="M 165 205 l 10 -18 a 12 16 0 1 0 -10 18 z" fill="#140A02" stroke="none" />
        <path d="M 225 205 l 10 -18 a 12 16 0 1 0 -10 18 z" fill="#140A02" stroke="none" />
        <path d="M 160 250 Q 200 290 240 250" stroke="#FFF8E8" strokeWidth={10} />
        <circle cx={60} cy={120 - braco} r={28} fill="#FFF8E8" strokeWidth={6} />
        <circle cx={340} cy={120 + braco} r={28} fill="#FFF8E8" strokeWidth={6} />
      </g>
    </svg>
  );
};
const C11: Cena = ({ f, d }) => {
  const iris = s(f, d - 12, d, 1400, 0, Easing.in(Easing.cubic));
  return (
    <Fundo cor="#000">
      <AbsoluteFill style={{ background: SEPIA, clipPath: `circle(${iris}px at 50% 45%)` }}>
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", top: -40 }}>
          <Boneco f={f} />
        </AbsoluteFill>
        <div style={{ position: "absolute", left: 0, right: 0, top: 900, textAlign: "center", fontFamily: "Anton", fontSize: 110, color: "#3A2410" }}>MUITO LEGAL!</div>
        <Filme f={f} />
      </AbsoluteFill>
    </Fundo>
  );
};

// ---------- C12 / C13: motion glass ----------
const Manchas: React.FC<{ f: number }> = ({ f }) => (
  <>
    {[
      ["#FF2D55", 300, 300],
      ["#5856D6", 1400, 250],
      ["#FF9500", 1100, 800],
      ["#30D158", 400, 850],
    ].map(([c, x, y], i) => (
      <div key={i} style={{ position: "absolute", left: (x as number) + Math.sin((f + i * 30) / 25) * 160 - 380, top: (y as number) + Math.cos((f + i * 20) / 30) * 120 - 380, width: 760, height: 760, borderRadius: 380, background: c as string, filter: "blur(120px)", opacity: 0.9 }} />
    ))}
  </>
);
const vidro: React.CSSProperties = { position: "absolute", background: "rgba(255,255,255,0.16)", backdropFilter: "blur(28px) saturate(170%)", border: "2px solid rgba(255,255,255,0.5)", borderRadius: 48, boxShadow: "0 30px 80px rgba(0,0,0,.25), inset 0 2px 0 rgba(255,255,255,.6)" };
const C12: Cena = ({ f }) => (
  <Fundo cor="#1B1033">
    <Manchas f={f} />
    {[
      { x: 220, y: 200, w: 560, h: 380, a: 0 },
      { x: 900, y: 130, w: 760, h: 260, a: 4 },
      { x: 880, y: 460, w: 480, h: 480, a: 8 },
      { x: 360, y: 640, w: 440, h: 300, a: 12 },
    ].map((c, i) => {
      const e = mola(f, c.a);
      return (
        <div key={i} style={{ ...vidro, left: c.x, top: c.y + (1 - e) * 120 + Math.sin((f + i * 15) / 18) * 12, width: c.w, height: c.h, opacity: e, padding: 40 }}>
          {i === 1 && <div style={{ fontFamily: "BarlowExtraBold", fontSize: 90, color: "#FFF" }}>Motion Glass</div>}
          {i === 0 && [0.9, 0.6, 0.75].map((w, k) => <div key={k} style={{ height: 34, width: `${w * 100}%`, background: "rgba(255,255,255,.55)", borderRadius: 17, marginBottom: 34 }} />)}
          {i === 2 && <div style={{ width: 300, height: 300, margin: "50px auto", borderRadius: 150, border: "26px solid rgba(255,255,255,.7)", borderRightColor: "transparent", transform: `rotate(${f * 6}deg)` }} />}
          {i === 3 && <div style={{ fontFamily: "BarlowExtraBold", fontSize: 130, color: "#FFF" }}>{Math.round(s(f, 6, 40, 0, 98))}%</div>}
        </div>
      );
    })}
  </Fundo>
);
const C13: Cena = ({ f }) => {
  const e = mola(f, 0, true);
  const lente = interpolate(f, [0, 52], [-200, 2100]);
  return (
    <Fundo cor="#1B1033">
      <Manchas f={f + 66} />
      <div style={{ ...vidro, left: 960 - 230, top: 110, width: 460, height: 460, borderRadius: 230, display: "flex", justifyContent: "center", alignItems: "center", transform: `scale(${e})` }}>
        <svg viewBox="0 0 24 24" width={240} height={240}><path d={APPLE} fill="#FFF" /></svg>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 650, textAlign: "center", fontFamily: "BarlowExtraBold", fontSize: 190, color: "#FFF", letterSpacing: -2, opacity: mola(f, 5) }}>MOTION GLASS</div>
      <div style={{ ...vidro, left: lente - 170, top: 610, width: 340, height: 340, borderRadius: 170, background: "rgba(255,255,255,0.08)", backdropFilter: "blur(3px) saturate(220%) brightness(1.15)" }} />
    </Fundo>
  );
};

// ---------- C16 / C17: terror ----------
const VHS: React.FC<{ f: number }> = ({ f }) => (
  <>
    <AbsoluteFill style={{ background: "repeating-linear-gradient(0deg, rgba(0,0,0,.35) 0 2px, transparent 2px 5px)" }} />
    <div style={{ position: "absolute", left: 0, right: 0, top: (f * 23) % 1080, height: 40, background: "rgba(255,255,255,.06)" }} />
    <div style={{ position: "absolute", left: 70, top: 50, fontFamily: "BarlowBold", fontSize: 54, color: "#FFF" }}>
      <span style={{ color: "#F00", opacity: f % 20 < 10 ? 1 : 0 }}>●</span> REC
    </div>
    <div style={{ position: "absolute", right: 70, bottom: 50, fontFamily: "BarlowBold", fontSize: 48, color: "#FFF" }}>{`03:14:${String(7 + Math.floor(f / 30)).padStart(2, "0")} AM`}</div>
  </>
);
const C16: Cena = ({ f }) => {
  const luz = random(`luz${Math.floor(f / 2)}`) > 0.25 ? 1 : 0.15;
  return (
    <Fundo cor="#000">
      <AbsoluteFill style={{ background: "repeating-linear-gradient(0deg, #3a2a22 0 70px, #1a120e 70px 76px), repeating-linear-gradient(90deg, transparent 0 150px, #1a120e 150px 156px)", opacity: 0.9 * luz }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${48 + Math.sin(f / 10) * 12}% 48%, rgba(255,240,210,.25) 0%, transparent 22%, rgba(0,0,0,.92) 42%)` }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ width: 200, height: 520, borderRadius: "100px 100px 30px 30px", background: "#000", opacity: s(f, 8, 40, 0, 0.95), filter: "blur(5px)", transform: `translateX(${Math.sin(f / 7) * 12}px) scale(${s(f, 8, 70, 0.7, 1.1)})` }} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 880, textAlign: "center", fontFamily: "BarlowBold", fontSize: 60, color: "#ddd", opacity: s(f, 20, 34) * luz, letterSpacing: 6 }}>tem alguém aí?</div>
      <VHS f={f} />
    </Fundo>
  );
};
const C17: Cena = ({ f }) => {
  const e = mola(f, 0, true);
  const off = 10 + random(`o${f}`) * 14;
  return (
    <Fundo cor="radial-gradient(circle, #2a0000, #000 75%)">
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `${tremor(f, 22)} scale(${1.4 - 0.4 * e})` }}>
        {[["#00FFFF", -off], ["#FF0000", off], [VERMELHO, 0]].map(([c, o], i) => (
          <div key={i} style={{ position: "absolute", fontFamily: "Anton", fontSize: 360, color: c as string, opacity: i === 2 ? 1 : 0.6, transform: `translateX(${o}px)`, mixBlendMode: i === 2 ? "normal" : "screen", letterSpacing: 10 }}>TERROR</div>
        ))}
      </AbsoluteFill>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} style={{ position: "absolute", left: random(`s${i}`) * 1900, top: 0, height: 1080, width: 3, background: "#000", opacity: 0.6, transform: `rotate(${(random(`a${i}`) - 0.5) * 8}deg)` }} />
      ))}
      <VHS f={f + 70} />
    </Fundo>
  );
};

// ---------- C18: documentário ----------
const C18: Cena = ({ f }) => {
  const data = "28 DE OUTUBRO DE 2026";
  const n = Math.floor(s(f, 6, 26, 0, data.length, Easing.linear));
  const rota = s(f, 0, 30);
  return (
    <Fundo cor="radial-gradient(circle, #F2E8D0 30%, #C8B48A 100%)">
      <AbsoluteFill style={{ transform: `scale(${1 + f * 0.003})` }}>
        <svg width={1920} height={1080} style={{ position: "absolute" }}>
          {Array.from({ length: 12 }, (_, i) => <line key={`v${i}`} x1={i * 170} y1={0} x2={i * 170} y2={1080} stroke="#8a7350" strokeOpacity={0.25} />)}
          {Array.from({ length: 7 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 170} x2={1920} y2={i * 170} stroke="#8a7350" strokeOpacity={0.25} />)}
          <path d="M 300 760 C 520 600 640 820 900 640 S 1300 380 1560 470" fill="none" stroke={VERMELHO} strokeWidth={8} strokeDasharray="1800" strokeDashoffset={1800 * (1 - rota)} strokeLinecap="round" />
          <circle cx={300} cy={760} r={16} fill="#3A2410" />
          <g transform={`translate(1560 ${470 - 40 * mola(f, 26, true)})`} opacity={rota > 0.98 ? 1 : 0}>
            <path d="M 0 0 C -30 -40 -30 -80 0 -80 C 30 -80 30 -40 0 0 Z" fill={VERMELHO} />
            <circle cy={-55} r={10} fill="#FFF" />
          </g>
        </svg>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 120, top: 110, background: VERMELHO, color: "#FFF", fontFamily: "Anton", fontSize: 110, padding: "6px 36px", transform: `translateX(${(1 - mola(f)) * -900}px)` }}>DOCUMENTÁRIO</div>
      <div style={{ position: "absolute", left: 130, top: 290, fontFamily: "BebasNeue", fontSize: 90, color: "#3A2410", letterSpacing: 4 }}>{data.slice(0, n)}<span style={{ opacity: f % 14 < 7 ? 1 : 0, color: VERMELHO }}>|</span></div>
    </Fundo>
  );
};

// ---------- C19: os 4 estilos em cortes rápidos ----------
const C19: Cena = ({ f, d }) => {
  const partes: [Cena, number][] = [[C08, 20], [C11, 20], [C13, 20], [C17, 6]];
  const k = Math.min(3, Math.floor((f / d) * 4));
  const [Comp, desloca] = partes[k];
  const local = f - Math.floor((k * d) / 4);
  return (
    <AbsoluteFill>
      <Comp f={local + desloca} d={60} />
      <AbsoluteFill style={{ background: "#FFF", opacity: s(local, 0, 3, 0.6, 0) }} />
    </AbsoluteFill>
  );
};

// ---------- C20 / C21: o olho volta ----------
const C20: Cena = ({ f, d }) => (
  <Fundo cor="#000">
    <Brasas f={f} />
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `scale(${s(f, 0, d, 0.9, 2.6, Easing.in(Easing.quad))})` }}>
      <Olho abre={s(f, 0, 6)} giro={f * 14} brilho={1 + 0.5 * Math.sin(f / 3)} tam={1700} />
    </AbsoluteFill>
  </Fundo>
);
const C21: Cena = ({ f }) => (
  <Fundo>
    <Brasas f={f} />
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", top: -170, transform: `scale(${0.95 + f * 0.002})` }}>
      <Olho abre={1} giro={f * 4} funde={1} mangekyou={s(f, 0, 8, 0, 1, Easing.out(Easing.back(1.6)))} tam={1080} />
    </AbsoluteFill>
    <Titulo texto="SHARINGAN" f={f} atraso={6} y={800} tam={210} cor={VERMELHO} sombra="0 0 60px rgba(224,20,27,.85)" />
    <AbsoluteFill style={{ background: "#FFF", opacity: s(f, 0, 7, 0.9, 0) }} />
  </Fundo>
);

// ---------- roteiro ----------
const CENAS: [number, Cena][] = [
  [0, C01], [1.86, C02], [3.04, C03], [4.62, C04], [6.52, C05], [7.58, C06], [9.34, C07], [11.38, C08], [13.34, C09],
  [15.04, C10], [16.76, C11], [19.38, C12], [21.58, C13], [23.32, C14], [24.76, C15], [25.98, C16], [28.34, C17],
  [29.08, C18], [30.2, C19], [32.18, C20], [33.54, C21],
];
const FIM = 34.8;
const DUR = Math.round(FIM * FPS);

export const Anuncio: React.FC = () => {
  useFontes();
  const quadro = useCurrentFrame();
  const i = CENAS.findLastIndex(([t]) => quadro >= Math.round(t * FPS));
  const ini = Math.round(CENAS[i][0] * FPS);
  const fim = Math.round((CENAS[i + 1]?.[0] ?? FIM) * FPS);
  const Comp = CENAS[i][1];
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Comp f={quadro - ini} d={fim - ini} />
      <AbsoluteFill style={{ background: "radial-gradient(circle, transparent 55%, rgba(0,0,0,.45) 100%)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

registerRoot(() => <Composition id="anuncio" component={Anuncio} width={1920} height={1080} fps={FPS} durationInFrames={DUR} />);
