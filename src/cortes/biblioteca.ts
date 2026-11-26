// Biblioteca de músicas do YouTube sem direito autoral: as faixas dos canais que publicam música livre para criadores
// ("Audio Library — Music for content creators", que republica a biblioteca de áudio do YouTube, e NoCopyrightSounds).
// Cada vídeo ganha um clima (épico, animado, engraçado, suspense, emocional, tranquilo, gamer) e a montagem pega uma
// música desse clima. As músicas são baixadas uma vez e ficam guardadas em musicas-youtube/<clima>/ (com os créditos).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { ferramenta } from "../ferramentas.ts";
import { RAIZ_APP } from "../config.ts";

export const PASTA_BIBLIOTECA = join(RAIZ_APP, "musicas-youtube");
const AUDIO = /\.(mp3|m4a|wav|ogg|opus)$/i;

/** Os canais de música livre (só eles: música de outro canal pode dar direito autoral). */
export const CANAIS_LIVRES: Record<string, string> = {
  "UCht8qITGkBvXKsR1Byln-wA": "Audio Library — Music for content creators",
  "UC_aEa8K-EOJ3D6gOs7HcyNg": "NoCopyrightSounds",
};

export const CLIMAS: Record<string, { nome: string; busca: string; canal: string }> = {
  epico: { nome: "épico", busca: "epic cinematic", canal: "UCht8qITGkBvXKsR1Byln-wA" },
  animado: { nome: "animado", busca: "upbeat energetic", canal: "UCht8qITGkBvXKsR1Byln-wA" },
  engracado: { nome: "engraçado", busca: "funny comedy", canal: "UCht8qITGkBvXKsR1Byln-wA" },
  suspense: { nome: "suspense", busca: "suspense dark", canal: "UCht8qITGkBvXKsR1Byln-wA" },
  emocional: { nome: "emocional", busca: "emotional sad", canal: "UCht8qITGkBvXKsR1Byln-wA" },
  tranquilo: { nome: "tranquilo", busca: "chill background", canal: "UCht8qITGkBvXKsR1Byln-wA" },
  gamer: { nome: "gamer", busca: "gaming electronic", canal: "UC_aEa8K-EOJ3D6gOs7HcyNg" },
};
export const ehClima = (c: unknown): c is string => typeof c === "string" && c in CLIMAS;

/** O clima pelo tipo do momento, quando o diretor não escolheu. */
const CLIMA_DO_TIPO: Record<string, string> = { euforia: "epico", vitoria: "epico", tiroteio: "gamer", raiva: "suspense", susto: "suspense", morte: "suspense", tristeza: "emocional", polemica: "suspense", chat: "animado", engracado: "engracado", melhores: "animado", missao: "gamer" };
export const climaDo = (trilha: string | undefined, categoria: string) => (ehClima(trilha) ? trilha : CLIMA_DO_TIPO[categoria] ?? "animado");

type Credito = { titulo: string; canal: string; link: string };
const arqCreditos = (clima: string) => join(PASTA_BIBLIOTECA, clima, "creditos.json");
export const creditos = (clima: string): Record<string, Credito> => { try { return JSON.parse(readFileSync(arqCreditos(clima), "utf8")); } catch { return {}; } };

export function listarBiblioteca(clima?: string): { id: string; nome: string; clima: string; credito?: Credito }[] {
  const climas = clima ? [clima] : Object.keys(CLIMAS);
  return climas.flatMap((c) => {
    const pasta = join(PASTA_BIBLIOTECA, c);
    if (!existsSync(pasta)) return [];
    const cr = creditos(c);
    return readdirSync(pasta).filter((f) => AUDIO.test(f)).sort().map((f) => {
      const nome = f.replace(/\s*\[[\w-]{11}\]\.[^.]+$/, "").replace(/\.[^.]+$/, "");
      const id = /\[([\w-]{11})\]\.[^.]+$/.exec(f)?.[1];
      // crédito pelo nome do arquivo (tem o id do vídeo) e o canal do clima
      const credito = cr[f] ?? (id ? { titulo: nome, canal: CANAIS_LIVRES[CLIMAS[c].canal], link: `https://youtu.be/${id}` } : undefined);
      return { id: `yt:${c}/${f}`, nome, clima: c, credito };
    });
  });
}
/** "yt:epico/arquivo.mp3" → caminho (só dentro da biblioteca). */
export function caminhoDaBiblioteca(id: string): string | null {
  const m = /^yt:([a-z]+)\/([^\\/]+)$/.exec(id);
  if (!m || !ehClima(m[1])) return null;
  const f = join(PASTA_BIBLIOTECA, m[1], m[2]);
  return existsSync(f) && AUDIO.test(f) ? f : null;
}

const ytDlp = () => {
  const local = join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");
  return existsSync(local) ? local : "yt-dlp";
};

/**
 * Garante pelo menos `minimo` músicas do clima na biblioteca (baixa as que faltam dos canais livres, de 1 a 6 min).
 * Devolve quantas tem. Sem internet ou sem yt-dlp, fica com o que já tem.
 */
export async function garantirBiblioteca(clima: string, minimo = 4, aviso: (m: string) => void = () => {}): Promise<number> {
  if (!ehClima(clima)) return 0;
  const pasta = join(PASTA_BIBLIOTECA, clima);
  mkdirSync(pasta, { recursive: true });
  const tem = () => readdirSync(pasta).filter((f) => AUDIO.test(f)).length;
  if (tem() >= minimo) return tem();
  const c = CLIMAS[clima];
  aviso(`baixando músicas "${c.nome}" da biblioteca sem direito autoral do YouTube (${CANAIS_LIVRES[c.canal]})`);
  const ff = ferramenta("ffmpeg");
  const saidaInfo: string[] = [];
  await new Promise<void>((fim) => {
    const k = spawn(ytDlp(), [
      `ytsearch30:${CANAIS_LIVRES[c.canal]} ${c.busca} no copyright music`,
      "--match-filter", `channel_id = '${c.canal}' & duration > 60 & duration < 400 & !is_live`,
      "--max-downloads", String(minimo - tem()),
      "-x", "--audio-format", "mp3", "--audio-quality", "5", "--no-overwrites", "--no-playlist",
      ...(isAbsolute(ff) ? ["--ffmpeg-location", ff] : []),
      "--print", "after_move:%(filepath)s\t%(title)s\t%(channel)s\t%(webpage_url)s",
      "-o", join(pasta, "%(title).70s [%(id)s].%(ext)s"),
    ], { windowsHide: true });
    k.stdout.on("data", (d) => saidaInfo.push(d.toString("utf8")));
    k.on("error", () => fim());
    k.on("close", () => fim());
  });
  // créditos (o canal pede para citar a música na descrição)
  const cr = creditos(clima);
  for (const linha of saidaInfo.join("").split(/\r?\n/).filter(Boolean)) {
    const [arq, titulo, canal, link] = linha.split("\t");
    if (arq && titulo) cr[arq.split(/[\\/]/).pop()!] = { titulo, canal: canal ?? "", link: link ?? "" };
  }
  writeFileSync(arqCreditos(clima), JSON.stringify(cr, null, 1));
  return tem();
}
