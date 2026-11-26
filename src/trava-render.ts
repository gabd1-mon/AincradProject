// Um render por vez na máquina: todos os renders dividem graficos/public/tmp (e a placa de vídeo), e dois ao mesmo
// tempo apagavam os arquivos um do outro (404 em public/tmp/<hash>.mp4). A trava é um arquivo criado de forma
// exclusiva; quem chega depois espera na fila. Trava de processo que morreu (ou com mais de 12 h) é descartada.
import { mkdirSync, openSync, readFileSync, rmSync, writeSync, closeSync } from "node:fs";
import { dirname, join } from "node:path";
import { RAIZ_APP } from "./config.ts";

export const ARQ_TRAVA = join(RAIZ_APP, "graficos", ".render.lock");
const VELHA_MS = 12 * 3600e3;

type Dono = { pid: number; desde: number; quem: string };

function vivo(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

function lerDono(arq: string): Dono | null {
  try {
    return JSON.parse(readFileSync(arq, "utf8"));
  } catch {
    return null;
  }
}

/** Tenta pegar a trava uma vez. Devolve null se pegou, ou quem está com ela. */
export function tentarTravar(quem: string, arq = ARQ_TRAVA): Dono | null {
  mkdirSync(dirname(arq), { recursive: true });
  try {
    const fd = openSync(arq, "wx");
    writeSync(fd, JSON.stringify({ pid: process.pid, desde: Date.now(), quem } satisfies Dono));
    closeSync(fd);
    return null;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  const dono = lerDono(arq);
  // trava abandonada (processo morreu, arquivo corrompido ou velho demais): descarta e tenta de novo
  if (!dono || !vivo(dono.pid) || Date.now() - dono.desde > VELHA_MS || dono.pid === process.pid) {
    rmSync(arq, { force: true });
    return tentarTravar(quem, arq);
  }
  return dono;
}

export function soltarTrava(arq = ARQ_TRAVA) {
  if (lerDono(arq)?.pid === process.pid) rmSync(arq, { force: true });
}

/** Roda fn com a trava de render; se outro render estiver rodando, espera a vez (avisando a cada minuto). */
export async function comTravaDeRender<T>(quem: string, fn: () => Promise<T>, aviso: (m: string) => void = console.error, arq = ARQ_TRAVA, intervaloMs = 3000): Promise<T> {
  let ultimoAviso = 0;
  for (;;) {
    const dono = tentarTravar(quem, arq);
    if (!dono) break;
    if (Date.now() - ultimoAviso > 60_000) {
      aviso(`na fila: esperando o render de "${dono.quem}" terminar (um render por vez)`);
      ultimoAviso = Date.now();
    }
    await new Promise((r) => setTimeout(r, intervaloMs));
  }
  const soltar = () => soltarTrava(arq);
  process.once("exit", soltar);
  try {
    return await fn();
  } finally {
    process.removeListener("exit", soltar);
    soltar();
  }
}
