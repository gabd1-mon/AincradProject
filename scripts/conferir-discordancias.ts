// Monta pares antes/depois dos cortes em que o medidor e a régua do ffmpeg (scene > 0,3) discordam,
// num trecho do vídeo, para conferir com o olho.
//
// uso: node scripts/conferir-discordancias.ts <id> <video> [ate_s=120]
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paresDeCorte } from "../src/medir/folhas.ts";

const [id, video, ateTxt] = process.argv.slice(2);
const ate = Number(ateTxt ?? 120);
const RAIZ = join(import.meta.dirname, "..");
const estilo = JSON.parse(readFileSync(join(RAIZ, "resultados", "medidas", id, "estilo.json"), "utf8"));
const fps: number = estilo.ritmo.fps_analise;
const meus: number[] = estilo.ritmo.tempos_cortes_s.filter((t: number) => t <= ate);
const regua = readFileSync(join(RAIZ, "_entrada", "analise", `${id}.cortes.txt`), "utf8")
  .replace(/^﻿/, "").split(/\r?\n/).map((l) => Number(l.trim().replace(",", "."))).filter((t) => t > 0 && t <= ate);
const perto = (t: number, lista: number[]) => lista.some((u) => Math.abs(u - t) <= 0.1 + 1e-6);
const soMeus = meus.filter((t) => !perto(t, regua));
const soRegua = regua.filter((t) => !perto(t, meus));
const ambos = meus.filter((t) => perto(t, regua));

const pasta = join(RAIZ, "resultados", "conferencia", id);
const idx = (t: number) => Math.round(t * fps);
if (soMeus.length) await paresDeCorte(video, pasta, soMeus.map(idx), fps, "so_medidor_");
if (soRegua.length) await paresDeCorte(video, pasta, soRegua.map(idx), fps, "so_regua_");
const resumo = { id, ate_s: ate, ambos: ambos.length, so_medidor: soMeus, so_regua: soRegua };
writeFileSync(join(pasta, "discordancias.json"), JSON.stringify(resumo, null, 2));
console.log(JSON.stringify(resumo));
