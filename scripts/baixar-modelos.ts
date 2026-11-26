// Baixa os modelos de detecção (OpenCV Zoo) para modelos/ e confere a impressão digital (sha256).
// YuNet (rosto): MIT. YOLOX-s (pessoa e bola): Apache 2.0. As licenças ficam em modelos/LICENSE_*.txt.
//
// uso: node scripts/baixar-modelos.ts
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PASTA = join(import.meta.dirname, "..", "modelos");
const BASE = "https://github.com/opencv/opencv_zoo/raw/main/models";
const MODELOS = [
  { arquivo: "face_detection_yunet_2023mar.onnx", url: `${BASE}/face_detection_yunet/face_detection_yunet_2023mar.onnx`, sha256: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4" },
  { arquivo: "object_detection_yolox_2022nov.onnx", url: `${BASE}/object_detection_yolox/object_detection_yolox_2022nov.onnx`, sha256: "c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063" },
];

const hash = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
for (const m of MODELOS) {
  const destino = join(PASTA, m.arquivo);
  if (existsSync(destino) && hash(readFileSync(destino)) === m.sha256) {
    console.log(`ok (já estava): ${m.arquivo}`);
    continue;
  }
  const r = await fetch(m.url);
  if (!r.ok) throw new Error(`falhou ao baixar ${m.url}: ${r.status}`);
  const dados = new Uint8Array(await r.arrayBuffer());
  if (hash(dados) !== m.sha256) throw new Error(`${m.arquivo}: impressão digital diferente da esperada; não gravei`);
  writeFileSync(destino, dados);
  console.log(`baixado: ${m.arquivo}`);
}
