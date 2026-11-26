// Qualidade "blender" do 3D Explicativo: cada cena lv_animal3d sai do Blender (luz, céu e sombras de verdade) com
// a mesma câmera e a mesma lógica da peça; o Remotion só põe a legenda e os rótulos por cima (dados.blender).
// Cena com raio X, objeto ou carga continua no three.js (ainda não feitos no Blender).
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CAMERAS } from "../../graficos/moldes/livre/cameras3d.ts";
import { rodar } from "../ferramentas.ts";

const RAIZ = resolve(import.meta.dirname, "..", "..");
const PUBLICO = join(RAIZ, "graficos", "public");
const SCRIPT = join(RAIZ, "scripts", "blender", "cena3d.py");

/** Onde está o Blender: BLENDER no ambiente, E:\BLENDER (máquina da pessoa) ou o do PATH. */
export function blenderExe(): string {
  return process.env.BLENDER || (existsSync("E:/BLENDER/blender.exe") ? "E:/BLENDER/blender.exe" : "blender");
}

// cor de cada cenário pronto (a mesma da peça): tinge a textura do chão
const COR_CENARIO: Record<string, string> = { deserto: "#D2A56C", sertao: "#CDA67C", campo: "#7DB55A", fazenda: "#7DB55A", neve: "#EEF2F7" };
type Cena = { id: string; de_s: number; ate_s: number; tipo?: string; modelo?: string; dados?: Record<string, unknown> };
const texto = (v: unknown) => (typeof v === "string" ? v : "");
const sim = (v: unknown) => v === true || v === "true";

/** A cena dá para fazer no Blender? (objeto da metáfora e carga ainda só no three.js; raio X com órgão já vai) */
export const vaiProBlender = (c: Cena) =>
  c.tipo === "grafico" && c.modelo === "lv_animal3d" && !!c.dados && (!sim(c.dados.raiox) || !!texto(c.dados.orgao)) && !texto(c.dados.objeto3d) && !sim(c.dados.carga) && !CAMERAS[texto(c.dados.camera)]?.semAnimal && !texto(c.dados.veste) &&
  // modelo sem animação (a peça dá o movimento) e bater (a bigorna com a castanha é da peça) ficam no Remotion
  !sim(c.dados.estatico) && texto(c.dados.acao) !== "bater" &&
  // cor do personagem, os dois lado a lado e os efeitos (tinta, foto, gps) só existem na peça: no Blender o cervo
  // preto saía branco e sozinho, diferente do briefing aprovado
  !texto(c.dados.cor_animal) && !texto(c.dados.companheiro) && !texto(c.dados.efeito);

/** O trabalho que o cena3d.py lê (tudo que muda a imagem entra no hash do cache). */
export function trabalhoDe(c: Cena, largura: number, altura: number, fps: number) {
  const d = c.dados!;
  const nome = CAMERAS[texto(d.camera)] ? texto(d.camera) : "lateral_seguindo";
  const cenario = texto(d.cenario) || "deserto";
  const tex = (s: string) => join(PUBLICO, "texturas", `${cenario === "fazenda" ? "campo" : cenario}_${s}.jpg`);
  const acao = nome === "disparada" ? "galopar" : texto(d.acao) || "andar";
  return {
    largura, altura, fps, quadros: Math.max(1, Math.round((c.ate_s - c.de_s) * fps)),
    modelo: texto(d.arquivo3d) ? join(PUBLICO, texto(d.arquivo3d)) : texto(d.modelo3d) ? join(PUBLICO, "modelos", `${texto(d.modelo3d)}.glb`) : "",
    acao, cenario, camera: { nome, ...CAMERAS[nome] }, tremor: nome === "disparada" ? 0.12 : 0,
    bando: sim(d.bando), hora: texto(d.hora) || "dia", orgao: sim(d.raiox) ? texto(d.orgao) : "", destaque: texto(d.destaque) || null, briga: sim(d.briga), filhote: sim(d.filhote),
    textura: existsSync(tex("diff")) ? { cor: tex("diff"), relevo: existsSync(tex("nor")) ? tex("nor") : null } : null,
    cor_chao: texto(d.cor_chao) || COR_CENARIO[cenario] || "#D2A56C",
  };
}

function blender(trabalho: string, aviso: (t: string) => void): Promise<void> {
  return new Promise((ok, erro) => {
    const p = spawn(blenderExe(), ["-b", "--factory-startup", "-P", SCRIPT, "--", trabalho], { windowsHide: true });
    let log = "";
    p.stdout.on("data", (b: Buffer) => {
      log += b.toString();
      const q = /Fra:(\d+)/.exec(b.toString());
      if (q) aviso(q[1]);
    });
    p.stderr.on("data", (b: Buffer) => (log += b.toString()));
    p.on("error", erro);
    p.on("close", (code) => (code === 0 && log.includes("BLENDER_OK") ? ok() : erro(new Error(`Blender falhou (${code}):\n${log.slice(-1500)}`))));
  });
}

/**
 * Renderiza no Blender as cenas que dá, guarda em <projeto>/montagem/blender (cache pelo trabalho: refazer a montagem
 * não renderiza de novo) e devolve id da cena → mp4. Quem chama publica o mp4 e põe em dados.blender.
 */
export async function renderizarNoBlender(projeto: string, cenas: Cena[], largura: number, altura: number, fps: number, avisar: (t: string) => void): Promise<Map<string, string>> {
  // caminho absoluto: relativo, o Blender gravava em C:/projetos
  const pasta = resolve(projeto, "montagem", "blender");
  mkdirSync(pasta, { recursive: true });
  const saida = new Map<string, string>();
  const lista = cenas.filter(vaiProBlender);
  for (const [k, c] of lista.entries()) {
    const t = trabalhoDe(c, largura, altura, fps);
    const hash = createHash("sha1").update(JSON.stringify(t) + readFileSync(SCRIPT, "utf8") + readFileSync(join(RAIZ, "scripts", "blender", "orgaos.py"), "utf8")).digest("hex").slice(0, 16);
    const mp4 = join(pasta, `${hash}.mp4`);
    if (!existsSync(mp4)) {
      const quadros = join(pasta, hash);
      rmSync(quadros, { recursive: true, force: true });
      mkdirSync(quadros, { recursive: true });
      const arq = join(quadros, "trabalho.json");
      writeFileSync(arq, JSON.stringify({ ...t, saida: quadros }, null, 1));
      avisar(`Blender: cena ${c.id} (${k + 1} de ${lista.length}), ${t.quadros} quadros`);
      await blender(arq, (q) => Number(q) % 30 === 0 && avisar(`Blender ${c.id}: quadro ${q}/${t.quadros}`));
      const pngs = readdirSync(quadros).filter((f) => f.endsWith(".png")).sort();
      if (!pngs.length) throw new Error(`Blender não gerou quadros da cena ${c.id}`);
      await rodar("ffmpeg", ["-y", "-framerate", String(fps), "-start_number", pngs[0].replace(/\D/g, ""), "-i", join(quadros, "q_%04d.png"), "-c:v", "libx264", "-crf", "15", "-pix_fmt", "yuv420p", mp4]);
      rmSync(quadros, { recursive: true, force: true });
    }
    saida.set(c.id, mp4);
  }
  return saida;
}
