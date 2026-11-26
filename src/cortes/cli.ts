// sharingan cortes <etapa> --projeto <pasta> [--id v01,v02] [--texto "..."]
//   etapas: baixar | analisar (áudio, transcrição, energia) | camera [--forcar] | escolher | montar [--id] |
//           ajustar --id v01 --texto "começa antes" | tudo (baixar → analisar → câmera → escolher → montar)
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { chamarClaude, medido } from "../produzir/claude.ts";
import { ajustarCorte } from "./ajustar.ts";
import { baixar, duracaoDoVideo, medirEnergia, salvarInfo, transcreverLive } from "./analisar.ts";
import { acharCamera } from "./camera.ts";
import { escolherMomentos } from "./escolher.ts";
import { fonteDe } from "./projeto.ts";
import { renderTodos } from "./render.ts";
import { dirigirCortes } from "./direcao.ts";

export async function cortesCli(args: string[]) {
  const [etapa, ...resto] = args;
  const { values } = parseArgs({ args: resto, options: { projeto: { type: "string" }, id: { type: "string" }, texto: { type: "string" }, forcar: { type: "boolean" } } });
  if (!values.projeto) throw new Error("uso: sharingan cortes <etapa> --projeto <pasta>");
  const p = resolve(values.projeto);
  const chamar = medido(p, chamarClaude);
  const ids = values.id ? values.id.split(",").map((x) => x.trim()).filter(Boolean) : undefined;
  const analisar = async () => {
    const v = await baixar(p);
    const info = await duracaoDoVideo(v);
    salvarInfo(p, info);
    console.log(`live com ${Math.round(info.duracao / 60)} min, ${info.largura}x${info.altura}`);
    await transcreverLive(p);
    await medirEnergia(p);
    return info;
  };
  const escolher = async () => {
    const info = await duracaoDoVideo(fonteDe(p)!);
    return escolherMomentos(p, chamar, await medirEnergia(p), info.duracao);
  };
  switch (etapa) {
    case "baixar": await baixar(p); break;
    case "analisar": await analisar(); break;
    case "camera": await acharCamera(p, !!values.forcar); break;
    case "escolher": await escolher(); break;
    case "dirigir": await dirigirCortes(p, chamar, ids); break;
    case "montar": await renderTodos(p, ids); break;
    case "ajustar":
      if (!ids?.length) throw new Error("diga qual corte: --id v01");
      { const c = await ajustarCorte(p, ids[0], values.texto ?? "", chamar); console.log(`mudança: ${c.pedidos.at(-1)?.resposta}`); }
      await renderTodos(p, ids);
      break;
    case "tudo":
      await analisar();
      await acharCamera(p);
      await escolher();
      await dirigirCortes(p, chamar);
      await renderTodos(p);
      break;
    default: throw new Error(`etapa desconhecida: ${etapa}`);
  }
}
