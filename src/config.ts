// Onde ficam os projetos (vídeos): fora da pasta do programa, para atualizar a plataforma sem risco de apagar os
// vídeos da pessoa. Ordem: variável SHARINGAN_PROJETOS > sharingan.json {"projetos": "E:/meus-videos"} na raiz do
// programa > pasta "projetos" dentro do programa (como era antes).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

export const RAIZ_APP = join(import.meta.dirname, "..");
export const ARQ_CONFIG = join(RAIZ_APP, "sharingan.json");

export interface Config {
  projetos?: string;
  /** modelo do Claude por etapa da IA (aba IA): "planejar" e "fazer"; ausente = automático */
  modelos?: Partial<Record<string, string>>;
  [chave: string]: unknown;
}

export function lerConfig(): Config {
  try {
    return existsSync(ARQ_CONFIG) ? JSON.parse(readFileSync(ARQ_CONFIG, "utf8")) : {};
  } catch {
    return {};
  }
}

/** Junta `mudar` ao sharingan.json sem mexer no resto. Se o arquivo não lê, não grava (não apaga a configuração). */
export function salvarConfig(mudar: Config): void {
  const atual = existsSync(ARQ_CONFIG) ? JSON.parse(readFileSync(ARQ_CONFIG, "utf8")) : {};
  writeFileSync(ARQ_CONFIG, JSON.stringify({ ...atual, ...mudar }, null, 2) + "\n");
}

export function pastaProjetos(): string {
  const p = process.env.SHARINGAN_PROJETOS || lerConfig().projetos;
  if (p) return isAbsolute(p) ? resolve(p) : resolve(RAIZ_APP, p);
  return join(RAIZ_APP, "projetos");
}
