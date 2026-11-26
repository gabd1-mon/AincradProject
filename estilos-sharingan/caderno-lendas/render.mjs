// Render do estilo Caderno de Lendas: abre index.html num navegador sem janela e grava quadro a quadro.
// uso: node render.mjs video            → out/video.mp4 + out/cues.json (24 fps, 1080x1920)
//      node render.mjs stills t1,t2 DIR → DIR/<prefixo><t>.jpg (540x960, sem legenda: ?nosub)
// Precisa: SHARINGAN_LEMO (playwright-core do motor) e, se houver, SHARINGAN_CHROME (Chrome/Edge do PC).
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const OUT = join(AQUI, "out");
mkdirSync(OUT, { recursive: true });

// fala: words.json [[início, fim, palavra], ...] → words.js (o index.html lê WORDS e DUR)
const words = JSON.parse(readFileSync(join(AQUI, "words.json"), "utf8"));
let dur = (words.at(-1)?.[1] ?? 59) + 1;
if (existsSync(join(AQUI, "narracao.mp3"))) {
  const d = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", join(AQUI, "narracao.mp3")], { encoding: "utf8", windowsHide: true }));
  if (d > 0) dur = d;
}
writeFileSync(join(AQUI, "words.js"), `var WORDS=${JSON.stringify(words)};\nvar DUR=${dur.toFixed(2)};\n`);

const lib = process.env.SHARINGAN_LEMO || process.env.LIB;
const pwPath = [lib && join(lib, "node_modules", "playwright-core", "index.mjs")].find((p) => p && existsSync(p));
const { chromium } = pwPath ? await import(pathToFileURL(pwPath).href) : await import("playwright-core");
const exe = process.env.SHARINGAN_CHROME;
const nav = await chromium.launch({ headless: true, ...(exe && existsSync(exe) ? { executablePath: exe } : {}) });
const pg = await nav.newPage({ viewport: { width: 400, height: 700 } });
const erros = [];
pg.on("pageerror", (e) => erros.push(String(e)));
await pg.goto(pathToFileURL(join(AQUI, "index.html")).href + "?render=1");
await pg.waitForFunction("window.frameJPG && window.isReady()");
if (erros.length) { console.error("ERRO no desenho:", erros.slice(0, 3).join(" | ")); process.exit(1); }

const modo = process.argv[2] ?? "video";
const jpg = async (t, nosub) => Buffer.from((await pg.evaluate(([t, n]) => window.frameJPG(t, n), [t, nosub])).split(",")[1], "base64");

if (modo === "stills") {
  const tempos = (process.argv[3] ?? "1").split(",").map(Number);
  const dir = process.argv[4] ?? join(AQUI, "stills");
  const pref = process.argv[5] ?? "b_";
  mkdirSync(dir, { recursive: true });
  await pg.setViewportSize({ width: 400, height: 700 });
  for (const t of tempos) writeFileSync(join(dir, `${pref}${t.toFixed(2)}.jpg`), await jpg(t, true));
  console.log(`${tempos.length} quadros → ${dir}`);
} else {
  writeFileSync(join(OUT, "cues.json"), JSON.stringify(await pg.evaluate("window.CUES")));
  const fps = 24, n = Math.ceil(dur * fps);
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", join(OUT, "video.mp4")], { stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
  for (let i = 0; i < n; i++) {
    if (!ff.stdin.write(await jpg(i / fps, false))) await new Promise((r) => ff.stdin.once("drain", r));
    if (i % 240 === 0) console.log(`quadro ${i}/${n}`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log(`vídeo ok (${dur.toFixed(1)} s)`);
}
await nav.close();
