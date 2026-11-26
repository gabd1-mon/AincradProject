// Referências do molde: o vídeo enviado e até 5 links (YouTube, Instagram, TikTok). Cada um é baixado numa pasta
// temporária, medido (ritmo de corte, cor, volume, movimento) e apagado: só a medida fica. A medida do molde
// (medida/estilo.json) é a média de todas; a ficha de estilo e a estrutura de roteiro saem logo depois.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { medirVideo } from "../medir/medir.ts";
import { conferirLink, erroDoLink } from "../roteiro/link.ts";
import { roteiroDoMolde } from "../roteiro/roteiro.ts";
import { fichaDoMolde } from "./ficha.ts";
import type { Chamador } from "../produzir/claude.ts";

export const MAX_LINKS = 5;
const VIDEO = /\.(mp4|mov|mkv|webm|m4v)$/i;

/** Links válidos, sem repetidos, no máximo 5. */
export function lerLinks(x: unknown): string[] {
  const brutos = Array.isArray(x) ? x : String(x ?? "").split(/\s+/);
  const ls = [...new Set(brutos.map((l) => String(l).trim()).filter(Boolean).map(conferirLink))];
  if (ls.length > MAX_LINKS) throw new Error(`no máximo ${MAX_LINKS} links de referência`);
  return ls;
}

/** Média das medidas: cada número que existe em todas vira a média; o resto (listas, textos) vem da 1ª. */
export function juntarMedidas<T>(medidas: T[]): T {
  const media = (vs: unknown[]): unknown => {
    if (vs.every((v) => typeof v === "number")) return +((vs as number[]).reduce((a, b) => a + b, 0) / vs.length).toFixed(3);
    if (vs.every((v) => v && typeof v === "object" && !Array.isArray(v))) {
      const base = vs[0] as Record<string, unknown>;
      return Object.fromEntries(Object.keys(base).map((k) => [k, media(vs.map((v) => (v as Record<string, unknown>)[k]))]));
    }
    return vs[0];
  };
  return media(medidas) as T;
}

const ytDlp = () => {
  const local = join(process.env.USERPROFILE ?? "", ".local", "bin", "yt-dlp.exe");
  return existsSync(local) ? local : "yt-dlp";
};

/** Baixa o vídeo do link (até 720p, para medir) na pasta dada; devolve o arquivo. */
export function baixarLink(link: string, pasta: string): Promise<string> {
  mkdirSync(pasta, { recursive: true });
  return new Promise((ok, falha) => {
    const c = spawn(ytDlp(), ["-f", "bv*[height<=720]+ba/b[height<=720]/b", "--merge-output-format", "mp4", "--no-playlist", "-o", join(pasta, "ref.%(ext)s"), link], { windowsHide: true });
    let saida = "";
    c.stdout.on("data", (d) => (saida += d));
    c.stderr.on("data", (d) => (saida += d));
    c.on("error", (e) => falha(new Error(`yt-dlp não encontrado: ${e.message}`)));
    c.on("close", (codigo) => {
      const f = existsSync(pasta) ? readdirSync(pasta).find((x) => VIDEO.test(x)) : undefined;
      codigo === 0 && f ? ok(join(pasta, f)) : falha(new Error(`${link}: ${erroDoLink(saida)}`));
    });
  });
}

/** Mede o vídeo enviado e os links do molde, junta as medidas e refaz a ficha e o roteiro. */
export async function referenciasDoMolde(pasta: string, chamar: Chamador, aviso: (m: string) => void = () => {}, baixar = baixarLink) {
  const molde = JSON.parse(readFileSync(join(pasta, "molde.json"), "utf8"));
  const enviado = readdirSync(pasta).filter((f) => VIDEO.test(f) && f !== "previa.mp4").map((f) => join(pasta, f))[0];
  const links: string[] = molde.links ?? [];
  const tmp = join(pasta, ".links");
  const medidas = join(pasta, "medidas");
  rmSync(tmp, { recursive: true, force: true });
  rmSync(medidas, { recursive: true, force: true });
  try {
    const fontes: { nome: string; video: string }[] = enviado ? [{ nome: "vídeo enviado", video: enviado }] : [];
    for (const [i, l] of links.entries()) {
      aviso(`baixando o link ${i + 1} de ${links.length}`);
      try { fontes.push({ nome: l, video: await baixar(l, join(tmp, String(i + 1))) }); } catch (e) { aviso(`pulei: ${(e as Error).message}`); }
    }
    if (!fontes.length) throw new Error("nenhuma referência para medir (envie um vídeo ou cole links que abram sem login)");
    const estilos: Awaited<ReturnType<typeof medirVideo>>[] = [];
    for (const [i, f] of fontes.entries()) {
      aviso(`medindo a referência ${i + 1} de ${fontes.length}`);
      estilos.push(await medirVideo(f.video, { saida: join(medidas, String(i + 1)), aviso }));
    }
    // a medida do molde: as folhas da 1ª, os números na média de todas
    rmSync(join(pasta, "medida"), { recursive: true, force: true });
    cpSync(join(medidas, "1"), join(pasta, "medida"), { recursive: true });
    writeFileSync(join(pasta, "medida", "estilo.json"), JSON.stringify(juntarMedidas(estilos), null, 2));
    // a ficha olha as folhas de todas as referências
    mkdirSync(join(pasta, "medida", "folhas"), { recursive: true });
    for (let i = 2; i <= fontes.length; i++) {
      const fs = join(medidas, String(i), "folhas");
      if (existsSync(fs)) for (const f of readdirSync(fs)) cpSync(join(fs, f), join(pasta, "medida", "folhas", `ref${i}-${f}`));
    }
    writeFileSync(join(pasta, "medida", "referencias.json"), JSON.stringify(fontes.map((f, i) => ({ fonte: f.nome, plano_s: estilos[i].ritmo.plano_mediana_s, cortes_min: estilos[i].ritmo.cortes_por_min })), null, 2));
    aviso("escrevendo a ficha de estilo");
    await fichaDoMolde(pasta, chamar);
    aviso("tirando a estrutura do roteiro");
    // a referência com fala dá a estrutura; sem fala, tenta a próxima
    for (const f of fontes) if (await roteiroDoMolde(pasta, chamar, { video: f.video }).catch(() => null)) break;
  } finally {
    // o vídeo dos links não fica no PC: só a medida
    rmSync(tmp, { recursive: true, force: true });
    rmSync(medidas, { recursive: true, force: true });
  }
}
