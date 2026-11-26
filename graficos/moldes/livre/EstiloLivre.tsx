// Kit universal dos moldes criados de uma referência (modos/livre.json). As peças são as mesmas para todo molde;
// a FICHA de estilo (tema.json do molde, escrita pelo Claude olhando a referência) muda cores, fontes, animação do
// texto, legenda, vinheta, grão e transições. Copia os motions e o ritmo da referência, não as imagens dela.
import React, { useEffect, useState } from "react";
import { PecaAnimal3D, Qualidade3D } from "./Animal3D.tsx";
import { Seguro, useMargemSegura } from "../../areaSegura.tsx";
import { AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

export interface Tema {
  descricao?: string;
  /** papel = cinza claro com vinheta (centro claro); escuro = quase preto; cor = cor_fundo lisa */
  fundo: "papel" | "escuro" | "cor";
  cor_fundo: string;
  cor_texto: string;
  cor_destaque: string;
  cor_legenda: string;
  fonte: "Barlow" | "Anton" | "Bebas" | "Georgia" | "Arial" | "Impact";
  fonte_destaque: "Georgia" | "Script" | "Anton" | "Bebas" | "Barlow" | "Impact";
  destaque_italico: boolean;
  /** legenda pequena da fala embaixo, nas cenas que não são de texto */
  legenda: boolean;
  /** legenda de uma palavra por vez (branca, negrito, terço de baixo), no tempo da fala */
  legenda_palavra?: boolean;
  /** 0 a 1 */
  vinheta: number;
  grao: number;
  animacao_texto: "sobe" | "desfoca" | "escala" | "digita";
  /** empurrão de câmera no vídeo da pessoa: 1 = parado, 1.12 = aproxima 12% na cena */
  zoom_pessoa: number;
}

export const TEMA_PADRAO: Tema = {
  fundo: "papel", cor_fundo: "#d9d6d0", cor_texto: "#1c1c1c", cor_destaque: "#b3122a", cor_legenda: "#ffd23f",
  fonte: "Barlow", fonte_destaque: "Georgia", destaque_italico: true, legenda: true, vinheta: 0.7, grao: 0.35, animacao_texto: "sobe", zoom_pessoa: 1.1,
};

// fontes: as OFL do projeto + as do Windows (Georgia, Segoe Script, Arial, Impact)
const FAMILIA: Record<string, string> = {
  Barlow: "LvBarlow, Arial, sans-serif", Anton: "LvAnton, Impact, sans-serif", Bebas: "LvBebas, Impact, sans-serif",
  Georgia: "Georgia, 'Times New Roman', serif", Arial: "Arial, sans-serif", Impact: "Impact, sans-serif", Script: "'Segoe Script', 'Brush Script MT', cursive",
};
const ARQUIVOS: Record<string, string> = { LvBarlow: "fontes/Barlow-ExtraBold.ttf", LvAnton: "fontes/Anton-Regular.ttf", LvBebas: "fontes/BebasNeue-Regular.ttf" };
export function useFontesLivre() {
  const [pausa] = useState(() => delayRender("fontes do estilo livre"));
  useEffect(() => {
    Promise.all(Object.entries(ARQUIVOS).map(async ([nome, arq]) => document.fonts.add(await new FontFace(nome, `url(${staticFile(arq)})`).load()))).then(() => continueRender(pausa), () => continueRender(pausa));
  }, [pausa]);
}

const TemaCtx = React.createContext<Tema>(TEMA_PADRAO);
const useTema = () => React.useContext(TemaCtx);
type Dados = Record<string, unknown>;
type Peca = React.FC<{ dados: Dados; duracao_s: number; inicio_s: number; aroll?: string; fala?: string }>;
const str = (v: unknown, padrao = "") => (v === undefined || v === null ? padrao : String(v));
const sai = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** "pra *pensar* não *evoluiu*" → palavras com destaque; "|" quebra a linha. */
function palavras(texto: string): { t: string; d: boolean; quebra: boolean }[] {
  const out: { t: string; d: boolean; quebra: boolean }[] = [];
  texto.split(/\s*[|/]\s*/).forEach((linha, i) => {
    linha.trim().split(/\s+/).filter(Boolean).forEach((w, j) => out.push({ t: w.replace(/\*/g, ""), d: /^\*.*\*[.,!?]*$/.test(w) || /^\*/.test(w), quebra: i > 0 && j === 0 }));
  });
  return out;
}
/** Tamanho da fonte para o texto caber em ~3 linhas na largura (conta aproximada por letra). */
const tamanho = (texto: string, w: number, max: number) => Math.min(max, (w * 0.9 * 3.2) / Math.max(5, texto.replace(/[*|]/g, "").length * 0.5));

/** Fundo do tema: papel com vinheta forte, escuro ou cor lisa. */
const Fundo: React.FC = () => {
  const t = useTema();
  if (t.fundo === "papel") return <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 45%, #f2f0ec 0%, ${t.cor_fundo} 45%, #6d6a66 100%)` }} />;
  if (t.fundo === "escuro") return <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, #1d1d22 0%, #08080a 70%)" }} />;
  return <AbsoluteFill style={{ background: t.cor_fundo }} />;
};

/** Grão de filme (ruído que muda a cada 2 quadros) e vinheta, por cima de tudo. */
const Acabamento: React.FC = () => {
  const f = useCurrentFrame();
  const t = useTema();
  return (
    <>
      {t.grao > 0 ? (
        <AbsoluteFill style={{ opacity: t.grao * 0.35, mixBlendMode: "overlay", pointerEvents: "none" }}>
          <svg width="100%" height="100%"><filter id="graoLivre"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={Math.floor(f / 2)} /></filter><rect width="100%" height="100%" filter="url(#graoLivre)" /></svg>
        </AbsoluteFill>
      ) : null}
      {t.vinheta > 0 ? <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 48%, transparent 45%, rgba(0,0,0,${t.vinheta * 0.85}) 100%)`, pointerEvents: "none" }} /> : null}
    </>
  );
};

/** Uma palavra entrando com a animação do tema. */
const Palavra: React.FC<{ texto: string; destaque: boolean; atraso: number; tam: number; cor?: string; brilho?: string }> = ({ texto, destaque, atraso, tam, cor, brilho }) => {
  const f = useCurrentFrame() - atraso;
  const t = useTema();
  const p = interpolate(f, [0, 9], [0, 1], { ...sai, easing: Easing.out(Easing.cubic) });
  const anim: React.CSSProperties =
    t.animacao_texto === "sobe" ? { transform: `translateY(${(1 - p) * tam * 0.5}px)`, opacity: p }
      : t.animacao_texto === "desfoca" ? { filter: `blur(${(1 - p) * 14}px)`, opacity: p, transform: `scale(${1.08 - 0.08 * p})` }
        : t.animacao_texto === "escala" ? { transform: `scale(${0.6 + 0.4 * p + Math.sin(p * Math.PI) * 0.08})`, opacity: p }
          : { opacity: f >= 0 ? 1 : 0 };
  const c = cor ?? (destaque ? t.cor_destaque : t.cor_texto);
  return (
    <span style={{
      display: "inline-block", margin: `0 ${tam * 0.16}px`, fontFamily: FAMILIA[destaque ? t.fonte_destaque : t.fonte],
      fontStyle: destaque && t.destaque_italico ? "italic" : "normal", fontSize: destaque ? tam * 1.15 : tam, lineHeight: 1.05, color: c,
      textShadow: brilho ? `0 0 ${tam * 0.12}px ${brilho}, 0 0 ${tam * 0.35}px ${brilho}` : undefined, ...anim,
    }}>{texto}</span>
  );
};

/** Bloco de texto: palavras uma a uma, com quebra de linha onde o texto tiver "|". */
const Bloco: React.FC<{ texto: string; tam: number; ritmo?: number; cor?: string; brilho?: (d: boolean) => string | undefined }> = ({ texto, tam, ritmo = 3, cor, brilho }) => {
  const ps = palavras(texto);
  return (
    <div style={{ textAlign: "center", maxWidth: "88%" }}>
      {ps.map((p, i) => (
        <React.Fragment key={i}>
          {p.quebra ? <br /> : null}
          <Palavra texto={p.t} destaque={p.d} atraso={i * ritmo} tam={tam} cor={cor} brilho={brilho?.(p.d)} />
        </React.Fragment>
      ))}
    </div>
  );
};

// ---------- peças
/** Tipografia cinética: duas fontes, palavras de destaque (*assim*) em outra fonte e cor, aproximando devagar. */
const Tipografia: Peca = ({ dados, duracao_s }) => {
  const f = useCurrentFrame();
  const { width: w, fps } = useVideoConfig();
  const texto = str(dados.texto, "texto");
  const z = interpolate(f, [0, duracao_s * fps], [1, 1.06], sai);
  const seg = useMargemSegura();
  return (
    <AbsoluteFill>
      <Fundo />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `scale(${z})`, ...seg.estilo }}><Seguro nome="lv_tipografia"><Bloco texto={texto} tam={tamanho(texto, seg.larguraUtil, w * 0.17)} /></Seguro></AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Uma ou duas palavras soltas no meio, letras espaçadas, entrando desfocadas e assentando. */
const PalavraSolta: Peca = ({ dados, duracao_s }) => {
  const f = useCurrentFrame();
  const { width: w, fps } = useVideoConfig();
  const t = useTema();
  const texto = str(dados.texto, "texto").replace(/\*/g, "");
  const p = interpolate(f, [0, 10], [0, 1], { ...sai, easing: Easing.out(Easing.cubic) });
  const seg = useMargemSegura();
  const deriva = interpolate(f, [0, duracao_s * fps], [0, -w * 0.02], sai);
  return (
    <AbsoluteFill>
      <Fundo />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", ...seg.estilo }}>
        <div style={{ fontFamily: FAMILIA[t.fonte], fontSize: Math.min(w * 0.13, (seg.larguraUtil * 0.88) / Math.max(3, texto.length * 0.7)), letterSpacing: `${0.12 - 0.06 * p}em`, color: t.cor_texto, opacity: p, filter: `blur(${(1 - p) * 10}px)`, transform: `translateX(${deriva}px) scale(${1.15 - 0.15 * p})`, textTransform: dados.maiusculas === false ? "none" : "uppercase" }}>{texto}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Texto neon no escuro, com o destaque pulsando e uma faixa tracejada correndo no meio. */
const Neon: Peca = ({ dados }) => {
  const f = useCurrentFrame();
  const { width: w, height: h } = useVideoConfig();
  const t = useTema();
  const texto = str(dados.texto, "texto");
  const pisca = f % 23 < 2 ? 0.55 : 1;
  const traco = Math.round(w * 0.05);
  const seg = useMargemSegura();
  return (
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, #17171c 0%, #050506 75%)" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: h * 0.63 - 4, height: 8, backgroundImage: `repeating-linear-gradient(90deg, #ffd23f 0 ${traco}px, transparent ${traco}px ${traco * 1.8}px)`, backgroundPositionX: -f * 14, boxShadow: "0 0 18px #ffd23f", opacity: 0.85 }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: pisca, ...seg.estilo }}>
        <Bloco texto={texto} tam={tamanho(texto, seg.larguraUtil, w * 0.13)} cor="#ffffff" brilho={(d) => (d ? t.cor_destaque : "rgba(255,255,255,.55)")} ritmo={4} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** A pessoa falando (o vídeo da narração no mesmo tempo), com empurrão de câmera e o texto opcional por cima. */
const Pessoa: Peca = ({ dados, duracao_s, inicio_s, aroll, fala }) => {
  const f = useCurrentFrame();
  const { fps, width: w } = useVideoConfig();
  const seg = useMargemSegura();
  const t = useTema();
  if (!aroll) return <PalavraSolta dados={{ texto: str(dados.texto) || fala || "" }} duracao_s={duracao_s} inicio_s={inicio_s} />;
  const z = interpolate(f, [0, duracao_s * fps], [1, t.zoom_pessoa], sai);
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${z})` }}>
        <OffthreadVideo src={staticFile(aroll)} startFrom={Math.round(inicio_s * fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      {str(dados.texto) ? <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", ...seg.estilo, paddingTop: Math.max(seg.estilo.paddingTop, w * 0.28) }}><Bloco texto={str(dados.texto)} tam={tamanho(str(dados.texto), seg.larguraUtil, w * 0.09)} cor="#ffffff" brilho={() => "rgba(0,0,0,.6)"} /></AbsoluteFill> : null}
    </AbsoluteFill>
  );
};

/** Número grande contando, na fonte de destaque, com legenda embaixo. */
const Numero: Peca = ({ dados, duracao_s }) => {
  const f = useCurrentFrame();
  const { width: w, fps } = useVideoConfig();
  const t = useTema();
  const bruto = str(dados.numero, "0");
  const alvo = Number(bruto.replace(/\D/g, "") || 0);
  const p = interpolate(f, [0, Math.min(duracao_s * 0.7, 1.2) * fps], [0, 1], { ...sai, easing: Easing.out(Easing.cubic) });
  const seg = useMargemSegura();
  const atual = /\d/.test(bruto) ? bruto.replace(/\d[\d.,]*/,Math.round(alvo * p).toLocaleString("pt-BR")) : bruto;
  return (
    <AbsoluteFill>
      <Fundo />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", flexDirection: "column", ...seg.estilo }}>
        <div style={{ fontFamily: FAMILIA[t.fonte_destaque], fontStyle: t.destaque_italico ? "italic" : "normal", fontSize: Math.min(w * 0.26, (seg.larguraUtil * 0.92) / Math.max(2, atual.length * 0.6)), color: t.cor_destaque, lineHeight: 1 }}>{atual}</div>
        {str(dados.legenda) ? <div style={{ marginTop: w * 0.03 }}><Bloco texto={str(dados.legenda)} tam={w * 0.08} /></div> : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Animal 3D do catálogo CC0 num cenário low-poly (Animal3D.tsx), com a fonte e a cor de destaque do tema. */
const Animal3DLivre: Peca = ({ dados, duracao_s }) => {
  const t = useTema();
  return <PecaAnimal3D dados={dados} duracao_s={duracao_s} fonte={FAMILIA[t.fonte]} cor_destaque={t.cor_destaque} />;
};

export const PECAS_LIVRE: Record<string, Peca> = { lv_tipografia: Tipografia, lv_palavra: PalavraSolta, lv_neon: Neon, lv_pessoa: Pessoa, lv_numero: Numero, lv_animal3d: Animal3DLivre };
const COM_TEXTO = new Set(["lv_tipografia", "lv_palavra", "lv_neon", "lv_numero"]);

/** Legenda pequena da fala, embaixo (como na referência), nas cenas que não são de texto. */
const Legenda: React.FC<{ texto: string }> = ({ texto }) => {
  const { width: w } = useVideoConfig();
  const seg = useMargemSegura();
  const t = useTema();
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", ...seg.estilo, paddingBottom: Math.max(seg.estilo.paddingBottom, w * 0.53) }}>
      <div style={{ fontFamily: FAMILIA.Arial, fontWeight: 600, fontStyle: "italic", fontSize: w * 0.046, color: t.cor_legenda, textShadow: "0 2px 6px rgba(0,0,0,.9)", maxWidth: "100%", textAlign: "center" }}><Seguro nome="legenda">{texto}</Seguro></div>
    </AbsoluteFill>
  );
};

/** Uma palavra por vez, no tempo da fala (estilo 3D Poly). */
const LegendaPalavra: React.FC<{ palavras: { t: string; de_s: number }[]; inicio_s: number }> = ({ palavras, inicio_s }) => {
  const { width: w, fps } = useVideoConfig();
  const seg = useMargemSegura();
  const agora = inicio_s + useCurrentFrame() / fps;
  const p = [...palavras].reverse().find((x) => x.de_s <= agora + 0.02);
  if (!p) return null;
  // pop-in leve: cada palavra entra um pouco menor, passa de leve do tamanho e assenta (~0,15 s)
  const t = Math.min(1, Math.max(0, (agora - p.de_s) / 0.16));
  const escala = interpolate(t, [0, 0.6, 1], [0.78, 1.07, 1]);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", ...seg.estilo, paddingBottom: Math.max(seg.estilo.paddingBottom, w * 0.6) }}>
      {/* branca, fonte grossa, contorno azul-escuro e sombra embaixo (traço pintado por trás da letra) */}
      <div style={{ fontFamily: FAMILIA.Barlow, fontWeight: 800, fontSize: w * 0.07, color: "#fff", WebkitTextStroke: `${Math.round(w * 0.011)}px #16233F`, paintOrder: "stroke fill", textShadow: `0 ${Math.round(w * 0.006)}px 0 #16233F, 0 ${Math.round(w * 0.012)}px ${Math.round(w * 0.016)}px rgba(0,0,0,.55)`, transform: `scale(${escala})`, opacity: interpolate(t, [0, 0.35], [0, 1]) }}><Seguro nome="legenda palavra">{p.t.replace(/[.,!?;:]+$/, "")}</Seguro></div>
    </AbsoluteFill>
  );
};

/** Entrada da cena: clarão branco, zoom puxando com desfoque, fade do preto ou corte seco. */
const Entrada: React.FC<{ tipo: string; children: React.ReactNode }> = ({ tipo, children }) => {
  const f = useCurrentFrame();
  if (tipo === "corte" || f > 12) return <AbsoluteFill>{children}</AbsoluteFill>;
  if (tipo === "zoom" || tipo === "zoomblur" || tipo === "glitch") {
    const s = interpolate(f, [0, 9], [1.3, 1], { ...sai, easing: Easing.out(Easing.cubic) });
    const b = interpolate(f, [0, 9], [16, 0], sai);
    return <AbsoluteFill style={{ transform: `scale(${s})`, filter: b > 0.3 ? `blur(${b}px)` : undefined }}>{children}</AbsoluteFill>;
  }
  if (tipo === "luz") {
    // vazamento de luz quente (light leak) atravessando a tela
    const p = interpolate(f, [0, 12], [0, 1], sai);
    return (
      <AbsoluteFill>
        {children}
        <AbsoluteFill style={{ background: `linear-gradient(115deg, transparent ${-50 + 150 * p}%, rgba(255,140,30,.9) ${-25 + 150 * p}%, rgba(255,230,150,.95) ${-12 + 150 * p}%, transparent ${10 + 150 * p}%)`, mixBlendMode: "screen", opacity: 1 - p * 0.5 }} />
      </AbsoluteFill>
    );
  }
  if (tipo === "fade") return <AbsoluteFill>{children}<AbsoluteFill style={{ background: "#000", opacity: interpolate(f, [0, 10], [1, 0], sai) }} /></AbsoluteFill>;
  return <AbsoluteFill>{children}<AbsoluteFill style={{ background: "#fff", opacity: interpolate(f, [0, 8], [0.95, 0], sai) }} /></AbsoluteFill>;
};

/** Clipe com o acabamento do tema (vinheta e grão vêm por cima de tudo). */
const Clipe: React.FC<{ src: string; quadros: number }> = ({ src, quadros }) => {
  const f = useCurrentFrame();
  const t = useTema();
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${interpolate(f, [0, quadros], [1, t.zoom_pessoa], sai)})` }}>
        <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export interface CenaLivre {
  id: string; de_s: number; ate_s: number; tipo: "clipe" | "grafico"; segmento?: string; modelo?: string; dados?: Dados;
  transicao: string; sons: string[]; texto_na_tela?: string; fala?: string; palavras?: { t: string; de_s: number; ate_s: number }[];
}
export interface PropsLivre { narracao: string; trilha?: string; duracao_s: number; cenas: CenaLivre[]; largura?: number; altura?: number; tema?: Partial<Tema>; aroll?: string; qualidade3d?: string }

export const EstiloLivre: React.FC<PropsLivre> = ({ narracao, trilha, cenas, tema, aroll, qualidade3d = "lowpoly" }) => {
  useFontesLivre();
  const { fps } = useVideoConfig();
  const q = (s: number) => Math.round(s * fps);
  const t = { ...TEMA_PADRAO, ...tema };
  return (
    <Qualidade3D.Provider value={qualidade3d}>
    <TemaCtx.Provider value={t}>
      <AbsoluteFill style={{ background: "#000" }}>
        {cenas.map((c) => {
          const de = q(c.de_s), quadros = Math.max(1, q(c.ate_s) - de);
          const P = c.modelo ? PECAS_LIVRE[c.modelo] : null;
          const texto = c.tipo === "grafico" && c.modelo && COM_TEXTO.has(c.modelo);
          return (
            <Sequence key={c.id} from={de} durationInFrames={quadros} name={`${c.id} ${c.modelo ?? "clipe"}`}>
              <Entrada tipo={c.transicao}>
                {c.tipo === "clipe" && c.segmento ? <Clipe src={c.segmento} quadros={quadros} /> : null}
                {c.tipo === "grafico" ? (P ? <P dados={c.dados ?? {}} duracao_s={quadros / fps} inicio_s={c.de_s} aroll={aroll} fala={c.fala} /> : <PalavraSolta dados={{ texto: c.fala ?? "" }} duracao_s={quadros / fps} inicio_s={c.de_s} />) : null}
                {/* legenda de palavra por vez nunca vira a frase inteira: sem os tempos das palavras, mostra o lugar dela */}
                {t.legenda_palavra ? <LegendaPalavra palavras={c.palavras?.length ? c.palavras : [{ t: "sua legenda aqui", de_s: c.de_s }]} inicio_s={c.de_s} /> : t.legenda && !texto && c.fala ? <Legenda texto={c.fala} /> : null}
              </Entrada>
            </Sequence>
          );
        })}
        <Acabamento />
        {cenas.flatMap((c) => c.sons.map((som) => <Sequence key={`${c.id}-${som}`} from={q(c.de_s)} name={`som ${som}`}><Audio src={staticFile(`sons/${som}.wav`)} volume={0.3} /></Sequence>))}
        {trilha ? <Audio src={staticFile(trilha)} /> : null}
        <Audio src={staticFile(narracao)} />
      </AbsoluteFill>
    </TemaCtx.Provider>
    </Qualidade3D.Provider>
  );
};
