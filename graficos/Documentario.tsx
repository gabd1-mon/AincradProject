// O vídeo montado: narração, uma cena atrás da outra (clipe enquadrado ou peça gráfica), transições e efeitos
// sonoros. Quem monta as props é src/montagem/montar.ts, a partir do cenas.json aprovado no briefing.
import React from "react";
import { AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Acabamento, useFontes, type Fundo } from "./comum.tsx";
import { COMPONENTES } from "./pecas.tsx";
import { COR, SEGURA, ZOOM_CAMERA_MAX } from "./tema.ts";

export type Transicao = "corte" | "flash" | "fade" | "zoom" | "glitch" | "luz" | "zoomblur";
export type CorClima = "frio" | "quente" | "pb" | "duotone";
export interface Destaque {
  x?: number; y?: number; r?: number; legenda?: string;
  /** caminho do rosto no trecho (src/montagem/rastro.ts): t em s, x/y/r em fração do quadro; manda sobre x/y/r */
  rastro?: { t: number; x: number; y: number; r: number }[];
}

/** Correção de cor por clima (em cima do tratamento normal do canal). */
const FILTRO_COR: Record<CorClima, string> = {
  frio: "saturate(0.75) hue-rotate(-12deg) brightness(0.92) contrast(1.12)",
  quente: "sepia(0.35) saturate(1.2) brightness(1.02)",
  pb: "grayscale(1) contrast(1.25) brightness(0.95)",
  duotone: "grayscale(1) contrast(1.3)",
};

export interface CenaMontada {
  id: string;
  de_s: number;
  ate_s: number;
  tipo: "clipe" | "grafico";
  /** clipe já enquadrado (Etapa 2), em graficos/public */
  segmento?: string;
  modelo?: string;
  dados?: Record<string, unknown>;
  fundo?: Fundo;
  transicao: Transicao;
  sons: string[];
  /** palavra-chave por cima do clipe (motion), "PALAVRA|complemento" */
  texto_na_tela?: string;
  destaque?: Destaque;
  cor?: CorClima;
  /** o que a narração diz na cena (legenda do kit livre) */
  fala?: string;
}

export interface PropsDocumentario {
  narracao: string;
  /** trilha de fundo já no nível certo e abaixada sob a fala (src/montagem/montar.ts); toca em volume 1 */
  trilha?: string;
  duracao_s: number;
  cenas: CenaMontada[];
  /** tamanho do vídeo (composições de molde usam; o documentário é sempre 1920x1080) */
  largura?: number;
  altura?: number;
  /** kit dos moldes de referência: ficha de estilo e vídeo da pessoa */
  tema?: Record<string, unknown>;
  aroll?: string;
}

/** Volume de cada efeito (a mixagem final ainda leva tudo para -14 LUFS). Metade (-6 dB) do que foi na intro da
 *  Copa: a pessoa pediu efeitos mais baixos, e agora tem trilha por baixo. */
export const VOLUME_SOM: Record<string, number> = { whoosh: 0.45, impacto: 0.2, grave: 0.14, teclado: 0.15, flash: 0.18, subida: 0.3, coracao: 0.35 };
/** Quantos quadros antes do corte o som começa (som adiantado parece sincronizado; atrasado parece erro). */
/** a subida (riser) começa 2 s antes, para estourar exatamente no corte */
const ADIANTA: Record<string, number> = { whoosh: 4, impacto: 0, grave: 0, teclado: -2, flash: 1, subida: 60, coracao: 0 };

/** Clipe enquadrado com o tratamento do canal: contraste, cor, empurrão de câmera, grão e vinheta. */
const CenaDeClipe: React.FC<{ src: string; quadros: number; cor?: CorClima }> = ({ src, quadros, cor }) => {
  const frame = useCurrentFrame();
  const s = interpolate(frame, [0, quadros], [1, ZOOM_CAMERA_MAX], { extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${s})`, filter: `contrast(1.08) saturate(1.12) brightness(0.97)${cor ? " " + FILTRO_COR[cor] : ""}` }}>
        <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      {cor === "duotone" ? <AbsoluteFill style={{ backgroundColor: COR.heroi, mixBlendMode: "multiply", opacity: 0.75 }} /> : null}
      <Acabamento vinheta={0.5} />
    </AbsoluteFill>
  );
};

/**
 * Círculo de destaque ("olha isso aqui"): escurece em volta, um anel amarelo se desenha em volta do jogador e
 * pulsa; legenda curta opcional ao lado. A posição vem em fração do quadro (padrão: o centro, onde o
 * enquadramento põe o assunto).
 */
const CirculoDestaque: React.FC<{ d: Destaque; quadros: number }> = ({ d, quadros }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const ras = d.rastro?.length ? d.rastro : null;
  const em = (k: "x" | "y" | "r", padrao: number) =>
    ras ? (ras.length === 1 ? ras[0][k] : interpolate(frame / fps, ras.map((p) => p.t), ras.map((p) => p[k]), { extrapolateLeft: "clamp", extrapolateRight: "clamp" })) : (d[k] ?? padrao);
  // acompanha o empurrão de câmera da CenaDeClipe (escala a partir do centro), senão o anel escorrega da cara
  const s = interpolate(frame, [0, quadros], [1, ZOOM_CAMERA_MAX], { extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  const x = width / 2 + (em("x", 0.5) * width - width / 2) * s;
  const y = height / 2 + (em("y", 0.45) * height - height / 2) * s;
  const r = Math.max(0.05, Math.min(0.3, em("r", 0.13))) * height * s;
  const desenha = interpolate(frame, [3, 15], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const escuro = interpolate(frame, [0, 10], [0, 0.55], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pulso = 1 + 0.04 * Math.sin(frame / 4);
  const vol = 2 * Math.PI * r;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${x}px ${y}px, transparent ${r * 1.05}px, rgba(0,0,0,${escuro}) ${r * 1.35}px)` }} />
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        <circle cx={x} cy={y} r={r * pulso} fill="none" stroke={COR.marcaTexto} strokeWidth={9} strokeDasharray={vol} strokeDashoffset={vol * (1 - desenha)} strokeLinecap="round" transform={`rotate(-90 ${x} ${y})`} style={{ filter: "drop-shadow(0 0 12px rgba(255,225,77,0.6))" }} />
      </svg>
      {d.legenda ? (
        <div style={{ position: "absolute", left: Math.min(width - 520, x + r * 1.15), top: y - r * 0.9, opacity: desenha, fontFamily: "Anton", fontSize: 64, color: COR.marcaTexto, textTransform: "uppercase", textShadow: "0 4px 18px rgba(0,0,0,0.9)" }}>
          {d.legenda}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/**
 * Texto por cima do clipe (motion): palavra-chave da fala em caixa vermelha, embaixo à esquerda (zona segura).
 * Entra com mola deslizando da esquerda, uma barra amarela cresce embaixo, sai rápido no fim da cena.
 * "PALAVRA|complemento" faz a segunda parte menor, em branco, logo abaixo.
 */
const TextoNaTela: React.FC<{ texto: string; quadros: number }> = ({ texto, quadros }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [principal, extra] = texto.split("|");
  const e = spring({ frame: frame - 2, fps, config: { damping: 14, stiffness: 170 } });
  const sai = interpolate(frame, [quadros - 6, quadros - 1], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const barra = interpolate(frame, [6, 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "flex-start", padding: `0 ${SEGURA.x + 20}px ${SEGURA.y + 50}px` }}>
      <div style={{ opacity: sai, transform: `translateX(${(1 - e) * -120}px)` }}>
        <div style={{ display: "inline-block", backgroundColor: COR.heroi, color: COR.branco, fontFamily: "Anton", fontSize: 84, lineHeight: 1.05, padding: "6px 26px 10px", textTransform: "uppercase", boxShadow: "0 10px 30px rgba(0,0,0,0.45)", transform: `scale(${0.9 + 0.1 * e})`, transformOrigin: "left bottom" }}>
          {principal}
        </div>
        <div style={{ height: 8, width: `${barra * 100}%`, backgroundColor: COR.marcaTexto, marginTop: 6 }} />
        {extra ? (
          <div style={{ color: COR.branco, fontFamily: "BarlowExtraBold", fontSize: 44, marginTop: 10, textTransform: "uppercase", textShadow: "0 3px 12px rgba(0,0,0,0.8)", opacity: barra }}>{extra}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

/** Entrada da cena: flash branco, soco de zoom, fade do preto ou glitch. */
const Entrada: React.FC<{ tipo: Transicao; children: React.ReactNode }> = ({ tipo, children }) => {
  const frame = useCurrentFrame();
  const sai = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  if (tipo === "zoom") {
    const s = interpolate(frame, [0, 9], [1.18, 1], { ...sai, easing: Easing.out(Easing.cubic) });
    return <AbsoluteFill style={{ transform: `scale(${s})` }}>{children}</AbsoluteFill>;
  }
  if (tipo === "zoomblur") {
    // soco de zoom com borrão de movimento: entra borrado e grande, assenta nítido
    const s = interpolate(frame, [0, 8], [1.35, 1], { ...sai, easing: Easing.out(Easing.cubic) });
    const b = interpolate(frame, [0, 8], [18, 0], sai);
    return <AbsoluteFill style={{ transform: `scale(${s})`, filter: b > 0.2 ? `blur(${b}px)` : undefined }}>{children}</AbsoluteFill>;
  }
  if (tipo === "luz") {
    // vazamento de luz: clarão quente que atravessa da esquerda para a direita
    const t = interpolate(frame, [0, 14], [0, 1], sai);
    return (
      <AbsoluteFill>
        {children}
        <AbsoluteFill style={{ background: `linear-gradient(100deg, transparent ${-40 + 120 * t}%, rgba(255,170,60,0.85) ${-15 + 120 * t}%, rgba(255,240,200,0.95) ${-5 + 120 * t}%, transparent ${20 + 120 * t}%)`, mixBlendMode: "screen", opacity: 1 - t * 0.6 }} />
      </AbsoluteFill>
    );
  }
  if (tipo === "glitch") {
    const forte = frame < 5 ? 1 : 0;
    const dx = forte * (frame % 2 ? 14 : -10);
    return (
      <AbsoluteFill style={{ transform: `translateX(${dx}px)`, filter: forte ? `hue-rotate(${frame * 40}deg) saturate(2)` : undefined }}>{children}</AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      {children}
      {tipo === "flash" ? <AbsoluteFill style={{ backgroundColor: "#fff", opacity: interpolate(frame, [0, 7], [0.95, 0], sai) }} /> : null}
      {tipo === "fade" ? <AbsoluteFill style={{ backgroundColor: "#000", opacity: interpolate(frame, [0, 9], [1, 0], sai) }} /> : null}
    </AbsoluteFill>
  );
};

export const Documentario: React.FC<PropsDocumentario> = ({ narracao, trilha, cenas }) => {
  useFontes();
  const { fps } = useVideoConfig();
  const q = (s: number) => Math.round(s * fps);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {cenas.map((c) => {
        const de = q(c.de_s), quadros = Math.max(1, q(c.ate_s) - de);
        const Peca = c.modelo ? (COMPONENTES as Record<string, React.FC<{ dados: unknown; fundo?: Fundo; duracao_s: number }>>)[c.modelo] : null;
        return (
          <Sequence key={c.id} from={de} durationInFrames={quadros} name={`${c.id} ${c.modelo ?? "clipe"}`}>
            <Entrada tipo={c.transicao}>
              {c.tipo === "clipe" && c.segmento ? <CenaDeClipe src={c.segmento} quadros={quadros} cor={c.cor} /> : null}
              {c.tipo === "clipe" && c.destaque ? <CirculoDestaque d={c.destaque} quadros={quadros} /> : null}
              {c.tipo === "grafico" && Peca ? <Peca dados={c.dados ?? {}} fundo={c.fundo} duracao_s={quadros / fps} /> : null}
              {c.tipo === "clipe" && c.texto_na_tela ? <TextoNaTela texto={c.texto_na_tela} quadros={quadros} /> : null}
            </Entrada>
          </Sequence>
        );
      })}
      {cenas.flatMap((c) =>
        c.sons.map((som) => {
          const inicio = Math.max(0, q(c.de_s) - (ADIANTA[som] ?? 0));
          // o teclado toca enquanto o texto é digitado (até 60% da cena); os outros tocam inteiros
          const dur = som === "teclado" ? Math.max(1, Math.round(0.6 * (q(c.ate_s) - q(c.de_s)))) : undefined;
          return (
            <Sequence key={`${c.id}-${som}`} from={inicio} durationInFrames={dur} name={`som ${som}`}>
              <Audio src={staticFile(`sons/${som}.wav`)} volume={VOLUME_SOM[som] ?? 0.5} />
            </Sequence>
          );
        }),
      )}
      {trilha ? <Audio src={staticFile(trilha)} /> : null}
      <Audio src={staticFile(narracao)} />
    </AbsoluteFill>
  );
};
