// Mostra o que os detectores acham num instante do vídeo: grava um JPG com as caixas desenhadas
// (rosto em amarelo, pessoa em verde, bola em vermelho) e a área útil em azul.
//
// uso: node scripts/ver-deteccao.ts <video> <segundo> <saida.jpg>
import { rodar } from "../src/ferramentas.ts";
import { lerFicha } from "../src/medir/ficha.ts";
import { medirAreaUtil } from "../src/enquadrar/area.ts";
import { Detectores } from "../src/enquadrar/detectar.ts";
import { encaixe, quadrosEncaixados } from "../src/enquadrar/quadros.ts";

const [video, seg, saida] = process.argv.slice(2);
const t = Number(seg);
const ficha = await lerFicha(video);
const { area } = await medirAreaUtil(video, ficha);
const det = await Detectores.criar();
const { razao } = encaixe(area);
let caixas: Awaited<ReturnType<Detectores["detectar"]>> = [];
for await (const q of quadrosEncaixados(video, area, 1000, t, 0.5)) {
  caixas = await det.detectar(q, razao);
  break;
}
const cor = { rosto: "yellow", pessoa: "lime", bola: "red" };
const caixasFiltro = caixas.map(
  (c) => `drawbox=x=${Math.round(area.x + c.x)}:y=${Math.round(area.y + c.y)}:w=${Math.round(c.w)}:h=${Math.round(c.h)}:color=${cor[c.classe]}:t=3`,
);
const filtro = [`drawbox=x=${area.x}:y=${area.y}:w=${area.w}:h=${area.h}:color=blue:t=2`, ...caixasFiltro].join(",");
await rodar("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", filtro, saida]);
console.log(JSON.stringify({ area, caixas: caixas.map((c) => ({ ...c, x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.w), h: Math.round(c.h), nota: Math.round(c.nota * 100) / 100 })) }));
