// Banco de memes da pessoa (pasta memes/, com subpastas): vídeos, imagens, GIFs e áudios. A IA olha cada um UMA vez
// (quadros do vídeo, a imagem, a fala transcrita) e anota o que é, quando combina e se é seguro usar. O catálogo fica em
// memes/.catalogo.json; o agente de humor escolhe por ele o meme que encaixa na situação do corte.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { RAIZ_APP } from "../config.ts";
import { rodar } from "../ferramentas.ts";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";

export const PASTA_MEMES = () => process.env.SHARINGAN_MEMES || join(RAIZ_APP, "memes");
const ARQ_CATALOGO = () => join(PASTA_MEMES(), ".catalogo.json");
const PASTA_TMP = () => join(RAIZ_APP, ".cache", "memes");

export type TipoMeme = "video" | "imagem" | "gif" | "audio";
const EXT: Record<string, TipoMeme> = { ".mp4": "video", ".webm": "video", ".mov": "video", ".mkv": "video", ".jpg": "imagem", ".jpeg": "imagem", ".png": "imagem", ".webp": "imagem", ".avif": "imagem", ".gif": "gif", ".mp3": "audio", ".wav": "audio", ".ogg": "audio", ".m4a": "audio" };

export interface Meme {
  id: string; arquivo: string; tipo: TipoMeme; duracao: number; som: boolean; largura: number; altura: number;
  /** marca do arquivo (tamanho + data): mudou, olha de novo */
  marca: string;
  fala?: string;
  descricao: string; quando_usar: string; tom: string;
  /** false: sexual, ofensivo, preconceituoso, choque — nunca entra */
  seguro: boolean;
  /** música conhecida (pode dar reivindicação de direitos no YouTube) */
  musica?: boolean;
}

const idDe = (rel: string) => createHash("sha1").update(rel.toLowerCase()).digest("hex").slice(0, 8);

/** O caminho de verdade de "meme:<caminho relativo>", só dentro da pasta de memes. */
export function caminhoDoMeme(id: string): string | null {
  if (!id.startsWith("meme:")) return null;
  const base = resolve(PASTA_MEMES()), f = resolve(base, id.slice(5));
  if (f !== base && !f.startsWith(base + sep)) return null;
  return existsSync(f) ? f : null;
}

/** Os arquivos de mídia da pasta (com subpastas), caminhos relativos com "/". */
export function arquivosDeMemes(pasta = PASTA_MEMES()): { rel: string; tipo: TipoMeme; marca: string }[] {
  if (!existsSync(pasta)) return [];
  const out: { rel: string; tipo: TipoMeme; marca: string }[] = [];
  const andar = (d: string) => {
    for (const n of readdirSync(d)) {
      if (n.startsWith(".")) continue;
      const f = join(d, n), s = statSync(f);
      if (s.isDirectory()) andar(f);
      else if (EXT[extname(n).toLowerCase()]) out.push({ rel: relative(pasta, f).split(sep).join("/"), tipo: EXT[extname(n).toLowerCase()], marca: `${s.size}-${Math.round(s.mtimeMs)}` });
    }
  };
  andar(pasta);
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

export function lerCatalogo(): Meme[] {
  try { return JSON.parse(readFileSync(ARQ_CATALOGO(), "utf8")); } catch { return []; }
}
const gravarCatalogo = (ms: Meme[]) => writeFileSync(ARQ_CATALOGO(), JSON.stringify(ms, null, 1));

/** Os memes que o agente de humor pode usar: seguros e que ainda estão na pasta. */
export function memesUsaveis(): Meme[] {
  return lerCatalogo().filter((m) => m.seguro && m.descricao && caminhoDoMeme(`meme:${m.arquivo}`));
}

/** O catálogo em texto curto para o agente de humor (uma linha por meme). */
export function memesEmTexto(ms: Meme[]): string {
  return ms.map((m) => `- ${m.id} | ${m.tipo}${m.tipo === "video" || m.tipo === "audio" ? ` ${m.duracao.toFixed(1)}s${m.som ? " com som" : ""}` : ""}${m.musica ? " | MÚSICA" : ""} | ${m.descricao} | usar quando: ${m.quando_usar}`).join("\n");
}

async function sondar(f: string, tipo: TipoMeme) {
  try {
    const r = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", f]);
    const j = JSON.parse(r.stdout.toString());
    const v = (j.streams ?? []).find((s: any) => s.codec_type === "video");
    return { duracao: tipo === "imagem" ? 0 : Number(j.format?.duration) || 0, som: (j.streams ?? []).some((s: any) => s.codec_type === "audio"), largura: v?.width ?? 0, altura: v?.height ?? 0 };
  } catch { return { duracao: 0, som: false, largura: 0, altura: 0 }; }
}

/** Um ladrilho 640x240 do meme: 3 quadros do vídeo/GIF ou a imagem no meio. */
async function ladrilho(f: string, tipo: TipoMeme, dur: number, saida: string) {
  const caber = "scale=212:240:force_original_aspect_ratio=decrease,pad=212:240:(ow-iw)/2:(oh-ih)/2:color=0x202020,setsar=1";
  if (tipo === "imagem") {
    await rodar("ffmpeg", ["-y", "-v", "error", "-i", f, "-frames:v", "1", "-vf", "scale=636:240:force_original_aspect_ratio=decrease,pad=640:240:(ow-iw)/2:(oh-ih)/2:color=0x202020,setsar=1", saida]);
    return;
  }
  const ts = dur > 0.6 ? [0.15, 0.5, 0.85].map((k) => (dur * k).toFixed(2)) : ["0", "0", "0"];
  const ent = ts.flatMap((t) => ["-ss", t, ...(tipo === "gif" ? ["-ignore_loop", "1"] : []), "-i", f]);
  await rodar("ffmpeg", ["-y", "-v", "error", ...ent, "-filter_complex", `[0:v]${caber}[a];[1:v]${caber}[b];[2:v]${caber}[c];[a][b][c]hstack=inputs=3,pad=640:240:0:0:color=0x202020`, "-frames:v", "1", saida]);
}

/** Transcreve a fala de todos os memes com som de uma vez (um áudio só com silêncio entre eles: o Whisper carrega uma vez). */
async function falasDosMemes(itens: { f: string; dur: number }[], aviso: (m: string) => void): Promise<string[]> {
  if (!itens.length) return [];
  const tmp = PASTA_TMP(), wav = join(tmp, "falas.wav");
  const PAUSA = 2;
  const filtro = itens.map((x, i) => `[${i}:a]aresample=16000,aformat=sample_fmts=s16:channel_layouts=mono,atrim=0:${Math.min(x.dur, 40).toFixed(2)},apad=pad_dur=${PAUSA}[a${i}]`).join(";") + `;${itens.map((_, i) => `[a${i}]`).join("")}concat=n=${itens.length}:v=0:a=1[o]`;
  await rodar("ffmpeg", ["-y", "-v", "error", ...itens.flatMap((x) => ["-i", x.f]), "-filter_complex", filtro, "-map", "[o]", wav]);
  aviso(`transcrevendo a fala de ${itens.length} meme(s) com som`);
  const { transcrever, palavrasDe } = await import("../fala/transcrever.ts");
  const t = await transcrever(wav, join(tmp, "falas.json"), { aviso });
  const ini: number[] = [];
  let off = 0;
  for (const x of itens) { ini.push(off); off += Math.min(x.dur, 40) + PAUSA; }
  const falas = itens.map(() => [] as string[]);
  for (const w of palavrasDe(t)) {
    let k = ini.length - 1;
    while (k > 0 && w.inicio < ini[k]) k--;
    falas[k].push(w.palavra);
  }
  return falas.map((ws) => ws.join(" ").replace(/\s+/g, " ").trim().slice(0, 240));
}

const REGRAS_CATALOGO = `Você cataloga memes para um editor de cortes de live de gameplay (Shorts, Reels, TikTok brasileiros).
Para cada meme, diga em português, curto e concreto: o que ele É (quem/o quê, o que acontece, o que é dito), QUANDO usar num corte
(a situação de jogo/live que ele comenta: falhou, se deu bem, susto, confusão, vergonha, vitória, alguém se achando...), o tom,
e se é SEGURO. Não é seguro: conteúdo sexual ou com palavrão sexual explícito, nudez, preconceito (raça, religião, gênero,
orientação, deficiência), violência real, drogas exaltadas, morte/tragédia real. Diga também se é uma MÚSICA conhecida
(canção comercial: pode dar reivindicação de direitos autorais no YouTube). Responda só um JSON.`;

/**
 * Cataloga os memes novos ou mudados (os já vistos ficam). Vídeos/imagens vão em folhas de 10 ladrilhos (a IA vê os
 * quadros); áudios vão só com a fala transcrita e o nome. Grava a cada lote: se parar no meio, continua de onde parou.
 */
export async function catalogarMemes(chamar: Chamador, aviso: (m: string) => void = console.log): Promise<{ novos: number; total: number }> {
  const arquivos = arquivosDeMemes();
  const velho = new Map(lerCatalogo().map((m) => [m.arquivo, m]));
  const cat: Meme[] = [];
  const faltam: { rel: string; tipo: TipoMeme; marca: string }[] = [];
  for (const a of arquivos) { const v = velho.get(a.rel); if (v && v.marca === a.marca && v.descricao) cat.push(v); else faltam.push(a); }
  if (!faltam.length) { gravarCatalogo(cat); return { novos: 0, total: cat.length }; }
  mkdirSync(PASTA_TMP(), { recursive: true });
  aviso(`catalogando ${faltam.length} meme(s) novo(s) de ${arquivos.length}`);
  const base = PASTA_MEMES();
  const itens = await Promise.all(faltam.map(async (a) => ({ ...a, f: join(base, a.rel), ...(await sondar(join(base, a.rel), a.tipo)) })));
  const comSom = itens.filter((x) => x.som && (x.tipo === "video" || x.tipo === "audio") && x.duracao > 0);
  let falas: string[] = [];
  try { falas = await falasDosMemes(comSom.map((x) => ({ f: x.f, dur: x.duracao })), aviso); } catch (e) { aviso(`aviso: não transcrevi a fala dos memes (${(e as Error).message.slice(0, 120)}); a IA vê só os quadros`); }
  const falaDe = new Map(comSom.map((x, i) => [x.rel, falas[i] ?? ""]));
  const linha = (x: (typeof itens)[number], n: number) => `${n}. "${x.rel.split("/").pop()}" (${x.tipo}${x.duracao ? `, ${x.duracao.toFixed(1)} s` : ""}${x.som ? ", com som" : ""})${falaDe.get(x.rel) ? ` fala/letra: "${falaDe.get(x.rel)}"` : ""}`;
  const juntar = (x: (typeof itens)[number], r: any): Meme => ({
    id: idDe(x.rel), arquivo: x.rel, tipo: x.tipo, duracao: x.duracao, som: x.som, largura: x.largura, altura: x.altura, marca: x.marca, fala: falaDe.get(x.rel) || undefined,
    // a IA não conseguiu ver o item: fica sem descrição e é olhado de novo na próxima vez
    descricao: r?.visivel === false ? "" : String(r?.descricao ?? "").slice(0, 200), quando_usar: String(r?.quando_usar ?? "").slice(0, 200), tom: String(r?.tom ?? "").slice(0, 40),
    seguro: r?.seguro === true, musica: r?.musica === true,
  });
  const visuais = itens.filter((x) => x.tipo !== "audio"), audios = itens.filter((x) => x.tipo === "audio");
  const JSON_ITENS = `JSON: {"itens": [{"n": número, "descricao": "...", "quando_usar": "...", "tom": "uma ou duas palavras", "seguro": true|false, "musica": true|false, "visivel": false SÓ se você não conseguiu ver/entender esse item}]}`;
  // vídeos, imagens e GIFs: folha de 10 ladrilhos (2 colunas x 5 linhas), na ordem da lista
  for (let i = 0; i < visuais.length; i += 10) {
    const lote = visuais.slice(i, i + 10);
    const ladr: string[] = [];
    for (const [k, x] of lote.entries()) {
      const s = join(PASTA_TMP(), `l${k}.jpg`);
      try { await ladrilho(x.f, x.tipo, x.duracao, s); } catch { await rodar("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=0x202020:s=640x240", "-frames:v", "1", s]); }
      ladr.push(s);
    }
    while (ladr.length % 2) ladr.push(ladr[ladr.length - 1]);
    const folha = join(PASTA_TMP(), `folha-${i}.jpg`);
    const lay = ladr.map((_, k) => `${(k % 2) * 640}_${Math.floor(k / 2) * 240}`).join("|");
    await rodar("ffmpeg", ["-y", "-v", "error", ...ladr.flatMap((s) => ["-i", s]), "-filter_complex", `${ladr.map((_, k) => `[${k}:v]`).join("")}xstack=inputs=${ladr.length}:layout=${lay}`, "-frames:v", "1", "-q:v", "4", folha]);
    aviso(`a IA está olhando os memes ${i + 1}–${i + lote.length} de ${visuais.length}`);
    try {
      const r = await chamar({ ponto: "memes-catalogo", modelo: "sonnet", regras: REGRAS_CATALOGO, imagem: folha, ler: [PASTA_TMP()], novo: true,
        tarefa: `Olhe a imagem ${folha} (leia com a ferramenta Read): ${lote.length} memes em ladrilhos, 2 por linha, da esquerda para a direita e de cima para baixo. Vídeo/GIF = 3 quadros (começo, meio, fim); imagem = ela inteira.\n\n${lote.map((x, k) => linha(x, k + 1)).join("\n")}\n\n${JSON_ITENS}` });
      const js = extrairJson(r.texto);
      for (const [k, x] of lote.entries()) cat.push(juntar(x, (Array.isArray(js.itens) ? js.itens : []).find((y: any) => Number(y.n) === k + 1)));
    } catch (e) { aviso(`aviso: lote ${i + 1} ficou sem catálogo (${(e as Error).message.slice(0, 120)}); tento de novo na próxima vez`); }
    gravarCatalogo(cat);
  }
  // áudios: só o nome e a fala/letra
  for (let i = 0; i < audios.length; i += 25) {
    const lote = audios.slice(i, i + 25);
    try {
      const r = await chamar({ ponto: "memes-catalogo", modelo: "sonnet", regras: REGRAS_CATALOGO, novo: true,
        tarefa: `Estes memes são só ÁUDIO (efeito sonoro/trecho de meme). Pelo nome do arquivo e pela fala/letra transcrita, diga o que é cada um (se reconhecer o meme, diga qual).\n\n${lote.map((x, k) => linha(x, k + 1)).join("\n")}\n\n${JSON_ITENS}` });
      const js = extrairJson(r.texto);
      for (const [k, x] of lote.entries()) cat.push(juntar(x, (Array.isArray(js.itens) ? js.itens : []).find((y: any) => Number(y.n) === k + 1)));
    } catch (e) { aviso(`aviso: áudios ${i + 1}+ ficaram sem catálogo (${(e as Error).message.slice(0, 120)})`); }
    gravarCatalogo(cat);
  }
  const ok = cat.filter((m) => m.descricao);
  gravarCatalogo(ok);
  return { novos: ok.length - (arquivos.length - faltam.length), total: ok.length };
}
