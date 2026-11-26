// Exporta o clipe enquadrado com o ffmpeg: cada plano entra como uma entrada própria (começando no quadro
// exato do corte), recebe o recorte dele (posição que anda com o tempo) e vai para o tamanho da saída.
// Os planos são emendados de volta e o áudio original vai junto, sem mexer.
import { rmSync, writeFileSync } from "node:fs";
import { rodar } from "../ferramentas.ts";
import type { Retangulo } from "./area.ts";
import type { PlanoCamera, Ponto } from "./camera.ts";

/** Tira os pontos do meio de um trecho reto (não mudam o caminho, só deixam a expressão maior). */
export function simplificar(ps: { t: number; v: number }[], tolerancia = 0.5): { t: number; v: number }[] {
  if (ps.length <= 2) return ps;
  const fica = [ps[0]];
  for (let i = 1; i < ps.length - 1; i++) {
    const a = fica[fica.length - 1], b = ps[i + 1];
    const previsto = a.v + ((b.v - a.v) * (ps[i].t - a.t)) / Math.max(1e-6, b.t - a.t);
    if (Math.abs(previsto - ps[i].v) > tolerancia) fica.push(ps[i]);
  }
  fica.push(ps[ps.length - 1]);
  return fica;
}

/**
 * Expressão do ffmpeg que liga os pontos com linha reta (t = segundos desde o começo do plano).
 * Escrita como soma de rampas (valor inicial + inclinação × trecho percorrido de cada segmento), sem
 * "if" dentro de "if": o ffmpeg recusa expressão com mais de 100 níveis, e plano longo tem centenas de pontos.
 */
export function expressao(pontos: Ponto[], eixo: "x" | "y", deslocamento: number, inicioPlano: number): string {
  const ps = simplificar(pontos.map((p) => ({ t: p.t - inicioPlano, v: p[eixo] + deslocamento })));
  if (ps.every((p) => p.v === ps[0].v)) return String(ps[0].v);
  const termos = [String(ps[0].v)];
  for (let i = 0; i < ps.length - 1; i++) {
    const a = ps[i], b = ps[i + 1];
    const dt = Math.max(1e-3, b.t - a.t);
    const inclinacao = (b.v - a.v) / dt;
    if (inclinacao !== 0) termos.push(`${inclinacao.toFixed(4)}*clip(t-${a.t.toFixed(3)}\\,0\\,${dt.toFixed(3)})`);
  }
  // soma em pares com parênteses: a profundidade fica log2(N) em vez de N (o ffmpeg recusa acima de ~100)
  const somar = (xs: string[]): string => (xs.length === 1 ? xs[0] : `(${somar(xs.slice(0, xs.length >> 1))}+${somar(xs.slice(xs.length >> 1))})`);
  return somar(termos);
}

export interface Saida {
  largura: number;
  altura: number;
  fps: number;
  /** fundo dos planos em pé: desfoque de 0 a 1 (1 = raio de 5% da altura) e opacidade sobre o preto */
  desfoque?: number;
  opacidade_fundo?: number;
}

/**
 * Plano em pé com fundo desfocado: o vídeo inteiro na altura da tela, no meio, e atrás o mesmo vídeo
 * ampliado até cobrir a tela, desfocado e escurecido (opacidade sobre o preto).
 */
export function filtroDesfoque(entrada: string, p: PlanoCamera, saida: Saida, rotulo: string): string {
  const { largura: W, altura: H } = saida;
  const sigma = Math.max(0.5, (saida.desfoque ?? 0.44) * 0.05 * H).toFixed(1);
  const op = (saida.opacidade_fundo ?? 0.6).toFixed(3);
  const { x, y } = p.pontos[0];
  return (
    `${entrada}crop=${p.w}:${p.h}:${x}:${y},split[f${rotulo}][n${rotulo}];` +
    `[f${rotulo}]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=${sigma},` +
    `colorchannelmixer=rr=${op}:gg=${op}:bb=${op}[fd${rotulo}];` +
    `[n${rotulo}]scale=-2:${H}:flags=lanczos[nd${rotulo}];` +
    `[fd${rotulo}][nd${rotulo}]overlay=(W-w)/2:0,setsar=1,fps=${saida.fps}[v${rotulo}]`
  );
}

export async function exportar(video: string, area: Retangulo, planos: PlanoCamera[], fpsOriginal: number, saida: Saida, arquivo: string, temAudio: boolean) {
  const args = ["-v", "error", "-nostdin", "-y"];
  const filtros: string[] = [];
  planos.forEach((p, i) => {
    const quadros = Math.max(1, Math.round((p.ate_s - p.de_s) * fpsOriginal));
    // começa um quarto de quadro antes para não perder o primeiro quadro do plano por arredondamento
    args.push("-ss", Math.max(0, p.de_s - 0.25 / fpsOriginal).toFixed(4), "-i", video);
    const inicio = `[${i}:v]trim=end_frame=${quadros},setpts=PTS-STARTPTS,`;
    if (p.layout === "desfoque") {
      const fixo = { ...p, pontos: [{ ...p.pontos[0], x: p.pontos[0].x + area.x, y: p.pontos[0].y + area.y }] };
      filtros.push(filtroDesfoque(inicio, fixo, saida, String(i)));
      return;
    }
    const x = expressao(p.pontos, "x", area.x, p.de_s);
    const y = expressao(p.pontos, "y", area.y, p.de_s);
    filtros.push(
      `${inicio}crop=${p.w}:${p.h}:${x}:${y},` +
        `scale=${saida.largura}:${saida.altura}:flags=lanczos,setsar=1,fps=${saida.fps}[v${i}]`,
    );
  });
  filtros.push(`${planos.map((_, i) => `[v${i}]`).join("")}concat=n=${planos.length}:v=1:a=0[v]`);
  args.push("-i", video);
  // o filtro vai num arquivo: com muitos planos ele passa do limite de tamanho da linha de comando do Windows
  const roteiro = `${arquivo}.filtro.txt`;
  writeFileSync(roteiro, filtros.join(";\n"));
  args.push("-/filter_complex", roteiro, "-map", "[v]");
  if (temAudio) args.push("-map", `${planos.length}:a:0`, "-c:a", "aac", "-b:a", "192k", "-shortest");
  args.push("-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", arquivo);
  try {
    await rodar("ffmpeg", args);
  } finally {
    rmSync(roteiro, { force: true });
  }
}
