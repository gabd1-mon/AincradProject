// Folha de miniaturas de uma composição do Remotion: renderiza quadros soltos (com as props de amostra) e junta
// numa imagem só, para dar nota nas peças sem renderizar o vídeo inteiro.
//
// uso: node scripts/folha-molde.ts <composição> <saída.jpg> [quadro,quadro,...] [projeto]
//   padrão: meio e fim de cada 2 s, com as props de amostra; com [projeto], usa as cenas do cenas.json dele
//   (1 quadro no meio e 1 no fim de cada cena) no formato do formato.json; com [props.json], usa essas props
import "../src/pasta-temp.ts";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { rodar } from "../src/ferramentas.ts";
import { garantirTexturasDe, prepararModelos3D, publicarTmp } from "../src/modelos3d/modelos.ts";
import { anexarPalavras, palavrasDoProjeto } from "../src/fala/legenda.ts";
import { soltarTrava, tentarTravar } from "../src/trava-render.ts";

// --mascara: pinta por cima as faixas das interfaces do Instagram e do TikTok (área segura, vídeo vertical)
const mascara = process.argv.includes("--mascara");
const [id = "pixel-art", saida = "folha.jpg", lista, projeto] = process.argv.slice(2).filter((a) => a !== "--mascara");
// avisos das peças (<Seguro>) quando um texto sai da área segura
const avisos = new Set<string>();
const onBrowserLog = (l: { text: string }) => { if (l.text.includes("[area-segura]")) avisos.add(l.text.replace(/^.*\[area-segura\]\s*/, "")); };
// cenas do plano como props da composição (só gráficos; a narração fica de fora)
const ler = (n: string) => JSON.parse(readFileSync(join(projeto!, n), "utf8"));
const formato = projeto && existsSync(join(projeto, "formato.json")) ? ler("formato.json") : { largura: 1080, altura: 1920 };
const inputProps = projeto?.endsWith(".json")
  ? JSON.parse(readFileSync(projeto, "utf8"))
  : projeto
  ? {
      narracao: "sons/grave.wav", largura: formato.largura, altura: formato.altura, duracao_s: ler("cenas.json").narracao.duracao_s,
      // com as palavras e os tempos delas (legenda de uma palavra por vez, igual ao vídeo montado)
      cenas: anexarPalavras(ler("cenas.json").cenas.map((c: any) => ({ id: c.id, de_s: c.de_s, ate_s: c.ate_s, tipo: c.visual.tipo, modelo: c.visual.modelo, dados: c.visual.dados, transicao: c.transicao, sons: [], texto_na_tela: c.texto_na_tela, fala: c.fala })), palavrasDoProjeto(projeto)),
      // ficha de estilo do molde (kit dos moldes de referência)
      tema: existsSync(join(projeto, "molde.json")) && existsSync(join(ler("molde.json").pasta, "tema.json")) ? JSON.parse(readFileSync(join(ler("molde.json").pasta, "tema.json"), "utf8")) : undefined,
    }
  : undefined;
const RAIZ = join(import.meta.dirname, "..");
const faixa = (x: string, y: string, w: string, h: string) => `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=red@0.32:t=fill,`;
const MASCARA = faixa("0", "0", "iw", "ih*250/1920") + faixa("0", "ih*1470/1920", "iw", "ih*450/1920") + faixa("iw*940/1080", "0", "iw*140/1080", "ih") + faixa("0", "0", "iw*60/1080", "ih");
// um render por vez: graficos/public/tmp é de todos (a montagem apaga o que não é dela)
for (let avisado = 0; ; ) {
  const dono = tentarTravar(`folha ${id}`);
  if (!dono) break;
  if (Date.now() - avisado > 60_000) { console.log(`na fila: esperando o render de "${dono.quem}" terminar`); avisado = Date.now(); }
  await new Promise((r) => setTimeout(r, 3000));
}
process.on("exit", () => soltarTrava());
const tmp = join(RAIZ, "graficos", "public", "tmp", "folha");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
// animais/objetos 3D das cenas: da pasta do vídeo (baixa o que faltar) para tmp/folha, que some no fim (como na montagem)
if (inputProps?.cenas) {
  await prepararModelos3D(inputProps.cenas, projeto && !projeto.endsWith(".json") ? projeto : null, console.log, (a) => publicarTmp(a, "folha"));
  await garantirTexturasDe(inputProps);
}
const serveUrl = await bundle({ entryPoint: join(RAIZ, "graficos", "index.ts"), publicDir: join(RAIZ, "graficos", "public") });
// um navegador só para todos os quadros (abrir um por quadro passava do tempo com a máquina ocupada)
const navegador = await openBrowser("chrome");
const comp = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: navegador, timeoutInMilliseconds: 120000 });
const porCena = inputProps?.cenas.flatMap((c: { de_s: number; ate_s: number }) => [Math.round(((c.de_s + c.ate_s) / 2) * 30), Math.max(0, Math.round(c.ate_s * 30) - 3)]);
const quadros = lista && lista !== "-" ? lista.split(",").map(Number) : porCena ?? Array.from({ length: Math.floor(comp.durationInFrames / 60) }, (_, i) => [i * 60 + 24, i * 60 + 52]).flat();
// saída sem .jpg/.png = pasta: 1 imagem por cena (o meio dela), com o id da cena no nome (briefing da plataforma)
if (!/\.(jpe?g|png)$/i.test(saida) && inputProps?.cenas) {
  mkdirSync(saida, { recursive: true });
  for (const c of inputProps.cenas as { id: string; de_s: number; ate_s: number }[]) {
    await renderStill({ composition: comp, serveUrl, inputProps, frame: Math.min(Math.round(((c.de_s + c.ate_s) / 2) * 30), comp.durationInFrames - 1), output: join(saida, `${c.id}.jpg`), imageFormat: "jpeg", jpegQuality: 80, scale: 0.35, onBrowserLog, puppeteerInstance: navegador, timeoutInMilliseconds: 120000 });
    console.log(`cena ${c.id}`);
  }
  rmSync(tmp, { recursive: true, force: true });
  process.exit(0);
}
for (const [i, q] of quadros.entries()) {
  await renderStill({ composition: comp, serveUrl, inputProps, frame: Math.min(q, comp.durationInFrames - 1), output: join(tmp, `q${String(i).padStart(3, "0")}.png`), scale: 0.3, onBrowserLog, puppeteerInstance: navegador, timeoutInMilliseconds: 120000 });
  console.log(`quadro ${q}`);
}
const colunas = Math.min(8, quadros.length);
await rodar("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", join(tmp, "q%03d.png"), "-vf", `${mascara && comp.height / comp.width > 1.2 ? MASCARA : ""}tile=${colunas}x${Math.ceil(quadros.length / colunas)}:padding=6:color=white`, "-frames:v", "1", "-q:v", "3", saida]);
rmSync(tmp, { recursive: true, force: true });
console.log(`folha → ${saida}`);

if (avisos.size) {
  console.log(`\n⚠ ${avisos.size} texto(s) fora da área segura dos apps:`);
  for (const a of avisos) console.log(`  · ${a}`);
}
