// Gera os vídeos sintéticos uma vez (só os que ainda não existem).
import { existsSync, mkdirSync } from "node:fs";
import { rodar } from "../src/ferramentas.ts";
import { PASTA, TODOS } from "./videos.ts";

export default async function preparar() {
  mkdirSync(PASTA, { recursive: true });
  for (const v of TODOS) {
    if (!existsSync(v.arquivo)) await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", ...v.args]);
  }
}
