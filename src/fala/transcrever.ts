// Transcrição da narração: chama o ajudante em Python (faster-whisper, placa de vídeo se der) e devolve
// cada palavra com o tempo. Guarda o resultado ao lado, com a impressão digital do áudio: transcrever de
// novo o mesmo arquivo não gasta tempo.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { z } from "zod";
import { ferramenta } from "../ferramentas.ts";
import { sha256 } from "../medir/ficha.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const AJUDANTES = join(RAIZ, "ajudantes-py");
const CACHE = join(RAIZ, ".cache");

export const EsquemaPalavra = z.object({ palavra: z.string(), inicio: z.number(), fim: z.number(), confianca: z.number() });

export const EsquemaTranscricao = z.object({
  modelo: z.string(),
  dispositivo: z.string(),
  idioma: z.string(),
  duracao_s: z.number(),
  segundos_gastos: z.number(),
  segmentos: z.array(z.object({ inicio: z.number(), fim: z.number(), texto: z.string(), palavras: z.array(EsquemaPalavra) })),
  /** nome e impressão digital do áudio transcrito (gravados pelo lado JavaScript) */
  arquivo: z.string().optional(),
  sha256: z.string().optional(),
  prompt: z.string().nullable().optional(),
});

export type Transcricao = z.infer<typeof EsquemaTranscricao>;
export type Palavra = z.infer<typeof EsquemaPalavra>;

export function palavrasDe(t: Transcricao): Palavra[] {
  return juntarNumeros(t.segmentos.flatMap((s) => s.palavras).filter((p) => p.palavra.length > 0));
}

/** O Whisper às vezes parte número com ponto de milhar em dois ("2" + ".900"): junta de volta ("2.900"). */
export function juntarNumeros(palavras: Palavra[]): Palavra[] {
  const r: Palavra[] = [];
  for (const p of palavras) {
    const ant = r[r.length - 1];
    if (ant && /\d$/.test(ant.palavra) && /^[.,]\d/.test(p.palavra)) r[r.length - 1] = { ...ant, palavra: ant.palavra + p.palavra, fim: p.fim };
    else r.push(p);
  }
  return r;
}

export interface OpcoesTranscrever {
  modelo?: string;
  /** nomes difíceis da fala (jogadores, clubes), para o Whisper acertar a grafia */
  prompt?: string;
  dispositivo?: "auto" | "cuda" | "cpu";
  aviso?: (m: string) => void;
}

/** O uv pelo PATH ou na pasta onde o instalador dele põe. */
function uv(): string {
  const local = join(process.env.USERPROFILE ?? "", ".local", "bin", "uv.exe");
  return existsSync(local) ? local : "uv";
}

/** Transcreve `audio` para `saida` (JSON). Se já existe uma transcrição do mesmo arquivo, devolve ela. */
export async function transcrever(audioDado: string, saidaDada: string, op: OpcoesTranscrever = {}): Promise<Transcricao> {
  // o ajudante roda de dentro da pasta dele: os caminhos vão absolutos
  const audio = resolve(audioDado), saida = resolve(saidaDada);
  const digital = await sha256(audio);
  if (existsSync(saida)) {
    const velha = EsquemaTranscricao.safeParse(JSON.parse(readFileSync(saida, "utf8")));
    if (velha.success && velha.data.sha256 === digital && (velha.data.prompt ?? null) === (op.prompt ?? null)) return velha.data;
  }
  mkdirSync(join(CACHE, "hf"), { recursive: true });
  const args = ["run", "--directory", AJUDANTES, "python", "transcrever.py", audio, saida, "--modelo", op.modelo ?? "large-v3-turbo", "--dispositivo", op.dispositivo ?? "auto"];
  if (op.prompt) args.push("--prompt", op.prompt);
  op.aviso?.("transcrevendo a narração (a primeira vez baixa o modelo, ~1,6 GB)");
  await new Promise<void>((resolve, reject) => {
    const p = spawn(uv(), args, {
      windowsHide: true,
      env: { ...process.env, UV_CACHE_DIR: join(CACHE, "uv"), UV_PYTHON_INSTALL_DIR: join(CACHE, "uv-python"), HF_HOME: join(CACHE, "hf"), FFMPEG: ferramenta("ffmpeg"), PYTHONIOENCODING: "utf-8" },
    });
    let err = "";
    p.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
    p.on("error", reject);
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`transcrição falhou (${c}):\n${err.slice(-1500)}`))));
  });
  const t = EsquemaTranscricao.parse(JSON.parse(readFileSync(saida, "utf8")));
  t.sha256 = digital;
  t.arquivo = basename(audio);
  t.prompt = op.prompt ?? null;
  writeFileSync(saida, JSON.stringify(t, null, 1));
  return t;
}

/** Texto sem pontuação, minúsculo e sem acento: para comparar falas. */
export function normalizar(texto: string): string[] {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Taxa de erro de palavras (WER): trocas + faltas + sobras, dividido pelo total da referência. */
export function taxaDeErro(referencia: string, hipotese: string): number {
  const r = normalizar(referencia), h = normalizar(hipotese);
  const d = Array.from({ length: r.length + 1 }, (_, i) => Array.from({ length: h.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= r.length; i++) {
    for (let j = 1; j <= h.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
    }
  }
  return r.length ? d[r.length][h.length] / r.length : 0;
}
