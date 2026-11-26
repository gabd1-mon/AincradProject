// Prévias de 5 s (9:16) dos moldes prontos, para o cartão da aba Moldes. Cada estilo desenhado só em código, sem
// mídia de terceiros: SaaS motion, terminal ASCII, dossiê de documentário e 3D low-poly (Three.js). Os moldes de
// referência usam o kit universal (estilo-livre) com o tema.json deles, e os antigos reaproveitam as cenas do Reels.
import React, { useMemo } from "react";
import { AbsoluteFill, Composition, Easing, random, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFontes } from "../comum.tsx";
import { H, mola, s, tremor, W } from "../sharingan-reels/base.tsx";
import { Backroom } from "../sharingan-reels/Backroom.tsx";
import { Cartoon, Glass } from "../sharingan-reels/Estilos.tsx";
import { Animal, CameraSegue, Cenario3D, Luz3D, PASSO, ceuDe, useModelo } from "../moldes/livre/Animal3D.tsx";

const DUR = 150;

// ---------- SaaS motion: fundo claro com manchas de cor que flutuam, texto letra a letra com desfoque, câmera que nunca
// para (aproxima com freio e segue derivando), interface que entra girando com motion blur, chips flutuando em
// profundidade, cursor com rastro que clica (ondas + faíscas), brilho que passa no cartão e painel que se preenche
const AZUL = "#2F6BFF";
const ROXO = "#8B5CF6";
const freio = Easing.bezier(0.16, 1, 0.3, 1); // sai rápido e freia longo, sem tranco (curva 100/30 do After Effects)
const macio = Easing.bezier(0.45, 0, 0.2, 1);
const Chip: React.FC<{ f: number; de: number; x: number; y: number; z: number; children: React.ReactNode }> = ({ f, de, x, y, z, children }) => {
  const e = s(f, de, de + 28, 0, 1, freio);
  return (
    <div style={{ position: "absolute", left: x, top: y + Math.sin((f + de) / 22) * 10 * z, transform: `translateY(${(1 - e) * 60}px) scale(${0.85 + 0.15 * e})`, opacity: e, filter: `blur(${(1 - e) * 10 + (z < 0.8 ? 1.5 : 0)}px)`, background: "rgba(255,255,255,.92)", borderRadius: 28, padding: "18px 26px", boxShadow: "0 24px 60px rgba(20,30,70,.16)", fontFamily: "BarlowSemiBold", fontSize: 32, color: "#14161C", display: "flex", alignItems: "center", gap: 14, whiteSpace: "nowrap" }}>{children}</div>
  );
};
const SaaS: React.FC = () => {
  const f = useCurrentFrame();
  // câmera: aproxima com freio e segue derivando devagar até o fim (nunca congela)
  const cam = s(f, 0, 50, 1.4, 1.04, freio) - s(f, 50, DUR, 0, 0.06, macio);
  const giro = s(f, 0, DUR, -4, 3, macio);
  const palavra = "Comece agora";
  const sobe = s(f, 30, 62, 0, 1, freio);
  const cartao = s(f, 34, 74, 0, 1, freio);
  const velCartao = s(f, 34, 50, 1, 0) * (1 - s(f, 50, 60));
  const clique = 96;
  // cursor: curva de Bézier suave até o botão
  const t = s(f, 62, clique, 0, 1, macio);
  const cx = (1 - t) ** 2 * 1010 + 2 * (1 - t) * t * 900 + t * t * 470, cy = (1 - t) ** 2 * 1820 + 2 * (1 - t) * t * 1200 + t * t * 860;
  const aperta = 1 - 0.18 * Math.sin(s(f, clique - 2, clique + 8, 0, Math.PI));
  const depois = s(f, clique + 4, clique + 44, 0, 1, freio);
  const brilho = s(f, 78, 108, -0.4, 1.4, macio);
  const pct = Math.round(s(f, clique + 8, clique + 44, 0, 128, freio));
  return (
    <AbsoluteFill style={{ background: "#F5F6FA", overflow: "hidden" }}>
      <AbsoluteFill style={{ backgroundImage: "linear-gradient(#E3E6EE 2px, transparent 2px), linear-gradient(90deg, #E3E6EE 2px, transparent 2px)", backgroundSize: "90px 90px", opacity: 0.55, transform: `translateY(${-f * 0.4}px)` }} />
      {[[AZUL, 120, 700, 30], [ROXO, 760, 1100, 40], ["#22D3EE", 300, 1500, 26]].map(([c, x, y, v], i) => (
        <div key={i} style={{ position: "absolute", left: (x as number) + Math.sin(f / (v as number) + i) * 90, top: (y as number) + Math.cos(f / (v as number) + i * 2) * 70, width: 700, height: 700, borderRadius: "50%", background: c as string, filter: "blur(150px)", opacity: 0.22 }} />
      ))}
      <AbsoluteFill style={{ transform: `scale(${cam}) rotate(${giro * 0.15}deg)`, perspective: 1800 }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 820 - sobe * 540, textAlign: "center", fontFamily: "BarlowBold", fontSize: 130 - sobe * 38, color: "#14161C", letterSpacing: -2 }}>
          {palavra.split("").map((l, i) => {
            const e = s(f, 3 + i * 1.8, 20 + i * 1.8, 0, 1, freio);
            return <span key={i} style={{ display: "inline-block", whiteSpace: "pre", opacity: e, filter: `blur(${(1 - e) * 16}px)`, transform: `translateY(${(1 - e) * 46}px) rotateX(${(1 - e) * 70}deg)` }}>{l}</span>;
          })}
          <div style={{ fontFamily: "BarlowSemiBold", fontSize: 44, letterSpacing: 0, opacity: sobe, transform: `translateY(${(1 - sobe) * 20}px)`, background: `linear-gradient(90deg, ${AZUL}, ${ROXO})`, WebkitBackgroundClip: "text", color: "transparent" }}>seu painel em segundos</div>
        </div>
        <div style={{ position: "absolute", left: 110, top: 600, width: 860, height: 980, background: "#FFF", borderRadius: 40, boxShadow: `0 ${40 + 30 * velCartao}px ${120 + 60 * velCartao}px rgba(20,30,70,.18)`, opacity: cartao, filter: `blur(${velCartao * 10}px)`, transform: `translateX(${(1 - cartao) * 520}px) rotateY(${(1 - cartao) * -32 + giro * 0.6}deg) rotateX(${giro * -0.4}deg) rotateZ(${(1 - cartao) * 7}deg)`, overflow: "hidden" }}>
          <div style={{ height: 80, borderBottom: "2px solid #EEF0F4", display: "flex", alignItems: "center", gap: 14, paddingLeft: 34 }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <div key={c} style={{ width: 22, height: 22, borderRadius: 11, background: c }} />)}
          </div>
          <div style={{ position: "absolute", left: 0, top: 80, bottom: 0, width: 200, background: "#F7F8FB" }}>
            {[0, 1, 2, 3].map((i) => <div key={i} style={{ margin: "36px 30px 0", height: 22, borderRadius: 11, background: i === 0 ? AZUL : "#DDE1EA", width: (i === 0 ? 120 : 100 + (i % 2) * 30) * s(f, 50 + i * 4, 70 + i * 4, 0, 1, freio) }} />)}
          </div>
          <div style={{ position: "absolute", left: 250, top: 130, right: 50 }}>
            <div style={{ fontFamily: "BarlowBold", fontSize: 50, color: "#14161C" }}>Projetos</div>
            <div style={{ position: "relative", marginTop: 30, display: "inline-flex", alignItems: "center", gap: 14, background: `linear-gradient(135deg, ${AZUL}, ${ROXO})`, color: "#FFF", fontFamily: "BarlowBold", fontSize: 40, padding: "22px 36px", borderRadius: 22, transform: `scale(${f >= clique - 1 ? 1 - 0.06 * Math.sin(s(f, clique - 1, clique + 9, 0, Math.PI)) : 1})`, boxShadow: `0 14px 34px rgba(47,107,255,${0.25 + 0.2 * Math.sin(f / 8) ** 2})` }}>
              + Novo projeto
              {[0, 8].map((atraso) => <div key={atraso} style={{ position: "absolute", inset: 0, borderRadius: 22, border: `4px solid ${AZUL}`, opacity: s(f, clique + atraso, clique + atraso + 22, 0.7, 0), transform: `scale(${s(f, clique + atraso, clique + atraso + 22, 1, 1.6, freio)})` }} />)}
            </div>
            {[0.82, 0.55, 0.68].map((v, i) => (
              <div key={i} style={{ marginTop: 44, opacity: s(f, clique + 4 + i * 4, clique + 18 + i * 4), transform: `translateX(${(1 - s(f, clique + 4 + i * 4, clique + 24 + i * 4, 0, 1, freio)) * 40}px)` }}>
                <div style={{ fontFamily: "BarlowSemiBold", fontSize: 30, color: "#6B7080" }}>{["Edição", "Legendas", "Motions"][i]}</div>
                <div style={{ marginTop: 10, height: 20, borderRadius: 10, background: "#EEF0F4" }}><div style={{ height: 20, borderRadius: 10, width: `${v * s(f, clique + 6 + i * 4, clique + 40 + i * 4, 0, 100, freio)}%`, background: `linear-gradient(90deg, ${AZUL}, ${ROXO})` }} /></div>
              </div>
            ))}
            <svg width={560} height={220} style={{ marginTop: 40, overflow: "visible" }}>
              <defs><linearGradient id="areaSaas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={AZUL} stopOpacity=".25" /><stop offset="1" stopColor={AZUL} stopOpacity="0" /></linearGradient></defs>
              <path d="M 0 190 C 80 170 120 120 190 130 S 320 60 400 70 S 500 20 560 10 L 560 220 L 0 220 Z" fill="url(#areaSaas)" opacity={depois} />
              <path d="M 0 190 C 80 170 120 120 190 130 S 320 60 400 70 S 500 20 560 10" fill="none" stroke={AZUL} strokeWidth={8} strokeLinecap="round" strokeDasharray={700} strokeDashoffset={700 * (1 - depois)} />
              <circle cx={560} cy={10} r={12 * s(f, clique + 40, clique + 50, 0, 1, freio)} fill={AZUL} />
            </svg>
          </div>
          {/* brilho que atravessa o cartão */}
          <div style={{ position: "absolute", top: -200, bottom: -200, left: `${brilho * 100}%`, width: 160, background: "linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent)", transform: "rotate(18deg)" }} />
        </div>
        <Chip f={f} de={58} x={40} y={520} z={1}><span style={{ width: 18, height: 18, borderRadius: 9, background: "#22C55E" }} />online agora</Chip>
        <Chip f={f} de={70} x={700} y={1500} z={0.7}><span style={{ color: AZUL, fontFamily: "BarlowBold" }}>+{pct}%</span> retenção</Chip>
        <Chip f={f} de={84} x={60} y={1640} z={1.2}><span style={{ width: 44, height: 44, borderRadius: 22, background: `linear-gradient(135deg, #FF9F0A, #FF375F)` }} />3 vídeos editados</Chip>
        {/* faíscas do clique */}
        {f >= clique && f < clique + 18 && Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2, d = s(f, clique, clique + 18, 10, 90, freio);
          return <div key={i} style={{ position: "absolute", left: 470 + Math.cos(a) * d, top: 860 + Math.sin(a) * d, width: 12, height: 12, borderRadius: 6, background: i % 2 ? AZUL : ROXO, opacity: s(f, clique + 8, clique + 18, 1, 0) }} />;
        })}
        <div style={{ position: "absolute", left: 540 - 260, top: 1760, width: 520, background: "#14161C", color: "#FFF", borderRadius: 30, fontFamily: "BarlowSemiBold", fontSize: 36, padding: "24px 30px", textAlign: "center", opacity: s(f, clique + 20, clique + 30), transform: `translateY(${(1 - mola(f, clique + 20)) * 80}px)`, boxShadow: "0 20px 50px rgba(0,0,0,.3)" }}>✓ Projeto criado</div>
        {/* rastro e cursor */}
        {[3, 2, 1].map((k) => {
          const tk = s(f - k * 2, 62, clique, 0, 1, macio);
          const kx = (1 - tk) ** 2 * 1010 + 2 * (1 - tk) * tk * 900 + tk * tk * 470, ky = (1 - tk) ** 2 * 1820 + 2 * (1 - tk) * tk * 1200 + tk * tk * 860;
          return f > 62 && f < clique + 4 ? <div key={k} style={{ position: "absolute", left: kx, top: ky, width: 20, height: 20, borderRadius: 10, background: AZUL, opacity: 0.12 * (4 - k) }} /> : null;
        })}
        <svg width={70} height={90} viewBox="0 0 24 30" style={{ position: "absolute", left: cx, top: cy, opacity: s(f, 60, 68) * (1 - s(f, clique + 30, clique + 40)), transform: `scale(${aperta})`, transformOrigin: "0 0", filter: "drop-shadow(0 8px 12px rgba(0,0,0,.3))" }}>
          <path d="M2 2 L2 24 L8 18 L12 28 L16 26 L12 17 L20 17 Z" fill="#14161C" stroke="#FFF" strokeWidth={1.6} strokeLinejoin="round" />
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- terminal ASCII: CRT verde, linhas digitadas, letreiro em blocos e barra de progresso
const VERDE = "#39FF7A";
const GLIFOS: Record<string, string[]> = {
  E: ["█████", "█    ", "████ ", "█    ", "█████"], D: ["████ ", "█   █", "█   █", "█   █", "████ "], I: ["█████", "  █  ", "  █  ", "  █  ", "█████"],
  T: ["█████", "  █  ", "  █  ", "  █  ", "  █  "], A: [" ███ ", "█   █", "█████", "█   █", "█   █"],
};
const Terminal: React.FC = () => {
  const f = useCurrentFrame();
  const linhas: [number, string][] = [[4, "> sharingan --estilo terminal"], [26, "[ OK ] carregando fontes"], [36, "[ OK ] lendo a narração"], [96, "> renderizar --formato 9:16"]];
  const digita = (de: number, t: string) => t.slice(0, Math.max(0, Math.floor((f - de) * 1.6)));
  const banner = "EDITA".split("");
  const pct = Math.round(s(f, 104, 140, 0, 100, Easing.linear));
  const pisca = 0.94 + 0.06 * random(`tf${f}`);
  const txt: React.CSSProperties = { fontFamily: "Consolas, 'Courier New', monospace", color: VERDE, textShadow: `0 0 10px ${VERDE}, 0 0 26px rgba(57,255,122,.5)` };
  return (
    <AbsoluteFill style={{ background: "#020804", opacity: pisca }}>
      <AbsoluteFill style={{ padding: "300px 60px", ...txt, fontSize: 50, lineHeight: 1.6 }}>
        <div style={{ borderBottom: `3px solid ${VERDE}`, paddingBottom: 14, marginBottom: 30, fontSize: 38 }}>SHARINGAN.EXE ── modo texto ── 80x24</div>
        {linhas.slice(0, 3).map(([de, t], i) => f >= de && <div key={i}>{digita(de, t)}</div>)}
        <pre style={{ margin: "70px 0", fontFamily: "inherit", fontSize: 56, lineHeight: 1.05 }}>
          {[0, 1, 2, 3, 4].map((r) => (
            <div key={r} style={{ opacity: f >= 48 + r * 5 ? 1 : 0 }}>{banner.map((l) => GLIFOS[l][r]).join(" ")}</div>
          ))}
        </pre>
        <div style={{ opacity: f >= 76 ? 1 : 0, fontSize: 76, marginBottom: 50 }}>vídeos {f >= 84 ? <span style={{ background: VERDE, color: "#020804", padding: "0 10px" }}>COMPLEXOS</span> : ""}</div>
        {f >= 96 && <div style={{ marginTop: 40 }}>{digita(96, linhas[3][1])}</div>}
        {f >= 104 && <div>[{"#".repeat(Math.round(pct / 5)).padEnd(20, ".")}] {pct}%</div>}
        {f >= 142 && <div>[ OK ] pronto</div>}
        <span style={{ display: "inline-block", width: 28, height: 50, background: VERDE, opacity: f % 16 < 8 ? 1 : 0, verticalAlign: "middle" }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "repeating-linear-gradient(0deg, rgba(0,0,0,.35) 0 3px, transparent 3px 6px)" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: (f * 23) % H, height: 140, background: "linear-gradient(transparent, rgba(57,255,122,.07), transparent)" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.9) 100%)", boxShadow: "inset 0 0 120px #000" }} />
    </AbsoluteFill>
  );
};

// ---------- dossiê: quadro escuro, mapa que pinta de vermelho e escorre, foto presa com fita, recorte de jornal
// com marca-texto, carimbo e legenda de uma palavra em serifa itálica
const PAIS = "M 300 400 L 360 380 L 400 340 L 470 360 L 520 320 L 590 350 L 650 330 L 700 380 L 760 390 L 790 450 L 850 480 L 880 540 L 860 600 L 830 640 L 840 700 L 790 750 L 760 820 L 700 850 L 660 920 L 600 960 L 570 1030 L 520 1060 L 470 1110 L 430 1090 L 440 1030 L 400 980 L 350 950 L 330 880 L 280 840 L 270 770 L 230 720 L 250 650 L 220 600 L 260 540 L 240 480 Z";
const Fita: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => (
  <div style={{ position: "absolute", left: x, top: y, width: 150, height: 46, background: "rgba(230,225,205,.75)", transform: `rotate(${r}deg)`, boxShadow: "0 2px 4px rgba(0,0,0,.3)" }} />
);
const Dossie: React.FC = () => {
  const f = useCurrentFrame();
  const pinta = s(f, 6, 34, 0, 1, Easing.out(Easing.cubic));
  const escorre = s(f, 30, 70, 0, 1, Easing.out(Easing.quad));
  const foto = mola(f, 44, true);
  const jornal = mola(f, 72);
  const marca = s(f, 86, 100);
  const carimbo = f >= 112 ? mola(f, 112, true) : 0;
  const palavras: [number, string][] = [[0, "entenda"], [28, "o"], [40, "colapso"], [72, "em"], [86, "detalhes"], [112, "agora."]];
  const palavra = [...palavras].reverse().find(([de]) => f >= de)![1];
  return (
    <AbsoluteFill style={{ background: "#121212", overflow: "hidden", transform: f >= 112 && f < 118 ? tremor(f, 18) : undefined }}>
      <AbsoluteFill style={{ opacity: 0.18 }}>
        <svg width="100%" height="100%"><filter id="papelDossie"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .6 0" /></filter><rect width="100%" height="100%" filter="url(#papelDossie)" /></svg>
      </AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${1.08 - f * 0.0006}) translateY(${-60 + f * 0.3}px)` }}>
        <svg width={W} height={H}>
          <defs><clipPath id="pintaDossie"><circle cx={300} cy={430} r={pinta * 1000} /></clipPath></defs>
          <path d={PAIS} fill="#ECE8E0" stroke="#bdb8ad" strokeWidth={3} />
          <g clipPath="url(#pintaDossie)">
            <path d={PAIS} fill="#D7141A" />
            {[[380, 900, 90], [470, 1040, 150], [560, 1000, 70], [700, 860, 120], [820, 640, 80], [300, 760, 60]].map(([x, y, l], i) => (
              <path key={i} d={`M ${x - 16} ${y - 10} L ${x - 10} ${y + l * escorre} Q ${x} ${y + l * escorre + 22} ${x + 10} ${y + l * escorre} L ${x + 16} ${y - 10} Z`} fill="#D7141A" />
            ))}
          </g>
        </svg>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 640, top: 250, width: 330, height: 390, background: "#F4F1EA", padding: 18, boxShadow: "0 18px 40px rgba(0,0,0,.6)", transform: `translateX(${(1 - foto) * 600}px) rotate(${6 - foto * 2}deg)` }}>
        <div style={{ width: "100%", height: 290, background: "linear-gradient(180deg, #8a8a8a, #3a3a3a)", position: "relative", overflow: "hidden", filter: "grayscale(1) contrast(1.2)" }}>
          <div style={{ position: "absolute", left: 105, top: 60, width: 90, height: 90, borderRadius: "50%", background: "#1c1c1c" }} />
          <div style={{ position: "absolute", left: 60, top: 150, width: 180, height: 200, borderRadius: "90px 90px 0 0", background: "#1c1c1c" }} />
        </div>
        <div style={{ marginTop: 14, display: "inline-block", background: "#F2C230", fontFamily: "BarlowBold", fontSize: 28, padding: "2px 12px", transform: "rotate(-4deg)" }}>+4 ANOS</div>
        <Fita x={90} y={-24} r={-6} />
      </div>
      <div style={{ position: "absolute", left: 70, top: 1120, width: 900, background: "#EFEBE2", padding: "34px 40px", boxShadow: "0 20px 50px rgba(0,0,0,.7)", fontFamily: "Georgia, serif", color: "#1a1a1a", transform: `translateY(${(1 - jornal) * 900}px) rotate(-2deg)` }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "BarlowBold", fontSize: 26, letterSpacing: 2 }}><span>GAZETA DO DIA</span><span>29/10</span></div>
        <div style={{ fontSize: 64, lineHeight: 1.1, marginTop: 18, fontWeight: 700 }}>
          <span style={{ backgroundImage: "linear-gradient(#F2E230, #F2E230)", backgroundRepeat: "no-repeat", backgroundSize: `${marca * 100}% 70%`, backgroundPosition: "0 80%" }}>Mercado despenca 20%</span> e investidores correm
        </div>
        {[0, 1, 2].map((i) => <div key={i} style={{ marginTop: 16, height: 14, background: "#c9c4b8", width: `${92 - i * 14}%` }} />)}
        <Fita x={380} y={-26} r={3} />
      </div>
      {carimbo > 0 && (
        <div style={{ position: "absolute", left: 200, top: 1460, border: "10px solid #D7141A", color: "#D7141A", fontFamily: "Georgia, serif", fontWeight: 700, fontSize: 110, padding: "4px 34px", letterSpacing: 6, opacity: 0.9, mixBlendMode: "screen", transform: `rotate(-11deg) scale(${2.2 - 1.2 * carimbo})` }}>NÃO FECHA</div>
      )}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 150, textAlign: "center", fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 64, color: "#EDEDED" }}>{palavra}</div>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,.75) 100%)" }} />
    </AbsoluteFill>
  );
};

// ---------- 3D low-poly: deserto facetado e um burro de verdade (modelo CC0 com animação de andar) que vira raio X
// com o órgão em destaque; câmera que gira devagar e segue o bicho; legenda de uma palavra
const CameraLowPoly: React.FC<{ f: number }> = ({ f }) => {
  const anda = (f - 75) * PASSO.andar;
  const giro = s(f, 0, DUR, -0.9, 0.5, Easing.inOut(Easing.sin));
  const dist = s(f, 0, 60, 10, 7.2, Easing.out(Easing.cubic)) + s(f, 110, 150, 0, 1.2);
  return <CameraSegue alvo={[Math.cos(0.5) * anda, Math.sin(0.5) * anda]} giro={giro} dist={dist} altura={f < 110 ? 2.4 : s(f, 110, 150, 2.4, 1.1)} />;
};
const LowPoly: React.FC = () => {
  const f = useCurrentFrame();
  const raiox = s(f, 58, 66) * (1 - s(f, 104, 112));
  const burro = useModelo("modelos/burro.glb");
  const palavras: [number, string][] = [[0, "Você"], [24, "sabia?"], [58, "Reserva"], [84, "de água"], [110, "Sertão"]];
  const palavra = [...palavras].reverse().find(([de]) => f >= de)![1];
  const rotulo = s(f, 66, 74) * (1 - s(f, 104, 108));
  return (
    <AbsoluteFill style={{ background: ceuDe() }}>
      <ThreeCanvas width={W} height={H} gl={{ antialias: true, alpha: true }} shadows camera={{ fov: 50, near: 0.1, far: 120 }}>
        <Luz3D />
        <CameraLowPoly f={f} />
        <Cenario3D tipo="deserto" />
        {burro && <Animal g={burro} f={f} raiox={raiox} acao="andar" anda={(f - 75) * PASSO.andar} />}
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 160, top: 560, fontFamily: "BarlowExtraBold", fontSize: 64, color: "#FFD43B", WebkitTextStroke: "3px #1A1A1A", transform: `rotate(-6deg) scale(${0.6 + 0.4 * rotulo})`, opacity: rotulo }}>TANQUE DE RESERVA</div>
      <div key={palavra} style={{ position: "absolute", left: 0, right: 0, top: 1560, textAlign: "center", fontFamily: "BarlowExtraBold", fontSize: 76, color: "#FFF", textShadow: "0 4px 14px rgba(0,0,0,.55)", transform: `scale(${0.9 + 0.1 * mola(f, palavras.find(([, p]) => p === palavra)![0], true)})` }}>{palavra}</div>
    </AbsoluteFill>
  );
};

// ---------- Apple glass (vidro líquido): tela de ajustes clara; uma bolha de vidro é arrastada pelo dedo, aumenta e
// entorta o que passa embaixo, estica com a velocidade e cai no botão, que liga
const IOS = { verde: "#34C759", cinza: "#E5E5EA", texto: "#1C1C1E", suave: "#8E8E93" };
const LINHAS: [string, string, string][] = [["#0A84FF", "✈", "Modo avião"], ["#34C759", "📶", "Wi-Fi"], ["#FF9500", "🔔", "Notificações"], ["#5856D6", "🌙", "Foco"], ["#FF2D55", "🎵", "Sons"], ["#8E8E93", "⚙", "Geral"]];
const TelaAjustes: React.FC<{ liga: number }> = ({ liga }) => (
  <AbsoluteFill style={{ background: "radial-gradient(circle at 20% 15%, #FF9F0A 0, transparent 38%), radial-gradient(circle at 85% 40%, #BF5AF2 0, transparent 40%), radial-gradient(circle at 25% 80%, #0A84FF 0, transparent 45%), radial-gradient(circle at 80% 95%, #FF375F 0, transparent 40%), #F2F2F7", fontFamily: "BarlowSemiBold", color: IOS.texto }}>
    <div style={{ position: "absolute", left: 70, top: 230, fontFamily: "BarlowExtraBold", fontSize: 110, color: "#FFF", textShadow: "0 4px 20px rgba(0,0,0,.2)" }}>Ajustes</div>
    <div style={{ position: "absolute", left: 60, right: 60, top: 400, height: 180, background: "rgba(255,255,255,.72)", borderRadius: 40, display: "flex", alignItems: "center", gap: 34, padding: "0 40px" }}>
      <div style={{ width: 120, height: 120, borderRadius: 60, background: "linear-gradient(135deg, #FF9F0A, #FF375F)", fontSize: 64, display: "flex", justifyContent: "center", alignItems: "center" }}>🙂</div>
      <div><div style={{ fontSize: 50 }}>Sua conta</div><div style={{ fontSize: 34, color: IOS.suave }}>ID, nuvem e mais</div></div>
    </div>
    <div style={{ position: "absolute", left: 60, right: 60, top: 640, background: "rgba(255,255,255,.72)", borderRadius: 40, overflow: "hidden" }}>
      {LINHAS.map(([cor, g, nome], i) => (
        <div key={nome} style={{ height: 150, display: "flex", alignItems: "center", gap: 34, padding: "0 40px", borderTop: i ? "2px solid #EEE" : undefined }}>
          <div style={{ width: 84, height: 84, borderRadius: 22, background: cor, fontSize: 46, display: "flex", justifyContent: "center", alignItems: "center", color: "#FFF" }}>{g}</div>
          <div style={{ flex: 1, fontSize: 48 }}>{nome}</div>
          {i === 0 ? (
            <div style={{ width: 150, height: 90, borderRadius: 45, background: liga > 0.5 ? IOS.verde : IOS.cinza, position: "relative" }}>
              <div style={{ position: "absolute", top: 6, left: 6 + liga * 60, width: 78, height: 78, borderRadius: 39, background: "#FFF", boxShadow: "0 4px 10px rgba(0,0,0,.2)" }} />
            </div>
          ) : <div style={{ fontSize: 50, color: "#C7C7CC" }}>›</div>}
        </div>
      ))}
    </div>
  </AbsoluteFill>
);
// caminho do dedo: [quadro, x, y]
const ARRASTO: [number, number, number][] = [[12, 540, 1560], [40, 330, 760], [66, 760, 1000], [88, 300, 1300], [112, 870, 715]];
const ondeBolha = (f: number) => {
  let i = 0;
  while (i < ARRASTO.length - 1 && f >= ARRASTO[i + 1][0]) i++;
  const [q0, x0, y0] = ARRASTO[i], [q1, x1, y1] = ARRASTO[Math.min(i + 1, ARRASTO.length - 1)];
  const t = q1 === q0 ? 1 : s(f, q0, q1, 0, 1, Easing.inOut(Easing.cubic));
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
};
const AppleGlass: React.FC = () => {
  const f = useCurrentFrame();
  const { x, y } = ondeBolha(f), antes = ondeBolha(f - 1);
  const vx = x - antes.x, vy = y - antes.y, vel = Math.min(1, Math.hypot(vx, vy) / 45), ang = Math.atan2(vy, vx);
  const nasce = mola(f, 4, true), cai = s(f, 112, 124);
  const R = 185 * nasce * (1 - cai * 0.55);
  const liga = s(f, 114, 122);
  const titulo = mola(f, 120);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <TelaAjustes liga={liga} />
      {R > 2 && (
        <div style={{ position: "absolute", left: x - R, top: y - R, width: R * 2, height: R * 2, borderRadius: "50%", overflow: "hidden", transform: `rotate(${ang}rad) scale(${1 + vel * 0.28}, ${1 - vel * 0.18}) rotate(${-ang}rad)`, boxShadow: "0 40px 70px rgba(0,0,0,.28), 0 0 0 2px rgba(255,255,255,.95), inset 0 0 0 10px rgba(255,255,255,.35), inset 14px 18px 26px rgba(255,255,255,.9), inset -18px -22px 34px rgba(30,40,80,.28), inset 0 0 60px rgba(120,190,255,.45)", opacity: 1 - cai * 0.9 }}>
          <div style={{ position: "absolute", left: R - x, top: R - y, width: W, height: H, transform: "scale(1.5)", transformOrigin: `${x}px ${y}px`, filter: "saturate(1.6) contrast(1.08) brightness(1.04)" }}>
            <TelaAjustes liga={liga} />
          </div>
          <div style={{ position: "absolute", left: R * 0.28, top: R * 0.18, width: R * 0.7, height: R * 0.34, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(255,255,255,.85), rgba(255,255,255,0) 70%)" }} />
        </div>
      )}
      {f > 8 && f < 114 && <div style={{ position: "absolute", left: x - 34, top: y - 34, width: 68, height: 68, borderRadius: 34, background: "rgba(255,255,255,.35)", border: "3px solid rgba(255,255,255,.9)", boxShadow: "0 6px 16px rgba(0,0,0,.25)" }} />}
      <div style={{ position: "absolute", left: 0, right: 0, top: 1660, textAlign: "center", fontFamily: "BarlowExtraBold", fontSize: 96, color: "#FFF", textShadow: "0 6px 24px rgba(0,0,0,.35)", opacity: titulo, transform: `translateY(${(1 - titulo) * 40}px)` }}>vidro líquido</div>
    </AbsoluteFill>
  );
};

// ---------- mapa antigo: pergaminho com textura e bordas queimadas, costas com hachura, mar com ondas, rosa dos
// ventos detalhada, rota pontilhada com navio, nomes em serifa itálica, data digitada e câmera que avança
const TINTA_MAPA = "#3B2A17";
const ILHA_A = "M 120 520 L 180 470 L 260 480 L 300 430 L 380 450 L 440 420 L 480 470 L 470 540 L 520 590 L 500 660 L 430 690 L 410 760 L 340 800 L 300 880 L 230 900 L 190 850 L 200 780 L 140 730 L 150 650 L 100 600 Z";
const ILHA_B = "M 640 860 L 720 820 L 800 840 L 870 800 L 950 830 L 990 900 L 970 980 L 1000 1060 L 950 1130 L 880 1150 L 820 1220 L 740 1210 L 700 1140 L 640 1110 L 620 1030 L 660 970 L 610 920 Z";
const ROTA = "M 330 640 C 450 700 520 760 600 820 S 700 920 760 990";
const MapaAntigo: React.FC = () => {
  const f = useCurrentFrame();
  const rota = s(f, 20, 100, 0, 1, Easing.inOut(Easing.cubic));
  const data = "1500 · A ROTA";
  const n = Math.floor(s(f, 6, 40, 0, data.length, Easing.linear));
  const zoom = s(f, 0, DUR, 1.0, 1.18, Easing.inOut(Easing.sin));
  const pino = f >= 100 ? mola(f, 100, true) : 0;
  const caminho = useMemo(() => { const el = document.createElementNS("http://www.w3.org/2000/svg", "path"); el.setAttribute("d", ROTA); return el; }, []);
  const tot = caminho.getTotalLength(), pt = caminho.getPointAtLength(tot * rota), pt2 = caminho.getPointAtLength(Math.min(tot, tot * rota + 2));
  const ang = (Math.atan2(pt2.y - pt.y, pt2.x - pt.x) * 180) / Math.PI;
  const nome = (x: number, y: number, t: string, de: number, tam = 46) => <text x={x} y={y} fontFamily="Georgia, serif" fontStyle="italic" fontSize={tam} fill={TINTA_MAPA} opacity={s(f, de, de + 12)} letterSpacing={3}>{t}</text>;
  return (
    <AbsoluteFill style={{ background: "#1a1209", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${zoom}) translate(${-s(f, 0, DUR, 0, 40)}px, ${-s(f, 0, DUR, 0, 60)}px)`, transformOrigin: "55% 50%" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <filter id="pergaminho"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="4" seed="7" /><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .42  0 0 0 0 .25  0 0 0 .55 0" /><feComposite in2="SourceGraphic" operator="in" /></filter>
            <filter id="fibras"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" /><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .2  0 0 0 0 .1  0 0 0 .22 0" /><feComposite in2="SourceGraphic" operator="in" /></filter>
            <filter id="borda"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="11" result="r" /><feDisplacementMap in="SourceGraphic" in2="r" scale="60" /></filter>
            <pattern id="hachura" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="14" stroke={TINTA_MAPA} strokeWidth="2" opacity=".35" /></pattern>
            <radialGradient id="queima" cx="50%" cy="50%" r="62%"><stop offset="60%" stopColor="#000" stopOpacity="0" /><stop offset="88%" stopColor="#5a3510" stopOpacity=".55" /><stop offset="100%" stopColor="#1a0d03" stopOpacity=".95" /></radialGradient>
            <mask id="folhaMapa"><rect x="40" y="70" width={W - 80} height={H - 140} fill="#fff" filter="url(#borda)" /></mask>
          </defs>
          <g mask="url(#folhaMapa)">
            <rect width={W} height={H} fill="#E8D4A8" />
            <rect width={W} height={H} fill="#fff" filter="url(#pergaminho)" />
            <rect width={W} height={H} fill="#fff" filter="url(#fibras)" />
            {Array.from({ length: 9 }, (_, i) => <line key={`m${i}`} x1={i * 135} y1={0} x2={i * 135} y2={H} stroke={TINTA_MAPA} strokeOpacity=".18" strokeDasharray="4 10" />)}
            {Array.from({ length: 15 }, (_, i) => <line key={`p${i}`} x1={0} y1={i * 135} x2={W} y2={i * 135} stroke={TINTA_MAPA} strokeOpacity=".18" strokeDasharray="4 10" />)}
            {Array.from({ length: 22 }, (_, i) => {
              const ox = 60 + ((i * 197) % 960), oy = 300 + ((i * 331) % 1300);
              return <path key={`o${i}`} d={`M ${ox} ${oy} q 14 -12 28 0 q 14 12 28 0`} fill="none" stroke={TINTA_MAPA} strokeOpacity=".35" strokeWidth="2.5" transform={`translate(${Math.sin(f / 12 + i) * 4} 0)`} />;
            })}
            {[ILHA_A, ILHA_B].map((d, i) => (
              <g key={i}>
                {[26, 16, 8].map((w, k) => <path key={k} d={d} fill="none" stroke={TINTA_MAPA} strokeOpacity={0.08 + k * 0.05} strokeWidth={w} strokeLinejoin="round" />)}
                <path d={d} fill="#D9BE86" stroke={TINTA_MAPA} strokeWidth="4" strokeLinejoin="round" />
                <path d={d} fill="url(#hachura)" />
              </g>
            ))}
            {[[260, 620], [300, 700], [220, 700], [820, 960], [870, 1040], [780, 1060]].map(([mx, my], i) => <path key={`mt${i}`} d={`M ${mx - 26} ${my} L ${mx} ${my - 34} L ${mx + 26} ${my}`} fill="#C9A86A" stroke={TINTA_MAPA} strokeWidth="3" />)}
            <path d={ROTA} fill="none" stroke="#8E1B12" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${tot * rota} ${tot}`} opacity=".9" />
            {rota > 0 && rota < 1 && (
              <g transform={`translate(${pt.x} ${pt.y}) rotate(${ang})`}>
                <path d="M -30 6 L 30 6 L 20 20 L -22 20 Z" fill="#5B3A1E" stroke={TINTA_MAPA} strokeWidth="2" />
                <line x1="0" y1="6" x2="0" y2="-40" stroke={TINTA_MAPA} strokeWidth="3" />
                <path d="M 2 -38 Q 26 -20 2 0 Z" fill="#F4E6C4" stroke={TINTA_MAPA} strokeWidth="2" />
              </g>
            )}
            <g transform={`translate(760 ${990 - 40 * pino})`} opacity={pino}>
              <path d="M 0 40 C -26 6 -26 -30 0 -30 C 26 -30 26 6 0 40 Z" fill="#8E1B12" stroke="#3B0A06" strokeWidth="3" />
              <circle cy={-6} r={9} fill="#F4E6C4" />
            </g>
            <g transform={`translate(820 430) rotate(${s(f, 0, DUR, -20, 0)})`}>
              <circle r="150" fill="none" stroke={TINTA_MAPA} strokeWidth="3" opacity=".7" />
              <circle r="136" fill="none" stroke={TINTA_MAPA} strokeWidth="1.5" opacity=".6" />
              {Array.from({ length: 32 }, (_, i) => <line key={i} x1="0" y1={-136} x2="0" y2={i % 4 ? -126 : -114} stroke={TINTA_MAPA} strokeWidth="2" transform={`rotate(${i * 11.25})`} />)}
              {[0, 90, 180, 270].map((r) => <g key={r} transform={`rotate(${r})`}><path d="M 0 -120 L 18 -18 L 0 0 Z" fill={TINTA_MAPA} /><path d="M 0 -120 L -18 -18 L 0 0 Z" fill="#D9BE86" stroke={TINTA_MAPA} strokeWidth="2" /></g>)}
              {[45, 135, 225, 315].map((r) => <g key={r} transform={`rotate(${r})`}><path d="M 0 -80 L 11 -11 L 0 0 Z" fill="#8E1B12" /><path d="M 0 -80 L -11 -11 L 0 0 Z" fill="#D9BE86" stroke={TINTA_MAPA} strokeWidth="1.5" /></g>)}
              <circle r="14" fill="#D9BE86" stroke={TINTA_MAPA} strokeWidth="3" />
              <text y="-160" textAnchor="middle" fontFamily="Georgia, serif" fontSize="44" fontWeight="700" fill={TINTA_MAPA}>N</text>
            </g>
            {nome(170, 560, "Terra Velha", 30)}
            {nome(700, 900, "Ilha Nova", 70)}
            {nome(420, 1450, "Mar das Calmarias", 50, 40)}
            <rect width={W} height={H} fill="url(#queima)" />
          </g>
        </svg>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1560, textAlign: "center", fontFamily: "Georgia, serif", fontWeight: 700, fontSize: 76, color: TINTA_MAPA, letterSpacing: 6, textShadow: "0 2px 0 rgba(255,240,200,.6)" }}>{data.slice(0, n)}<span style={{ opacity: f % 14 < 7 && n < data.length ? 1 : 0 }}>|</span></div>
    </AbsoluteFill>
  );
};

// ---------- moldes antigos: um trecho de 5 s das cenas do Reels
const trecho = (C: React.FC<{ f: number; d: number }>, inicio = 0): React.FC => () => <C f={useCurrentFrame() + inicio} d={DUR} />;

const PREVIAS: Record<string, React.FC> = {
  "saas-motion": SaaS, "terminal-ascii": Terminal, "documentario-dossie": Dossie, "3d-explicativo": LowPoly,
  "cartoon-anos-30": trecho(Cartoon, 8), "documentario-mapa-antigo": MapaAntigo, "apple-glass": AppleGlass, "backroom-3d": trecho(Backroom, 8),
};
const ComFontes: React.FC<{ C: React.FC }> = ({ C }) => {
  useFontes();
  return <C />;
};

export const Previas: React.FC = () => (
  <>
    {Object.entries(PREVIAS).map(([id, C]) => (
      <Composition key={id} id={`previa-${id}`} component={() => <ComFontes C={C} />} width={W} height={H} fps={30} durationInFrames={DUR} />
    ))}
  </>
);
