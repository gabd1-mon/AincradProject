// Análise da live, tudo no PC da pessoa: baixa o link (yt-dlp), tira o áudio, transcreve (Whisper local) e mede a
// energia da voz segundo a segundo (grito, comemoração, susto sobem o volume). Cada etapa pula se já está pronta.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { ferramenta, rodar } from "../ferramentas.ts";
import { transcrever } from "../fala/transcrever.ts";
import { erroDoLink } from "../roteiro/link.ts";
import { fonteDe, gravarJ, lerPedido } from "./projeto.ts";
import { baixarRapido } from "./baixar-rapido.ts";

const ytDlp = () => {
  const local = join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");
  return existsSync(local) ? local : "yt-dlp";
};

/** Baixa a live do link (YouTube, Twitch, Kick...) em até 1080p, como fonte.mp4. */
export async function baixar(p: string): Promise<string> {
  const ja = fonteDe(p);
  if (ja) return ja;
  const pd = lerPedido(p);
  const link = pd.link.trim();
  // só uma parte da live: baixa só ela (live de 6 h vira 15 min de download). Margem de 5 s nas pontas.
  const trecho: [number, number] | null = pd.trecho_de != null || pd.trecho_ate != null ? [Math.max(0, (pd.trecho_de ?? 0) - 5), pd.trecho_ate != null ? pd.trecho_ate + 5 : Infinity] : null;
  if (!link) throw new Error("cole o link da live ou envie o arquivo do vídeo");
  if (!/^https?:\/\/\S+$/i.test(link)) throw new Error("o link precisa começar com http:// ou https://");
  // sobra de tentativa anterior (download pela metade, "fonte" que era só o áudio): sai antes de baixar de novo
  for (const f of readdirSync(p).filter((x) => x.startsWith("baixando.") || /^fonte\.[a-z0-9]+$/i.test(x))) rmSync(join(p, f), { force: true });
  console.log(`baixando a live: ${link}${trecho ? ` (só a parte de ${Math.round(trecho[0] / 60)} min${Number.isFinite(trecho[1]) ? ` a ${Math.round(trecho[1] / 60)} min` : " até o fim"})` : ""}`);
  // o yt-dlp só aceita o caminho do ffmpeg se for um caminho de verdade; "ffmpeg" sozinho (no PATH) ele lê como pasta
  // que não existe e baixa vídeo e áudio separados, sem juntar
  const ff = ferramenta("ffmpeg");
  const formato = "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b";
  // 1º o jeito rápido: os bytes do vídeo direto, em blocos, só da parte pedida (~5x mais rápido que o FFmpeg lendo a
  // live). Se o site não deixar (live acontecendo, m3u8, sem índice), cai no jeito normal logo abaixo.
  try {
    const r = await baixarRapido({ yt: ytDlp(), ffmpeg: ff, ffprobe: ferramenta("ffprobe"), link, formato, trecho, pasta: p, saida: join(p, "baixando.mp4"), aviso: (l) => console.log(l) });
    if (r.titulo) writeFileSync(join(p, "titulo.txt"), r.titulo);
    for (const f of readdirSync(p).filter((x) => x.startsWith("baixando.") && x !== "baixando.mp4")) rmSync(join(p, f), { force: true });
    const destino = join(p, "fonte.mp4");
    renameSync(join(p, "baixando.mp4"), destino);
    gravarJ(join(p, "origem.json"), { tipo: "link", link, trecho: trecho ? [r.inicio, Number.isFinite(trecho[1]) ? trecho[1] : null] : null });
    return destino;
  } catch (e) {
    for (const f of readdirSync(p).filter((x) => x.startsWith("baixando."))) rmSync(join(p, f), { force: true });
    console.log(`download rápido não deu (${(e as Error).message.slice(0, 160)}); baixando do jeito normal`);
  }
  const args = [
    // H.264 primeiro: o navegador toca liso (prévia e editor) e o FFmpeg decodifica rápido
    "-f", formato,
    "--merge-output-format", "mp4", "--no-playlist", "--newline", "--no-part",
    ...(isAbsolute(ff) ? ["--ffmpeg-location", ff] : []),
    // só a parte pedida, sem recodificar (o --force-keyframes-at-cuts refazia a imagem inteira a ~1x: 20 min de live
    // levavam ~18 min). O corte cai no quadro-chave mais perto, e a margem de 5 s nas pontas já cobre isso.
    ...(trecho ? ["--download-sections", `*${trecho[0]}-${Number.isFinite(trecho[1]) ? trecho[1] : "inf"}`] : []),
    "-o", join(p, "baixando.%(ext)s"), "--print-to-file", "%(title)s", join(p, "titulo.txt"),
    link,
  ];
  const saida = await new Promise<{ codigo: number; texto: string }>((ok) => {
    const c = spawn(ytDlp(), args, { windowsHide: true });
    let texto = "", ultimo = -1, total = trecho && Number.isFinite(trecho[1]) ? trecho[1] - trecho[0] : 0, falso = 0;
    const t0 = Date.now();
    const hms = (x: string) => x.split(":").map(Number).reduce((a, b) => a * 60 + b, 0);
    const restante = (pct: number) => {
      const seg = pct > 0.5 ? ((Date.now() - t0) / 1000) * (100 - pct) / pct : NaN;
      return Number.isFinite(seg) ? (seg < 60 ? "falta menos de 1 min" : `falta ~${Math.ceil(seg / 60)} min`) : "calculando o tempo…";
    };
    // progresso a cada 1%: "baixando: 42% · 180 MB · falta ~3 min" (a tela lê a % e mostra a barra)
    const avisar = (pct: number, extra: string) => {
      const n = Math.max(0, Math.min(100, Math.floor(pct)));
      if (n <= ultimo) return;
      ultimo = n;
      console.log(`baixando: ${n}%${extra ? ` · ${extra}` : ""} · ${restante(pct)}`);
    };
    const ler = (d: Buffer) => {
      const s = d.toString("utf8");
      texto = (texto + s).slice(-20_000);
      // download normal: o yt-dlp diz a % ("[download]  42.3% of 1.20GiB at 5.10MiB/s ETA 02:31")
      const m = [...s.matchAll(/\[download\]\s+([\d.]+)%(?:\s+of\s+~?\s*([\d.]+\s*\w+))?(?:\s+at\s+([\d.]+\s*\w+\/s))?/g)].pop();
      if (m) return avisar(Number(m[1]), [m[2] && `de ${m[2].replace(/iB$/, "B")}`, m[3] && m[3].replace(/iB\/s$/, "B/s")].filter(Boolean).join(" · "));
      // só uma parte (o FFmpeg baixa): ele diz quanto da parte já veio ("time=00:06:53"); a % é isso sobre o tamanho
      // da parte (ou do vídeo, quando vai até o fim)
      const dur = /Duration:\s*(\d+:\d+:[\d.]+)/.exec(s);
      if (dur && !total) total = Math.max(1, hms(dur[1]) - (trecho?.[0] ?? 0));
      const tm = [...s.matchAll(/size=\s*(\d+)KiB\s+time=(\d+:\d+:[\d.]+).*?speed=\s*([\d.]+)x/g)].pop();
      if (tm && total) return avisar((hms(tm[2]) / total) * 100, `${Math.round(Number(tm[1]) / 1024)} MB · ${tm[3]}x`);
      if (tm) { if (++falso % 40 === 0) console.log(`baixando: ${Math.round(Number(tm[1]) / 1024)} MB`); return; }
      if (s.trim() && !/frame=\s*\d+/.test(s)) process.stdout.write(s);
    };
    c.stdout.on("data", ler);
    c.stderr.on("data", ler);
    c.on("error", (e) => ok({ codigo: 1, texto: `yt-dlp não encontrado: ${e.message}` }));
    c.on("close", (codigo) => ok({ codigo: codigo ?? 1, texto }));
  });
  const arqs = readdirSync(p).filter((x) => x.startsWith("baixando.") && !x.endsWith(".part"));
  if (saida.codigo !== 0 || !arqs.length) throw new Error(`não consegui baixar a live: ${erroDoLink(saida.texto)}\n${saida.texto.slice(-600)}`);
  // o arquivo já juntado (baixando.mp4); se vieram vídeo e áudio separados (baixando.f399.mp4 + baixando.f140.m4a),
  // junta aqui, sem refazer a imagem
  let baixado = arqs.find((x) => /^baixando\.(mp4|mkv|webm|mov)$/i.test(x));
  if (!baixado) {
    const temVideo = async (f: string) => (await rodar("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", join(p, f)]).catch(() => ({ stdout: Buffer.from("") }))).stdout.toString().includes("video");
    const video = (await Promise.all(arqs.map(async (f) => ((await temVideo(f)) ? f : null)))).find(Boolean) ?? null;
    const audio = arqs.find((f) => f !== video && /\.(m4a|webm|opus|mp3|aac)$/i.test(f));
    if (!video) throw new Error("o link baixou só o áudio, sem o vídeo: tente de novo ou envie o arquivo da live");
    if (audio) {
      console.log("juntando o vídeo e o áudio da live");
      await rodar("ffmpeg", ["-y", "-v", "error", "-i", join(p, video), "-i", join(p, audio), "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-movflags", "+faststart", join(p, "baixando.mp4")]);
      baixado = "baixando.mp4";
    } else baixado = video;
  }
  const destino = join(p, `fonte.${baixado.split(".").pop()}`);
  renameSync(join(p, baixado), destino);
  for (const f of readdirSync(p).filter((x) => x.startsWith("baixando."))) rmSync(join(p, f), { force: true });
  gravarJ(join(p, "origem.json"), { tipo: "link", link, trecho: trecho ? [trecho[0], Number.isFinite(trecho[1]) ? trecho[1] : null] : null });
  return destino;
}

export async function duracaoDoVideo(v: string): Promise<{ duracao: number; largura: number; altura: number }> {
  const r = await rodar("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", v]);
  const j = JSON.parse(r.stdout.toString("utf8"));
  return { duracao: Number(j.format?.duration ?? 0), largura: j.streams?.[0]?.width ?? 1920, altura: j.streams?.[0]?.height ?? 1080 };
}

/** Áudio mono 16 kHz (para o Whisper e para a energia). */
export async function extrairAudio(p: string): Promise<string> {
  const f = join(p, "audio.wav");
  if (existsSync(f)) return f;
  const v = fonteDe(p);
  if (!v) throw new Error("ainda não tem o vídeo da live");
  console.log("tirando o áudio da live");
  await rodar("ffmpeg", ["-y", "-v", "error", "-i", v, "-vn", "-ac", "1", "-ar", "16000", f + ".tmp.wav"]);
  renameSync(f + ".tmp.wav", f);
  return f;
}

export async function transcreverLive(p: string) {
  const audio = await extrairAudio(p);
  const nomes = lerPedido(p).nomes.trim();
  console.log("transcrevendo a live (Whisper no seu PC; uma live de 1 h leva alguns minutos)");
  return transcrever(audio, join(p, "transcricao.json"), { prompt: nomes || undefined, aviso: (m) => console.log(m) });
}

/** Volume (RMS em dB) de cada segundo do áudio → energia.json { db: [...] }. */
export async function medirEnergia(p: string): Promise<number[]> {
  const f = join(p, "energia.json");
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8")).db;
  const audio = await extrairAudio(p);
  console.log("medindo a energia da voz, segundo a segundo");
  const r = await rodar("ffmpeg", ["-v", "error", "-i", audio, "-af", "asetnsamples=n=16000:p=0,astats=metadata=1:reset=1:measure_overall=RMS_level:measure_perchannel=none,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-", "-f", "null", "-"]);
  const db = [...r.stdout.toString("utf8").matchAll(/RMS_level=(-?[\d.]+|-inf)/g)].map((x) => (x[1] === "-inf" ? -90 : Math.max(-90, Number(x[1]))));
  writeFileSync(f, JSON.stringify({ db }));
  return db;
}

/** Nota de energia de cada segundo: quantos desvios acima da média da live (picos = grito, comemoração). */
export function picos(db: number[]): number[] {
  const vivos = db.filter((x) => x > -60);
  const media = vivos.reduce((a, b) => a + b, 0) / (vivos.length || 1);
  const desvio = Math.sqrt(vivos.reduce((a, b) => a + (b - media) ** 2, 0) / (vivos.length || 1)) || 1;
  return db.map((x) => (x - media) / desvio);
}

export function salvarInfo(p: string, info: object) {
  gravarJ(join(p, "info.json"), info);
}
