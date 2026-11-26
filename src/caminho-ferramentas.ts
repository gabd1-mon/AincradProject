// As ferramentas portáteis que o instalador baixa quando o PC não tem (Node, FFmpeg, yt-dlp, uv em .ferramentas/)
// entram no PATH deste processo e de tudo que ele abrir (FFmpeg, yt-dlp, Whisper...), antes de qualquer outra coisa.
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const F = join(RAIZ, ".ferramentas");
const extras = [join(F, "node"), join(F, "ffmpeg", "bin"), join(F, "bin"), join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin")];
try { if (existsSync(join(F, "caminho.txt"))) extras.push(...readFileSync(join(F, "caminho.txt"), "utf8").trim().split(";").filter(Boolean)); } catch { /* sem o arquivo */ }
const atual = (process.env.PATH ?? process.env.Path ?? "").split(delimiter);
const novos = extras.filter((d) => d && existsSync(d) && !atual.includes(d));
if (novos.length) process.env.PATH = [...novos, ...atual].join(delimiter);
