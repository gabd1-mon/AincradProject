// Valores de verdade da identidade visual (o porquê de cada um está no DESIGN.md). Nenhum componente escreve
// cor, fonte ou tempo solto: tudo vem daqui.

export const TELA = { largura: 1920, altura: 1080, fps: 30 } as const;

/** Zona segura: 5% de cada lado. */
export const SEGURA = { x: 96, y: 54, w: 1920 - 2 * 96, h: 1080 - 2 * 54 } as const;

/** Maior aproximação da câmera nas peças (o empurrão lento). */
export const ZOOM_CAMERA_MAX = 1.04;

/**
 * Onde o layout pode pôr texto: a zona segura encolhida pelo zoom máximo da câmera, em volta do centro.
 * Assim, mesmo no fim do empurrão, nada sai da zona segura.
 */
export const SEGURA_LAYOUT = {
  x: 960 - (960 - 96) / ZOOM_CAMERA_MAX,
  y: 540 - (540 - 54) / ZOOM_CAMERA_MAX,
  w: (1920 - 2 * 96) / ZOOM_CAMERA_MAX,
  h: (1080 - 2 * 54) / ZOOM_CAMERA_MAX,
} as const;

export const COR = {
  fundo: "#000000",
  heroi: "#EB1D20",
  vermelhoCentro: "#852023",
  vermelhoBorda: "#571617",
  branco: "#F5F5F2",
  cinza: "#8A8A8F",
  marcaTexto: "#FFE14D",
  cartao: "#121216",
  cartaoLinha: "#26262C",
  papel: "#F7F5EF",
  tinta: "#141414",
} as const;

export type NomeFonte = "BebasNeue" | "Anton" | "BarlowSemiBold" | "BarlowBold" | "BarlowExtraBold";

export const FONTE_ARQUIVO: Record<NomeFonte, string> = {
  BebasNeue: "fontes/BebasNeue-Regular.ttf",
  Anton: "fontes/Anton-Regular.ttf",
  BarlowSemiBold: "fontes/Barlow-SemiBold.ttf",
  BarlowBold: "fontes/Barlow-Bold.ttf",
  BarlowExtraBold: "fontes/Barlow-ExtraBold.ttf",
};

/** Menor texto permitido na tela, em px (a 1080 de altura). */
export const TEXTO_MINIMO = 40;
/** Folga mínima entre duas caixas de texto. */
export const FOLGA = 16;

export const MOVIMENTO = {
  /** mola padrão das entradas */
  mola: { damping: 200, stiffness: 120, mass: 0.6 },
  /** mola com um pouco de sobra (impacto) */
  molaImpacto: { damping: 14, stiffness: 160, mass: 0.7 },
  /** diferença entre itens que entram em sequência, em quadros */
  escalonar: 4,
  /** saída, em quadros (mais rápida que a entrada) */
  saida: 8,
  /** grão de filme: opacidade */
  grao: 0.07,
} as const;
