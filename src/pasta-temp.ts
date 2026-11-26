// Temporários dos renders (pacote do Remotion, perfil do Chrome) fora do C:, que tem pouco espaço: vão para
// SHARINGAN_TEMP ou para projetos/.temp (na máquina da pessoa, projetos aponta para o E:). Importar antes de tudo.
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { pastaProjetos } from "./config.ts";

const pasta = process.env.SHARINGAN_TEMP || join(pastaProjetos(), ".temp");
try {
  mkdirSync(pasta, { recursive: true });
  process.env.TEMP = process.env.TMP = process.env.TMPDIR = pasta;
  // sobra de render que caiu no meio: apaga o que tiver mais de 6 h
  for (const n of readdirSync(pasta)) {
    const p = join(pasta, n);
    if (Date.now() - statSync(p).mtimeMs > 6 * 3600e3) rmSync(p, { recursive: true, force: true });
  }
} catch {
  // sem a pasta, fica o temporário do sistema
}
