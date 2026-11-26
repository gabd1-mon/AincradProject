// Prévia de 5 s de um molde para o cartão da aba Moldes: renderiza a composição em 540x960, sem som (o cartão toca
// mudo, em laço) e grava em moldes-prontos/<molde>/previa.mp4.
//
// uso: node scripts/previa-molde.ts <molde> [composição] [props.json]
//   padrão: composição previa-<molde>; com props.json (ex.: estilo-livre + tema), usa essas props
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { garantirModelo } from "../src/modelos3d/modelos.ts";

const [molde, id = `previa-${molde}`, props] = process.argv.slice(2);
if (!molde) throw new Error("uso: node scripts/previa-molde.ts <molde> [composição] [props.json]");
const RAIZ = join(import.meta.dirname, "..");
// a prévia 3D usa o burro do catálogo (baixa se faltar)
if (molde === "3d-explicativo") await garantirModelo("burro");
const inputProps = props ? JSON.parse(readFileSync(props, "utf8")) : undefined;
const serveUrl = await bundle({ entryPoint: join(RAIZ, "graficos", "index.ts"), publicDir: join(RAIZ, "graficos", "public") });
const comp = await selectComposition({ serveUrl, id, inputProps });
const saida = join(RAIZ, "moldes-prontos", molde, "previa.mp4");
await renderMedia({ composition: { ...comp, durationInFrames: Math.min(comp.durationInFrames, 150) }, serveUrl, inputProps, codec: "h264", crf: 26, scale: 0.5, muted: true, outputLocation: saida });
console.log(`prévia → ${saida}`);
