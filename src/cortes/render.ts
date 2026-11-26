// Monta cada corte com o FFmpeg (rápido mesmo numa live de horas): recorta a câmera e o jogo, empilha no molde,
// gera o vídeo satisfatório por código (sem direito autoral), queima a headline e a legenda palavra a palavra (.ass)
// e deixa o áudio em -14 LUFS. Vertical sai 1080x1920; longo sai 1920x1080, uma parte por trecho, juntadas no fim.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../ferramentas.ts";
import { EsquemaTranscricao, palavrasDe, type Palavra } from "../fala/transcrever.ts";
import { LAYOUTS, acharMoldeCorte, formatoDo, type Layout, type MoldeCorte } from "./moldes.ts";
import { chavePalavra, deslocamento, duracaoEdicao, fonteDe, gravarJ, lerCamera, lerJ, lerMomentos, mmss, pastaCortes, segundos, type Ajustes, type Camera, type Clipe, type Corte, type Edicao } from "./projeto.ts";
import { frasesDaLive } from "./escolher.ts";
import { caminhoDoSom, listarMusicas } from "./edicao.ts";
import { PASTA_CENAS } from "./cenas.ts";
import { assDaTraducao, traducaoDoCorte } from "./traducao.ts";
import { revisarCorte } from "./contexto.ts";
import { lerAjustes } from "../cerebro/cerebro.ts";
import { buscarBroll, conferirBrolls, rastrearRosto, rostoNaCamera, rostosNosTempos } from "./direcao.ts";
import { chamarClaude, medido } from "../produzir/claude.ts";
import { extrairJson } from "../produzir/produzir.ts";
import { caminhoDoMeme } from "./memes.ts";
import { climaDo, garantirBiblioteca, listarBiblioteca } from "./biblioteca.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const FONTES = join(RAIZ, "graficos", "public", "fontes");
export const PASTA_SATISFATORIOS = join(RAIZ, "satisfatorios");
export const VIDEO_SATISFATORIO = /\.(mp4|mov|webm|mkv|m4v)$/i;
/** O banco de vídeos satisfatórios da pessoa (pasta satisfatorios/, enviados pela aba Cortes). */
export const listarSatisfatorios = () => (existsSync(PASTA_SATISFATORIOS) ? readdirSync(PASTA_SATISFATORIOS).filter((f) => VIDEO_SATISFATORIO.test(f) && !f.endsWith(".parcial")).sort() : []);
type Ret = { x: number; y: number; w: number; h: number };

// ---------- encoder: placa NVIDIA se tiver, senão x264
let encoder: string[] | null = null;
async function argsEncoder(): Promise<string[]> {
  if (encoder) return encoder;
  try {
    await rodar("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=s=256x256:d=0.2", "-c:v", "h264_nvenc", "-f", "null", "-"]);
    encoder = ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "21", "-b:v", "0"];
  } catch {
    encoder = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20"];
  }
  return encoder;
}

// ---------- contas de enquadramento
const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);
/** posição em número par (pode ser 0, ao contrário de um tamanho) */
const pos = (n: number) => Math.max(0, Math.round(n / 2) * 2);
/** Recorte de R com a proporção bw/bh (preenche a caixa sem borda). `cima` puxa o recorte para o alto (rosto). */
export function cobrir(R: Ret, bw: number, bh: number, cima = 0.5): Ret {
  const a = bw / bh;
  let w = R.w, h = R.h;
  if (R.w / R.h > a) w = R.h * a; else h = R.w / a;
  return { x: pos(R.x + (R.w - w) / 2), y: pos(R.y + (R.h - h) * cima), w: par(w), h: par(h) };
}
const crop = (r: Ret) => `crop=${r.w}:${r.h}:${r.x}:${r.y}`;
/** A imagem inteira dentro da caixa (sem cortar nada) sobre ela mesma borrada; `y` = alinhamento vertical (0 topo, 1 pé). */
const conter = (ent: string, bw: number, bh: number, saida: string, y = 0.5) =>
  `[${ent}]split=2[${saida}a][${saida}b];[${saida}a]scale=${bw}:${bh}:force_original_aspect_ratio=increase,crop=${bw}:${bh},gblur=sigma=28,eq=brightness=-0.18:saturation=1.2[${saida}f];` +
  `[${saida}b]scale=${bw}:${bh}:force_original_aspect_ratio=decrease,setsar=1[${saida}c];[${saida}f][${saida}c]overlay=(W-w)/2:(H-h)*${y}[${saida}]`;

/** Fonte do vídeo satisfatório: gerado pelo FFmpeg (livre de direitos) ou um vídeo da pasta satisfatorios/. */
export function entradaSatisfatoria(tipo: string, w: number, h: number, dur: number, semente: number): string[] {
  // um vídeo escolhido do banco da pessoa
  if (tipo.startsWith("arquivo:")) {
    const f = join(PASTA_SATISFATORIOS, tipo.slice(8).replace(/[\\/]/g, ""));
    if (existsSync(f)) return ["-stream_loop", "-1", "-t", dur.toFixed(2), "-i", f];
    tipo = "pasta";
  }
  // "pasta": os vídeos do banco se revezam entre os cortes
  if (tipo === "pasta") {
    const vids = listarSatisfatorios();
    if (vids.length) return ["-stream_loop", "-1", "-t", dur.toFixed(2), "-i", join(PASTA_SATISFATORIOS, vids[semente % vids.length])];
    tipo = "gradiente";
  }
  const paletas = [["0xff2d55", "0x7b2cff", "0x00d4ff", "0x00ff9c"], ["0xffd400", "0xff6a00", "0xff2d95", "0x7b2cff"], ["0x00ffd5", "0x0066ff", "0x9d00ff", "0xff00aa"]];
  const c = paletas[semente % paletas.length];
  const fonte =
    tipo === "vida" ? `life=s=${par(w / 6)}x${par(h / 6)}:mold=14:r=30:ratio=0.13:seed=${semente}:life_color=#ff4fd8:death_color=#120a2a:mold_color=#3b1d7a,scale=${w}:${h}:flags=neighbor` :
    tipo === "fractal" ? `mandelbrot=s=${par(w / 2)}x${par(h / 2)}:r=30:start_scale=2.4:end_scale=0.6:end_pts=${Math.ceil(dur)}:outer=normalized_iteration_count,scale=${w}:${h}:flags=bicubic,hue=h=t*12` :
    `gradients=s=${w}x${h}:r=30:speed=0.012:n=4:c0=${c[0]}:c1=${c[1]}:c2=${c[2]}:c3=${c[3]}:seed=${semente}`;
  return ["-f", "lavfi", "-t", dur.toFixed(2), "-i", fonte];
}

/**
 * A caixa da câmera com o ajuste feito à mão no editor: zoom (fecha no centro da caixa) e deslocamento (fração da
 * tela). Nunca sai da tela.
 */
export function camAjustada(c: Ret, aj: Partial<Ajustes>, W: number, H: number): Ret {
  const z = Math.max(1, aj.cam_zoom ?? 1), dx = (aj.cam_dx ?? 0) * W, dy = (aj.cam_dy ?? 0) * H;
  if (z === 1 && !dx && !dy) return c;
  const w = Math.min(W, c.w / z), h = Math.min(H, c.h / z);
  const cx = c.x + c.w / 2 + dx, cy = c.y + c.h / 2 + dy;
  const x = Math.max(0, Math.min(W - w, cx - w / 2)), y = Math.max(0, Math.min(H - h, cy - h / 2));
  return { x: pos(x), y: pos(y), w: par(Math.min(w, W - pos(x))), h: par(Math.min(h, H - pos(y))) };
}

/** O layout que dá para usar com a câmera achada (sem câmera, o que precisa dela vira tela inteira). */
/** A câmera da pessoa já ocupa um bom pedaço da live (um quarto ou mais). */
export const cameraGrande = (cam: Camera | null) => !!cam?.caixa && (cam.caixa.w * cam.caixa.h) / (cam.largura * cam.altura) >= 0.25;

export function layoutPossivel(l: Layout, cam: Camera | null): Layout {
  if (!LAYOUTS[l].usaCamera) return l;
  if (!cam?.caixa) return LAYOUTS[l].formato === "16:9" ? "horizontal-tela-inteira" : "tela-inteira-fundo-borrado";
  // live que é só câmera (conversa): não tem "jogo" separado
  if (cam.tipo === "cheia" && ["cam-cima-jogo-baixo", "jogo-cima-cam-baixo", "jogo-cheio-cam-flutuando"].includes(l)) return "tela-inteira-fundo-borrado";
  if (cam.tipo === "cheia" && l === "horizontal-cam-destaque") return "horizontal-tela-inteira";
  // a pessoa já aparece grande na live (câmera ocupa um quarto da tela ou mais): webcam ampliada/flutuando por cima
  // só repetiria o rosto dela
  if (cameraGrande(cam) && l === "horizontal-cam-destaque") return "horizontal-tela-inteira";
  if (cameraGrande(cam) && l === "jogo-cheio-cam-flutuando") return "tela-inteira-fundo-borrado";
  return l;
}

export interface Montagem { filtro: string; extras: string[][]; largura: number; altura: number; headline: { an: number; x: number; y: number }; layout: Layout; metades?: { ini: number; fim: number }[];
  /** Onde o rosto está no vídeo final (y do alto da cabeça e do queixo), no tempo: a legenda nunca cai em cima dele. */
  rostos?: { t: number; topo: number; queixo: number }[];
  /** Os rostos (todos) olhados no quadro exato de cada frase da legenda: t = começo da frase no vídeo final. */
  rostosFrase?: { t: number; topo: number; queixo: number }[] }

// ---------- talking head: planos por momento (o agente diretor escolhe) e a câmera seguindo o rosto
export type Plano = "rosto" | "zoom" | "aberto" | "dividido" | "metade";
/** O que o talking head precisa além do molde: os planos no tempo do vídeo final e o rosto (centro, em px da live) no tempo. */
export interface Direcao { planos?: { ini: number; fim: number; plano: Plano }[]; rosto?: { t: number; x: number; y: number; h?: number }[] }

/** Expressão do FFmpeg que vai de um ponto a outro em linha reta (para o recorte andar junto com o rosto). */
export function exprNoTempo(pontos: { t: number; v: number }[]): string {
  const p = pontos.filter((x) => Number.isFinite(x.t) && Number.isFinite(x.v)).sort((a, b) => a.t - b.t);
  if (!p.length) return "0";
  if (p.length === 1) return String(Math.round(p[0].v));
  let e = String(Math.round(p.at(-1)!.v));
  for (let i = p.length - 2; i >= 0; i--) {
    const a = p[i], b = p[i + 1], d = Math.max(0.001, b.t - a.t);
    e = `if(lt(t\\,${b.t.toFixed(2)})\\,${Math.round(a.v)}+(${Math.round(b.v - a.v)})*(t-${a.t.toFixed(2)})/${d.toFixed(2)}\\,${e})`;
  }
  return `max(0\\,${e})`;
}
/** Os pontos do recorte: o canto da janela (w x h) para o rosto ficar no lugar certo, sem sair da câmera. */
function janelaSeguindo(rosto: Direcao["rosto"], c: Ret, w: number, h: number, alturaOlhos = 0.4) {
  const fixo = { x: pos(c.x + (c.w - w) / 2), y: pos(c.y + (c.h - h) * 0.3) };
  if (!rosto?.length) return { x: String(fixo.x), y: String(fixo.y) };
  const cx = (x: number) => Math.min(c.x + c.w - w, Math.max(c.x, x - w / 2));
  const cy = (y: number) => Math.min(c.y + c.h - h, Math.max(c.y, y - h * alturaOlhos));
  return { x: exprNoTempo(rosto.map((r) => ({ t: r.t, v: cx(r.x) }))), y: exprNoTempo(rosto.map((r) => ({ t: r.t, v: cy(r.y) }))) };
}
const quando = (ps: { ini: number; fim: number }[]) => ps.map((p) => `between(t\\,${p.ini.toFixed(2)}\\,${p.fim.toFixed(2)})`).join("+");

/** Talking head em pé: câmera grande e quadrada (seguindo o rosto) sobre ela mesma borrada; zoom, aberto e dividido por momento. */
/** A câmera um pouco para dentro (1,5% em cada borda): a borda da webcam às vezes traz um fio do overlay da live. */
const miolo = (c: Ret): Ret => { const dx = pos(c.w * 0.015), dy = pos(c.h * 0.015); return { x: c.x + dx, y: c.y + dy, w: par(c.w - 2 * dx), h: par(c.h - 2 * dy) }; };
function talkingVertical(c0: Ret, OW: number, OH: number, dir: Direcao, borda: string) {
  const c = miolo(c0);
  const Y = 400, Q = OW; // o quadrado da câmera: de 400 a 1480 (headline em cima, legenda embaixo)
  const base = cobrir(c, Q, Q, 0.3);
  const jr = janelaSeguindo(dir.rosto, c, base.w, base.h);
  const zw = par(base.w * 0.72), zh = par(base.h * 0.72), jz = janelaSeguindo(dir.rosto, c, zw, zh, 0.42);
  const ps = dir.planos ?? [];
  const de = (p: Plano) => ps.filter((x) => x.plano === p && x.fim - x.ini > 0.2);
  const zoom = de("zoom"), aberto = de("aberto"), dividido = de("dividido"), metade = de("metade");
  const n = 2 + (zoom.length ? 1 : 0) + (aberto.length ? 1 : 0) + (dividido.length ? 2 : 0) + (metade.length ? 1 : 0);
  const saidas = ["fu", "ro", ...(zoom.length ? ["zo"] : []), ...(aberto.length ? ["ab"] : []), ...(dividido.length ? ["dt", "db"] : []), ...(metade.length ? ["me"] : [])];
  const bgs = 1 + (aberto.length ? 1 : 0) + (dividido.length ? 1 : 0);
  const partes = [
    `[src]split=${n}${saidas.map((s) => `[${s}]`).join("")}`,
    `[fu]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${OW}:${OH}:force_original_aspect_ratio=increase,crop=${OW}:${OH},gblur=sigma=30,eq=brightness=-0.22:saturation=1.15${bgs > 1 ? `,split=${bgs}[bg0]${aberto.length ? "[bg1]" : ""}${dividido.length ? "[bg2]" : ""}` : "[bg0]"}`,
    `[ro]crop=${base.w}:${base.h}:${jr.x}:${jr.y},scale=${Q}:${Q},setsar=1[pr]`,
    `[bg0][pr]overlay=0:${Y}[t0]`,
  ];
  let ant = "t0";
  if (zoom.length) { partes.push(`[zo]crop=${zw}:${zh}:${jz.x}:${jz.y},scale=${Q}:${Q},setsar=1[pz]`, `[${ant}][pz]overlay=0:${Y}:enable='${quando(zoom)}'[t1]`); ant = "t1"; }
  if (aberto.length) {
    // tira o zoom: a câmera inteira num quadrado flutuante com borda (para mostrar o que ele tem na mão)
    const aw = OW - 80, ah = par(aw * (c.h / c.w));
    partes.push(`[ab]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${aw}:${ah},pad=${aw + 16}:${ah + 16}:8:8:color=${borda.replace("#", "0x")}[pa]`, `[bg1][pa]overlay=(W-w)/2:${Math.round(Y + Q / 2 - ah / 2 - 8)}[pab]`, `[${ant}][pab]overlay=0:0:enable='${quando(aberto)}'[t2]`); ant = "t2";
  }
  if (dividido.length) {
    // tela dividida: a câmera inteira em cima e o rosto de perto embaixo
    const hw = par(OW * (c.h / c.w)), meia = OH / 2, fr = cobrir(c, OW, meia, 0.3), jf = janelaSeguindo(dir.rosto, c, fr.w, fr.h);
    partes.push(`[dt]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${OW}:${hw}[pdt]`, `[db]crop=${fr.w}:${fr.h}:${jf.x}:${jf.y},scale=${OW}:${meia},setsar=1[pdb]`,
      `[bg2][pdt]overlay=0:${Math.round((meia - hw) / 2)}[pd1]`, `[pd1][pdb]overlay=0:${meia}[pdv]`, `[${ant}][pdv]overlay=0:0:enable='${quando(dividido)}'[t3]`); ant = "t3";
  }
  if (metade.length) {
    // B-roll em cima (entra depois, nas cenas) e o rosto na metade de baixo, seguindo o nariz
    const meia = OH / 2, fm = cobrir(c, OW, meia, 0.3), jm = janelaSeguindo(dir.rosto, c, fm.w, fm.h, 0.38);
    partes.push(`[me]crop=${fm.w}:${fm.h}:${jm.x}:${jm.y},scale=${OW}:${meia},setsar=1[pme]`, `[${ant}][pme]overlay=0:${meia}:enable='${quando(metade)}'[t4]`); ant = "t4";
  }
  partes.push(`[${ant}]null[v]`);
  return partes.join(";");
}
/** Talking head deitado (longo): a câmera na tela toda (seguindo o rosto), zoom por momento e a live inteira no "aberto". */
function talkingHorizontal(c0: Ret, tudo: Ret, OW: number, OH: number, dir: Direcao) {
  const c = miolo(c0);
  const base = cobrir(c, OW, OH, 0.3), jr = janelaSeguindo(dir.rosto, c, base.w, base.h);
  const zw = par(base.w * 0.75), zh = par(base.h * 0.75), jz = janelaSeguindo(dir.rosto, c, zw, zh, 0.42);
  const ps = dir.planos ?? [];
  const zoom = ps.filter((x) => x.plano === "zoom" && x.fim - x.ini > 0.2), aberto = ps.filter((x) => (x.plano === "aberto" || x.plano === "dividido") && x.fim - x.ini > 0.2);
  const n = 1 + (zoom.length ? 1 : 0) + (aberto.length ? 1 : 0);
  const partes = [`[src]split=${n}[ro]${zoom.length ? "[zo]" : ""}${aberto.length ? "[ab]" : ""}`, `[ro]crop=${base.w}:${base.h}:${jr.x}:${jr.y},scale=${OW}:${OH},setsar=1[t0]`];
  let ant = "t0";
  if (zoom.length) { partes.push(`[zo]crop=${zw}:${zh}:${jz.x}:${jz.y},scale=${OW}:${OH},setsar=1[pz]`, `[${ant}][pz]overlay=0:0:enable='${quando(zoom)}'[t1]`); ant = "t1"; }
  if (aberto.length) { partes.push(conter("ab", OW, OH, "pab").replace("[ab]split", `[ab]crop=${tudo.w}:${tudo.h}:${tudo.x}:${tudo.y},split`), `[${ant}][pab]overlay=0:0:enable='${quando(aberto)}'[t2]`); ant = "t2"; }
  partes.push(`[${ant}]null[v]`);
  return partes.join(";");
}

/** Filtro do layout: entra [0:v] (a live) e, se tiver, [1:v] (satisfatório); sai [v]. */
export function montagem(mo: MoldeCorte, cam: Camera | null, W: number, H: number, dur: number, semente = 0, aj: Partial<Ajustes> = {}, entrada = "0:v", dir: Direcao = {}): Montagem {
  const layout = layoutPossivel(mo.layout, cam);
  const vertical = LAYOUTS[layout].formato === "9:16";
  const [OW, OH] = vertical ? [1080, 1920] : [1920, 1080];
  const ht = par(OH * mo.divisao), hb = OH - ht;
  const tudo: Ret = { x: 0, y: 0, w: W, h: H };
  const c: Ret = cam?.caixa ? camAjustada(cam.caixa, aj, W, H) : tudo;
  // zoom no jogo: o recorte da tela que vale como "jogo" (1 = a tela toda)
  const z = Math.max(1, aj.zoom ?? 1);
  const jogo: Ret = z > 1 ? { w: par(W / z), h: par(H / z), x: pos((W - W / z) * (aj.centro_x ?? 0.5)), y: pos((H - H / z) * (aj.centro_y ?? 0.5)) } : tudo;
  const sat = aj.satisfatorio ?? mo.satisfatorio;
  const pre = `[${entrada}]fps=30,setsar=1[src];`;
  // layouts da tela inteira: com zoom, o recorte do jogo vira a "tela" (cada layout faz o recorte dele)
  const zoomTela = z > 1 ? `[src]${crop(jogo)}[srcz];` : "";
  const telaSrc = z > 1 ? "srcz" : "src";
  const extras: string[][] = [];
  let f = "";
  let headline = { an: 8, x: OW / 2, y: vertical ? 250 : 46 };
  switch (layout) {
    case "cam-cima-jogo-baixo":
      f = `[src]split=2[s1][s2];[s1]${crop(cobrir(c, OW, ht, 0.3))},scale=${OW}:${ht}[t];[s2]${crop(cobrir(jogo, OW, hb))},scale=${OW}:${hb}[b];[t][b]vstack[v]`;
      headline = { an: 5, x: OW / 2, y: ht };
      break;
    case "jogo-cima-cam-baixo":
      f = `[src]split=2[s1][s2];[s1]${crop(cobrir(jogo, OW, ht))},scale=${OW}:${ht}[t];[s2]${crop(cobrir(c, OW, hb, 0.3))},scale=${OW}:${hb}[b];[t][b]vstack[v]`;
      break;
    case "tela-cima-satisfatorio-baixo":
      extras.push(entradaSatisfatoria(sat, OW, hb, dur, semente));
      f = `${zoomTela}${conter(telaSrc, OW, ht, "t", 1)};[1:v]fps=30,scale=${OW}:${hb}:force_original_aspect_ratio=increase,crop=${OW}:${hb},setsar=1[b];[t][b]vstack[v]`;
      headline = { an: 2, x: OW / 2, y: Math.max(260, ht - Math.round(OW * (H / W)) - 20) };
      break;
    case "cam-cima-satisfatorio-baixo":
      extras.push(entradaSatisfatoria(sat, OW, hb, dur, semente));
      f = `[src]${crop(cobrir(c, OW, ht, 0.3))},scale=${OW}:${ht}[t];[1:v]fps=30,scale=${OW}:${hb}:force_original_aspect_ratio=increase,crop=${OW}:${hb},setsar=1[b];[t][b]vstack[v]`;
      // streamer em cima: a headline fica no meio (na divisa), nunca em cima do rosto
      headline = { an: 5, x: OW / 2, y: ht };
      break;
    case "jogo-cheio-cam-flutuando": {
      const cw = 720, ch = par(cw * (c.h / c.w));
      f = `[src]split=2[s1][s2];[s1]${crop(cobrir(jogo, OW, OH))},scale=${OW}:${OH}[fundo];[s2]${crop(c)},scale=${cw}:${ch},pad=${cw + 12}:${ch + 12}:6:6:color=${mo.borda.replace("#", "0x")}[cam];[fundo][cam]overlay=(W-w)/2:420[v]`;
      break;
    }
    case "camera-cheia":
    case "horizontal-camera-cheia":
      // talking head: a câmera grande seguindo o rosto; o agente diretor troca o plano (zoom, aberto, dividido) por momento
      // câmera parada à mão: não segue o rosto
      { const d2 = aj.cam_fixa ? { ...dir, rosto: [] } : dir;
        f = layout === "camera-cheia" ? talkingVertical(c, OW, OH, d2, mo.borda) : talkingHorizontal(c, tudo, OW, OH, d2); }
      // em pé: a headline em cima da câmera, onde não atrapalha
      if (layout === "camera-cheia") headline = { an: 2, x: OW / 2, y: 380 };
      break;
    case "tela-inteira-fundo-borrado":
      f = zoomTela + conter(telaSrc, OW, OH, "v");
      headline = { an: 2, x: OW / 2, y: Math.round(OH / 2 - (OW * H) / W / 2) - 24 };
      break;
    case "horizontal-tela-inteira":
      f = z === 1 && W / H > 1.76 && W / H < 1.79 ? `[src]scale=${OW}:${OH}[v]` : z > 1 ? `[src]${crop(jogo)},scale=${OW}:${OH}:force_original_aspect_ratio=increase,crop=${OW}:${OH}[v]` : conter("src", OW, OH, "v");
      break;
    case "horizontal-cam-destaque": {
      const cw = 620, ch = par(cw * (c.h / c.w));
      const direita = c.x + c.w / 2 > W / 2, embaixo = c.y + c.h / 2 > H / 2;
      const x = direita ? OW - cw - 12 - 30 : 30, y = embaixo ? OH - ch - 12 - 30 : 30;
      f = `[src]split=2[s1][s2];[s1]${z > 1 ? `${crop(jogo)},` : ""}scale=${OW}:${OH}:force_original_aspect_ratio=increase,crop=${OW}:${OH}[fundo];[s2]${crop(c)},scale=${cw}:${ch},pad=${cw + 12}:${ch + 12}:6:6:color=${mo.borda.replace("#", "0x")}[cam];[fundo][cam]overlay=${x}:${y}[v]`;
      if (!embaixo) headline = { an: 8, x: direita ? OW / 2 - 330 : OW / 2 + 330, y: 46 };
      break;
    }
  }
  const metades = layout === "camera-cheia" ? (dir.planos ?? []).filter((x) => x.plano === "metade").map(({ ini, fim }) => ({ ini, fim })) : [];
  const rostos = layout === "camera-cheia" && cam?.caixa ? rostosNaTela(c, OW, OH, aj.cam_fixa ? { ...dir, rosto: [] } : dir) : undefined;
  return { filtro: pre + f, extras, largura: OW, altura: OH, headline, layout, metades, rostos };
}

/**
 * O rosto no vídeo final do talking head em pé (as mesmas contas do talkingVertical): para cada ponto rastreado, onde
 * ficam o alto da cabeça e o queixo, conforme o plano daquele momento. Sem rastreio (câmera parada), uma faixa larga no
 * meio do quadrado, para a legenda ir para baixo da câmera.
 */
export function rostosNaTela(c0: Ret, OW: number, OH: number, dir: Direcao): { t: number; topo: number; queixo: number }[] {
  const c = miolo(c0), Y = 400, Q = OW;
  const base = cobrir(c, Q, Q, 0.3), zh = par(base.h * 0.72);
  const meia = OH / 2, fm = cobrir(c, OW, meia, 0.3);
  const ps = dir.planos ?? [];
  const planoEm = (t: number) => ps.find((x) => t >= x.ini && t < x.fim)?.plano ?? "rosto";
  const janela = (cy: number, h: number, olhos: number) => Math.min(c.y + c.h - h, Math.max(c.y, cy - h * olhos));
  const pts = dir.rosto?.length ? dir.rosto : [{ t: 0, x: c.x + c.w / 2, y: c.y + c.h * 0.4, h: c.h * 0.5 }];
  // os pontos de troca de plano também entram, para o desvio valer desde o começo de cada plano
  const tempos = [...new Set([...pts.map((r) => r.t), ...ps.flatMap((x) => [x.ini, x.fim])])].sort((a, b) => a - b);
  return tempos.map((t) => {
    const r = [...pts].reverse().find((x) => x.t <= t) ?? pts[0];
    const h = r.h ?? c.h * 0.45, plano = planoEm(t);
    let centro: number, alt: number;
    if (plano === "zoom") { const jy = janela(r.y, zh, 0.42), k = Q / zh; centro = Y + (r.y - jy) * k; alt = h * k; }
    else if (plano === "metade" || plano === "dividido") { const jy = janela(r.y, fm.h, 0.38), k = meia / fm.h; centro = meia + (r.y - jy) * k; alt = h * k; }
    else if (plano === "aberto") { const aw = OW - 80, ah = aw * (c.h / c.w), k = ah / c.h, topo = Y + Q / 2 - ah / 2; centro = topo + (r.y - c.y) * k; alt = h * k; }
    else { const jy = janela(r.y, base.h, 0.4), k = Q / base.h; centro = Y + (r.y - jy) * k; alt = h * k; }
    // a caixa do detector vai da testa ao queixo: o cabelo sobe um pouco mais
    return { t, topo: Math.round(centro - alt * 0.62), queixo: Math.round(centro + alt * 0.58) };
  });
}

/**
 * A mesma montagem do `montagem`, em retângulos, para a prévia ao vivo do editor desenhar no canvas: de onde sai cada
 * pedaço (live ou satisfatório) e para onde vai na tela final. "cobrir" = o recorte já tem a proporção do destino;
 * "conter" = a imagem inteira dentro do destino sobre ela mesma borrada (alinhada em `alinhar`, 0 topo e 1 pé).
 */
export interface Regiao { fonte: "live" | "sat"; src: Ret | null; dst: Ret; modo: "cobrir" | "conter" | "borrado"; alinhar?: number; borda?: string }

/**
 * Onde a legenda traduzida entra no vídeo final: em cima de onde o JOGO põe a legenda dele (perto do pé da tela do
 * jogo, ~88% da altura da live), na região que mostra o jogo. Nunca na câmera do streamer e sempre dentro da zona
 * segura do Reels (longe do topo e da barra de botões de baixo). undefined = o lugar padrão.
 */
export function yDaTraducao(mo: MoldeCorte, cam: Camera | null, W: number, H: number, aj: Partial<Ajustes> = {}): number | undefined {
  const g = geometria(mo, cam, W, H, aj);
  const cx = cam?.caixa;
  const ehCam = (r: Regiao) => !!cx && !!r.src && r.src.x + r.src.w / 2 >= cx.x && r.src.x + r.src.w / 2 <= cx.x + cx.w && r.src.y + r.src.h / 2 >= cx.y && r.src.y + r.src.h / 2 <= cx.y + cx.h;
  const jogo = g.regioes.filter((r) => r.fonte === "live" && r.src && r.modo !== "borrado" && !ehCam(r)).sort((a, b) => b.dst.w * b.dst.h - a.dst.w * a.dst.h)[0];
  if (!jogo?.src) return undefined;
  const s = jogo.src, d = jogo.dst, sy = H * 0.885;
  let y: number;
  if (jogo.modo === "conter") {
    const k = Math.min(d.w / s.w, d.h / s.h), h = s.h * k, topo = d.y + (d.h - h) * (jogo.alinhar ?? 0.5);
    y = topo + (Math.min(Math.max(sy, s.y), s.y + s.h) - s.y) * k;
  } else {
    const k = Math.max(d.w / s.w, d.h / s.h), h = s.h * k, topo = d.y + (d.h - h) / 2;
    y = topo + (sy - s.y) * k;
  }
  // dentro da área do jogo que aparece (a legenda do jogo pode ter ficado fora do recorte)
  y = Math.min(Math.max(y, d.y + 60), d.y + d.h - 24);
  // nunca em cima do streamer: se cair na câmera, sobe para o pé do jogo acima dela
  for (const c of g.regioes.filter((r) => r.fonte === "live" && ehCam(r))) {
    if (y > c.dst.y - 10 && y < c.dst.y + c.dst.h + 90) y = Math.max(d.y + 60, Math.min(y, c.dst.y - 16));
  }
  // zona segura do Reels/TikTok: nem no topo (perfil, headline) nem perto da barra de baixo
  const vertical = g.altura > g.largura;
  return Math.round(Math.min(Math.max(y, g.altura * (vertical ? 0.2 : 0.15)), g.altura * (vertical ? 0.8 : 0.92)));
}
export function geometria(mo: MoldeCorte, cam: Camera | null, W: number, H: number, aj: Partial<Ajustes> = {}) {
  const layout = layoutPossivel(mo.layout, cam);
  const vertical = LAYOUTS[layout].formato === "9:16";
  const [OW, OH] = vertical ? [1080, 1920] : [1920, 1080];
  const ht = par(OH * mo.divisao), hb = OH - ht;
  const tudo: Ret = { x: 0, y: 0, w: W, h: H };
  const c: Ret = cam?.caixa ? camAjustada(cam.caixa, aj, W, H) : tudo;
  const z = Math.max(1, aj.zoom ?? 1);
  const jogo: Ret = z > 1 ? { w: par(W / z), h: par(H / z), x: pos((W - W / z) * (aj.centro_x ?? 0.5)), y: pos((H - H / z) * (aj.centro_y ?? 0.5)) } : tudo;
  const R = (x: number, y: number, w: number, h: number): Ret => ({ x, y, w, h });
  let r: Regiao[] = [];
  switch (layout) {
    case "cam-cima-jogo-baixo": r = [{ fonte: "live", src: cobrir(c, OW, ht, 0.3), dst: R(0, 0, OW, ht), modo: "cobrir" }, { fonte: "live", src: cobrir(jogo, OW, hb), dst: R(0, ht, OW, hb), modo: "cobrir" }]; break;
    case "jogo-cima-cam-baixo": r = [{ fonte: "live", src: cobrir(jogo, OW, ht), dst: R(0, 0, OW, ht), modo: "cobrir" }, { fonte: "live", src: cobrir(c, OW, hb, 0.3), dst: R(0, ht, OW, hb), modo: "cobrir" }]; break;
    case "tela-cima-satisfatorio-baixo": r = [{ fonte: "live", src: jogo, dst: R(0, 0, OW, ht), modo: "conter", alinhar: 1 }, { fonte: "sat", src: null, dst: R(0, ht, OW, hb), modo: "cobrir" }]; break;
    case "cam-cima-satisfatorio-baixo": r = [{ fonte: "live", src: cobrir(c, OW, ht, 0.3), dst: R(0, 0, OW, ht), modo: "cobrir" }, { fonte: "sat", src: null, dst: R(0, ht, OW, hb), modo: "cobrir" }]; break;
    case "jogo-cheio-cam-flutuando": {
      const cw = 720, ch = par(cw * (c.h / c.w));
      r = [{ fonte: "live", src: cobrir(jogo, OW, OH), dst: R(0, 0, OW, OH), modo: "cobrir" }, { fonte: "live", src: c, dst: R((OW - cw - 12) / 2 + 6, 420 + 6, cw, ch), modo: "cobrir", borda: mo.borda }];
      break;
    }
    case "camera-cheia": r = [{ fonte: "live", src: c, dst: R(0, 0, OW, OH), modo: "borrado" }, { fonte: "live", src: cobrir(miolo(c), OW, OW, 0.3), dst: R(0, 400, OW, OW), modo: "cobrir" }]; break;
    case "horizontal-camera-cheia": r = [{ fonte: "live", src: cobrir(miolo(c), OW, OH, 0.3), dst: R(0, 0, OW, OH), modo: "cobrir" }]; break;
    case "tela-inteira-fundo-borrado": r = [{ fonte: "live", src: jogo, dst: R(0, 0, OW, OH), modo: "conter", alinhar: 0.5 }]; break;
    case "horizontal-tela-inteira": r = [z === 1 && !(W / H > 1.76 && W / H < 1.79) ? { fonte: "live", src: tudo, dst: R(0, 0, OW, OH), modo: "conter", alinhar: 0.5 } : { fonte: "live", src: cobrir(jogo, OW, OH), dst: R(0, 0, OW, OH), modo: "cobrir" }]; break;
    case "horizontal-cam-destaque": {
      const cw = 620, ch = par(cw * (c.h / c.w));
      const direita = c.x + c.w / 2 > W / 2, embaixo = c.y + c.h / 2 > H / 2;
      r = [{ fonte: "live", src: cobrir(jogo, OW, OH), dst: R(0, 0, OW, OH), modo: "cobrir" }, { fonte: "live", src: c, dst: R((direita ? OW - cw - 12 - 30 : 30) + 6, (embaixo ? OH - ch - 12 - 30 : 30) + 6, cw, ch), modo: "cobrir", borda: mo.borda }];
      break;
    }
  }
  const m = montagem(mo, cam, W, H, 1, 0, aj);
  return { layout, largura: OW, altura: OH, regioes: r, headline: m.headline, satisfatorio: aj.satisfatorio ?? mo.satisfatorio, legenda: mo.legenda };
}

// ---------- legenda e headline (.ass)
const corAss = (hex: string, alfa = "00") => `&H${alfa}${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toUpperCase();
const tempoAss = (s: number) => {
  const t = Math.max(0, s);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  return `${h}:${String(m).padStart(2, "0")}:${x.toFixed(2).padStart(5, "0")}`;
};
const limpo = (t: string) => t.replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();

export interface PalavraCorte { t: string; de: number; ate: number }

/** Palavras da live dentro do trecho, com o tempo do vídeo final (começa em `offset`). */
export function palavrasDoTrecho(todas: Palavra[], de: number, ate: number, offset = 0): PalavraCorte[] {
  return todas.filter((p) => p.inicio >= de - 0.05 && p.fim <= ate + 0.2 && p.inicio < ate).map((p) => ({ t: p.palavra.trim(), de: Math.max(0, p.inicio - de) + offset, ate: Math.min(ate, p.fim) - de + offset })).filter((p) => p.t);
}

/** Grupos de até `n` palavras; quebra também em pausa (> 0,6 s) e em fim de frase. */
export function agrupar(ps: PalavraCorte[], n: number): PalavraCorte[][] {
  const gs: PalavraCorte[][] = [];
  let g: PalavraCorte[] = [];
  ps.forEach((p, i) => {
    g.push(p);
    const prox = ps[i + 1];
    if (g.length >= n || !prox || prox.de - p.ate > 0.6 || /[.!?…]$/.test(p.t)) { gs.push(g); g = []; }
  });
  return gs;
}

export function gerarAss(mo: MoldeCorte, m: Montagem, palavras: PalavraCorte[], titulos: { texto: string; de: number; ate: number }[], enf: Enfeites = {}): string {
  const vertical = m.altura > m.largura;
  const k = vertical ? 1 : 0.62;
  const L = mo.legenda;
  const negrito = (f: string) => (f === "Barlow" ? -1 : 0);
  const estilo = (nome: string, fonte: string, tam: number, cor: string, contorno: string, borda: number, tipoBorda: number, sombra = 0) =>
    `Style: ${nome},${fonte},${Math.round(tam)},${corAss(cor)},${corAss(cor)},${corAss(contorno)},${corAss("#000000", "80")},${negrito(fonte)},0,0,0,100,100,0,0,${tipoBorda},${borda},${sombra},5,80,80,40,1`;
  const leg = {
    amarela: estilo("Legenda", L.fonte, 96 * k, "#FFD400", "#000000", 7 * k, 1, 3),
    "branca-contorno": estilo("Legenda", L.fonte, 90 * k, "#FFFFFF", "#000000", 7 * k, 1, 3),
    "branca-caixa": estilo("Legenda", L.fonte, 72 * k, "#FFFFFF", "#000000", 14 * k, 3, 0),
    "karaoke-verde": estilo("Legenda", L.fonte, 84 * k, "#FFFFFF", "#000000", 6 * k, 1, 2),
  }[L.estilo];
  const H = mo.headline;
  const linhas = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${m.largura}`, `PlayResY: ${m.altura}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    leg,
    estilo("Headline", H.fonte, (H.fonte === "Barlow" ? 78 : 96) * (vertical ? 1 : 0.8), H.cor, H.fundo, 20 * k, 3, 0),
    ...estilosEnfeites(k),
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const cx = m.largura / 2, cy0 = Math.round(m.altura * L.posicao);
  // com o B-roll em cima e o rosto embaixo, a legenda vai para a divisa (como nos virais)
  const yMolde = (t: number) => ((m.metades ?? []).some((x) => t >= x.ini - 0.05 && t < x.fim) ? Math.round(m.altura / 2) : cy0);
  // a legenda nunca cobre o rosto: se a altura do molde cai na cara, desce para baixo do queixo (ou sobe acima da
  // cabeça, se embaixo não couber), como um editor faria
  const tamLeg = (L.estilo === "branca-caixa" ? 72 : L.estilo === "karaoke-verde" ? 84 : 96) * k;
  /** Metade da altura da legenda: uma linha, ou duas quando o texto não cabe na largura. */
  const meiaDe = (texto: string) => { const linhas = texto.length * tamLeg * 0.5 > m.largura - 160 ? 2 : 1; return Math.round((tamLeg * 1.25 * linhas) / 2 + 12); };
  /** Os rostos na tela naquela hora: os olhados no quadro da frase (todos) e o rastreio contínuo. */
  const rostosEm = (t: number) => {
    const out: { topo: number; queixo: number }[] = [];
    const fr = m.rostosFrase ?? [];
    if (fr.length) { const tt = fr.filter((x) => x.t <= t + 0.02).reduce((a, x) => Math.max(a, x.t), -1); out.push(...fr.filter((x) => x.t === tt && x.topo >= 0)); }
    if (m.rostos?.length) { const r = [...m.rostos].reverse().find((x) => x.t <= t + 0.05) ?? m.rostos[0]; if (r.topo >= 0) out.push(r); }
    return out;
  };
  // a legenda nunca cobre um rosto: tenta a altura do molde; se cai em algum rosto, vai para baixo do queixo, depois para
  // cima da cabeça, sempre dentro da tela e longe da headline, como um editor faria
  const yDa = (t: number, texto = "") => {
    const y = yMolde(t), meia = meiaDe(texto), rs = rostosEm(t);
    const livre = (yy: number) => rs.every((r) => yy + meia < r.topo || yy - meia > r.queixo);
    const dentro = (yy: number) => yy - meia > m.headline.y + 30 && yy + meia < m.altura - 100;
    if (!rs.length || livre(y)) return y;
    const opcoes = [...rs.map((r) => r.queixo + meia + 20).sort((a, b) => a - b), ...rs.map((r) => r.topo - meia - 20).sort((a, b) => b - a), m.altura - 100 - meia];
    return opcoes.find((yy) => dentro(yy) && livre(yy)) ?? opcoes.find((yy) => livre(yy) && yy - meia > 0 && yy + meia < m.altura) ?? m.altura - 100 - meia;
  };
  const caixa = (t: string) => (L.caixa_alta ? t.toUpperCase() : t);
  if (L.mostrar && palavras.length) {
    const n = L.estilo === "branca-caixa" || L.estilo === "karaoke-verde" ? 3 : 2;
    const gs = agrupar(palavras, n);
    gs.forEach((g, i) => {
      const fim = Math.min(gs[i + 1]?.[0].de ?? Infinity, g.at(-1)!.ate + 0.5);
      if (L.estilo === "karaoke-verde") {
        g.forEach((p, j) => {
          const ate = j + 1 < g.length ? g[j + 1].de : fim;
          const texto = g.map((x, q) => (q === j ? `{\\c${corAss("#3BFF6B")}\\fscx108\\fscy108}${limpo(caixa(x.t))}{\\c${corAss("#FFFFFF")}\\fscx100\\fscy100}` : limpo(caixa(x.t)))).join(" ");
          linhas.push(`Dialogue: 0,${tempoAss(p.de)},${tempoAss(Math.max(ate, p.de + 0.05))},Legenda,,0,0,0,,{\\an5\\pos(${cx},${yDa(g[0].de, g.map((x) => x.t).join(" "))})}${texto}`);
        });
      } else {
        // entrada com um pulinho (escala 80% → 100% em 80 ms)
        linhas.push(`Dialogue: 0,${tempoAss(g[0].de)},${tempoAss(Math.max(fim, g[0].de + 0.1))},Legenda,,0,0,0,,{\\an5\\pos(${cx},${yDa(g[0].de, g.map((p) => p.t).join(" "))})\\fscx80\\fscy80\\t(0,80,\\fscx100\\fscy100)}${limpo(caixa(g.map((p) => p.t).join(" ")))}`);
      }
    });
  }
  if (H.mostrar) for (const t of titulos.filter((x) => x.texto.trim())) {
    linhas.push(`Dialogue: 1,${tempoAss(t.de)},${tempoAss(t.ate)},Headline,,0,0,0,,{\\an${m.headline.an}\\pos(${m.headline.x},${m.headline.y})\\fad(120,150)}${limpo(t.texto.toUpperCase())}`);
  }
  linhas.push(...eventosEnfeites(enf, m));
  return linhas.join("\n") + "\n";
}

// ---------- motions que ilustram a fala e o balão da pergunta do chat (no .ass, animados, sem programa de fora)
export interface Enfeites { motions?: { ini: number; fim: number; tipo: "numero" | "destaque" | "meme"; texto: string; sub: string }[]; baloes?: { ini: number; fim: number; texto: string; autor: string }[]; efeitos?: { arquivo: string; ini: number; volume: number; dur?: number }[] }
const estilosEnfeites = (k: number) => [
  `Style: Numero,Anton,${Math.round(170 * k)},${corAss("#FFD400")},${corAss("#FFD400")},${corAss("#000000")},${corAss("#000000", "60")},0,0,0,0,100,100,0,0,1,${Math.round(10 * k)},${Math.round(5 * k)},5,40,40,40,1`,
  `Style: NumeroSub,Barlow,${Math.round(56 * k)},${corAss("#FFFFFF")},${corAss("#FFFFFF")},${corAss("#000000")},${corAss("#000000", "60")},-1,0,0,0,100,100,0,0,1,${Math.round(6 * k)},0,5,40,40,40,1`,
  `Style: Destaque,Anton,${Math.round(100 * k)},${corAss("#FFFFFF")},${corAss("#FFFFFF")},${corAss("#EB1D20")},${corAss("#000000", "80")},0,0,0,0,100,100,0,0,3,${Math.round(18 * k)},0,5,40,40,40,1`,
  `Style: Balao,Barlow,${Math.round(52 * k)},${corAss("#111111")},${corAss("#111111")},${corAss("#FFFFFF")},${corAss("#000000", "80")},-1,0,0,0,100,100,0,0,1,0,0,5,40,40,40,1`,
  `Style: BalaoFundo,Barlow,20,${corAss("#FFFFFF")},${corAss("#FFFFFF")},${corAss("#000000", "B0")},${corAss("#000000", "90")},0,0,0,0,100,100,0,0,1,${Math.round(3 * k)},${Math.round(8 * k)},7,0,0,0,1`,
  `Style: Meme,Anton,${Math.round(92 * k)},${corAss("#FFFFFF")},${corAss("#FFFFFF")},${corAss("#000000")},${corAss("#000000", "40")},0,0,0,0,100,100,1,0,1,${Math.round(9 * k)},${Math.round(4 * k)},5,40,40,40,1`,
  `Style: BalaoChip,Anton,${Math.round(40 * k)},${corAss("#FFFFFF")},${corAss("#FFFFFF")},${corAss("#7B2CFF")},${corAss("#000000", "80")},0,0,0,0,100,100,0,0,3,${Math.round(10 * k)},0,5,40,40,40,1`,
];
/** Quebra o texto em linhas de até `n` letras (no máximo `max` linhas, com reticências se sobrar). */
export function quebrar(texto: string, n: number, max = 3): string[] {
  const linhas: string[] = [];
  let l = "";
  for (const w of texto.split(/\s+/).filter(Boolean)) {
    if (l && (l + " " + w).length > n) { linhas.push(l); l = w; } else l = l ? `${l} ${w}` : w;
  }
  if (l) linhas.push(l);
  if (linhas.length > max) { const r = linhas.slice(0, max); r[max - 1] = r[max - 1].replace(/\s*\S*$/, "") + "…"; return r; }
  return linhas;
}
/** Retângulo de cantos redondos no desenho do .ass (\\p1), de 0,0 a w,h. */
const retRedondo = (w: number, h: number, r: number) =>
  `m ${r} 0 l ${w - r} 0 b ${w} 0 ${w} 0 ${w} ${r} l ${w} ${h - r} b ${w} ${h} ${w} ${h} ${w - r} ${h} l ${r} ${h} b 0 ${h} 0 ${h} 0 ${h - r} l 0 ${r} b 0 0 0 0 ${r} 0`;
export function eventosEnfeites(enf: Enfeites, m: Montagem): string[] {
  const vertical = m.altura > m.largura, k = vertical ? 1 : 0.62;
  const out: string[] = [];
  // em pé: a faixa livre embaixo da câmera; deitado: em cima, no meio
  const cx = Math.round(m.largura / 2), yZona = Math.round(vertical ? m.altura * 0.855 : m.altura * 0.2);
  const pop = "\\fscx40\\fscy40\\t(0,120,\\fscx112\\fscy112)\\t(120,220,\\fscx100\\fscy100)";
  for (const mo of enf.motions ?? []) {
    const a = tempoAss(mo.ini), b = tempoAss(mo.fim);
    if (mo.tipo === "meme") {
      // legenda de meme: branca com contorno, no meio da tela, entra com tremidinha (sem tarja, como nos virais)
      const linhas = quebrar(limpo(mo.texto), vertical ? 18 : 30, 3);
      const treme = "\\t(0,60,\\frz-4)\\t(60,120,\\frz3)\\t(120,180,\\frz-1)";
      out.push(`Dialogue: 3,${a},${b},Meme,,0,0,0,,{\\an5\\pos(${cx},${Math.round(m.altura * (!vertical ? 0.18 : m.layout === "camera-cheia" ? 0.3 : 0.5))})\\fscx70\\fscy70\\t(0,90,\\fscx108\\fscy108)\\t(90,170,\\fscx100\\fscy100)${treme}\\fad(0,140)}${linhas.join("\\N")}`);
    } else if (mo.tipo === "numero") {
      out.push(`Dialogue: 3,${a},${b},Numero,,0,0,0,,{\\an5\\pos(${cx},${yZona - Math.round(30 * k)})\\frz-3${pop}\\fad(0,160)}${limpo(mo.texto)}`);
      if (mo.sub.trim()) out.push(`Dialogue: 3,${a},${b},NumeroSub,,0,0,0,,{\\an5\\pos(${cx},${yZona + Math.round(85 * k)})\\fad(200,160)}${limpo(mo.sub)}`);
    } else {
      out.push(`Dialogue: 3,${a},${b},Destaque,,0,0,0,,{\\an5\\pos(${cx},${yZona})\\frz4${pop}\\fad(0,160)}${limpo(mo.texto)}`);
    }
  }
  for (const ba of enf.baloes ?? []) {
    const a = tempoAss(ba.ini), b = tempoAss(ba.fim);
    const linhas = quebrar(limpo(ba.texto), vertical ? 30 : 40);
    const tam = 52 * k, w = Math.round(Math.min(m.largura - 80 * k, Math.max(...linhas.map((l) => l.length)) * tam * 0.5 + 90 * k)), h = Math.round(linhas.length * tam * 1.18 + 60 * k);
    const y = vertical ? yZona : Math.round(m.altura * 0.24), x0 = cx - Math.round(w / 2), y0 = y - Math.round(h / 2);
    const entra = "\\fad(120,150)";
    out.push(`Dialogue: 3,${a},${b},BalaoFundo,,0,0,0,,{\\an7\\pos(${x0},${y0})${entra}\\p1}${retRedondo(w, h, Math.round(28 * k))}{\\p0}`);
    out.push(`Dialogue: 4,${a},${b},Balao,,0,0,0,,{\\an5\\pos(${cx},${y})${entra}}${linhas.join("\\N")}`);
    const chip = ba.autor.trim() ? `@${limpo(ba.autor).replace(/^@/, "")} PERGUNTOU` : "PERGUNTA DO CHAT";
    out.push(`Dialogue: 5,${a},${b},BalaoChip,,0,0,0,,{\\an1\\pos(${x0 + Math.round(20 * k)},${y0 + Math.round(14 * k)})\\frz2${entra}}${chip}`);
  }
  return out;
}

// ---------- render
function prepararPasta(p: string) {
  const d = pastaCortes(p);
  mkdirSync(join(d, "tmp"), { recursive: true });
  mkdirSync(join(d, "fontes"), { recursive: true });
  for (const f of ["Anton-Regular.ttf", "BebasNeue-Regular.ttf", "Barlow-Bold.ttf"]) {
    if (existsSync(join(FONTES, f)) && !existsSync(join(d, "fontes", f))) copyFileSync(join(FONTES, f), join(d, "fontes", f));
  }
  return d;
}

/** Pedaços da live, colados na ordem, como o filtro do FFmpeg: entra [0:v][0:a] (a live a partir de `base`), sai [cv][ca]. */
export function filtroPecas(pecas: { de: number; ate: number }[], base: number, velocidade = 1): string {
  const k = pecas.length;
  const t = (x: number) => (x - base).toFixed(3);
  const vel = velocidade !== 1 ? `,setpts=PTS/${velocidade}` : "";
  const atempo = velocidade !== 1 ? `,atempo=${velocidade}` : "";
  if (k === 1) return `[0:v]trim=start=${t(pecas[0].de)}:end=${t(pecas[0].ate)},setpts=PTS-STARTPTS${vel}[cv];[0:a]atrim=start=${t(pecas[0].de)}:end=${t(pecas[0].ate)},asetpts=PTS-STARTPTS${atempo}[ca]`;
  const vs = pecas.map((_, i) => `[pv${i}]`).join(""), as = pecas.map((_, i) => `[pa${i}]`).join("");
  return [
    `[0:v]split=${k}${vs}`, `[0:a]asplit=${k}${as}`,
    ...pecas.map((x, i) => `[pv${i}]trim=start=${t(x.de)}:end=${t(x.ate)},setpts=PTS-STARTPTS[qv${i}];[pa${i}]atrim=start=${t(x.de)}:end=${t(x.ate)},asetpts=PTS-STARTPTS[qa${i}]`),
    `${pecas.map((_, i) => `[qv${i}][qa${i}]`).join("")}concat=n=${k}:v=1:a=1[cv0][ca0]`,
    `[cv0]null${vel}[cv]`, `[ca0]anull${atempo}[ca]`,
  ].join(";");
}

/** As palavras de cada pedaço no tempo do vídeo final (pedaços colados e ritmo aplicado). */
export function palavrasDasPecas(todas: Palavra[], pecas: { de: number; ate: number }[], velocidade = 1): PalavraCorte[] {
  let offset = 0;
  return pecas.flatMap((x) => {
    const ps = palavrasDoTrecho(todas, x.de, x.ate, offset);
    offset += x.ate - x.de;
    return ps;
  }).map((w) => ({ ...w, de: w.de / velocidade, ate: w.ate / velocidade }));
}

/**
 * Monta pedaços da live (um ou vários, colados) num molde, com os ajustes da pessoa (ritmo, volume, zoom, elementos).
 * Caminhos relativos à pasta cortes/ (o filtro .ass não aceita "D:").
 */
// ---------- som: música de fundo e efeitos
type SomExtra = { arquivo: string; ini: number; dur?: number | null; volume: number; fundo?: boolean; desde?: number };
/**
 * Mistura os sons extras com a fala [principal]: cada efeito entra no tempo dele; a música de fundo ("fundo") toca o vídeo
 * todo em loop e abaixa sozinha quando tem fala (sidechain). Sai [ao].
 */
export function mixarAudios(principal: string, itens: SomExtra[], idx0: number, dur: number, caminho: (id: string) => string | null = caminhoDoSom) {
  const ok = itens.map((a) => ({ a, f: caminho(a.arquivo) })).filter((x) => { if (!x.f) console.log(`som não encontrado, ficou de fora: ${x.a.arquivo}`); return !!x.f; });
  const fimAudio = `afade=t=in:st=0:d=0.15,afade=t=out:st=${Math.max(0, dur - 0.6).toFixed(2)}:d=0.6`;
  if (!ok.length) return { filtro: `[${principal}]${fimAudio}[ao]`, entradas: [] as string[][] };
  // só a primeira música de fundo abaixa com a fala (o sidechain usa a fala uma vez)
  const fundo = ok.findIndex((x) => x.a.fundo);
  const partes: string[] = [];
  let voz = principal;
  if (fundo >= 0) { partes.push(`[${principal}]asplit=2[vz][sc]`); voz = "vz"; }
  const rotulos = ok.map(({ a }, i) => {
    // cada som toca do ponto "desde" do arquivo e nunca passa do fim do vídeo
    const desde = Math.max(0, a.desde ?? 0), resta = Math.max(0.1, dur - a.ini);
    const base = `[${idx0 + i}:a]aresample=48000,aformat=channel_layouts=stereo${desde ? `,atrim=start=${desde.toFixed(3)},asetpts=PTS-STARTPTS` : ""}`;
    if (i === fundo) {
      const d = Math.max(0.1, Math.min(a.dur ?? resta, resta));
      partes.push(`${base},atrim=0:${d.toFixed(3)},volume=${a.volume.toFixed(2)},afade=t=in:st=0:d=0.8,afade=t=out:st=${Math.max(0, d - 1.2).toFixed(2)}:d=1.2,adelay=${Math.round(a.ini * 1000)}:all=1[mu${i}]`);
      partes.push(`[mu${i}][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[x${i}]`);
    } else partes.push(`${base},atrim=0:${Math.min(a.dur ?? resta, resta).toFixed(3)},volume=${a.volume.toFixed(2)},adelay=${Math.round(a.ini * 1000)}:all=1[x${i}]`);
    return `[x${i}]`;
  });
  return {
    filtro: `${partes.join(";")};[${voz}]${rotulos.join("")}amix=inputs=${ok.length + 1}:normalize=0:duration=first,alimiter=limit=0.95,${fimAudio}[ao]`,
    entradas: ok.map(({ a, f }) => (a.fundo ? ["-stream_loop", "-1", "-i", f!] : ["-i", f!])),
  };
}

/** Trilha que combina com o momento (as do AINCRAD, feitas por código, sem direito autoral). */
const TRILHA_DO_TIPO: Record<string, string> = { euforia: "epico", vitoria: "epico", tiroteio: "epico", raiva: "suspense", susto: "suspense", morte: "suspense", tristeza: "emocional", polemica: "informativo", chat: "informativo", engracado: "informativo" };

/** A música e os efeitos que a montagem automática põe: escolha do pedido (AINCRAD, minhas músicas ou nenhuma). */
export function sonsAutomaticos(p: string, mo: MoldeCorte, temHeadline: boolean, cenas: { ini: number }[], semente: number, dur: number, categoria = "", pops: { ini: number }[] = [], trilha?: string, piadas: { arquivo: string; ini: number; volume: number; dur?: number }[] = []): SomExtra[] {
  const pd = lerJ<{ musica?: string; efeitos?: boolean }>(join(p, "pedido.json")) ?? {};
  const out: SomExtra[] = [];
  const musica = pd.musica ?? "auto";
  if (musica !== "nenhuma") {
    const minhas = listarMusicas();
    // "auto": uma música do clima do vídeo, da biblioteca sem direito autoral do YouTube; "minhas": a pasta da pessoa
    const doClima = listarBiblioteca(climaDo(trilha, categoria));
    const qualquer = doClima.length ? doClima : listarBiblioteca();
    const arq = musica === "minhas" && minhas.length ? `musica:${minhas[semente % minhas.length]}` : qualquer.length ? qualquer[semente % qualquer.length].id : null;
    if (!arq) console.log("sem música de fundo: a biblioteca do YouTube ainda está vazia (sem internet?)");
    // bem baixinha: é só fundo (e ainda abaixa sozinha quando tem fala)
    // o cérebro pode ter aprendido outro volume com as edições da pessoa (ajustes.json, com desfazer)
    if (arq) out.push({ arquivo: arq, ini: 0, dur: null, volume: lerAjustes().musica_volume ?? 0.1, fundo: true });
  }
  if (pd.efeitos !== false) {
    if (temHeadline && mo.headline.mostrar) out.push({ arquivo: "som:impacto.wav", ini: 0.05, volume: 0.7 });
    // whoosh na entrada de cada B-roll (meme não: ele chega com o som dele)
    for (const c of cenas) if (!(c as { arquivo?: string }).arquivo?.startsWith("meme:")) out.push({ arquivo: "som:whoosh.wav", ini: Math.max(0, c.ini - 0.15), volume: 0.8 });
    // motion e balão entram com um impacto baixinho
    for (const x of pops) out.push({ arquivo: "som:impacto.wav", ini: Math.max(0, x.ini), volume: 0.35 });
    // o tempo da piada (agente de humor): o efeito que ele escolheu, no instante certo
    for (const x of piadas) out.push({ arquivo: x.arquivo, ini: Math.max(0, x.ini), volume: x.volume, ...(x.dur ? { dur: x.dur } : {}) });
  }
  void dur;
  return out;
}

// ---------- cenas do banco entrando por cima (corte para a cena, como numa edição de YouTube)
/** As cenas do corte no tempo do vídeo final: seguem os pedaços (ordem e velocidade). */
export type OndeCena = "cheio" | "metade" | "jogo";
export type Encaixe = "cobrir" | "caber";
export function cenasNoVideo(cenas: { de: number; ate: number; arquivo: string; desde: number; onde?: OndeCena; encaixe?: Encaixe }[], pecas: { de: number; ate: number; velocidade?: number }[]) {
  const out: { ini: number; fim: number; arquivo: string; desde: number; onde: OndeCena; encaixe: Encaixe }[] = [];
  let off = 0;
  for (const p of pecas) {
    const v = p.velocidade ?? 1;
    for (const c of cenas ?? []) {
      const a = Math.max(c.de, p.de), b = Math.min(c.ate, p.ate);
      if (b - a > 0.3) out.push({ ini: off + (a - p.de) / v, fim: off + (b - p.de) / v, arquivo: c.arquivo, desde: c.desde + (a - c.de), onde: c.onde ?? "cheio", encaixe: c.encaixe ?? "cobrir" });
    }
    off += (p.ate - p.de) / v;
  }
  return out;
}
/** Onde está o arquivo da cena: "proj:broll/x.mp4" = B-roll baixado para o projeto; o resto vem do banco de cenas. */
export const caminhoDaCena = (arquivo: string, projeto: string) => (arquivo.startsWith("proj:") ? join(projeto, arquivo.slice(5)) : arquivo.startsWith("meme:") ? (caminhoDoMeme(arquivo) ?? "") : join(PASTA_CENAS, arquivo));
/** Como o FFmpeg abre a cena: imagem parada repete, GIF em loop, vídeo a partir de `desde`. */
export function entradaDaCena(f: string, desde: number, dur: number): string[] {
  const ext = f.toLowerCase().split(".").pop() ?? "";
  if (["jpg", "jpeg", "png", "webp", "avif", "bmp"].includes(ext)) return ["-loop", "1", "-t", dur.toFixed(2), "-i", f];
  if (ext === "gif") return ["-ignore_loop", "0", "-t", dur.toFixed(2), "-i", f];
  return ["-ss", desde.toFixed(2), "-t", dur.toFixed(2), "-i", f];
}
/** Filtro das cenas: cada uma entra por cima da montagem [entrada] no tempo dela; a legenda e os textos vêm depois. */
/** A faixa do jogo (ou do vídeo de baixo) em cada molde em pé: onde o B-roll "jogo" entra sem tapar o streamer. */
export function areaDoJogo(layout: string, divisao: number, OW: number, OH: number): { y: number; h: number } | undefined {
  if (OH <= OW) return undefined;
  const ht = Math.round((OH * divisao) / 2) * 2, hb = OH - ht;
  if (layout === "cam-cima-jogo-baixo" || layout === "cam-cima-satisfatorio-baixo") return { y: ht, h: hb };
  if (layout === "jogo-cima-cam-baixo" || layout === "tela-cima-satisfatorio-baixo") return { y: 0, h: ht };
  return undefined;
}
export function filtroCenas(lista: { ini: number; fim: number; arquivo: string; desde: number; onde?: OndeCena; encaixe?: Encaixe }[], idx0: number, OW: number, OH: number, entrada = "v", existe: (f: string) => boolean = existsSync, projeto = "", jogo?: { y: number; h: number }) {
  // "proj:broll/x.mp4" = B-roll baixado para o projeto; o resto vem do banco de cenas
  const ok = lista.map((c) => ({ ...c, onde: OH > OW ? c.onde : "cheio", f: caminhoDaCena(c.arquivo, projeto) })).filter((c) => existe(c.f));
  if (!ok.length) return { filtro: "", entradas: [] as string[][], saida: entrada };
  let ant = entrada;
  const partes = ok.map((c, i) => {
    // "jogo": cobre só a faixa do jogo do molde (o streamer continua reagindo); sem faixa conhecida, tela toda
    const faixa = c.onde === "jogo" && jogo ? jogo : c.onde === "metade" ? { y: 0, h: OH / 2 } : { y: 0, h: OH };
    const ch = faixa.h;
    const quando = `enable='between(t\\,${c.ini.toFixed(3)}\\,${c.fim.toFixed(3)})':eof_action=pass`;
    // "caber" (meme): inteiro, 92% da faixa, centrado; entra com um pulinho de escala nos primeiros quadros
    const s = c.encaixe === "caber"
      ? `[${idx0 + i}:v]fps=30,scale=${Math.floor((OW * 0.92) / 2) * 2}:${Math.floor((ch * 0.92) / 2) * 2}:force_original_aspect_ratio=decrease,setsar=1,format=rgba,setpts=PTS-STARTPTS+${c.ini.toFixed(3)}/TB[cn${i}];[${ant}][cn${i}]overlay=(main_w-overlay_w)/2:${faixa.y}+(${ch}-overlay_h)/2:${quando}[vc${i}]`
      : `[${idx0 + i}:v]fps=30,scale=${OW}:${ch}:force_original_aspect_ratio=increase,crop=${OW}:${ch},setsar=1,setpts=PTS-STARTPTS+${c.ini.toFixed(3)}/TB[cn${i}];[${ant}][cn${i}]overlay=0:${faixa.y}:${quando}[vc${i}]`;
    ant = `vc${i}`;
    return s;
  });
  return { filtro: partes.join(";"), entradas: ok.map((c) => entradaDaCena(c.f, c.desde, c.fim - c.ini + 0.3)), saida: ant };
}

/** Motions e balões do diretor (tempos da live) */
export type EnfeitesDaLive = { motions?: Corte["motions"]; baloes?: Corte["baloes"]; efeitos?: Corte["efeitos"] };
/** Motions e balões no tempo do vídeo final (seguem os pedaços); o que cai num corte no meio sai. */
export function enfeitesNoVideo(e: EnfeitesDaLive, pecas: { de: number; ate: number; velocidade?: number }[]): Enfeites {
  const mapear = <T extends { de: number; ate: number }>(xs: T[]) => {
    const out: (T & { ini: number; fim: number })[] = [];
    let off = 0;
    for (const p of pecas) {
      const v = p.velocidade ?? 1;
      // entra se sobra pelo menos 0,8 s dele dentro do pedaço (a pergunta pode começar um tiquinho antes do corte)
      for (const x of xs) if (Math.min(x.ate, p.ate) - Math.max(x.de, p.de) >= 0.8) out.push({ ...x, ini: off + (Math.max(x.de, p.de) - p.de) / v, fim: off + (Math.min(x.ate, p.ate) - p.de) / v });
      off += (p.ate - p.de) / v;
    }
    return out;
  };
  // efeito sonoro é um instante: entra se o instante cai dentro de um pedaço
  const efeitos: { arquivo: string; ini: number; volume: number; dur?: number }[] = [];
  let off = 0;
  for (const p of pecas) {
    const v = p.velocidade ?? 1;
    for (const x of e.efeitos ?? []) if (x.de >= p.de && x.de < p.ate - 0.2) efeitos.push({ arquivo: x.som, ini: off + (x.de - p.de) / v, volume: x.volume ?? 0.8, ...(x.dur ? { dur: Math.min(x.dur, (p.ate - x.de) / v) } : {}) });
    off += (p.ate - p.de) / v;
  }
  return { motions: mapear(e.motions ?? []), baloes: mapear(e.baloes ?? []), efeitos };
}

/** Talking head: os planos do diretor e o rosto rastreado, no tempo do vídeo final. Outros moldes: nada. */
async function direcaoDo(p: string, mo: MoldeCorte, cam: Camera | null, pecas: { de: number; ate: number; velocidade?: number }[], planos: Corte["planos"] = [], cenas: Corte["cenas"] = []): Promise<Direcao> {
  const layout = layoutPossivel(mo.layout, cam);
  if (!cam?.caixa || !["camera-cheia", "horizontal-camera-cheia"].includes(layout)) return {};
  let rosto: Direcao["rosto"] = [];
  try { rosto = await rastrearRosto(p, pecas, cam); } catch (er) { console.log(`aviso: não consegui seguir o rosto (${(er as Error).message.slice(0, 120)}); a câmera fica parada`); }
  const ps = cenasNoVideo((planos ?? []).map((x) => ({ de: x.de, ate: x.ate, arquivo: x.plano, desde: 0 })), pecas).map((x) => ({ ini: x.ini, fim: x.fim, plano: x.arquivo as Plano }));
  // só em pé; B-roll que sumiu do disco não abre a metade (senão o rosto apareceria duas vezes)
  const metades = layout === "camera-cheia" ? cenasNoVideo((cenas ?? []).filter((x) => x.onde === "metade" && existsSync(caminhoDaCena(x.arquivo, p))), pecas).map((x) => ({ ini: x.ini, fim: x.fim, plano: "metade" as Plano })) : [];
  return { planos: [...ps, ...metades], rosto };
}

/**
 * Onde fica o rosto do streamer no vídeo final em QUALQUER molde (câmera em cima, jogo embaixo, tela inteira...): acha o
 * rosto maior na live inteira e leva para a região do molde que mostra aquele pedaço (a de maior escala, fora do fundo
 * borrado). Assim a legenda desvia do rosto mesmo quando a câmera achada não é onde a pessoa aparece de verdade.
 */
export function rostosPelasRegioes(pts: { t: number; x: number; y: number; h?: number }[], regioes: Regiao[], camadas: Record<string, Camada> = {}, OW = 1080, OH = 1920): { t: number; topo: number; queixo: number }[] {
  const out: { t: number; topo: number; queixo: number }[] = [];
  for (const r of pts) {
    const h = r.h ?? 0;
    let melhor: { centro: number; alt: number } | null = null, kMax = 0;
    regioes.forEach((g, i) => {
      if (g.fonte !== "live" || !g.src || g.modo === "borrado" || camadas[`r${i}`]?.oculta) return;
      const s = g.src;
      if (r.x < s.x || r.x > s.x + s.w || r.y < s.y || r.y > s.y + s.h) return;
      const d = caixaDaCamada(g.dst, camadas[`r${i}`], OW, OH);
      let k: number, y0: number;
      if (g.modo === "conter") { k = Math.min(d.w / s.w, d.h / s.h); y0 = d.y + (d.h - s.h * k) * (g.alinhar ?? 0.5); }
      else { k = d.w / s.w; y0 = d.y; }
      if (k > kMax) { kMax = k; melhor = { centro: y0 + (r.y - s.y) * k, alt: h * k }; }
    });
    if (melhor) { const m = melhor as { centro: number; alt: number }; out.push({ t: r.t, topo: Math.round(m.centro - m.alt * 0.62), queixo: Math.round(m.centro + m.alt * 0.58) }); }
    else out.push({ t: r.t, topo: -1, queixo: -1 });
  }
  return out;
}
async function rostosDoMolde(p: string, mo: MoldeCorte, cam: Camera | null, W: number, H: number, aj: Partial<Ajustes>, pecas: { de: number; ate: number; velocidade?: number }[], camadas: Record<string, Camada> = {}) {
  try {
    const live: Camera = { ...(cam ?? ({} as Camera)), largura: W, altura: H, caixa: { x: 0, y: 0, w: W, h: H } } as Camera;
    const pts = await rastrearRosto(p, pecas, live);
    if (!pts?.length) return undefined;
    const g = geometria(mo, cam, W, H, aj);
    return rostosPelasRegioes(pts, g.regioes, camadas, g.largura, g.altura);
  } catch (er) { console.log(`aviso: não achei o rosto para tirar a legenda de cima (${(er as Error).message.slice(0, 100)})`); return undefined; }
}

// ---------- câmera achada sem o streamer: no lugar dela, uma imagem/vídeo ilustrativo (como um editor faria)
const JOGOS: [RegExp, string][] = [
  [/gta ?(6|vi)\b/i, "GTA 6"], [/gta ?(5|v)\b|gta online/i, "GTA 5"], [/minecraft/i, "Minecraft"], [/valorant/i, "Valorant"],
  [/fortnite/i, "Fortnite"], [/free ?fire/i, "Free Fire"], [/counter.?strike|\bcs ?2\b/i, "CS2"], [/league of legends/i, "League of Legends"],
  [/roblox/i, "Roblox"], [/red dead/i, "Red Dead Redemption 2"], [/warzone|call of duty/i, "Call of Duty Warzone"], [/ea ?fc|fifa/i, "EA FC"],
];
/** O jogo da live, pelo título do vídeo baixado (vazio se não reconheceu). */
export function jogoDaLive(titulo: string): string { return JOGOS.find(([r]) => r.test(titulo))?.[1] ?? ""; }

/**
 * Se a "câmera do streamer" achada quase nunca mostra o rosto dele (o rosto aparece em outro lugar da live, ex.: a
 * caixa caiu na estante), essa parte do vídeo ficaria vazia. Aí ela recebe B-rolls ilustrativos COM CONTEXTO: o vídeo é
 * dividido em partes, a IA lê o que ele fala em cada parte e escreve uma busca concreta; cada B-roll baixado é conferido
 * pela IA olhando os quadros (fora o que não mostra o assunto). Cada parte mostra o B-roll dela.
 */
async function preencherCameraVazia(p: string, mo: MoldeCorte, cam: Camera | null, W: number, H: number, aj: Partial<Ajustes>, pecas: { de: number; ate: number; velocidade?: number }[], m: Montagem, fala: PalavraCorte[], headline: string, dur: number, camadas: Record<string, Camada> = {}) {
  if (aj.broll_camera === false || !cam?.caixa || ["camera-cheia", "horizontal-camera-cheia"].includes(m.layout) || !m.filtro.endsWith("[v]")) return;
  try {
    // a câmera só é "vazia" quando quase nunca tem rosto DENTRO dela. Antes olhava o maior rosto do quadro inteiro, e em
    // jogo com cena de filme (GTA) o rosto grande do personagem ganhava: o streamer sumia atrás de B-roll.
    const presenca = await rostoNaCamera(p, pecas, cam);
    if (presenca >= 0.15) return;
    const live = { ...cam, largura: W, altura: H, caixa: { x: 0, y: 0, w: W, h: H } } as Camera;
    const pts = (await rastrearRosto(p, pecas, live)) ?? [];
    if (pts.length < 3) return;
    const cx = cam.caixa, dentro = (x: number, y: number, b: Ret) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (pts.filter((r) => dentro(r.x, r.y, cx)).length / pts.length >= 0.3) return;
    console.log(`  a câmera achada só teve rosto em ${Math.round(presenca * 100)}% do trecho: B-roll no lugar dela`);
    const g = geometria(mo, cam, W, H, aj);
    const idx = g.regioes.findIndex((r) => r.fonte === "live" && r.src && r.modo !== "borrado" && dentro(r.src.x + r.src.w / 2, r.src.y + r.src.h / 2, cx));
    if (idx < 0 || camadas[`r${idx}`]?.oculta) return;
    const tit = existsSync(join(p, "titulo.txt")) ? readFileSync(join(p, "titulo.txt"), "utf8") : "";
    const jogo = jogoDaLive(tit);
    // partes de ~10 s, cada uma com o que ele fala nela
    const n = Math.max(1, Math.min(5, Math.round(dur / 10))), passo = dur / n;
    const partes = Array.from({ length: n }, (_, k) => ({ de: k * passo, ate: (k + 1) * passo, fala: fala.filter((w) => w.de >= k * passo && w.de < (k + 1) * passo).map((w) => w.t).join(" ") }));
    const chamar = medido(p, chamarClaude);
    // a transcrição da live inteira (fora o próprio corte), para a IA achar a hora em que o jogo MOSTRA o que ele fala
    const desl = deslocamento(p), de0 = Math.min(...pecas.map((x) => x.de)), ate0 = Math.max(...pecas.map((x) => x.ate));
    let frases: { de_s: number; ate_s: number; texto: string }[] = [];
    try { frases = frasesDaLive(p).filter((f) => f.ate_s < de0 - 2 || f.de_s > ate0 + 2); } catch { /* sem transcrição */ }
    const passoF = Math.max(1, Math.ceil(frases.length / 260));
    const r = await chamar({
      ponto: "cortes-broll-camera-vazia", modelo: "sonnet",
      regras: "Você escolhe B-rolls para cortes de live de jogo, como um editor de verdade. Responda só um JSON.",
      tarefa: `Jogo da live: ${jogo || "(não sei)"}. Título: ${tit.trim() || "-"}. Headline do corte: ${headline || "-"}.
Neste corte ele está só falando (sem jogo na tela). A parte de cima do vídeo vai mostrar um B-roll que ILUSTRA o que ele fala
em cada parte. O melhor B-roll é o JOGO DA PRÓPRIA LIVE na hora em que aparece aquilo que ele cita (ex.: ele fala de ir de
barco até o fim do mapa → a hora da live em que ele está no barco em alto-mar). Use a transcrição da live abaixo para achar
essa hora (a fala de quando ele está fazendo aquilo). Para cada parte dê "live" (m:ss) e, de reserva, "busca" para o YouTube
(concreta, em inglês, do mesmo jogo).
${partes.map((x, k) => `PARTE ${k + 1}: "${x.fala.slice(0, 400) || "(sem fala)"}"`).join("\n")}

TRANSCRIÇÃO DA LIVE (m:ss fala)
${frases.filter((_, i) => i % passoF === 0).map((f) => `${mmss(f.de_s + desl)} ${f.texto.slice(0, 110)}`).join("\n")}

JSON: {"partes": [{"live": "m:ss", "busca": "..."}, ...]}`,
    });
    const jr = extrairJson(r.texto);
    const pedidos: { live: number | null; busca: string }[] = (Array.isArray(jr.partes) ? jr.partes : []).slice(0, n).map((x: { live?: unknown; busca?: unknown }) => {
      const t = x.live != null ? segundos(x.live) - desl : NaN;
      return { live: Number.isFinite(t) && t >= 0 && (t < de0 - 2 || t > ate0 + 2) ? t : null, busca: String(x.busca ?? "").slice(0, 90) };
    });
    if (!pedidos.length) return;
    // pedaço da própria live: 8 s a partir da hora escolhida, sem a câmera do streamer (corta o lado dela)
    const fonte = fonteDe(p)!, pasta = join(p, "broll");
    mkdirSync(pasta, { recursive: true });
    const daLive = async (t: number) => {
      const nome = `live-${Math.round(t * 10)}.mp4`, f = join(pasta, nome);
      if (!existsSync(f)) {
        const esq = cx.x + cx.w / 2 < W / 2, x0 = esq ? cx.x + cx.w : 0, w0 = esq ? W - x0 : cx.x;
        const corte = w0 > W * 0.5 ? `crop=${par(w0)}:${H}:${pos(x0)}:0,` : "";
        await rodar("ffmpeg", ["-y", "-v", "error", "-ss", t.toFixed(2), "-i", fonte, "-t", "8", "-an", "-vf", `${corte}scale=1280:-2,setsar=1`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", f]);
      }
      return `proj:broll/${nome}`;
    };
    const achados: { arquivo: string; busca: string; parte: number }[] = [];
    for (const [k, x] of pedidos.entries()) {
      if (x.live != null) { const a = await daLive(x.live).catch(() => null); if (a) { achados.push({ arquivo: a, busca: `${partes[k].fala.slice(0, 80)} (o próprio jogo da live)`, parte: k }); continue; } }
      if (x.busca) { const a = await buscarBroll(p, x.busca); if (a) achados.push({ arquivo: a, busca: x.busca, parte: k }); }
    }
    const ok = achados.length ? await conferirBrolls(p, achados.map((x) => ({ arquivo: x.arquivo, busca: x.busca })), chamar) : new Set<number>();
    for (const [k, x] of achados.entries()) if (!ok.has(k)) console.log(`  B-roll "${x.busca}" recusado: não mostra o que ele fala`);
    const porParte: (string | null)[] = partes.map((_, k) => { const i = achados.findIndex((x, j) => x.parte === k && ok.has(j)); return i >= 0 ? achados[i].arquivo : null; });
    if (!porParte.some(Boolean)) return console.log("  nenhum B-roll mostrou o assunto: a câmera fica como está");
    const buscas = pedidos.map((x) => (x.live != null ? `live ${mmss(x.live + desl)}` : x.busca));
    const aprovados = new Map(buscas.map((b, k) => [b, porParte[k]] as const).filter(([, a]) => a));
    // parte sem B-roll aprovado usa o da parte vizinha
    for (let k = 0; k < n; k++) if (!porParte[k]) porParte[k] = porParte.slice(0, k).reverse().find(Boolean) ?? porParte.slice(k + 1).find(Boolean) ?? null;
    const dst = caixaDaCamada(g.regioes[idx].dst, camadas[`r${idx}`], g.largura, g.altura);
    let ant = "vsemcam";
    m.filtro = `${m.filtro.slice(0, -3)}[vsemcam]`;
    porParte.forEach((arq, k) => {
      if (!arq) return;
      // uma entrada por parte (o FFmpeg não deixa usar a mesma entrada duas vezes no filtro)
      const ent = 1 + m.extras.length;
      m.extras.push(["-stream_loop", "-1", "-i", caminhoDaCena(arq, p)]);
      const ini = (k * passo).toFixed(2), fimP = ((k + 1) * passo + (k === n - 1 ? 1 : 0)).toFixed(2), saida = `vb${k}`;
      m.filtro += `;[${ent}:v]fps=30,scale=${dst.w}:${dst.h}:force_original_aspect_ratio=increase,crop=${dst.w}:${dst.h},setsar=1,setpts=PTS-STARTPTS+${ini}/TB[il${k}];[${ant}][il${k}]overlay=${dst.x}:${dst.y}:eof_action=pass:enable='between(t\\,${ini}\\,${fimP})'[${saida}]`;
      ant = saida;
    });
    m.filtro += `;[${ant}]null[v]`;
    console.log(`  a "câmera" achada não mostra o streamer: B-rolls com a fala → ${buscas.map((b, k) => `${k + 1}) ${aprovados.has(b) ? b : "(vizinho)"}`).join(" · ")}`);
  } catch (er) { console.log(`aviso: não consegui pôr B-roll no lugar da câmera vazia (${(er as Error).message.slice(0, 100)})`); }
}

/** Tempo do vídeo final → tempo da live, pelos pedaços (com a velocidade de cada um). */
function liveNoTempo(pecas: { de: number; ate: number; velocidade?: number }[], t: number): number {
  let off = 0;
  for (const pc of pecas) { const v = pc.velocidade ?? 1, d = (pc.ate - pc.de) / v; if (t < off + d) return pc.de + (t - off) * v; off += d; }
  const u = pecas.at(-1)!; return u.ate;
}
/** Para cada frase da legenda, os rostos do quadro exato em que ela aparece, já no lugar deles no vídeo final. */
async function rostosDasFrases(p: string, mo: MoldeCorte, cam: Camera | null, W: number, H: number, aj: Partial<Ajustes>, pecas: { de: number; ate: number; velocidade?: number }[], palavras: PalavraCorte[], m: Montagem, camadas: Record<string, Camada> = {}) {
  const L = mo.legenda;
  if (!L.mostrar || !palavras.length || m.layout === "camera-cheia") return;
  try {
    const gs = agrupar(palavras, L.estilo === "branca-caixa" || L.estilo === "karaoke-verde" ? 3 : 2);
    const tempos = gs.map((g) => g[0].de);
    const faces = await rostosNosTempos(p, tempos.map((t) => liveNoTempo(pecas, t + 0.1)), W, H);
    const g = geometria(mo, cam, W, H, aj);
    m.rostosFrase = faces.flatMap((fs, k) => fs.flatMap((f) => rostosPelasRegioes([{ t: tempos[k], x: f.x + f.w / 2, y: f.y + f.h / 2, h: f.h }], g.regioes, camadas, g.largura, g.altura)));
    if (!m.rostosFrase.length) m.rostosFrase = tempos.map((t) => ({ t, topo: -1, queixo: -1 }));
  } catch (er) { console.log(`aviso: não consegui olhar os rostos das frases (${(er as Error).message.slice(0, 100)})`); }
}

async function renderPecas(p: string, d: string, mo: MoldeCorte, cam: Camera | null, todas: Palavra[], pecas: { de: number; ate: number }[], titulos: { texto: string; de: number; ate: number }[], saidaRel: string, semente: number, fades: boolean, aj: Partial<Ajustes> = {}, cenas: Corte["cenas"] = [], categoria = "", planos: Corte["planos"] = [], enfLive: EnfeitesDaLive = {}, trilha?: string, contexto = "") {
  const fonte = fonteDe(p)!;
  const W = cam?.largura ?? 1920, Hh = cam?.altura ?? 1080;
  const vel = aj.velocidade ?? 1;
  const base = Math.max(0, Math.min(...pecas.map((x) => x.de)) - 0.5);
  const fim = Math.max(...pecas.map((x) => x.ate));
  const dur = pecas.reduce((s, x) => s + x.ate - x.de, 0) / vel;
  // o que a pessoa ligou ou desligou à mão vale mais que o molde
  const moAj: MoldeCorte = { ...mo, headline: { ...mo.headline, mostrar: aj.headline ?? mo.headline.mostrar }, legenda: { ...mo.legenda, mostrar: aj.legenda ?? mo.legenda.mostrar } };
  const direcao = await direcaoDo(p, mo, cam, pecas.map((x) => ({ ...x, velocidade: vel })), planos, cenas);
  const enf = enfeitesNoVideo(enfLive, pecas.map((x) => ({ ...x, velocidade: vel })));
  const m = montagem(moAj, cam, W, Hh, dur, semente, aj, "cv", direcao);
  if (!m.rostos) m.rostos = await rostosDoMolde(p, mo, cam, W, Hh, aj, pecas.map((x) => ({ ...x, velocidade: vel })));
  await preencherCameraVazia(p, mo, cam, W, Hh, aj, pecas.map((x) => ({ ...x, velocidade: vel })), m, palavrasDasPecas(todas, pecas, vel), titulos.find((x) => x.texto.trim())?.texto ?? "", dur);
  await rostosDasFrases(p, moAj, cam, W, Hh, aj, pecas.map((x) => ({ ...x, velocidade: vel })), palavrasDasPecas(todas, pecas, vel), m);
  const assRel = `tmp/${saidaRel.replace(/[\\/]/g, "_")}.ass`;
  // fala do jogo em inglês: legenda traduzida embaixo e, nesses trechos, sem a legenda do streamer (o Whisper em
  // português escreve bobagem quando ouve inglês)
  const trad = aj.traducao === false ? [] : await traducaoDoCorte(p, pecas, vel).catch((er) => { console.log(`aviso: sem tradução da fala em inglês (${(er as Error).message.slice(0, 100)})`); return []; });
  if (trad.length) console.log(`  fala do jogo em inglês: ${trad.length} legenda(s) traduzida(s)`);
  const palLeg = palavrasDasPecas(todas, pecas, vel).filter((w) => !trad.some((x) => w.de < x.fim && w.ate > x.ini));
  const tr = assDaTraducao(trad, m.largura, m.altura, tempoAss, yDaTraducao(moAj, cam, W, Hh, aj));
  const ass = gerarAss(moAj, m, palLeg, titulos, enf);
  // contexto: uma frase curtíssima no começo da história (abaixo da headline), para quem nunca viu a live entender
  const ctx = contexto.trim() ? assDoContexto(contexto, m.largura, m.altura, Math.min(4, dur)) : null;
  const estilos = [trad.length ? tr.estilo : "", ctx?.estilo ?? ""].filter(Boolean), eventos = [...(trad.length ? tr.eventos : []), ...(ctx ? [ctx.evento] : [])];
  writeFileSync(join(d, assRel), estilos.length ? ass.replace("\n[Events]", `\n${estilos.join("\n")}\n\n[Events]`) + eventos.join("\n") + "\n" : ass, "utf8");
  const fadeV = fades ? `,fade=t=in:st=0:d=0.25,fade=t=out:st=${Math.max(0, dur - 0.3).toFixed(2)}:d=0.3` : "";
  const volume = aj.volume ?? 1;
  // cenas do banco por cima, depois a legenda e os textos
  const ins = cenasNoVideo(cenas, pecas.map((x) => ({ ...x, velocidade: vel })));
  const cn = filtroCenas(ins, 1 + m.extras.length, m.largura, m.altura, "v", existsSync, p, areaDoJogo(m.layout, mo.divisao, m.largura, m.altura));
  // som: música de fundo e efeitos automáticos (whoosh em cada cena, impacto na headline) e os da piada (agente de humor)
  const sons = sonsAutomaticos(p, mo, titulos.some((x) => x.texto.trim() && x.ate > 0), ins, semente, dur, categoria, [...(enf.motions ?? []).filter((x) => x.tipo !== "meme"), ...(enf.baloes ?? [])], trilha, enf.efeitos);
  // o crédito da música (o canal pede na descrição): a postagem no YouTube põe ele sozinha
  const mus = sons.find((s) => s.fundo && s.arquivo.startsWith("yt:"));
  const cred = mus ? listarBiblioteca().find((m) => m.id === mus.arquivo)?.credito : undefined;
  writeFileSync(join(d, "tmp", `${saidaRel.replace(/[\\/]/g, "_")}.musica.json`), JSON.stringify(cred ?? null));
  const mx = mixarAudios("am", sons, 1 + m.extras.length + cn.entradas.length, dur);
  const filtro = `${filtroPecas(pecas, base, vel)};${m.filtro};${cn.filtro ? `${cn.filtro};` : ""}[${cn.saida}]ass=${assRel}:fontsdir=fontes${fadeV},format=yuv420p[vo];` +
    `[ca]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11${volume !== 1 ? `,volume=${volume.toFixed(2)}` : ""}[am];${mx.filtro}`;
  const args = ["-y", "-v", "error", "-ss", base.toFixed(2), "-t", (fim - base + 0.5).toFixed(2), "-i", fonte, ...m.extras.flat(), ...cn.entradas.flat(), ...mx.entradas.flat(), "-filter_complex", filtro, "-map", "[vo]", "-map", "[ao]", ...(await argsEncoder()), "-r", "30", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", saidaRel];
  await rodar("ffmpeg", args, { cwd: d });
  return m.layout;
}

// ---------- montagem a partir da edição do editor (clipes, textos, legenda editada, sons)
/** O atempo só aceita de 0,5 a 2 por vez: fora disso, encadeia dois. */
export const atempo = (v: number) => (v === 1 ? "" : v < 0.5 ? `,atempo=0.5,atempo=${(v / 0.5).toFixed(4)}` : v > 2 ? `,atempo=2,atempo=${(v / 2).toFixed(4)}` : `,atempo=${v}`);

/** Clipes da edição colados na ordem da faixa, cada um com a velocidade e o volume dele. Sai [cv][ca]. */
export function filtroClipes(clipes: Clipe[], base: number): string {
  const t = (x: number) => (x - base).toFixed(3);
  const v = (c: Clipe) => (c.velocidade !== 1 ? `,setpts=PTS/${c.velocidade}` : "");
  const a = (c: Clipe) => `${atempo(c.velocidade)}${c.volume !== 1 ? `,volume=${c.volume.toFixed(2)}` : ""}`;
  if (clipes.length === 1) {
    const [c] = clipes;
    return `[0:v]trim=start=${t(c.de)}:end=${t(c.ate)},setpts=PTS-STARTPTS${v(c)}[cv];[0:a]atrim=start=${t(c.de)}:end=${t(c.ate)},asetpts=PTS-STARTPTS${a(c)}[ca]`;
  }
  const k = clipes.length;
  return [
    `[0:v]split=${k}${clipes.map((_, i) => `[pv${i}]`).join("")}`, `[0:a]asplit=${k}${clipes.map((_, i) => `[pa${i}]`).join("")}`,
    ...clipes.map((c, i) => `[pv${i}]trim=start=${t(c.de)}:end=${t(c.ate)},setpts=PTS-STARTPTS${v(c)}[qv${i}];[pa${i}]atrim=start=${t(c.de)}:end=${t(c.ate)},asetpts=PTS-STARTPTS${a(c)}[qa${i}]`),
    `${clipes.map((_, i) => `[qv${i}][qa${i}]`).join("")}concat=n=${k}:v=1:a=1[cv][ca]`,
  ].join(";");
}

/** Palavras da legenda no tempo do vídeo final: segue os clipes (ordem, velocidade) e as trocas da pessoa. */
export function palavrasDaEdicao(todas: Palavra[], e: Edicao): PalavraCorte[] {
  let off = 0;
  const out: PalavraCorte[] = [];
  for (const c of e.clipes) {
    for (const w of todas) {
      if (!(w.inicio >= c.de - 0.05 && w.fim <= c.ate + 0.2 && w.inicio < c.ate)) continue;
      const troca = e.legenda.trocas[chavePalavra(w.inicio)];
      if (troca === "") continue;
      const t = (troca ?? w.palavra).trim();
      if (!t) continue;
      out.push({ t, de: off + (Math.max(w.inicio, c.de) - c.de) / c.velocidade, ate: off + (Math.min(w.fim, c.ate) - c.de) / c.velocidade });
    }
    off += (c.ate - c.de) / c.velocidade;
  }
  return out;
}

/** Os textos da edição em .ass: um estilo por texto (fonte, tamanho, cor, tarja), no lugar que a pessoa arrastou. */
export function assDosTextos(textos: Edicao["textos"], largura: number, altura: number): { estilos: string[]; eventos: string[] } {
  const estilos: string[] = [], eventos: string[] = [];
  textos.forEach((t, i) => {
    const caixa = !!t.fundo;
    const negrito = t.fonte === "Barlow" ? -1 : 0;
    estilos.push(`Style: T${i},${t.fonte},${Math.round(t.tam)},${corAss(t.cor)},${corAss(t.cor)},${corAss(t.fundo || "#000000")},${corAss("#000000", "80")},${negrito},0,0,0,100,100,0,0,${caixa ? 3 : 1},${caixa ? Math.round(t.tam * 0.2) : Math.max(3, Math.round(t.tam * 0.07))},0,5,60,60,40,1`);
    const texto = limpo(t.caixa_alta ? t.texto.toUpperCase() : t.texto);
    if (texto && t.fim > t.ini) eventos.push(`Dialogue: 2,${tempoAss(t.ini)},${tempoAss(t.fim)},T${i},,0,0,0,,{\\an5\\pos(${Math.round(t.x * largura)},${Math.round(t.y * altura)})\\fad(100,120)}${texto}`);
  });
  return { estilos, eventos };
}

/** Uma camada mexida à mão: a caixa dela na tela, deslocada e com a escala em volta do centro. */
export type Camada = { dx: number; dy: number; escala: number; oculta?: boolean; lw?: number; lh?: number; rz?: number; rx?: number; ry?: number };
export function caixaDaCamada(dst: Ret, cm: Camada | undefined, OW: number, OH: number): Ret {
  if (!cm) return dst;
  const w = dst.w * cm.escala * (cm.lw ?? 1), h = dst.h * cm.escala * (cm.lh ?? 1);
  return { x: Math.round(dst.x + (dst.w - w) / 2 + cm.dx * OW), y: Math.round(dst.y + (dst.h - h) / 2 + cm.dy * OH), w: par(Math.max(2, w)), h: par(Math.max(2, h)) };
}
export const camadasMexidas = (cs: Record<string, Camada> | undefined) => Object.values(cs ?? {}).some((c) => c.oculta || c.dx || c.dy || c.escala !== 1 || (c.lw ?? 1) !== 1 || (c.lh ?? 1) !== 1 || (c.rz ?? 1) !== 1 || c.rx || c.ry);
/** O pedaço da live que a camada mostra: a caixa mais larga/alta mostra mais área (sem esticar), o zoom do recorte
 *  aproxima ou afasta, e o recorte anda pela live. Nunca sai da live. */
export function recorteDaCamada(s: Ret, cm: Camada | undefined, LW: number, LH: number): Ret {
  if (!cm) return s;
  const z = cm.rz ?? 1;
  const w = Math.min(LW, (s.w * (cm.lw ?? 1)) / z), h = Math.min(LH, (s.h * (cm.lh ?? 1)) / z);
  const cx = s.x + s.w / 2 + (cm.rx ?? 0) * LW, cy = s.y + s.h / 2 + (cm.ry ?? 0) * LH;
  return { x: Math.max(0, Math.min(LW - w, cx - w / 2)), y: Math.max(0, Math.min(LH - h, cy - h / 2)), w, h };
}

/**
 * Montagem livre (camadas mexidas no editor): fundo preto e cada região do molde por cima, na ordem, no lugar e no
 * tamanho que a pessoa deixou (o mesmo desenho da prévia do editor). `sat` = a entrada do vídeo satisfatório.
 */
export function filtroCamadas(regioes: Regiao[], camadas: Record<string, Camada>, OW: number, OH: number, entrada: string, sat = "1:v", LW = 1920, LH = 1080): string {
  const vivas = regioes.map((r, i) => ({ r, i, cx: caixaDaCamada(r.dst, camadas[`r${i}`], OW, OH) })).filter((x) => !camadas[`r${x.i}`]?.oculta);
  const daLive = vivas.filter((x) => x.r.fonte === "live" && x.r.src);
  const partes: string[] = [`color=c=black:s=${OW}x${OH}:r=30[f0]`];
  if (daLive.length) partes.push(`[${entrada}]fps=30,setsar=1,split=${daLive.length}${daLive.map((_, k) => `[l${k}]`).join("")}`);
  let ant = "f0", k = 0;
  vivas.forEach(({ r, i, cx }, n) => {
    const { w, h } = cx, rotulo = `c${n}`;
    if (r.fonte === "sat") partes.push(`[${sat}]fps=30,scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1[${rotulo}]`);
    else {
      const cm = camadas[`r${i}`], modo = r.modo === "cobrir" && (cm?.rz ?? 1) < 1 ? "conter" : r.modo;
      const s = recorteDaCamada(r.src!, cm, LW, LH), l = `l${k++}`, corte = `crop=${par(s.w)}:${par(s.h)}:${pos(s.x)}:${pos(s.y)}`;
      if (modo === "borrado") partes.push(`[${l}]${corte},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=30,eq=brightness=-0.22,setsar=1[${rotulo}]`);
      else if (modo === "conter") partes.push(`[${l}]${corte},split=2[${l}a][${l}b];[${l}a]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=25,eq=brightness=-0.2[${l}f];[${l}b]scale=${w}:${h}:force_original_aspect_ratio=decrease,setsar=1[${l}m];[${l}f][${l}m]overlay=(W-w)/2:(H-h)*${(r.alinhar ?? 0.5).toFixed(2)},setsar=1[${rotulo}]`);
      else partes.push(`[${l}]${corte},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1${r.borda ? `,pad=${w + 12}:${h + 12}:6:6:color=${r.borda.replace("#", "0x")}` : ""}[${rotulo}]`);
    }
    const borda = r.fonte === "live" && r.modo === "cobrir" && r.borda ? 6 : 0;
    partes.push(`[${ant}][${rotulo}]overlay=${cx.x - borda}:${cx.y - borda}:shortest=1[f${n + 1}]`);
    ant = `f${n + 1}`;
  });
  partes.push(`[${ant}]null[v]`);
  return partes.join(";");
}

async function renderEdicao(p: string, d: string, c: Corte, mo: MoldeCorte, cam: Camera | null, todas: Palavra[], saidaRel: string, semente: number) {
  const e = c.edicao!;
  const aj = c.ajustes ?? {};
  const fonte = fonteDe(p)!;
  const W = cam?.largura ?? 1920, Hh = cam?.altura ?? 1080;
  const dur = duracaoEdicao(e);
  // a headline e os títulos agora são textos da edição; a legenda segue o que a pessoa escolheu no editor
  const moAj: MoldeCorte = { ...mo, headline: { ...mo.headline, mostrar: false }, legenda: { ...mo.legenda, mostrar: e.legenda.mostrar, estilo: e.legenda.estilo ?? mo.legenda.estilo, posicao: e.legenda.posicao ?? mo.legenda.posicao } };
  const base = Math.max(0, Math.min(...e.clipes.map((x) => x.de)) - 0.5);
  const fim = Math.max(...e.clipes.map((x) => x.ate));
  const m = montagem(moAj, cam, W, Hh, dur, semente, aj, "cv", await direcaoDo(p, mo, cam, e.clipes, c.planos, c.cenas));
  // camadas mexidas à mão: a montagem sai das camadas, igual à prévia (o rosto não é mais seguido; a pessoa decidiu)
  if (camadasMexidas(e.camadas)) {
    const g = geometria(mo, cam, W, Hh, aj);
    m.filtro = filtroCamadas(g.regioes, e.camadas, m.largura, m.altura, "cv", "1:v", W, Hh);
    m.rostos = undefined;
  }
  if (!m.rostos) m.rostos = await rostosDoMolde(p, mo, cam, W, Hh, aj, e.clipes, e.camadas);
  await preencherCameraVazia(p, mo, cam, W, Hh, aj, e.clipes, m, palavrasDaEdicao(todas, e), c.headline || c.titulo, dur, e.camadas);
  await rostosDasFrases(p, moAj, cam, W, Hh, aj, e.clipes, palavrasDaEdicao(todas, e), m, e.camadas);
  const ass = gerarAss(moAj, m, palavrasDaEdicao(todas, e), [], enfeitesNoVideo(c, e.clipes));
  const tx = assDosTextos(e.textos, m.largura, m.altura);
  const assRel = `tmp/${saidaRel.replace(/[\\/]/g, "_")}.ass`;
  writeFileSync(join(d, assRel), ass.replace("\n[Events]", `\n${tx.estilos.join("\n")}${tx.estilos.length ? "\n" : ""}\n[Events]`) + tx.eventos.join("\n") + "\n", "utf8");
  // cenas do banco por cima, depois a legenda e os textos
  const idx0 = 1 + m.extras.length;
  const cn = filtroCenas(cenasNoVideo(c.cenas, e.clipes), idx0, m.largura, m.altura, "v", existsSync, p, areaDoJogo(m.layout, mo.divisao, m.largura, m.altura));
  // sons e músicas da faixa de áudio: cada um entra no tempo dele; música de fundo abaixa quando tem fala
  const mx = mixarAudios("am", e.audios, idx0 + cn.entradas.length, dur);
  const volume = aj.volume ?? 1;
  const fadeV = c.tipo === "longo" ? `,fade=t=in:st=0:d=0.25,fade=t=out:st=${Math.max(0, dur - 0.3).toFixed(2)}:d=0.3` : "";
  const filtro = [
    filtroClipes(e.clipes, base), m.filtro,
    ...(cn.filtro ? [cn.filtro] : []),
    `[${cn.saida}]ass=${assRel}:fontsdir=fontes${fadeV},format=yuv420p[vo]`,
    `[ca]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11${volume !== 1 ? `,volume=${volume.toFixed(2)}` : ""}[am]`,
    mx.filtro,
  ].join(";");
  const args = ["-y", "-v", "error", "-ss", base.toFixed(2), "-t", (fim - base + 0.5).toFixed(2), "-i", fonte, ...m.extras.flat(), ...cn.entradas.flat(), ...mx.entradas.flat(), "-filter_complex", filtro, "-map", "[vo]", "-map", "[ao]", ...(await argsEncoder()), "-r", "30", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", saidaRel];
  await rodar("ffmpeg", args, { cwd: d });
  return m.layout;
}

export async function renderCorte(p: string, c: Corte): Promise<string> {
  const fonte = fonteDe(p);
  if (!fonte) throw new Error("ainda não tem o vídeo da live");
  const d = prepararPasta(p);
  const mo = acharMoldeCorte(c.molde);
  const cam = lerCamera(p);
  const t = lerJ(join(p, "transcricao.json"), EsquemaTranscricao);
  const todas = t ? palavrasDe(t) : [];
  const semente = Number(c.id.replace(/\D/g, "")) || 0;
  const saida = `${c.id}.mp4`;
  const aj = c.ajustes ?? {};
  const segMolde = aj.headline_segundos ?? mo.headline.segundos;
  // música do clima: se a biblioteca ainda não tem, baixa antes de montar (uma vez só)
  const pd = lerJ<{ musica?: string }>(join(p, "pedido.json")) ?? {};
  if ((pd.musica ?? "auto") === "auto" && !c.edicao) await garantirBiblioteca(climaDo(c.trilha, c.categoria), 3, (m) => console.log(m)).catch(() => 0);
  if (c.edicao) {
    // editado no editor: a edição manda em tudo (numa passada só)
    const layout = await renderEdicao(p, d, c, mo, cam, todas, saida, semente);
    if (layout !== mo.layout) console.log(`${c.id}: sem câmera do streamer, usei "${LAYOUTS[layout].nome}" no lugar de "${LAYOUTS[mo.layout].nome}"`);
  } else if (c.tipo === "vertical" || c.trechos.length === 1) {
    // vertical: os pedaços que a pessoa deixou (cortes no meio) colados num vídeo só, numa passada
    const dur = c.trechos.reduce((s, x) => s + x.ate - x.de, 0) / (aj.velocidade ?? 1);
    const segH = segMolde > 0 ? Math.min(segMolde, dur) : dur;
    // flash-forward: o pico passa primeiro (com a pergunta), depois a transição e a história
    const g = c.tipo === "vertical" ? c.gancho : undefined;
    const historia = g ? `tmp/${c.id}-historia.mp4` : saida;
    const layout = await renderPecas(p, d, mo, cam, todas, c.trechos, [{ texto: c.headline, de: 0, ate: segH }], historia, semente, c.tipo === "longo", aj, c.cenas, c.categoria, c.planos, c, c.trilha, c.contexto ?? "");
    if (layout !== mo.layout) console.log(`${c.id}: sem câmera do streamer, usei "${LAYOUTS[layout].nome}" no lugar de "${LAYOUTS[mo.layout].nome}"`);
    if (g) {
      const vel = aj.velocidade ?? 1, gRel = `tmp/${c.id}-gancho.mp4`;
      console.log(`  gancho: ${(g.ate - g.de).toFixed(1)} s do pico primeiro ("${g.texto}"), volta com ${g.transicao}`);
      await renderPecas(p, d, mo, cam, todas, [{ de: g.de, ate: g.ate }], [{ texto: g.texto || c.headline, de: 0, ate: (g.ate - g.de) / vel }], gRel, semente + 50, false, aj, [], c.categoria, c.planos, {}, c.trilha);
      const partes = [gRel];
      if (g.transicao !== "corte") { const tRel = `tmp/${c.id}-transicao.mp4`; await transicaoDoGancho(d, gRel, tRel, g.transicao, g.volta_texto || "MINUTOS ANTES..."); partes.push(tRel); }
      partes.push(historia);
      await juntarPartes(d, partes, saida);
      for (const f of partes) rmSync(join(d, f), { force: true });
    }
  } else {
    // longo: uma parte por trecho (título da parte no começo dela), depois junta sem refazer
    const partes: string[] = [];
    for (const [i, x] of c.trechos.entries()) {
      const rel = `tmp/${c.id}-p${String(i + 1).padStart(2, "0")}.mp4`;
      const segH = Math.min(segMolde || 4, (x.ate - x.de) / (aj.velocidade ?? 1));
      const titulos = [{ texto: i === 0 ? c.headline || x.rotulo : x.rotulo, de: 0, ate: segH }];
      console.log(`${c.id}: parte ${i + 1} de ${c.trechos.length}`);
      await renderPecas(p, d, mo, cam, todas, [x], titulos, rel, semente + i, true, aj, c.cenas, c.categoria, c.planos, c, c.trilha);
      partes.push(rel);
    }
    const lista = `tmp/${c.id}-lista.txt`;
    writeFileSync(join(d, lista), partes.map((f) => `file '${f.replace("tmp/", "")}'`).join("\n"));
    await rodar("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", "-movflags", "+faststart", saida], { cwd: d });
    for (const f of partes) rmSync(join(d, f), { force: true });
  }
  await rodar("ffmpeg", ["-y", "-v", "error", "-ss", "1", "-i", saida, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "5", `${c.id}.jpg`], { cwd: d });
  return join(d, saida);
}

/** Frase de contexto no começo da história: tarja amarela, logo abaixo da área da headline, dentro da zona segura. */
export function assDoContexto(texto: string, largura: number, altura: number, dur: number) {
  const vertical = altura > largura, k = vertical ? 1 : 0.62, y = Math.round(altura * (vertical ? 0.335 : 0.2));
  const estilo = `Style: Contexto,Anton,${Math.round(52 * k)},&H00111111,&H00111111,&H0000D4FF,&H64000000,0,0,0,0,100,100,0,0,3,${Math.round(14 * k)},0,5,90,90,40,1`;
  const limpo = texto.replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();
  return { estilo, evento: `Dialogue: 3,${tempoAss(0.3)},${tempoAss(Math.max(1.5, dur))},Contexto,,0,0,0,,{\\an5\\pos(${Math.round(largura / 2)},${y})\\fscx70\\fscy70\\t(0,120,\\fscx100\\fscy100)}${limpo}` };
}

/** Duração da transição do gancho para a história (o revisor usa para achar o tempo da live). */
export const duracaoTransicao = (t: "rebobinar" | "flash" | "corte") => (t === "rebobinar" ? 0.5 : t === "flash" ? 0.2 : 0);

/** A transição do gancho para a história: fita rebobinando (o fim do gancho de trás para frente, com chiado e o texto)
 *  ou uma piscada branca com impacto. Sai no mesmo tamanho do gancho. */
async function transicaoDoGancho(d: string, ganchoRel: string, saidaRel: string, tipo: "rebobinar" | "flash", texto: string) {
  const enc = await argsEncoder();
  if (tipo === "rebobinar") {
    const t = texto.replace(/[:'\\%,;]/g, "").slice(0, 30);
    await rodar("ffmpeg", ["-y", "-v", "error", "-sseof", "-1.5", "-i", ganchoRel, "-vf", `reverse,setpts=PTS/3,noise=alls=40:allf=t,eq=saturation=0.35:contrast=1.15,drawtext=fontfile=fontes/Anton-Regular.ttf:text='${t}':fontcolor=white:fontsize=h*0.055:borderw=8:bordercolor=black:x=(w-tw)/2:y=h*0.45,fps=30,format=yuv420p`, "-af", "areverse,atempo=2,atempo=1.5,aresample=48000,aformat=channel_layouts=stereo", ...enc, "-r", "30", "-c:a", "aac", "-b:a", "192k", saidaRel], { cwd: d });
  } else {
    const info = await rodar("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", ganchoRel], { cwd: d });
    const [w, h] = info.stdout.toString().trim().split(",").map(Number);
    const imp = caminhoDoSom("som:impacto.wav");
    await rodar("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", `color=c=white:s=${w}x${h}:r=30:d=0.2`, ...(imp ? ["-i", imp] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]), "-t", "0.2", "-vf", "format=yuv420p", "-af", "aresample=48000,aformat=channel_layouts=stereo,volume=0.6", ...enc, "-r", "30", "-c:a", "aac", "-b:a", "192k", "-shortest", saidaRel], { cwd: d });
  }
}

/** Cola os pedaços (gancho, transição, história) num vídeo só, refazendo a imagem (cada pedaço pode ter saído diferente). */
async function juntarPartes(d: string, partes: string[], saidaRel: string) {
  const n = partes.length;
  const f = `${partes.map((_, i) => `[${i}:v]setsar=1,fps=30,format=yuv420p[v${i}];[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`).join(";")};${partes.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${n}:v=1:a=1[v][a]`;
  await rodar("ffmpeg", ["-y", "-v", "error", ...partes.flatMap((x) => ["-i", x]), "-filter_complex", f, "-map", "[v]", "-map", "[a]", ...(await argsEncoder()), "-r", "30", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", saidaRel], { cwd: d });
}

/** Monta todos os cortes (ou só os ids pedidos). Cada um que fica pronto entra no momentos.json. */
export async function renderTodos(p: string, ids?: string[]) {
  const m = lerMomentos(p);
  if (!m) throw new Error("ainda não escolhi os momentos da live");
  const fila = m.cortes.filter((c) => !ids?.length || ids.includes(c.id));
  for (const [i, c] of fila.entries()) {
    console.log(`montando ${i + 1} de ${fila.length}: ${c.id} (${c.titulo})`);
    let arq = await renderCorte(p, c);
    let feito: Corte = c;
    // agente de contexto: revisa o corte pronto UMA vez (economia: uma imagem pequena + a fala) e, se achou erro, corrige
    // e monta de novo uma vez só. Corte editado à mão não passa (a pessoa manda nele).
    if (!c.edicao && !c.revisao) {
      try {
        const vel = c.ajustes?.velocidade ?? 1;
        // com flash-forward, a história começa depois do gancho e da transição
        const inicio = c.tipo === "vertical" && c.gancho ? (c.gancho.ate - c.gancho.de) / vel + duracaoTransicao(c.gancho.transicao) : 0;
        const dur = inicio + c.trechos.reduce((s, x) => s + x.ate - x.de, 0) / vel;
        const t = lerJ(join(p, "transcricao.json"), EsquemaTranscricao);
        const trad = c.ajustes?.traducao === false ? [] : await traducaoDoCorte(p, c.trechos, vel).catch(() => []);
        const ws = palavrasDasPecas(t ? palavrasDe(t) : [], c.trechos, vel).filter((w) => !trad.some((x) => w.de < x.fim && w.ate > x.ini));
        const linhas: string[] = [];
        let atual: string[] = [], ini = 0;
        for (const w of ws) { if (!atual.length) ini = w.de; atual.push(w.t); if (w.de - ini > 5 || /[.!?]$/.test(w.t)) { linhas.push(`[${(inicio + ini).toFixed(0)}] ${atual.join(" ")}`); atual = []; } }
        if (atual.length) linhas.push(`[${(inicio + ini).toFixed(0)}] ${atual.join(" ")}`);
        for (const x of trad) linhas.push(`[${(inicio + x.ini).toFixed(0)}] (jogo, traduzido) ${x.pt}`);
        linhas.sort((a, b) => Number(a.slice(1, a.indexOf("]"))) - Number(b.slice(1, b.indexOf("]"))));
        const { revisao, corrigido } = await revisarCorte(p, c, arq, linhas.join("\n"), dur, inicio, trad.length > 0);
        console.log(`  agente de contexto: nota ${revisao.nota}/10${revisao.problemas.length ? ` · ${revisao.problemas.map((x) => x.tipo).join(", ")}` : " · sem erros"}${revisao.descartado ? " · DESCARTADO" : ""}`);
        if (corrigido) {
          for (const m of revisao.corrigido) console.log(`  corrigindo: ${m}`);
          arq = await renderCorte(p, corrigido);
          // conferência: a nota final depois das correções (só a nota; não remonta de novo)
          const ini2 = corrigido.tipo === "vertical" && corrigido.gancho ? (corrigido.gancho.ate - corrigido.gancho.de) / vel + duracaoTransicao(corrigido.gancho.transicao) : 0;
          const dur2 = ini2 + corrigido.trechos.reduce((s, x) => s + x.ate - x.de, 0) / vel;
          const conf = await revisarCorte(p, corrigido, arq, linhas.join("\n"), dur2, ini2, trad.length > 0, false).catch(() => null);
          if (conf) { revisao.nota_final = conf.revisao.nota; if (conf.revisao.descartado) revisao.descartado = true; }
          console.log(`  nota final depois de corrigir: ${revisao.nota_final ?? "?"}/10${(revisao.nota_final ?? 0) >= 8 ? " · aprovado para postar" : " · fica fora da postagem automática"}`);
          feito = { ...corrigido, revisao };
        } else feito = { ...c, revisao };
      } catch (er) { console.log(`aviso: o agente de contexto não revisou ${c.id} (${(er as Error).message.slice(0, 120)})`); }
    }
    const atual = lerMomentos(p)!;
    const k = atual.cortes.findIndex((y) => y.id === c.id);
    if (k >= 0) { atual.cortes[k] = { ...atual.cortes[k], ...(feito !== c ? { ajustes: feito.ajustes, cenas: feito.cenas, trechos: feito.trechos, headline: feito.headline, gancho: feito.gancho, contexto: feito.contexto, revisao: feito.revisao } : {}), arquivo: arq }; gravarJ(join(p, "momentos.json"), atual); }
  }
  console.log("pronto: todos os cortes montados");
}

export { formatoDo };
