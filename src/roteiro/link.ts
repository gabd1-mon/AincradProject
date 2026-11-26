// Referência por link (YouTube, Instagram, TikTok): tira a estrutura do roteiro do vídeo do link para o roteirista
// se inspirar nela. Primeiro a legenda pelo yt-dlp (sem baixar o vídeo, sem token); sem legenda, só o áudio e o
// Whisper local. A mídia baixada vai para uma pasta temporária e é apagada no fim: só a estrutura fica, num cache
// por link (.cache/roteiro-links), para o mesmo link não ser refeito.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dividirEmFrases } from "../fala/frases.ts";
import { palavrasDe, transcrever, type Palavra, type Transcricao } from "../fala/transcrever.ts";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";
import { EsquemaRoteiro, montarRoteiro, pedidoEstrutura, type Roteiro } from "./roteiro.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const CACHE = join(RAIZ, ".cache", "roteiro-links");

/** O yt-dlp pelo PATH ou na pasta onde o instalador põe. */
const ytDlp = () => {
  const local = join(process.env.USERPROFILE ?? "", ".local", "bin", "yt-dlp.exe");
  return existsSync(local) ? local : "yt-dlp";
};

export type Rodar = (args: string[]) => Promise<{ codigo: number; saida: string }>;
const rodarYtDlp: Rodar = (args) =>
  new Promise((ok) => {
    const c = spawn(ytDlp(), args, { windowsHide: true });
    let saida = "";
    c.stdout.on("data", (d) => (saida += d));
    c.stderr.on("data", (d) => (saida += d));
    c.on("error", (e) => ok({ codigo: 1, saida: `yt-dlp não encontrado: ${e.message}` }));
    c.on("close", (codigo) => ok({ codigo: codigo ?? 1, saida }));
  });

/** Link aceito: http(s) de qualquer site que o yt-dlp abre. */
export function conferirLink(link: string): string {
  const l = link.trim();
  if (!/^https?:\/\/\S+$/i.test(l)) throw new Error("cole um link que comece com http:// ou https://");
  return l;
}

/** Erro do yt-dlp numa frase que a pessoa entende (privado, login, removido). */
export function erroDoLink(saida: string): string {
  if (/private|privad/i.test(saida)) return "esse vídeo é privado: use um link público";
  if (/log ?in|sign in|cookies|authenticat|age-restricted|confirm your age/i.test(saida)) return "esse vídeo pede login para abrir: use um link público";
  if (/unavailable|not available|removed|404|does not exist/i.test(saida)) return "esse vídeo não está disponível (removido ou fora do ar)";
  if (/unsupported url/i.test(saida)) return "não sei abrir esse site: use um link do YouTube, Instagram ou TikTok";
  if (/não encontrado/.test(saida)) return saida;
  return "não consegui abrir o link (confira se ele abre no navegador sem login)";
}

/** Legenda json3 do YouTube em palavras com tempo (o tempo de cada palavra é repartido dentro da linha). */
export function palavrasDaLegenda(json3: any): Palavra[] {
  const r: Palavra[] = [];
  for (const ev of json3.events ?? []) {
    const texto = (ev.segs ?? []).map((s: any) => s.utf8 ?? "").join("").replace(/\s+/g, " ").trim();
    if (!texto || ev.tStartMs === undefined) continue;
    const ps = texto.split(" "), ini = ev.tStartMs / 1000, dur = (ev.dDurationMs ?? 2000) / 1000;
    ps.forEach((p: string, i: number) => r.push({ palavra: p, inicio: ini + (dur * i) / ps.length, fim: ini + (dur * (i + 1)) / ps.length, confianca: 1 }));
  }
  return r;
}

export interface OpcoesLink {
  rodar?: Rodar;
  transcrever?: (audio: string, saida: string) => Promise<Transcricao>;
  cache?: string;
  aviso?: (m: string) => void;
}

/** Estrutura do roteiro do vídeo do link (do cache, se o link já veio antes). */
export async function estruturaDoLink(linkDado: string, chamar: Chamador, op: OpcoesLink = {}): Promise<Roteiro> {
  const link = conferirLink(linkDado);
  const rodar = op.rodar ?? rodarYtDlp, cache = op.cache ?? CACHE;
  const id = createHash("sha1").update(link).digest("hex").slice(0, 16);
  const guardado = join(cache, `${id}.json`);
  if (existsSync(guardado)) return EsquemaRoteiro.parse(JSON.parse(readFileSync(guardado, "utf8")));
  const tmp = join(cache, `tmp-${id}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  try {
    // 1) legenda (manual ou automática), sem baixar o vídeo
    op.aviso?.("procurando a legenda do vídeo");
    // poucas línguas: pedir todas as traduções automáticas dá "429 Too Many Requests" no YouTube
    const leg = await rodar(["--skip-download", "--write-subs", "--write-auto-subs", "--sub-langs", "pt-BR,pt,pt-orig,en,en-orig", "--sub-format", "json3", "--no-playlist", "-o", join(tmp, "ref.%(ext)s"), link]);
    const arqLeg = readdirSync(tmp).find((f) => f.endsWith(".json3"));
    // falhou sem legenda nenhuma: privado, login ou fora do ar param aqui; o resto tenta pelo áudio
    if (leg.codigo !== 0 && !arqLeg && erroDoLink(leg.saida) !== erroDoLink("")) throw new Error(erroDoLink(leg.saida));
    let palavras = arqLeg ? palavrasDaLegenda(JSON.parse(readFileSync(join(tmp, arqLeg), "utf8"))) : [];
    // 2) sem legenda: só o áudio, transcrito no Whisper local
    if (palavras.length < 5) {
      op.aviso?.("sem legenda: baixando só o áudio para transcrever");
      const au = await rodar(["-f", "bestaudio/best", "--no-playlist", "-o", join(tmp, "audio.%(ext)s"), link]);
      if (au.codigo !== 0) throw new Error(erroDoLink(au.saida));
      const audio = readdirSync(tmp).find((f) => f.startsWith("audio."));
      if (!audio) throw new Error("não consegui baixar o áudio do vídeo");
      palavras = palavrasDe(await (op.transcrever ?? transcrever)(join(tmp, audio), join(tmp, "fala.json")));
    }
    const frases = dividirEmFrases(palavras);
    if (frases.length < 2) throw new Error("o vídeo do link não tem fala para tirar o roteiro");
    const r = await chamar(pedidoEstrutura(frases));
    const roteiro = montarRoteiro("link", link, frases, extrairJson(r.texto));
    writeFileSync(guardado, JSON.stringify(roteiro, null, 2));
    return roteiro;
  } finally {
    // nada de mídia de terceiros guardada
    rmSync(tmp, { recursive: true, force: true });
  }
}
