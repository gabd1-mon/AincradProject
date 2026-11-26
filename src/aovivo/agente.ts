// Agente ao vivo: assiste uma live enquanto ela acontece e faz os cortes na hora.
// Grava a live em pedaços de 1 min (yt-dlp → FFmpeg), transcreve cada pedaço assim que fecha, e de tempos em tempos a IA
// lê o que foi falado (com os picos de volume) e diz se rolou um momento que vale corte. Cada momento vira um projeto
// normal da aba Cortes (`<live>-aovivo-01`, ...) e passa pela mesma linha dos cortes: câmera, agente diretor, montagem.
// A live continua sendo gravada enquanto os cortes são montados.
import { spawn, type ChildProcess } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ferramenta, rodar } from "../ferramentas.ts";
import { pastaProjetos } from "../config.ts";
import { palavrasDe, transcrever, type Palavra } from "../fala/transcrever.ts";
import { chamarClaude, medido, type Chamador } from "../produzir/claude.ts";
import { extrairJson } from "../produzir/produzir.ts";
import { EsquemaCorte, EsquemaMomentos, EsquemaPedido, MARCA_CORTES, fonteDe, gravarJ, lerCamera, lerMomentos, mmss, raizCortes, segundos } from "../cortes/projeto.ts";
import { cameraGrande } from "../cortes/render.ts";
import { EsquemaAjustes } from "../cortes/projeto.ts";

export const raizAoVivo = () => join(pastaProjetos(), "_ao-vivo");

/** Mata um processo e tudo que ele abriu (FFmpeg, IA, etapas do corte). */
export function matarArvore(k: ChildProcess | number | null | undefined) {
  const pid = typeof k === "number" ? k : k?.pid;
  if (!pid) return;
  try {
    if (process.platform === "win32") spawn("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }).on("error", () => {});
    else process.kill(-pid, "SIGKILL");
  } catch { try { process.kill(pid, "SIGKILL"); } catch { /* já morreu */ } }
}
const RAIZ_APP = resolve(import.meta.dirname, "..", "..");

export interface OpcoesAoVivo {
  link: string;
  nome: string;
  /** nota mínima (1 a 10) para um momento virar corte */
  forca?: number;
  /** nota mínima do revisor (1 a 10) para o corte pronto ir sozinho para a postagem (padrão 8) */
  notaMinima?: number;
  /** de quantos em quantos segundos de live a IA procura momentos */
  janela?: number;
  maxClipes?: number;
  /** duração mínima de cada corte, em segundos (sem isso, o tamanho que o momento pede) */
  minDur?: number;
  brolls?: boolean;
  brollInternet?: boolean;
  musica?: "auto" | "minhas" | "nenhuma";
  nomes?: string;
  texto?: string;
  /** segundos de cada pedaço gravado */
  pedaco?: number;
  /** teste com arquivo: lê o vídeo o mais rápido possível em vez de no tempo real */
  rapido?: boolean;
  /** postar sozinho no YouTube cada corte pronto (conta da aba Uploads, quantos por dia) */
  postar?: { conta: string; porDia: number; de?: string; ate?: string; instagram?: string } | null;
}

export interface Clipe { n: number; projeto: string; titulo: string; headline: string; de: number; ate: number; forca: number; motivo: string; estado: "na fila" | "montando" | "pronto" | "erro" | "cancelado"; erro?: string; arquivo?: string; sessao?: string; etapa?: string; base?: number; /** nota final do revisor (0 = reprovado) */ nota?: number }
export interface EstadoAoVivo {
  nome: string; link: string; pid: number; inicio: string;
  estado: "conectando" | "gravando" | "terminando" | "terminou" | "parado" | "erro";
  gravado_s: number; transcrito_s: number; procurado_ate_s: number;
  clipes: Clipe[]; opcoes: OpcoesAoVivo; log: string[]; erro?: string; titulo?: string;
  /** para a prévia na tela: as últimas frases ouvidas, o volume dos últimos segundos e se a IA está olhando agora */
  fala?: { t: number; texto: string }[]; volume?: number[]; analisando?: boolean;
  /** a empolgação da live inteira (dB mais alto de cada 10 s), para a linha do tempo da tela */
  energia?: number[];
}

type Pedaco = { arquivo: string; ini: number; dur: number };

export function lerEstado(nome: string): EstadoAoVivo | null {
  const f = join(raizAoVivo(), nome, "estado.json");
  try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; }
}

/** Frases da fala: quebra em pausa (> 0,7 s), em fim de frase ou a cada 14 palavras. */
export function frases(ps: Palavra[]): { de: number; ate: number; texto: string }[] {
  const out: { de: number; ate: number; texto: string }[] = [];
  let g: Palavra[] = [];
  ps.forEach((p, i) => {
    g.push(p);
    const prox = ps[i + 1];
    if (!prox || prox.inicio - p.fim > 0.7 || /[.!?]$/.test(p.palavra.trim()) || g.length >= 14) {
      out.push({ de: g[0].inicio, ate: g.at(-1)!.fim, texto: g.map((x) => x.palavra.trim()).join(" ") });
      g = [];
    }
  });
  return out;
}

/** Os momentos novos que a IA achou viram clipes: sem repetir trecho já cortado, só os completos e fortes. */
export function filtrarMomentos<T extends { de: number; ate: number; forca: number }>(ms: T[], ja: { de: number; ate: number }[], op: { forca: number; ateOnde: number; min?: number; max?: number }) {
  const min = op.min ?? 6, max = op.max ?? 180;
  const aceitos: T[] = [];
  for (const m of [...ms].sort((a, b) => b.forca - a.forca)) {
    const de = Math.max(0, m.de - 0.5), ate = Math.min(m.ate + 1, op.ateOnde);
    if (m.forca < op.forca || ate - de < min || m.ate > op.ateOnde) continue;
    const x = { ...m, de, ate: Math.min(ate, de + max) };
    if ([...ja, ...aceitos].some((o) => x.de < o.ate - 3 && x.ate > o.de + 3)) continue;
    aceitos.push(x);
  }
  return aceitos.sort((a, b) => a.de - b.de);
}

const REGRAS = `Você é um editor de cortes que assiste uma live AO VIVO e decide, na hora, o que vira corte vertical (Shorts/Reels/TikTok).
Um bom corte tem começo, meio e fim que se entendem sozinhos: uma reação forte, uma piada, uma polêmica, uma revelação,
uma resposta boa a uma pergunta do chat, uma história curta, um momento de jogo marcante (grito/euforia nos picos de volume).
Não corte: conversa morta, leitura de nomes de quem doou, "bom dia chat", pedaços sem fim (a fala ainda está acontecendo).
Nota de 1 a 10, pelo momento em si (compare com cortes de outras lives, não com o resto desta), usando a escala inteira:
1-3 = não é corte; 4 = fraco, só se entende com muito contexto; 5 = morno, dá para postar; 6 = bom corte para o canal;
7 = muito bom: reação clara ou piada que funciona sozinha, a pessoa assiste até o fim; 8 = forte: dá vontade de mandar para alguém;
9 = excelente; 10 = vai viralizar. Não segure a nota: momento muito bom é 7 ou mais. Responda só um JSON.`;

export async function agenteAoVivo(opDadas: OpcoesAoVivo) {
  const op: OpcoesAoVivo & { forca: number; notaMinima: number; janela: number; maxClipes: number; brolls: boolean; brollInternet: boolean; musica: "auto" | "minhas" | "nenhuma"; pedaco: number } = { forca: 6, notaMinima: 8, janela: 120, maxClipes: 20, brolls: true, brollInternet: true, musica: "auto", pedaco: 60, ...(Object.fromEntries(Object.entries(opDadas).filter(([, v]) => v !== undefined)) as OpcoesAoVivo) };
  const pasta = join(raizAoVivo(), op.nome);
  const pedacos = join(pasta, "pedacos");
  mkdirSync(pedacos, { recursive: true });
  rmSync(join(pasta, "parar"), { force: true });
  rmSync(join(pasta, "exigencia.json"), { force: true }); // a exigência do formulário vale; o painel muda ela durante a live
  const chamar: Chamador = medido(pasta, chamarClaude);
  const est: EstadoAoVivo = lerEstado(op.nome) ?? { nome: op.nome, link: op.link, pid: process.pid, inicio: new Date().toISOString(), estado: "conectando", gravado_s: 0, transcrito_s: 0, procurado_ate_s: 0, clipes: [], opcoes: op, log: [] };
  // começar de novo a mesma live: o relógio da sessão nova volta a zero (os cortes de antes ficam na lista)
  Object.assign(est, { pid: process.pid, inicio: new Date().toISOString(), estado: "conectando", opcoes: op, link: op.link, gravado_s: 0, transcrito_s: 0, procurado_ate_s: 0, analisando: false, erro: undefined });
  const salvar = () => gravarJ(join(pasta, "estado.json"), est);
  const log = (m: string) => { console.log(m); est.log = [...est.log, `${new Date().toLocaleTimeString("pt-BR")} ${m}`].slice(-80); salvar(); };

  // ---------- gravação: yt-dlp manda a live para o FFmpeg, que corta em pedaços de 1 min (sem recodificar)
  const prefixo = `p${Date.now().toString(36)}_`; // cada sessão grava com um prefixo (reconectar não sobrescreve)
  const ff = ferramenta("ffmpeg");
  // o áudio pode vir de uma 2ª entrada (YouTube ao vivo manda vídeo e áudio separados)
  const seg = (audio = "0:a:0?") => ["-c", "copy", "-map", "0:v:0?", "-map", audio, "-f", "segment", "-segment_time", String(op.pedaco), "-reset_timestamps", "1", "-segment_format", "mpegts", join(pedacos, `${prefixo}%05d.ts`),
    // 2ª saída: o quadro de agora da live (o que o agente está vendo), trocado no lugar a cada meio segundo
    "-map", "0:v:0?", "-vf", "fps=2,scale=640:-2,format=yuvj420p", "-c:v", "mjpeg", "-q:v", "6", "-f", "image2", "-update", "1", "-atomic_writing", "1", "-y", join(pasta, "agora.jpg")];
  let gravador: ChildProcess;
  const arquivoLocal = !/^https?:\/\//i.test(op.link) && existsSync(op.link);
  if (arquivoLocal) {
    // teste: um vídeo do PC tocado no tempo real, como se fosse a live
    gravador = spawn(ff, ["-hide_banner", "-loglevel", "error", ...(op.rapido ? [] : ["-re"]), "-i", op.link, ...seg()], { windowsHide: true });
  } else {
    log(`conectando na live ${op.link}`);
    const yt = existsSync(join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp")) ? join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp") : "yt-dlp";
    // o yt-dlp só acha os endereços da transmissão; o FFmpeg entra direto nela, na ponta do ao vivo (o que está
    // passando agora, não o começo da live). O YouTube ao vivo manda vídeo e áudio separados: o FFmpeg junta os dois.
    const urls = await new Promise<{ urls: string[]; erro: string }>((ok) => {
      let out = "", err = "";
      const k = spawn(yt, ["-g", "-f", "bv*[height<=1080][vcodec^=avc1]+ba/bv*[height<=1080]+ba/b[height<=1080]/b", "--no-playlist", "--no-warnings", op.link], { windowsHide: true });
      k.stdout.on("data", (d) => (out += d));
      k.stderr.on("data", (d) => (err = (err + d).slice(-800)));
      k.on("error", (e) => ok({ urls: [], erro: `yt-dlp não abriu: ${e.message}` }));
      k.on("close", () => ok({ urls: out.split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s)), erro: err.trim().split("\n").pop() ?? "" }));
    });
    if (urls.urls.length) {
      const rede = (u: string) => /\.m3u8|manifest/i.test(u) ? [] : ["-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5"];
      const entradas = urls.urls.slice(0, 2).flatMap((u) => [...rede(u), "-i", u]);
      gravador = spawn(ff, ["-hide_banner", "-loglevel", "error", ...entradas, ...seg(urls.urls.length > 1 ? "1:a:0?" : "0:a:0?")], { windowsHide: true });
    } else {
      est.erro = urls.erro || "não achei a transmissão (a live já acabou ou o link está errado?)";
      log(`não consegui assistir a live: ${est.erro}`);
      gravador = spawn(ff, ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc", "-t", "0", "-f", "null", "-"], { windowsHide: true });
    }
  }
  let gravando = true;
  let erroFf = "";
  gravador.stderr!.on("data", (d) => (erroFf = (erroFf + d).slice(-800)));
  gravador.on("close", () => { gravando = false; if (erroFf.trim() && est.gravado_s < 5) log(`gravação parou: ${erroFf.trim().split("\n").pop()}`); });
  if (arquivoLocal) log(`assistindo o vídeo ${op.link} no tempo real (teste)`);

  // ---------- processamento: cada pedaço fechado é transcrito; a cada janela a IA procura momentos
  const feitos: Pedaco[] = [];
  const palavras: Palavra[] = [];
  const db: number[] = [];
  let fila = Promise.resolve();
  let parado = false;
  /** o processo da etapa do corte que está sendo montado agora (o parar mata ele) */
  let filho: ChildProcess | null = null;

  const fechados = () => {
    const todos = readdirSync(pedacos).filter((f) => f.startsWith(prefixo) && f.endsWith(".ts")).sort();
    // enquanto grava, o último ainda está sendo escrito
    return (gravando ? todos.slice(0, -1) : todos).filter((f) => !feitos.some((x) => x.arquivo === f));
  };

  const processarPedaco = async (f: string) => {
    const arq = join(pedacos, f);
    const ini = feitos.reduce((s, x) => s + x.dur, 0);
    const info = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arq]).catch(() => null);
    const dur = Number(info?.stdout.toString().trim()) || op.pedaco;
    const wav = arq.replace(/\.ts$/, ".wav");
    await rodar("ffmpeg", ["-y", "-v", "error", "-i", arq, "-vn", "-ac", "1", "-ar", "16000", wav]);
    // energia (dB de cada segundo) para achar grito/comemoração
    const r = await rodar("ffmpeg", ["-v", "error", "-i", wav, "-af", "asetnsamples=n=16000:p=0,astats=metadata=1:reset=1:measure_overall=RMS_level:measure_perchannel=none,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-", "-f", "null", "-"]);
    db.push(...[...r.stdout.toString("utf8").matchAll(/RMS_level=(-?[\d.]+|-inf)/g)].map((x) => (x[1] === "-inf" ? -90 : Math.max(-90, Number(x[1])))));
    try {
      const t = await transcrever(wav, arq.replace(/\.ts$/, ".json"), { prompt: op.nomes || undefined });
      palavras.push(...palavrasDe(t).map((w) => ({ ...w, inicio: w.inicio + ini, fim: w.fim + ini })));
    } catch (e) { log(`não consegui transcrever o minuto ${Math.round(ini / 60)}: ${(e as Error).message.slice(0, 120)}`); }
    feitos.push({ arquivo: f, ini, dur });
    rmSync(wav, { force: true });
    est.gravado_s = Math.max(est.gravado_s, ini + dur);
    est.transcrito_s = ini + dur;
    est.fala = frases(palavras.slice(-90)).slice(-6).map((f) => ({ t: Math.round(f.de), texto: f.texto }));
    est.volume = db.slice(-40).map((x) => Math.round(x));
    est.energia = Array.from({ length: Math.ceil(db.length / 10) }, (_, i) => Math.round(Math.max(...db.slice(i * 10, i * 10 + 10))));
    salvar();
  };

  const procurar = async () => {
    est.analisando = true; salvar();
    try { await procurarJa(); } finally { est.analisando = false; salvar(); }
  };
  const procurarJa = async () => {
    const fim = est.transcrito_s;
    const desde = Math.max(0, est.procurado_ate_s - 90); // volta 1,5 min: um momento pode ter começado no fim da janela anterior
    const fs_ = frases(palavras.filter((w) => w.fim > desde));
    if (!fs_.length) { est.procurado_ate_s = fim; return; }
    const vivos = db.filter((x) => x > -60), media = vivos.reduce((a, b) => a + b, 0) / (vivos.length || 1);
    const altos = db.map((x, i) => ({ i, x })).filter((y) => y.i >= desde && y.x > media + 9).map((y) => mmss(y.i));
    const ja = est.clipes.filter((c) => c.sessao === prefixo && c.ate > desde).map((c) => `${mmss(c.de)}–${mmss(c.ate)} "${c.titulo}"`);
    const r = await chamar({
      ponto: "aovivo-momentos", modelo: "sonnet", regras: REGRAS,
      tarefa: `Live: ${est.titulo ?? op.nome}. Tempos contados do começo da gravação. Já gravado até ${mmss(fim)}.${op.texto ? `\nO dono do canal pediu: ${op.texto}` : ""}

FALA (de ${mmss(desde)} a ${mmss(fim)})
${fs_.map((f) => `[${mmss(f.de)}] ${f.texto}`).join("\n")}
${altos.length ? `\nPICOS DE VOLUME (grito, empolgação): ${[...new Set(altos)].slice(0, 30).join(", ")}` : ""}
${ja.length ? `\nJÁ VIROU CORTE (não repita): ${ja.join("; ")}` : ""}

Só momentos que JÁ TERMINARAM (acabam antes de ${mmss(Math.max(0, fim - 8))}). ${op.minDur ? `Cada um com PELO MENOS ${op.minDur} s (até 3 min): comece antes, no contexto que leva ao momento (o que ele estava fazendo, a tensão subindo), e acabe quando a ideia acaba. Momento bom que não rende ${op.minDur} s com contexto não entra.` : "Cada um do tamanho que o momento pede: começa no início da ideia e acaba quando ela acaba (8 s, 30 s, 2 min — o que for), sem enrolar."}
JSON: {"momentos": [{"de": "m:ss", "ate": "m:ss", "titulo": "curto", "headline": "HEADLINE CURTA EM CAIXA ALTA", "forca": 1-10, "motivo": "por que vale"}]}`,
    });
    const j = extrairJson(r.texto);
    const brutos: { de: number; ate: number; forca: number; titulo: string; headline: string; motivo: string }[] = (Array.isArray(j.momentos) ? j.momentos : []).map((m: any) => ({ de: segundos(m.de), ate: segundos(m.ate), forca: Number(m.forca) || 0, titulo: String(m.titulo ?? "Corte ao vivo").slice(0, 80), headline: String(m.headline ?? m.titulo ?? "").toUpperCase().slice(0, 70), motivo: String(m.motivo ?? "").slice(0, 200) }))
      .filter((m: any) => Number.isFinite(m.de) && Number.isFinite(m.ate) && m.ate > m.de);
    // o que a IA viu, com nota (para a pessoa entender por que virou ou não virou corte)
    for (const b of brutos) log(`  a IA viu ${mmss(b.de)}–${mmss(b.ate)} nota ${b.forca}: ${b.titulo}`);
    // duração mínima: momento um pouco curto ganha contexto antes (começa mais cedo), sem passar do que já foi gravado
    if (op.minDur) for (const b of brutos) if (b.ate - b.de < op.minDur && b.ate - b.de >= op.minDur / 2) b.de = Math.max(0, b.ate - op.minDur - 1);
    vistos.push(...brutos);
    const aceitos = filtrarMomentos(brutos, est.clipes.filter((c) => c.sessao === prefixo), { forca: op.forca, ateOnde: fim - 4, ...(op.minDur ? { min: op.minDur } : {}) });
    est.procurado_ate_s = fim;
    virarClipes(aceitos);
    if (!aceitos.length) log(`nada que valha corte até ${mmss(fim)}`);
    salvar();
  };
  /** momentos que a IA já viu nesta sessão (com nota): baixar a exigência no meio da live corta os que agora passam */
  const vistos: { de: number; ate: number; forca: number; titulo: string; headline: string; motivo: string }[] = [];
  const virarClipes = (aceitos: typeof vistos) => {
    for (const a of aceitos) {
      if (est.clipes.length >= op.maxClipes) { log(`cheguei no limite de ${op.maxClipes} cortes`); break; }
      const m = a;
      const n = est.clipes.length + 1;
      const c: Clipe = { n, projeto: `${op.nome}-aovivo-${String(n).padStart(2, "0")}`, titulo: m.titulo, headline: m.headline, de: a.de, ate: a.ate, forca: a.forca, motivo: m.motivo, estado: "na fila", sessao: prefixo };
      est.clipes.push(c);
      log(`momento ${mmss(c.de)}–${mmss(c.ate)} (nota ${c.forca}): ${c.titulo}`);
      fila = fila.then(() => montarClipe(c)).catch(() => {});
    }
  };
  /** põe na fila de postagem o corte pronto se ele passa na nota mínima (o que já está na fila não repete) */
  const postarPronto = async (c: Clipe) => {
    if (c.estado !== "pronto" || !(op.postar?.conta || op.postar?.instagram)) return;
    try {
      const { agendarCortes } = await import("../cortes/postar.ts");
      const r = await agendarCortes(join(raizCortes(), c.projeto), c.projeto, { ...op.postar, notaMinima: op.notaMinima }, chamar);
      if (r[0]) log(`corte ${c.n} agendado (${[...new Set(r.map((x) => x.rede === "instagram" ? "Instagram" : "YouTube"))].join(" + ")}) para ${new Date(r[0].quando!).toLocaleString("pt-BR")}: ${r[0].titulo}`);
    } catch (e) { log(`não consegui agendar o corte ${c.n}: ${(e as Error).message.slice(0, 140)}`); }
  };
  // exigência e nota mínima mudadas pelo painel durante a live (arquivo exigencia.json): valem na hora, sem reiniciar
  const lerExigencia = () => {
    if (parado) return;
    let j: any;
    try { j = JSON.parse(readFileSync(join(pasta, "exigencia.json"), "utf8")); } catch { return; }
    const min = Math.round(Number(j.notaMinima));
    if (min >= 1 && min <= 10 && min !== op.notaMinima) {
      const antes = op.notaMinima;
      op.notaMinima = min; est.opcoes = { ...est.opcoes, notaMinima: min };
      log(`nota mínima para postar mudou de ${antes} para ${min}`);
      // baixou: os cortes prontos que tinham ficado de fora e agora passam vão para a fila
      if (min < antes) for (const c of est.clipes.filter((x) => x.estado === "pronto" && x.nota != null && x.nota >= min && x.nota < antes)) fila = fila.then(() => postarPronto(c)).catch(() => {});
      salvar();
    }
    const nova = Math.round(Number(j.forca));
    if (!(nova >= 1 && nova <= 10) || nova === op.forca) return;
    const antes = op.forca;
    op.forca = nova; est.opcoes = { ...est.opcoes, forca: nova };
    log(`exigência mudou de ${antes} para ${nova}`);
    if (nova < antes && vistos.length) {
      const aceitos = filtrarMomentos(vistos, est.clipes.filter((c) => c.sessao === prefixo), { forca: nova, ateOnde: est.procurado_ate_s - 4, ...(op.minDur ? { min: op.minDur } : {}) });
      if (aceitos.length) log(`com a exigência ${nova}, ${aceitos.length} momento(s) que a IA já tinha visto viram corte`);
      virarClipes(aceitos);
    }
    salvar();
  };
  const relogioExig = setInterval(lerExigencia, 2000);
  relogioExig.unref();

  // ---------- cada momento vira um projeto da aba Cortes e passa pela linha normal (câmera, diretor, montagem)
  const montarClipe = async (c: Clipe) => {
    if (parado) { c.estado = "cancelado"; salvar(); return; }
    c.estado = "montando"; salvar();
    try {
      const p = join(raizCortes(), c.projeto);
      mkdirSync(p, { recursive: true });
      writeFileSync(join(p, MARCA_CORTES), new Date().toISOString());
      // os pedaços inteiros que cobrem o momento (com margem): junta sem recodificar
      const usados = feitos.filter((x) => x.ini + x.dur > c.de - 6 && x.ini < c.ate + 4);
      const base = usados[0].ini;
      c.etapa = "analisar"; salvar();
      writeFileSync(join(p, "lista.txt"), usados.map((x) => `file '${join(pedacos, x.arquivo).replace(/\\/g, "/")}'`).join("\n"));
      await rodar("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(p, "lista.txt"), "-c", "copy", "-bsf:a", "aac_adtstoasc", "-movflags", "+faststart", join(p, "fonte.mp4")]);
      gravarJ(join(p, "pedido.json"), EsquemaPedido.parse({ link: op.link, verticais: 1, duracao_auto: true, longos: 0, moldes_verticais: ["auto"], musica: op.musica, brolls: op.brolls, broll_internet: op.brollInternet, nomes: op.nomes ?? "" }));
      writeFileSync(join(p, "titulo.txt"), c.titulo);
      const etapa = async (e: string, ...extra: string[]) => {
        c.etapa = e; salvar();
        // cada etapa num processo à parte (como a aba Cortes faz): se uma quebrar, a gravação da live segue
        await new Promise<void>((ok, falhou) => {
          if (parado) return falhou(new Error("cancelado"));
          const k = spawn(process.execPath, ["src/cli.ts", "cortes", e, "--projeto", p, ...extra], { cwd: RAIZ_APP, windowsHide: true });
          filho = k;
          k.on("exit", () => { if (filho === k) filho = null; });
          let saida = "";
          const ler = (d: Buffer) => { saida = (saida + d.toString("utf8")).slice(-2000); };
          k.stdout.on("data", ler); k.stderr.on("data", ler);
          k.on("error", falhou);
          k.on("close", (codigo) => (codigo === 0 ? ok() : falhou(new Error(`${e}: ${saida.trim().split("\n").slice(-3).join(" | ")}`))));
        });
      };
      await etapa("analisar");
      c.base = base; salvar();
      // a câmera da live é achada UMA vez, olhando os primeiros minutos gravados (até 5 min): num corte de 30 s o
      // detector erra mais (pega faixa de overlay). Depois todo corte usa a mesma caixa.
      const camLive = join(pasta, "camera.json");
      if (!existsSync(camLive)) {
        const pc = join(pasta, "camera-live");
        mkdirSync(pc, { recursive: true });
        writeFileSync(join(pc, "lista.txt"), feitos.slice(0, 5).map((x) => `file '${join(pedacos, x.arquivo).replace(/\\/g, "/")}'`).join("\n"));
        await rodar("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(pc, "lista.txt"), "-c", "copy", "-bsf:a", "aac_adtstoasc", join(pc, "fonte.mp4")]);
        const { acharCamera } = await import("../cortes/camera.ts");
        await acharCamera(pc, true).catch((e) => log(`não achei a câmera olhando a live: ${(e as Error).message.slice(0, 100)}`));
        if (existsSync(join(pc, "camera.json"))) copyFileSync(join(pc, "camera.json"), camLive);
        rmSync(join(pc, "fonte.mp4"), { force: true });
      }
      c.etapa = "camera"; salvar();
      if (existsSync(camLive)) copyFileSync(camLive, join(p, "camera.json"));
      else await etapa("camera");
      // Mas o streamer pode mudar a câmera de lugar no meio da live (ex.: do canto esquerdo para o direito, ou numa
      // cena de sorteio). Confere se a caixa tem rosto nos quadros DESTE corte; se não tiver, procura a câmera dentro
      // do próprio corte e passa a usar essa caixa nos próximos.
      const usada = lerCamera(p);
      if (usada?.caixa && !usada.manual && usada.tipo === "canto" && fonteDe(p)) {
        const { acharCamera, rostoNaCaixa } = await import("../cortes/camera.ts");
        const fr = await rostoNaCaixa(fonteDe(p)!, usada.caixa).catch(() => 1);
        if (fr < 0.5) {
          log(`a câmera mudou de lugar (rosto em ${Math.round(fr * 100)}% dos quadros do corte): procurando no corte`);
          const nova = await acharCamera(p, true).catch(() => null);
          const fr2 = nova?.caixa ? await rostoNaCaixa(fonteDe(p)!, nova.caixa).catch(() => 0) : 0;
          if (nova?.caixa && fr2 >= 0.5) { log(`câmera achada no corte: ${JSON.stringify(nova.caixa)}`); gravarJ(camLive, nova); }
          else log("não achei a câmera neste corte: confira a caixa na aba Cortes");
        }
      }
      // o molde pela câmera: pessoa grande na live = talking head; câmera no canto = streamer em cima; sem câmera = tela inteira
      const cam = lerCamera(p);
      const molde = !cam?.caixa ? "noticia" : cameraGrande(cam) || cam.tipo === "cheia" ? "talking-head" : "streamer-em-cima";
      const de = Math.max(0, c.de - base), ate = c.ate - base;
      const corte = EsquemaCorte.parse({ id: "v01", tipo: "vertical", titulo: c.titulo, headline: c.headline, categoria: "ao vivo", por_que: c.motivo, forca: c.forca, trechos: [{ de, ate, rotulo: c.titulo }], molde, ajustes: EsquemaAjustes.parse({}) });
      gravarJ(join(p, "momentos.json"), EsquemaMomentos.parse({ criado: new Date().toISOString(), cortes: [corte], avisos: [`feito ao vivo pelo agente (momento ${mmss(c.de)}–${mmss(c.ate)} da live)`] }));
      await etapa("dirigir");
      await etapa("montar");
      c.arquivo = join(p, "cortes", "v01.mp4");
      c.estado = existsSync(c.arquivo) ? "pronto" : "erro";
      log(`corte ${c.n} pronto: ${c.titulo}`);
      const rev = lerMomentos(p)?.cortes[0]?.revisao;
      if (rev) {
        const nota = rev.nota_final ?? rev.nota;
        c.nota = rev.descartado ? 0 : nota;
        log(rev.descartado ? `  revisor reprovou o corte ${c.n} (sem salvação): não vai para a postagem` : `  revisor deu nota ${nota} ao corte ${c.n} (mínima ${op.notaMinima}): ${nota >= op.notaMinima ? "vai para a postagem" : "fica fora da postagem"}`);
      }
      await postarPronto(c);
    } catch (e) {
      if (parado) { c.estado = "cancelado"; salvar(); return; }
      c.estado = "erro"; c.erro = (e as Error).message.slice(-300);
      log(`corte ${c.n} deu erro: ${c.erro.slice(0, 160)}`);
    }
    salvar();
  };

  // ---------- laço principal
  let ultimaBusca = 0;
  // a IA olha o trecho em paralelo: a transcrição dos minutos seguintes não espera a resposta dela (uma busca por vez)
  let busca: Promise<void> | null = null;
  const buscar = () => {
    if (busca) return;
    ultimaBusca = est.transcrito_s;
    busca = procurar().catch((e) => log(`a IA não conseguiu olhar o último trecho: ${(e as Error).message.slice(0, 160)}`)).finally(() => { busca = null; });
  };
  while (true) {
    if (!parado && existsSync(join(pasta, "parar"))) {
      // parar = para tudo na hora: a gravação, o corte que está sendo montado e a fila (os prontos ficam)
      parado = true;
      log("parado por você: gravação, corte em montagem e fila cancelados (os cortes prontos ficam)");
      gravador.kill("SIGINT");
      setTimeout(() => gravador.kill(), 2000);
      matarArvore(filho);
      for (const c of est.clipes) if (c.estado === "na fila" || c.estado === "montando") c.estado = "cancelado";
      salvar();
      break;
    }
    const novos = fechados();
    const gravados = readdirSync(pedacos).filter((f) => f.startsWith(prefixo) && f.endsWith(".ts")).length;
    if (gravados > 1 && (gravados - 1) * op.pedaco > est.gravado_s) { est.gravado_s = (gravados - 1) * op.pedaco; if (est.estado === "conectando") est.estado = "gravando"; salvar(); }
    for (const f of novos) {
      if (est.estado === "conectando") est.estado = "gravando";
      await processarPedaco(f);
      if (est.transcrito_s - ultimaBusca >= op.janela) buscar();
    }
    if (!gravando && !fechados().length) break;
    if (!novos.length) await new Promise((r) => setTimeout(r, 3000));
  }
  if (parado) {
    est.estado = "parado"; est.analisando = false; salvar();
    // dá um tempinho para o processo da etapa morrer e sai (a busca da IA em andamento não importa mais)
    await new Promise((r) => setTimeout(r, 1500));
    process.exit(0);
  }
  // o finzinho que sobrou sem busca
  await busca;
  if (est.transcrito_s > ultimaBusca + 20) { try { await procurar(); } catch (e) { log(`a IA não conseguiu olhar o fim: ${(e as Error).message.slice(0, 160)}`); } }
  est.estado = "terminando"; salvar();
  await fila;
  est.estado = parado ? "parado" : est.erro && !est.gravado_s ? "erro" : "terminou";
  log(`fim: ${Math.round(est.gravado_s / 60)} min assistidos, ${est.clipes.filter((c) => c.estado === "pronto").length} corte(s) prontos`);
}

