// Banco de cenas da pessoa (pasta cenas/): clipes de jogo, trailer, gameplay. A IA olha uma folha com 6 quadros de cada
// clipe novo e escreve o que acontece nele; na hora de escolher os momentos, quando a fala da live bate com uma cena
// ("o Jason rouba um carro"), a cena entra por cima no vídeo (corte para a cena, como numa edição de YouTube).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../ferramentas.ts";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
export const PASTA_CENAS = join(RAIZ, "cenas");
const ARQ = join(PASTA_CENAS, "cenas.json");
const FOLHAS = join(PASTA_CENAS, ".folhas");
export const VIDEO_CENA = /\.(mp4|mov|webm|mkv|m4v)$/i;

export interface Cena { arquivo: string; duracao: number; descricao: string; etiquetas: string[] }

const lerTudo = (): Record<string, Cena> => { try { return existsSync(ARQ) ? JSON.parse(readFileSync(ARQ, "utf8")) : {}; } catch { return {}; } };
const arquivos = () => (existsSync(PASTA_CENAS) ? readdirSync(PASTA_CENAS).filter((f) => VIDEO_CENA.test(f) && !f.endsWith(".parcial")).sort() : []);

/** As cenas do banco (as que ainda não foram descritas vêm com descrição vazia). */
export function listarCenas(): Cena[] {
  const d = lerTudo();
  return arquivos().map((f) => d[f] ?? { arquivo: f, duracao: 0, descricao: "", etiquetas: [] });
}

export function apagarCena(arquivo: string) {
  const f = join(PASTA_CENAS, arquivo.replace(/[\\/]/g, ""));
  if (!existsSync(f)) throw new Error("cena não existe");
  rmSync(f, { force: true });
  rmSync(join(FOLHAS, `${arquivo}.jpg`), { force: true });
  const d = lerTudo(); delete d[arquivo]; writeFileSync(ARQ, JSON.stringify(d, null, 2));
}

/** Descreve as cenas novas (uma chamada para até 10 de uma vez, olhando uma folha de quadros de cada). */
export async function descreverCenas(chamar: Chamador, aviso: (m: string) => void = () => {}): Promise<Cena[]> {
  const d = lerTudo(), novas = arquivos().filter((f) => !d[f]?.descricao);
  if (!novas.length) return listarCenas();
  mkdirSync(FOLHAS, { recursive: true });
  aviso(`olhando ${novas.length} cena(s) nova(s) do seu banco`);
  for (let i = 0; i < novas.length; i += 10) {
    const lote = novas.slice(i, i + 10);
    for (const f of lote) {
      const v = join(PASTA_CENAS, f);
      const r = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", v]);
      const dur = Number(r.stdout.toString().trim()) || 0;
      const folha = join(FOLHAS, `${f}.jpg`);
      if (!existsSync(folha)) {
        const n = 6, ent = Array.from({ length: n }, (_, k) => ["-ss", (dur * (k + 0.5) / n).toFixed(2), "-i", v]).flat();
        const filtro = Array.from({ length: n }, (_, k) => `[${k}:v]scale=320:180:force_original_aspect_ratio=increase,crop=320:180,setsar=1[q${k}]`).join(";") + `;${Array.from({ length: n }, (_, k) => `[q${k}]`).join("")}xstack=inputs=${n}:layout=0_0|320_0|640_0|0_180|320_180|640_180`;
        await rodar("ffmpeg", ["-y", "-v", "error", ...ent, "-filter_complex", filtro, "-frames:v", "1", "-q:v", "4", folha]);
      }
      d[f] = { arquivo: f, duracao: Math.round(dur * 10) / 10, descricao: "", etiquetas: [] };
    }
    const resp = await chamar({
      ponto: "cortes-cenas",
      modelo: "sonnet",
      ler: [FOLHAS],
      regras: "Você descreve clipes de vídeo (jogos, trailers, gameplay) para um editor achar a cena certa quando alguém fala dela. Olhe as imagens pedidas com a ferramenta Read. Responda só um JSON.",
      tarefa: `Cada imagem é uma folha com 6 quadros de um clipe, na ordem. Para cada clipe, diga o que acontece nele em uma frase concreta (personagem, ação, lugar) e de 3 a 8 etiquetas curtas para busca (ex.: "roubo de carro", "perseguição policial", "Jason", "Lucia", "praia").

${lote.map((f) => `- clipe "${f}": imagem ${join(FOLHAS, `${f}.jpg`)}`).join("\n")}

JSON: {"cenas": [{"arquivo": "nome do clipe", "descricao": "...", "etiquetas": ["..."]}]}`,
    });
    const j = extrairJson(resp.texto);
    for (const c of Array.isArray(j.cenas) ? j.cenas : []) {
      const f = String(c.arquivo ?? "");
      if (d[f]) { d[f].descricao = String(c.descricao ?? "").trim(); d[f].etiquetas = (Array.isArray(c.etiquetas) ? c.etiquetas : []).map(String).slice(0, 10); }
    }
    writeFileSync(ARQ, JSON.stringify(d, null, 2));
  }
  return listarCenas();
}

/** As cenas para o pedido da IA: uma linha por cena descrita. */
export const cenasEmTexto = (cs: Cena[]) => cs.filter((c) => c.descricao).map((c) => `- "${c.arquivo}" (${c.duracao} s): ${c.descricao}${c.etiquetas.length ? ` [${c.etiquetas.join(", ")}]` : ""}`).join("\n");
