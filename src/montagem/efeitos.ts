// Efeitos sonoros por AÇÃO (como a tabela de som de um tratamento): o que acontece na tela soa na hora certa.
// Briga → chifrada, raio X → zumbido, parte acesa → ding, rótulo → pop, clímax → impacto, e as batidas do
// tratamento. Tudo numa faixa só, nivelada abaixo da voz e somada à trilha. Nada de passos (a pessoa não gostou).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../ferramentas.ts";
import { medirLufs } from "./montar.ts";
import type { Tratamento } from "../produzir/tratamento.ts";

const SONS = join(import.meta.dirname, "..", "..", "graficos", "public", "sons");

export interface Evento { t: number; som: string; db?: number }
type Cena = { de_s: number; ate_s: number; tipo?: string; modelo?: string; dados?: Record<string, unknown> };
const sim = (v: unknown) => v === true || v === "true";

/** Arquivo do som: o do 3D, o da raiz ou nenhum. */
export const arquivoDoSom = (som: string) => [join(SONS, "3d", `${som}.wav`), join(SONS, `${som}.wav`)].find(existsSync);

/** Eventos de som das cenas (ação na tela) e do tratamento (batidas e clímax); dois sons a menos de 0,35 s viram um. */
export function eventosDe(cenas: Cena[], trat?: Tratamento | null): Evento[] {
  const ev: Evento[] = [];
  for (const c of cenas) {
    const d = c.dados ?? {}, dur = c.ate_s - c.de_s;
    if (c.modelo !== "lv_animal3d") continue;
    if (sim(d.briga)) ev.push({ t: c.de_s + 0.55, som: "choque" }, ...(dur > 2.2 ? [{ t: c.de_s + 1.7, som: "choque", db: -3 }] : []));
    if (sim(d.raiox)) ev.push({ t: c.de_s + Math.max(0, dur * 0.15 - 0.1), som: "raio_x" });
    // parte acesa sem raio X (no raio X, o zumbido já marca a entrada)
    if (d.destaque && !sim(d.raiox)) ev.push({ t: c.de_s + 0.25, som: "ding", db: -4 });
    if (d.rotulo) ev.push({ t: c.de_s + dur * 0.3, som: "revela", db: -2 });
  }
  for (const b of trat?.batidas ?? []) if (b.som !== "nenhum") ev.push({ t: b.t, som: b.som });
  if (trat?.climax_s) ev.push({ t: trat.climax_s, som: "impacto", db: 2 });
  const ok = ev.filter((e) => arquivoDoSom(e.som)).sort((a, b) => a.t - b.t);
  return ok.filter((e, i) => !ok.slice(0, i).some((x) => Math.abs(x.t - e.t) < 0.35));
}

/** Mistura os eventos numa faixa e põe ela `abaixo` LUFS sob a voz (efeito é curto: fica mais perto que a trilha). */
export async function montarEfeitos(eventos: Evento[], voz: string, duracao: number, saida: string, abaixo = 14): Promise<boolean> {
  const dentro = eventos.filter((e) => e.t < duracao - 0.1);
  if (!dentro.length) return false;
  const entradas = dentro.flatMap((e) => ["-i", arquivoDoSom(e.som)!]);
  const filtros = dentro.map((e, i) => `[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${(e.db ?? 0).toFixed(1)}dB,adelay=${Math.round(e.t * 1000)}:all=1[e${i}]`);
  filtros.push(`${dentro.map((_, i) => `[e${i}]`).join("")}amix=inputs=${dentro.length}:normalize=0:duration=longest,apad,atrim=0:${duracao.toFixed(3)}[a]`);
  const bruta = `${saida}.bruta.wav`;
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", ...entradas, "-filter_complex", filtros.join(";"), "-map", "[a]", "-c:a", "pcm_s16le", bruta]);
  const ganho = (await medirLufs(voz)) - abaixo - (await medirLufs(bruta));
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", bruta, "-af", `volume=${ganho.toFixed(2)}dB,alimiter=limit=0.9:level=0`, "-c:a", "pcm_s16le", saida]);
  const { rmSync } = await import("node:fs");
  rmSync(bruta, { force: true });
  return true;
}
