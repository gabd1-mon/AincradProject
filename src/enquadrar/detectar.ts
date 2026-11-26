// Acha rosto, pessoa e bola num quadro, com dois modelos ONNX de licença livre (pasta modelos/):
//   YuNet (rosto, MIT) e YOLOX-s treinado no COCO (pessoa e bola, Apache 2.0), os dois do OpenCV Zoo.
// Os dois recebem 640x640, BGR, sem normalizar. O quadro chega "encaixado": reduzido para caber em 640 e
// completado embaixo/à direita; `razao` desfaz a redução.
import { join } from "node:path";
import * as ort from "onnxruntime-node";

export const LADO = 640;
export const PASTA_MODELOS = join(import.meta.dirname, "..", "..", "modelos");

export type Classe = "rosto" | "pessoa" | "bola";

export interface Caixa {
  classe: Classe;
  /** canto de cima à esquerda, largura e altura, em pixels do quadro original */
  x: number;
  y: number;
  w: number;
  h: number;
  nota: number;
}

/** Quadro RGB 640x640 → tensor BGR planar em float. */
function tensor(rgb: Uint8Array): ort.Tensor {
  const n = LADO * LADO;
  const t = new Float32Array(3 * n);
  for (let i = 0, k = 0; i < n; i++, k += 3) {
    t[i] = rgb[k + 2];
    t[n + i] = rgb[k + 1];
    t[2 * n + i] = rgb[k];
  }
  return new ort.Tensor("float32", t, [1, 3, LADO, LADO]);
}

function iou(a: Caixa, b: Caixa): number {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.w * a.h + b.w * b.h - inter || 1);
}

/** Tira caixas repetidas da mesma coisa. */
export function suprimir(caixas: Caixa[], limite: number): Caixa[] {
  const ficam: Caixa[] = [];
  for (const c of [...caixas].sort((a, b) => b.nota - a.nota)) {
    if (ficam.every((f) => f.classe !== c.classe || iou(f, c) < limite)) ficam.push(c);
  }
  return ficam;
}

export const NOTAS = { rosto: 0.7, pessoa: 0.45, bola: 0.3 };

export class Detectores {
  rosto: ort.InferenceSession;
  objeto: ort.InferenceSession;

  constructor(rosto: ort.InferenceSession, objeto: ort.InferenceSession) {
    this.rosto = rosto;
    this.objeto = objeto;
  }

  static async criar(provedor: "cpu" | "dml" = "cpu"): Promise<Detectores> {
    const op: ort.InferenceSession.SessionOptions = { executionProviders: [provedor] };
    return new Detectores(
      await ort.InferenceSession.create(join(PASTA_MODELOS, "face_detection_yunet_2023mar.onnx"), op),
      await ort.InferenceSession.create(join(PASTA_MODELOS, "object_detection_yolox_2022nov.onnx"), op),
    );
  }

  /** Todas as caixas de um quadro encaixado em 640x640. */
  async detectar(rgb640: Uint8Array, razao: number): Promise<Caixa[]> {
    const t = tensor(rgb640);
    const [r, o] = await Promise.all([this.rosto.run({ input: t }), this.objeto.run({ images: t })]);
    const caixas = [...decodificarYunet(r), ...decodificarYolox(o.output.data as Float32Array)];
    return caixas.map((c) => ({ ...c, x: c.x / razao, y: c.y / razao, w: c.w / razao, h: c.h / razao }));
  }
}

/** Saída do YuNet: para cada passo (8, 16, 32) uma grade com nota, caixa e pontos do rosto. */
export function decodificarYunet(saida: Record<string, ort.Tensor>): Caixa[] {
  const caixas: Caixa[] = [];
  for (const passo of [8, 16, 32]) {
    const cls = saida[`cls_${passo}`].data as Float32Array;
    const obj = saida[`obj_${passo}`].data as Float32Array;
    const bb = saida[`bbox_${passo}`].data as Float32Array;
    const cols = LADO / passo;
    for (let i = 0; i < cls.length; i++) {
      const nota = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i])));
      if (nota < NOTAS.rosto) continue;
      const cx = ((i % cols) + bb[i * 4]) * passo;
      const cy = (Math.floor(i / cols) + bb[i * 4 + 1]) * passo;
      const w = Math.exp(bb[i * 4 + 2]) * passo;
      const h = Math.exp(bb[i * 4 + 3]) * passo;
      caixas.push({ classe: "rosto", x: cx - w / 2, y: cy - h / 2, w, h, nota });
    }
  }
  return suprimir(caixas, 0.3);
}

const PESSOA = 0, BOLA = 32; // índices no COCO

/** Saída do YOLOX: 8400 linhas (grades 80x80, 40x40, 20x20) com caixa, objetividade e 80 classes. */
export function decodificarYolox(d: Float32Array): Caixa[] {
  const caixas: Caixa[] = [];
  let linha = 0;
  for (const passo of [8, 16, 32]) {
    const cols = LADO / passo;
    for (let i = 0; i < cols * cols; i++, linha++) {
      const k = linha * 85;
      const obj = d[k + 4];
      if (obj < 0.2) continue;
      for (const [classe, indice] of [["pessoa", PESSOA], ["bola", BOLA]] as const) {
        const nota = obj * d[k + 5 + indice];
        if (nota < NOTAS[classe]) continue;
        const cx = (d[k] + (i % cols)) * passo;
        const cy = (d[k + 1] + Math.floor(i / cols)) * passo;
        const w = Math.exp(d[k + 2]) * passo;
        const h = Math.exp(d[k + 3]) * passo;
        caixas.push({ classe, x: cx - w / 2, y: cy - h / 2, w, h, nota });
      }
    }
  }
  return suprimir(caixas, 0.45);
}
