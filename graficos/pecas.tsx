// As 12 peças do modo fut. Cada uma usa as caixas do layout (graficos/layout/pecas.ts) para posicionar e só
// cuida do movimento.
import React from "react";
import { AbsoluteFill, Freeze, Img, OffthreadVideo, spring, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Acabamento, DuracaoPeca, FundoVermelho, FundoVideo, Texto, contar, useDuracao, useEntrada, useFontes, useSaida, type Fundo } from "./comum.tsx";
import {
  layoutFoto, layoutImpacto, layoutMapa, layoutMaquina, layoutMateria, layoutNome, layoutNumero, layoutPlacar, layoutQuadro, layoutRanking, layoutRecorte, layoutTrofeus, layoutLado, layoutIlustracao, type DadosLado, type DadosIlustracao, trechosDoDestaque,
  type DadosFoto, type DadosImpacto, type DadosMapa, type DadosRecorte, type DadosMaquina, type DadosMateria, type DadosNome, type DadosNumero, type DadosPlacar, type DadosQuadro, type DadosRanking, type DadosTrofeus,
} from "./layout/pecas.ts";
import { COR, MOVIMENTO, ZOOM_CAMERA_MAX } from "./tema.ts";

export interface PropsPeca<D> {
  dados: D;
  fundo?: Fundo;
  duracao_s: number;
}

/** Empurrão lento de câmera na peça inteira (respira) e a saída rápida. */
const Camera: React.FC<{ children: React.ReactNode; de?: number; ate?: number }> = ({ children, de = 1, ate = ZOOM_CAMERA_MAX }) => {
  const frame = useCurrentFrame();
  const durationInFrames = useDuracao();
  const saida = useSaida();
  // o empurrão nunca passa do zoom máximo que o layout reservou
  const s = interpolate(frame, [0, durationInFrames], [de, Math.min(ate, ZOOM_CAMERA_MAX)], { easing: Easing.out(Easing.quad) });
  return <AbsoluteFill style={{ transform: `scale(${s})`, opacity: saida }}>{children}</AbsoluteFill>;
};

// ---------- 1. máquina de escrever ----------
export const MaquinaDeEscrever: React.FC<PropsPeca<DadosMaquina>> = ({ dados }) => {
  useFontes();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationInFrames = useDuracao();
  const l = layoutMaquina(dados);
  const c = l.caixas[0];
  const total = c.texto!.linhas.join(" ").length;
  // digita em no máximo 60% da peça, ~22 letras por segundo
  const tempoDigitar = Math.min(0.6 * durationInFrames, (total / 22) * fps);
  const letras = Math.floor(interpolate(frame, [2, 2 + tempoDigitar], [0, total], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const cursorAceso = Math.floor(frame / 8) % 2 === 0 || letras < total;
  let resto = letras;
  return (
    <AbsoluteFill style={{ backgroundColor: COR.fundo }}>
      <Camera ate={1.035}>
        <Texto
          c={c}
          estilo={{ textShadow: `0 0 28px ${COR.heroi}55` }}
          linha={(texto, i) => {
            const mostra = Math.max(0, Math.min(texto.length, resto));
            resto -= texto.length + 1;
            const ultimaComLetra = mostra < texto.length || i === c.texto!.linhas.length - 1;
            return (
              <>
                {texto.slice(0, mostra)}
                {ultimaComLetra && mostra > 0 && resto < 0 ? (
                  <span style={{ display: "inline-block", width: "0.06em", height: "0.78em", marginLeft: "0.06em", backgroundColor: COR.heroi, opacity: cursorAceso ? 1 : 0, transform: "translateY(0.06em)" }} />
                ) : null}
              </>
            );
          }}
        />
      </Camera>
      <Acabamento />
    </AbsoluteFill>
  );
};

// ---------- 2. número grande ----------
export const NumeroGrande: React.FC<PropsPeca<DadosNumero>> = ({ dados, fundo }) => {
  useFontes();
  const l = layoutNumero(dados);
  const num = l.caixas.find((c) => c.id === "numero")!;
  const leg = l.caixas.find((c) => c.id === "legenda");
  const e = useEntrada(0, true);
  const conta = useEntrada(2);
  const eLeg = useEntrada(MOVIMENTO.escalonar * 2);
  return (
    <AbsoluteFill>
      <FundoVideo fundo={fundo} escurecer={0.6} />
      <Camera>
        <Texto
          c={num}
          estilo={{ transform: `scale(${0.82 + 0.18 * e})`, opacity: Math.min(1, e * 1.4), transformOrigin: "center", textShadow: "0 12px 40px rgba(0,0,0,0.55)" }}
          linha={(t) => contar(t, conta)}
        />
        {leg ? <Texto c={leg} estilo={{ transform: `translateY(${(1 - eLeg) * 40}px)`, opacity: eLeg }} /> : null}
      </Camera>
      <Acabamento />
    </AbsoluteFill>
  );
};

// ---------- 3. nome gigante ----------
export const NomeGigante: React.FC<PropsPeca<DadosNome>> = ({ dados, fundo }) => {
  useFontes();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const l = layoutNome(dados);
  let indice = 0;
  return (
    <AbsoluteFill>
      {fundo ? <FundoVideo fundo={fundo} escurecer={0.75} desfocar={6} /> : <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, #1a0506 0%, #000 70%)` }} />}
      <Camera>
        {l.caixas.map((c) => (
          <Texto
            key={c.id}
            c={c}
            linha={(t) =>
              [...t].map((letra, k) => {
                const atraso = 2 * indice++;
                const e = interpolate(frame - atraso, [0, 0.4 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.6)) });
                return (
                  <span key={k} style={{ display: "inline-block", transform: `translateY(${(1 - e) * 55}%)`, opacity: Math.min(1, e * 1.5) }}>
                    {letra === " " ? " " : letra}
                  </span>
                );
              })
            }
            // corta só embaixo (as letras sobem de baixo); em cima fica livre para o acento (DEMBÉLÉ perdia o É)
            estilo={{ clipPath: `inset(-${0.45 * c.texto!.tamanho}px -${0.2 * c.texto!.tamanho}px 0 -${0.2 * c.texto!.tamanho}px)` }}
          />
        ))}
      </Camera>
      <Acabamento vinheta={0.75} />
    </AbsoluteFill>
  );
};

// ---------- 4. quadro vermelho ----------
export const QuadroVermelho: React.FC<PropsPeca<DadosQuadro>> = ({ dados, fundo }) => {
  useFontes();
  const l = layoutQuadro(dados);
  const q = l.caixas.find((c) => c.id === "quadro")!;
  const leg = l.caixas.find((c) => c.id === "legenda");
  const e = useEntrada(0, true);
  const eLeg = useEntrada(MOVIMENTO.escalonar * 2);
  return (
    <AbsoluteFill>
      <FundoVermelho />
      <Camera ate={1.03}>
        <div
          style={{
            position: "absolute", left: q.x, top: q.y, width: q.w, height: q.h, overflow: "hidden", borderRadius: 14,
            boxShadow: "0 30px 80px rgba(0,0,0,0.6)", transform: `scale(${0.88 + 0.12 * e}) rotate(${(1 - e) * -2}deg)`, opacity: Math.min(1, e * 1.5),
          }}
        >
          {fundo ? <FundoVideo fundo={fundo} escurecer={0} /> : <AbsoluteFill style={{ backgroundColor: COR.cartaoLinha }} />}
        </div>
        {leg ? <Texto c={leg} estilo={{ transform: `translateY(${(1 - eLeg) * 30}px)`, opacity: eLeg }} /> : null}
      </Camera>
      <Acabamento vinheta={0.7} />
    </AbsoluteFill>
  );
};

// ---------- 5. print de matéria ----------
export const PrintMateria: React.FC<PropsPeca<DadosMateria>> = ({ dados }) => {
  useFontes();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const l = layoutMateria(dados);
  const cartao = l.caixas.find((c) => c.id === "cartao")!;
  const tit = l.caixas.find((c) => c.id === "titulo")!;
  const barras = l.caixas.find((c) => c.id === "barras")!;
  const e = useEntrada(0);
  const t = tit.texto!;
  const trechos = trechosDoDestaque(t.linhas, dados.destaque, t.fonte, t.tamanho, t.espacamento);
  // o marca-texto passa linha por linha, depois que o cartão assentou
  const inicioMarca = Math.round(0.5 * fps);
  const porTrecho = Math.round(0.35 * fps);
  return (
    <AbsoluteFill>
      <FundoVermelho />
      <Camera>
        <div style={{ position: "absolute", inset: 0, transform: `perspective(1600px) rotateX(${(1 - e) * 14}deg) translateY(${(1 - e) * 120}px)`, opacity: Math.min(1, e * 1.4) }}>
          <div style={{ position: "absolute", left: cartao.x, top: cartao.y, width: cartao.w, height: cartao.h, backgroundColor: COR.papel, borderRadius: 10, boxShadow: "0 40px 90px rgba(0,0,0,0.55)" }} />
          {trechos.map((r, i) => {
            const p = interpolate(frame, [inicioMarca + i * porTrecho, inicioMarca + (i + 1) * porTrecho], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.quad) });
            return (
              <div key={i} style={{ position: "absolute", left: tit.x + r.x - 6, top: tit.y + r.linha * t.tamanho * t.entrelinha + t.tamanho * 0.18, width: (r.w + 12) * p, height: t.tamanho * 0.86, backgroundColor: COR.marcaTexto, borderRadius: 4 }} />
            );
          })}
          {l.caixas.filter((c) => c.papel === "texto").map((c) => <Texto key={c.id} c={c} />)}
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ position: "absolute", left: barras.x, top: barras.y + i * 40, width: barras.w * (i === 2 ? 0.62 : 1), height: 22, backgroundColor: "#D9D6CE", borderRadius: 4 }} />
          ))}
        </div>
      </Camera>
      <Acabamento />
    </AbsoluteFill>
  );
};

// ---------- 6. placar ----------
export const Placar: React.FC<PropsPeca<DadosPlacar>> = ({ dados, fundo }) => {
  useFontes();
  const l = layoutPlacar(dados);
  const cartao = l.caixas.find((c) => c.id === "cartao")!;
  const e = useEntrada(0);
  const conta = useEntrada(8);
  const pos = (id: string) => l.caixas.find((c) => c.id === id);
  const atraso = (k: number) => useEntrada(4 + k * MOVIMENTO.escalonar);
  const eNomes = atraso(0), eVs = atraso(2);
  return (
    <AbsoluteFill>
      <FundoVideo fundo={fundo} escurecer={0.7} desfocar={8} />
      <Camera>
        <div style={{ position: "absolute", inset: 0, transform: `translateY(${(1 - e) * 90}px)`, opacity: Math.min(1, e * 1.4) }}>
          <div style={{ position: "absolute", left: cartao.x, top: cartao.y, width: cartao.w, height: cartao.h, backgroundColor: COR.cartao, borderRadius: 22, border: `2px solid ${COR.cartaoLinha}`, boxShadow: "0 30px 80px rgba(0,0,0,0.6)" }} />
          {pos("competicao") ? <Texto c={pos("competicao")!} estilo={{ opacity: eNomes }} /> : null}
          <Texto c={pos("time_a")!} estilo={{ opacity: eNomes, transform: `translateY(${(1 - eNomes) * 20}px)` }} />
          <Texto c={pos("time_b")!} estilo={{ opacity: eNomes, transform: `translateY(${(1 - eNomes) * 20}px)` }} />
          <Texto c={pos("gols_a")!} linha={(t) => contar(t, conta)} estilo={{ opacity: Math.min(1, conta * 2) }} />
          <Texto c={pos("gols_b")!} linha={(t) => contar(t, conta)} estilo={{ opacity: Math.min(1, conta * 2) }} />
          <Texto c={pos("vs")!} estilo={{ opacity: eVs, transform: `scale(${0.6 + 0.4 * eVs})` }} />
        </div>
      </Camera>
      <Acabamento />
    </AbsoluteFill>
  );
};

// ---------- 7. ranking ----------
export const Ranking: React.FC<PropsPeca<DadosRanking>> = ({ dados }) => {
  useFontes();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const l = layoutRanking(dados);
  const titulo = l.caixas.find((c) => c.id === "titulo")!;
  const eTit = useEntrada(0);
  const linhas = l.caixas.filter((c) => c.id.startsWith("barra")).length;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, #0b0b0e 0%, #1b0607 100%)` }}>
      <Camera ate={1.02}>
        <Texto c={titulo} estilo={{ opacity: eTit, transform: `translateX(${(1 - eTit) * -60}px)` }} />
        {Array.from({ length: linhas }, (_, i) => {
          const n = i + 1;
          const atraso = 6 + i * MOVIMENTO.escalonar;
          const e = interpolate(frame - atraso, [0, 0.45 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
          const barra = l.caixas.find((c) => c.id === `barra${n}`)!;
          const nome = l.caixas.find((c) => c.id === `nome${n}`)!;
          const destaque = nome.texto!.cor === COR.heroi;
          const estilo = { opacity: e, transform: `translateX(${(1 - e) * -40}px)` };
          return (
            <React.Fragment key={n}>
              <Texto c={l.caixas.find((c) => c.id === `pos${n}`)!} estilo={estilo} />
              <Texto c={nome} estilo={estilo} />
              <div style={{ position: "absolute", left: barra.x, top: barra.y, height: barra.h, width: barra.w * e, backgroundColor: destaque ? COR.heroi : "#3A3A42", borderRadius: 6 }} />
              <Texto c={l.caixas.find((c) => c.id === `valor${n}`)!} estilo={{ opacity: e, transform: `translateX(${(e - 1) * (barra.w + 24)}px)` }} />
            </React.Fragment>
          );
        })}
      </Camera>
      <Acabamento />
    </AbsoluteFill>
  );
};

// ---------- 8. troféus ----------
/** Taça desenhada por nós (SVG): copa, alças, haste e base, em dourado com brilho. */
const Taca: React.FC<{ w: number; h: number; brilho: number }> = ({ w, h, brilho }) => (
  <svg width={w} height={h} viewBox="0 0 100 125" style={{ overflow: "visible", filter: `drop-shadow(0 0 ${8 + 22 * brilho}px rgba(255,210,80,${0.35 + 0.4 * brilho}))` }}>
    <defs>
      <linearGradient id="ouro" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#FFF1B0" />
        <stop offset="0.45" stopColor="#F2C14E" />
        <stop offset="1" stopColor="#A87412" />
      </linearGradient>
    </defs>
    <path d="M22 8 H78 V30 C78 52 66 66 50 68 C34 66 22 52 22 30 Z" fill="url(#ouro)" />
    <path d="M22 16 C6 16 6 42 26 46" fill="none" stroke="url(#ouro)" strokeWidth="6" strokeLinecap="round" />
    <path d="M78 16 C94 16 94 42 74 46" fill="none" stroke="url(#ouro)" strokeWidth="6" strokeLinecap="round" />
    <rect x="45" y="67" width="10" height="22" fill="url(#ouro)" />
    <path d="M32 89 H68 L72 101 H28 Z" fill="url(#ouro)" />
    <rect x="22" y="101" width="56" height="16" rx="3" fill="#2A1C06" stroke="url(#ouro)" strokeWidth="3" />
    <path d="M32 14 C30 30 34 46 42 56" fill="none" stroke="#FFFBE6" strokeOpacity={0.6} strokeWidth="4" strokeLinecap="round" />
  </svg>
);

export const Trofeus: React.FC<PropsPeca<DadosTrofeus>> = ({ dados, fundo }) => {
  useFontes();
  const frame = useCurrentFrame();
  const l = layoutTrofeus(dados);
  const tit = l.caixas.find((c) => c.id === "titulo");
  const eTit = useEntrada(0);
  const n = l.caixas.filter((c) => c.id.startsWith("taca")).length;
  return (
    <AbsoluteFill>
      {fundo ? <FundoVideo fundo={fundo} escurecer={0.72} desfocar={6} /> : <FundoVermelho />}
      <Camera>
        {tit ? <Texto c={tit} estilo={{ opacity: eTit, transform: `translateY(${(1 - eTit) * -30}px)` }} /> : null}
        {Array.from({ length: n }, (_, i) => {
          const c = l.caixas.find((x) => x.id === `taca${i + 1}`)!;
          const r = l.caixas.find((x) => x.id === `rotulo${i + 1}`)!;
          const atraso = 6 + i * MOVIMENTO.escalonar * 2;
          return <TacaAnimada key={i} c={c} r={r} atraso={atraso} frame={frame} />;
        })}
      </Camera>
      <Acabamento vinheta={0.6} />
    </AbsoluteFill>
  );
};

const TacaAnimada: React.FC<{ c: { x: number; y: number; w: number; h: number }; r: Parameters<typeof Texto>[0]["c"]; atraso: number; frame: number }> = ({ c, r, atraso, frame }) => {
  const e = useEntrada(atraso, true);
  const eR = useEntrada(atraso + 6);
  // brilho que pulsa logo depois de a taça cair no lugar
  const brilho = interpolate(frame - atraso, [4, 12, 30], [0, 1, 0.35], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <>
      <div style={{ position: "absolute", left: c.x, top: c.y, width: c.w, height: c.h, transform: `translateY(${(1 - e) * 80}px) scale(${0.6 + 0.4 * e})`, opacity: Math.min(1, e * 2) }}>
        <Taca w={c.w} h={c.h} brilho={brilho} />
      </div>
      <Texto c={r} estilo={{ opacity: eR, transform: `translateY(${(1 - eR) * 20}px)` }} />
    </>
  );
};

// ---------- 9. foto ----------
export const Foto: React.FC<PropsPeca<DadosFoto>> = ({ dados, fundo }) => {
  useFontes();
  const l = layoutFoto(dados);
  const q = l.caixas.find((c) => c.id === "foto")!;
  const leg = l.caixas.find((c) => c.id === "legenda");
  const e = useEntrada(0, true);
  const eLeg = useEntrada(MOVIMENTO.escalonar * 2);
  // flash de câmera no começo (a foto "é tirada")
  const frame = useCurrentFrame();
  const flash = interpolate(frame, [0, 6], [0.8, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Freeze frame={0}>
        <FundoVideo fundo={fundo} escurecer={0.6} desfocar={18} />
      </Freeze>
      <Camera ate={1.03}>
        <div
          style={{
            position: "absolute", left: q.x - 16, top: q.y - 16, width: q.w + 32, height: q.h + 32, backgroundColor: COR.papel, padding: 16, boxSizing: "border-box",
            boxShadow: "0 30px 90px rgba(0,0,0,0.65)", transform: `rotate(${-3 + (1 - e) * -6}deg) scale(${0.85 + 0.15 * e})`, opacity: Math.min(1, e * 1.6),
          }}
        >
          <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
            <Freeze frame={0}>
              <FundoVideo fundo={fundo} escurecer={0} />
            </Freeze>
          </div>
        </div>
        {leg ? <Texto c={leg} estilo={{ transform: `translateY(${(1 - eLeg) * 30}px)`, opacity: eLeg }} /> : null}
      </Camera>
      <AbsoluteFill style={{ backgroundColor: "#fff", opacity: flash }} />
      <Acabamento vinheta={0.6} />
    </AbsoluteFill>
  );
};

// ---------- 10. jogador recortado ----------
export const Recorte: React.FC<PropsPeca<DadosRecorte>> = ({ dados, fundo }) => {
  useFontes();
  const frame = useCurrentFrame();
  const durationInFrames = useDuracao();
  const l = layoutRecorte(dados);
  const j = l.caixas.find((c) => c.id === "jogador")!;
  const tit = l.caixas.find((c) => c.id === "titulo");
  const txt = l.caixas.find((c) => c.id === "texto");
  const e = useEntrada(0, true);
  const eT = useEntrada(MOVIMENTO.escalonar * 2);
  const eX = useEntrada(MOVIMENTO.escalonar * 4);
  const direita = dados.lado !== "esquerda";
  // o jogador respira devagar (paralaxe): aproxima um pouco mais que o fundo
  const zoom = interpolate(frame, [0, durationInFrames], [1, 1.06], { easing: Easing.inOut(Easing.sin) });
  const contorno = [[5, 0], [-5, 0], [0, 5], [0, -5]].map(([x, y]) => `drop-shadow(${x}px ${y}px 0 ${COR.branco})`).join(" ");
  const src = dados.imagem ? (/^https?:/.test(dados.imagem) ? dados.imagem : staticFile(dados.imagem)) : null;
  return (
    <AbsoluteFill>
      <FundoVideo fundo={fundo} escurecer={0.55} desfocar={16} />
      <AbsoluteFill style={{ background: `linear-gradient(${direita ? 90 : 270}deg, rgba(87,22,23,0.92) 0%, rgba(133,32,35,0.55) 55%, rgba(0,0,0,0.2) 100%)` }} />
      <Camera ate={1.02}>
        {src ? (
          <div style={{ position: "absolute", left: j.x, top: j.y, width: j.w, height: j.h, transform: `translateX(${(1 - e) * (direita ? 260 : -260)}px) scale(${zoom})`, transformOrigin: "bottom center", opacity: Math.min(1, e * 1.4) }}>
            <Img src={src} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "bottom center", filter: `${contorno} drop-shadow(0 30px 40px rgba(0,0,0,0.6))` }} />
          </div>
        ) : null}
        {tit ? <Texto c={tit} estilo={{ opacity: eT, transform: `translateX(${(1 - eT) * (direita ? -60 : 60)}px)` }} /> : null}
        {txt ? <Texto c={txt} estilo={{ opacity: eX, transform: `translateY(${(1 - eX) * 20}px)` }} /> : null}
      </Camera>
      <Acabamento vinheta={0.6} />
    </AbsoluteFill>
  );
};

/** Pôster é o padrão; "classico" mantém o recorte antigo (contorno branco, texto ao lado). */
const RecorteEscolha: React.FC<PropsPeca<DadosRecorte>> = (p) => (p.dados.estilo === "classico" ? <Recorte {...p} /> : <RecortePoster {...p} />);

// ---------- 11. palavra de impacto ----------
export const PalavraImpacto: React.FC<PropsPeca<DadosImpacto>> = ({ dados, fundo }) => {
  useFontes();
  const frame = useCurrentFrame();
  const durationInFrames = useDuracao();
  const l = layoutImpacto(dados);
  const p = l.caixas.find((c) => c.id === "palavra")!;
  const a = l.caixas.find((c) => c.id === "apoio");
  const e = useEntrada(0, true);
  const eA = useEntrada(MOVIMENTO.escalonar * 3);
  // entra grande e "assenta" com um tranco; depois continua aproximando devagar (passa da borda)
  const escala = interpolate(e, [0, 1], [1.5, 1]) * interpolate(frame, [0, durationInFrames], [1, 1.12]);
  const tranco = frame < 6 ? (frame % 2 ? 8 : -8) * (1 - frame / 6) : 0;
  const espaco = interpolate(e, [0, 1], [0.25, 0.02]);
  return (
    <AbsoluteFill>
      {fundo ? <FundoVideo fundo={fundo} escurecer={0.7} desfocar={10} /> : <FundoVermelho />}
      {fundo ? <AbsoluteFill style={{ backgroundColor: COR.vermelhoBorda, mixBlendMode: "multiply", opacity: 0.55 }} /> : null}
      <AbsoluteFill style={{ transform: `translate(${tranco}px, ${-tranco / 2}px) scale(${escala})` }}>
        <Texto c={p} estilo={{ opacity: Math.min(1, e * 2), letterSpacing: `${espaco}em`, textShadow: "0 20px 60px rgba(0,0,0,0.7)" }} />
      </AbsoluteFill>
      {a ? <Texto c={a} estilo={{ opacity: eA }} /> : null}
      <Acabamento vinheta={0.8} />
    </AbsoluteFill>
  );
};

// ---------- 12. mapa ----------
/** Mercator em graus: x = longitude, y = −latitude "esticada" (o norte para cima). */
const mercY = (lat: number) => (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
type Caminho = { sigla: string; d: string };
// o mapa-múndi (1,6 MB) só é baixado quando uma peça mapa aparece: embutido, deixava todo render lento para abrir
let caminhosCarregando: Promise<Caminho[]> | null = null;
function carregarCaminhos(): Promise<Caminho[]> {
  caminhosCarregando ??= fetch(staticFile("mapas/paises.json"))
    .then((r) => r.json() as Promise<{ nome: string; sigla: string; aneis: [number, number][][] }[]>)
    .then((paises) => paises.map((p) => ({
      sigla: p.sigla,
      d: p.aneis.map((anel) => anel.map(([lon, lat], i) => `${i ? "L" : "M"}${lon.toFixed(3)} ${mercY(lat).toFixed(3)}`).join("") + "Z").join(""),
    })));
  return caminhosCarregando;
}
function useCaminhos(): Caminho[] {
  const [c, setC] = React.useState<Caminho[]>([]);
  const [espera] = React.useState(() => delayRender("carregando o mapa"));
  React.useEffect(() => {
    carregarCaminhos().then((x) => { setC(x); continueRender(espera); });
  }, [espera]);
  return c;
}

export const Mapa: React.FC<PropsPeca<DadosMapa>> = ({ dados }) => {
  useFontes();
  const CAMINHOS = useCaminhos();
  const frame = useCurrentFrame();
  const durationInFrames = useDuracao();
  const l = layoutMapa(dados);
  const lugar = l.caixas.find((c) => c.id === "lugar")!;
  const leg = l.caixas.find((c) => c.id === "legenda");
  // a câmera desce do continente até a região (de ~50° de largura até ~9°: o contorno 1:50m não tem mais detalhe)
  const t = interpolate(frame, [0, durationInFrames * 0.75], [0, 1], { extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const largura = Math.exp(interpolate(t, [0, 1], [Math.log(50), Math.log(9)]));
  const cx = dados.lon, cy = mercY(dados.lat);
  const altura = (largura * 9) / 16;
  const eNome = useEntrada(Math.round(durationInFrames * 0.55));
  const pulso = (frame % 30) / 30;
  return (
    <AbsoluteFill style={{ backgroundColor: "#0B1220" }}>
      <svg width="100%" height="100%" viewBox={`${cx - largura / 2} ${cy - altura / 2} ${largura} ${altura}`} preserveAspectRatio="xMidYMid slice">
        {CAMINHOS.map((c) => (
          <path
            key={c.sigla + c.d.length}
            d={c.d}
            fill={c.sigla === dados.pais ? "#5A1A1C" : "#1C2433"}
            stroke={c.sigla === dados.pais ? COR.heroi : "#3A4458"}
            strokeWidth={c.sigla === dados.pais ? 2.5 : 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <circle cx={cx} cy={cy} r={largura * 0.012 * (1 + 2 * pulso)} fill="none" stroke={COR.marcaTexto} strokeOpacity={1 - pulso} strokeWidth={3} vectorEffect="non-scaling-stroke" />
        <circle cx={cx} cy={cy} r={largura * 0.009} fill={COR.marcaTexto} />
      </svg>
      <Texto c={lugar} estilo={{ opacity: eNome, transform: `translateY(${(1 - eNome) * 30}px)`, textShadow: "0 6px 24px rgba(0,0,0,0.8)" }} />
      {leg ? <Texto c={leg} estilo={{ opacity: eNome }} /> : null}
      <Acabamento vinheta={0.7} />
    </AbsoluteFill>
  );
};


// ---------- 10b. recorte "pôster" (padrão desde o v2.3) ----------
/** Jogador no centro, sem contorno branco, com luz de recorte vermelha; a palavra gigante fica ATRÁS dele. */
const RecortePoster: React.FC<PropsPeca<DadosRecorte>> = ({ dados, fundo }) => {
  useFontes();
  const frame = useCurrentFrame();
  const durationInFrames = useDuracao();
  const l = layoutRecorte(dados);
  const j = l.caixas.find((c) => c.id === "jogador")!;
  const e = useEntrada(4, true);
  const eP = useEntrada(0);
  const eX = useEntrada(MOVIMENTO.escalonar * 4);
  const saida = useSaida();
  const src = dados.imagem ? (/^https?:/.test(dados.imagem) ? dados.imagem : staticFile(dados.imagem)) : null;
  const palavra = (dados.titulo ?? "").toUpperCase();
  const tam = Math.min(420, (0.98 * 1920) / Math.max(1, palavra.length * 0.5));
  const abre = interpolate(frame, [0, durationInFrames], [0.02, 0.09]);
  const sobe = interpolate(frame, [0, durationInFrames], [0, -24]);
  const raio = interpolate(frame, [0, durationInFrames], [-20, 20]);
  const jw = j.w * 1.05, jh = j.h * 1.05;
  const eC = useEntrada(MOVIMENTO.escalonar * 2);
  const clones = dados.clones !== false && src ? [2, 1].flatMap((k) => [-k, k]) : [];
  return (
    <AbsoluteFill style={{ opacity: saida }}>
      <FundoVideo fundo={fundo} escurecer={0.72} desfocar={22} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 60%, rgba(235,29,32,0.55) 0%, rgba(87,22,23,0.75) 45%, rgba(0,0,0,0.95) 100%)" }} />
      <AbsoluteFill style={{ background: `linear-gradient(${100 + raio}deg, transparent 35%, rgba(255,225,77,0.10) 48%, transparent 60%)` }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateY(${-90 + sobe}px) scale(${interpolate(eP, [0, 1], [1.25, 1])})`, opacity: eP }}>
        <div style={{ fontFamily: "Anton", fontSize: tam, lineHeight: 1, letterSpacing: `${abre}em`, color: "transparent", WebkitTextStroke: "3px rgba(245,245,242,0.35)", position: "absolute", transform: "translate(10px, 14px)", whiteSpace: "nowrap" }}>{palavra}</div>
        <div style={{ fontFamily: "Anton", fontSize: tam, lineHeight: 1, letterSpacing: `${abre}em`, whiteSpace: "nowrap", background: "linear-gradient(180deg, #FFFFFF 0%, #F5F5F2 45%, rgba(245,245,242,0.15) 100%)", WebkitBackgroundClip: "text", color: "transparent" }}>{palavra}</div>
      </AbsoluteFill>
      {clones.map((k) => (
        <div key={k} style={{ position: "absolute", left: (1920 - jw) / 2, top: 1080 - jh + 30, width: jw, height: jh, transform: `translateX(${k * 300 * eC}px) scale(${1 - Math.abs(k) * 0.08})`, transformOrigin: "bottom center", opacity: (Math.abs(k) === 1 ? 0.5 : 0.25) * eC }}>
          <Img src={src!} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "bottom center", filter: "grayscale(1) sepia(1) hue-rotate(-50deg) saturate(5) brightness(0.55)" }} />
        </div>
      ))}
      {src ? (
        <div style={{ position: "absolute", left: (1920 - jw) / 2, top: 1080 - jh + 30, width: jw, height: jh, transform: `translateY(${(1 - e) * 220}px) scale(${interpolate(frame, [0, durationInFrames], [1, 1.07])})`, transformOrigin: "bottom center", opacity: Math.min(1, e * 1.5) }}>
          <Img src={src} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "bottom center", filter: "drop-shadow(0 0 28px rgba(235,29,32,0.65)) drop-shadow(0 30px 50px rgba(0,0,0,0.8)) contrast(1.08) saturate(1.1)" }} />
        </div>
      ) : null}
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.85) 0%, transparent 28%)" }} />
      {dados.texto ? (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 70, display: "flex", justifyContent: "center", opacity: eX, transform: `translateY(${(1 - eX) * 24}px)` }}>
          <div style={{ fontFamily: "BarlowExtraBold", fontSize: 54, letterSpacing: "0.18em", color: COR.marcaTexto, textTransform: "uppercase", borderTop: `4px solid ${COR.heroi}`, paddingTop: 10 }}>{dados.texto}</div>
        </div>
      ) : null}
      <Acabamento vinheta={0.7} />
    </AbsoluteFill>
  );
};

// ---------- 13. lado a lado ----------
/** Pictograma (estilo olímpico): traços grossos com ponta redonda e cabeça redonda. */
type P = [number, number];
const Bonequinho: React.FC<{ cabeca: P; pescoco: P; quadril: P; maos: [P, P]; cotovelos: [P, P]; joelhos: [P, P]; pes: [P, P]; cor?: string; grossura?: number }> = ({ cabeca, pescoco, quadril, maos, cotovelos, joelhos, pes, cor = COR.branco, grossura = 34 }) => {
  const L = (a: P, b: P, k: string) => <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={cor} strokeWidth={grossura} strokeLinecap="round" />;
  return (
    <g>
      <circle cx={cabeca[0]} cy={cabeca[1]} r={grossura * 1.45} fill={cor} />
      {L(pescoco, quadril, "t")}
      {[0, 1].map((i) => [L(pescoco, cotovelos[i], "b" + i), L(cotovelos[i], maos[i], "m" + i), L(quadril, joelhos[i], "c" + i), L(joelhos[i], pes[i], "p" + i)])}
    </g>
  );
};
const Bola: React.FC<{ x: number; y: number; r: number; giro?: number }> = ({ x, y, r, giro = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${giro})`}>
    <circle r={r} fill="#fff" stroke="#111" strokeWidth={r * 0.06} />
    <polygon points={[0, 1, 2, 3, 4].map((i) => `${Math.sin((i * 2 * Math.PI) / 5) * r * 0.38},${-Math.cos((i * 2 * Math.PI) / 5) * r * 0.38}`).join(" ")} fill="#111" />
    {[0, 1, 2, 3, 4].map((i) => { const a = (i * 2 * Math.PI) / 5; return <line key={i} x1={Math.sin(a) * r * 0.38} y1={-Math.cos(a) * r * 0.38} x2={Math.sin(a) * r * 0.95} y2={-Math.cos(a) * r * 0.95} stroke="#111" strokeWidth={r * 0.06} />; })}
  </g>
);

export const LadoALado: React.FC<PropsPeca<DadosLado>> = ({ dados, fundo }) => {
  useFontes();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationInFrames = useDuracao();
  const l = layoutLado(dados);
  const c = (id: string) => l.caixas.find((x) => x.id === id);
  const eE = useEntrada(0, true);
  const eD = useEntrada(7, true);
  const eTE = useEntrada(10);
  const eTD = useEntrada(16);
  const saida = useSaida();
  const xis = interpolate(frame, [18, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const tremor = frame >= 18 && frame < 26 ? (frame % 2 ? 10 : -10) : 0;
  const zoom = interpolate(frame, [0, durationInFrames], [1.05, 1.14]);
  const linha = interpolate(frame, [6, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const src = fundo ? (/^https?:/.test(fundo.src) ? fundo.src : staticFile(fundo.src)) : null;
  const fx = dados.foco_x ?? 0.5;
  const corpo = { cabeca: [1440, 330] as P, pescoco: [1440, 420] as P, quadril: [1440, 640] as P, cotovelos: [[1370, 520], [1515, 515]] as [P, P], maos: [[1330, 615], [1550, 610]] as [P, P], joelhos: [[1395, 760], [1490, 765]] as [P, P], pes: [[1390, 890], [1525, 885]] as [P, P] };
  const x2 = Math.max(0, xis * 1.4 - 0.4);
  const img = dados.imagem ? (/^https?:/.test(dados.imagem) ? dados.imagem : staticFile(dados.imagem)) : null;
  const ih = 980, iw = ih * (dados.proporcao ?? 0.8);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000", opacity: saida }}>
      {/* lado bom: o clipe, quente, com o jogador puxado para o meio da metade esquerda */}
      <AbsoluteFill style={{ clipPath: "polygon(0 0, 54% 0, 46% 100%, 0 100%)", transform: `translateX(${(eE - 1) * 900}px)` }}>
        {src ? (
          <AbsoluteFill style={{ transform: `translateX(${(0.25 - fx) * 1920}px) scale(${zoom})`, filter: img ? "saturate(1.2) brightness(0.55) blur(8px)" : "saturate(1.25) contrast(1.08) brightness(0.9)" }}>
            <OffthreadVideo src={src} trimBefore={Math.round((fundo?.inicio_s ?? 0) * fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </AbsoluteFill>
        ) : <FundoVermelho />}
        <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.85) 0%, transparent 45%), linear-gradient(90deg, rgba(255,170,40,0.18), transparent 60%)" }} />
      </AbsoluteFill>
      {/* lado ruim: silhueta escura que leva um X */}
      <AbsoluteFill style={{ clipPath: "polygon(54% 0, 100% 0, 100% 100%, 46% 100%)", transform: `translateX(${(1 - eD) * 900 + tremor}px)` }}>
        <AbsoluteFill style={{ background: "radial-gradient(ellipse at 72% 55%, #3a3a40 0%, #141418 60%, #050506 100%)" }} />
        <svg width="100%" height="100%" viewBox="0 0 1920 1080" style={{ position: "absolute" }}>
          <ellipse cx={1450} cy={900} rx={170} ry={22} fill="rgba(0,0,0,0.6)" />
          <g transform={`rotate(${interpolate(xis, [0, 1], [0, -8])} 1440 900)`}><Bonequinho {...corpo} cor="#55555c" /></g>
          <text x={1440} y={355} textAnchor="middle" fontFamily="Anton" fontSize={70} fill="#141418">?</text>
          <Bola x={1650} y={760} r={34} giro={frame * 4} />
          <path d={`M1230 240 L${1230 + 420 * xis} ${240 + 560 * xis}`} stroke={COR.heroi} strokeWidth={46} strokeLinecap="round" opacity={xis > 0 ? 1 : 0} />
          <path d={`M1650 240 L${1650 - 420 * x2} ${240 + 560 * x2}`} stroke={COR.heroi} strokeWidth={46} strokeLinecap="round" opacity={x2 > 0 ? 1 : 0} />
        </svg>
        <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.85) 0%, transparent 45%)" }} />
      </AbsoluteFill>
      {/* o jogador recortado passa por cima da divisão (sai da moldura) */}
      {img ? (
        <div style={{ position: "absolute", left: 470 - iw / 2, top: 1080 - ih + 40, width: iw, height: ih, transform: `translateX(${(eE - 1) * 700}px) scale(${interpolate(frame, [0, durationInFrames], [1, 1.06])})`, transformOrigin: "bottom center" }}>
          <Img src={img} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "bottom center", filter: "drop-shadow(0 0 26px rgba(255,200,60,0.55)) drop-shadow(0 30px 40px rgba(0,0,0,0.8))" }} />
        </div>
      ) : null}
      {/* a faísca na divisão */}
      <svg width="100%" height="100%" viewBox="0 0 1920 1080" style={{ position: "absolute" }}>
        <line x1={1037} y1={0} x2={1037 - 154 * linha} y2={1080 * linha} stroke="#fff" strokeWidth={10} style={{ filter: "drop-shadow(0 0 18px #fff) drop-shadow(0 0 40px #FFE14D)" }} />
      </svg>
      {(["esq", "esq_nome"] as const).map((id) => (c(id) ? <Texto key={id} c={c(id)!} estilo={{ opacity: eTE, transform: `translateY(${(1 - eTE) * 40}px)`, textShadow: "0 6px 30px rgba(0,0,0,0.9)" }} /> : null))}
      {(["dir", "dir_nome"] as const).map((id) => (c(id) ? <Texto key={id} c={c(id)!} estilo={{ opacity: eTD, transform: `translateY(${(1 - eTD) * 40}px)`, textShadow: "0 6px 30px rgba(0,0,0,0.9)" }} /> : null))}
      <AbsoluteFill style={{ backgroundColor: "#fff", opacity: interpolate(frame, [7, 9, 13], [0, 0.5, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />
      <Acabamento vinheta={0.6} />
    </AbsoluteFill>
  );
};

// ---------- 14. ilustração ----------
const Campo: React.FC<{ cor1?: string; cor2?: string }> = ({ cor1 = "#1d6b34", cor2 = "#0b2e17" }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 45%, ${cor1} 0%, ${cor2} 85%)` }}>
    <AbsoluteFill style={{ background: "repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0 160px, transparent 160px 320px)" }} />
  </AbsoluteFill>
);

const Joelho: React.FC = () => {
  const frame = useCurrentFrame();
  // a coxa sobe (0 → 100°) até o contato; a bola cai, bate no joelho e sai torta; a câmera fecha no joelho
  const a = interpolate(frame, [0, 12], [0, 100], { extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.6)) }) * (Math.PI / 180);
  const quadril: P = [900, 600];
  const joelho: P = [quadril[0] + 160 * Math.sin(a), quadril[1] + 160 * Math.cos(a)];
  const pe: P = [joelho[0] - 20, joelho[1] + 150];
  const contato = 13;
  const bx = frame < contato ? interpolate(frame, [0, contato], [1350, joelho[0] + 10]) : interpolate(frame, [contato, contato + 20], [joelho[0] + 10, 1560], { extrapolateRight: "clamp" });
  const by = frame < contato ? interpolate(frame, [0, contato], [-80, joelho[1] - 70], { easing: Easing.in(Easing.quad) }) : interpolate(frame, [contato, contato + 20], [joelho[1] - 70, -150], { extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  const zoom = interpolate(frame, [contato + 2, contato + 22], [1, 1.6], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const anel = interpolate(frame, [contato + 8, contato + 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const impacto = interpolate(frame, [contato, contato + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: `${joelho[0]}px ${joelho[1] - 60}px` }}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <ellipse cx={920} cy={905} rx={190} ry={24} fill="rgba(0,0,0,0.35)" />
        <Bonequinho cabeca={[905, 330]} pescoco={[905, 420]} quadril={quadril} cotovelos={[[830, 500], [985, 490]]} maos={[[760, 545], [1060, 540]]} joelhos={[[885, 755], joelho]} pes={[[880, 900], pe]} />
        {frame >= contato ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const t = (i / 8) * Math.PI * 2; return <line key={i} x1={joelho[0] + Math.cos(t) * 60} y1={joelho[1] - 50 + Math.sin(t) * 60} x2={joelho[0] + Math.cos(t) * (60 + 70 * (1 - impacto))} y2={joelho[1] - 50 + Math.sin(t) * (60 + 70 * (1 - impacto))} stroke={COR.marcaTexto} strokeWidth={10} strokeLinecap="round" opacity={impacto} />; }) : null}
        <circle cx={joelho[0]} cy={joelho[1] - 15} r={95} fill="none" stroke={COR.heroi} strokeWidth={12} strokeDasharray={600} strokeDashoffset={600 * (1 - anel)} />
        <Bola x={bx} y={by} r={46} giro={frame * 15} />
      </svg>
    </AbsoluteFill>
  );
};

const Proporcao: React.FC<{ total: number; destaque: number }> = ({ total, destaque }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const passo = 3;
  const fim = total * passo + 6;
  const acende = interpolate(frame, [fim, fim + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const largura = 1600 / total;
  return (
    <svg width="100%" height="100%" viewBox="0 0 1920 1080" style={{ position: "absolute" }}>
      {Array.from({ length: total }, (_, i) => {
        const e = spring({ frame: frame - i * passo, fps, config: MOVIMENTO.molaImpacto });
        const eu = i === destaque - 1;
        const cx = 160 + largura * (i + 0.5);
        const s = 0.42 * e * (eu ? 1 + 0.35 * acende : 1 - 0.08 * acende);
        const cor = eu && acende > 0.5 ? COR.heroi : COR.branco;
        return (
          <g key={i} transform={`translate(${cx} 700) scale(${s}) translate(-905 -900)`} opacity={eu ? 1 : 1 - 0.7 * acende}>
            <Bonequinho cabeca={[905, 330]} pescoco={[905, 420]} quadril={[905, 640]} cotovelos={[[840, 520], [970, 520]]} maos={[[815, 620], [995, 620]]} joelhos={[[870, 770], [940, 770]]} pes={[[860, 900], [950, 900]]} cor={cor} />
          </g>
        );
      })}
    </svg>
  );
};

/** Bola de cada esporte, desenhada (sem imagem de terceiros). */
const BolaEsporte: React.FC<{ esporte: string; giro: number; r?: number }> = ({ esporte, giro, r = 190 }) => {
  const brilho = <circle r={r} fill="url(#brilho)" />;
  if (esporte === "tenis") return (
    <g transform={`rotate(${giro})`}>
      <circle r={r} fill="#D8EA3C" />
      <path d={`M${-r} ${-r * 0.3} C ${-r * 0.3} ${-r * 0.2}, ${-r * 0.3} ${r * 0.9}, ${-r * 0.1} ${r}`} stroke="#fff" strokeWidth={r * 0.085} fill="none" />
      <path d={`M${r} ${r * 0.3} C ${r * 0.3} ${r * 0.2}, ${r * 0.3} ${-r * 0.9}, ${r * 0.1} ${-r}`} stroke="#fff" strokeWidth={r * 0.085} fill="none" />
      {brilho}
    </g>
  );
  if (esporte === "golfe") return (
    <g transform={`rotate(${giro})`}>
      <circle r={r} fill="#F7F7F7" />
      {Array.from({ length: 60 }, (_, i) => { const t = i * 2.399, d = Math.sqrt(i / 60) * r * 0.92; return <circle key={i} cx={Math.cos(t) * d} cy={Math.sin(t) * d} r={r * 0.058} fill="#d5d5d5" />; })}
      {brilho}
    </g>
  );
  if (esporte === "polo") return (
    <g transform={`rotate(${giro})`}>
      <circle r={r} fill="#F6C915" />
      <path d={`M0 ${-r} C ${r * 0.6} ${-r * 0.4}, ${r * 0.6} ${r * 0.4}, 0 ${r}`} stroke="#1A4FA0" strokeWidth={r * 0.14} fill="none" />
      <path d={`M0 ${-r} C ${-r * 0.6} ${-r * 0.4}, ${-r * 0.6} ${r * 0.4}, 0 ${r}`} stroke="#1A4FA0" strokeWidth={r * 0.14} fill="none" />
      {brilho}
    </g>
  );
  if (esporte === "basquete") return (
    <g transform={`rotate(${giro})`}>
      <circle r={r} fill="#E8742A" />
      <line x1={-r} y1={0} x2={r} y2={0} stroke="#2a1608" strokeWidth={r * 0.06} />
      <line x1={0} y1={-r} x2={0} y2={r} stroke="#2a1608" strokeWidth={r * 0.06} />
      <path d={`M${-r * 0.7} ${-r * 0.7} C ${-r * 0.2} ${-r * 0.3}, ${-r * 0.2} ${r * 0.3}, ${-r * 0.7} ${r * 0.7}`} stroke="#2a1608" strokeWidth={r * 0.06} fill="none" />
      <path d={`M${r * 0.7} ${-r * 0.7} C ${r * 0.2} ${-r * 0.3}, ${r * 0.2} ${r * 0.3}, ${r * 0.7} ${r * 0.7}`} stroke="#2a1608" strokeWidth={r * 0.06} fill="none" />
      {brilho}
    </g>
  );
  if (esporte === "beisebol") return (
    <g transform={`rotate(${giro})`}>
      <circle r={r} fill="#F4F1E8" />
      <path d={`M${-r * 0.55} ${-r * 0.8} C ${-r * 0.15} ${-r * 0.3}, ${-r * 0.15} ${r * 0.3}, ${-r * 0.55} ${r * 0.8}`} stroke={COR.heroi} strokeWidth={r * 0.06} strokeDasharray={`${r * 0.08} ${r * 0.06}`} fill="none" />
      <path d={`M${r * 0.55} ${-r * 0.8} C ${r * 0.15} ${-r * 0.3}, ${r * 0.15} ${r * 0.3}, ${r * 0.55} ${r * 0.8}`} stroke={COR.heroi} strokeWidth={r * 0.06} strokeDasharray={`${r * 0.08} ${r * 0.06}`} fill="none" />
      {brilho}
    </g>
  );
  return <Bola x={0} y={0} r={r} giro={giro} />;
};
const Brilho = () => (
  <defs>
    <radialGradient id="brilho" cx="35%" cy="30%" r="75%"><stop offset="0%" stopColor="rgba(255,255,255,0.55)" /><stop offset="45%" stopColor="rgba(255,255,255,0)" /><stop offset="100%" stopColor="rgba(0,0,0,0.45)" /></radialGradient>
  </defs>
);

const Esporte: React.FC<{ esporte: string }> = ({ esporte }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const queda = spring({ frame, fps, config: { damping: 9, stiffness: 140, mass: 0.8 } });
  const y = interpolate(queda, [0, 1], [-300, 470]);
  const achata = frame > 4 && frame < 12 ? 1 - 0.12 * Math.sin(((frame - 4) / 8) * Math.PI) : 1;
  const onda = (k: number) => `M0 ${990 + k * 30} ` + Array.from({ length: 25 }, (_, i) => `Q ${i * 80 + 40} ${990 + k * 30 + (i % 2 ? -18 : 18) * Math.cos(frame / 6 + k)} ${(i + 1) * 80} ${990 + k * 30}`).join(" ");
  return (
    <svg width="100%" height="100%" viewBox="0 0 1920 1080" style={{ position: "absolute" }}>
      <Brilho />
      {esporte === "tenis" ? <g stroke="rgba(255,255,255,0.75)" strokeWidth={10} fill="none"><path d="M260 1080 L700 300 L1220 300 L1660 1080" /><path d="M960 300 L960 1080" /><path d="M520 620 L1400 620" /></g> : null}
      {esporte === "golfe" ? <g><ellipse cx={1500} cy={830} rx={60} ry={16} fill="#0a2a10" /><line x1={1500} y1={830} x2={1500} y2={420} stroke="#eee" strokeWidth={10} /><path d={`M1500 420 L${1650 + 15 * Math.sin(frame / 5)} 460 L1500 500 Z`} fill={COR.heroi} /></g> : null}
      <ellipse cx={960} cy={680} rx={170 * (0.6 + 0.4 * queda)} ry={26} fill="rgba(0,0,0,0.35)" />
      <g transform={`translate(960 ${y}) scale(${1 / achata} ${achata})`}><BolaEsporte esporte={esporte} giro={frame * 3} /></g>
      {esporte === "polo" ? [0, 1, 2].map((k) => <path key={k} d={onda(k)} stroke="rgba(255,255,255,0.5)" strokeWidth={8} fill="none" />) : null}
    </svg>
  );
};

/** "Todos os esportes": as bolas pipocam uma a uma (plop, plop, plop) e ficam quicando. */
const Esportes: React.FC<{ itens: string[] }> = ({ itens }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = itens.length;
  const passo = 4;
  const r = Math.min(120, 1500 / n / 2.4);
  return (
    <svg width="100%" height="100%" viewBox="0 0 1920 1080" style={{ position: "absolute" }}>
      <Brilho />
      {itens.map((esp, i) => {
        const e = spring({ frame: frame - i * passo, fps, config: { damping: 8, stiffness: 220, mass: 0.6 } });
        const cx = 960 + (i - (n - 1) / 2) * (1600 / n);
        const quica = Math.abs(Math.sin((frame - i * passo) / 7)) * 14 * Math.min(1, e);
        const cy = 470 - quica + (i % 2 ? 50 : -30);
        return (
          <g key={esp + i} transform={`translate(${cx} ${cy}) scale(${e})`}>
            <ellipse cx={0} cy={r + 30 + quica} rx={r * 0.8} ry={14} fill="rgba(0,0,0,0.3)" />
            <BolaEsporte esporte={esp} giro={frame * 2 + i * 40} r={r} />
          </g>
        );
      })}
    </svg>
  );
};

export const Ilustracao: React.FC<PropsPeca<DadosIlustracao>> = ({ dados }) => {
  useFontes();
  const l = layoutIlustracao(dados);
  const tit = l.caixas.find((c) => c.id === "titulo");
  const itens = dados.itens ?? ["futebol", "tenis", "golfe", "polo", "basquete", "beisebol"];
  const atraso = dados.cena === "joelho" ? 20 : dados.cena === "proporcao" ? (dados.total ?? 10) * 3 + 8 : dados.cena === "esportes" ? itens.length * 4 + 2 : 8;
  const eT = useEntrada(atraso, true);
  const saida = useSaida();
  const fundos: Record<string, [string, string]> = { tenis: ["#2f6fc0", "#0d2347"], golfe: ["#3a9a45", "#0e3315"], polo: ["#1683b8", "#062a40"] };
  const f = dados.cena === "esporte" ? fundos[dados.esporte ?? ""] : dados.cena === "esportes" ? ["#8a2326", "#2a0a0b"] : undefined;
  return (
    <AbsoluteFill style={{ opacity: saida }}>
      <Campo cor1={f?.[0]} cor2={f?.[1]} />
      {dados.cena === "joelho" ? <Joelho /> : dados.cena === "proporcao" ? <Proporcao total={dados.total ?? 10} destaque={dados.destaque ?? 1} /> : dados.cena === "esportes" ? <Esportes itens={itens} /> : <Esporte esporte={dados.esporte ?? "futebol"} />}
      {tit ? <Texto c={tit} estilo={{ opacity: eT, transform: `scale(${interpolate(eT, [0, 1], [1.4, 1])})`, textShadow: "0 10px 40px rgba(0,0,0,0.8)" }} /> : null}
      <Acabamento vinheta={0.7} />
    </AbsoluteFill>
  );
};

/** Cada peça recebe a própria duração (props.duracao_s), sozinha ou dentro do vídeo montado. */
function comDuracao<D>(Peca: React.FC<PropsPeca<D>>): React.FC<PropsPeca<D>> {
  const Embrulho: React.FC<PropsPeca<D>> = (props) => {
    const { fps } = useVideoConfig();
    return (
      <DuracaoPeca.Provider value={Math.max(1, Math.round(props.duracao_s * fps))}>
        <Peca {...props} />
      </DuracaoPeca.Provider>
    );
  };
  return Embrulho;
}

export const COMPONENTES = {
  maquina_de_escrever: comDuracao(MaquinaDeEscrever),
  numero_grande: comDuracao(NumeroGrande),
  nome_gigante: comDuracao(NomeGigante),
  quadro_vermelho: comDuracao(QuadroVermelho),
  print_materia: comDuracao(PrintMateria),
  placar: comDuracao(Placar),
  ranking: comDuracao(Ranking),
  trofeus: comDuracao(Trofeus),
  foto: comDuracao(Foto),
  recorte: comDuracao(RecorteEscolha),
  palavra_impacto: comDuracao(PalavraImpacto),
  mapa: comDuracao(Mapa),
  lado_a_lado: comDuracao(LadoALado),
  ilustracao: comDuracao(Ilustracao),
} as const;
