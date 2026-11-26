// Rotas da aba Cortes (/api/cortes/...). Os comandos pesados rodam como `node src/cli.ts cortes <etapa>` pelo mesmo
// executor dos vídeos (log, cancelar, andamento); as trocas rápidas (pedido, câmera, headline) respondem na hora.
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { spawn } from "node:child_process";
import { extname, join, resolve, sep } from "node:path";
import { chamarClaude } from "../produzir/claude.ts";
import { editarComIa, editarCorte, moldePelaIa } from "./ajustar.ts";
import { CATEGORIAS, ESTILOS_LEGENDA, LAYOUTS, SATISFATORIOS, apagarMoldeCorte, idDoNome, listarMoldesCortes, salvarMoldeCorte } from "./moldes.ts";
import { EsquemaCamera, EsquemaPedido, MARCA_CORTES, VIDEO, deslocamento, duracaoDe, fonteDe, gravarJ, lerCamera, lerJ, lerMomentos, lerPedido, raizCortes } from "./projeto.ts";
import { PASTA_SATISFATORIOS, VIDEO_SATISFATORIO, geometria, listarSatisfatorios } from "./render.ts";
import { AUDIO, PASTA_AUDIOS, caminhoDoSom, edicaoInicial, listarSons } from "./edicao.ts";
import { EsquemaAjustes, EsquemaEdicao, chavePalavra } from "./projeto.ts";
import { picos } from "./analisar.ts";
import { ferramenta, rodar } from "../ferramentas.ts";
import { PASTA_CENAS, VIDEO_CENA, apagarCena, listarCenas } from "./cenas.ts";
import { pastaMusicas, listarMusicas } from "./edicao.ts";
import { salvarConfig } from "../config.ts";
import { cenasNoVideo, enfeitesNoVideo, palavrasDaEdicao, sonsAutomaticos } from "./render.ts";
import { isAbsolute } from "node:path";
import { agendarCortes } from "./postar.ts";
import { lerContas } from "../uploads/contas.ts";
import { lerAgenda } from "../uploads/rotas.ts";
import { medido } from "../produzir/claude.ts";
import { aprenderDaEdicao, lerAjustes } from "../cerebro/cerebro.ts";

/** Download da playlist de músicas da pessoa (um por vez), com o fim do log para a tela mostrar. */
const PLAYLIST = { rodando: false, log: "", link: "" };
function baixarPlaylist(link: string) {
  mkdirSync(pastaMusicas(), { recursive: true });
  const ff = ferramenta("ffmpeg");
  const yt = existsSync(join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp")) ? join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp") : "yt-dlp";
  Object.assign(PLAYLIST, { rodando: true, log: "", link });
  const c = spawn(yt, ["-x", "--audio-format", "mp3", "--audio-quality", "5", "--yes-playlist", "--max-downloads", "40", "--no-overwrites", "--newline", ...(isAbsolute(ff) ? ["--ffmpeg-location", ff] : []), "-o", join(pastaMusicas(), "%(title).80s.%(ext)s"), link], { windowsHide: true });
  const ler = (d: Buffer) => { PLAYLIST.log = (PLAYLIST.log + d.toString("utf8")).slice(-3000); };
  c.stdout.on("data", ler); c.stderr.on("data", ler);
  c.on("error", (e) => { PLAYLIST.rodando = false; PLAYLIST.log += `\nyt-dlp não encontrado: ${e.message}`; });
  c.on("close", () => { PLAYLIST.rodando = false; });
}
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import { acharMoldeCorte } from "./moldes.ts";

const TIPO_AUDIO: Record<string, string> = { ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".aac": "audio/aac", ".ogg": "audio/ogg", ".flac": "audio/flac" };
function servirAudio(res: ServerResponse, f: string) {
  res.writeHead(200, { "content-type": TIPO_AUDIO[extname(f).toLowerCase()] ?? "application/octet-stream", "content-length": statSync(f).size, "cache-control": "max-age=3600" });
  createReadStream(f).pipe(res);
}
/** O que o editor precisa para a prévia ao vivo: onde cada pedaço da live vai na tela, no molde e com os ajustes. */
const geoDe = (p: string, molde: string, aj: unknown) => {
  const cam = lerCamera(p);
  const info = lerJ<{ largura: number; altura: number }>(join(p, "info.json"));
  return geometria(acharMoldeCorte(molde), cam, cam?.largura ?? info?.largura ?? 1920, cam?.altura ?? info?.altura ?? 1080, EsquemaAjustes.parse(aj ?? {}));
};

type Passo = { etapa: string; cmd?: string[]; fn?: () => void };
type Job = { comando: string; etapa?: string; log: string; rodando: boolean; codigo: number | null };
export interface CtxCortes {
  json: (res: ServerResponse, dado: unknown, status?: number) => void;
  corpo: (req: IncomingMessage) => Promise<any>;
  rodar: (nome: string, passos: Passo[], rotulo: string) => void;
  job: (nome: string) => Job | null;
  cancelar: (nome: string) => boolean;
  servirVideo: (req: IncomingMessage, res: ServerResponse, arquivo: string) => void;
  receberArquivo: (req: IncomingMessage, res: ServerResponse, destino: string, pronto: () => void) => void;
}

const limparNome = (s: unknown) => String(s ?? "").trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^[-_]+|-+$/g, "").slice(0, 60);
function pastaDe(nome: string) {
  const raiz = raizCortes();
  const p = resolve(raiz, nome);
  if (!nome || !p.startsWith(raiz + sep) || p.slice(raiz.length + 1).includes(sep) || !existsSync(join(p, MARCA_CORTES))) throw new Error("projeto de cortes não existe");
  return p;
}
export const projetosCortes = () => (existsSync(raizCortes()) ? readdirSync(raizCortes()).filter((n) => existsSync(join(raizCortes(), n, MARCA_CORTES))) : []);
const jobDe = (nome: string) => `cortes:${nome}`;
const mtime = (f: string) => (existsSync(f) ? statSync(f).mtimeMs : 0);

/** Arquivos que saem da live: trocar a live (outro link ou outro arquivo) apaga tudo isso. */
const DA_LIVE = ["audio.wav", "transcricao.json", "energia.json", "camera.json", "camera.jpg", "momentos.json", "info.json", "titulo.txt", "tira.jpg", "quadros"];
function limparLive(p: string) {
  for (const f of readdirSync(p).filter((x) => /^fonte\./.test(x) || /^baixando\./.test(x))) rmSync(join(p, f), { force: true });
  for (const f of DA_LIVE) rmSync(join(p, f), { force: true, recursive: true });
  rmSync(join(p, "cortes"), { recursive: true, force: true });
}

function estado(nome: string, job: (n: string) => Job | null) {
  const p = pastaDe(nome);
  const m = lerMomentos(p);
  const fonte = fonteDe(p);
  const j = job(jobDe(nome));
  const pronto = (f: string) => existsSync(join(p, f));
  const cortes = (m?.cortes ?? []).map((c) => {
    const arq = join(p, "cortes", `${c.id}.mp4`);
    const feito = !!c.arquivo && existsSync(arq) && !(j?.rodando && j.etapa === "montar" && !c.arquivo);
    return { ...c, segundos: Math.round(duracaoDe(c)), pronto: feito, versao: feito ? mtime(arq) : 0 };
  });
  return {
    nome,
    pedido: lerPedido(p),
    titulo: existsSync(join(p, "titulo.txt")) ? readFileSync(join(p, "titulo.txt"), "utf8").split("\n")[0].trim() : "",
    fonte: fonte ? { arquivo: fonte.split(/[\\/]/).pop(), mb: Math.round(statSync(fonte).size / 1e6) } : null,
    info: lerJ(join(p, "info.json")),
    // o vídeo no PC começa neste ponto da live (link baixado só numa parte); a tela mostra o relógio da live
    deslocamento: deslocamento(p),
    etapas: [
      { id: "live", nome: "Live no PC", pronto: !!fonte },
      { id: "transcricao", nome: "Transcrição da fala", pronto: pronto("transcricao.json") },
      { id: "energia", nome: "Picos de empolgação", pronto: pronto("energia.json") },
      { id: "camera", nome: "Câmera do streamer", pronto: pronto("camera.json") },
      { id: "momentos", nome: "Momentos escolhidos", pronto: !!m },
      { id: "videos", nome: "Vídeos montados", pronto: !!cortes.length && cortes.every((c) => c.pronto) },
    ],
    camera: lerCamera(p),
    cameraVersao: mtime(join(p, "camera.jpg")),
    avisos: m?.avisos ?? [],
    cortes,
    job: j,
  };
}

const cli = (p: string, etapa: string, ...extra: string[]): Passo => ({ etapa, cmd: [process.execPath, "src/cli.ts", "cortes", etapa, "--projeto", p, ...extra] });

export async function rotaCortes(req: IncomingMessage, res: ServerResponse, url: URL, nome: string | undefined, acao: string | undefined, ctx: CtxCortes) {
  const { json, corpo } = ctx;
  // ---- banco de cenas (clipes que entram quando a fala cita o que eles mostram) e músicas de fundo da pessoa
  if (nome === "_cenas" || nome === "_musicas") {
    const cenas = nome === "_cenas", pasta = cenas ? PASTA_CENAS : pastaMusicas(), tipo = cenas ? VIDEO_CENA : AUDIO;
    const listar = () => (cenas ? { lista: listarCenas() } : { lista: listarMusicas(), playlist: PLAYLIST, pasta: pastaMusicas() });
    // a pessoa liga uma pasta de músicas dela (qualquer pasta do PC)
    if (req.method === "POST" && !cenas && acao === "pasta") {
      const b = await corpo(req);
      const alvo = String(b.pasta ?? "").trim().replace(/^"|"$/g, "");
      if (alvo && (!existsSync(alvo) || !statSync(alvo).isDirectory())) return json(res, { erro: "não achei essa pasta no PC" }, 400);
      salvarConfig({ musicas: alvo || undefined });
      return json(res, listar());
    }
    if (req.method === "PUT") {
      const arq = String(url.searchParams.get("arquivo") ?? "").replace(/[\\/:*?"<>|]+/g, "_");
      if (!tipo.test(arq)) return json(res, { erro: `tipo de arquivo não aceito: ${extname(arq) || arq}` }, 400);
      mkdirSync(pasta, { recursive: true });
      return ctx.receberArquivo(req, res, join(pasta, arq), () => json(res, listar()));
    }
    if (req.method === "POST" && !cenas && acao === "playlist") {
      // baixa o áudio da playlist (ou de um vídeo) que a pessoa colou: até 40 músicas, em mp3, na pasta musicas/
      const b = await corpo(req);
      const link = String(b.link ?? "").trim();
      if (!/^https?:\/\/\S+$/i.test(link)) return json(res, { erro: "cole o link da playlist (começa com https://)" }, 400);
      if (PLAYLIST.rodando) return json(res, { erro: "já estou baixando uma playlist" }, 409);
      baixarPlaylist(link);
      return json(res, listar());
    }
    if (req.method === "DELETE" && acao) {
      const f = join(pasta, acao.replace(/[\\/]/g, ""));
      if (cenas) apagarCena(acao); else if (existsSync(f)) rmSync(f, { force: true });
      return json(res, listar());
    }
    if (acao) { const f = join(pasta, acao.replace(/[\\/]/g, "")); return existsSync(f) ? (cenas ? ctx.servirVideo(req, res, f) : servirAudio(res, f)) : json(res, { erro: "não existe" }, 404); }
    return json(res, listar());
  }
  // ---- sons do editor: efeitos e músicas do AINCRAD + os áudios da pessoa (pasta audios/)
  if (nome === "_sons") {
    if (req.method === "PUT") {
      const arq = String(url.searchParams.get("arquivo") ?? "").replace(/[\\/:*?"<>|]+/g, "_");
      if (!AUDIO.test(arq)) return json(res, { erro: `tipo de arquivo não aceito: ${extname(arq) || arq}` }, 400);
      mkdirSync(PASTA_AUDIOS, { recursive: true });
      return ctx.receberArquivo(req, res, join(PASTA_AUDIOS, arq), () => json(res, listarSons()));
    }
    if (acao) {
      const f = caminhoDoSom(acao);
      if (!f) return json(res, { erro: "som não existe" }, 404);
      if (req.method === "DELETE") { if (!acao.startsWith("meu:")) return json(res, { erro: "só dá para tirar os seus áudios" }, 400); rmSync(f, { force: true }); return json(res, listarSons()); }
      return servirAudio(res, f);
    }
    return json(res, listarSons());
  }
  // ---- banco de vídeos satisfatórios da pessoa (pasta satisfatorios/)
  if (nome === "_satisfatorios") {
    const arq = String(acao ?? url.searchParams.get("arquivo") ?? "").replace(/[\\/:*?"<>|]+/g, "_");
    if (req.method === "PUT") {
      if (!VIDEO_SATISFATORIO.test(arq)) return json(res, { erro: `tipo de arquivo não aceito: ${extname(arq) || arq}` }, 400);
      mkdirSync(PASTA_SATISFATORIOS, { recursive: true });
      return ctx.receberArquivo(req, res, join(PASTA_SATISFATORIOS, arq), () => json(res, listarSatisfatorios()));
    }
    if (arq && !listarSatisfatorios().includes(arq)) return json(res, { erro: "vídeo não existe" }, 404);
    if (req.method === "DELETE") { rmSync(join(PASTA_SATISFATORIOS, arq), { force: true }); return json(res, listarSatisfatorios()); }
    if (arq) return ctx.servirVideo(req, res, join(PASTA_SATISFATORIOS, arq));
    return json(res, listarSatisfatorios());
  }
  // ---- moldes de corte (prontos + os do canal)
  if (nome === "_moldes") {
    if (req.method === "POST") {
      const b = await corpo(req);
      if (b.ia) return json(res, await moldePelaIa(String(b.ia), b.base ? String(b.base) : undefined, chamarClaude));
      const mo = b.molde ?? {};
      return json(res, salvarMoldeCorte({ ...mo, id: idDoNome(String(mo.id || mo.nome || "")) }));
    }
    if (req.method === "DELETE") { apagarMoldeCorte(String(acao ?? "")); return json(res, { ok: true }); }
    return json(res, listarMoldesCortes());
  }
  if (!nome) {
    if (req.method === "POST") {
      const b = await corpo(req);
      const n = limparNome(b.nome);
      if (!n) return json(res, { erro: "dê um nome para a live" }, 400);
      const p = join(raizCortes(), n);
      if (existsSync(p)) return json(res, { erro: "já existe uma live com esse nome" }, 409);
      mkdirSync(p, { recursive: true });
      writeFileSync(join(p, MARCA_CORTES), new Date().toISOString());
      gravarJ(join(p, "pedido.json"), EsquemaPedido.parse({ link: String(b.link ?? "").trim() }));
      return json(res, estado(n, ctx.job));
    }
    const lista = projetosCortes().sort((a, b) => mtime(join(raizCortes(), b)) - mtime(join(raizCortes(), a))).map((n) => {
      const m = lerMomentos(join(raizCortes(), n));
      const c0 = m?.cortes[0];
      return { nome: n, cortes: m?.cortes.length ?? 0, prontos: m?.cortes.filter((c) => c.arquivo).length ?? 0, rodando: !!ctx.job(jobDe(n))?.rodando, titulo: c0?.titulo ?? "", nota: c0?.revisao?.nota_final ?? c0?.revisao?.nota ?? null, criado: m?.criado ?? null };
    });
    return json(res, {
      projetos: lista,
      moldes: listarMoldesCortes().map((m) => ({ ...m, formato: LAYOUTS[m.layout].formato, usaCamera: LAYOUTS[m.layout].usaCamera })),
      categorias: CATEGORIAS,
      layouts: Object.entries(LAYOUTS).map(([id, l]) => ({ id, ...l })),
      legendas: ESTILOS_LEGENDA,
      satisfatorios: SATISFATORIOS,
      banco: listarSatisfatorios(),
    });
  }

  const p = pastaDe(nome);
  const ocupado = () => !!ctx.job(jobDe(nome))?.rodando;
  // postar no YouTube: as contas conectadas e o que já está na fila desta live
  if (acao === "postar") {
    if (req.method === "POST") {
      const b = await corpo(req);
      try {
        const r = await agendarCortes(p, nome, { conta: String(b.conta ?? ""), ...(b.instagram ? { instagram: String(b.instagram) } : {}), porDia: Number(b.por_dia) || 3, de: String(b.de ?? "10:00"), ate: String(b.ate ?? "22:00"), privacidade: b.privacidade, ids: Array.isArray(b.ids) ? b.ids : undefined }, medido(p, chamarClaude));
        return json(res, { ok: true, agendados: r });
      } catch (e) { return json(res, { erro: (e as Error).message }, 400); }
    }
    const arquivos = new Set((lerMomentos(p)?.cortes ?? []).map((c) => c.arquivo).filter(Boolean));
    return json(res, {
      contas: lerContas().filter((c) => c.rede === "youtube").map((c) => ({ id: c.id, nome: c.nome })),
      fila: lerAgenda().filter((i) => arquivos.has(i.arquivo)).map((i) => ({ video: i.video, titulo: i.dados?.titulo, quando: i.quando, estado: i.estado, link: i.link, erro: i.erro })),
    });
  }
  if (req.method === "DELETE" && !acao) {
    if (ocupado()) return json(res, { erro: "espere terminar (ou cancele) antes de apagar" }, 409);
    rmSync(p, { recursive: true, force: true });
    return json(res, { ok: true });
  }
  if (acao === "pedido" && req.method === "PUT") {
    const b = await corpo(req);
    const antes = lerPedido(p);
    const novo = EsquemaPedido.parse({ ...antes, ...b });
    if (novo.trecho_de != null && novo.trecho_ate != null && novo.trecho_ate <= novo.trecho_de) return json(res, { erro: "o fim da parte da live tem que vir depois do começo" }, 400);
    if (novo.moldes_verticais.length === 0 && novo.verticais > 0) return json(res, { erro: "marque pelo menos um molde vertical" }, 400);
    // outro link: a live antiga sai (se ela veio de link; arquivo enviado só sai quando um novo chega)
    const origem = lerJ<{ tipo: string; link?: string }>(join(p, "origem.json"));
    // live baixada só numa parte e a pessoa pediu uma parte que não está no PC: baixa de novo
    const t = (origem as { trecho?: [number, number | null] | null } | null)?.trecho;
    const fora = !!t && origem?.tipo === "link" && ((novo.trecho_de ?? 0) < t[0] || (t[1] != null && (novo.trecho_ate ?? Infinity) > t[1]));
    if (fora || (novo.link.trim() && novo.link.trim() !== antes.link.trim() && origem?.tipo !== "arquivo")) {
      if (ocupado()) return json(res, { erro: "espere terminar antes de trocar a live" }, 409);
      limparLive(p);
    }
    // nomes difíceis mudaram: a transcrição sai de novo
    if (novo.nomes.trim() !== antes.nomes.trim()) rmSync(join(p, "transcricao.json"), { force: true });
    gravarJ(join(p, "pedido.json"), novo);
    return json(res, estado(nome, ctx.job));
  }
  if (acao === "arquivo" && req.method === "PUT") {
    const arq = (url.searchParams.get("arquivo") ?? "").replace(/[\\/:*?"<>|]+/g, "_");
    if (!VIDEO.test(arq)) return json(res, { erro: `tipo de arquivo não aceito: ${extname(arq) || arq}` }, 400);
    if (ocupado()) return json(res, { erro: "espere terminar antes de trocar a live" }, 409);
    const destino = join(p, `chegando${extname(arq).toLowerCase()}`);
    return ctx.receberArquivo(req, res, destino, () => {
      limparLive(p);
      const final = join(p, `fonte${extname(arq).toLowerCase()}`);
      renameSync(destino, final);
      gravarJ(join(p, "origem.json"), { tipo: "arquivo", arquivo: arq });
      writeFileSync(join(p, "titulo.txt"), arq.replace(/\.[^.]+$/, ""));
      json(res, estado(nome, ctx.job));
    });
  }
  if (acao === "camera") {
    if (req.method === "PUT") {
      const b = await corpo(req);
      const cam = lerCamera(p);
      if (!cam) return json(res, { erro: "a câmera ainda não foi procurada" }, 400);
      const c = b.caixa;
      const ok = c && [c.x, c.y, c.w, c.h].every((n: unknown) => Number.isFinite(Number(n)));
      const caixa = ok ? { x: Math.max(0, Math.round(c.x / 2) * 2), y: Math.max(0, Math.round(c.y / 2) * 2), w: Math.round(c.w / 2) * 2, h: Math.round(c.h / 2) * 2 } : null;
      if (caixa && (caixa.w < 40 || caixa.h < 40)) return json(res, { erro: "a caixa da câmera ficou pequena demais" }, 400);
      if (caixa) { caixa.w = Math.min(caixa.w, cam.largura - caixa.x); caixa.h = Math.min(caixa.h, cam.altura - caixa.y); }
      gravarJ(join(p, "camera.json"), EsquemaCamera.parse({ ...cam, caixa, tipo: caixa ? (caixa.w > cam.largura * 0.8 ? "cheia" : "canto") : "nenhuma", manual: true, confianca: 1 }));
      return json(res, estado(nome, ctx.job));
    }
    const f = join(p, "camera.jpg");
    if (!existsSync(f)) return json(res, { erro: "sem quadro" }, 404);
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-store" });
    return void createReadStream(f).pipe(res);
  }
  if (acao === "rodar" && req.method === "POST") {
    if (ocupado()) return json(res, { erro: "já tem algo rodando nesta live" }, 409);
    const b = await corpo(req);
    const pd = lerPedido(p);
    if (!fonteDe(p) && !pd.link.trim()) return json(res, { erro: "cole o link da live ou envie o arquivo" }, 400);
    const ids = Array.isArray(b.ids) ? b.ids.map(String).filter((x: string) => /^[\w-]+$/.test(x)) : [];
    const passos: Record<string, Passo[]> = {
      tudo: [cli(p, "baixar"), cli(p, "analisar"), cli(p, "camera"), cli(p, "escolher"), cli(p, "dirigir"), cli(p, "montar")],
      camera: [cli(p, "camera", "--forcar")],
      escolher: [cli(p, "analisar"), cli(p, "escolher"), cli(p, "dirigir"), cli(p, "montar")],
      dirigir: [cli(p, "dirigir", ...(ids.length ? ["--id", ids.join(",")] : [])), cli(p, "montar", ...(ids.length ? ["--id", ids.join(",")] : []))],
      montar: [cli(p, "montar", ...(ids.length ? ["--id", ids.join(",")] : []))],
    };
    const lista = passos[String(b.etapa)];
    if (!lista) return json(res, { erro: "etapa desconhecida" }, 400);
    // escolher de novo: os cortes antigos (e os vídeos) saem
    if (b.etapa === "tudo" || b.etapa === "escolher") { rmSync(join(p, "momentos.json"), { force: true }); rmSync(join(p, "cortes"), { recursive: true, force: true }); }
    ctx.rodar(jobDe(nome), lista, String(b.etapa));
    return json(res, estado(nome, ctx.job));
  }
  if (acao === "ajustar" && req.method === "POST") {
    if (ocupado()) return json(res, { erro: "espere terminar o que está rodando" }, 409);
    const b = await corpo(req);
    const id = String(b.id ?? "");
    if (!/^[\w-]+$/.test(id) || !lerMomentos(p)?.cortes.some((c) => c.id === id)) return json(res, { erro: "corte não existe" }, 404);
    if (!String(b.texto ?? "").trim()) return json(res, { erro: "escreva o que mudar" }, 400);
    ctx.rodar(jobDe(nome), [cli(p, "ajustar", "--id", id, "--texto", String(b.texto).slice(0, 2000))], "ajustar");
    return json(res, estado(nome, ctx.job));
  }
  if (acao === "corte" && req.method === "PUT") {
    if (ocupado()) return json(res, { erro: "espere terminar o que está rodando" }, 409);
    const b = await corpo(req);
    const c = editarCorte(p, String(b.id ?? ""), { headline: b.headline, molde: b.molde, trechos: b.trechos, ajustes: b.ajustes });
    ctx.rodar(jobDe(nome), [cli(p, "montar", "--id", c.id)], "montar");
    return json(res, estado(nome, ctx.job));
  }
  if (acao === "cancelar" && req.method === "POST") {
    if (!ctx.cancelar(jobDe(nome))) return json(res, { erro: "não tem nada rodando" }, 400);
    return json(res, estado(nome, ctx.job));
  }
  // ---- editor estilo Premiere
  if (acao === "edicao") {
    const id = String(url.searchParams.get("id") ?? (req.method === "GET" ? "" : ""));
    if (req.method === "PUT") {
      if (ocupado()) return json(res, { erro: "espere terminar o que está rodando" }, 409);
      const b = await corpo(req);
      const m = lerMomentos(p);
      const c = m?.cortes.find((x) => x.id === String(b.id ?? ""));
      if (!m || !c) return json(res, { erro: "corte não existe" }, 404);
      const r = EsquemaEdicao.safeParse(b.edicao);
      if (!r.success) return json(res, { erro: `a edição não fecha: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` }, 400);
      const dur = lerJ<{ duracao: number }>(join(p, "info.json"))?.duracao ?? Infinity;
      for (const k of r.data.clipes) { k.ate = Math.min(k.ate, dur); if (k.ate - k.de < 0.1) return json(res, { erro: "tem clipe com menos de 0,1 s: estique ou apague" }, 400); }
      if (b.molde) { acharMoldeCorte(String(b.molde)); c.molde = String(b.molde); }
      if (b.ajustes) c.ajustes = EsquemaAjustes.parse({ ...c.ajustes, ...b.ajustes });
      // o cérebro aprende com a correção à mão (só na 1ª edição do corte: o que a IA fez × o que a pessoa deixou)
      if (!c.edicao) try { aprenderDaEdicao({ trechos: c.trechos, musicaVolume: (lerPedido(p).musica ?? "auto") === "nenhuma" ? 0 : (lerAjustes().musica_volume ?? 0.1) }, r.data); } catch { /* aprender nunca derruba o salvar */ }
      c.edicao = r.data;
      // o resto do corte acompanha (a galeria e a IA leem daqui)
      c.trechos = r.data.clipes.map((k) => ({ de: k.de, ate: k.ate, rotulo: "" }));
      const hl = r.data.textos.find((x) => x.papel === "headline");
      if (hl) c.headline = hl.texto;
      delete c.arquivo;
      gravarJ(join(p, "momentos.json"), m);
      if (b.montar !== false) ctx.rodar(jobDe(nome), [cli(p, "montar", "--id", c.id)], "montar");
      return json(res, estado(nome, ctx.job));
    }
    if (req.method === "DELETE") {
      const m = lerMomentos(p);
      const c = m?.cortes.find((x) => x.id === id);
      if (!m || !c) return json(res, { erro: "corte não existe" }, 404);
      delete c.edicao; delete c.arquivo;
      gravarJ(join(p, "momentos.json"), m);
      return json(res, estado(nome, ctx.job));
    }
    const c = lerMomentos(p)?.cortes.find((x) => x.id === id);
    if (!c) return json(res, { erro: "corte não existe" }, 404);
    const geo = geoDe(p, c.molde, c.ajustes);
    const info = lerJ<{ duracao: number; largura: number; altura: number }>(join(p, "info.json"));
    return json(res, {
      corte: { id: c.id, tipo: c.tipo, titulo: c.titulo, molde: c.molde, ajustes: c.ajustes, editado: !!c.edicao },
      edicao: edicaoInicial(c, { ...geo.headline, largura: geo.largura, altura: geo.altura }, undefined,
        sonsAutomaticos(p, acharMoldeCorte(c.molde), !!c.headline.trim(), cenasNoVideo(c.cenas, c.trechos.map((t) => ({ ...t, velocidade: c.ajustes?.velocidade ?? 1 }))), Number(c.id.replace(/\D/g, "")) || 0, duracaoDe(c), c.categoria, [], c.trilha, enfeitesNoVideo(c, c.trechos.map((t) => ({ ...t, velocidade: c.ajustes?.velocidade ?? 1 }))).efeitos)
          .map((s, i) => ({ ...s, id: `auto${i}`, dur: s.dur ?? null, desde: s.desde ?? 0, fundo: !!s.fundo }))),
      geometria: geo,
      live: { duracao: info?.duracao ?? 0, largura: info?.largura ?? 1920, altura: info?.altura ?? 1080, deslocamento: deslocamento(p), tem: !!fonteDe(p) },
      sons: listarSons(),
    });
  }
  // a IA mexe na edição aberta no editor (não grava: o editor mostra e a pessoa salva quando quiser)
  if (acao === "edicao-ia" && req.method === "POST") {
    const b = await corpo(req);
    const c = lerMomentos(p)?.cortes.find((x) => x.id === String(b.id ?? ""));
    if (!c) return json(res, { erro: "corte não existe" }, 404);
    const ed = EsquemaEdicao.safeParse(b.edicao);
    if (!ed.success) return json(res, { erro: "a edição aberta não fecha" }, 400);
    try {
      const t = lerJ(join(p, "transcricao.json"), EsquemaTranscricao);
      const fala = t ? palavrasDaEdicao(palavrasDe(t), ed.data) : [];
      const geo = geoDe(p, String(b.molde ?? c.molde), b.ajustes ?? c.ajustes);
      const camadas = geo.regioes.map((g: { fonte: string; modo: string }, i: number) => `r${i} = ${g.fonte === "sat" ? "vídeo satisfatório" : g.modo === "borrado" ? "fundo borrado" : i === 0 ? "câmera/primeira região" : "jogo/segunda região"}`);
      const r2 = await editarComIa(ed.data, String(b.pedido ?? ""), { fala, sons: listarSons(), camadas, formato: geo.altura > geo.largura ? "vertical 9:16" : "horizontal 16:9", titulo: c.titulo }, medido(p, chamarClaude));
      return json(res, r2);
    } catch (er) { return json(res, { erro: (er as Error).message }, 400); }
  }
  if (acao === "geometria" && req.method === "POST") {
    const b = await corpo(req);
    return json(res, geoDe(p, String(b.molde ?? ""), b.ajustes));
  }
  // energia da voz da live inteira, resumida em barras, e os maiores picos (o Estúdio desenha e aponta setas para eles)
  // capa do corte vertical pronto (a miniatura que a montagem grava ao lado do vídeo); a tela Ao vivo mostra ao lado da live
  if (acao === "capa") {
    const id = (url.searchParams.get("id") ?? "v01").replace(/[^\w-]/g, "");
    const f = join(p, "cortes", `${id}.jpg`);
    if (!existsSync(f)) return json(res, { erro: "sem capa" }, 404);
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "max-age=60" });
    createReadStream(f).pipe(res);
    return;
  }
  // ---- imagens do show (a montagem animada): um quadro da live num momento e a tira de miniaturas da live inteira
  if (acao === "quadro" || acao === "tira") {
    const fonte = fonteDe(p);
    if (!fonte) return json(res, { erro: "a live ainda não está no PC" }, 404);
    const enviar = (f: string) => { res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "max-age=600" }); createReadStream(f).pipe(res); };
    const dur = lerJ<{ duracao: number }>(join(p, "info.json"))?.duracao ?? 0;
    if (acao === "quadro") {
      const t = Math.max(0, Math.min(Math.max(0, dur - 0.2), Number(url.searchParams.get("t") ?? 0) || 0));
      const pasta = join(p, "quadros"), f = join(pasta, `${t.toFixed(1)}.jpg`);
      if (!existsSync(f)) { mkdirSync(pasta, { recursive: true }); await rodar("ffmpeg", ["-y", "-v", "error", "-ss", t.toFixed(2), "-i", fonte, "-frames:v", "1", "-vf", "scale=960:-2", "-q:v", "4", f]); }
      return enviar(f);
    }
    const f = join(p, "tira.jpg");
    if (!existsSync(f)) {
      const n = 20, entradas = Array.from({ length: n }, (_, i) => ["-ss", ((dur || 60) * (i + 0.5) / n).toFixed(2), "-i", fonte]).flat();
      const filtro = Array.from({ length: n }, (_, i) => `[${i}:v]scale=192:108:force_original_aspect_ratio=increase,crop=192:108,setsar=1[t${i}]`).join(";") + `;${Array.from({ length: n }, (_, i) => `[t${i}]`).join("")}hstack=inputs=${n}`;
      await rodar("ffmpeg", ["-y", "-v", "error", ...entradas, "-filter_complex", filtro, "-frames:v", "1", "-q:v", "4", f]);
    }
    return enviar(f);
  }
  if (acao === "energia") {
    const db = lerJ<{ db: number[] }>(join(p, "energia.json"))?.db;
    if (!db?.length) return json(res, null);
    const z = picos(db), n = Math.min(600, z.length), passo = z.length / n;
    const barras = Array.from({ length: n }, (_, i) => { let m = -9; for (let s = Math.floor(i * passo); s < Math.floor((i + 1) * passo); s++) m = Math.max(m, z[s]); return Math.round(Math.min(1, Math.max(0, (m + 1.5) / 4.5)) * 100) / 100; });
    const longe = Math.max(20, z.length / 14), topo: { t: number; z: number }[] = [];
    for (const t of z.map((v, i) => ({ t: i, z: v })).sort((a, b) => b.z - a.z)) { if (topo.length >= 8 || t.z < 1.2) break; if (topo.every((x) => Math.abs(x.t - t.t) > longe)) topo.push(t); }
    return json(res, { dur: z.length, barras, picos: topo.sort((a, b) => a.t - b.t) });
  }
  // palavras da live num intervalo (para a faixa de legenda do editor), com a chave de cada uma
  if (acao === "palavras") {
    const de = Number(url.searchParams.get("de") ?? 0), ate = Number(url.searchParams.get("ate") ?? 0);
    const t = lerJ(join(p, "transcricao.json"), EsquemaTranscricao);
    if (!t) return json(res, []);
    return json(res, palavrasDe(t).filter((w) => w.fim >= de && w.inicio <= ate).map((w) => ({ t: w.palavra.trim(), de: w.inicio, ate: w.fim, k: chavePalavra(w.inicio) })));
  }
  // a live inteira no PC, para o editor marcar começo, fim e cortes (o player pula pelo Range)
  if (acao === "fonte") {
    const f = fonteDe(p);
    if (!f) return json(res, { erro: "a live ainda não está no PC" }, 404);
    return ctx.servirVideo(req, res, f);
  }
  if (acao === "video" || acao === "img") {
    const id = String(url.searchParams.get("id") ?? "");
    if (!/^[\w-]+$/.test(id)) return json(res, { erro: "corte inválido" }, 400);
    const f = join(p, "cortes", `${id}.${acao === "video" ? "mp4" : "jpg"}`);
    if (acao === "video") return ctx.servirVideo(req, res, f);
    if (!existsSync(f)) return json(res, { erro: "sem imagem" }, 404);
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-store" });
    return void createReadStream(f).pipe(res);
  }
  if (acao === "pasta" && req.method === "POST") {
    const id = String(url.searchParams.get("id") ?? "");
    const f = /^[\w-]+$/.test(id) ? join(p, "cortes", `${id}.mp4`) : join(p, "cortes");
    if (!existsSync(f)) return json(res, { erro: "ainda não está pronto" }, 404);
    const real = realpathSync(f);
    if (process.platform === "win32") spawn("explorer.exe", [id ? `/select,"${real}"` : `"${real}"`], { detached: true, stdio: "ignore", windowsVerbatimArguments: true }).on("error", () => {}).unref();
    else spawn("open", id ? ["-R", real] : [real], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
    return json(res, { ok: true });
  }
  return json(res, estado(nome, ctx.job));
}

