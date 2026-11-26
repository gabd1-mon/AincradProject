// Perfil de estilo: junta as medidas de vários vídeos de um canal e compara um vídeo novo com ele.
//
// A lista de métricas abaixo foi fixada ANTES de rodar o teste deixa-um-fora nas referências,
// para o resultado não ser ajustado ao teste.
import type { Estilo } from "./medir/esquema.ts";

export interface Metrica {
  chave: string;
  nome: string;
  /** log: compara proporção (50% a mais = distância 1). lin: diferença dividida pela escala. */
  tipo: "log" | "lin";
  escala: number;
}

export const METRICAS: Metrica[] = [
  { chave: "ritmo.plano_mediana_s", nome: "duração típica do plano", tipo: "log", escala: Math.log(1.5) },
  { chave: "ritmo.cortes_por_min", nome: "cortes por minuto", tipo: "log", escala: Math.log(1.5) },
  { chave: "ritmo.trocas_por_min", nome: "trocas na tela por minuto", tipo: "log", escala: Math.log(1.5) },
  { chave: "ritmo.faixas.ate_1s", nome: "planos com menos de 1 s", tipo: "lin", escala: 0.1 },
  { chave: "ritmo.faixas.acima_8s", nome: "planos com mais de 8 s", tipo: "lin", escala: 0.1 },
  { chave: "imagem.vinheta_razao", nome: "vinheta", tipo: "lin", escala: 0.1 },
  { chave: "imagem.saturacao_media", nome: "saturação", tipo: "lin", escala: 0.05 },
  { chave: "imagem.brilho_medio", nome: "brilho", tipo: "lin", escala: 15 },
  { chave: "imagem.vermelho", nome: "vermelho forte na tela", tipo: "lin", escala: 0.03 },
  { chave: "imagem.bordas.fundo_escuro", nome: "fundo preto com texto", tipo: "lin", escala: 0.05 },
];

export function valor(e: Estilo, chave: string): number | null {
  let v: unknown = e;
  for (const p of chave.split(".")) v = (v as Record<string, unknown> | null)?.[p];
  return typeof v === "number" ? v : null;
}

export interface Perfil {
  versao: 1;
  nome: string;
  criado_em: string;
  videos: { nome: string; sha256: string }[];
  metricas: Record<string, { min: number; max: number; mediana: number; valores: number[] }>;
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function montarPerfil(nome: string, estilos: Estilo[]): Perfil {
  if (!estilos.length) throw new Error("perfil precisa de pelo menos 1 vídeo medido");
  const metricas: Perfil["metricas"] = {};
  for (const m of METRICAS) {
    const valores = estilos.map((e) => valor(e, m.chave)).filter((v): v is number => v !== null);
    if (valores.length) metricas[m.chave] = { min: Math.min(...valores), max: Math.max(...valores), mediana: Math.round(mediana(valores) * 1e4) / 1e4, valores };
  }
  return {
    versao: 1,
    nome,
    criado_em: new Date().toISOString(),
    videos: estilos.map((e) => ({ nome: e.arquivo.nome, sha256: e.arquivo.sha256 })),
    metricas,
  };
}

export interface Comparacao {
  distancia_media: number;
  dentro_da_faixa: number;
  itens: { chave: string; nome: string; valor: number; mediana: number; min: number; max: number; distancia: number; dentro: boolean }[];
}

/** Distância de um vídeo até o perfil: 0 = igual à mediana; 1 = uma "escala" de diferença em média. */
export function comparar(e: Estilo, p: Perfil): Comparacao {
  const itens: Comparacao["itens"] = [];
  for (const m of METRICAS) {
    const ref = p.metricas[m.chave];
    const v = valor(e, m.chave);
    if (!ref || v === null) continue;
    const d = m.tipo === "log"
      ? Math.abs(Math.log((v + 0.05) / (ref.mediana + 0.05))) / m.escala
      : Math.abs(v - ref.mediana) / m.escala;
    itens.push({ chave: m.chave, nome: m.nome, valor: v, mediana: ref.mediana, min: ref.min, max: ref.max, distancia: Math.round(d * 100) / 100, dentro: v >= ref.min && v <= ref.max });
  }
  const media = itens.reduce((s, i) => s + i.distancia, 0) / (itens.length || 1);
  return {
    distancia_media: Math.round(media * 100) / 100,
    dentro_da_faixa: itens.filter((i) => i.dentro).length / (itens.length || 1),
    itens,
  };
}
