// Motores de filme em código (MIT) dos estilos de cinema: Lemo-Opuscar e mg-styles-15, nas versões testadas, mais os
// pacotes do Node, o navegador sem janela do render, os instrumentos (VCSL, domínio público) e as bibliotecas Python
// do som. Tudo fora do C:: na pasta dos motores (MOTORES abaixo). Pula o que já está pronto.
// uso: node scripts/instalar-motores.ts
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import "../src/pasta-temp.ts";

const RAIZ = join(import.meta.dirname, "..");
/** Onde ficam os motores: SHARINGAN_MOTORES, o E: (máquina da pessoa) ou a pasta do SHARINGAN. */
export const MOTORES = process.env.SHARINGAN_MOTORES || (existsSync("E:/") ? "E:/ferramentas/motores" : join(RAIZ, "motores"));
export const PY = join(MOTORES, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
export const NAVEGADORES = join(MOTORES, ".navegadores");
const LISTA = [
  { nome: "lemo-opuscar", repo: "lemomo-ai/lemo-opuscar", sha: "413a6bd6d78ebd3bdd5abaec9538a26867f890df", sparse: ["/*", "!/styles/*/demo/", "!/styleboard/", "!/docs/frames/", "!/docs/cover.jpg", "!/docs/opuscar98.jpg", "!/styles/*/poster.jpg"] },
  { nome: "mg-styles-15", repo: "Vincentwei1021/mg-styles-15", sha: "49052d80bfaf9fa8412cc9710530e5e95a3b8d8c", sparse: ["/*", "!/videos/", "!/site/", "!/docs/", "!/demos/"] },
];
const roda = (cmd: string, args: string[], cwd?: string, env?: NodeJS.ProcessEnv) => execFileSync(cmd, args, { cwd, env: env ?? process.env, stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" && /\.cmd$|^npm$/.test(cmd) });

function baixar(m: (typeof LISTA)[number]) {
  const dest = join(MOTORES, m.nome), marca = join(dest, ".sharingan-motor");
  if (existsSync(marca) && readFileSync(marca, "utf8").trim() === m.sha) return;
  console.log(`baixando ${m.nome}...`);
  const tmp = join(process.env.TEMP!, `motor-${m.nome}`);
  rmSync(tmp, { recursive: true, force: true });
  roda("git", ["init", "-q", tmp]);
  roda("git", ["-C", tmp, "remote", "add", "origin", `https://github.com/${m.repo}.git`]);
  roda("git", ["-C", tmp, "sparse-checkout", "set", "--no-cone", ...m.sparse]);
  roda("git", ["-C", tmp, "fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", m.sha]);
  roda("git", ["-C", tmp, "checkout", "-q", "FETCH_HEAD"]);
  rmSync(join(tmp, ".git"), { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  // os ajustes de cinema para Windows e as referências dele (estilos-sharingan/_motores) ficam por cima
  cpSync(tmp, dest, { recursive: true, force: false });
  const extra = join(RAIZ, "estilos-sharingan", "_motores", m.nome);
  if (existsSync(extra)) cpSync(extra, dest, { recursive: true, force: true });
  rmSync(tmp, { recursive: true, force: true });
  writeFileSync(marca, m.sha);
}

if (import.meta.main) {
  mkdirSync(MOTORES, { recursive: true });
  const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: NAVEGADORES, npm_config_cache: process.env.npm_config_cache || join(MOTORES, ".npm"), UV_CACHE_DIR: process.env.UV_CACHE_DIR || join(MOTORES, ".uv") };
  for (const m of LISTA) {
    baixar(m);
    if (!existsSync(join(MOTORES, m.nome, "node_modules"))) {
      console.log(`pacotes do Node em ${m.nome} (1-3 min)...`);
      roda("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], join(MOTORES, m.nome), env);
    }
  }
  // navegador sem janela que o Lemo usa para renderizar
  if (!existsSync(NAVEGADORES)) {
    console.log("navegador do render (Chromium headless)...");
    roda("node", [join(MOTORES, "lemo-opuscar", "node_modules", "playwright-core", "cli.js"), "install", "chromium-headless-shell"], join(MOTORES, "lemo-opuscar"), env);
  }
  // Python do som dos estilos (trilha e efeitos sintetizados em código)
  if (!existsSync(PY)) {
    console.log("Python dos estilos (3-8 min, ~1 GB)...");
    roda("uv", ["venv", "--python", "3.12", join(MOTORES, ".venv")], undefined, env);
    roda("uv", ["pip", "install", "--python", PY, "-r", join(RAIZ, "estilos-sharingan", "requirements-estilos.txt")], undefined, env);
  }
  // instrumentos do mg-styles (opcional: sem eles, o sintetizador de reserva)
  const baixarInstr = join(MOTORES, "mg-styles-15", "lib", "audio", "tools", "baixar_faltantes.py");
  if (existsSync(baixarInstr)) {
    try { roda(PY, [baixarInstr], join(MOTORES, "mg-styles-15"), env); } catch { console.log("aviso: instrumentos não baixaram todos (os estilos usam o sintetizador de reserva)"); }
  }
  console.log(`motores prontos em ${MOTORES}`);
}
