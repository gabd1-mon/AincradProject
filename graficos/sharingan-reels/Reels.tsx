// Reels do SHARINGAN (1080x1920, 41,8 s): celular com notificações, mergulho no Sharingan, mosaico editando, menu
// de videogame, um canal por estilo, grade final e "COMENTE EDIT". Tempos = narracao_reels.wav (briefing-v2.md).
// O áudio é mixado depois (projetos/sharingan/mixar_reels.py).
import React from "react";
import { AbsoluteFill, Composition, Easing, interpolate, random, registerRoot, useCurrentFrame } from "remotion";
import { useFontes } from "../comum.tsx";
import { Brasas, Olho, VERMELHO } from "../sharingan-anuncio/olho.tsx";
import { type Cena, FPS, H, mola, s, tremor, W } from "./base.tsx";
import { Backroom } from "./Backroom.tsx";
import { Cartoon, Desinstala, Doc, Fofo, Glass, Luta } from "./Estilos.tsx";

// ---------- celular ----------
const NOTIFS = [
  ["@lucas.edits", "como o Sharingan funciona??"], ["@ana_motion", "qual é o segredo mano"], ["@joaovfx", "que IA é essa?"],
  ["@bia.reels", "me ensina por favor 🙏"], ["@pedro.cuts", "como você edita tão rápido?"], ["@duda", "é pago??"], ["@rafa", "faz o meu vídeo?"],
];
const Celular: React.FC<{ f: number; visiveis: number; children?: React.ReactNode; glitch?: number }> = ({ f, visiveis, children, glitch = 0 }) => (
  <div style={{ position: "absolute", left: 130, top: 160, width: 820, height: 1640, borderRadius: 120, background: "#0B0B0E", border: "6px solid #2A2A30", boxShadow: "0 60px 140px rgba(0,0,0,.7), inset 0 0 0 4px #000" }}>
    <div style={{ position: "absolute", inset: 22, borderRadius: 100, overflow: "hidden", background: "radial-gradient(circle at 50% 30%, #3a0a0d, #0a0204 70%)" }}>
      <div style={{ position: "absolute", left: 50, top: 34, fontFamily: "BarlowBold", fontSize: 40, color: "#FFF" }}>9:41</div>
      <div style={{ position: "absolute", left: 270, top: 26, width: 236, height: 64, borderRadius: 32, background: "#000" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 150, textAlign: "center", fontFamily: "BarlowExtraBold", fontSize: 150, color: "rgba(255,255,255,.85)" }}>9:41</div>
      {NOTIFS.slice(0, visiveis).map(([quem, msg], k) => {
        const rank = visiveis - 1 - k;
        const e = mola(f, k * 7, true);
        return (
          <div key={k} style={{ position: "absolute", left: 30, right: 30, top: 380 + rank * 180, height: 160, borderRadius: 40, background: "rgba(40,40,48,.78)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,.15)", display: "flex", alignItems: "center", gap: 24, padding: "0 28px", transform: `translateY(${(1 - e) * -200}px) scale(${0.9 + 0.1 * e})`, opacity: e * (rank > 5 ? 0.5 : 1) }}>
            <div style={{ width: 96, height: 96, borderRadius: 26, background: "linear-gradient(45deg,#FEDA75,#FA7E1E,#D62976,#962FBF)", flexShrink: 0, display: "flex", justifyContent: "center", alignItems: "center", fontSize: 56 }}>💬</div>
            <div>
              <div style={{ fontFamily: "BarlowBold", fontSize: 36, color: "#FFF" }}>{quem} <span style={{ color: "#999", fontSize: 28 }}>· agora</span></div>
              <div style={{ fontFamily: "BarlowSemiBold", fontSize: 40, color: "#EEE" }}>{msg}</div>
            </div>
          </div>
        );
      })}
      {children}
      {glitch > 0 &&
        Array.from({ length: 10 }, (_, i) => (
          <div key={i} style={{ position: "absolute", left: (random(`gl${f}-${i}`) - 0.5) * 200 * glitch, right: 0, top: random(`gt${f}-${i}`) * 1600, height: 20 + random(`gh${f}-${i}`) * 90, background: i % 3 ? "rgba(224,20,27,.6)" : "rgba(0,255,255,.45)", mixBlendMode: "screen" }} />
        ))}
    </div>
  </div>
);
const BOLHAS = ["?", "💬", "??", "🔥", "?", "👀", "💬", "?", "🤯", "?"];
const C1: Cena = ({ f, d }) => {
  const vibra = [0, 1, 2, 3, 4, 5, 6].some((k) => f >= k * 7 && f < k * 7 + 3);
  const acende = s(f, 2, 7);
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #2a0507, #000 70%)", perspective: 1800 }}>
      <Brasas f={f} w={W} h={H} />
      {BOLHAS.map((b, i) => {
        const z = 0.3 + (i % 4) * 0.25;
        return (
          <div key={i} style={{ position: "absolute", left: ((i * 263) % 980) + Math.sin((f + i * 20) / 18) * 30, top: 1900 - ((f * (3 + z * 6) + i * 211) % 2100), fontFamily: "Anton", fontSize: 90 + z * 120, color: VERMELHO, opacity: 0.25 + z * 0.5, filter: `blur(${(1 - z) * 8}px)`, transform: `rotate(${Math.sin(i + f / 20) * 20}deg)` }}>{b}</div>
        );
      })}
      <AbsoluteFill style={{ transformStyle: "preserve-3d", transform: `translateZ(${s(f, 0, d, -260, 120, Easing.out(Easing.cubic))}px) rotateY(${s(f, 0, d, -30, -4, Easing.out(Easing.cubic))}deg) rotateX(${s(f, 0, d, 20, 3, Easing.out(Easing.cubic))}deg) rotateZ(${s(f, 0, d, -6, 0)}deg) ${vibra ? tremor(f, 18) : ""}` }}>
        <Celular f={f} visiveis={Math.min(7, Math.floor(f / 7) + 1)}>
          <AbsoluteFill style={{ background: "#000", opacity: 1 - acende, pointerEvents: "none" }} />
        </Celular>
        <div style={{ position: "absolute", left: 130, top: 160, width: 820, height: 1640, borderRadius: 120, background: "linear-gradient(115deg, transparent 40%, rgba(255,255,255,.12) 48%, transparent 56%)", backgroundSize: "300% 100%", backgroundPosition: `${100 - f * 3}% 0` }} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 90, top: 170, background: VERMELHO, borderRadius: 40, padding: "6px 26px", fontFamily: "Anton", fontSize: 56, color: "#FFF", transform: `scale(${mola(f, 30, true)}) rotate(-4deg)` }}>+99 mensagens</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1760, textAlign: "center", fontFamily: "Anton", fontSize: 90, color: "#FFF", textShadow: "0 0 30px #000", opacity: mola(f, 10) }}>TODO MUNDO PERGUNTA…</div>
    </AbsoluteFill>
  );
};
const C2: Cena = ({ f, d }) => {
  const glitch = f < 10 ? 1 : 0;
  const zoom = s(f, 12, d, 1, 7, Easing.in(Easing.cubic));
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: "540px 960px" }}>
        <Celular f={f + 60} visiveis={f < 7 ? 7 : 0} glitch={glitch}>
          {f >= 6 && (
            <AbsoluteFill style={{ background: "#000", justifyContent: "center", alignItems: "center" }}>
              <Olho abre={s(f, 7, 15, 0, 1, Easing.out(Easing.cubic))} giro={f * 12} tam={820} />
            </AbsoluteFill>
          )}
        </Celular>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#FFF", opacity: f >= 6 ? s(f, 6, 9, 0.9, 0) : 0 }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1540, textAlign: "center", fontFamily: "Anton", fontSize: 170, color: VERMELHO, textShadow: "0 0 50px rgba(224,20,27,.85)", opacity: s(f, 10, 14) * s(f, d - 8, d, 1, 0) }}>SHARINGAN</div>
    </AbsoluteFill>
  );
};

// ---------- mini telas (as cenas de verdade, encolhidas) ----------
const Mini: React.FC<{ Comp: Cena; f: number; w: number; h: number; borda?: string }> = ({ Comp, f, w, h, borda = "#222" }) => {
  const k = Math.max(w / W, h / H);
  return (
    <div style={{ width: w, height: h, overflow: "hidden", borderRadius: 26, border: `5px solid ${borda}`, position: "relative", background: "#000" }}>
      <div style={{ position: "absolute", width: W, height: H, left: (w - W * k) / 2, top: (h - H * k) / 2, transform: `scale(${k})`, transformOrigin: "top left" }}>
        <Comp f={f} d={400} />
      </div>
    </div>
  );
};
const SemTitulo: Cena = (p) => <Backroom {...p} semTitulo />;
const C3: Cena = ({ f }) => {
  const frase = "edita esse vídeo em 6 estilos 🔥";
  const n = Math.floor(s(f, 4, 70, 0, frase.length, Easing.linear));
  const carimbo = mola(f, 104, true);
  const tiles: [Cena, number][] = [[Luta, 20], [Cartoon, 30], [Glass, 70], [SemTitulo, 40], [Doc, 30], [Fofo, 25]];
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 30%, #2a0507, #000 75%)" }}>
      <div style={{ position: "absolute", left: 60, right: 60, top: 150, height: 150, borderRadius: 75, background: "#141418", border: `3px solid ${VERMELHO}`, boxShadow: `0 0 ${30 + 15 * Math.sin(f / 5)}px rgba(224,20,27,.55)`, display: "flex", alignItems: "center", paddingLeft: 50 }}>
        <div style={{ fontFamily: "BarlowSemiBold", fontSize: 52, color: "#F5F5F2" }}>{frase.slice(0, n)}<span style={{ opacity: f % 16 < 8 ? 1 : 0, color: VERMELHO }}>|</span></div>
      </div>
      <AbsoluteFill style={{ perspective: 1800 }}>
        <div style={{ position: "absolute", left: 40, top: 520, width: 1000, transform: `rotateX(${14 - f * 0.05}deg) rotateZ(${Math.sin(f / 30) * 2}deg) translateY(${-f * 0.6}px)`, transformOrigin: "50% 0%" }}>
          {tiles.map(([Comp, desloca], i) => {
            const e = mola(f, i * 5);
            const pronto = f > 50 + i * 9;
            return (
              <div key={i} style={{ position: "absolute", left: (i % 2) * 510, top: Math.floor(i / 2) * 450, transform: `scale(${0.6 + 0.4 * e}) translateY(${(1 - e) * 200}px)`, opacity: e }}>
                <Mini Comp={Comp} f={f + desloca} w={490} h={430} borda={pronto ? "#3DFF6E" : "#333"} />
                {pronto && <div style={{ position: "absolute", right: 16, top: 16, background: "#3DFF6E", color: "#000", fontFamily: "BarlowExtraBold", fontSize: 36, borderRadius: 30, padding: "4px 18px", transform: `scale(${mola(f, 50 + i * 9, true)})` }}>✓ EDITADO</div>}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 820, textAlign: "center", zIndex: 5, opacity: carimbo, transform: `scale(${2 - carimbo}) rotate(-4deg)` }}>
        <span style={{ fontFamily: "Anton", fontSize: 150, color: "#FFF", background: VERMELHO, padding: "4px 36px", boxShadow: "0 20px 60px rgba(0,0,0,.8)" }}>UM ÚNICO PROMPT</span>
      </div>
    </AbsoluteFill>
  );
};

// ---------- menu de videogame ----------
const OPCOES: [string, Cena, number][] = [["PIXEL ART", Luta, 20], ["CARTOON 1930", Cartoon, 30], ["MOTION GLASS", Glass, 70], ["TERROR", SemTitulo, 60], ["DOCUMENTÁRIO", Doc, 30]];
const TROCAS = [0, 18, 34, 50, 66, 88];
const SEL = [0, 1, 2, 3, 4, 0];
const Controle: React.FC<{ dir: boolean; a: boolean }> = ({ dir, a }) => (
  <svg width={520} height={300} viewBox="0 0 520 300">
    <path d="M 90 60 Q 260 20 430 60 Q 520 90 500 220 Q 480 300 400 260 Q 340 220 260 220 Q 180 220 120 260 Q 40 300 20 220 Q 0 90 90 60 Z" fill="#1A1A22" stroke="#444" strokeWidth={6} />
    <rect x={95} y={105} width={40} height={110} rx={8} fill="#333" />
    <rect x={60} y={140} width={110} height={40} rx={8} fill="#333" />
    <rect x={130} y={140} width={40} height={40} rx={6} fill={dir ? VERMELHO : "#333"} />
    {[[400, 110, "#3DFF6E"], [440, 150, VERMELHO], [360, 150, "#0A84FF"], [400, 190, "#FFE14D"]].map(([x, y, c], i) => (
      <circle key={i} cx={x as number} cy={y as number} r={i === 1 && a ? 20 : 24} fill={c as string} opacity={i === 1 && a ? 1 : 0.85} />
    ))}
  </svg>
);
const C4: Cena = ({ f }) => {
  const k = TROCAS.filter((t) => f >= t).length - 1;
  const ant = SEL[Math.max(0, k - 1)], atual = SEL[k];
  const sel = k === 0 ? 0 : ant + (atual - ant) * mola(f, TROCAS[k]);
  const pressA = f >= 104;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#1a0630, #05010d 60%)" }}>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {Array.from({ length: 21 }, (_, i) => <line key={`v${i}`} x1={540 + (i - 10) * 40} y1={1150} x2={540 + (i - 10) * 260} y2={H} stroke="#FF2D9A" strokeOpacity={0.55} strokeWidth={3} />)}
        {Array.from({ length: 10 }, (_, i) => {
          const y = 1150 + Math.pow(((i + (f % 12) / 12) / 10), 2) * 800;
          return <line key={`h${i}`} x1={0} y1={y} x2={W} y2={y} stroke="#FF2D9A" strokeOpacity={0.55} strokeWidth={3} />;
        })}
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: 170, textAlign: "center", fontFamily: "BebasNeue", fontSize: 110, color: "#FFE14D", letterSpacing: 10, textShadow: "6px 6px 0 #000, -3px -3px 0 #FF2D9A" }}>SELECIONE O ESTILO</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 300, textAlign: "center", fontFamily: "Anton", fontSize: 90, color: "#FFF", opacity: s(f, 53, 60), transform: `scale(${0.7 + 0.3 * mola(f, 53, true)})` }}>QUAIS ESTILOS?</div>
      <AbsoluteFill style={{ perspective: 1600 }}>
        {OPCOES.map(([nome, Comp, desl], i) => {
          const o = i - sel;
          const on = Math.abs(o) < 0.5;
          return (
            <div key={i} style={{ position: "absolute", left: 540 - 260, top: 470, transform: `translateX(${o * 520}px) translateZ(${-Math.abs(o) * 380}px) rotateY(${-o * 38}deg) scale(${on && pressA ? 1.08 : 1})`, opacity: Math.abs(o) > 2.5 ? 0 : 1, zIndex: 10 - Math.round(Math.abs(o) * 2), filter: on ? "none" : "brightness(.5)" }}>
              <Mini Comp={Comp} f={f + desl} w={520} h={700} borda={on ? VERMELHO : "#333"} />
              <div style={{ textAlign: "center", fontFamily: "BebasNeue", fontSize: 76, color: on ? "#FFF" : "#888", marginTop: 14, letterSpacing: 4 }}>{nome}</div>
            </div>
          );
        })}
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1330, textAlign: "center", fontFamily: "BebasNeue", fontSize: 70, color: "#FFF", letterSpacing: 12, opacity: f % 20 < 12 ? 1 : 0.2 }}>{pressA ? "★ PIXEL ART ★" : "PRESS START"}</div>
      <div style={{ position: "absolute", left: 280, top: 1460 }}><Controle dir={TROCAS.some((t) => f >= t && f < t + 5 && t > 0)} a={pressA} /></div>
      <AbsoluteFill style={{ background: "#FFF", opacity: s(f, 104, 108, 0, 0.8) }} />
    </AbsoluteFill>
  );
};

// ---------- grade final, olho e chamado ----------
const C12: Cena = ({ f }) => {
  const tiles: [Cena, number, number, number, number, number][] = [
    [Luta, 30, 40, 360, 490, 560], [Cartoon, 40, 550, 360, 490, 560], [Glass, 80, 40, 940, 490, 560], [SemTitulo, 120, 550, 940, 490, 560], [Doc, 30, 40, 1520, 1000, 330],
  ];
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {tiles.map(([Comp, desl, x, y, w, h], i) => {
        const e = mola(f, i * 3, true);
        return <div key={i} style={{ position: "absolute", left: x, top: y, transform: `scale(${e})` }}><Mini Comp={Comp} f={f + desl} w={w} h={h} borda={VERMELHO} /></div>;
      })}
      <div style={{ position: "absolute", left: 40, right: 40, top: 90, textAlign: "center", fontFamily: "Anton", fontSize: 118, color: "#FFF", lineHeight: 1.05, transform: `scale(${0.8 + 0.2 * mola(f, 0, true)})` }}>
        É REALMENTE <span style={{ background: VERMELHO, padding: "0 16px" }}>BIZARRO</span>
      </div>
    </AbsoluteFill>
  );
};
const C13: Cena = ({ f }) => {
  const m = s(f, 41, 49, 0, 1, Easing.out(Easing.back(1.6)));
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #2a0507, #000 70%)" }}>
      <Brasas f={f} w={W} h={H} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", top: -220, transform: `scale(${f < 41 ? s(f, 0, 40, 1, 1.25, Easing.in(Easing.quad)) : 1})` }}>
        <Olho abre={s(f, 0, 6)} giro={f * 12} funde={s(f, 30, 41)} mangekyou={m} brilho={1 + 0.5 * Math.sin(f / 3)} tam={1060} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1180, textAlign: "center", fontFamily: "Anton", fontSize: 220, color: VERMELHO, textShadow: "0 0 60px rgba(224,20,27,.85)", opacity: mola(f, 43, true), transform: `scale(${0.8 + 0.2 * mola(f, 43, true)})` }}>SHARINGAN</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1250, textAlign: "center", fontFamily: "Anton", fontSize: 150, color: "#FFF", textShadow: "0 0 40px #000", opacity: s(f, 0, 6) * s(f, 36, 41, 1, 0) }}>ASSUSTADOR.</div>
      <AbsoluteFill style={{ background: "#FFF", opacity: f >= 41 ? s(f, 41, 48, 0.9, 0) : 0 }} />
    </AbsoluteFill>
  );
};
const C14: Cena = ({ f }) => {
  const txt = "EDIT";
  const n = Math.floor(s(f, 22, 34, 0, txt.length, Easing.linear));
  const pulso = 1 + 0.06 * Math.sin(f / 3);
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 45%, #5a0b0f, #0a0204 75%)" }}>
      <Brasas f={f} w={W} h={H} />
      {["APRENDA A", "FAZER ISSO"].map((l, i) => (
        <div key={l} style={{ position: "absolute", left: 0, right: 0, top: 330 + i * 190, textAlign: "center", fontFamily: "Anton", fontSize: 190, color: "#FFF", lineHeight: 1, transform: `translateX(${(1 - mola(f, i * 5)) * (i ? 1200 : -1200)}px)` }}>{l}</div>
      ))}
      <div style={{ position: "absolute", left: 80, right: 80, top: 840, height: 150, borderRadius: 75, background: "rgba(255,255,255,.1)", border: "2px solid rgba(255,255,255,.35)", display: "flex", alignItems: "center", padding: "0 40px", gap: 30, opacity: mola(f, 12) }}>
        <div style={{ width: 90, height: 90, borderRadius: 45, background: VERMELHO, flexShrink: 0 }} />
        <div style={{ fontFamily: "BarlowBold", fontSize: 60, color: n ? "#FFF" : "#999", flex: 1 }}>{n ? txt.slice(0, n) : "Adicione um comentário…"}<span style={{ opacity: f % 16 < 8 ? 1 : 0, color: VERMELHO }}>|</span></div>
        <div style={{ fontFamily: "BarlowExtraBold", fontSize: 50, color: f > 38 ? "#0A84FF" : "#555" }}>Publicar</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1100, textAlign: "center", transform: `scale(${mola(f, 40, true) * pulso})` }}>
        <div style={{ fontFamily: "BarlowExtraBold", fontSize: 90, color: "#FFF", letterSpacing: 6 }}>COMENTE</div>
        <div style={{ display: "inline-block", marginTop: 10, background: VERMELHO, borderRadius: 30, padding: "0 70px", fontFamily: "Anton", fontSize: 300, color: "#FFF", lineHeight: 1.15, boxShadow: "0 0 80px rgba(224,20,27,.8)" }}>EDIT</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1700 + Math.abs(Math.sin(f / 5)) * 30, textAlign: "center", fontSize: 110, color: "#FFF", opacity: mola(f, 50) }}>👇</div>
    </AbsoluteFill>
  );
};

// ---------- roteiro ----------
const CENAS: [number, Cena][] = [
  [0, C1], [1.86, C2], [3.04, C3], [7.58, C4], [11.38, Luta], [13.34, Fofo], [15.04, Cartoon], [19.38, Glass],
  [23.32, Desinstala], [27.48, Backroom], [32.86, Doc], [34.2, C12], [36.18, C13], [38.8, C14],
];
const FIM = 41.81;
const DUR = Math.round(FIM * FPS);
// Como cada cena ENTRA (uma transição que combina com o momento, nunca a mesma em sequência):
// corte (canal de TV ou cena contínua) · chicote (as duas cenas lado a lado) · zoom (a velha cresce e some) ·
// glitch · blocos (quadradinhos de pixel) · iris (círculo de desenho antigo) · apagao (luz piscando) ·
// giro (gira e mergulha) · faixa (faixa vermelha diagonal varrendo a tela).
type Transicao = "corte" | "chicote" | "zoom" | "glitch" | "blocos" | "iris" | "apagao" | "giro" | "faixa";
const ENTRADA: Transicao[] = ["corte", "corte", "zoom", "glitch", "blocos", "corte", "iris", "corte", "corte", "apagao", "corte", "chicote", "giro", "faixa"];
const MEIA = 5; // quadros de cada lado do corte

const quadroDe = (k: number) => Math.round((CENAS[k]?.[0] ?? FIM) * FPS);
/** Uma cena com a câmera de mão: empurrão lento e balanço leve (o olho final tem a câmera dele). */
const Tomada: React.FC<{ k: number; quadro: number }> = ({ k, quadro }) => {
  const ini = quadroDe(k), d = quadroDe(k + 1) - ini, Comp = CENAS[k][1];
  const fl = quadro - ini, p = Math.min(1, Math.max(0, fl / d));
  const camera = Comp === C2 || Comp === C13 ? "" : `scale(${1.02 + 0.05 * p}) rotate(${Math.sin(quadro / 37) * 0.6}deg) translateY(${Math.sin(quadro / 23) * 6}px)`;
  return (
    <AbsoluteFill style={{ transform: camera }}>
      <Comp f={Math.max(0, fl)} d={d} />
    </AbsoluteFill>
  );
};

export const Reels: React.FC = () => {
  useFontes();
  const quadro = useCurrentFrame();
  const i = CENAS.findLastIndex(([t]) => quadro >= Math.round(t * FPS));
  const corte = quadro - quadroDe(i) < MEIA ? i : quadroDe(i + 1) - quadro <= MEIA && i + 1 < CENAS.length ? i + 1 : -1;
  const tipo: Transicao = corte > 0 ? ENTRADA[corte] : "corte";
  if (tipo === "corte") {
    return (
      <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
        <Tomada k={i} quadro={quadro} />
      </AbsoluteFill>
    );
  }
  const c = quadroDe(corte);
  const p = interpolate(quadro, [c - MEIA, c + MEIA], [0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pico = Math.sin(p * Math.PI); // 0 → 1 no corte → 0
  const antes = quadro < c;
  const velha = <Tomada k={corte - 1} quadro={quadro} />;
  const nova = <Tomada k={corte} quadro={quadro} />;
  const umaSo = antes ? velha : nova;

  if (tipo === "chicote" || tipo === "zoom") {
    const borrao = pico * 22;
    return (
      <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
        {tipo === "chicote" ? (
          <>
            <AbsoluteFill style={{ transform: `translateY(${-p * H}px)`, filter: `blur(${borrao}px)` }}>{velha}</AbsoluteFill>
            <AbsoluteFill style={{ transform: `translateY(${(1 - p) * H}px)`, filter: `blur(${borrao}px)` }}>{nova}</AbsoluteFill>
          </>
        ) : (
          <>
            <AbsoluteFill style={{ transform: `scale(${0.8 + 0.2 * p})`, filter: `blur(${(1 - p) * 18}px)` }}>{nova}</AbsoluteFill>
            <AbsoluteFill style={{ transform: `scale(${1 + p * 0.8})`, opacity: 1 - p, filter: `blur(${p * 20}px)` }}>{velha}</AbsoluteFill>
          </>
        )}
      </AbsoluteFill>
    );
  }
  if (tipo === "giro") {
    const ang = antes ? p * 2 * 200 : -(1 - (p - 0.5) * 2) * 200;
    const esc = antes ? 1 + p * 2 * 1.4 : 2.4 - (p - 0.5) * 2 * 1.4; // grande o bastante para não aparecer canto preto
    return (
      <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `rotate(${ang}deg) scale(${esc})`, filter: `blur(${pico * 18}px)` }}>{umaSo}</AbsoluteFill>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      {tipo === "glitch" && (
        <>
          <AbsoluteFill style={{ transform: `translateX(${(random(`gx${quadro}`) - 0.5) * 120 * pico}px) skewX(${(random(`gs${quadro}`) - 0.5) * 20 * pico}deg)`, filter: `hue-rotate(${pico * 120}deg) contrast(${1 + pico}) saturate(${1 + pico * 2})` }}>{umaSo}</AbsoluteFill>
          {Array.from({ length: 14 }, (_, k) => (
            <div key={k} style={{ position: "absolute", left: (random(`bl${quadro}-${k}`) - 0.5) * 300, right: 0, top: random(`bt${quadro}-${k}`) * H, height: 10 + random(`bh${quadro}-${k}`) * 120, background: k % 3 ? "rgba(224,20,27,.7)" : "rgba(0,255,255,.6)", mixBlendMode: "screen", opacity: pico }} />
          ))}
        </>
      )}
      {tipo === "blocos" && (
        <>
          {umaSo}
          {Array.from({ length: 9 * 16 }, (_, k) => {
            const r = random(`blk${k}`);
            const tampa = antes ? p * 2 > r : (p - 0.5) * 2 < r;
            return tampa ? <div key={k} style={{ position: "absolute", left: (k % 9) * 120, top: Math.floor(k / 9) * 120, width: 121, height: 121, background: (k + Math.floor(k / 9)) % 2 ? "#FF4FA0" : "#3D2A80" }} /> : null;
          })}
        </>
      )}
      {tipo === "iris" && (
        <AbsoluteFill style={{ clipPath: `circle(${antes ? (1 - p * 2) * 1200 : (p - 0.5) * 2 * 1200}px at 50% 50%)` }}>{umaSo}</AbsoluteFill>
      )}
      {tipo === "apagao" && (
        <>
          {umaSo}
          <AbsoluteFill style={{ background: "#000", opacity: Math.abs(quadro - c) <= 1 ? 1 : random(`ap${quadro}`) > 0.45 ? 0.95 : 0.1 }} />
        </>
      )}
      {tipo === "faixa" && (
        <>
          {umaSo}
          <div style={{ position: "absolute", left: -900, top: -600, width: 2900, height: 3100, transform: `rotate(-20deg) translateX(${interpolate(p, [0, 1], [-3000, 3000])}px)` }}>
            <div style={{ position: "absolute", left: 0, top: 0, width: 220, height: "100%", background: "#FFF" }} />
            <div style={{ position: "absolute", left: 220, top: 0, width: 2500, height: "100%", background: VERMELHO }} />
            <div style={{ position: "absolute", left: 2720, top: 0, width: 180, height: "100%", background: "#000" }} />
          </div>
        </>
      )}
    </AbsoluteFill>
  );
};

registerRoot(() => <Composition id="reels" component={Reels} width={W} height={H} fps={FPS} durationInFrames={DUR} />);
