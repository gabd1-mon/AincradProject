// Download rápido do YouTube: em vez do FFmpeg lendo a live por uma conexão só (~1 MB/s), baixa direto os bytes do
// vídeo e do áudio em blocos de 10 MB (o tamanho que o YouTube não freia), várias conexões ao mesmo tempo.
// Pedindo só uma parte da live, lê o índice do arquivo (a caixa "sidx": onde começa cada pedaço de ~5 s) e baixa só os
// pedaços daquela parte, mais o cabeçalho. O resultado é um MP4 normal que o FFmpeg junta sem refazer a imagem.
// Qualquer coisa fora do esperado (site sem índice, formato em m3u8) lança erro, e quem chamou usa o jeito antigo.
import { spawn } from "node:child_process";
import { closeSync, openSync, writeSync } from "node:fs";

export interface Formato { url: string; protocol?: string; ext?: string; vcodec?: string; acodec?: string; filesize?: number | null; filesize_approx?: number | null; http_headers?: Record<string, string> }
export interface InfoYt { title?: string; duration?: number; requested_formats?: Formato[]; url?: string; protocol?: string; ext?: string; http_headers?: Record<string, string> }

/** O que o yt-dlp escolheria (sem baixar): título, duração e o endereço de cada formato. */
export function infoDoLink(yt: string, link: string, formato: string): Promise<InfoYt> {
  return new Promise((ok, falha) => {
    let out = "", err = "";
    const k = spawn(yt, ["-J", "-f", formato, "--no-playlist", "--no-warnings", link], { windowsHide: true });
    k.stdout.on("data", (d) => (out += d));
    k.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    k.on("error", falha);
    k.on("close", (c) => { if (c) return falha(new Error(err.trim().split("\n").pop() || `yt-dlp saiu com código ${c}`)); try { ok(JSON.parse(out)); } catch (e) { falha(e as Error); } });
  });
}

const BLOCO = 10 << 20;
async function pedaco(f: Formato, de: number, ate: number, tentativas = 4): Promise<Buffer> {
  for (let i = 0; ; i++) {
    try {
      // o YouTube aceita o intervalo no próprio endereço (&range=); outros, no cabeçalho Range
      const yt = /googlevideo\.com/.test(f.url);
      const r = await fetch(yt ? `${f.url}&range=${de}-${ate}` : f.url, { headers: { ...(f.http_headers ?? {}), ...(yt ? {} : { Range: `bytes=${de}-${ate}` }) }, signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length !== ate - de + 1) throw new Error(`veio ${b.length} de ${ate - de + 1} bytes`);
      return b;
    } catch (e) {
      if (i >= tentativas) throw e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
}

type Caixa = { tipo: string; ini: number; fim: number };
function caixas(b: Buffer): Caixa[] {
  const out: Caixa[] = [];
  for (let o = 0; o + 8 <= b.length;) {
    let tam = b.readUInt32BE(o);
    const tipo = b.toString("latin1", o + 4, o + 8);
    if (tam === 1) tam = Number(b.readBigUInt64BE(o + 8));
    if (tam < 8) break;
    out.push({ tipo, ini: o, fim: o + tam });
    o += tam;
  }
  return out;
}

/** Os pedaços do arquivo pelo índice (sidx): tempo de início, fim e bytes de cada um. */
function indice(b: Buffer, sidx: Caixa) {
  let o = sidx.ini + 8;
  const versao = b[o]; o += 4;
  o += 4; // reference_ID
  const escala = b.readUInt32BE(o); o += 4;
  let t: number, primeiro: number;
  if (versao === 0) { t = b.readUInt32BE(o); primeiro = b.readUInt32BE(o + 4); o += 8; } else { t = Number(b.readBigUInt64BE(o)); primeiro = Number(b.readBigUInt64BE(o + 8)); o += 16; }
  o += 2;
  const n = b.readUInt16BE(o); o += 2;
  let byte = sidx.fim + primeiro;
  const pedacos: { de: number; ate: number; ini: number; fim: number }[] = [];
  for (let i = 0; i < n; i++, o += 12) {
    const tam = b.readUInt32BE(o) & 0x7fffffff, dur = b.readUInt32BE(o + 4);
    pedacos.push({ de: t / escala, ate: (t + dur) / escala, ini: byte, fim: byte + tam });
    t += dur; byte += tam;
  }
  return pedacos;
}

export interface Plano { formato: Formato; arquivo: string; partes: [number, number][]; bytes: number; inicio: number }

/** Lê o cabeçalho e o índice de um formato e decide que bytes baixar (o cabeçalho + os pedaços da parte pedida). */
export async function planejar(f: Formato, arquivo: string, trecho: [number, number] | null): Promise<Plano> {
  if (!/^https?$/.test(f.protocol ?? "https") || !f.url) throw new Error(`formato ${f.protocol} não dá para baixar em blocos`);
  const cabeca = await pedaco(f, 0, (256 << 10) - 1);
  const cx = caixas(cabeca), moov = cx.find((c) => c.tipo === "moov"), sidx = cx.find((c) => c.tipo === "sidx");
  if (!moov || !sidx || sidx.fim > cabeca.length) throw new Error("o vídeo não tem índice no começo");
  const todos = indice(cabeca, sidx);
  if (!todos.length) throw new Error("índice vazio");
  const usar = trecho ? todos.filter((x) => x.ate > trecho[0] && x.de < trecho[1]) : todos;
  if (!usar.length) throw new Error("a parte pedida está fora do vídeo");
  // o cabeçalho (ftyp + moov) e os pedaços seguidos da parte; o sidx fica de fora (os endereços dele mudariam)
  const partes: [number, number][] = [[0, moov.fim - 1], [usar[0].ini, usar.at(-1)!.fim - 1]];
  return { formato: f, arquivo, partes, bytes: partes.reduce((s, [a, b]) => s + b - a + 1, 0), inicio: usar[0].de };
}

/** Baixa os planos (vídeo e áudio) juntos, várias conexões, e avisa o progresso somado. */
export async function baixarPlanos(planos: Plano[], aviso: (feito: number, total: number, porSeg: number) => void, conexoes = 6) {
  const total = planos.reduce((s, p) => s + p.bytes, 0);
  const fila: { fd: number; f: Formato; de: number; ate: number; pos: number }[] = [];
  const fds = planos.map((p) => openSync(p.arquivo, "w"));
  planos.forEach((p, i) => {
    let pos = 0;
    for (const [a, b] of p.partes) for (let de = a; de <= b; de += BLOCO) { const ate = Math.min(b, de + BLOCO - 1); fila.push({ fd: fds[i], f: p.formato, de, ate, pos }); pos += ate - de + 1; }
  });
  let feito = 0;
  const t0 = Date.now();
  const relogio = setInterval(() => aviso(feito, total, feito / Math.max(0.5, (Date.now() - t0) / 1000)), 1000);
  try {
    let i = 0;
    await Promise.all(Array.from({ length: conexoes }, async () => {
      while (i < fila.length) {
        const j = fila[i++];
        const b = await pedaco(j.f, j.de, j.ate);
        writeSync(j.fd, b, 0, b.length, j.pos);
        feito += b.length;
      }
    }));
    aviso(total, total, feito / Math.max(0.5, (Date.now() - t0) / 1000));
  } finally {
    clearInterval(relogio);
    fds.forEach((fd) => closeSync(fd));
  }
}

const probe = (ffprobe: string, arq: string) => new Promise<Record<string, number>>((ok) => {
  let out = "";
  const k = spawn(ffprobe, ["-v", "error", "-show_entries", "stream=codec_type,start_time", "-of", "csv=p=0", arq], { windowsHide: true });
  k.stdout.on("data", (d) => (out += d));
  k.on("error", () => ok({}));
  k.on("close", () => ok(Object.fromEntries(out.split(/\r?\n/).map((l) => l.trim().split(",")).filter((x) => x.length === 2 && x[1] !== "N/A").map(([t, s]) => [t, Number(s)]))));
});
const ff = (bin: string, args: string[]) => new Promise<void>((ok, falha) => {
  let err = "";
  const k = spawn(bin, ["-hide_banner", "-v", "error", "-y", ...args], { windowsHide: true });
  k.stderr.on("data", (d) => (err = (err + d).slice(-600)));
  k.on("error", falha);
  k.on("close", (c) => (c ? falha(new Error(err.trim() || `ffmpeg saiu com código ${c}`)) : ok()));
});

/**
 * Baixa o link (ou só a parte [de, ate] em segundos) do jeito rápido e devolve o MP4 pronto e em que segundo da live
 * ele começa de verdade (o primeiro quadro-chave da parte, até ~5 s antes do pedido). Erro = use o jeito normal.
 */
export async function baixarRapido(op: { yt: string; ffmpeg: string; ffprobe: string; link: string; formato: string; trecho: [number, number] | null; pasta: string; saida: string; aviso: (linha: string) => void }) {
  const info = await infoDoLink(op.yt, op.link, op.formato);
  const fs = info.requested_formats?.length ? info.requested_formats : info.url ? [info as Formato] : [];
  if (!fs.length || fs.length > 2) throw new Error("formato inesperado");
  const planos = await Promise.all(fs.map((f, i) => planejar(f, `${op.pasta}/baixando.parte${i}.${f.ext ?? "mp4"}`, op.trecho)));
  const mb = (b: number) => `${Math.round(b / 1048576)} MB`;
  let ultimo = -1;
  await baixarPlanos(planos, (feito, total, porSeg) => {
    const n = Math.floor((feito / total) * 100);
    if (n === ultimo) return;
    ultimo = n;
    const falta = (total - feito) / Math.max(1, porSeg);
    op.aviso(`baixando: ${n}% · ${mb(feito)} de ${mb(total)} · ${(porSeg / 1048576).toFixed(1)} MB/s · ${n >= 100 ? "juntando vídeo e áudio" : feito < 2 << 20 ? "calculando o tempo…" : falta < 60 ? "falta menos de 1 min" : `falta ~${Math.ceil(falta / 60)} min`}`);
  });
  const video = planos.find((p) => p.formato.vcodec && p.formato.vcodec !== "none") ?? planos[0];
  if (planos.length === 1) {
    await ff(op.ffmpeg, ["-i", video.arquivo, "-c", "copy", "-avoid_negative_ts", "make_zero", "-movflags", "+faststart", op.saida]);
  } else {
    // juntar sem perder a sincronia: primeiro num .ts com os tempos originais da live (vídeo e áudio começam em
    // pontos diferentes), depois corta no primeiro quadro do vídeo e zera o relógio
    const audio = planos.find((p) => p !== video)!;
    const ts = `${op.pasta}/baixando.junto.ts`;
    await ff(op.ffmpeg, ["-copyts", "-i", video.arquivo, "-i", audio.arquivo, "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-f", "mpegts", ts]);
    const st = await probe(op.ffprobe, ts);
    const pular = Math.max(0, (st.video ?? 0) - Math.min(st.video ?? 0, st.audio ?? 0));
    await ff(op.ffmpeg, ["-ss", pular.toFixed(6), "-i", ts, "-c", "copy", "-avoid_negative_ts", "make_zero", "-movflags", "+faststart", op.saida]);
  }
  return { titulo: info.title ?? "", inicio: op.trecho ? video.inicio : 0, arquivos: [...planos.map((p) => p.arquivo), `${op.pasta}/baixando.junto.ts`] };
}
