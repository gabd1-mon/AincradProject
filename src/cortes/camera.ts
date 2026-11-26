// Acha a câmera do streamer dentro da live. Olha ~24 quadros espalhados pela live inteira:
// 1) o rosto (YuNet) que aparece quase sempre no mesmo lugar é o do streamer;
// 2) em volta dele, o quarto do streamer quase não muda entre os quadros, e o jogo muda o tempo todo: a borda da
//    câmera é onde a variação dá o salto. Sem esse salto claro, usa uma caixa proporcional ao rosto.
// A pessoa confere e pode redesenhar a caixa na aba Cortes (camera.json "manual").
import { existsSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../ferramentas.ts";
import { Detectores, LADO, type Caixa } from "../enquadrar/detectar.ts";
import { duracaoDoVideo } from "./analisar.ts";
import { fonteDe, gravarJ, lerCamera, type Camera } from "./projeto.ts";

type Ret = { x: number; y: number; w: number; h: number };

async function quadro(video: string, t: number, w: number, h: number): Promise<Uint8Array> {
  const r = await rodar("ffmpeg", ["-v", "error", "-ss", t.toFixed(2), "-i", video, "-frames:v", "1", "-vf", `scale=${w}:${h}:flags=area,pad=${LADO}:${LADO}:0:0:color=0x727272`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]);
  if (r.stdout.length < LADO * LADO * 3) throw new Error("quadro vazio");
  return new Uint8Array(r.stdout.subarray(0, LADO * LADO * 3));
}

const mediana = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** Agrupa rostos que aparecem no mesmo lugar em quadros diferentes; devolve o grupo que mais aparece. */
export function rostoFixo(porQuadro: Caixa[][], largura: number): { caixa: Ret; quadros: number[] } | null {
  const grupos: { cx: number; cy: number; w: number; caixas: Caixa[]; quadros: Set<number> }[] = [];
  porQuadro.forEach((cs, i) => {
    for (const c of cs) {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      const g = grupos.find((g) => Math.hypot(g.cx - cx, g.cy - cy) < largura * 0.06 && c.w / g.w > 0.6 && c.w / g.w < 1.6);
      if (g) { g.caixas.push(c); g.quadros.add(i); }
      else grupos.push({ cx, cy, w: c.w, caixas: [c], quadros: new Set([i]) });
    }
  });
  const melhor = grupos.sort((a, b) => b.quadros.size - a.quadros.size)[0];
  if (!melhor || melhor.quadros.size < Math.max(3, porQuadro.length * 0.2)) return null;
  const cs = melhor.caixas;
  return {
    caixa: { x: mediana(cs.map((c) => c.x)), y: mediana(cs.map((c) => c.y)), w: mediana(cs.map((c) => c.w)), h: mediana(cs.map((c) => c.h)) },
    quadros: [...melhor.quadros],
  };
}

/** Caixa padrão em volta do rosto (webcam comum: rosto no terço de cima, ombros aparecendo). */
export function caixaPeloRosto(f: Ret, W: number, H: number): Ret {
  const w = Math.min(W, f.w * 3.6), h = Math.min(H, f.h * 3.1);
  const x = Math.min(Math.max(0, f.x + f.w / 2 - w / 2), W - w);
  const y = Math.min(Math.max(0, f.y - f.h * 0.9), H - h);
  return { x, y, w, h };
}

/**
 * Bordas da câmera: a borda de uma webcam sobreposta é uma linha reta que fica no mesmo lugar em todos os quadros,
 * enquanto as bordas do jogo andam. Para cada coluna (e linha) perto do rosto, mede a força da borda em cada quadro
 * e fica com a MEDIANA entre os quadros: só borda que existe em mais da metade da live passa. `cinzas` são os
 * quadros em cinza (w x h); `f` é o rosto e `base` a caixa padrão, na mesma escala. Lado sem borda clara usa a base.
 */
export function bordasDaCamera(cinzas: Float32Array[], w: number, h: number, f: Ret, base: Ret): { caixa: Ret; lados: number } {
  const px = (g: Float32Array, x: number, y: number) => g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  const ri = Math.round;
  // força da borda vertical na coluna x (média nas linhas da faixa do rosto), mediana entre os quadros
  const forcaColuna = (x: number) => mediana(cinzas.map((g) => { let s = 0, n = 0; for (let y = ri(f.y - 0.3 * f.h); y <= ri(f.y + 1.5 * f.h); y += 1) { s += Math.abs(px(g, x + 1, y) - px(g, x - 1, y)); n++; } return s / n; }));
  const forcaLinha = (y: number) => mediana(cinzas.map((g) => { let s = 0, n = 0; for (let x = ri(f.x - 0.5 * f.w); x <= ri(f.x + 1.5 * f.w); x += 1) { s += Math.abs(px(g, x, y + 1) - px(g, x, y - 1)); n++; } return s / n; }));
  let lados = 0;
  const lado = (de: number, ate: number, forca: (k: number) => number, padrao: number, borda: number) => {
    const ks: number[] = [];
    for (let k = ri(de); de > ate ? k >= ate : k <= ate; k += de > ate ? -1 : 1) ks.push(k);
    if (!ks.length) return padrao;
    const fs = ks.map(forca);
    const i = fs.indexOf(Math.max(...fs));
    if (fs[i] > 12 && fs[i] > mediana(fs) * 3) { lados++; return ks[i]; }
    // sem borda clara: se a caixa padrão passa da tela, a câmera encosta na borda da tela
    return Math.abs(padrao - borda) < Math.abs(ks.at(-1)! - borda) + 2 ? borda : padrao;
  };
  const esq = lado(f.x - 0.3 * f.w, Math.max(1, f.x - 6 * f.w), forcaColuna, base.x, 0);
  const dir = lado(f.x + 1.3 * f.w, Math.min(w - 2, f.x + 7 * f.w), forcaColuna, base.x + base.w, w);
  // o rosto costuma ficar colado no topo da câmera: começa logo acima dele
  const topo = lado(f.y - 0.05 * f.h, Math.max(1, f.y - 4 * f.h), forcaLinha, base.y, 0);
  const pe = lado(f.y + 1.4 * f.h, Math.min(h - 2, f.y + 6 * f.h), forcaLinha, base.y + base.h, h);
  return { caixa: { x: esq, y: topo, w: dir - esq, h: pe - topo }, lados };
}

export async function acharCamera(p: string, forcar = false): Promise<Camera> {
  const atual = lerCamera(p);
  if (atual && (!forcar || atual.manual)) return atual;
  const video = fonteDe(p);
  if (!video) throw new Error("ainda não tem o vídeo da live");
  const { duracao, largura: W, altura: H } = await duracaoDoVideo(video);
  const razao = Math.min(LADO / W, LADO / H);
  const w = Math.max(2, Math.round(W * razao)), h = Math.max(2, Math.round(H * razao));
  const N = 24;
  const tempos = Array.from({ length: N }, (_, i) => duracao * (0.05 + (0.9 * i) / (N - 1)));
  console.log(`procurando a câmera do streamer em ${N} quadros da live`);
  const det = await Detectores.criar();
  const rostos: Caixa[][] = [];
  const cinzas: Float32Array[] = [];
  for (const t of tempos) {
    let rgb: Uint8Array;
    try { rgb = await quadro(video, t, w, h); } catch { continue; }
    rostos.push((await det.detectar(rgb, razao)).filter((c) => c.classe === "rosto"));
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * LADO + x) * 3; g[y * w + x] = 0.299 * rgb[k] + 0.587 * rgb[k + 1] + 0.114 * rgb[k + 2]; }
    cinzas.push(g);
  }
  const fixo = rostoFixo(rostos, W);
  let cam: Camera;
  if (!fixo) {
    cam = { caixa: null, largura: W, altura: H, tipo: "nenhuma", confianca: 0, manual: false, quadro_s: tempos[Math.floor(N / 2)] };
    console.log("não achei a câmera do streamer (sem rosto fixo na live). Os moldes com câmera viram tela inteira; dá para marcar a câmera à mão.");
  } else if (fixo.caixa.w > W * 0.2) {
    cam = { caixa: { x: 0, y: 0, w: W, h: H }, largura: W, altura: H, tipo: "cheia", confianca: fixo.quadros.length / rostos.length, manual: false, quadro_s: tempos[fixo.quadros[0]] };
    console.log("a live é quase toda a câmera (conversa): uso a tela inteira como câmera");
  } else {
    const esc = (r: Ret, k: number) => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k });
    const base = caixaPeloRosto(fixo.caixa, W, H);
    const { caixa: achada, lados } = bordasDaCamera(cinzas, w, h, esc(fixo.caixa, razao), esc(base, razao));
    // caixa estranha (menor que o rosto ou gigante): fica a padrão
    const ok = achada.w > fixo.caixa.w * razao * 1.4 && achada.h > fixo.caixa.h * razao * 1.4 && achada.w < w * 0.7 && achada.h < h * 0.8;
    const caixa = ok ? esc(achada, 1 / razao) : base;
    const arred = (r: Ret) => {
      const x = Math.max(0, Math.round(r.x / 2) * 2), y = Math.max(0, Math.round(r.y / 2) * 2);
      return { x, y, w: Math.min(W - x, Math.round(r.w / 2) * 2), h: Math.min(H - y, Math.round(r.h / 2) * 2) };
    };
    cam = { caixa: arred(caixa), largura: W, altura: H, tipo: "canto", confianca: Math.round((fixo.quadros.length / rostos.length) * (ok ? 0.5 + lados / 8 : 0.4) * 100) / 100, manual: false, quadro_s: tempos[fixo.quadros[Math.floor(fixo.quadros.length / 2)]] };
    console.log(`câmera achada (${ok ? `${lados} de 4 bordas vistas` : "pelo tamanho do rosto"}): ${JSON.stringify(cam.caixa)} (rosto em ${fixo.quadros.length} de ${rostos.length} quadros)`);
  }
  gravarJ(join(p, "camera.json"), cam);
  await quadroDaCamera(p, cam.quadro_s);
  return cam;
}

/** Um quadro da live (960 px) para a pessoa conferir a caixa da câmera na aba. */
export async function quadroDaCamera(p: string, t: number) {
  const video = fonteDe(p);
  if (!video) return;
  const f = join(p, "camera.jpg");
  await rodar("ffmpeg", ["-y", "-v", "error", "-ss", t.toFixed(2), "-i", video, "-frames:v", "1", "-vf", "scale=960:-2", "-q:v", "4", f]);
  return existsSync(f) ? f : undefined;
}

/** Em quantos quadros (0 a 1) de um vídeo aparece um rosto com o centro dentro da caixa. Serve para ver se a câmera
 *  guardada ainda está no lugar: o streamer pode mudar a câmera de canto no meio da live. */
export async function rostoNaCaixa(video: string, caixa: Ret, n = 6): Promise<number> {
  const { duracao, largura: W, altura: H } = await duracaoDoVideo(video);
  const razao = Math.min(LADO / W, LADO / H);
  const w = Math.max(2, Math.round(W * razao)), h = Math.max(2, Math.round(H * razao));
  const det = await Detectores.criar();
  let vistos = 0, dentro = 0;
  for (let i = 0; i < n; i++) {
    let rgb: Uint8Array;
    try { rgb = await quadro(video, duracao * (0.1 + (0.8 * i) / Math.max(1, n - 1)), w, h); } catch { continue; }
    vistos++;
    const rostos = (await det.detectar(rgb, razao)).filter((c) => c.classe === "rosto");
    if (rostos.some((r) => { const cx = r.x + r.w / 2, cy = r.y + r.h / 2; return cx >= caixa.x && cx <= caixa.x + caixa.w && cy >= caixa.y && cy <= caixa.y + caixa.h; })) dentro++;
  }
  return vistos ? dentro / vistos : 1;
}
