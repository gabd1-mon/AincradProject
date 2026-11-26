// Legenda traduzida da fala do JOGO em inglês (cena de filme do GTA, personagem falando): acha a fala em inglês no
// trecho do corte (Whisper pequeno, só o pedaço do corte), traduz para o português numa chamada barata (Haiku, guardada)
// e devolve as linhas no tempo do vídeo final. A legenda principal (a fala do streamer) some nesses trechos, porque o
// Whisper em português escreve bobagem quando ouve inglês.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ferramenta, rodar } from "../ferramentas.ts";
import { chamarClaude, medido } from "../produzir/claude.ts";
import { extrairJson } from "../produzir/produzir.ts";
import { fonteDe } from "./projeto.ts";

const RAIZ = resolve(import.meta.dirname, "..", "..");
const AJUDANTES = join(RAIZ, "ajudantes-py"), CACHE = join(RAIZ, ".cache");
const uv = () => { const l = join(process.env.USERPROFILE ?? "", ".local", "bin", "uv.exe"); return existsSync(l) ? l : "uv"; };

export interface LinhaTraduzida { ini: number; fim: number; en: string; pt: string }

/** Só traduz quando o jogo fala bastante em inglês no corte (frase solta de fundo não vale a legenda). */
const MINIMO_S = 4;

/** As falas em inglês do corte, traduzidas, no tempo do vídeo final. [] quando não tem (ou deu erro). */
export async function traducaoDoCorte(p: string, pecas: { de: number; ate: number }[], vel = 1): Promise<LinhaTraduzida[]> {
  const fonte = join(p, "audio.wav");
  const audio = existsSync(fonte) ? fonte : fonteDe(p);
  if (!audio || !pecas.length) return [];
  const chave = createHash("sha1").update(JSON.stringify(["ingles-v1", pecas])).digest("hex").slice(0, 12);
  const tmp = join(p, "cortes", "tmp");
  mkdirSync(tmp, { recursive: true });
  const cache = join(tmp, `ingles-${chave}.json`);
  let linhas: { ini: number; fim: number; en: string; pt?: string }[];
  if (existsSync(cache)) linhas = JSON.parse(readFileSync(cache, "utf8"));
  else {
    // o áudio do corte, pedaço atrás de pedaço (o mesmo relógio do vídeo final, antes da velocidade)
    const wav = join(tmp, `ingles-${chave}.wav`), saida = join(tmp, `ingles-${chave}.bruto.json`);
    const f = pecas.map((x, i) => `[0:a]atrim=start=${x.de.toFixed(3)}:end=${x.ate.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(";") + `;${pecas.map((_, i) => `[a${i}]`).join("")}concat=n=${pecas.length}:v=0:a=1[ao]`;
    await rodar("ffmpeg", ["-y", "-v", "error", "-i", audio, "-filter_complex", f, "-map", "[ao]", "-ac", "1", "-ar", "16000", wav]);
    await new Promise<void>((ok, falha) => {
      const k = spawn(uv(), ["run", "--directory", AJUDANTES, "python", "idiomas.py", wav, saida, "--modelo", "small"], {
        windowsHide: true,
        env: { ...process.env, UV_CACHE_DIR: join(CACHE, "uv"), UV_PYTHON_INSTALL_DIR: join(CACHE, "uv-python"), HF_HOME: join(CACHE, "hf"), FFMPEG: ferramenta("ffmpeg"), PYTHONIOENCODING: "utf-8" },
      });
      let err = "";
      k.stderr.on("data", (d) => (err = (err + d).slice(-800)));
      k.on("error", falha);
      k.on("close", (c) => (c ? falha(new Error(err.trim().split("\n").pop() || `saiu com ${c}`)) : ok()));
    });
    const brutos: { inicio: number; fim: number; texto: string }[] = JSON.parse(readFileSync(saida, "utf8")).trechos ?? [];
    rmSync(wav, { force: true }); rmSync(saida, { force: true });
    // sem repetir o mesmo pedaço (trechos que se cruzam: fica o mais longo)
    linhas = [];
    for (const b of brutos.sort((a, c) => a.inicio - c.inicio)) {
      const u = linhas.at(-1);
      if (u && b.inicio < u.fim - 0.3) { if (b.fim - b.inicio > u.fim - u.ini) Object.assign(u, { ini: b.inicio, fim: b.fim, en: b.texto }); continue; }
      linhas.push({ ini: b.inicio, fim: b.fim, en: b.texto });
    }
    const total = linhas.reduce((s, x) => s + x.fim - x.ini, 0);
    if (total < MINIMO_S) linhas = [];
    if (linhas.length) {
      // uma chamada só, no modelo mais barato, com respostas curtas
      const chamar = medido(p, chamarClaude);
      const r = await chamar({
        ponto: "cortes-traducao", modelo: "haiku",
        regras: "Você traduz falas de personagens de jogo do inglês para o português do Brasil, natural e curto, como legenda de série. Mantenha nomes próprios. Responda só um JSON.",
        tarefa: `Traduza cada fala (mesma ordem, mesma quantidade):\n${linhas.map((x, i) => `${i + 1}. ${x.en}`).join("\n")}\n\nJSON: {"pt": ["...", ...]}`,
      });
      const pt: unknown[] = extrairJson(r.texto)?.pt ?? [];
      linhas.forEach((x, i) => (x.pt = String(pt[i] ?? "").trim()));
      linhas = linhas.filter((x) => x.pt);
    }
    writeFileSync(cache, JSON.stringify(linhas));
  }
  return linhas.filter((x) => x.pt).map((x) => ({ ini: x.ini / vel, fim: x.fim / vel, en: x.en, pt: x.pt! }));
}

/** Estilo e eventos da legenda traduzida: embaixo, dentro da zona segura do Reels (longe da barra de botões). */
export function assDaTraducao(linhas: LinhaTraduzida[], largura: number, altura: number, tempoAss: (s: number) => string, yBase?: number) {
  const vertical = altura > largura, k = vertical ? 1 : 0.62;
  // yBase: o pé da área do jogo quando a câmera do streamer fica embaixo (a legenda nunca cobre o rosto)
  const y = Math.round(yBase ?? altura * (vertical ? 0.765 : 0.9));
  const margem = Math.round(largura * (vertical ? 0.11 : 0.12));
  const estilo = `Style: Traducao,Barlow,${Math.round(46 * k)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H70000000,-1,0,0,0,100,100,0,0,3,${Math.round(10 * k)},0,2,${margem},${margem},40,1`;
  const limpo = (s: string) => s.replace(/[{}\\]/g, "").replace(/\s+/g, " ");
  const eventos = linhas.map((x) => `Dialogue: 2,${tempoAss(x.ini)},${tempoAss(Math.max(x.fim, x.ini + 1.2))},Traducao,,0,0,0,,{\\an2\\pos(${Math.round(largura / 2)},${y})\\q0}${limpo(x.pt)}`);
  return { estilo, eventos };
}
