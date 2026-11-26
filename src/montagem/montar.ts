// Etapa 5: monta o vídeo a partir do plano de cenas APROVADO no briefing.
// 1. Cada trecho de clipe é cortado do original e enquadrado (Etapa 2): 16:9 cheio, assunto no centro. Fica
//    guardado por trecho (mudar uma cena não refaz as outras).
// 2. O Remotion monta narração + cenas + gráficos + transições + efeitos (graficos/Documentario.tsx).
// 3. O volume final vai para -14 LUFS (padrão do YouTube) em duas passadas.
// 4. Confere o resultado com o medidor da Etapa 1: duração, borda preta, ritmo, volume.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import type { CenaMontada, PropsDocumentario } from "../../graficos/Documentario.tsx";
import { apagarPacote, rodar, tempNoProjeto } from "../ferramentas.ts";
import { enquadrarClipe } from "../enquadrar/enquadrar.ts";
import { Detectores } from "../enquadrar/detectar.ts";
import { medirVideo } from "../medir/medir.ts";
import type { Modo } from "../modos.ts";
import { comparar, type Perfil } from "../perfil.ts";
import type { Plano } from "../plano/esquema.ts";
import { recortarQuadro } from "../recorte.ts";
import { rastrearRosto } from "./rastro.ts";
import { garantirTexturasDe, prepararModelos3D } from "../modelos3d/modelos.ts";
import { anexarPalavras, palavrasDoProjeto } from "../fala/legenda.ts";
import { acharTrilha, moldeDoProjeto, sonsDoMolde } from "./sons.ts";
import { renderizarNoBlender } from "./blender.ts";
import { eventosDe, montarEfeitos } from "./efeitos.ts";
import { filtroDoAcabamento } from "../produzir/pedidos.ts";
import { comTravaDeRender } from "../trava-render.ts";
import type { Tratamento } from "../produzir/tratamento.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const PUBLICO = join(RAIZ, "graficos", "public");

export interface OpcoesMontar {
  /** pasta do projeto (cenas.json, catálogo, narração) */
  projeto: string;
  /** pasta onde estão os clipes do catálogo */
  pastaClipes: string;
  /** narração usada no vídeo (a decupada, se tiver) */
  narracao: string;
  modo: Modo;
  perfil?: Perfil | null;
  /** prévia: metade da resolução, para conferir rápido */
  previa?: boolean;
  /** só as primeiras N cenas (teste) */
  ateCena?: number;
  aviso?: (m: string) => void;
}

/** Apaga de graficos/public/tmp o que `usados` (texto com os caminhos, ex.: as props) não cita. */
export function limparTmp(usados: string): number {
  const pasta = join(PUBLICO, "tmp");
  if (!existsSync(pasta)) return 0;
  let n = 0;
  for (const nome of readdirSync(pasta)) {
    if (!usados.includes(`tmp/${nome}`)) { rmSync(join(pasta, nome), { force: true, recursive: true }); n++; }
  }
  return n;
}

/** Copia para graficos/public/tmp com nome estável e devolve o caminho que o Remotion enxerga. */
function publicar(arquivo: string): string {
  const nome = createHash("sha1").update(readFileSync(arquivo)).digest("hex").slice(0, 16) + extname(arquivo);
  mkdirSync(join(PUBLICO, "tmp"), { recursive: true });
  const destino = join(PUBLICO, "tmp", nome);
  if (!existsSync(destino)) copyFileSync(arquivo, destino);
  return `tmp/${nome}`;
}

export type Caixa = { x: number; y: number; w: number; h: number };

/**
 * Filtro do ffmpeg (-filter_complex) que borra cada caixa (fração do quadro) com uma margem e escurece um pouco:
 * fica um "vidro fosco" no lugar do logo da emissora. A saída do filtro se chama [v].
 */
export function filtroBorrarLogos(logos: Caixa[], margem = 0.012): string {
  const partes: string[] = [];
  let atual = "0:v";
  logos.forEach((l, i) => {
    const x = Math.max(0, l.x - margem), y = Math.max(0, l.y - margem);
    const w = Math.min(1 - x, l.w + 2 * margem), h = Math.min(1 - y, l.h + 2 * margem);
    const f = (n: number) => n.toFixed(4);
    const saida = i === logos.length - 1 ? "v" : `v${i}`;
    partes.push(`[${atual}]split[base${i}][rec${i}]`);
    partes.push(`[rec${i}]crop=trunc(iw*${f(w)}/2)*2:trunc(ih*${f(h)}/2)*2:trunc(iw*${f(x)}):trunc(ih*${f(y)}),boxblur=luma_radius='min(18,min(w,h)/2-1)':luma_power=3:chroma_radius='min(9,min(cw,ch)/2-1)':chroma_power=3,eq=brightness=-0.04[fosco${i}]`);
    partes.push(`[base${i}][fosco${i}]overlay=trunc(W*${f(x)}):trunc(H*${f(y)})[${saida}]`);
    atual = saida;
  });
  return partes.join(";");
}

/**
 * Vídeo da pessoa (narração gravada em vídeo, uma parte só), cortado com os mesmos trechos da decupagem da voz e
 * no tamanho do formato, para a peça lv_pessoa mostrar a fala no tempo certo. Sem vídeo, devolve null.
 */
async function arollDecupado(projeto: string, pasta: string, formato: { largura: number; altura: number }, avisar: (m: string) => void): Promise<string | null> {
  const dir = join(projeto, "narracao-partes");
  const partes = existsSync(dir) ? readdirSync(dir).filter((f) => /.(wav|mp3|m4a|aac|flac|ogg|mp4|mov|mkv|webm|m4v)$/i.test(f)) : [];
  if (partes.length !== 1 || !/.(mp4|mov|mkv|webm|m4v)$/i.test(partes[0])) return null;
  const fonte = join(dir, partes[0]);
  const arqDecup = join(projeto, "decupagem.json");
  const trechos: { de: number; ate: number }[] = existsSync(arqDecup) ? JSON.parse(readFileSync(arqDecup, "utf8")).trechos : [];
  const saida = join(pasta, "aroll.mp4");
  const chave = JSON.stringify({ fonte, trechos, formato });
  if (existsSync(saida) && existsSync(saida + ".chave") && readFileSync(saida + ".chave", "utf8") === chave) return saida;
  avisar("cortando o vídeo da pessoa igual à voz");
  const { largura: w, altura: h } = formato;
  const ajuste = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=30,setsar=1`;
  const filtro = trechos.length
    ? trechos.map((t, i) => `[0:v]trim=start=${t.de}:end=${t.ate},setpts=PTS-STARTPTS[v${i}]`).join(";") + ";" + trechos.map((_, i) => `[v${i}]`).join("") + `concat=n=${trechos.length}:v=1:a=0,${ajuste}[v]`
    : `[0:v]${ajuste}[v]`;
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", fonte, "-filter_complex", filtro, "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", saida]);
  writeFileSync(saida + ".chave", chave);
  return saida;
}

/** Corta o trecho do clipe, borra os logos de emissora e enquadra (com cache por trecho). */
async function segmentoEnquadrado(clipe: string, inicio: number, duracao: number, modo: Modo, pasta: string, det: Detectores, logos: Caixa[] = []): Promise<string> {
  const chave = createHash("sha1").update(`${clipe}|${inicio.toFixed(3)}|${duracao.toFixed(3)}|${JSON.stringify(modo.enquadramento)}|${JSON.stringify(logos)}|v1`).digest("hex").slice(0, 16);
  const final = join(pasta, `${chave}.mp4`);
  if (existsSync(final)) return final;
  mkdirSync(pasta, { recursive: true });
  const corte = join(pasta, `${chave}_corte.mp4`);
  // um pouco a mais no fim, para a cena nunca ficar sem imagem por arredondamento
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-ss", inicio.toFixed(3), "-i", clipe, "-t", (duracao + 0.15).toFixed(3), ...(logos.length ? ["-filter_complex", filtroBorrarLogos(logos), "-map", "[v]"] : []), "-an", "-c:v", "libx264", "-crf", "14", "-preset", "fast", "-pix_fmt", "yuv420p", corte]);
  const e = await enquadrarClipe(corte, modo, join(pasta, chave), { detectores: det });
  copyFileSync(join(pasta, chave, `${basename(corte, ".mp4")}_${modo.nome}.mp4`), final);
  writeFileSync(join(pasta, `${chave}.json`), JSON.stringify({ clipe: basename(clipe), inicio, duracao, planos: e.planos.map((p) => ({ assunto: p.assunto, layout: p.layout, zoom: p.zoom, ampliacao: p.ampliacao })), conferencia: e.conferencia }, null, 1));
  return final;
}

/** Leva um áudio para `alvo` LUFS em duas passadas (mede, depois aplica a correção linear). */
export async function nivelar(entrada: string, saida: string, alvo: number, pico = -2): Promise<void> {
  const { stderr } = await rodar("ffmpeg", ["-hide_banner", "-nostdin", "-i", entrada, "-vn", "-af", `loudnorm=I=${alvo}:TP=${pico}:LRA=7:print_format=json`, "-f", "null", "-"]);
  const m = JSON.parse(stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1));
  // áudio mudo (vídeo sem voz): não há o que nivelar, só converte
  if (!Number.isFinite(Number(m.input_i))) {
    await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", entrada, "-vn", "-ar", "48000", "-c:a", "pcm_s16le", saida]);
    return;
  }
  await rodar("ffmpeg", [
    "-v", "error", "-nostdin", "-y", "-i", entrada, "-vn",
    "-af", `loudnorm=I=${alvo}:TP=${pico}:LRA=7:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    "-ar", "48000", "-c:a", "pcm_s16le", saida,
  ]);
}

/** Volume integrado (LUFS) de um áudio. */
export async function medirLufs(arquivo: string): Promise<number> {
  const { stderr } = await rodar("ffmpeg", ["-hide_banner", "-nostdin", "-i", arquivo, "-vn", "-af", "ebur128", "-f", "null", "-"]);
  const m = [...stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  if (!m) throw new Error(`não consegui medir o volume de ${arquivo}`);
  return Number(m[1]);
}

export interface TrechoTrilha {
  de_s: number;
  ate_s: number;
  clima: string;
  /** volume deste trecho em relação à base, em dB (+6 = clímax, -12 = quase some, pausa dramática) */
  nivel_db?: number;
  /** a música entra subindo devagar por tantos segundos (crescendo de suspense); sem isso, cruza em 2 s */
  subida_s?: number;
}

/** Trechos da trilha a partir das mudanças de clima do plano (cada um vai até o próximo, o último até o fim). */
export function trechosDaTrilha(mudancas: { de_s: number; clima: string; nivel_db?: number; subida_s?: number }[], duracao: number): TrechoTrilha[] {
  const ord = [...mudancas].sort((a, b) => a.de_s - b.de_s).filter((m) => m.de_s < duracao);
  return ord.map((m, i) => ({ ...m, ate_s: Math.min(duracao, ord[i + 1]?.de_s ?? duracao) })).filter((t) => t.ate_s - t.de_s > 0.5);
}

/**
 * Trilha de fundo: cada trecho repete o laço do clima, com o seu volume (nivel_db) e a sua subida (subida_s),
 * a troca de clima cruza em 2 s, abaixa sob a fala (a voz
 * comanda um compressor na trilha, "duck") e o nível final fica `abaixo` dB abaixo da voz, medido em LUFS.
 * Devolve a diferença medida (voz − trilha).
 */
export async function montarTrilha(trechos: TrechoTrilha[], voz: string, duracao: number, saida: string, abaixo = 22, arquivoDe: (clima: string) => string = (c) => join(PUBLICO, "trilhas", `${c}.wav`), pausas: { de_s: number; ate_s: number }[] = []): Promise<{ voz_lufs: number; trilha_lufs: number; diferenca_db: number }> {
  const cruza = 2;
  const entradas: string[] = [];
  const filtros: string[] = [];
  trechos.forEach((t, i) => {
    entradas.push("-stream_loop", "-1", "-i", arquivoDe(t.clima));
    // cada trecho começa 1 s antes e acaba 1 s depois, com rampa de 2 s: os vizinhos se cruzam
    const de = Math.max(0, t.de_s - (i ? cruza / 2 : 0)), ate = Math.min(duracao, t.ate_s + (i < trechos.length - 1 ? cruza / 2 : 0));
    const d = ate - de, rampaIn = Math.min(d * 0.9, t.subida_s ?? (i ? cruza : 1)), rampaOut = i < trechos.length - 1 ? cruza : 2.5;
    filtros.push(`[${i}:a]atrim=0:${d.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=${rampaIn},afade=t=out:st=${Math.max(0, d - rampaOut).toFixed(3)}:d=${rampaOut},volume=${(t.nivel_db ?? 0).toFixed(1)}dB,adelay=${Math.round(de * 1000)}:all=1[m${i}]`);
  });
  const nv = trechos.length;
  entradas.push("-i", voz);
  filtros.push(`${trechos.map((_, i) => `[m${i}]`).join("")}amix=inputs=${nv}:normalize=0:duration=longest,apad,aformat=sample_rates=48000:channel_layouts=stereo[mus]`);
  filtros.push(`[${nv}:a]aformat=sample_rates=48000:channel_layouts=stereo,apad[sc]`);
  // duck: com voz, a trilha cai ~6 dB; volta devagar (600 ms) para não "bombear" nas emendas curtas da decupagem
  // pausa seca (ex.: antes do clímax do tratamento): a música some de vez e volta na frase forte
  const mudo = pausas.map((p) => `volume=enable='between(t,${p.de_s.toFixed(2)},${p.ate_s.toFixed(2)})':volume=0`).join(",");
  filtros.push(`[mus]${mudo || "anull"}[mus2]`);
  filtros.push(`[mus2][sc]sidechaincompress=threshold=0.03:ratio=2.5:attack=60:release=600:knee=4,atrim=0:${duracao.toFixed(3)}[a]`);
  const bruta = `${saida}.bruta.wav`;
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", ...entradas, "-filter_complex", filtros.join(";"), "-map", "[a]", "-c:a", "pcm_s16le", bruta]);
  // nível: mede a voz e a trilha já abaixada, e põe a trilha `abaixo` dB sob a voz
  const vozLufs = await medirLufs(voz), brutaLufs = await medirLufs(bruta);
  const ganho = vozLufs - abaixo - brutaLufs;
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", bruta, "-af", `volume=${ganho.toFixed(2)}dB`, "-c:a", "pcm_s16le", saida]);
  const { rmSync } = await import("node:fs");
  rmSync(bruta, { force: true });
  const trilhaLufs = await medirLufs(saida);
  return { voz_lufs: vozLufs, trilha_lufs: trilhaLufs, diferenca_db: Math.round((vozLufs - trilhaLufs) * 10) / 10 };
}

export interface ResultadoMontagem {
  arquivo: string;
  segundos: number;
  conferencia: {
    duracao_s: number;
    duracao_narracao_s: number;
    lufs: number | null;
    borda_preta: number;
    cortes_por_min: number;
    trocas_por_min: number;
    plano_tipico_s: number;
    distancia_ao_perfil: number | null;
    /** voz − trilha em LUFS (null sem trilha) */
    trilha_abaixo_da_voz_db: number | null;
    passou: boolean;
    problemas: string[];
  };
}

/** Monta o vídeo; um render por vez na máquina (os outros esperam na fila, ver trava-render.ts). */
export function montarVideo(plano: Plano, op: OpcoesMontar): Promise<ResultadoMontagem> {
  return comTravaDeRender(basename(op.projeto), () => montarVideoSemTrava(plano, op), op.aviso);
}

async function montarVideoSemTrava(plano: Plano, op: OpcoesMontar): Promise<ResultadoMontagem> {
  const inicio = Date.now();
  const avisar = op.aviso ?? (() => {});
  const pasta = join(op.projeto, "montagem");
  mkdirSync(pasta, { recursive: true });
  const cenasPlano = op.ateCena ? plano.cenas.slice(0, op.ateCena) : plano.cenas;
  const duracao = cenasPlano[cenasPlano.length - 1].ate_s;
  const det = await Detectores.criar();

  // 1. trechos de clipe enquadrados (logos de emissora marcados no catálogo saem borrados)
  const arqCatalogo = join(op.projeto, "catalogo.json");
  const catalogo = existsSync(arqCatalogo) ? (JSON.parse(readFileSync(arqCatalogo, "utf8")) as { clipes: { arquivo: string; logos?: Caixa[] }[] }) : null;
  const logosDe = (clipe: string) => catalogo?.clipes.find((x) => x.arquivo === clipe)?.logos ?? [];
  const cenas: CenaMontada[] = [];
  for (const c of cenasPlano) {
    const d = c.ate_s - c.de_s;
    const base: Omit<CenaMontada, "tipo"> = { id: c.id, de_s: c.de_s, ate_s: c.ate_s, transicao: c.transicao, sons: c.sons, texto_na_tela: c.texto_na_tela, destaque: c.destaque, cor: c.cor, fala: c.fala };
    if (c.visual.tipo === "clipe") {
      avisar(`${c.id}: enquadrando ${c.visual.clipe} a partir de ${c.visual.inicio_s.toFixed(1)} s`);
      const seg = await segmentoEnquadrado(join(op.pastaClipes, c.visual.clipe), c.visual.inicio_s, d, op.modo, join(pasta, "segmentos"), det, logosDe(c.visual.clipe));
      // círculo de destaque segue o rosto (sem rosto no trecho, fica no ponto do plano)
      if (c.destaque) {
        avisar(`${c.id}: seguindo o rosto para o círculo`);
        const rastro = await rastrearRosto(seg, det, c.destaque);
        if (rastro.length) base.destaque = { ...c.destaque, rastro };
      }
      cenas.push({ ...base, tipo: "clipe", segmento: publicar(seg) });
    } else {
      let fundo: CenaMontada["fundo"];
      if (c.visual.fundo) {
        avisar(`${c.id}: enquadrando o fundo do gráfico`);
        const seg = await segmentoEnquadrado(join(op.pastaClipes, c.visual.fundo.clipe), c.visual.fundo.inicio_s, d, op.modo, join(pasta, "segmentos"), det, logosDe(c.visual.fundo.clipe));
        fundo = { src: publicar(seg), inicio_s: 0 };
      }
      let dados = c.visual.dados;
      // jogador recortado: tira o fundo de um quadro do clipe (logos já borrados) e entrega o PNG à peça
      if ((c.visual.modelo === "recorte" || dados.recortar === true) && c.visual.fundo) {
        avisar(`${c.id}: recortando o jogador`);
        const t = typeof dados.quadro_s === "number" ? (dados.quadro_s as number) : c.visual.fundo.inicio_s;
        const png = await recortarQuadro(join(op.pastaClipes, c.visual.fundo.clipe), t, join(pasta, "recortes"), {
          logos: logosDe(c.visual.fundo.clipe), filtroLogos: filtroBorrarLogos, caixa: dados.caixa as Caixa | undefined,
        });
        const { stdout } = await rodar("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", png]);
        const [w, h] = stdout.toString().trim().split(",").map(Number);
        dados = { ...dados, imagem: publicar(png), proporcao: w && h ? w / h : undefined };
      }
      cenas.push({ ...base, tipo: "grafico", modelo: c.visual.modelo, dados, fundo });
    }
  }

  // 2. voz nivelada antes de tudo (-16 LUFS, nível normal de narração): os volumes dos efeitos foram pensados
  //    para uma voz nesse nível. Narração gravada baixinha deixava os efeitos altos demais na mistura.
  avisar("nivelando a voz");
  const voz = join(pasta, "narracao_nivelada.wav");
  await nivelar(op.narracao, voz, -16);

  // molde escolhido na plataforma: trilha temática e kit de efeitos dele (src/montagem/sons.ts)
  const molde = moldeDoProjeto(op.projeto);
  // tratamento do vídeo (produzir): clímax para a pausa da música e batidas para os efeitos
  const arqTrat = join(op.projeto, "tratamento.json");
  const trat: Tratamento | null = existsSync(arqTrat) ? JSON.parse(readFileSync(arqTrat, "utf8")).tratamento : null;

  // pedidos de som da pessoa para este vídeo (<projeto>/audio.json): {"efeitos": false} tira os efeitos;
  // {"trilha_abaixo_db": 26} deixa a música mais baixa que o padrão (22 dB abaixo da voz)
  const arqAudio = join(op.projeto, "audio.json");
  const audio: { efeitos?: boolean; trilha_abaixo_db?: number } = existsSync(arqAudio) ? JSON.parse(readFileSync(arqAudio, "utf8")) : {};
  // 2b. trilha de fundo (se o plano tiver): ~22 dB abaixo da voz, abaixando sob a fala
  let trilha: string | undefined;
  let trilhaMedida: { voz_lufs: number; trilha_lufs: number; diferenca_db: number } | null = null;
  const trechosTrilha = trechosDaTrilha(plano.trilha ?? [], duracao);
  if (trechosTrilha.length) {
    avisar(`montando a trilha (${trechosTrilha.map((t) => t.clima).join(" → ")})`);
    // a voz de comando do duck precisa ter a duração do vídeo (com --ate-cena, só o começo)
    const vozCortada = join(pasta, "voz_trecho.wav");
    await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", voz, "-t", duracao.toFixed(3), "-c:a", "pcm_s16le", vozCortada]);
    const arqTrilha = join(pasta, "trilha.wav");
    const pausas = trat?.climax_s ? [{ de_s: Math.max(0, trat.climax_s - 0.55), ate_s: trat.climax_s }] : [];
    trilhaMedida = await montarTrilha(trechosTrilha, vozCortada, duracao, arqTrilha, audio.trilha_abaixo_db ?? 22, acharTrilha(op.projeto, molde, op.modo.trilhas), pausas);
    avisar(`trilha ${trilhaMedida.diferenca_db} dB abaixo da voz${pausas.length ? ", com silêncio antes do clímax" : ""}`);
    trilha = publicar(arqTrilha);
  }
  // sem efeitos sonoros (a pessoa pediu: <projeto>/audio.json {"efeitos": false}): só voz e trilha, nem som de cena
  // nem voz de bicho do 3D
  const semEfeitos = audio.efeitos === false;
  if (semEfeitos) avisar("sem efeitos sonoros (audio.json)");
  // 2c. efeitos por ação (chifrada, raio X, ding, pop, impacto no clímax), somados à trilha
  const eventos = semEfeitos ? [] : eventosDe(cenas as unknown as Parameters<typeof eventosDe>[0], trat);
  const arqEfeitos = join(pasta, "efeitos.wav");
  if (eventos.length && (await montarEfeitos(eventos, voz, duracao, arqEfeitos))) {
    avisar(`efeitos: ${eventos.length} (${[...new Set(eventos.map((e) => e.som))].join(", ")})`);
    const junta = join(pasta, "trilha_efeitos.wav");
    const comTrilha = trilha ? ["-i", join(pasta, "trilha.wav")] : [];
    await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", ...comTrilha, "-i", arqEfeitos, "-filter_complex", trilha ? "[0:a][1:a]amix=inputs=2:normalize=0:duration=longest[a]" : "[0:a]anull[a]", "-map", "[a]", "-c:a", "pcm_s16le", junta]);
    trilha = publicar(junta);
  }

  // 3. render no Remotion
  // a composição do modo (documentario, pixel-art...) no tamanho do formato
  const props: PropsDocumentario = { narracao: publicar(voz), trilha, duracao_s: duracao, cenas: semEfeitos ? cenas.map((c) => ({ ...c, sons: [], ...(c.dados ? { dados: { ...c.dados, mudo: true } } : {}) })) : sonsDoMolde(cenas, molde), largura: op.modo.formato.largura, altura: op.modo.formato.altura };
  // animais/objetos 3D: o modelo de cada um fica na pasta do vídeo (baixado só para ele) e vai para graficos/public/tmp;
  // o caminho entra em dados.arquivo3d (a peça e o Blender leem dali). Antes do Blender, que precisa do arquivo
  await prepararModelos3D(props.cenas as unknown as { dados?: Record<string, unknown> }[], op.projeto, avisar, publicar);
  // kit dos moldes de referência: a ficha de estilo do molde e o vídeo da pessoa cortado igual à voz
  if (op.modo.composicao === "estilo-livre") {
    const escolhido = existsSync(join(op.projeto, "molde.json")) ? JSON.parse(readFileSync(join(op.projeto, "molde.json"), "utf8")) : null;
    const arqTema = escolhido?.pasta ? join(escolhido.pasta, "tema.json") : "";
    if (arqTema && existsSync(arqTema)) props.tema = JSON.parse(readFileSync(arqTema, "utf8"));
    // legenda palavra por palavra e realismo do 3D escolhido na plataforma (render3d.json)
    // nas cenas que vão para o render (os sons do molde fazem cópia delas)
    anexarPalavras(props.cenas as unknown as { de_s: number; ate_s: number }[], palavrasDoProjeto(op.projeto));
    const r3d = join(op.projeto, "render3d.json");
    if (existsSync(r3d)) (props as { qualidade3d?: string }).qualidade3d = JSON.parse(readFileSync(r3d, "utf8")).qualidade;
    // qualidade Blender: as cenas 3D saem do Blender antes do render; a peça só põe legenda e rótulos por cima
    if ((props as { qualidade3d?: string }).qualidade3d === "blender") {
      const feitas = await renderizarNoBlender(op.projeto, props.cenas as unknown as Parameters<typeof renderizarNoBlender>[1], op.modo.formato.largura, op.modo.formato.altura, 30, avisar);
      for (const c of props.cenas as unknown as { id: string; dados?: Record<string, unknown> }[]) {
        const mp4 = feitas.get(c.id);
        if (mp4) c.dados = { ...c.dados, blender: publicar(mp4) };
      }
    }
    const aroll = await arollDecupado(op.projeto, pasta, op.modo.formato, avisar);
    if (aroll) props.aroll = publicar(aroll);
  }
  writeFileSync(join(pasta, "props.json"), JSON.stringify(props, null, 1));
  avisar("empacotando");
  // o Remotion copia graficos/public inteira a cada render: deixa em tmp só o que este vídeo usa (o resto são
  // cópias de outros vídeos, que voltam sozinhas quando forem montados de novo)
  limparTmp(JSON.stringify(props));
  // texturas do chão (realismo "realista"); os modelos 3D já foram preparados acima
  await garantirTexturasDe(props);
  tempNoProjeto();
  const serveUrl = await bundle({ entryPoint: join(RAIZ, "graficos", "index.ts"), publicDir: PUBLICO });
  const bruto = join(pasta, op.previa ? "previa_bruta.mp4" : "bruto.mp4");
  try {
  const composition = await selectComposition({ serveUrl, id: op.modo.composicao, inputProps: props as unknown as Record<string, unknown>, timeoutInMilliseconds: 120000 });
  let ultimo = -1;
  await renderMedia({
    composition, serveUrl, codec: "h264", crf: op.previa ? 23 : 16, outputLocation: bruto,
    inputProps: props as unknown as Record<string, unknown>,
    scale: op.previa ? 0.5 : 1,
    // cena 3D numa aba só: cada aba nova começa do zero e o primeiro quadro dela saía sem o animal (piscava)
    ...(JSON.stringify(cenas).includes("lv_animal3d") ? { concurrency: 1 } : {}),
    // máquina ocupada (catálogo rodando junto) passava dos 30 s padrão para extrair um quadro de clipe
    timeoutInMilliseconds: 120000,
    onProgress: ({ progress }) => {
      const p = Math.floor(progress * 10);
      if (p !== ultimo) { ultimo = p; avisar(`renderizando ${p * 10}%`); }
    },
  });
  } finally {
    apagarPacote(serveUrl);
  }

  // 4. volume em -14 LUFS, pico -1,5 dBTP (duas passadas: mede, depois aplica)
  avisar("acertando o volume");
  const final = join(pasta, op.previa ? "previa.mp4" : "final.mp4");
  const { stderr } = await rodar("ffmpeg", ["-hide_banner", "-nostdin", "-i", bruto, "-vn", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"]);
  const m = JSON.parse(stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1));
  // acabamento que a pessoa pediu para o vídeo inteiro (ex.: preto e branco, VHS): só aí a imagem é refeita
  const acabamento = filtroDoAcabamento(op.projeto);
  if (acabamento) avisar("aplicando o acabamento pedido");
  await rodar("ffmpeg", [
    "-v", "error", "-nostdin", "-y", "-i", bruto,
    ...(acabamento ? ["-vf", acabamento, "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p"] : ["-c:v", "copy"]),
    "-af", `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", final,
  ]);

  // 5. conferência com o medidor da Etapa 1
  avisar("conferindo o vídeo final");
  const e = await medirVideo(final, { saida: join(pasta, op.previa ? "medida_previa" : "medida") });
  const problemas: string[] = [];
  if (Math.abs(e.ficha.duracao_s - duracao) > 0.2) problemas.push(`duração ${e.ficha.duracao_s.toFixed(1)} s, a narração tem ${duracao.toFixed(1)} s`);
  if (!op.modo.enquadramento.permitir_borda && e.imagem.com_borda_preta > 0) problemas.push(`borda preta em ${Math.round(e.imagem.com_borda_preta * 100)}% dos quadros`);
  if (e.audio && Math.abs(e.audio.lufs_integrado + 14) > 1.5) problemas.push(`volume ${e.audio.lufs_integrado} LUFS (alvo -14)`);
  if (trilhaMedida && trilhaMedida.diferenca_db < 18) problemas.push(`trilha só ${trilhaMedida.diferenca_db} dB abaixo da voz (alvo ~22)`);
  const distancia = op.perfil ? comparar(e, op.perfil).distancia_media : null;
  return {
    arquivo: final,
    segundos: Math.round((Date.now() - inicio) / 1000),
    conferencia: {
      duracao_s: e.ficha.duracao_s,
      duracao_narracao_s: duracao,
      lufs: e.audio?.lufs_integrado ?? null,
      borda_preta: e.imagem.com_borda_preta,
      cortes_por_min: e.ritmo.cortes_por_min,
      trocas_por_min: e.ritmo.trocas_por_min,
      plano_tipico_s: e.ritmo.plano_mediana_s,
      distancia_ao_perfil: distancia,
      trilha_abaixo_da_voz_db: trilhaMedida?.diferenca_db ?? null,
      passou: problemas.length === 0,
      problemas,
    },
  };
}
