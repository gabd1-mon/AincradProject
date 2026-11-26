// Jogador recortado: tira um quadro do clipe (com os logos de emissora já borrados), chama o ajudante em Python
// (rembg + BiRefNet-lite, licença MIT) e devolve um PNG sem fundo, aparado no jogador. Guarda por quadro (cache).
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { ferramenta, rodar } from "./ferramentas.ts";

const RAIZ = join(import.meta.dirname, "..");
const AJUDANTES = join(RAIZ, "ajudantes-py");
const CACHE = join(RAIZ, ".cache");

function uv(): string {
  const local = join(process.env.USERPROFILE ?? "", ".local", "bin", "uv.exe");
  return existsSync(local) ? local : "uv";
}

export interface Caixa {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Recorta o jogador do quadro `t` (s) de `clipe`. `caixa` (fração do quadro) escolhe um jogador quando há vários. */
export async function recortarQuadro(clipe: string, t: number, pasta: string, op: { logos?: Caixa[]; caixa?: Caixa; filtroLogos?: (l: Caixa[]) => string } = {}): Promise<string> {
  const chave = createHash("sha1").update(`${resolve(clipe)}|${t.toFixed(3)}|${JSON.stringify(op.logos ?? [])}|${JSON.stringify(op.caixa ?? null)}|v1`).digest("hex").slice(0, 16);
  mkdirSync(pasta, { recursive: true });
  const saida = join(pasta, `${chave}.png`);
  if (existsSync(saida)) return saida;
  const quadro = join(pasta, `${chave}_quadro.png`);
  const borrar = op.logos?.length && op.filtroLogos ? ["-filter_complex", op.filtroLogos(op.logos), "-map", "[v]"] : [];
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-ss", t.toFixed(3), "-i", clipe, ...borrar, "-frames:v", "1", quadro]);
  const args = ["run", "--directory", AJUDANTES, "python", "recortar.py", resolve(quadro), resolve(saida)];
  if (op.caixa) args.push("--caixa", [op.caixa.x, op.caixa.y, op.caixa.w, op.caixa.h].map((v) => v.toFixed(4)).join(","));
  await new Promise<void>((ok, falha) => {
    const p = spawn(uv(), args, {
      windowsHide: true,
      env: { ...process.env, UV_CACHE_DIR: join(CACHE, "uv"), UV_PYTHON_INSTALL_DIR: join(CACHE, "uv-python"), U2NET_HOME: join(RAIZ, "modelos", "rembg"), FFMPEG: ferramenta("ffmpeg"), PYTHONIOENCODING: "utf-8" },
    });
    let err = "";
    p.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
    p.on("error", falha);
    p.on("close", (c) => (c === 0 ? ok() : falha(new Error(`recorte falhou (${c}):\n${err.slice(-1200)}`))));
  });
  return saida;
}
