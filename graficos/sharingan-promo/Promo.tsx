// Anúncio do SHARINGAN, 30 s em 9:16, sem voz: só a música sintetizada (scripts/gerar-musica-promo.ts).
// 16 cenas de 1,8 s (um compasso cada; a última vai até o fim). Tudo desenhado em código; reaproveita o olho,
// o kit pixel art e o kit universal dos moldes de referência.
import React from "react";
import { AbsoluteFill, Audio, Easing, Sequence, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useFontes } from "../comum.tsx";
import { Brasas, Olho } from "../sharingan-anuncio/olho.tsx";
import { PECAS_PIXEL } from "../moldes/pixel-art/PixelArte.tsx";
import { Sprite, ninja } from "../moldes/pixel-art/sprites.tsx";
import { PECAS_LIVRE, useFontesLivre } from "../moldes/livre/EstiloLivre.tsx";

export const W = 1080, H = 1920, FPS = 30, CENA = 54;
const VERMELHO = "#EB1D20", AMARELO = "#FFD23F", FUNDO = "#0B0B10";
const sai = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ent = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], { ...sai, easing: Easing.out(Easing.cubic) });
const useMola = (atraso = 0, rigidez = 160) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - atraso, fps, config: { damping: 13, stiffness: rigidez } });
};

/** Fundo escuro com brilho vermelho embaixo e grão leve. */
const Escuro: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 110%, #3a0b0e 0%, ${FUNDO} 55%)` }}>{children}</AbsoluteFill>
);
/** Texto grande que entra com mola; partes entre *asteriscos* em vermelho. */
const Frase: React.FC<{ texto: string; tam?: number; atraso?: number; cor?: string; fonte?: string }> = ({ texto, tam = 120, atraso = 0, cor = "#fff", fonte = "Anton" }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ textAlign: "center", lineHeight: 1.18, padding: "0 70px" }}>
      {texto.split(" ").map((p, i) => {
        const m = spring({ frame: f - atraso - i * 2, fps, config: { damping: 12, stiffness: 190 } });
        const dest = /^\*.*\*[?!.,]*$/.test(p);
        return (
          <span key={i} style={{ display: "inline-block", margin: "0 14px", fontFamily: fonte, fontSize: tam, color: dest ? VERMELHO : cor, textTransform: "uppercase", transform: `scale(${m}) translateY(${(1 - m) * 40}px)`, opacity: Math.min(1, m * 2), textShadow: dest ? `0 0 30px rgba(235,29,32,.55)` : "0 6px 24px rgba(0,0,0,.6)" }}>
            {p.replace(/\*/g, "")}
          </span>
        );
      })}
    </div>
  );
};
/** Rótulo do passo (1. SOLTE A NARRAÇÃO) em caixa vermelha no alto. */
const Passo: React.FC<{ n: number; texto: string }> = ({ n, texto }) => {
  const m = useMola(0);
  return (
    <div style={{ position: "absolute", top: 260, left: 0, right: 0, display: "flex", justifyContent: "center", transform: `translateY(${(1 - m) * -60}px)`, opacity: m }}>
      <div style={{ background: VERMELHO, color: "#fff", fontFamily: "Anton", fontSize: 64, padding: "10px 34px", textTransform: "uppercase", boxShadow: "0 12px 40px rgba(235,29,32,.4)" }}>
        <span style={{ color: AMARELO }}>{n}.</span> {texto}
      </div>
    </div>
  );
};
/** Janela de app (cara da plataforma). */
const Janela: React.FC<{ children: React.ReactNode; y?: number; h?: number }> = ({ children, y = 560, h = 900 }) => (
  <div style={{ position: "absolute", left: 80, right: 80, top: y, height: h, background: "#18181c", border: "3px solid #2a2a30", borderRadius: 28, overflow: "hidden", boxShadow: "0 40px 120px rgba(0,0,0,.6)" }}>
    <div style={{ height: 90, borderBottom: "3px solid #2a2a30", display: "flex", alignItems: "center", gap: 18, padding: "0 30px" }}>
      <OlhoMini tam={52} />
      <span style={{ fontFamily: "BebasNeue", fontSize: 56, color: VERMELHO, letterSpacing: 4 }}>SHARINGAN</span>
    </div>
    <div style={{ position: "relative", height: h - 93 }}>{children}</div>
  </div>
);
/** Ícone do olho (o mesmo da plataforma), girando. */
const OlhoMini: React.FC<{ tam: number }> = ({ tam }) => {
  const f = useCurrentFrame();
  return (
    <svg viewBox="0 0 100 100" width={tam} height={tam}>
      <circle cx="50" cy="50" r="47" fill={VERMELHO} stroke="#000" strokeWidth="5" />
      <circle cx="50" cy="50" r="28" fill="none" stroke="#000" strokeWidth="2" opacity=".55" />
      <circle cx="50" cy="50" r="11" fill="#000" />
      <g transform={`rotate(${f * 6} 50 50)`}>
        {[0, 120, 240].map((a) => <g key={a} transform={`rotate(${a} 50 50)`}><circle cx="50" cy="22" r="7" /><path d="M57 22 C58 31 52 36 44 37 C49 33 51 29 50 29 Z" /></g>)}
      </g>
    </svg>
  );
};
/** Mãozinha/cursor indo até (x, y) e clicando no quadro `clique`. */
const Cursor: React.FC<{ de: [number, number]; ate: [number, number]; clique: number }> = ({ de, ate, clique }) => {
  const f = useCurrentFrame();
  const p = ent(f, 0, clique - 2);
  const aperta = f >= clique && f < clique + 4 ? 0.85 : 1;
  return (
    <svg width={70} height={90} viewBox="0 0 24 30" style={{ position: "absolute", left: de[0] + (ate[0] - de[0]) * p, top: de[1] + (ate[1] - de[1]) * p, transform: `scale(${aperta})`, filter: "drop-shadow(0 6px 10px rgba(0,0,0,.5))" }}>
      <path d="M2 1 L2 23 L8 17 L12 27 L16 25 L12 16 L20 16 Z" fill="#fff" stroke="#000" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
};

// ---------- cenas
const Gancho: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Escuro>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `translate(${f > 30 ? Math.sin(f * 2.1) * 4 : 0}px, 0)` }}>
        <Frase texto="Você ainda edita vídeo" tam={130} />
        <div style={{ height: 20 }} />
        <Frase texto="*na* *mão?*" tam={210} atraso={14} />
      </AbsoluteFill>
    </Escuro>
  );
};

const Timeline: React.FC = () => {
  const f = useCurrentFrame();
  const tremor = ent(f, 10, 54) * 10;
  const cores = ["#5cb8ff", "#ffcf5c", "#ff7bd5", "#2fbf71", "#a07bff", "#ff8a1a"];
  const minutos = Math.floor(interpolate(f, [0, 54], [0, 240], sai));
  return (
    <Escuro>
      <div style={{ position: "absolute", left: 60, right: 60, top: 520, height: 760, background: "#141418", border: "3px solid #2a2a30", borderRadius: 18, overflow: "hidden", transform: `translate(${(random(`x${f}`) - 0.5) * tremor}px, ${(random(`y${f}`) - 0.5) * tremor}px) rotate(${(random(`r${f}`) - 0.5) * tremor * 0.1}deg)` }}>
        {Array.from({ length: 8 }, (_, t) => (
          <div key={t} style={{ position: "absolute", left: 0, right: 0, top: 30 + t * 90, height: 70 }}>
            {Array.from({ length: 14 }, (_, i) => {
              const x = (i * 97 + t * 41) % 980 - ((f * (3 + t)) % 120);
              return <div key={i} style={{ position: "absolute", left: x, top: 0, width: 40 + ((i * 37 + t * 13) % 90), height: 70, borderRadius: 6, background: cores[(i + t) % cores.length], opacity: 0.85 }} />;
            })}
          </div>
        ))}
        <div style={{ position: "absolute", top: 0, bottom: 0, left: 120 + ((f * 23) % 800), width: 4, background: VERMELHO, boxShadow: `0 0 16px ${VERMELHO}` }} />
      </div>
      <div style={{ position: "absolute", top: 300, left: 0, right: 0, textAlign: "center", fontFamily: "Anton", fontSize: 150, color: "#fff" }}>
        {String(Math.floor(minutos / 60)).padStart(2, "0")}:{String(minutos % 60).padStart(2, "0")}<span style={{ color: VERMELHO }}>h</span>
      </div>
      <div style={{ position: "absolute", top: 1360, left: 0, right: 0 }}><Frase texto="*4* *horas* por vídeo" tam={110} atraso={18} /></div>
    </Escuro>
  );
};

const AbreOlho: React.FC = () => {
  const f = useCurrentFrame();
  const abre = ent(f, 0, 12);
  const flash = interpolate(f, [10, 13, 22], [0, 0.9, 0], sai);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Brasas f={f} w={W} h={H} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `scale(${1 + 0.06 * ent(f, 12, 54)})` }}>
        <Olho abre={abre} giro={f * 9} brilho={1.2} tam={1000} />
      </AbsoluteFill>
      <div style={{ position: "absolute", top: 1360, left: 0, right: 0, textAlign: "center", fontFamily: "BebasNeue", fontSize: 190, letterSpacing: 18 * (1 - ent(f, 18, 40)) + 8, color: "#fff", opacity: ent(f, 18, 30) }}>SHARIN<span style={{ color: VERMELHO }}>GAN</span></div>
      <AbsoluteFill style={{ background: "#fff", opacity: flash }} />
    </AbsoluteFill>
  );
};

const Slogan: React.FC = () => (
  <Escuro>
    <div style={{ position: "absolute", top: 380, left: 0, right: 0, display: "flex", justifyContent: "center" }}><OlhoMini tam={190} /></div>
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingTop: 120 }}>
      <Frase texto="O editor que" tam={120} />
      <Frase texto="*edita* *por* *você*" tam={170} atraso={10} />
    </AbsoluteFill>
  </Escuro>
);

const SoltaNarracao: React.FC = () => {
  const f = useCurrentFrame();
  const cai = useMola(6, 120);
  const enche = ent(f, 22, 44);
  return (
    <Escuro>
      <Passo n={1} texto="Solte a narração" />
      <Janela>
        <div style={{ position: "absolute", left: 50, right: 50, top: 230, height: 360, border: `5px dashed ${enche > 0 ? VERMELHO : "#3a3a42"}`, borderRadius: 24, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 30, color: "#9a9aa3", fontFamily: "BarlowBold", fontSize: 42 }}>Solte aqui a narração</div>
        <div style={{ position: "absolute", left: 340, top: -200 + cai * 470, width: 160, height: 190, background: "#fff", borderRadius: 14, boxShadow: "0 20px 50px rgba(0,0,0,.5)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <svg width="70" height="70" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13" stroke={VERMELHO} strokeWidth="2.5" fill="none" /><circle cx="6" cy="18" r="3" fill={VERMELHO} /><circle cx="18" cy="16" r="3" fill={VERMELHO} /></svg>
          <span style={{ fontFamily: "BarlowBold", fontSize: 24, color: "#111" }}>narracao.mp3</span>
        </div>
        <div style={{ position: "absolute", left: 50, right: 50, top: 650, height: 22, background: "#2a2a30", borderRadius: 11 }}><div style={{ width: `${enche * 100}%`, height: "100%", background: VERMELHO, borderRadius: 11 }} /></div>
        {enche >= 1 ? <div style={{ position: "absolute", left: 0, right: 0, top: 700, textAlign: "center", fontFamily: "BarlowExtraBold", fontSize: 48, color: "#2fbf71" }}>✓ enviada</div> : null}
      </Janela>
    </Escuro>
  );
};

const MOLDES = [["PIXEL ART", "#3B8CFF", "#FFE14D"], ["PAPEL + CURSIVA", "#d9d6d0", "#a3122a"], ["NEON", "#0b0b10", "#ff3b6b"], ["DOCUMENTÁRIO", "#6b4f2e", "#f2d39b"], ["MOTION GLASS", "#7cc4ff", "#ffffff"]];
const EscolheMolde: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pos = spring({ frame: f - 4, fps, config: { damping: 16, stiffness: 70 } }) * 2;
  return (
    <Escuro>
      <Passo n={2} texto="Escolha o molde" />
      {MOLDES.map(([nome, fundo, cor], i) => {
        const d = i - pos;
        const escolhido = Math.abs(d) < 0.3 && f > 30;
        return (
          <div key={nome} style={{ position: "absolute", left: W / 2 - 260 + d * 560, top: 640, width: 520, height: 700, borderRadius: 30, background: fundo, border: `6px solid ${escolhido ? VERMELHO : "#2a2a30"}`, transform: `scale(${1 - Math.min(0.25, Math.abs(d) * 0.18)})`, opacity: 1 - Math.min(0.7, Math.abs(d) * 0.45), boxShadow: escolhido ? `0 0 60px rgba(235,29,32,.6)` : "0 30px 80px rgba(0,0,0,.5)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontFamily: nome.includes("CURSIVA") ? "Georgia" : "Anton", fontStyle: nome.includes("CURSIVA") ? "italic" : "normal", fontSize: 70, color: cor, textAlign: "center", padding: 30, textShadow: nome === "NEON" ? `0 0 30px ${cor}` : undefined }}>{nome}</span>
            {escolhido ? <div style={{ position: "absolute", top: -40, right: -30, width: 90, height: 90, borderRadius: 45, background: VERMELHO, color: "#fff", fontSize: 60, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${spring({ frame: f - 30, fps, config: { damping: 9 } })})` }}>✓</div> : null}
          </div>
        );
      })}
    </Escuro>
  );
};

const Clica: React.FC = () => {
  const f = useCurrentFrame();
  const clique = 20;
  const apertado = f >= clique && f < clique + 5;
  const cortes = Math.max(0, Math.floor((f - clique - 4) / 3));
  return (
    <Escuro>
      <Passo n={3} texto="Clique e pronto" />
      <div style={{ position: "absolute", left: 140, right: 140, top: 560, height: 170, borderRadius: 24, background: f >= clique ? "#a51216" : VERMELHO, transform: `translateY(${apertado ? 8 : 0}px)`, boxShadow: apertado ? "0 4px 0 #6d0b0e" : "0 14px 0 #6d0b0e", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Anton", fontSize: 76, color: "#fff" }}>▶ EDIÇÃO COMPLETA</div>
      <Cursor de={[900, 1500]} ate={[700, 650]} clique={clique} />
      {/* a onda sendo cortada pelo ninja */}
      <div style={{ position: "absolute", left: 90, right: 90, top: 1080, height: 300, display: "flex", alignItems: "center", gap: 10 }}>
        {Array.from({ length: 30 }, (_, i) => {
          const hgt = 40 + Math.abs(Math.sin(i * 1.7) * 220);
          const cortado = i % 5 === 2 && i / 5 < cortes;
          return <div key={i} style={{ flex: 1, height: hgt, background: cortado ? "transparent" : VERMELHO, borderRadius: 6, opacity: f > clique ? 1 : 0.3, transform: cortado ? "translateY(-200px)" : undefined }} />;
        })}
      </div>
      {f > clique ? <div style={{ position: "absolute", left: 60 + Math.min(1, (f - clique) / 30) * 620, top: 1420 }}><Sprite linhas={ninja("corre", f)} cel={22} /></div> : null}
    </Escuro>
  );
};

const Montando: React.FC = () => {
  const f = useCurrentFrame();
  const pct = Math.round(interpolate(f, [0, 50], [8, 100], sai));
  return (
    <Escuro>
      <div style={{ position: "absolute", top: 300, left: 0, right: 0 }}><Frase texto="O ninja *monta* sozinho" tam={110} /></div>
      {/* notebook */}
      <div style={{ position: "absolute", left: 340, top: 760, width: 640, height: 420, background: "#d7dbe4", borderRadius: 22, padding: 22, boxShadow: "0 30px 80px rgba(0,0,0,.6)" }}>
        <div style={{ width: "100%", height: "100%", background: "#0d1020", borderRadius: 8, overflow: "hidden", position: "relative" }}>
          <div style={{ position: "absolute", top: 70, left: -((f * 9) % 110), display: "flex", gap: 14 }}>
            {Array.from({ length: 10 }, (_, i) => <div key={i} style={{ width: 96, height: 120, borderRadius: 8, background: ["#5cb8ff", "#ffcf5c", VERMELHO, "#2fbf71", "#ff7bd5"][i % 5] }} />)}
          </div>
          <div style={{ position: "absolute", left: 30, right: 30, bottom: 60, height: 26, background: "#2a2f45", borderRadius: 13 }}><div style={{ width: `${pct}%`, height: "100%", background: VERMELHO, borderRadius: 13 }} /></div>
          <div style={{ position: "absolute", right: 34, bottom: 100, fontFamily: "Anton", fontSize: 48, color: "#fff" }}>{pct}%</div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 60, right: 60, top: 1180, height: 30, background: "#5a3b2b", borderRadius: 6 }} />
      <div style={{ position: "absolute", left: 40, top: 1180 - 16 * 20 - (pct >= 100 ? Math.abs(Math.sin(f / 4)) * 40 : 0) }}><Sprite linhas={ninja(pct >= 100 ? "comemora" : "parado", f)} cel={20} /></div>
      {pct >= 100 ? <div style={{ position: "absolute", top: 1360, left: 0, right: 0 }}><Frase texto="*pronto*" tam={160} /></div> : null}
    </Escuro>
  );
};

/** Peça de um molde rodando como cena (as peças leem largura/altura da composição). */
const PecaMolde: React.FC<{ Peca: React.FC<any>; dados: Record<string, unknown> }> = ({ Peca, dados }) => <Peca dados={dados} duracao_s={CENA / FPS} inicio_s={0} />;

const Referencia: React.FC = () => {
  const f = useCurrentFrame();
  const paleta = ["#d9d6d4", "#a3122a", "#f2e600", "#3a2f2f"];
  return (
    <Escuro>
      <div style={{ position: "absolute", top: 250, left: 0, right: 0 }}><Frase texto="Copie o estilo de *qualquer* *referência*" tam={100} /></div>
      {/* celular com a referência */}
      <div style={{ position: "absolute", left: 90, top: 760, width: 330, height: 600, borderRadius: 40, background: "linear-gradient(160deg,#ff8a3a,#3a1010)", border: "10px solid #222", display: "flex", alignItems: "center", justifyContent: "center", transform: `rotate(${-6 + 6 * ent(f, 0, 14)}deg)` }}>
        <svg width="110" height="110" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.4)" /><path d="M9 7 L18 12 L9 17 Z" fill="#fff" /></svg>
      </div>
      <svg style={{ position: "absolute", left: 440, top: 1010 }} width="150" height="80"><path d={`M0 40 H${110 * ent(f, 8, 20)}`} stroke={VERMELHO} strokeWidth="12" strokeLinecap="round" />{f > 20 ? <path d="M95 15 L130 40 L95 65" stroke={VERMELHO} strokeWidth="12" fill="none" strokeLinecap="round" /> : null}</svg>
      {/* ficha */}
      <div style={{ position: "absolute", left: 610, top: 760, width: 380, height: 600, background: "#18181c", border: "3px solid #2a2a30", borderRadius: 24, padding: 30 }}>
        <div style={{ fontFamily: "BebasNeue", fontSize: 54, color: "#9a9aa3" }}>FICHA</div>
        <div style={{ display: "flex", gap: 14, marginTop: 20 }}>{paleta.map((c, i) => <div key={c} style={{ width: 66, height: 66, borderRadius: 33, background: c, border: "3px solid #000", transform: `scale(${spring({ frame: f - 20 - i * 4, fps: FPS, config: { damping: 9 } })})` }} />)}</div>
        <div style={{ marginTop: 40, fontFamily: "BarlowExtraBold", fontSize: 80, color: "#fff", opacity: ent(f, 32, 38) }}>Aa <span style={{ fontFamily: "'Segoe Script', cursive", color: "#a3122a" }}>Aa</span></div>
        <div style={{ marginTop: 30, fontFamily: "BarlowBold", fontSize: 34, color: "#9a9aa3", opacity: ent(f, 38, 44) }}>36 cortes/min<br />vinheta · grão<br />luz nas viradas</div>
      </div>
    </Escuro>
  );
};

const Numeros: React.FC = () => {
  const f = useCurrentFrame();
  const a = Math.round(interpolate(f, [0, 30], [0, 36], { ...sai, easing: Easing.out(Easing.cubic) }));
  const b = interpolate(f, [8, 40], [0, 8], { ...sai, easing: Easing.out(Easing.cubic) });
  const bloco = (n: string, rot: string, top: number, atraso: number) => (
    <div style={{ position: "absolute", top, left: 0, right: 0, textAlign: "center", opacity: ent(f, atraso, atraso + 6) }}>
      <div style={{ fontFamily: "Anton", fontSize: 330, color: VERMELHO, lineHeight: 1, textShadow: "0 0 50px rgba(235,29,32,.4)" }}>{n}</div>
      <div style={{ fontFamily: "BarlowExtraBold", fontSize: 64, color: "#fff", textTransform: "uppercase" }}>{rot}</div>
    </div>
  );
  return <Escuro>{bloco(String(a), "cortes por minuto", 330, 0)}{bloco(b.toFixed(1).replace(".", ","), "nota da edição", 1030, 8)}</Escuro>;
};

const Briefing: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Escuro>
      <div style={{ position: "absolute", top: 230, left: 0, right: 0 }}><Frase texto="Briefing cena a cena" tam={100} /><Frase texto="*você* *aprova*" tam={150} atraso={8} /></div>
      {["C01  abertura forte", "C02  motion na fala", "C03  virada em neon", "C04  chamada final"].map((t, i) => {
        const m = spring({ frame: f - 6 - i * 4, fps: FPS, config: { damping: 14 } });
        const ok = f > 22 + i * 6;
        return (
          <div key={t} style={{ position: "absolute", left: 110, right: 110, top: 760 + i * 200, height: 160, background: "#18181c", border: `4px solid ${ok ? "#2fbf71" : "#2a2a30"}`, borderRadius: 22, display: "flex", alignItems: "center", padding: "0 40px", gap: 30, transform: `translateX(${(1 - m) * 600}px)`, opacity: m }}>
            <span style={{ fontFamily: "BarlowExtraBold", fontSize: 50, color: "#fff", flex: 1 }}>{t}</span>
            <span style={{ width: 90, height: 90, borderRadius: 45, background: ok ? "#2fbf71" : "#2a2a30", color: "#fff", fontSize: 56, display: "flex", alignItems: "center", justifyContent: "center" }}>{ok ? "✓" : ""}</span>
          </div>
        );
      })}
    </Escuro>
  );
};

const FORMATOS: [string, number, number][] = [["VERTICAL 9:16", 540, 960], ["HORIZONTAL 16:9", 900, 506], ["QUADRADO 1:1", 700, 700], ["FEED 4:5", 640, 800]];
const Formatos: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = Math.min(3, Math.floor(f / 13));
  const m = spring({ frame: f - k * 13, fps, config: { damping: 12, stiffness: 180 } });
  const [ant, atual] = [FORMATOS[Math.max(0, k - 1)], FORMATOS[k]];
  const w = ant[1] + (atual[1] - ant[1]) * m, h = ant[2] + (atual[2] - ant[2]) * m;
  return (
    <Escuro>
      <div style={{ position: "absolute", top: 260, left: 0, right: 0 }}><Frase texto="Qualquer *formato*" tam={120} /></div>
      <div style={{ position: "absolute", left: (W - w) / 2, top: 1100 - h / 2, width: w, height: h, border: `8px solid ${VERMELHO}`, borderRadius: 26, background: "rgba(235,29,32,.08)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 60px rgba(235,29,32,.35)` }}>
        <span style={{ fontFamily: "Anton", fontSize: 64, color: "#fff", textAlign: "center" }}>{atual[0]}</span>
      </div>
    </Escuro>
  );
};

const Final: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pulso = 1 + 0.05 * Math.sin(f / 4);
  const cta = spring({ frame: f - 16, fps, config: { damping: 10 } });
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Brasas f={f} w={W} h={H} />
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 300 }}>
        <div style={{ transform: `scale(${pulso})` }}><Olho abre={1} giro={f * 9} brilho={1.4} tam={860} /></div>
      </AbsoluteFill>
      <div style={{ position: "absolute", top: 1000, left: 0, right: 0, textAlign: "center", fontFamily: "BebasNeue", fontSize: 200, letterSpacing: 10, color: "#fff" }}>SHARIN<span style={{ color: VERMELHO }}>GAN</span></div>
      <div style={{ position: "absolute", top: 1230, left: 0, right: 0, textAlign: "center", fontFamily: "BarlowBold", fontSize: 50, color: "#9a9aa3" }}>o editor que edita por você</div>
      <div style={{ position: "absolute", top: 1390, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ background: f % 20 < 10 ? VERMELHO : "#ff3b3e", color: "#fff", fontFamily: "Anton", fontSize: 92, padding: "18px 60px", borderRadius: 20, transform: `scale(${cta})`, boxShadow: "0 0 60px rgba(235,29,32,.6)" }}>COMENTE <span style={{ color: AMARELO }}>EDIT</span></div>
      </div>
    </AbsoluteFill>
  );
};

/** Entrada no compasso: soco de zoom e clarão rápido (a música bate no começo de cada cena). */
const NoCompasso: React.FC<{ children: React.ReactNode; flash?: boolean }> = ({ children, flash }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [0, 7], [1.12, 1], { ...sai, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ transform: `scale(${s})` }}>
      {children}
      {flash ? <AbsoluteFill style={{ background: "#fff", opacity: interpolate(f, [0, 5], [0.7, 0], sai) }} /> : null}
    </AbsoluteFill>
  );
};

const CENAS: [React.FC, boolean][] = [
  [Gancho, false], [Timeline, true], [AbreOlho, false], [Slogan, true], [SoltaNarracao, true], [EscolheMolde, true], [Clica, true], [Montando, true],
  [() => <PecaMolde Peca={PECAS_PIXEL.px_titulo} dados={{ texto: "Um vídeo. Vários estilos.", cenario: "noite" }} />, true],
  [() => <PecaMolde Peca={PECAS_LIVRE.lv_tipografia} dados={{ texto: "um vídeo./*vários* estilos." }} />, true],
  [() => <PecaMolde Peca={PECAS_LIVRE.lv_neon} dados={{ texto: "um vídeo./vários *estilos*" }} />, true],
  [Referencia, true], [Numeros, true], [Briefing, true], [Formatos, true], [Final, true],
];

export const Promo: React.FC = () => {
  useFontes();
  useFontesLivre();
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {CENAS.map(([C, flash], i) => (
        <Sequence key={i} from={i * CENA} durationInFrames={i === CENAS.length - 1 ? durationInFrames - i * CENA : CENA}>
          <NoCompasso flash={flash}><C /></NoCompasso>
        </Sequence>
      ))}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(0,0,0,.45) 100%)", pointerEvents: "none" }} />
      <Audio src={staticFile("promo/musica.wav")} />
    </AbsoluteFill>
  );
};
