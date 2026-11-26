// Renderiza uma peça gráfica (vídeo ou um quadro só) com o Remotion. O clipe de fundo, se tiver, é copiado
// para graficos/public/tmp antes de empacotar (o Remotion só enxerga arquivos da pasta public).
import { copyFileSync, mkdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { apagarPacote, tempNoProjeto } from "../ferramentas.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const GRAFICOS = join(RAIZ, "graficos");

export interface PedidoGrafico {
  modelo: string;
  dados: Record<string, unknown>;
  duracao_s: number;
  /** clipe de fundo (caminho no disco) e de onde começar */
  fundo?: { arquivo: string; inicio_s: number };
  saida: string;
  /** se tiver, renderiza só este quadro como imagem */
  quadro?: number;
  aviso?: (m: string) => void;
}

/** Copia o clipe para public/tmp com nome estável (mesmo arquivo, mesmo nome) e devolve o caminho relativo. */
function publicar(arquivo: string): string {
  const s = statSync(arquivo);
  const nome = createHash("sha1").update(`${resolve(arquivo)}|${s.size}|${s.mtimeMs}`).digest("hex").slice(0, 12) + extname(arquivo);
  mkdirSync(join(GRAFICOS, "public", "tmp"), { recursive: true });
  copyFileSync(arquivo, join(GRAFICOS, "public", "tmp", nome));
  return `tmp/${nome}`;
}

export async function renderizarGrafico(p: PedidoGrafico): Promise<string> {
  const fundo = p.fundo ? { src: publicar(p.fundo.arquivo), inicio_s: p.fundo.inicio_s } : undefined;
  p.aviso?.("empacotando os gráficos");
  tempNoProjeto();
  const serveUrl = await bundle({ entryPoint: join(GRAFICOS, "index.ts"), publicDir: join(GRAFICOS, "public") });
  try {
  const inputProps = { dados: p.dados, duracao_s: p.duracao_s, ...(fundo ? { fundo } : {}) };
  // o Remotion não aceita "_" no nome da composição
  const composition = await selectComposition({ serveUrl, id: p.modelo.replace(/_/g, "-"), inputProps });
  mkdirSync(join(p.saida, ".."), { recursive: true });
  if (p.quadro !== undefined) {
    p.aviso?.(`desenhando o quadro ${p.quadro} de ${basename(p.saida)}`);
    await renderStill({ composition, serveUrl, output: p.saida, frame: p.quadro, inputProps });
  } else {
    p.aviso?.(`renderizando ${basename(p.saida)}`);
    await renderMedia({ composition, serveUrl, codec: "h264", crf: 18, outputLocation: p.saida, inputProps });
  }
  } finally {
    apagarPacote(serveUrl);
  }
  return p.saida;
}
