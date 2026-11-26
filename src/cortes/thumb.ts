// Thumbnail dos cortes para o YouTube (Shorts: vertical 1080x1920; vídeo longo: 16:9 1280x720), no estilo dos canais de corte: um quadro do momento forte da live
// ao fundo, a câmera do streamer grande à esquerda (a reação) e 2 a 4 palavras de impacto à direita, branco e amarelo.
// Sem câmera (live só de jogo ou conversa), o quadro inteiro com o texto embaixo.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { RAIZ_APP } from "../config.ts";
import { rodar } from "../ferramentas.ts";
import { fonteDe, lerCamera, type Corte } from "./projeto.ts";

/** Quebra o texto em até 3 linhas curtas (cabe grande na capa). */
export function linhasDaCapa(texto: string, maxLetras = 11): string[] {
  const ps = texto.toUpperCase().replace(/[#*_"]/g, "").split(/\s+/).filter(Boolean).slice(0, 7);
  const out: string[] = [];
  for (const p of ps) {
    const ult = out.at(-1);
    if (ult !== undefined && (ult + " " + p).length <= maxLetras) out[out.length - 1] = `${ult} ${p}`;
    else out.push(p);
  }
  // mais de 3 linhas: junta as últimas
  while (out.length > 3) { const b = out.pop()!; out[out.length - 1] += ` ${b}`; }
  return out.length ? out : ["ASSISTA"];
}

/** Segundo da live (no vídeo do PC) que vira o fundo da capa: o meio do gancho, ou 40% do primeiro trecho. */
export function momentoDaCapa(c: Corte): number {
  if (c.gancho) return (c.gancho.de + c.gancho.ate) / 2;
  const t = c.trechos[0];
  return t ? t.de + (t.ate - t.de) * 0.4 : 0;
}

/** Faz a capa do corte e devolve o caminho (fica ao lado do vídeo: cortes/<id>.capa.jpg). */
export async function fazerThumbCorte(p: string, c: Corte, texto: string): Promise<string> {
  const fonte = fonteDe(p);
  if (!fonte) throw new Error("o vídeo da live não está no PC");
  const saida = c.arquivo ? c.arquivo.replace(/\.mp4$/, ".capa.jpg") : join(p, "cortes", `${c.id}.capa.jpg`);
  const pasta = join(dirname(saida), "tmp", `capa-${c.id}`);
  mkdirSync(pasta, { recursive: true });
  copyFileSync(join(RAIZ_APP, "graficos", "public", "fontes", "Anton-Regular.ttf"), join(pasta, "fonte.ttf"));
  const cam = lerCamera(p);
  const caixa = cam?.caixa && cam.tipo === "canto" ? cam.caixa : null;
  const filtros: string[] = [];
  let txtX0 = 40, txtW = 1200, linhas: string[];
  // Shorts: capa vertical 1080x1920 no mesmo desenho do corte (rosto em cima, jogo embaixo, palavras no meio)
  const vertical = c.tipo === "vertical";
  const cx = Math.min(0.75, Math.max(0.25, c.ajustes?.centro_x ?? 0.5));
  let yTexto = 0;
  if (vertical) {
    txtX0 = 50; txtW = 980;
    linhas = linhasDaCapa(texto, 12);
    const jogo = `crop=ih*1080/1020:ih:(iw-ih*1080/1020)*${cx.toFixed(3)}:0,scale=1080:1020,eq=saturation=1.3:contrast=1.08`;
    if (caixa) filtros.push(
      "[0:v]split[a][b]",
      `[a]crop=${caixa.w}:${caixa.h}:${caixa.x}:${caixa.y},scale=1080:900:force_original_aspect_ratio=increase,crop=1080:900,eq=saturation=1.15:contrast=1.06[cam]`,
      `[b]${jogo}[jogo]`,
      "[cam][jogo]vstack=2,drawbox=x=0:y=893:w=1080:h=14:color=0xF5A524:t=fill,drawbox=x=0:y=700:w=1080:h=420:color=black@0.35:t=fill[v0]",
    );
    else filtros.push("[0:v]crop=ih*9/16:ih:(iw-ih*9/16)*" + cx.toFixed(3) + ":0,scale=1080:1920,eq=saturation=1.3:contrast=1.08,vignette=PI/4,drawbox=x=0:y=1100:w=1080:h=520:color=black@0.4:t=fill[v0]");
    yTexto = caixa ? 960 : 1360;
  } else if (caixa) {
    // câmera cabe em 640x600: a reação grande, com borda branca (o fundo fica levemente desfocado e não compete)
    const k = Math.min(640 / caixa.w, 600 / caixa.h), cw = Math.round((caixa.w * k) / 2) * 2, ch = Math.round((caixa.h * k) / 2) * 2;
    txtX0 = 30 + cw + 16 + 36; txtW = 1280 - txtX0 - 36;
    linhas = linhasDaCapa(texto, 10);
    filtros.push(
      "[0:v]split[a][b]",
      "[a]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,gblur=sigma=5,eq=saturation=1.3:contrast=1.08:brightness=-0.05," +
        `drawbox=x=${txtX0 - 36}:y=0:w=${1280 - txtX0 + 36}:h=720:color=black@0.5:t=fill[fundo]`,
      `[b]crop=${caixa.w}:${caixa.h}:${caixa.x}:${caixa.y},scale=${cw}:${ch},eq=saturation=1.15:contrast=1.05,pad=iw+16:ih+16:8:8:color=white[cam]`,
      `[fundo][cam]overlay=30:(H-h)/2[v0]`,
    );
  } else {
    linhas = linhasDaCapa(texto, 16).slice(0, 2);
    filtros.push("[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,eq=saturation=1.3:contrast=1.08,vignette=PI/4,drawbox=x=0:y=420:w=1280:h=300:color=black@0.45:t=fill[v0]");
  }
  // tamanho da letra: o maior que deixa a linha mais longa caber na largura (Anton ~0,47 da altura por letra)
  const maior = Math.max(...linhas.map((l) => l.length));
  const fs = Math.round(Math.min(vertical ? (linhas.length === 1 ? 200 : linhas.length === 2 ? 170 : 150) : linhas.length === 1 ? 170 : linhas.length === 2 ? 140 : 118, txtW / (maior * 0.47)));
  const passo = Math.round(fs * 1.05);
  const y0 = vertical ? Math.round(yTexto - (passo * linhas.length) / 2) : caixa ? Math.round(360 - (passo * linhas.length) / 2) : Math.round(700 - passo * linhas.length);
  let ult = "v0";
  linhas.forEach((l, i) => {
    writeFileSync(join(pasta, `l${i}.txt`), l);
    const cor = i % 2 === 1 || linhas.length === 1 ? "0xFFD60A" : "white";
    filtros.push(`[${ult}]drawtext=fontfile=fonte.ttf:textfile=l${i}.txt:fontsize=${fs}:fontcolor=${cor}:borderw=${Math.max(5, Math.round(fs / 16))}:bordercolor=black:` +
      `shadowx=0:shadowy=6:shadowcolor=black@0.6:x=${txtX0}+(${txtW}-text_w)/2:y=${y0 + i * passo}[t${i}]`);
    ult = `t${i}`;
  });
  // caminhos relativos (cwd = pasta da capa): o filtro do ffmpeg não aceita o "C:" sem escapar
  await rodar("ffmpeg", ["-v", "error", "-y", "-ss", momentoDaCapa(c).toFixed(2), "-i", resolve(fonte), "-frames:v", "1",
    "-filter_complex", filtros.join(";"), "-map", `[${ult}]`, "-q:v", vertical ? "4" : "2", "capa.jpg"], { cwd: pasta });
  copyFileSync(join(pasta, "capa.jpg"), saida);
  return saida;
}

export const capaDoCorte = (c: Corte) => (c.arquivo ? c.arquivo.replace(/\.mp4$/, ".capa.jpg") : "");
export const temCapa = (c: Corte) => !!c.arquivo && existsSync(capaDoCorte(c));
