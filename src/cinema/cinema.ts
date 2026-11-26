// Estilos Cinema (motor completo): o vídeo sai de um projeto de filme em código (Lemo-Opuscar ou mg-styles-15),
// copiado da referência do estilo (estilos-sharingan/) e adaptado à narração pelo Claude em modo agente: ele escreve
// um TREATMENT.md novo (a partir do tratamento do AINCRAD) e reescreve as cenas, conferindo quadros soltos.
// O render é do motor (build.sh). Gasta bem mais tokens que os moldes com kit: é a qualidade de cinema.
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import { MOTORES, NAVEGADORES, PY } from "../../scripts/instalar-motores.ts";

const RAIZ = resolve(import.meta.dirname, "..", "..");
export const PASTA_ESTILOS = join(RAIZ, "estilos-sharingan");
export const LEMO = join(MOTORES, "lemo-opuscar");
export const MG = join(MOTORES, "mg-styles-15");
/** Blender do molde 3D (Caderno de Lendas 3D): SHARINGAN_BLENDER ou o instalado no E:/D:. */
export const BLENDER = process.env.SHARINGAN_BLENDER ?? ["E:/BLENDER/blender.exe", "D:/BLENDER/blender.exe", "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe"].find(existsSync) ?? "blender";

export interface Estilo { id: string; nome: string; desc: string; req: string; motor: "lemo" | "mg" | "python" | "blender" | "canvas"; ref: string }

/** Os estilos de cinema do catálogo (estilos-sharingan/estilos.js). */
export function estilosCinema(): Record<string, Estilo> {
  const s = readFileSync(join(PASTA_ESTILOS, "estilos.js"), "utf8");
  const out: Record<string, Estilo> = {};
  for (const m of s.matchAll(/\{id:'([^']+)',\s*n:(\d+),\s*nome:'([^']*)'(?:,\s*req:'([^']*)')?,\s*desc:'([^']*)',\s*ref:'([^']*)'/g)) {
    const [, id, , nome, req = "", desc, ref] = m;
    const motor = id === "meme-roxo" ? "python" : req === "blender" ? "blender" : req === "canvas" ? "canvas" : ref.includes("mg-styles-15") ? "mg" : "lemo";
    // refs: ESTILOS/<id> → estilos-sharingan/<id>; ESTILOS/motores/mg-styles-15/demos/<x> → motor instalado
    const pasta = ref.includes("mg-styles-15") ? join(MG, "demos", ref.split("/").pop()!) : join(PASTA_ESTILOS, ref.split("/").pop()!);
    out[id] = { id, nome, desc, req, motor, ref: pasta };
  }
  return out;
}

/** Chrome/Edge do PC (o mg-styles renderiza com ele). */
function navegador(): string | undefined {
  const bases = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean) as string[];
  return bases.flatMap((b) => ["Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"].map((s) => join(b, s))).find(existsSync);
}

/** Bash do Git (o build.sh dos estilos é shell). */
export function bash(): string {
  const c = ["C:/Program Files/Git/bin/bash.exe", "C:/Program Files/Git/usr/bin/bash.exe"].find(existsSync);
  return c ?? "bash";
}

/** Ambiente do render: motores, Python do som, navegador. Tudo fora do C:. */
export function ambiente(): NodeJS.ProcessEnv {
  const nav = navegador();
  return {
    ...process.env,
    AINCRAD: RAIZ.replace(/\\/g, "/"), SHARINGAN_PY: PY.replace(/\\/g, "/"), SHARINGAN_LEMO: LEMO.replace(/\\/g, "/"), SHARINGAN_MG: MG.replace(/\\/g, "/"), LIB: LEMO.replace(/\\/g, "/"),
    PLAYWRIGHT_BROWSERS_PATH: NAVEGADORES, PYTHONIOENCODING: "utf-8", SHARINGAN_BLENDER: BLENDER,
    ...(nav ? { SHARINGAN_CHROME: nav, MG_CHROME: nav } : {}),
  };
}

/** Pasta do estilo dentro do projeto (lemo/python) ou dentro do motor mg (o harness dele roda de lá). */
export function pastaDoEstilo(projeto: string, e: Estilo): string {
  const nome = resolve(projeto).split(/[\\/]/).pop()!.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "-");
  return e.motor === "mg" ? join(MG, "demos", `sharingan-${nome}`) : join(resolve(projeto), "estilo");
}

/**
 * Copia a referência do estilo para o projeto e põe a narração (mp3) e a transcrição com tempo por palavra no
 * formato do motor. Devolve a pasta. Refazer apaga só os arquivos do estilo do projeto, nunca a narração original.
 */
export function prepararEstilo(projeto: string, e: Estilo): string {
  const pasta = pastaDoEstilo(projeto, e);
  rmSync(pasta, { recursive: true, force: true });
  cpSync(e.ref, pasta, { recursive: true, filter: (f) => !/[\\/](out|stills|final|__pycache__|frames|chk)([\\/]|$)/.test(f) && !/LEIA-ME\.md$/.test(f) });
  for (const f of ["narracao.mp3", "transcricao.json", "words.json", "poster.jpg"]) rmSync(join(pasta, f), { force: true });
  // mg: o build.sh e o audio.py apontam para demos/<referência>; passam a apontar para a pasta nova
  if (e.motor === "mg") {
    const de = `demos/${e.ref.split(/[\\/]/).pop()}`, para = `demos/${pasta.split(/[\\/]/).pop()}`;
    for (const f of readdirSync(pasta).filter((x) => /\.(sh|py|mjs|js|json|html)$/.test(x))) {
      const arq = join(pasta, f), s = readFileSync(arq, "utf8");
      if (s.includes(de)) writeFileSync(arq, s.split(de).join(para));
    }
  }
  const voz = join(projeto, existsSync(join(projeto, "narracao_decupada.wav")) ? "narracao_decupada.wav" : "narracao.wav");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", voz, "-c:a", "libmp3lame", "-b:a", "192k", join(pasta, "narracao.mp3")], { windowsHide: true });
  const t = EsquemaTranscricao.parse(JSON.parse(readFileSync(join(projeto, existsSync(join(projeto, "transcricao_decupada.json")) ? "transcricao_decupada.json" : "transcricao.json"), "utf8")));
  const ps = palavrasDe(t);
  // formato que os motores leem: trechos com as palavras (w, s, e)
  const trechos: { start: number; end: number; text: string; words: { w: string; s: number; e: number }[] }[] = [];
  for (const p of ps) {
    const ult = trechos[trechos.length - 1];
    if (!ult || /[.!?…]$/.test(ult.words[ult.words.length - 1].w.trim())) trechos.push({ start: p.inicio, end: p.fim, text: "", words: [] });
    const tr = trechos[trechos.length - 1];
    tr.words.push({ w: ` ${p.palavra.trim()}`, s: +p.inicio.toFixed(2), e: +p.fim.toFixed(2) });
    tr.end = p.fim;
    tr.text += ` ${p.palavra.trim()}`;
  }
  writeFileSync(join(pasta, "transcricao.json"), JSON.stringify(trechos, null, 1));
  // words.json dos estilos mg: [início, fim, palavra]
  writeFileSync(join(pasta, "words.json"), JSON.stringify(ps.map((p) => [+p.inicio.toFixed(2), +p.fim.toFixed(2), p.palavra.trim()])));
  // legenda do motor já com a fala nova (os quadros do briefing saem antes do build.sh)
  const subs = join(pasta, "tools", "make_subs.py");
  if (existsSync(subs)) execFileSync(PY, [subs], { cwd: pasta, stdio: "ignore", windowsHide: true });
  writeFileSync(join(resolve(projeto), "estilo.json"), JSON.stringify({ estilo: e.id, motor: e.motor, pasta }, null, 1));
  return pasta;
}

/** Pedido do agente: adaptar a referência à narração, com o tratamento do AINCRAD como direção. */
export function pedidoAgente(e: Estilo, pasta: string, tratamento: string, formato: { largura: number; altura: number }, duracao: number): string {
  const guias = e.motor === "blender" ? `${pasta}/TREATMENT.md (regras e receita do estilo), ${pasta}/REFERENCIA.md e as docstrings de kit.py (peças prontas: boneco, expressao, pose, andar, et, casa, vila, capim, ovni, camera/cam/tremor...)` : e.motor === "canvas" ? `${pasta}/TREATMENT.md (técnica e regras do estilo) e os comentários de cenas.js e motor.js` : e.motor === "mg" ? `${MG}/README.md, ${MG}/rubric.md e ${MG}/prompts/` : `${LEMO}/AGENTS.md, DIRECTOR.md, TECHNIQUE.md e styles/<slug>/STYLE.md`;
  const still = e.motor === "blender" ? `"${BLENDER}" -b --factory-startup -P cenas.py -- 0 still stills/<t>.jpg <t> (rodar de ${pasta}; ~10 s por quadro)` : e.motor === "canvas" ? `node render.mjs stills t1,t2,... "${pasta}/stills" (rodar de ${pasta}; só cenas.js muda, motor.js tem o desenho pronto)` : e.motor === "mg" ? `node harness/render.mjs ${pasta.split(/[\\/]demos[\\/]/)[1] ? `demos/${pasta.split(/[\\/]demos[\\/]/)[1]}` : pasta} --w ${formato.largura / 2} --h ${formato.altura / 2} --stills t1,t2,... (rodar de ${MG})` : `node core/render/still.mjs "${pasta}" <t> --size ${formato.largura / 2}x${formato.altura / 2} --prefix q_ --out "${pasta}/stills" (rodar de ${LEMO})`;
  return `Você é o diretor deste vídeo no estilo «${e.nome}» (${e.desc}). A pasta ${pasta} é a cópia do projeto de referência do estilo: troque o CONTEÚDO, mantenha a TÉCNICA.
1. Leia o TREATMENT.md da referência (é o exemplo do estilo) e os guias do motor (${guias}). Não edite core/, styles/, harness/ nem lib/ do motor.
2. A narração nova está em narracao.mp3 (${duracao.toFixed(1)} s) e a transcrição com tempo por palavra em transcricao.json (words.json também).
3. Escreva um TREATMENT.md NOVO para esta narração seguindo a DIREÇÃO abaixo (arco, clímax, eco, batidas), no formato do da referência: estruturas, logline, lista de planos com tempo e porquê, batidas na palavra exata, mapa da música e tabela de som. Tudo que aparecer escrito na tela em PT-BR com acento certo; nada da referência que não tenha a ver com a fala (fotos, @, personagem do exemplo): troque pelo assunto desta fala.
4. Reescreva as cenas/textos/eventos (scenes.js, main.js, index.html, cues/events, subs...) para o TREATMENT novo, com a duração da narração nova. Formato do vídeo: ${formato.largura}x${formato.altura}: ajuste o --size/--w --h do build.sh e o layout (área segura se for vertical).
5. Confira com os olhos antes de terminar: renderize 5 ou 6 quadros soltos (${still}) nos momentos-chave, olhe as imagens e corrija texto cortado, contraste, quadro vazio e sobra do exemplo. No máximo 3 rodadas de conferência.
6. NÃO rode o build.sh completo (o render é feito depois da aprovação). Termine respondendo só: OK e 1 linha do que o vídeo mostra.

DIREÇÃO (tratamento do AINCRAD para esta fala):
${tratamento}`;
}

/** Quadros do briefing: um still por cena do TREATMENT novo (ou 6 tempos espalhados). */
export function stills(pasta: string, e: Estilo, tempos: number[], saida: string, formato: { largura: number; altura: number }) {
  mkdirSync(saida, { recursive: true });
  const env = ambiente();
  if (e.motor === "mg") {
    const rel = `demos/${pasta.split(/[\\/]demos[\\/]/)[1]}`;
    execFileSync("node", ["harness/render.mjs", rel, "--w", String(formato.largura / 2), "--h", String(formato.altura / 2), "--stills", tempos.map((t) => t.toFixed(2)).join(",")], { cwd: MG, env, stdio: "ignore", windowsHide: true });
    const dir = join(pasta, "out", "stills");
    return existsSync(dir) ? readdirSync(dir).filter((f) => /\.png$/.test(f)).map((f) => join(dir, f)) : [];
  }
  // blender (Caderno de Lendas 3D): um Blender por quadro; o cenas.py acha a tomada pelo tempo
  if (e.motor === "blender") {
    if (!existsSync(join(pasta, "tex"))) execFileSync(PY, ["texturas.py", "tex"], { cwd: pasta, env, stdio: "ignore", windowsHide: true });
    for (const t of tempos) execFileSync(BLENDER, ["-b", "--factory-startup", "-P", "cenas.py", "--", "0", "still", join(saida, `b_${t.toFixed(2)}.jpg`), t.toFixed(2)], { cwd: pasta, env, stdio: "ignore", windowsHide: true });
    return tempos.map((t) => join(saida, `b_${t.toFixed(2)}.jpg`)).filter(existsSync);
  }
  // canvas (Caderno de Lendas): o próprio estilo tira os quadros (render.mjs stills), sem legenda
  if (e.motor === "canvas") {
    execFileSync("node", ["render.mjs", "stills", tempos.map((t) => t.toFixed(2)).join(","), saida, "b_"], { cwd: pasta, env, stdio: "ignore", windowsHide: true });
    return tempos.map((t) => join(saida, `b_${t.toFixed(2)}.jpg`)).filter(existsSync);
  }
  // um por tempo, na ordem dos tempos (o nome do arquivo é b_<tempo>.jpg)
  for (const t of tempos) execFileSync("node", ["core/render/still.mjs", pasta, t.toFixed(2), "--size", `${formato.largura / 2}x${formato.altura / 2}`, "--q", "nosub=1", "--prefix", "b_", "--out", saida], { cwd: LEMO, env, stdio: "ignore", windowsHide: true });
  return tempos.map((t) => join(saida, `b_${t.toFixed(2)}.jpg`)).filter(existsSync);
}

/** Render completo pelo build.sh do estilo; devolve o mp4 final. */
export function renderizar(pasta: string, e: Estilo, aviso: (t: string) => void): Promise<string> {
  return new Promise((ok, erro) => {
    const p = spawn(bash(), [join(pasta, "build.sh").replace(/\\/g, "/")], { cwd: e.motor === "mg" ? MG : pasta, env: ambiente(), windowsHide: true });
    let log = "";
    const ler = (b: Buffer) => { log += b.toString(); const l = b.toString().trim().split("\n").pop(); if (l) aviso(l.slice(0, 120)); };
    p.stdout.on("data", ler);
    p.stderr.on("data", ler);
    p.on("error", erro);
    p.on("close", (code) => {
      const final = [join(pasta, "final.mp4"), join(pasta, "out", "entrega.mp4"), join(pasta, "out", "video.mp4")].find(existsSync);
      if (code === 0 && final) ok(final);
      else erro(new Error(`render do estilo falhou (${code}):\n${log.slice(-1500)}`));
    });
  });
}
