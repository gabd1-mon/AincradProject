// Acha o ffmpeg/ffprobe e roda os dois sem shell (caminhos com espaço, acento e # passam inteiros).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const cache = new Map<string, string>();

function procurarNoWinget(nome: string): string | null {
  const base = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Packages") : null;
  if (!base || !existsSync(base)) return null;
  for (const pacote of readdirSync(base).filter((p) => p.toLowerCase().includes("ffmpeg"))) {
    const raiz = join(base, pacote);
    for (const sub of readdirSync(raiz)) {
      const exe = join(raiz, sub, "bin", `${nome}.exe`);
      if (existsSync(exe)) return exe;
    }
  }
  return null;
}

/** Caminho do executável: variável de ambiente (FFMPEG / FFPROBE), PATH, ou a pasta do winget. */
export function ferramenta(nome: "ffmpeg" | "ffprobe"): string {
  const salvo = cache.get(nome);
  if (salvo) return salvo;
  const doAmbiente = process.env[nome.toUpperCase()];
  const candidatos = [doAmbiente, nome, procurarNoWinget(nome)].filter((c): c is string => !!c);
  for (const c of candidatos) {
    const r = spawnSync(c, ["-version"], { stdio: "ignore", windowsHide: true });
    if (!r.error && r.status === 0) {
      cache.set(nome, c);
      return c;
    }
  }
  throw new Error(`${nome} não encontrado. Instale com: winget install Gyan.FFmpeg`);
}

export interface Resultado {
  stdout: Buffer;
  stderr: string;
}

/** Roda e junta a saída. Falha com a última parte do stderr quando o código de saída não é 0. */
export function rodar(nome: "ffmpeg" | "ffprobe", args: string[], op: { cwd?: string } = {}): Promise<Resultado> {
  return new Promise((resolve, reject) => {
    const p = spawn(ferramenta(nome), args, { windowsHide: true, cwd: op.cwd });
    const out: Buffer[] = [];
    let err = "";
    p.stdout.on("data", (d: Buffer) => out.push(d));
    p.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
    p.on("error", reject);
    p.on("close", (codigo) => {
      if (codigo === 0) resolve({ stdout: Buffer.concat(out), stderr: err });
      else reject(new Error(`${nome} saiu com código ${codigo}:\n${err.slice(-1500)}`));
    });
  });
}

/**
 * Decodifica o vídeo em quadros RGB de tamanho fixo e entrega um por vez,
 * sem guardar o vídeo inteiro na memória.
 */
export async function* quadrosRgb(
  video: string,
  opcoes: {
    largura: number;
    altura: number;
    fps: number;
    inicio?: number;
    duracao?: number;
    /** filtro que já entrega o quadro no tamanho final (no lugar do scale simples) */
    filtroAntes?: string;
    /**
     * Pega 1 quadro a cada `cada` quadros do original (tempo exato = índice / fps do original), em vez do
     * filtro fps, que entrega o último quadro de cada intervalo (até meio intervalo atrasado).
     */
    cada?: number;
  },
): AsyncGenerator<Uint8Array> {
  const { largura, altura, fps } = opcoes;
  const tamanho = opcoes.filtroAntes ?? `scale=${largura}:${altura}:flags=area`;
  const ritmo = opcoes.cada ? `select='not(mod(n\\,${opcoes.cada}))'` : `fps=${fps}`;
  const args = ["-v", "error", "-nostdin"];
  if (opcoes.inicio) args.push("-ss", String(opcoes.inicio));
  args.push("-i", video);
  if (opcoes.duracao) args.push("-t", String(opcoes.duracao));
  args.push(
    "-an", "-sn",
    "-vf", `${ritmo},${tamanho},format=rgb24`,
    "-fps_mode", "passthrough",
    "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
  );
  const p = spawn(ferramenta("ffmpeg"), args, { windowsHide: true });
  let err = "";
  p.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
  const fim = new Promise<number | null>((resolve) => p.on("close", resolve));

  const bytes = largura * altura * 3;
  let pendente: Buffer = Buffer.alloc(0);
  for await (const pedaco of p.stdout as AsyncIterable<Buffer>) {
    pendente = pendente.length ? Buffer.concat([pendente, pedaco]) : pedaco;
    while (pendente.length >= bytes) {
      yield new Uint8Array(pendente.subarray(0, bytes));
      pendente = pendente.subarray(bytes);
    }
  }
  const codigo = await fim;
  if (codigo !== 0) throw new Error(`ffmpeg falhou ao ler quadros (${codigo}):\n${err.slice(-1500)}`);
}

/**
 * Pasta temporária no disco do projeto (D:), não no C: o Remotion copia graficos/public inteira para a pasta
 * temporária a cada render (1,3 GB por vez) e deixava as cópias no C, que encheu (37 GB). Chame antes de
 * empacotar/renderizar; quem empacota apaga a própria cópia no fim (`apagarPacote`).
 */
export function tempNoProjeto(): string {
  const pasta = join(import.meta.dirname, "..", ".cache", "tmp");
  mkdirSync(pasta, { recursive: true });
  process.env.TEMP = pasta;
  process.env.TMP = pasta;
  process.env.TMPDIR = pasta;
  return pasta;
}

/** Apaga a pasta do pacote do Remotion (cópia temporária do site do vídeo). */
export function apagarPacote(serveUrl: string): void {
  if (serveUrl && !/^https?:/.test(serveUrl) && existsSync(serveUrl)) rmSync(serveUrl, { recursive: true, force: true });
}
