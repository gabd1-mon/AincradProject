// O que acompanha o vídeo na rede, feito pela IA e pelo código: título, descrição e tags (YouTube), legenda com
// hashtags (Instagram e TikTok), a capa (quadro do vídeo + título grande, em código) e a legenda .srt da fala.
// Fica em <projeto>/uploads/ para a pessoa conferir e mudar antes de publicar.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAIZ_APP } from "../config.ts";
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import { trocasDaLegenda } from "../fala/legenda.ts";
import { rodar } from "../ferramentas.ts";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";
import type { Rede } from "./contas.ts";

export interface Textos {
  youtube?: { titulo: string; descricao: string; tags: string[] };
  instagram?: { legenda: string };
  tiktok?: { legenda: string };
  capa?: string;
}

const tempo = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n: number, t = 2) => String(n).padStart(t, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

/** Legenda .srt da fala (a transcrição decupada é o tempo do vídeo): linhas de até ~42 letras, quebra na pontuação. */
export function srtDaFala(projeto: string): string {
  const arq = ["transcricao_decupada.json", "transcricao.json"].map((f) => join(projeto, f)).find(existsSync);
  if (!arq) throw new Error("o vídeo ainda não tem transcrição");
  const trocar = trocasDaLegenda(projeto);
  const ps = palavrasDe(EsquemaTranscricao.parse(JSON.parse(readFileSync(arq, "utf8"))));
  const linhas: { de: number; ate: number; t: string }[] = [];
  let atual: { de: number; ate: number; t: string } | null = null;
  for (const p of ps) {
    const w = trocar(p.palavra.trim());
    if (!w) continue;
    if (atual && (atual.t.length + w.length + 1 > 42 || p.inicio - atual.ate > 1.2)) { linhas.push(atual); atual = null; }
    atual = atual ? { de: atual.de, ate: p.fim, t: `${atual.t} ${w}` } : { de: p.inicio, ate: p.fim, t: w };
    if (/[.!?…]$/.test(w)) { linhas.push(atual); atual = null; }
  }
  if (atual) linhas.push(atual);
  return linhas.map((l, i) => `${i + 1}\n${tempo(l.de)} --> ${tempo(l.ate)}\n${l.t}\n`).join("\n");
}

/** Texto da capa em até 2 linhas equilibradas. */
export function quebrarCapa(t: string): string {
  const ps = t.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (ps.length < 3 && t.length <= 14) return ps.join(" ");
  let melhor = 1, dif = Infinity;
  for (let i = 1; i < ps.length; i++) {
    const d = Math.abs(ps.slice(0, i).join(" ").length - ps.slice(i).join(" ").length);
    if (d < dif) { dif = d; melhor = i; }
  }
  return `${ps.slice(0, melhor).join(" ")}\n${ps.slice(melhor).join(" ")}`;
}

/** Capa 1280x720: um quadro do vídeo (a 35% dele), escurecido embaixo, com o título grande em Anton. */
export async function fazerCapa(video: string, texto: string, pasta: string): Promise<string> {
  mkdirSync(pasta, { recursive: true });
  const saida = join(pasta, "capa.jpg");
  // uma linha por arquivo, cada uma centrada: a de cima branca, a de baixo numa faixa vermelha
  const [l1, l2] = quebrarCapa(texto).split("\n");
  writeFileSync(join(pasta, "capa1.txt"), l2 === undefined ? "" : l1);
  writeFileSync(join(pasta, "capa2.txt"), l2 ?? l1);
  copyFileSync(join(RAIZ_APP, "graficos", "public", "fontes", "Anton-Regular.ttf"), join(pasta, "fonte.ttf"));
  const { stdout } = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]);
  const ss = (Number(stdout.toString().trim()) || 10) * 0.35;
  // caminhos relativos (cwd = pasta da capa): o filtro do ffmpeg não aceita o "E:" sem escapar
  await rodar("ffmpeg", [
    "-v", "error", "-y", "-ss", ss.toFixed(2), "-i", video, "-frames:v", "1",
    "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,eq=saturation=1.2:contrast=1.08,vignette=PI/4," +
      "drawtext=fontfile=fonte.ttf:textfile=capa1.txt:fontsize=112:fontcolor=white:borderw=7:bordercolor=black:x=(w-text_w)/2:y=h-300," +
      "drawtext=fontfile=fonte.ttf:textfile=capa2.txt:fontsize=112:fontcolor=white:box=1:boxcolor=0xEB1D20:boxborderw=16:x=(w-text_w)/2:y=h-160",
    "-q:v", "2", "capa.jpg",
  ], { cwd: pasta });
  return saida;
}

/** Título, descrição, tags e legendas de cada rede, numa chamada só. */
export async function escreverTextos(projeto: string, redes: Rede[], o: { capa: boolean; formato?: string; molde?: string }, chamar: Chamador): Promise<Textos> {
  const arq = ["transcricao_decupada.json", "transcricao.json"].map((f) => join(projeto, f)).find(existsSync);
  const fala = arq ? palavrasDe(EsquemaTranscricao.parse(JSON.parse(readFileSync(arq, "utf8")))).map((p) => p.palavra.trim()).join(" ").slice(0, 7000) : "";
  const fontes = existsSync(join(projeto, "fontes.tsv")) ? readFileSync(join(projeto, "fontes.tsv"), "utf8").split(/\r?\n/).slice(1).filter(Boolean).slice(0, 40) : [];
  const pede: string[] = [];
  if (redes.includes("youtube")) pede.push(`"youtube":{"titulo":"até 70 letras, curioso, sem caixa alta inteira","descricao":"3 a 6 linhas: o gancho, o que o vídeo mostra, uma chamada para se inscrever, e 3 hashtags no fim","tags":["10 a 15 tags de busca, do mais exato ao mais amplo"]}`);
  if (redes.includes("instagram")) pede.push(`"instagram":{"legenda":"1ª linha que prende, 2 a 4 linhas curtas, uma chamada para comentar ou salvar, e 5 a 8 hashtags"}`);
  if (redes.includes("tiktok")) pede.push(`"tiktok":{"legenda":"1 a 2 frases curtas com gancho e 3 a 5 hashtags"}`);
  if (o.capa) pede.push(`"capa":"2 a 5 palavras fortes para a capa (não repita o título inteiro)"`);
  const r = await chamar({
    ponto: "uploads",
    modelo: "sonnet",
    regras: "Você é o social media do AINCRAD. Escreva em português do Brasil, natural e direto, sem prometer o que o vídeo não mostra. Responda só JSON.",
    tarefa: `Vídeo ${o.formato ?? ""}${o.molde ? ` no estilo "${o.molde}"` : ""}. Escreva os textos para publicar.\n\nFALA DO VÍDEO:\n${fala || "(sem fala)"}\n\nResponda só JSON: {${pede.join(",")}}`,
  });
  const j = extrairJson(r.texto);
  const t: Textos = {};
  if (j.youtube) {
    const tags: string[] = [];
    // o YouTube aceita até 500 letras de tags somadas
    for (const x of (j.youtube.tags ?? []).map((s: unknown) => String(s).replace(/[<>,]/g, "").trim()).filter(Boolean)) if (tags.join(",").length + x.length < 480) tags.push(x);
    const credito = fontes.length ? `\n\nFontes das imagens:\n${fontes.map((l) => l.split("\t").filter(Boolean).slice(-1)[0]).join("\n")}` : "";
    t.youtube = { titulo: String(j.youtube.titulo ?? "").slice(0, 100), descricao: (String(j.youtube.descricao ?? "") + credito).slice(0, 5000), tags };
  }
  if (j.instagram) t.instagram = { legenda: String(j.instagram.legenda ?? "").slice(0, 2200) };
  if (j.tiktok) t.tiktok = { legenda: String(j.tiktok.legenda ?? "").slice(0, 2200) };
  if (j.capa) t.capa = String(j.capa).slice(0, 40);
  return t;
}
