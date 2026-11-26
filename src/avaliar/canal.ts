// O estilo do nosso canal: cada vídeo que a pessoa aprova entra no perfil do canal (perfis/canal-<modo>.json),
// que vira a régua dos próximos. O perfil guarda os valores de cada vídeo, então dá para tirar um vídeo da conta
// (deixa-um-fora) na hora de avaliar ele mesmo. O histórico guarda a nota de cada avaliação, para ver a evolução.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Estilo } from "../medir/esquema.ts";
import { METRICAS, valor, type Perfil } from "../perfil.ts";
import type { Avaliacao } from "./avaliar.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
export const HISTORICO = join(RAIZ, "resultados", "historico-avaliacoes.jsonl");

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function recalcular(p: Perfil): Perfil {
  for (const m of Object.values(p.metricas)) {
    m.min = Math.min(...m.valores);
    m.max = Math.max(...m.valores);
    m.mediana = Math.round(mediana(m.valores) * 1e4) / 1e4;
  }
  return p;
}

/** Põe (ou troca) um vídeo no perfil. */
export function adicionarAoPerfil(perfil: Perfil | null, nomePerfil: string, nomeVideo: string, e: Estilo): Perfil {
  const p: Perfil = perfil ? structuredClone(perfil) : { versao: 1, nome: nomePerfil, criado_em: new Date().toISOString(), videos: [], metricas: {} };
  const i = p.videos.findIndex((v) => v.sha256 === e.arquivo.sha256);
  if (i >= 0) {
    p.videos.splice(i, 1);
    for (const m of Object.values(p.metricas)) m.valores.splice(i, 1);
  }
  p.videos.push({ nome: nomeVideo, sha256: e.arquivo.sha256 });
  for (const m of METRICAS) {
    const v = valor(e, m.chave);
    if (v === null) continue;
    p.metricas[m.chave] ??= { min: v, max: v, mediana: v, valores: [] };
    p.metricas[m.chave].valores.push(v);
  }
  return recalcular(p);
}

/** O perfil sem um vídeo (para avaliar esse vídeo sem ele se comparar consigo mesmo). null se ficar vazio. */
export function semOVideo(p: Perfil, sha256: string): Perfil | null {
  const i = p.videos.findIndex((v) => v.sha256 === sha256);
  if (i < 0) return p;
  if (p.videos.length === 1) return null;
  const c = structuredClone(p);
  c.videos.splice(i, 1);
  for (const m of Object.values(c.metricas)) m.valores.splice(i, 1);
  c.nome = `${p.nome} (sem este vídeo)`;
  return recalcular(c);
}

export function lerPerfil(arquivo: string | null): Perfil | null {
  if (!arquivo) return null;
  const a = join(RAIZ, arquivo);
  return existsSync(a) ? (JSON.parse(readFileSync(a, "utf8")) as Perfil) : null;
}

export function gravarPerfil(arquivo: string, p: Perfil) {
  const a = join(RAIZ, arquivo);
  mkdirSync(dirname(a), { recursive: true });
  writeFileSync(a, JSON.stringify(p, null, 2));
}

/** Uma linha por avaliação, para ver a nota subindo (ou não) de um vídeo para o outro. */
export function registrarNoHistorico(projeto: string, a: Avaliacao, sha256: string | null, arquivo = HISTORICO) {
  mkdirSync(dirname(arquivo), { recursive: true });
  const linha = {
    data: a.data,
    projeto,
    modo: a.modo,
    sha256,
    nota_geral: a.nota_geral,
    passou: a.portao.passou,
    partes: Object.fromEntries(a.partes.map((p) => [p.chave, p.nota])),
  };
  appendFileSync(arquivo, JSON.stringify(linha) + "\n");
}

export function lerHistorico(arquivo = HISTORICO): { data: string; projeto: string; nota_geral: number; passou: boolean; partes: Record<string, number> }[] {
  if (!existsSync(arquivo)) return [];
  return readFileSync(arquivo, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
